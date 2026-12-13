-- M6-05 S3-01 one-off repair, loaded only by its migration. Before the fix, a profile save also refreshed the snapshots
-- of ended relationships, so a former Brand could hold details it was never given. The copy as last shared is not
-- kept anywhere, so such snapshots are cleared rather than restored (Confirmed, user decision 2026-12-12).
-- A row qualifies only when its last write was a profile save after the relationship ended: a profile save records an
-- audit entry with the same transaction time as the snapshot's updated_at. Sharing changes made while the relationship
-- was active are left alone. The Brand keeps its contracts with the Partner; a relationship with neither a profile nor
-- contracts leaves the Brand's list of ended partners.
UPDATE public.partner_setup_shares s SET profile = NULL, shared_at = NULL
FROM public.partnerships p
WHERE p.id = s.partnership_id AND p.status = 'revoked' AND s.profile IS NOT NULL AND s.updated_at > p.revoked_at
  AND EXISTS (SELECT 1 FROM public.audit_logs a WHERE a.org_id = s.creator_org_id AND a.event = 'partner_setup.profile_saved'
   AND a.occurred_at = s.updated_at);
