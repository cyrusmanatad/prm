-- Rollback of identity-access.sql. Restores the previous grants and cascade; discards no data.
DROP FUNCTION app_advance_authenticator_counter(bigint);
DROP FUNCTION app_enrol_authenticator(text,bigint);
DROP FUNCTION app_verify_account_email(text);
ALTER TABLE public.account_security_events DROP CONSTRAINT account_security_events_user_id_fkey,
 ADD CONSTRAINT account_security_events_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
-- Revoking at table level also removes the column grants; then restore the blanket grant.
REVOKE INSERT, UPDATE ON public.users FROM weavdash_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.users, public.password_reset_tokens, public.sessions TO weavdash_app;
