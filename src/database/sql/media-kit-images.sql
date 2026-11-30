-- Media kit portfolio images (D48 part 2). Bytes live in private storage (key media-kit/{org}/{uuid}) after the
-- application decodes and re-encodes them; rows hold only metadata. Visitors reach an image only through the
-- application while the kit is published and consented, never through a public bucket or storage URL.
CREATE TABLE media_kit_images (
    id uuid PRIMARY KEY,
    org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    kit_id uuid NOT NULL REFERENCES media_kits(id) ON DELETE CASCADE,
    object_key varchar(255) NOT NULL UNIQUE,
    checksum char(64) NOT NULL,
    size integer NOT NULL CHECK (size > 0 AND size <= 6291456),
    mime varchar(20) NOT NULL CHECK (mime IN ('image/jpeg','image/png')),
    width integer NOT NULL CHECK (width BETWEEN 1 AND 1600),
    height integer NOT NULL CHECK (height BETWEEN 1 AND 1600),
    alt varchar(160) NOT NULL CHECK (length(btrim(alt)) > 0),
    caption varchar(200) NOT NULL DEFAULT '',
    position smallint NOT NULL CHECK (position BETWEEN 0 AND 11),
    scan_state varchar(12) NOT NULL DEFAULT 'pending' CHECK (scan_state IN ('pending','clean','rejected','unscanned')),
    version integer NOT NULL DEFAULT 1,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX media_kit_images_kit ON media_kit_images(kit_id, position, created_at);
CREATE INDEX media_kit_images_org ON media_kit_images(org_id);
ALTER TABLE media_kit_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_kit_images FORCE ROW LEVEL SECURITY;
CREATE POLICY media_kit_images_read ON media_kit_images FOR SELECT USING(org_id=app_org() AND app_has_membership(org_id));
CREATE POLICY media_kit_images_insert ON media_kit_images FOR INSERT WITH CHECK(org_id=app_org() AND app_has_membership(org_id,ARRAY['owner','admin','manager','member'])
    AND EXISTS(SELECT 1 FROM media_kits k WHERE k.id=kit_id AND k.org_id=media_kit_images.org_id));
CREATE POLICY media_kit_images_update ON media_kit_images FOR UPDATE USING(org_id=app_org() AND app_has_membership(org_id,ARRAY['owner','admin','manager','member']))
    WITH CHECK(org_id=app_org() AND app_has_membership(org_id,ARRAY['owner','admin','manager','member']));
CREATE POLICY media_kit_images_delete ON media_kit_images FOR DELETE USING(org_id=app_org() AND app_has_membership(org_id,ARRAY['owner','admin','manager','member']));
-- Scan results are recorded by the application before anything is shown, so the row is never visible as clean
-- unless the scanner said so; the runtime cannot rewrite the file reference or checksum after upload.
CREATE FUNCTION app_media_kit_image_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.object_key<>OLD.object_key OR NEW.checksum<>OLD.checksum OR NEW.size<>OLD.size OR NEW.mime<>OLD.mime OR NEW.org_id<>OLD.org_id OR NEW.kit_id<>OLD.kit_id
    OR NEW.width<>OLD.width OR NEW.height<>OLD.height THEN
  RAISE EXCEPTION 'Image files cannot be changed after upload.' USING ERRCODE='22000';
 END IF;
 IF NEW.scan_state<>OLD.scan_state AND OLD.scan_state<>'pending' THEN
  RAISE EXCEPTION 'A scan result is final.' USING ERRCODE='22000';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER media_kit_image_immutable BEFORE UPDATE ON media_kit_images FOR EACH ROW EXECUTE FUNCTION app_media_kit_image_immutable();
-- An expired Professional workspace keeps its images readable but cannot change them (as with media_kits).
CREATE TRIGGER professional_access BEFORE INSERT OR UPDATE OR DELETE ON media_kit_images FOR EACH ROW EXECUTE FUNCTION app_professional_write_guard();
CREATE CONSTRAINT TRIGGER professional_commit_access AFTER INSERT OR UPDATE OR DELETE ON media_kit_images DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION app_professional_write_guard();

-- Public projections. Both return nothing unless the kit is published and consented and the workspace is not closing.
CREATE FUNCTION app_public_kit_images(target uuid) RETURNS TABLE(id uuid, alt varchar, caption varchar, width integer, height integer, scan_state varchar)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 PERFORM public.app_privacy_lock_access(NULL,(SELECT org_id FROM public.media_kits WHERE media_kits.id=target));
 IF public.app_workspace_closing((SELECT org_id FROM public.media_kits WHERE media_kits.id=target)) THEN RETURN; END IF;
 RETURN QUERY SELECT i.id,i.alt,i.caption,i.width,i.height,i.scan_state FROM public.media_kit_images i JOIN public.media_kits k ON k.id=i.kit_id AND k.org_id=i.org_id
    WHERE k.id=target AND k.published AND k.consented_at IS NOT NULL ORDER BY i.position,i.created_at,i.id;
END $$;
CREATE FUNCTION app_public_kit_image(target uuid, image uuid) RETURNS TABLE(object_key varchar, checksum char, mime varchar, size integer, scan_state varchar)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 PERFORM public.app_privacy_lock_access(NULL,(SELECT org_id FROM public.media_kits WHERE media_kits.id=target));
 IF public.app_workspace_closing((SELECT org_id FROM public.media_kits WHERE media_kits.id=target)) THEN RETURN; END IF;
 RETURN QUERY SELECT i.object_key,i.checksum,i.mime,i.size,i.scan_state FROM public.media_kit_images i JOIN public.media_kits k ON k.id=i.kit_id AND k.org_id=i.org_id
    WHERE k.id=target AND i.id=image AND k.published AND k.consented_at IS NOT NULL;
END $$;
REVOKE ALL ON FUNCTION app_media_kit_image_immutable(), app_public_kit_images(uuid), app_public_kit_image(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_public_kit_images(uuid), app_public_kit_image(uuid,uuid) TO weavdash_app;

-- The portfolio section joins the layout projection.
CREATE OR REPLACE FUNCTION app_public_kit_layout(target uuid) RETURNS TABLE(template varchar, sections jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 PERFORM public.app_privacy_lock_access(NULL,(SELECT org_id FROM public.media_kits WHERE id=target));
 IF public.app_workspace_closing((SELECT org_id FROM public.media_kits WHERE id=target)) THEN RETURN; END IF;
 RETURN QUERY SELECT k.template,
    (SELECT coalesce(jsonb_object_agg(s.key, s.value), '{}'::jsonb) FROM jsonb_each(k.sections) s
        WHERE s.key IN ('audience','rates','partners','portfolio') AND jsonb_typeof(s.value)='object' AND s.value->>'visible'='true')
    FROM public.media_kits k WHERE k.id=target AND k.published AND k.consented_at IS NOT NULL;
END $$;
