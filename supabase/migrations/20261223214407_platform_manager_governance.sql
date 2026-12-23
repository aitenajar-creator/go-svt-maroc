-- Platform manager governance foundation.
-- Platform owner remains profiles.role = 'admin'. School roles are unchanged.
-- Managers receive explicit capabilities; they never inherit gosvt_platform_admin().

create schema if not exists gosvt_governance_private;
revoke all on schema gosvt_governance_private from public, anon, authenticated;

create table if not exists public.platform_staff_roles (
  user_id uuid primary key references public.profiles(id) on delete restrict,
  permissions text[] not null default '{}',
  is_active boolean not null default true,
  granted_by uuid not null references public.profiles(id) on delete restrict,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  constraint platform_staff_roles_permissions_valid check (
    permissions <@ array[
      'chat.review',
      'audit.read',
      'platform.overview',
      'schools.read',
      'schools.manage',
      'communications.send'
    ]::text[]
    and array_position(permissions, null) is null
  ),
  constraint platform_staff_roles_revocation_consistent check (
    (is_active and revoked_at is null) or (not is_active and revoked_at is not null)
  )
);

alter table public.platform_staff_roles enable row level security;
revoke all on public.platform_staff_roles from public, anon, authenticated;
revoke all on public.platform_staff_roles from anon, authenticated;
-- Intentionally no client-facing policies or grants. All writes go through the owner-only RPC.

-- Conversation review stays disabled until a separate, reviewed rollout confirms
-- that the platform privacy notice has been published to all affected users.
create table if not exists public.platform_governance_settings (
  singleton boolean primary key default true check (singleton),
  chat_review_enabled boolean not null default false,
  chat_review_notice_version text,
  updated_at timestamptz not null default now(),
  constraint platform_governance_notice_required check (
    chat_review_enabled = false or nullif(btrim(chat_review_notice_version), '') is not null
  )
);
insert into public.platform_governance_settings(singleton, chat_review_enabled)
values (true, false)
on conflict (singleton) do nothing;
alter table public.platform_governance_settings enable row level security;
revoke all on public.platform_governance_settings from public, anon, authenticated;
-- Keep the explicit anon/authenticated revoke visible to the repository RLS guard.
revoke all on public.platform_governance_settings from anon, authenticated;

create table if not exists public.platform_governance_audit (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null check (char_length(action) between 3 and 100),
  target_type text not null check (char_length(target_type) between 2 and 80),
  target_id text,
  reason text,
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object' and octet_length(metadata::text) <= 8000),
  created_at timestamptz not null default now()
);
create index if not exists platform_governance_audit_created_idx
  on public.platform_governance_audit(created_at desc);
create index if not exists platform_governance_audit_actor_idx
  on public.platform_governance_audit(actor_id, created_at desc);

alter table public.platform_governance_audit enable row level security;
revoke all on public.platform_governance_audit from public, anon, authenticated;
grant select on public.platform_governance_audit to authenticated;

create or replace function gosvt_governance_private.platform_owner()
returns boolean
language sql stable security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role::text = 'admin'
  );
$$;
revoke all on function gosvt_governance_private.platform_owner() from public, anon, authenticated;

create or replace function gosvt_governance_private.platform_has_permission(p_permission text)
returns boolean
language sql stable security definer
set search_path = pg_catalog, public
as $$
  select gosvt_governance_private.platform_owner()
    or exists (
      select 1
      from public.platform_staff_roles r
      where r.user_id = (select auth.uid())
        and r.is_active
        and p_permission = any(r.permissions)
    );
$$;
revoke all on function gosvt_governance_private.platform_has_permission(text) from public, anon, authenticated;

create or replace function public.gosvt_platform_has_permission(p_permission text)
returns boolean
language sql stable security definer
set search_path = pg_catalog, public, gosvt_governance_private
as $$
  select coalesce(
    p_permission = any(array[
      'chat.review','audit.read','platform.overview','schools.read','schools.manage','communications.send'
    ]::text[])
    and gosvt_governance_private.platform_has_permission(p_permission),
    false
  );
$$;
revoke all on function public.gosvt_platform_has_permission(text) from public, anon;
grant execute on function public.gosvt_platform_has_permission(text) to authenticated;

create or replace function gosvt_governance_private.platform_audit_append(
  p_action text,
  p_target_type text,
  p_target_id text,
  p_reason text,
  p_metadata jsonb default '{}'::jsonb
)
returns bigint
language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare v_id bigint;
begin
  insert into public.platform_governance_audit(actor_id, action, target_type, target_id, reason, metadata)
  values ((select auth.uid()), p_action, p_target_type, p_target_id, p_reason, coalesce(p_metadata, '{}'::jsonb))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function gosvt_governance_private.platform_audit_append(text,text,text,text,jsonb) from public, anon, authenticated;

