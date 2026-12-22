-- Permission-gated archive of official announcements with aggregate-only delivery metrics.
-- No recipient identities, message bodies, or per-user read receipts are returned.
-- A fixed audit reason records access without collecting extra free-text personal data.
create or replace function public.gosvt_platform_list_announcements(
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  announcement_id uuid,
  title_ar text,
  title_fr text,
  title_en text,
  audience_roles text[],
  recipient_count integer,
  read_count bigint,
  unread_count bigint,
  created_by uuid,
  created_at timestamptz,
  published_at timestamptz,
  total_count bigint
)
language plpgsql volatile security definer
set search_path = pg_catalog, public, gosvt_governance_private
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
begin
  if (select auth.uid()) is null
     or not (
       gosvt_governance_private.platform_has_permission('communications.send')
       or gosvt_governance_private.platform_has_permission('audit.read')
     ) then
    raise exception 'platform_announcement_archive_not_authorized' using errcode = '42501';
  end if;
  if v_offset > 100000 then
    raise exception 'platform_announcement_archive_offset_invalid' using errcode = '22023';
  end if;

  perform gosvt_governance_private.platform_audit_append(
    'platform.announcement_archive_viewed',
    'platform_announcement_archive',
    null,
    'Viewed aggregate official-announcement archive',
    jsonb_build_object('limit', v_limit, 'offset', v_offset)
  );

  return query
    select a.id, a.title_ar, a.title_fr, a.title_en, a.audience_roles,
           a.recipient_count,
           (count(d.id) filter (where d.read_at is not null))::bigint,
           (count(d.id) filter (where d.read_at is null))::bigint,
           a.created_by, a.created_at, a.published_at,
           count(*) over()::bigint
    from public.platform_announcements a
    left join public.platform_announcement_deliveries d
      on d.announcement_id = a.id
    group by a.id
    order by a.published_at desc, a.id desc
    limit v_limit offset v_offset;
end;
$$;
revoke all on function public.gosvt_platform_list_announcements(integer, integer) from public, anon;
grant execute on function public.gosvt_platform_list_announcements(integer, integer) to authenticated;

comment on function public.gosvt_platform_list_announcements(integer, integer) is
  'Audited platform announcement archive. Returns announcement metadata and aggregate read counts only; never recipient identities or message bodies.';
