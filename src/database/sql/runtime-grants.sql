-- Run as the migration owner after migrations. Role names match Compose/CI.
GRANT USAGE ON SCHEMA public TO weavdash_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO weavdash_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO weavdash_app;
GRANT EXECUTE ON FUNCTION app_has_membership(uuid, text[]) TO weavdash_app;
GRANT EXECUTE ON FUNCTION app_create_workspace(uuid, text) TO weavdash_app;
DO $$ BEGIN
 IF to_regclass('public.auth_identities') IS NOT NULL THEN
  REVOKE UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER ON public.auth_identities FROM weavdash_app;
 END IF;
END $$;
-- The web runtime must not inspect/change migration bookkeeping.
REVOKE ALL ON TABLE migrations FROM weavdash_app;

DO $$ BEGIN
 IF to_regclass('public.privacy_closure_requests') IS NOT NULL THEN
  REVOKE ALL ON public.privacy_closure_requests,public.privacy_closure_events FROM weavdash_app;
 END IF;
END $$;

-- PRIV-05 upload reconciliation is reachable only through its functions.
DO $$ BEGIN
 IF to_regclass('public.upload_reconciliation_runs') IS NOT NULL THEN
  REVOKE ALL ON public.upload_reconciliation_runs,public.upload_reconciliation_findings FROM weavdash_app;
 END IF;
END $$;

DO $$ BEGIN
 IF to_regclass('public.privacy_export_events') IS NOT NULL THEN
  REVOKE UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER ON public.privacy_export_events FROM weavdash_app;
  REVOKE DELETE,TRUNCATE,REFERENCES,TRIGGER ON public.privacy_exports FROM weavdash_app;
 END IF;
END $$;

GRANT EXECUTE ON FUNCTION app_onboarding_access(uuid), app_onboarding_scope(text), app_exchange_onboarding(text,text,uuid), app_public_kit(uuid), app_capture_lead(text,uuid,text,text,text,text,uuid) TO weavdash_app;

-- Reusable link mutations must remain available only through their guarded functions.
DO $$ BEGIN
 IF to_regclass('public.partner_join_links') IS NOT NULL THEN
  REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.partner_join_links FROM weavdash_app;
 END IF;
END $$;

-- Brand lead visibility (D38): registrations, sign-in times and shared profiles change only through their
-- guarded functions. Sign-in times are not readable directly at all.
DO $$ BEGIN
 IF to_regclass('public.lead_registrations') IS NOT NULL THEN
  REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.lead_registrations, public.partner_shared_profiles FROM weavdash_app;
  REVOKE ALL ON public.workspace_sign_ins FROM weavdash_app;
 END IF;
END $$;

DO $$ BEGIN
 IF to_regclass('public.mail_budget_policy') IS NOT NULL THEN
  REVOKE ALL ON public.mail_budget_policy,public.mail_budget_attempts FROM weavdash_app;
 END IF;
END $$;

DO $$ BEGIN
 IF to_regclass('public.campaigns') IS NOT NULL THEN
  REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.campaigns FROM weavdash_app;
 END IF;
END $$;

-- Brand incentives (D44) change only through their guarded functions.
DO $$ BEGIN
 IF to_regclass('public.incentives') IS NOT NULL THEN
  REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.incentives, public.incentive_partners,
   public.incentive_awards, public.incentive_award_registrations FROM weavdash_app;
 END IF;
END $$;

-- Partner setup (D45) changes only through its guarded functions. Payout secrets are application ciphertext.
DO $$ BEGIN
 IF to_regclass('public.partner_setup_profiles') IS NOT NULL THEN
  REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.partner_setup_profiles, public.partner_payout_methods,
   public.partner_setup_shares, public.partner_payout_shares, public.partner_contract_templates, public.partner_contract_submissions FROM weavdash_app;
 END IF;
END $$;

-- Media kit public layout (D48).
DO $$ BEGIN
 IF to_regprocedure('public.app_public_kit_layout(uuid)') IS NOT NULL THEN
  GRANT EXECUTE ON FUNCTION app_public_kit_layout(uuid) TO weavdash_app;
 END IF;
END $$;

-- Media kit portfolio images (D48 part 2).
DO $$ BEGIN
 IF to_regprocedure('public.app_public_kit_images(uuid)') IS NOT NULL THEN
  GRANT EXECUTE ON FUNCTION app_public_kit_images(uuid), app_public_kit_image(uuid,uuid) TO weavdash_app;
  REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.media_kit_images FROM weavdash_app;
 END IF;
END $$;

-- Media kit enquiry form (D50).
DO $$ BEGIN
 IF to_regprocedure('public.app_public_kit_contact(uuid)') IS NOT NULL THEN
  GRANT EXECUTE ON FUNCTION app_public_kit_contact(uuid), app_capture_kit_enquiry(uuid,uuid,text,text,text,text,text,uuid) TO weavdash_app;
  REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.kit_enquiry_receipts FROM weavdash_app;
 END IF;
END $$;

-- Identity access (M6-05 S1-01): no deletes; updates and inserts only for the columns the runtime writes. Email
-- verification and the authenticator change through their guarded functions. Skipped after a rollback.
DO $$ BEGIN
 IF to_regprocedure('public.app_verify_account_email(text)') IS NOT NULL THEN
  REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.users FROM weavdash_app;
  GRANT UPDATE (password, remember_token, appearance, registration_workspace_id, registration_workspace_kind,
   registration_workspace_experience, updated_at) ON public.users TO weavdash_app;
  REVOKE INSERT ON public.users FROM weavdash_app;
  GRANT INSERT (name, email, password, remember_token, registration_workspace_id, registration_workspace_kind,
   registration_workspace_experience, appearance, created_at, updated_at) ON public.users TO weavdash_app;
  REVOKE UPDATE, TRUNCATE, REFERENCES, TRIGGER ON public.password_reset_tokens FROM weavdash_app;
  REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.sessions FROM weavdash_app;
  GRANT EXECUTE ON FUNCTION app_advance_authenticator_counter(bigint), app_enrol_authenticator(text,bigint), app_verify_account_email(text) TO weavdash_app;
 END IF;
END $$;
