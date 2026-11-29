-- Partner setup (D45, Part A). A Partner keeps one profile and its payout methods and shares them per relationship;
-- a Brand provides a contract template and reviews the signed copy the Partner returns. WeavDash stores where to pay
-- and never moves money. Payout secrets arrive already encrypted by the application with a dedicated key; the
-- database never sees plaintext. Every write goes through the functions below.

CREATE TABLE partner_setup_profiles (
 org_id uuid PRIMARY KEY REFERENCES organizations(id),
 business_name varchar(160) NOT NULL CHECK (btrim(business_name) <> ''),
 contact_name varchar(120) NOT NULL DEFAULT '',
 phone varchar(40) NOT NULL DEFAULT '',
 email varchar(254) NOT NULL DEFAULT '',
 street varchar(200) NOT NULL DEFAULT '',
 city varchar(120) NOT NULL DEFAULT '',
 region varchar(120) NOT NULL DEFAULT '',
 postal_code varchar(20) NOT NULL DEFAULT '',
 country varchar(80) NOT NULL DEFAULT '',
 version integer NOT NULL DEFAULT 1 CHECK (version > 0),
 updated_by bigint NOT NULL REFERENCES users(id),
 updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE partner_payout_methods (
 id uuid PRIMARY KEY,
 org_id uuid NOT NULL REFERENCES organizations(id),
 kind varchar(8) NOT NULL CHECK (kind IN ('bank','gcash','maya','paypal')),
 bank_name varchar(120) NOT NULL DEFAULT '',
 branch varchar(120) NOT NULL DEFAULT '',
 holder_name varchar(160) NOT NULL CHECK (btrim(holder_name) <> ''),
 -- Application ciphertext of the account number, mobile number or PayPal email. Never plaintext.
 secret text NOT NULL CHECK (secret <> ''),
 -- Keyed application fingerprint of the plaintext, so a re-entered secret is recognised as a change or not.
 fingerprint char(64) NOT NULL,
 masked varchar(80) NOT NULL CHECK (btrim(masked) <> ''),
 preferred boolean NOT NULL DEFAULT false,
 version integer NOT NULL DEFAULT 1 CHECK (version > 0),
 created_by bigint NOT NULL REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (kind <> 'bank' OR btrim(bank_name) <> '')
);
CREATE INDEX partner_payout_methods_owner ON partner_payout_methods(org_id, created_at, id);
CREATE UNIQUE INDEX partner_payout_methods_preferred ON partner_payout_methods(org_id) WHERE preferred;

-- The profile as last shared with one Brand. Refreshed on every profile save while shared; cleared when sharing stops.
CREATE TABLE partner_setup_shares (
 partnership_id uuid PRIMARY KEY REFERENCES partnerships(id),
 brand_org_id uuid NOT NULL REFERENCES organizations(id),
 creator_org_id uuid NOT NULL REFERENCES organizations(id),
 -- The Partner's name as the Brand knew it, so the Brand's record stays readable after the relationship ends.
 partner_name varchar(160) NOT NULL,
 profile jsonb,
 shared_at timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((profile IS NULL) = (shared_at IS NULL))
);
CREATE INDEX partner_setup_shares_brand ON partner_setup_shares(brand_org_id);
CREATE INDEX partner_setup_shares_partner ON partner_setup_shares(creator_org_id);

-- The payout method a Partner shares with one Brand, masked. Readable by the Brand only while the relationship is active.
CREATE TABLE partner_payout_shares (
 partnership_id uuid PRIMARY KEY REFERENCES partnerships(id),
 brand_org_id uuid NOT NULL REFERENCES organizations(id),
 creator_org_id uuid NOT NULL REFERENCES organizations(id),
 method_id uuid NOT NULL REFERENCES partner_payout_methods(id),
 snapshot jsonb NOT NULL,
 shared_at timestamptz NOT NULL DEFAULT now(),
 changed_at timestamptz,
 previous_masked varchar(80),
 acknowledged_at timestamptz,
 acknowledged_by bigint REFERENCES users(id),
 CHECK ((changed_at IS NULL) = (previous_masked IS NULL))
);
CREATE INDEX partner_payout_shares_brand ON partner_payout_shares(brand_org_id);
CREATE INDEX partner_payout_shares_method ON partner_payout_shares(method_id);

CREATE TABLE partner_contract_templates (
 id uuid PRIMARY KEY,
 brand_org_id uuid NOT NULL REFERENCES organizations(id),
 partnership_id uuid REFERENCES partnerships(id),
 version integer NOT NULL CHECK (version > 0),
 name varchar(160) NOT NULL CHECK (btrim(name) <> ''),
 object_key text NOT NULL UNIQUE,
 checksum char(64) NOT NULL,
 size integer NOT NULL CHECK (size BETWEEN 1 AND 10485760),
 scan_state varchar(10) NOT NULL CHECK (scan_state IN ('pending','clean','rejected','unscanned')),
 uploaded_by bigint NOT NULL REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX partner_contract_templates_version
 ON partner_contract_templates(brand_org_id, coalesce(partnership_id, '00000000-0000-0000-0000-000000000000'::uuid), version);

CREATE TABLE partner_contract_submissions (
 id uuid PRIMARY KEY,
 partnership_id uuid NOT NULL REFERENCES partnerships(id),
 brand_org_id uuid NOT NULL REFERENCES organizations(id),
 creator_org_id uuid NOT NULL REFERENCES organizations(id),
 template_id uuid NOT NULL REFERENCES partner_contract_templates(id),
 partner_name varchar(160) NOT NULL,
 name varchar(160) NOT NULL CHECK (btrim(name) <> ''),
 object_key text NOT NULL UNIQUE,
 checksum char(64) NOT NULL,
 size integer NOT NULL CHECK (size BETWEEN 1 AND 10485760),
 scan_state varchar(10) NOT NULL CHECK (scan_state IN ('pending','clean','rejected','unscanned')),
 state varchar(18) NOT NULL DEFAULT 'submitted' CHECK (state IN ('submitted','changes_requested','accepted','superseded')),
 reason varchar(500),
 decided_by bigint REFERENCES users(id),
 decided_at timestamptz,
 uploaded_by bigint NOT NULL REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 version integer NOT NULL DEFAULT 1 CHECK (version > 0),
 CHECK (state <> 'changes_requested' OR btrim(coalesce(reason, '')) <> ''),
 CHECK (state NOT IN ('accepted','changes_requested') OR decided_at IS NOT NULL)
);
CREATE INDEX partner_contract_submissions_relationship ON partner_contract_submissions(partnership_id, created_at DESC);
-- At most one copy waits for a decision per relationship.
CREATE UNIQUE INDEX partner_contract_submissions_open ON partner_contract_submissions(partnership_id) WHERE state = 'submitted';

ALTER TABLE partner_setup_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_setup_profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE partner_payout_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_payout_methods FORCE ROW LEVEL SECURITY;
ALTER TABLE partner_setup_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_setup_shares FORCE ROW LEVEL SECURITY;
ALTER TABLE partner_payout_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_payout_shares FORCE ROW LEVEL SECURITY;
ALTER TABLE partner_contract_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_contract_templates FORCE ROW LEVEL SECURITY;
ALTER TABLE partner_contract_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_contract_submissions FORCE ROW LEVEL SECURITY;

-- The Partner's own records: only its members, in every state.
CREATE POLICY partner_setup_profile_own ON partner_setup_profiles FOR SELECT USING (org_id = app_org() AND app_has_membership(org_id));
CREATE POLICY partner_payout_method_own ON partner_payout_methods FOR SELECT USING (org_id = app_org() AND app_has_membership(org_id));
CREATE POLICY partner_setup_share_partner ON partner_setup_shares FOR SELECT USING (creator_org_id = app_org() AND app_has_membership(creator_org_id));
CREATE POLICY partner_payout_share_partner ON partner_payout_shares FOR SELECT USING (creator_org_id = app_org() AND app_has_membership(creator_org_id));
CREATE POLICY partner_contract_submission_partner ON partner_contract_submissions FOR SELECT
 USING (creator_org_id = app_org() AND app_has_membership(creator_org_id));
-- The Brand keeps the profile as last shared and its contracts after a relationship ends; payout only while it is active.
CREATE POLICY partner_setup_share_brand ON partner_setup_shares FOR SELECT USING (brand_org_id = app_org() AND app_has_membership(brand_org_id));
CREATE POLICY partner_payout_share_brand ON partner_payout_shares FOR SELECT
 USING (brand_org_id = app_org() AND app_has_membership(brand_org_id) AND app_partnership_sharing(partnership_id));
CREATE POLICY partner_contract_template_brand ON partner_contract_templates FOR SELECT USING (brand_org_id = app_org() AND app_has_membership(brand_org_id));
CREATE POLICY partner_contract_submission_brand ON partner_contract_submissions FOR SELECT
 USING (brand_org_id = app_org() AND app_has_membership(brand_org_id));
-- A Partner reads a Brand's default template, or its own relationship template, while the relationship is active.
CREATE POLICY partner_contract_template_partner ON partner_contract_templates FOR SELECT USING (
 app_has_membership(app_org()) AND EXISTS (SELECT 1 FROM partnerships p WHERE p.creator_org_id = app_org() AND p.brand_org_id = partner_contract_templates.brand_org_id
  AND (partner_contract_templates.partnership_id IS NULL OR partner_contract_templates.partnership_id = p.id) AND app_partnership_sharing(p.id))
);

CREATE FUNCTION app_is_partner_workspace(target uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT EXISTS (SELECT 1 FROM public.organizations WHERE id = target AND kind = 'creator' AND experience = 'partner')
$$;

CREATE FUNCTION app_partner_profile_json(target uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT jsonb_build_object('business_name', business_name, 'contact_name', contact_name, 'phone', phone, 'email', email, 'street', street,
  'city', city, 'region', region, 'postal_code', postal_code, 'country', country, 'updated_at', updated_at)
 FROM public.partner_setup_profiles WHERE org_id = target
$$;

CREATE FUNCTION app_payout_snapshot(m public.partner_payout_methods) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
 SELECT jsonb_build_object('kind', m.kind, 'bank_name', m.bank_name, 'branch', m.branch, 'holder_name', m.holder_name,
  'masked', m.masked, 'preferred', m.preferred, 'updated_at', m.updated_at)
$$;

-- Saves the Partner profile (expected 0 creates it) and refreshes the snapshot every Brand it is shared with sees.
CREATE FUNCTION app_save_setup_profile(expected integer, data jsonb) RETURNS text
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
 UPDATE public.partner_setup_shares SET profile = snapshot, updated_at = now() WHERE creator_org_id = public.app_org() AND profile IS NOT NULL;
 INSERT INTO public.audit_logs(id, org_id, actor_id, event, subject_id) VALUES (gen_random_uuid(), public.app_org(), public.app_actor(), 'partner_setup.profile_saved', public.app_org());
 RETURN 'ok';
END $$;

-- Adds (expected 0) or changes a payout method. A null secret keeps the stored one. When a shared method gets a new
-- secret or type, every Brand that sees it is flagged until an owner or admin acknowledges the change.
CREATE FUNCTION app_save_payout_method(target uuid, expected integer, data jsonb, new_secret text, new_fingerprint text, new_masked text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE current public.partner_payout_methods; saved public.partner_payout_methods; prefer boolean := coalesce((data->>'preferred')::boolean, false); moved boolean;
BEGIN
 IF NOT public.app_has_membership(public.app_org(), ARRAY['owner','admin']) OR NOT public.app_is_partner_workspace(public.app_org()) THEN RETURN 'denied'; END IF;
 IF data->>'kind' NOT IN ('bank','gcash','maya','paypal') THEN RETURN 'invalid'; END IF;
 IF expected = 0 THEN
  IF new_secret IS NULL OR new_fingerprint IS NULL OR new_masked IS NULL THEN RETURN 'invalid'; END IF;
  IF (SELECT count(*) FROM public.partner_payout_methods WHERE org_id = public.app_org()) >= 10 THEN RETURN 'limit'; END IF;
  IF prefer THEN UPDATE public.partner_payout_methods SET preferred = false WHERE org_id = public.app_org() AND preferred; END IF;
  INSERT INTO public.partner_payout_methods(id, org_id, kind, bank_name, branch, holder_name, secret, fingerprint, masked, preferred, created_by)
  VALUES (target, public.app_org(), data->>'kind', btrim(coalesce(data->>'bank_name', '')), btrim(coalesce(data->>'branch', '')),
   btrim(coalesce(data->>'holder_name', '')), new_secret, new_fingerprint, new_masked, prefer, public.app_actor()) RETURNING * INTO saved;
  INSERT INTO public.audit_logs(id, org_id, actor_id, event, subject_id) VALUES (gen_random_uuid(), public.app_org(), public.app_actor(), 'payout_method.added', target);
  RETURN 'ok';
 END IF;
 SELECT * INTO current FROM public.partner_payout_methods WHERE id = target AND org_id = public.app_org() FOR UPDATE;
 IF NOT FOUND THEN RETURN 'missing'; END IF;
 IF current.version <> expected THEN RETURN 'stale'; END IF;
 IF (new_secret IS NULL) <> (new_fingerprint IS NULL) OR (new_secret IS NULL) <> (new_masked IS NULL) THEN RETURN 'invalid'; END IF;
 IF current.kind <> data->>'kind' AND new_secret IS NULL THEN RETURN 'invalid'; END IF;
 moved := current.kind <> data->>'kind' OR (new_fingerprint IS NOT NULL AND new_fingerprint <> current.fingerprint);
 IF prefer THEN UPDATE public.partner_payout_methods SET preferred = false WHERE org_id = public.app_org() AND preferred AND id <> target; END IF;
 UPDATE public.partner_payout_methods SET kind = data->>'kind', bank_name = btrim(coalesce(data->>'bank_name', '')), branch = btrim(coalesce(data->>'branch', '')),
  holder_name = btrim(coalesce(data->>'holder_name', '')), secret = coalesce(new_secret, secret), fingerprint = coalesce(new_fingerprint, fingerprint),
  masked = coalesce(new_masked, masked),
  preferred = prefer, version = version + 1, updated_at = now()
 WHERE id = target RETURNING * INTO saved;
 UPDATE public.partner_payout_shares s SET snapshot = public.app_payout_snapshot(saved),
  changed_at = CASE WHEN moved THEN now() ELSE s.changed_at END,
  previous_masked = CASE WHEN moved THEN current.masked ELSE s.previous_masked END,
  acknowledged_at = CASE WHEN moved THEN NULL ELSE s.acknowledged_at END,
  acknowledged_by = CASE WHEN moved THEN NULL ELSE s.acknowledged_by END
 WHERE s.method_id = target;
 INSERT INTO public.audit_logs(id, org_id, actor_id, event, subject_id) VALUES (gen_random_uuid(), public.app_org(), public.app_actor(), 'payout_method.changed', target);
 RETURN 'ok';
END $$;

-- Removing a method also stops sharing it with every Brand.
CREATE FUNCTION app_remove_payout_method(target uuid, expected integer) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE current public.partner_payout_methods;
BEGIN
 IF NOT public.app_has_membership(public.app_org(), ARRAY['owner','admin']) THEN RETURN 'denied'; END IF;
 SELECT * INTO current FROM public.partner_payout_methods WHERE id = target AND org_id = public.app_org() FOR UPDATE;
 IF NOT FOUND THEN RETURN 'missing'; END IF;
 IF current.version <> expected THEN RETURN 'stale'; END IF;
 DELETE FROM public.partner_payout_shares WHERE method_id = target;
 DELETE FROM public.partner_payout_methods WHERE id = target;
 INSERT INTO public.audit_logs(id, org_id, actor_id, event, subject_id) VALUES (gen_random_uuid(), public.app_org(), public.app_actor(), 'payout_method.removed', target);
 RETURN 'ok';
END $$;

-- What a Partner shares with one Brand: its profile (or not) and one payout method (or none).
CREATE FUNCTION app_set_setup_share(relationship uuid, share_profile boolean, method uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE p public.partnerships; m public.partner_payout_methods; snapshot jsonb;
BEGIN
 IF NOT public.app_has_membership(public.app_org(), ARRAY['owner','admin']) THEN RETURN 'denied'; END IF;
 SELECT * INTO p FROM public.partnerships WHERE id = relationship AND creator_org_id = public.app_org() AND status = 'active' FOR SHARE;
 IF NOT FOUND OR NOT public.app_partnership_sharing(p.id) THEN RETURN 'unavailable'; END IF;
 IF share_profile THEN
  snapshot := public.app_partner_profile_json(public.app_org());
  IF snapshot IS NULL THEN RETURN 'profile'; END IF;
 END IF;
 IF method IS NOT NULL THEN
  SELECT * INTO m FROM public.partner_payout_methods WHERE id = method AND org_id = public.app_org();
  IF NOT FOUND THEN RETURN 'missing'; END IF;
 END IF;
 INSERT INTO public.partner_setup_shares AS s (partnership_id, brand_org_id, creator_org_id, partner_name, profile, shared_at)
 VALUES (p.id, p.brand_org_id, p.creator_org_id, p.creator_name, snapshot, CASE WHEN share_profile THEN now() END)
 ON CONFLICT (partnership_id) DO UPDATE SET profile = EXCLUDED.profile, partner_name = EXCLUDED.partner_name,
  shared_at = CASE WHEN EXCLUDED.profile IS NULL THEN NULL ELSE coalesce(s.shared_at, now()) END, updated_at = now();
 IF method IS NULL THEN
  DELETE FROM public.partner_payout_shares WHERE partnership_id = p.id;
 ELSE
  INSERT INTO public.partner_payout_shares AS s (partnership_id, brand_org_id, creator_org_id, method_id, snapshot)
  VALUES (p.id, p.brand_org_id, p.creator_org_id, m.id, public.app_payout_snapshot(m))
  ON CONFLICT (partnership_id) DO UPDATE SET snapshot = EXCLUDED.snapshot,
   -- Choosing a different method for an existing share is a change the Brand must confirm.
   changed_at = CASE WHEN s.method_id <> EXCLUDED.method_id THEN now() ELSE s.changed_at END,
   previous_masked = CASE WHEN s.method_id <> EXCLUDED.method_id THEN s.snapshot->>'masked' ELSE s.previous_masked END,
   acknowledged_at = CASE WHEN s.method_id <> EXCLUDED.method_id THEN NULL ELSE s.acknowledged_at END,
   acknowledged_by = CASE WHEN s.method_id <> EXCLUDED.method_id THEN NULL ELSE s.acknowledged_by END,
   method_id = EXCLUDED.method_id;
 END IF;
 INSERT INTO public.audit_logs(id, org_id, actor_id, event, subject_id) VALUES (gen_random_uuid(), public.app_org(), public.app_actor(), 'partner_setup.share_changed', p.id);
 RETURN 'ok';
END $$;

-- The full payout details for a Brand owner or admin, while the share and relationship are active. Every call is audited.
-- The application checks the password before calling and decrypts the returned ciphertext.
CREATE FUNCTION app_reveal_payout(relationship uuid) RETURNS TABLE(kind text, bank_name text, branch text, holder_name text, secret text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT public.app_has_membership(public.app_org(), ARRAY['owner','admin']) THEN RETURN; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.partnerships p WHERE p.id = relationship AND p.brand_org_id = public.app_org() AND p.status = 'active')
  OR NOT public.app_partnership_sharing(relationship) THEN RETURN; END IF;
 RETURN QUERY SELECT m.kind::text, m.bank_name::text, m.branch::text, m.holder_name::text, m.secret
  FROM public.partner_payout_shares s JOIN public.partner_payout_methods m ON m.id = s.method_id WHERE s.partnership_id = relationship;
 IF FOUND THEN
  INSERT INTO public.audit_logs(id, org_id, actor_id, event, subject_id) VALUES (gen_random_uuid(), public.app_org(), public.app_actor(), 'payout_method.revealed', relationship);
 END IF;
END $$;

CREATE FUNCTION app_acknowledge_payout_change(relationship uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT public.app_has_membership(public.app_org(), ARRAY['owner','admin']) THEN RETURN 'denied'; END IF;
 IF NOT public.app_partnership_sharing(relationship) THEN RETURN 'unavailable'; END IF;
 UPDATE public.partner_payout_shares SET acknowledged_at = now(), acknowledged_by = public.app_actor()
  WHERE partnership_id = relationship AND brand_org_id = public.app_org() AND changed_at IS NOT NULL AND acknowledged_at IS NULL;
 IF NOT FOUND THEN RETURN 'missing'; END IF;
 INSERT INTO public.audit_logs(id, org_id, actor_id, event, subject_id) VALUES (gen_random_uuid(), public.app_org(), public.app_actor(), 'payout_method.change_acknowledged', relationship);
 RETURN 'ok';
END $$;

-- A new template version: the Brand default (no relationship) or one for a single relationship.
CREATE FUNCTION app_record_contract_template(new_id uuid, relationship uuid, file_name text, key text, digest text, bytes integer, scan text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE next integer;
BEGIN
 IF NOT public.app_has_membership(public.app_org(), ARRAY['owner','admin'])
  OR NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = public.app_org() AND kind = 'brand') THEN RETURN 'denied'; END IF;
 IF relationship IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.partnerships WHERE id = relationship AND brand_org_id = public.app_org() AND status = 'active') THEN
  RETURN 'unavailable';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtext('partner_contract_template:' || public.app_org()::text));
 SELECT coalesce(max(version), 0) + 1 INTO next FROM public.partner_contract_templates
  WHERE brand_org_id = public.app_org() AND partnership_id IS NOT DISTINCT FROM relationship;
 INSERT INTO public.partner_contract_templates(id, brand_org_id, partnership_id, version, name, object_key, checksum, size, scan_state, uploaded_by)
 VALUES (new_id, public.app_org(), relationship, next, btrim(file_name), key, digest, bytes, scan, public.app_actor());
 INSERT INTO public.audit_logs(id, org_id, actor_id, event, subject_id) VALUES (gen_random_uuid(), public.app_org(), public.app_actor(), 'contract_template.uploaded', new_id);
 RETURN 'ok';
END $$;

-- The template a relationship signs: its own latest version, otherwise the Brand's latest default.
CREATE FUNCTION app_contract_template_for(relationship uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT t.id FROM public.partner_contract_templates t JOIN public.partnerships p ON p.id = relationship AND t.brand_org_id = p.brand_org_id
 WHERE t.partnership_id = relationship OR t.partnership_id IS NULL
 ORDER BY (t.partnership_id IS NOT NULL) DESC, t.version DESC LIMIT 1
$$;

-- The Partner returns a signed copy against the template it was shown. A copy that had changes requested is superseded.
CREATE FUNCTION app_record_contract_submission(new_id uuid, relationship uuid, template uuid, file_name text, key text, digest text, bytes integer, scan text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE p public.partnerships; latest public.partner_contract_submissions; applicable uuid;
BEGIN
 IF NOT public.app_has_membership(public.app_org(), ARRAY['owner','admin']) THEN RETURN 'denied'; END IF;
 SELECT * INTO p FROM public.partnerships WHERE id = relationship AND creator_org_id = public.app_org() AND status = 'active' FOR UPDATE;
 IF NOT FOUND OR NOT public.app_partnership_sharing(p.id) THEN RETURN 'unavailable'; END IF;
 applicable := public.app_contract_template_for(p.id);
 IF applicable IS NULL THEN RETURN 'template'; END IF;
 IF template IS DISTINCT FROM applicable THEN RETURN 'stale'; END IF;
 SELECT * INTO latest FROM public.partner_contract_submissions WHERE partnership_id = p.id AND state <> 'superseded' ORDER BY created_at DESC LIMIT 1;
 IF FOUND AND latest.state = 'submitted' THEN RETURN 'open'; END IF;
 IF FOUND AND latest.state = 'accepted' THEN RETURN 'accepted'; END IF;
 UPDATE public.partner_contract_submissions SET state = 'superseded', version = version + 1 WHERE partnership_id = p.id AND state = 'changes_requested';
 INSERT INTO public.partner_contract_submissions(id, partnership_id, brand_org_id, creator_org_id, template_id, partner_name, name, object_key, checksum, size, scan_state, uploaded_by)
 VALUES (new_id, p.id, p.brand_org_id, p.creator_org_id, template, p.creator_name, btrim(file_name), key, digest, bytes, scan, public.app_actor());
 INSERT INTO public.audit_logs(id, org_id, actor_id, event, subject_id) VALUES (gen_random_uuid(), public.app_org(), public.app_actor(), 'contract.signed_uploaded', new_id);
 RETURN 'ok';
END $$;

-- The Brand accepts a submitted copy or asks for a new one with a reason.
CREATE FUNCTION app_decide_contract(target uuid, expected integer, accept boolean, why text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE s public.partner_contract_submissions; reason_text text := nullif(btrim(coalesce(why, '')), '');
BEGIN
 IF NOT public.app_has_membership(public.app_org(), ARRAY['owner','admin']) THEN RETURN 'denied'; END IF;
 SELECT * INTO s FROM public.partner_contract_submissions WHERE id = target AND brand_org_id = public.app_org() FOR UPDATE;
 IF NOT FOUND THEN RETURN 'missing'; END IF;
 IF s.version <> expected OR s.state <> 'submitted' THEN RETURN 'stale'; END IF;
 IF NOT public.app_partnership_sharing(s.partnership_id) THEN RETURN 'unavailable'; END IF;
 IF NOT accept AND reason_text IS NULL THEN RETURN 'reason'; END IF;
 IF accept AND s.scan_state NOT IN ('clean','unscanned') THEN RETURN 'scan'; END IF;
 UPDATE public.partner_contract_submissions SET state = CASE WHEN accept THEN 'accepted' ELSE 'changes_requested' END,
  reason = CASE WHEN accept THEN NULL ELSE reason_text END, decided_by = public.app_actor(), decided_at = now(), version = version + 1
 WHERE id = target;
 INSERT INTO public.audit_logs(id, org_id, actor_id, event, subject_id)
 VALUES (gen_random_uuid(), public.app_org(), public.app_actor(), CASE WHEN accept THEN 'contract.accepted' ELSE 'contract.changes_requested' END, target);
 RETURN 'ok';
END $$;

-- Records the scan result of a template or signed copy the current workspace can see. Clean and rejected are final.
CREATE FUNCTION app_set_partner_file_scan(file_kind text, target uuid, result text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF result NOT IN ('pending','clean','rejected') OR NOT public.app_has_membership(public.app_org()) THEN RETURN 'denied'; END IF;
 IF file_kind = 'template' THEN
  UPDATE public.partner_contract_templates SET scan_state = result WHERE id = target AND scan_state = 'pending'
   AND (brand_org_id = public.app_org() OR id = ANY(SELECT public.app_contract_template_for(p.id) FROM public.partnerships p
    WHERE p.creator_org_id = public.app_org() AND public.app_partnership_sharing(p.id)));
 ELSIF file_kind = 'submission' THEN
  UPDATE public.partner_contract_submissions SET scan_state = result WHERE id = target AND scan_state = 'pending'
   AND (brand_org_id = public.app_org() OR creator_org_id = public.app_org());
 ELSE RETURN 'denied'; END IF;
 RETURN CASE WHEN FOUND THEN 'ok' ELSE 'missing' END;
END $$;

REVOKE ALL ON FUNCTION app_is_partner_workspace(uuid), app_partner_profile_json(uuid), app_payout_snapshot(public.partner_payout_methods),
 app_save_setup_profile(integer,jsonb), app_save_payout_method(uuid,integer,jsonb,text,text,text), app_remove_payout_method(uuid,integer),
 app_set_setup_share(uuid,boolean,uuid), app_reveal_payout(uuid), app_acknowledge_payout_change(uuid),
 app_record_contract_template(uuid,uuid,text,text,text,integer,text), app_contract_template_for(uuid),
 app_record_contract_submission(uuid,uuid,uuid,text,text,text,integer,text), app_decide_contract(uuid,integer,boolean,text),
 app_set_partner_file_scan(text,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_contract_template_for(uuid), app_save_setup_profile(integer,jsonb), app_save_payout_method(uuid,integer,jsonb,text,text,text),
 app_remove_payout_method(uuid,integer), app_set_setup_share(uuid,boolean,uuid), app_reveal_payout(uuid), app_acknowledge_payout_change(uuid),
 app_record_contract_template(uuid,uuid,text,text,text,integer,text), app_record_contract_submission(uuid,uuid,uuid,text,text,text,integer,text),
 app_decide_contract(uuid,integer,boolean,text), app_set_partner_file_scan(text,uuid,text) TO weavdash_app;
GRANT SELECT ON partner_setup_profiles, partner_payout_methods, partner_setup_shares, partner_payout_shares,
 partner_contract_templates, partner_contract_submissions TO weavdash_app;