create or replace function gosvt_governance_private.platform_audit_immutable()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  raise exception 'platform_governance_audit_is_append_only' using errcode = '42501';
end;
$$;
revoke all on function gosvt_governance_private.platform_audit_immutable() from public, anon, authenticated;

drop trigger if exists platform_governance_audit_no_mutation on public.platform_governance_audit;
create trigger platform_governance_audit_no_mutation
before update or delete on public.platform_governance_audit
for each row execute function gosvt_governance_private.platform_audit_immutable();

create policy platform_governance_audit_read
on public.platform_governance_audit
for select to authenticated
using ((select public.gosvt_platform_has_permission('audit.read')));

create or replace function public.gosvt_platform_set_manager(
  p_user_id uuid,
  p_permissions text[],
  p_is_active boolean,
  p_reason text
)
returns void
language plpgsql security definer
set search_path = pg_catalog, public, gosvt_governance_private
as $$
declare
  v_allowed text[] := array['chat.review','audit.read','platform.overview','schools.read','schools.manage','communications.send']::text[];
  v_permissions text[] := coalesce(p_permissions, '{}'::text[]);
begin
  if (select auth.uid()) is null or not gosvt_governance_private.platform_owner() then
    raise exception 'owner_only' using errcode = '42501';
  end if;
  if p_user_id is null or p_user_id = (select auth.uid()) then
    raise exception 'invalid_manager_target' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_user_id and p.role::text <> 'admin') then
    raise exception 'manager_target_not_found_or_owner' using errcode = '22023';
  end if;
  if p_is_active is null or not (v_permissions <@ v_allowed)
     or ('schools.manage' = any(v_permissions) and not ('schools.read' = any(v_permissions)))
     or array_position(v_permissions, null) is not null
     or cardinality(v_permissions) <> cardinality(array(select distinct unnest(v_permissions))) then
    raise exception 'invalid_manager_permissions' using errcode = '22023';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 10 and 1000 then
    raise exception 'administrative_reason_required' using errcode = '22023';
  end if;

  insert into public.platform_staff_roles(user_id, permissions, is_active, granted_by, granted_at, revoked_at)
  values (p_user_id, v_permissions, p_is_active, (select auth.uid()), now(),
          case when p_is_active then null else now() end)
  on conflict (user_id) do update
    set permissions = excluded.permissions,
        is_active = excluded.is_active,
        granted_by = excluded.granted_by,
        granted_at = now(),
        revoked_at = case when excluded.is_active then null else now() end;

  perform gosvt_governance_private.platform_audit_append(
    case when p_is_active then 'platform_manager.granted_or_updated' else 'platform_manager.revoked' end,
    'profile', p_user_id::text, btrim(p_reason),
    jsonb_build_object('permissions', v_permissions, 'active', p_is_active)
  );
end;
$$;
revoke all on function public.gosvt_platform_set_manager(uuid,text[],boolean,text) from public, anon;
grant execute on function public.gosvt_platform_set_manager(uuid,text[],boolean,text) to authenticated;


create or replace function public.gosvt_platform_list_managers()
returns table (
  user_id uuid,
  display_name text,
  permissions text[],
  is_active boolean,
  granted_by uuid,
  granted_at timestamptz,
  revoked_at timestamptz
)
language plpgsql security definer
set search_path = pg_catalog, public, gosvt_governance_private
as $$
begin
  if (select auth.uid()) is null or not gosvt_governance_private.platform_owner() then
    raise exception 'owner_only' using errcode = '42501';
  end if;
  return query
    select r.user_id, p.display_name, r.permissions, r.is_active,
           r.granted_by, r.granted_at, r.revoked_at
    from public.platform_staff_roles r
    join public.profiles p on p.id = r.user_id
    order by r.granted_at desc, p.display_name;
end;
$$;
revoke all on function public.gosvt_platform_list_managers() from public, anon;
grant execute on function public.gosvt_platform_list_managers() to authenticated;

create or replace function public.gosvt_platform_my_permissions()
returns text[]
language sql stable security definer
set search_path = pg_catalog, public, gosvt_governance_private
as $$
  select case
    when gosvt_governance_private.platform_owner() then array['chat.review','audit.read','platform.overview','schools.read','schools.manage','communications.send']::text[]
    else coalesce((
      select r.permissions from public.platform_staff_roles r
      where r.user_id = (select auth.uid()) and r.is_active
    ), '{}'::text[])
  end;
$$;
revoke all on function public.gosvt_platform_my_permissions() from public, anon;
grant execute on function public.gosvt_platform_my_permissions() to authenticated;



