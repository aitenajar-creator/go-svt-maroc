-- Controlled school membership activation/suspension with an immutable audit trail.
create table if not exists public.school_membership_audit_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.virtual_schools(id) on delete cascade,
  actor_user_id uuid not null references public.profiles(id) on delete restrict,
  target_user_id uuid not null references public.profiles(id) on delete restrict,
  target_role text not null,
  previous_status text not null,
  new_status text not null,
  reason text not null check (char_length(btrim(reason)) between 5 and 500),
  created_at timestamptz not null default now(),
  check (previous_status in ('active','suspended')),
  check (new_status in ('active','suspended')),
  check (previous_status <> new_status)
);
create index if not exists school_membership_audit_school_created_idx
  on public.school_membership_audit_events(school_id,created_at desc);
-- Preserve existing RLS-governed membership write paths used by the school registry.
-- New status changes from this dashboard use the audited RPC below.

alter table public.school_membership_audit_events enable row level security;
revoke all on public.school_membership_audit_events from public,anon,authenticated;
revoke all on public.school_membership_audit_events from anon, authenticated;
grant all on public.school_membership_audit_events to service_role;
create or replace function private.gosvt_prevent_school_membership_audit_mutation()
returns trigger
language plpgsql
set search_path = ''
as $audit_guard$
begin
  raise exception 'school_membership_audit_is_append_only' using errcode='42501';
end;
$audit_guard$;
revoke all on function private.gosvt_prevent_school_membership_audit_mutation() from public,anon,authenticated,service_role;
drop trigger if exists school_membership_audit_no_mutation on public.school_membership_audit_events;
create trigger school_membership_audit_no_mutation
before update or delete on public.school_membership_audit_events
for each row execute function private.gosvt_prevent_school_membership_audit_mutation();


create or replace function public.gosvt_school_admin_set_member_status(
  p_school_id uuid,
  p_user_id uuid,
  p_new_status text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_actor_role text;
  v_target_role text;
  v_previous_status text;
  v_reason text := nullif(btrim(p_reason),'');
begin
  if v_actor is null or p_school_id is null or p_user_id is null then
    raise exception 'school_membership_action_not_authorized' using errcode='42501';
  end if;
  if p_new_status not in ('active','suspended') then
    raise exception 'invalid_school_membership_status' using errcode='22023';
  end if;
  if v_reason is null or char_length(v_reason) not between 5 and 500 then
    raise exception 'school_membership_reason_required' using errcode='22023';
  end if;
  if v_actor=p_user_id then
    raise exception 'cannot_change_own_school_membership' using errcode='42501';
  end if;

  perform 1 from public.virtual_schools vs
  where vs.id=p_school_id and vs.status='active'
  for update;
  if not found then
    raise exception 'school_not_active' using errcode='22023';
  end if;

  select sm.role into v_actor_role
  from public.school_memberships sm
  where sm.school_id=p_school_id and sm.user_id=v_actor and sm.status='active'
  for update;
  if v_actor_role not in ('school_owner','school_admin') or v_actor_role is null then
    raise exception 'school_membership_action_not_authorized' using errcode='42501';
  end if;

  select sm.role,sm.status into v_target_role,v_previous_status
  from public.school_memberships sm
  where sm.school_id=p_school_id and sm.user_id=p_user_id
  for update;
  if v_target_role is null then
    raise exception 'school_membership_not_found' using errcode='P0002';
  end if;
  if v_target_role='school_owner' then
    raise exception 'school_owner_membership_is_protected' using errcode='42501';
  end if;
  if v_actor_role='school_admin' and v_target_role not in ('teacher','student','guardian','coordinator') then
    raise exception 'school_admin_cannot_manage_this_role' using errcode='42501';
  end if;
  if v_target_role not in ('school_admin','academic_director','finance_manager','coordinator','teacher','student','guardian') then
    raise exception 'unsupported_school_membership_role' using errcode='22023';
  end if;
  if v_previous_status not in ('active','suspended') then
    raise exception 'school_membership_status_not_changeable' using errcode='22023';
  end if;
  if v_previous_status=p_new_status then
    raise exception 'school_membership_status_unchanged' using errcode='22023';
  end if;

  update public.school_memberships
  set status=p_new_status,updated_at=now()
  where school_id=p_school_id and user_id=p_user_id;

  insert into public.school_membership_audit_events(
    school_id,actor_user_id,target_user_id,target_role,previous_status,new_status,reason
  ) values (
    p_school_id,v_actor,p_user_id,v_target_role,v_previous_status,p_new_status,v_reason
  );

  return jsonb_build_object(
    'success',true,
    'member_role',v_target_role,
    'membership_status',p_new_status
  );
end;
$$;

revoke all on function public.gosvt_school_admin_set_member_status(uuid,uuid,text,text) from public,anon;
grant execute on function public.gosvt_school_admin_set_member_status(uuid,uuid,text,text) to authenticated;

comment on function public.gosvt_school_admin_set_member_status(uuid,uuid,text,text)
is 'Allows school owners to suspend/reactivate non-owner memberships; school admins may manage only teacher/student/guardian/coordinator memberships. Every change is audited.';
