-- Platform-wide, multilingual announcements with private per-user delivery receipts.
-- The canonical announcement and recipient fan-out are writable only through RPCs.
alter table public.platform_staff_roles
  drop constraint if exists platform_staff_roles_permissions_valid;

alter table public.platform_staff_roles
  add constraint platform_staff_roles_permissions_valid check (
    permissions <@ array[
      'chat.review',
      'audit.read',
      'platform.overview',
      'schools.read',
      'schools.manage',
      'communications.send'
    ]::text[]
    and array_position(permissions, null) is null
    and (
      not ('schools.manage' = any(permissions))
      or 'schools.read' = any(permissions)
    )
  );

create table if not exists public.platform_announcements (
  id uuid primary key default gen_random_uuid(),
  title_ar text not null check (char_length(btrim(title_ar)) between 3 and 180),
  body_ar text not null check (char_length(btrim(body_ar)) between 1 and 5000),
  title_fr text not null check (char_length(btrim(title_fr)) between 3 and 180),
  body_fr text not null check (char_length(btrim(body_fr)) between 1 and 5000),
  title_en text not null check (char_length(btrim(title_en)) between 3 and 180),
  body_en text not null check (char_length(btrim(body_en)) between 1 and 5000),
  audience_roles text[] not null,
  recipient_count integer not null default 0 check (recipient_count between 0 and 5000),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  published_at timestamptz not null default now(),
  constraint platform_announcements_audience_valid check (
    cardinality(audience_roles) > 0
    and audience_roles <@ array[
      'student','teacher','guardian','school_owner','school_admin',
      'academic_director','coordinator','finance_manager'
    ]::text[]
    and array_position(audience_roles, null) is null
  )
);
create index if not exists platform_announcements_published_idx
  on public.platform_announcements(published_at desc);

create table if not exists public.platform_announcement_deliveries (
  id uuid primary key default gen_random_uuid(),
  announcement_id uuid not null references public.platform_announcements(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (announcement_id, user_id)
);
create index if not exists platform_announcement_deliveries_user_idx
  on public.platform_announcement_deliveries(user_id, created_at desc);

alter table public.platform_announcements enable row level security;
alter table public.platform_announcement_deliveries enable row level security;
revoke all on public.platform_announcements from public, anon, authenticated;
revoke all on public.platform_announcements from anon, authenticated;
revoke all on public.platform_announcement_deliveries from public, anon, authenticated;
grant select on public.platform_announcement_deliveries to authenticated;

drop policy if exists platform_announcement_deliveries_read_own
  on public.platform_announcement_deliveries;
create policy platform_announcement_deliveries_read_own
  on public.platform_announcement_deliveries
  for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.gosvt_platform_has_permission(p_permission text)
returns boolean
language sql stable security definer
set search_path = pg_catalog, public, gosvt_governance_private
as $$
  select coalesce(
    p_permission = any(array[
      'chat.review','audit.read','platform.overview','schools.read',
      'schools.manage','communications.send'
    ]::text[])
    and gosvt_governance_private.platform_has_permission(p_permission),
    false
  );
$$;
revoke all on function public.gosvt_platform_has_permission(text) from public, anon;
grant execute on function public.gosvt_platform_has_permission(text) to authenticated;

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
  v_allowed text[] := array[
    'chat.review','audit.read','platform.overview','schools.read',
    'schools.manage','communications.send'
  ]::text[];
  v_permissions text[] := coalesce(p_permissions, '{}'::text[]);
begin
  if (select auth.uid()) is null or not gosvt_governance_private.platform_owner() then
    raise exception 'owner_only' using errcode = '42501';
  end if;
  if p_user_id is null or p_user_id = (select auth.uid()) then
    raise exception 'invalid_manager_target' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = p_user_id and p.role::text <> 'admin'
  ) then
    raise exception 'manager_target_not_found_or_owner' using errcode = '22023';
  end if;
  if p_is_active is null or not (v_permissions <@ v_allowed)
     or array_position(v_permissions, null) is not null
     or cardinality(v_permissions) <> cardinality(array(select distinct unnest(v_permissions)))
     or ('schools.manage' = any(v_permissions) and not ('schools.read' = any(v_permissions))) then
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

create or replace function public.gosvt_platform_my_permissions()
returns text[]
language sql stable security definer
set search_path = pg_catalog, public, gosvt_governance_private
as $$
  select case
    when gosvt_governance_private.platform_owner()
      then array[
        'chat.review','audit.read','platform.overview','schools.read',
        'schools.manage','communications.send'
      ]::text[]
    else coalesce((
      select r.permissions from public.platform_staff_roles r
      where r.user_id = (select auth.uid()) and r.is_active
    ), '{}'::text[])
  end;
$$;
revoke all on function public.gosvt_platform_my_permissions() from public, anon;
grant execute on function public.gosvt_platform_my_permissions() to authenticated;

create or replace function public.gosvt_platform_publish_announcement(
  p_title_ar text,
  p_body_ar text,
  p_title_fr text,
  p_body_fr text,
  p_title_en text,
  p_body_en text,
  p_audience_roles text[],
  p_reason text
)
returns table (
  announcement_id uuid,
  recipient_count integer,
  published_at timestamptz
)
language plpgsql volatile security definer
set search_path = pg_catalog, public, gosvt_governance_private
as $$
declare
  v_roles text[] := coalesce(p_audience_roles, '{}'::text[]);
  v_allowed_roles text[] := array[
    'student','teacher','guardian','school_owner','school_admin',
    'academic_director','coordinator','finance_manager'
  ]::text[];
  v_id uuid;
  v_count integer;
  v_published_at timestamptz;