-- Read-only institution directory for explicitly delegated platform managers.
-- Returns school metadata and aggregate counts only; no staff, learner or guardian PII.
create or replace function public.gosvt_platform_list_schools(
  p_search text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  school_id uuid, school_name text, school_slug text, school_status text,
  school_created_at timestamptz, classes_count bigint, memberships_count bigint,
  homework_count bigint, total_count bigint
)
language plpgsql volatile security definer
set search_path = pg_catalog, public, gosvt_governance_private
as $$
declare
  v_search text := nullif(btrim(p_search), '');
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
begin
  if (select auth.uid()) is null
     or not gosvt_governance_private.platform_has_permission('schools.read') then
    raise exception 'platform_schools_not_authorized' using errcode = '42501';
  end if;
  perform gosvt_governance_private.platform_audit_append(
    'platform.schools_directory_viewed', 'platform', 'schools_directory',
    'Authorized institution directory access',
    jsonb_build_object('search_used', v_search is not null, 'limit', v_limit, 'offset', v_offset)
  );
  return query
    select s.id, s.name, s.slug, s.status, s.created_at,
      coalesce(c.classes_count, 0), coalesce(m.memberships_count, 0),
      coalesce(h.homework_count, 0), count(*) over()::bigint
    from public.virtual_schools s
    left join (
      select sc.school_id, count(*)::bigint as classes_count
      from public.school_classes sc group by sc.school_id
    ) c on c.school_id = s.id
    left join (
      select sm.school_id, count(*)::bigint as memberships_count
      from public.school_memberships sm group by sm.school_id
    ) m on m.school_id = s.id
    left join (
      select sh.school_id, count(*)::bigint as homework_count
      from public.school_homework sh group by sh.school_id
    ) h on h.school_id = s.id
    where v_search is null
       or position(lower(v_search) in lower(s.name)) > 0
       or position(lower(v_search) in lower(s.slug)) > 0
    order by s.created_at desc, s.name asc
    limit v_limit offset v_offset;
end;
$$;revoke all on function public.gosvt_platform_list_schools(text,integer,integer) from public, anon;
grant execute on function public.gosvt_platform_list_schools(text,integer,integer) to authenticated;

-- Per-school administrative detail: aggregate-only, read-only and audited.
create or replace function public.gosvt_platform_school_detail(p_school_id uuid)
returns table (
  school_id uuid, school_name text, school_slug text,
  school_timezone text, school_status text, school_created_at timestamptz,
  classes_total bigint, classes_active bigint, classes_paused bigint, classes_archived bigint,
  memberships_total bigint, memberships_active bigint, memberships_invited bigint,
  memberships_suspended bigint, memberships_left bigint,
  students_total bigint, teachers_total bigint, guardians_total bigint,
  homework_total bigint, homework_published bigint,
  submissions_total bigint, submissions_graded bigint,
  assessments_total bigint, assessments_published bigint,
  attendance_total bigint
)
language plpgsql volatile security definer
set search_path = pg_catalog, public, gosvt_governance_private
as $$
begin
  if (select auth.uid()) is null
     or not gosvt_governance_private.platform_has_permission('schools.read') then
    raise exception 'platform_schools_not_authorized' using errcode = '42501';
  end if;
  if p_school_id is null or not exists (
    select 1 from public.virtual_schools s where s.id = p_school_id
  ) then
    raise exception 'school_not_found' using errcode = '22023';
  end if;

  perform gosvt_governance_private.platform_audit_append(
    'platform.school_detail_viewed', 'virtual_school', p_school_id::text,
    'Authorized institution detail access',
    jsonb_build_object('scope', 'aggregate_only')
  );

  return query
  select s.id, s.name, s.slug, s.timezone, s.status, s.created_at,
    (select count(*) from public.school_classes c where c.school_id = s.id),
    (select count(*) from public.school_classes c where c.school_id = s.id and c.status = 'active'),
    (select count(*) from public.school_classes c where c.school_id = s.id and c.status = 'paused'),
    (select count(*) from public.school_classes c where c.school_id = s.id and c.status = 'archived'),
    (select count(*) from public.school_memberships m where m.school_id = s.id),
    (select count(*) from public.school_memberships m where m.school_id = s.id and m.status = 'active'),
    (select count(*) from public.school_memberships m where m.school_id = s.id and m.status = 'invited'),
    (select count(*) from public.school_memberships m where m.school_id = s.id and m.status = 'suspended'),
    (select count(*) from public.school_memberships m where m.school_id = s.id and m.status = 'left'),
    (select count(*) from public.school_memberships m where m.school_id = s.id and m.role = 'student' and m.status = 'active'),
    (select count(*) from public.school_memberships m where m.school_id = s.id and m.role = 'teacher' and m.status = 'active'),
    (select count(*) from public.school_memberships m where m.school_id = s.id and m.role = 'guardian' and m.status = 'active'),
    (select count(*) from public.school_homework h where h.school_id = s.id),
    (select count(*) from public.school_homework h where h.school_id = s.id and h.is_published),
    (select count(*) from public.school_homework_submissions sub where sub.school_id = s.id),
    (select count(*) from public.school_homework_submissions sub where sub.school_id = s.id and sub.status = 'graded'),
    (select count(*) from public.school_assessments a where a.school_id = s.id),
    (select count(*) from public.school_assessments a where a.school_id = s.id and a.is_published),
    (select count(*) from public.school_attendance_records ar where ar.school_id = s.id)
  from public.virtual_schools s
  where s.id = p_school_id;
