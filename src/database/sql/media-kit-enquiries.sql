-- Media kit enquiry form (D50). A creator may let brands send their details from a published kit. The creator's
-- own contact details stay private; an enquiry becomes a private CRM lead, like a lead link capture.
ALTER TABLE media_kits ADD COLUMN enquiries boolean NOT NULL DEFAULT false;

-- One row per accepted enquiry; the id is the pipeline entry it created. Written only by app_capture_kit_enquiry.
CREATE TABLE kit_enquiry_receipts (
    id uuid PRIMARY KEY,
    org_id uuid NOT NULL REFERENCES organizations(id),
    kit_id uuid NOT NULL REFERENCES media_kits(id) ON DELETE CASCADE,
    idempotency_key uuid NOT NULL,
    payload_hash char(64) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (kit_id, idempotency_key)
);
CREATE INDEX kit_enquiry_receipts_recent ON kit_enquiry_receipts(kit_id, created_at DESC);
CREATE INDEX kit_enquiry_receipts_org ON kit_enquiry_receipts(org_id);
ALTER TABLE kit_enquiry_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE kit_enquiry_receipts FORCE ROW LEVEL SECURITY;
CREATE POLICY kit_enquiry_receipts_read ON kit_enquiry_receipts FOR SELECT USING(org_id=app_org() AND app_has_membership(org_id));

-- The title of a published, consented kit that takes enquiries, or NULL. Separate from app_public_kit so the
-- contact page does not increment the view counter.
CREATE FUNCTION app_public_kit_contact(target uuid) RETURNS varchar
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 PERFORM public.app_privacy_lock_access(NULL,(SELECT org_id FROM public.media_kits WHERE id=target));
 IF public.app_workspace_closing((SELECT org_id FROM public.media_kits WHERE id=target)) THEN RETURN NULL; END IF;
 RETURN (SELECT k.title FROM public.media_kits k WHERE k.id=target AND k.published AND k.consented_at IS NOT NULL AND k.enquiries);
END $$;

-- Accept one enquiry: 'sent' (also for a repeated key with the same details), 'limit' once the kit has accepted
-- 20 enquiries in the last 24 hours, or 'unavailable'. Locking the kit row serializes the daily count.
CREATE FUNCTION app_capture_kit_enquiry(target uuid,key uuid,digest text,brand text,contact text,email text,note text,new_id uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE k public.media_kits%ROWTYPE; prior char(64);
BEGIN
 PERFORM public.app_privacy_lock_access(NULL,(SELECT org_id FROM public.media_kits WHERE id=target));
 IF public.app_workspace_closing((SELECT org_id FROM public.media_kits WHERE id=target)) THEN RETURN 'unavailable'; END IF;
 SELECT * INTO k FROM public.media_kits WHERE id=target AND published AND consented_at IS NOT NULL AND enquiries FOR UPDATE;
 IF NOT FOUND THEN RETURN 'unavailable'; END IF;
 SELECT payload_hash INTO prior FROM public.kit_enquiry_receipts WHERE kit_id=k.id AND idempotency_key=key;
 IF FOUND THEN
   IF prior<>digest THEN RAISE EXCEPTION 'Idempotency conflict' USING ERRCODE='22000'; END IF;
   RETURN 'sent';
 END IF;
 IF length(btrim(brand))<1 OR length(brand)>160 OR length(contact)>120 OR length(email)>255 OR length(note)>5000 THEN RETURN 'unavailable'; END IF;
 IF (SELECT count(*) FROM public.kit_enquiry_receipts WHERE kit_id=k.id AND created_at>now()-interval '24 hours')>=20 THEN RETURN 'limit'; END IF;
 PERFORM set_config('app.kit_capture',k.id::text,true);
 INSERT INTO public.pipeline_entries(id,org_id,brand_name,contact_name,contact_email,notes,currency) VALUES(new_id,k.org_id,brand,contact,email,note,'PHP');
 INSERT INTO public.kit_enquiry_receipts(id,org_id,kit_id,idempotency_key,payload_hash) VALUES(new_id,k.org_id,k.id,key,digest);
 RETURN 'sent';
END $$;
REVOKE ALL ON FUNCTION app_public_kit_contact(uuid), app_capture_kit_enquiry(uuid,uuid,text,text,text,text,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_public_kit_contact(uuid), app_capture_kit_enquiry(uuid,uuid,text,text,text,text,text,uuid) TO weavdash_app;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON kit_enquiry_receipts FROM weavdash_app;

-- Pilot quotas also count kit enquiries; a capture is authorized only for a kit that takes enquiries (as above).
CREATE OR REPLACE FUNCTION app_enforce_pilot_quota() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE a public.pilot_assignments; q jsonb; cap bigint; used bigint;
BEGIN
 IF session_user NOT IN ('weavdash_migrator','postgres') AND NOT coalesce((
   NEW.org_id=public.app_org() AND public.app_has_membership(NEW.org_id,
     CASE WHEN TG_TABLE_NAME IN ('invoice_drafts','manual_payments') THEN ARRAY['owner'] ELSE ARRAY['owner','admin','manager','member'] END)
 ), false) AND NOT (TG_TABLE_NAME='pipeline_entries' AND EXISTS (
   SELECT 1 FROM public.lead_links l WHERE l.org_id=NEW.org_id
    AND l.token_hash=nullif(current_setting('app.lead_capture',true),'') AND l.revoked_at IS NULL AND l.expires_at>clock_timestamp()
 )) AND NOT (TG_TABLE_NAME='pipeline_entries' AND EXISTS (
   SELECT 1 FROM public.media_kits k WHERE k.org_id=NEW.org_id
    AND k.id::text=nullif(current_setting('app.kit_capture',true),'') AND k.published AND k.consented_at IS NOT NULL AND k.enquiries
 )) THEN
  RAISE EXCEPTION 'Resource insert not authorized' USING ERRCODE='42501';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('pilot:'||NEW.org_id::text,0));
 SELECT * INTO a FROM public.pilot_assignments WHERE org_id=NEW.org_id ORDER BY version DESC LIMIT 1;
 IF a.id IS NULL THEN RETURN NEW; END IF;
 SELECT quotas INTO q FROM public.pilot_plan_versions WHERE id=a.plan_id;
 IF a.starts_at>clock_timestamp() OR a.ends_at<=clock_timestamp() THEN
  RAISE EXCEPTION 'Pilot entitlement inactive. Existing records remain available.' USING ERRCODE='P0004';
 END IF;
 cap := coalesce((q->>TG_TABLE_NAME)::bigint,0);
 EXECUTE format('SELECT count(*) FROM public.%I WHERE org_id=$1', TG_TABLE_NAME) INTO used USING NEW.org_id;
 IF used>=cap THEN
  RAISE EXCEPTION 'Pilot quota reached for %. Existing records remain available.',TG_TABLE_NAME USING ERRCODE='P0004';
 END IF;
 RETURN NEW;
END $$;
