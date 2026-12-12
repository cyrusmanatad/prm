-- M6-05 S3-01 (D45). A profile save refreshes only the snapshots of active relationships. After a relationship ends,
-- the Brand keeps the profile as last shared (partner setup contract); later edits must not reach it.
-- Safe to load more than once.
CREATE OR REPLACE FUNCTION app_save_setup_profile(expected integer, data jsonb) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE current public.partner_setup_profiles; snapshot jsonb;
BEGIN
 IF NOT public.app_has_membership(public.app_org(), ARRAY['owner','admin']) OR NOT public.app_is_partner_workspace(public.app_org()) THEN RETURN 'denied'; END IF;
 SELECT * INTO current FROM public.partner_setup_profiles WHERE org_id = public.app_org() FOR UPDATE;
 IF (FOUND AND current.version <> expected) OR (NOT FOUND AND expected <> 0) THEN RETURN 'stale'; END IF;
 INSERT INTO public.partner_setup_profiles AS p (org_id, business_name, contact_name, phone, email, street, city, region, postal_code, country, updated_by)
 VALUES (public.app_org(), btrim(data->>'business_name'), btrim(coalesce(data->>'contact_name', '')), btrim(coalesce(data->>'phone', '')),
  btrim(coalesce(data->>'email', '')), btrim(coalesce(data->>'street', '')), btrim(coalesce(data->>'city', '')), btrim(coalesce(data->>'region', '')),
  btrim(coalesce(data->>'postal_code', '')), btrim(coalesce(data->>'country', '')), public.app_actor())
 ON CONFLICT (org_id) DO UPDATE SET business_name = EXCLUDED.business_name, contact_name = EXCLUDED.contact_name, phone = EXCLUDED.phone,
  email = EXCLUDED.email, street = EXCLUDED.street, city = EXCLUDED.city, region = EXCLUDED.region, postal_code = EXCLUDED.postal_code,
  country = EXCLUDED.country, updated_by = EXCLUDED.updated_by, updated_at = now(), version = p.version + 1;
 snapshot := public.app_partner_profile_json(public.app_org());
 UPDATE public.partner_setup_shares s SET profile = snapshot, updated_at = now() WHERE s.creator_org_id = public.app_org() AND s.profile IS NOT NULL
  AND EXISTS (SELECT 1 FROM public.partnerships p WHERE p.id = s.partnership_id AND p.status = 'active');
 INSERT INTO public.audit_logs(id, org_id, actor_id, event, subject_id) VALUES (gen_random_uuid(), public.app_org(), public.app_actor(), 'partner_setup.profile_saved', public.app_org());
 RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION app_save_setup_profile(integer,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_save_setup_profile(integer,jsonb) TO weavdash_app;

-- Repair. Before this fix, saves also refreshed ended relationships, so a former Brand could hold details it was never
-- given. The true last-shared copy is not kept anywhere, so such snapshots are cleared rather than restored
-- (Confirmed, user decision 2026-12-12). The Brand keeps the Partner's name and contracts. Untouched rows stay as they are.
UPDATE public.partner_setup_shares s SET profile = NULL, shared_at = NULL
FROM public.partnerships p
WHERE p.id = s.partnership_id AND p.status = 'revoked' AND s.profile IS NOT NULL AND s.updated_at > p.revoked_at;