end;
$$;

revoke all on function public.gosvt_platform_school_detail(uuid) from public, anon;
grant execute on function public.gosvt_platform_school_detail(uuid) to authenticated;

-- Aggregate-only platform overview. No names, emails, message bodies, or learner records
-- are exposed by this endpoint.
create or replace function public.gosvt_platform_overview()
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, gosvt_governance_private
as $$
declare
  v_result jsonb;
begin
  if (select auth.uid()) is null
     or not gosvt_governance_private.platform_has_permission('platform.overview') then
    raise exception 'platform_overview_not_authorized' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'profiles_total', (select count(*) from public.profiles),
    'students_total', (select count(*) from public.profiles where role = 'student'),
    'teachers_total', (select count(*) from public.profiles where role = 'teacher'),
    'schools_total', (select count(*) from public.virtual_schools),
    'classes_total', (select count(*) from public.school_classes),
    'memberships_total', (select count(*) from public.school_memberships),
    'homework_total', (select count(*) from public.school_homework),
    'homework_published', (select count(*) from public.school_homework where is_published),
    'submissions_total', (select count(*) from public.school_homework_submissions),
    'assessments_total', (select count(*) from public.school_assessments),
    'attendance_records_total', (select count(*) from public.school_attendance_records),
    'guardian_links_total', (select count(*) from public.school_guardian_students)
  ) into v_result;

  perform gosvt_governance_private.platform_audit_append(
    'platform.overview_viewed', 'platform', 'aggregate_overview',
    'Authorized aggregate platform overview access', '{}'::jsonb
  );
  return v_result;
end;
$$;
revoke all on function public.gosvt_platform_overview() from public, anon;
grant execute on function public.gosvt_platform_overview() to authenticated;

create or replace function public.gosvt_platform_review_chat(
  p_conversation_kind text,
  p_conversation_id uuid,
  p_reason text,
  p_limit integer default 100
)
returns table (
  conversation_kind text,
  conversation_id uuid,
  message_id uuid,
  sender_id uuid,
  message_body text,
  message_created_at timestamptz
)
language plpgsql security definer
set search_path = pg_catalog, public, gosvt_governance_private
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 100), 1), 200);
begin
  if (select auth.uid()) is null or not gosvt_governance_private.platform_has_permission('chat.review') then
    raise exception 'chat_review_not_authorized' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.platform_governance_settings s
    where s.singleton and s.chat_review_enabled
      and nullif(btrim(s.chat_review_notice_version), '') is not null
  ) then
    raise exception 'chat_review_policy_not_enabled' using errcode = '55000';
  end if;
  if p_conversation_id is null
     or p_conversation_kind is null
     or p_conversation_kind not in ('direct','group')
     or p_reason is null
     or char_length(btrim(p_reason)) not between 20 and 1000 then
    raise exception 'conversation_review_reason_required' using errcode = '22023';
  end if;

  if p_conversation_kind = 'direct' then
    if not exists (select 1 from public.chat_conversations c where c.id = p_conversation_id) then
      raise exception 'conversation_not_found' using errcode = 'P0002';
    end if;
    perform gosvt_governance_private.platform_audit_append(
      'chat.reviewed', 'direct_conversation', p_conversation_id::text, btrim(p_reason),
      jsonb_build_object('limit', v_limit)
    );
    return query
      select 'direct'::text, m.conversation_id, m.id, m.sender_id, m.body, m.created_at
      from public.chat_messages m
      where m.conversation_id = p_conversation_id
      order by m.created_at desc
      limit v_limit;
  else
    if not exists (select 1 from public.chat_group_conversations c where c.id = p_conversation_id) then
      raise exception 'conversation_not_found' using errcode = 'P0002';
    end if;
    perform gosvt_governance_private.platform_audit_append(
      'chat.reviewed', 'group_conversation', p_conversation_id::text, btrim(p_reason),
      jsonb_build_object('limit', v_limit)
    );
    return query
      select 'group'::text, m.group_id, m.id, m.sender_id, m.body, m.created_at
      from public.chat_group_messages m
      where m.group_id = p_conversation_id
      order by m.created_at desc
      limit v_limit;
  end if;
end;
$$;
revoke all on function public.gosvt_platform_review_chat(text,uuid,text,integer) from public, anon;
grant execute on function public.gosvt_platform_review_chat(text,uuid,text,integer) to authenticated;
