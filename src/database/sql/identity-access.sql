-- M6-05 S1-01: narrowly scoped identity access (database design, ownership and tenant isolation).
-- The runtime keeps only what the framework and the app use. Email verification and the authenticator change only
-- through the guarded functions below. They check shape, not the TOTP code, which PHP verifies: the account is the
-- request actor, enrolment needs a secret, the counter only moves forward and verification needs the current email.
-- Console tools that write these columns (platform:grant, staging:bootstrap, the presentation seeders) run as the
-- migration role, which owns the tables and is unaffected.

-- users: no delete; updates and inserts limited to the columns the runtime writes.
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.users FROM weavdash_app;
GRANT UPDATE (password, remember_token, appearance, registration_workspace_id, registration_workspace_kind,
 registration_workspace_experience, updated_at) ON public.users TO weavdash_app;
REVOKE INSERT ON public.users FROM weavdash_app;
GRANT INSERT (name, email, password, remember_token, registration_workspace_id, registration_workspace_kind,
 registration_workspace_experience, appearance, created_at, updated_at) ON public.users TO weavdash_app;
-- The token repository deletes and reinserts; it never updates. The session driver needs full row access.
REVOKE UPDATE, TRUNCATE, REFERENCES, TRIGGER ON public.password_reset_tokens FROM weavdash_app;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.sessions FROM weavdash_app;

-- Security history is append-only: an account that has any cannot be deleted, not even by the table owner.
ALTER TABLE public.account_security_events DROP CONSTRAINT account_security_events_user_id_fkey,
 ADD CONSTRAINT account_security_events_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);

-- Records a used authenticator step for the caller. Refuses a step at or below the last one used.
CREATE FUNCTION app_advance_authenticator_counter(counter bigint) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF public.app_actor() IS NULL OR NOT EXISTS(SELECT 1 FROM public.users WHERE id=public.app_actor() AND admin_totp_confirmed_at IS NOT NULL) THEN
  RAISE EXCEPTION 'Enrolled account required' USING ERRCODE='42501'; END IF;
 UPDATE public.users u SET admin_totp_counter=counter
  WHERE u.id=public.app_actor() AND counter IS NOT NULL AND counter>coalesce(u.admin_totp_counter,-1);
 IF NOT FOUND THEN RAISE EXCEPTION 'Authenticator code already used' USING ERRCODE='22000'; END IF;
END $$;

-- Sets up or replaces the caller's authenticator. The secret is application ciphertext.
CREATE FUNCTION app_enrol_authenticator(secret text, counter bigint) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF public.app_actor() IS NULL THEN RAISE EXCEPTION 'Account required' USING ERRCODE='42501'; END IF;
 IF secret IS NULL OR length(trim(secret))=0 OR counter IS NULL OR counter<0 THEN
  RAISE EXCEPTION 'Authenticator secret and code required' USING ERRCODE='22000'; END IF;
 UPDATE public.users u SET admin_totp_secret=secret,admin_totp_confirmed_at=clock_timestamp(),admin_totp_counter=counter WHERE u.id=public.app_actor();
 IF NOT FOUND THEN RAISE EXCEPTION 'Account unavailable' USING ERRCODE='P0002'; END IF;
END $$;

-- Verifies the caller's email address once. A link for an address the account no longer has is refused.
CREATE FUNCTION app_verify_account_email(address text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF public.app_actor() IS NULL THEN RAISE EXCEPTION 'Account required' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.users u WHERE u.id=public.app_actor() AND lower(u.email)=lower(address) FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'This address is not the account''s current email' USING ERRCODE='22000'; END IF;
 UPDATE public.users u SET email_verified_at=clock_timestamp(),updated_at=clock_timestamp() WHERE u.id=public.app_actor() AND u.email_verified_at IS NULL;
 RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION app_advance_authenticator_counter(bigint), app_enrol_authenticator(text,bigint), app_verify_account_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_advance_authenticator_counter(bigint), app_enrol_authenticator(text,bigint), app_verify_account_email(text) TO weavdash_app;
