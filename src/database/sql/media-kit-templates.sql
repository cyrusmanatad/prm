-- Media kit templates and structured sections (D48). The template only selects a public layout; sections hold
-- creator-entered audience figures, rates or services and brand partners or clients. Shape and limits are
-- validated by the application; the database bounds type and size.
ALTER TABLE media_kits
    ADD COLUMN template varchar(32) NOT NULL DEFAULT 'classic',
    ADD COLUMN sections jsonb NOT NULL DEFAULT '{}'::jsonb,
    ADD CONSTRAINT media_kits_template_check CHECK (template IN ('classic','spotlight','minimal')),
    ADD CONSTRAINT media_kits_sections_check CHECK (jsonb_typeof(sections)='object' AND pg_column_size(sections)<=32768);

-- The public layout of a published, consented kit: its template and only the sections the creator turned on.
-- Separate from app_public_kit so the view counter is incremented once per page.
CREATE FUNCTION app_public_kit_layout(target uuid) RETURNS TABLE(template varchar, sections jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 PERFORM public.app_privacy_lock_access(NULL,(SELECT org_id FROM public.media_kits WHERE id=target));
 IF public.app_workspace_closing((SELECT org_id FROM public.media_kits WHERE id=target)) THEN RETURN; END IF;
 RETURN QUERY SELECT k.template,
    (SELECT coalesce(jsonb_object_agg(s.key, s.value), '{}'::jsonb) FROM jsonb_each(k.sections) s
        WHERE s.key IN ('audience','rates','partners') AND jsonb_typeof(s.value)='object' AND s.value->>'visible'='true')
    FROM public.media_kits k WHERE k.id=target AND k.published AND k.consented_at IS NOT NULL;
END $$;
REVOKE ALL ON FUNCTION app_public_kit_layout(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_public_kit_layout(uuid) TO weavdash_app;