begin
  if (select auth.uid()) is null
     or not gosvt_governance_private.platform_has_permission('communications.send') then
    raise exception 'platform_communications_not_authorized' using errcode = '42501';
  end if;
  if p_title_ar is null or char_length(btrim(p_title_ar)) not between 3 and 180
     or p_title_fr is null or char_length(btrim(p_title_fr)) not between 3 and 180
     or p_title_en is null or char_length(btrim(p_title_en)) not between 3 and 180
     or p_body_ar is null or char_length(btrim(p_body_ar)) not between 1 and 5000
     or p_body_fr is null or char_length(btrim(p_body_fr)) not between 1 and 5000
     or p_body_en is null or char_length(btrim(p_body_en)) not between 1 and 5000 then
    raise exception 'platform_announcement_content_invalid' using errcode = '22023';
  end if;
  if cardinality(v_roles) = 0 or not (v_roles <@ v_allowed_roles)
     or array_position(v_roles, null) is not null
     or cardinality(v_roles) <> cardinality(array(select distinct unnest(v_roles))) then
    raise exception 'platform_announcement_audience_invalid' using errcode = '22023';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 20 and 1000 then
    raise exception 'administrative_reason_required' using errcode = '22023';
  end if;

  insert into public.platform_announcements(
    title_ar, body_ar, title_fr, body_fr, title_en, body_en,
    audience_roles, created_by
  ) values (
    btrim(p_title_ar), btrim(p_body_ar), btrim(p_title_fr), btrim(p_body_fr),
    btrim(p_title_en), btrim(p_body_en), v_roles, (select auth.uid())
  )
  returning id, platform_announcements.published_at
    into v_id, v_published_at;

  insert into public.platform_announcement_deliveries(announcement_id, user_id)
  select v_id, recipients.user_id
  from (
    select distinct sm.user_id
    from public.school_memberships sm
    join public.virtual_schools vs on vs.id = sm.school_id and vs.status = 'active'
    where sm.status = 'active'
      and sm.role = any(v_roles)
  ) recipients;

  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'platform_announcement_no_recipients' using errcode = '22023';
  end if;
  if v_count > 5000 then
    raise exception 'platform_announcement_audience_too_large' using errcode = '22023';
  end if;

  update public.platform_announcements
     set recipient_count = v_count
   where id = v_id;

  perform gosvt_governance_private.platform_audit_append(
    'platform.announcement_published',
    'platform_announcement',
    v_id::text,
    btrim(p_reason),
    jsonb_build_object('audience_roles', v_roles, 'recipient_count', v_count, 'languages', array['ar','fr','en'])
  );

  return query select v_id, v_count, v_published_at;
end;
$$;
revoke all on function public.gosvt_platform_publish_announcement(text,text,text,text,text,text,text[],text) from public, anon;
grant execute on function public.gosvt_platform_publish_announcement(text,text,text,text,text,text,text[],text) to authenticated;

create or replace function public.gosvt_platform_list_my_announcements(p_limit integer default 15)
returns table (
  delivery_id uuid,
  announcement_id uuid,
  title_ar text,
  body_ar text,
  title_fr text,
  body_fr text,
  title_en text,
  body_en text,
  created_at timestamptz,
  read_at timestamptz
)
language plpgsql stable security definer
set search_path = pg_catalog, public
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 15), 1), 50);
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  return query
    select d.id, a.id, a.title_ar, a.body_ar, a.title_fr, a.body_fr,
           a.title_en, a.body_en, d.created_at, d.read_at
    from public.platform_announcement_deliveries d
    join public.platform_announcements a on a.id = d.announcement_id
    where d.user_id = (select auth.uid())
    order by d.created_at desc
    limit v_limit;
end;
$$;
revoke all on function public.gosvt_platform_list_my_announcements(integer) from public, anon;
grant execute on function public.gosvt_platform_list_my_announcements(integer) to authenticated;

create or replace function public.gosvt_platform_mark_announcement_read(p_delivery_id uuid)
returns boolean
language plpgsql volatile security definer
set search_path = pg_catalog, public
as $$
declare
  v_rows integer;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  update public.platform_announcement_deliveries
     set read_at = coalesce(read_at, now())
   where id = p_delivery_id
     and user_id = (select auth.uid());
  get diagnostics v_rows = row_count;
  return v_rows > 0;
end;
$$;
revoke all on function public.gosvt_platform_mark_announcement_read(uuid) from public, anon;
grant execute on function public.gosvt_platform_mark_announcement_read(uuid) to authenticated;

-- Supabase Realtime is optional in isolated PostgreSQL tests and enabled only
-- when the production publication exists.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'platform_announcement_deliveries'
     ) then
    execute 'alter publication supabase_realtime add table public.platform_announcement_deliveries';
  end if;
end;
$$;

comment on table public.platform_announcements is
  'Multilingual platform-wide announcements; client reads and writes are restricted to permission-gated RPCs.';
comment on table public.platform_announcement_deliveries is
  'Per-user announcement delivery and read receipt; each user can read only their own deliveries.';
