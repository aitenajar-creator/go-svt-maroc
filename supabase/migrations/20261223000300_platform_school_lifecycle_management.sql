-- Add tightly scoped, audited lifecycle controls to the platform manager.
-- schools.manage depends on schools.read so a manager can identify the target
-- institution before requesting a state transition.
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
    'chat.review','audit.read','platform.overview','schools.read','schools.manage','communications.send'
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
      then array['chat.review','audit.read','platform.overview','schools.read','schools.manage','communications.send']::text[]
    else coalesce((
      select r.permissions from public.platform_staff_roles r
      where r.user_id = (select auth.uid()) and r.is_active
    ), '{}'::text[])
  end;
$$;
revoke all on function public.gosvt_platform_my_permissions() from public, anon;
grant execute on function public.gosvt_platform_my_permissions() to authenticated;

-- Only reversible operational transitions are delegated. Archiving remains a
-- separate owner-led lifecycle decision and is intentionally not exposed here.
create or replace function public.gosvt_platform_set_school_status(
  p_school_id uuid,
  p_status text,
  p_reason text
)
returns table (
  school_id uuid,
  previous_status text,
  school_status text,
  changed_at timestamptz
)
language plpgsql volatile security definer
set search_path = pg_catalog, public, gosvt_governance_private
as $$
declare
  v_slug text;
  v_previous_status text;
  v_changed_at timestamptz;
  v_is_owner boolean;
begin
  if (select auth.uid()) is null
     or not gosvt_governance_private.platform_has_permission('schools.manage') then
    raise exception 'platform_school_manage_not_authorized' using errcode = '42501';
  end if;
  if p_school_id is null then
    raise exception 'platform_school_id_required' using errcode = '22023';
  end if;
  if p_status is null or p_status not in ('active','suspended') then
    raise exception 'platform_school_status_transition_invalid' using errcode = '22023';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 20 and 1000 then
    raise exception 'administrative_reason_required' using errcode = '22023';
  end if;

  select s.slug, s.status
    into v_slug, v_previous_status
  from public.virtual_schools s
  where s.id = p_school_id
  for update;

  if not found then
    raise exception 'platform_school_not_found' using errcode = 'P0002';
  end if;
  if v_previous_status = p_status then
    raise exception 'platform_school_status_unchanged' using errcode = '22023';
  end if;
  if v_previous_status = 'archived'
     or (v_previous_status = 'draft' and p_status <> 'active')
     or (v_previous_status = 'active' and p_status <> 'suspended')
     or (v_previous_status = 'suspended' and p_status <> 'active') then
    raise exception 'platform_school_status_transition_invalid' using errcode = '22023';
  end if;

  v_is_owner := gosvt_governance_private.platform_owner();
  if v_slug = 'go-svt-maroc' and p_status = 'suspended' and not v_is_owner then
    raise exception 'platform_primary_school_protected' using errcode = '42501';
  end if;

  update public.virtual_schools
     set status = p_status, updated_at = now()
   where id = p_school_id
   returning updated_at into v_changed_at;

  perform gosvt_governance_private.platform_audit_append(
    case when p_status = 'suspended'
      then 'platform.school_suspended'
      else case when v_previous_status = 'draft'
        then 'platform.school_activated'
        else 'platform.school_reactivated'
      end
    end,
    'virtual_school',
    p_school_id::text,
    btrim(p_reason),
    jsonb_build_object(
      'school_slug', v_slug,
      'previous_status', v_previous_status,
      'new_status', p_status
    )
  );

  return query select p_school_id, v_previous_status, p_status, v_changed_at;
end;
$$;
revoke all on function public.gosvt_platform_set_school_status(uuid,text,text) from public, anon;
grant execute on function public.gosvt_platform_set_school_status(uuid,text,text) to authenticated;
