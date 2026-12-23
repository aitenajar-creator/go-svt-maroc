create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- Secure, email-bound school invitations. New users register normally, then accept.
create table if not exists public.school_membership_invitations (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.virtual_schools(id) on delete cascade,
 email text not null check (email=lower(trim(email)) and char_length(email) between 5 and 254),
 role text not null check (role in ('school_admin','academic_director','finance_manager','coordinator','teacher','student','guardian')),
 token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
 status text not null default 'pending' check (status in ('pending','accepted','revoked','expired')),
 invited_by uuid not null references public.profiles(id),
 accepted_by uuid references public.profiles(id),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null,
 accepted_at timestamptz,
 revoked_at timestamptz,
 check (expires_at > created_at),
 check ((status='accepted')=(accepted_at is not null)),
 check ((status='accepted')=(accepted_by is not null))
);
create unique index if not exists school_membership_invites_pending_unique
 on public.school_membership_invitations(school_id,email,role) where status='pending';
create index if not exists school_membership_invites_school_status_idx
 on public.school_membership_invitations(school_id,status,created_at desc);
alter table public.school_membership_invitations enable row level security;
revoke all on public.school_membership_invitations from public,anon,authenticated;
revoke all on public.school_membership_invitations from anon, authenticated;
grant all on public.school_membership_invitations to service_role;

create or replace function public.gosvt_school_admin_create_invitation(
 p_school_id uuid,p_email text,p_role text
) returns jsonb
language plpgsql security definer set search_path=''
as $create_school_invite$
declare
 v_actor uuid:=auth.uid();
 v_email text:=lower(trim(coalesce(p_email,'')));
 v_role text:=lower(trim(coalesce(p_role,'')));
 v_manager_role text;
 v_school_status text;
 v_token text;
 v_id uuid;
 v_expires timestamptz:=now()+interval '7 days';
begin
 if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
 if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or char_length(v_email)>254 then
  raise exception 'invalid_invitation_email' using errcode='22023';
 end if;
 if v_role not in ('school_admin','academic_director','finance_manager','coordinator','teacher','student','guardian') then
  raise exception 'invalid_invitation_role' using errcode='22023';
 end if;
 select sm.role,vs.status into v_manager_role,v_school_status
 from public.school_memberships sm join public.virtual_schools vs on vs.id=sm.school_id
 where sm.school_id=p_school_id and sm.user_id=v_actor and sm.status='active'
   and sm.role in ('school_owner','school_admin')
 for update of sm;
 if not found or v_school_status<>'active' then
  raise exception 'school_invitation_not_authorized' using errcode='42501';
 end if;
 if v_manager_role='school_admin' and v_role not in ('teacher','student','guardian','coordinator') then
  raise exception 'school_admin_cannot_invite_this_role' using errcode='42501';
 end if;
 update public.school_membership_invitations set status='expired'
 where school_id=p_school_id and status='pending' and expires_at<=now();
 if exists(select 1 from public.school_membership_invitations i
   where i.school_id=p_school_id and i.email=v_email and i.role=v_role and i.status='pending' and i.expires_at>now()) then
  raise exception 'school_invitation_already_pending' using errcode='23505';
 end if;
 v_token:=encode(extensions.gen_random_bytes(32),'hex');
 insert into public.school_membership_invitations(school_id,email,role,token_hash,invited_by,expires_at)
 values(p_school_id,v_email,v_role,encode(extensions.digest(v_token,'sha256'),'hex'),v_actor,v_expires)
 returning id into v_id;
 return jsonb_build_object('id',v_id,'email',v_email,'role',v_role,'token',v_token,'expires_at',v_expires);
end;
$create_school_invite$;
revoke all on function public.gosvt_school_admin_create_invitation(uuid,text,text) from public,anon;
grant execute on function public.gosvt_school_admin_create_invitation(uuid,text,text) to authenticated;


create or replace function public.gosvt_school_admin_list_invitations(p_school_id uuid)
returns table(id uuid,email text,role text,status text,created_at timestamptz,expires_at timestamptz)
language plpgsql security definer set search_path=''
as $list_school_invites$
declare v_actor uuid:=auth.uid();
begin
 if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
 if not exists(select 1 from public.school_memberships sm join public.virtual_schools vs on vs.id=sm.school_id
  where sm.school_id=p_school_id and sm.user_id=v_actor and sm.status='active'
  and vs.status='active' and sm.role in ('school_owner','school_admin')) then
  raise exception 'school_invitation_not_authorized' using errcode='42501';
 end if;
 update public.school_membership_invitations i set status='expired'
 where i.school_id=p_school_id and i.status='pending' and i.expires_at<=now();
 return query select i.id,i.email,i.role,i.status,i.created_at,i.expires_at
 from public.school_membership_invitations i where i.school_id=p_school_id
 order by i.created_at desc limit 100;
end;
$list_school_invites$;
revoke all on function public.gosvt_school_admin_list_invitations(uuid) from public,anon;
grant execute on function public.gosvt_school_admin_list_invitations(uuid) to authenticated;

create or replace function public.gosvt_school_admin_revoke_invitation(p_invitation_id uuid)
returns boolean
language plpgsql security definer set search_path=''
as $revoke_school_invite$
declare v_actor uuid:=auth.uid(); v_school uuid; v_manager_role text;
begin
 if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
 select i.school_id into v_school from public.school_membership_invitations i
 where i.id=p_invitation_id and i.status='pending' and i.expires_at>now() for update;
 if not found then raise exception 'invitation_not_pending' using errcode='P0002'; end if;
 select sm.role into v_manager_role from public.school_memberships sm
 join public.virtual_schools vs on vs.id=sm.school_id
 where sm.school_id=v_school and sm.user_id=v_actor and sm.status='active'
 and vs.status='active' and sm.role in ('school_owner','school_admin');
 if not found then raise exception 'school_invitation_not_authorized' using errcode='42501'; end if;
 update public.school_membership_invitations set status='revoked',revoked_at=now()
 where id=p_invitation_id;
 return true;
end;
$revoke_school_invite$;
revoke all on function public.gosvt_school_admin_revoke_invitation(uuid) from public,anon;
grant execute on function public.gosvt_school_admin_revoke_invitation(uuid) to authenticated;

create or replace function public.gosvt_school_accept_invitation(p_token text)
returns jsonb
language plpgsql security definer set search_path=''
as $accept_school_invite$
declare
 v_actor uuid:=auth.uid();
 v_email text:=lower(trim(coalesce(auth.jwt()->>'email','')));
 v_inv public.school_membership_invitations%rowtype;
 v_school_name text;
 v_membership_role text;
begin
 if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
 if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'invalid_invitation_token' using errcode='22023'; end if;
 if v_email='' or coalesce((auth.jwt()->>'email_verified')::boolean,false)=false then
  raise exception 'verified_email_required' using errcode='42501';
 end if;
 select * into v_inv from public.school_membership_invitations
 where token_hash=encode(extensions.digest(p_token,'sha256'),'hex') for update;
 if not found then raise exception 'invitation_not_found' using errcode='P0002'; end if;
 if v_inv.status<>'pending' then raise exception 'invitation_not_pending' using errcode='55000'; end if;
 if v_inv.expires_at<=now() then
  update public.school_membership_invitations set status='expired' where id=v_inv.id;
  raise exception 'invitation_expired' using errcode='55000';
 end if;
 if v_inv.email<>v_email then raise exception 'invitation_email_mismatch' using errcode='42501'; end if;
 select name into v_school_name from public.virtual_schools where id=v_inv.school_id and status='active' for share;
 if not found then raise exception 'school_not_active' using errcode='55000'; end if;
 select role into v_membership_role from public.school_memberships
 where school_id=v_inv.school_id and user_id=v_actor for update;
 if found then
  if v_membership_role<>v_inv.role then raise exception 'existing_school_membership_role_conflict' using errcode='23505'; end if;
  update public.school_memberships set status='active',updated_at=now()
  where school_id=v_inv.school_id and user_id=v_actor and status='invited' and role=v_inv.role;
  if not found then raise exception 'existing_school_membership_requires_admin_review' using errcode='23505'; end if;
 else
  insert into public.school_memberships(school_id,user_id,role,status,invited_by)
  values(v_inv.school_id,v_actor,v_inv.role,'active',v_inv.invited_by);
 end if;
 update public.school_membership_invitations set status='accepted',accepted_by=v_actor,accepted_at=now()
 where id=v_inv.id;
 return jsonb_build_object('accepted',true,'school_id',v_inv.school_id,'school_name',v_school_name,'role',v_inv.role);
end;
$accept_school_invite$;
revoke all on function public.gosvt_school_accept_invitation(text) from public,anon;
grant execute on function public.gosvt_school_accept_invitation(text) to authenticated;


create table if not exists public.school_membership_invitation_events(
 id uuid primary key default gen_random_uuid(),
 invitation_id uuid not null,
 school_id uuid not null,
 actor_user_id uuid references public.profiles(id),
 event_type text not null check(event_type in ('created','accepted','revoked','expired')),
 email text not null,
 role text not null,
 created_at timestamptz not null default now()
);
create index if not exists school_membership_invitation_events_school_idx
 on public.school_membership_invitation_events(school_id,created_at desc);
alter table public.school_membership_invitation_events enable row level security;
revoke all on public.school_membership_invitation_events from public,anon,authenticated;
revoke all on public.school_membership_invitation_events from anon, authenticated;
grant all on public.school_membership_invitation_events to service_role;

create or replace function private.gosvt_log_school_invitation_event()
returns trigger language plpgsql security definer set search_path=''
as $school_invite_event$
declare v_event text; v_actor uuid;
begin
 if tg_op='INSERT' then v_event:='created';v_actor:=new.invited_by;
 elsif old.status is distinct from new.status then
  v_event:=new.status;
  v_actor:=case when new.status='accepted' then new.accepted_by else auth.uid() end;
 else return new;
 end if;
 insert into public.school_membership_invitation_events(invitation_id,school_id,actor_user_id,event_type,email,role)
 values(new.id,new.school_id,v_actor,v_event,new.email,new.role);
 return new;
end;
$school_invite_event$;
revoke all on function private.gosvt_log_school_invitation_event() from public,anon,authenticated;
drop trigger if exists school_membership_invitation_event_log on public.school_membership_invitations;
create trigger school_membership_invitation_event_log
after insert or update on public.school_membership_invitations
for each row execute function private.gosvt_log_school_invitation_event();

create or replace function private.gosvt_prevent_school_invitation_event_mutation()
returns trigger language plpgsql set search_path=''
as $school_invite_audit$
begin raise exception 'school_membership_invitation_events_are_append_only' using errcode='42501'; end;
$school_invite_audit$;
revoke all on function private.gosvt_prevent_school_invitation_event_mutation() from public,anon,authenticated;
drop trigger if exists school_membership_invitation_events_append_only on public.school_membership_invitation_events;
create trigger school_membership_invitation_events_append_only
before update or delete on public.school_membership_invitation_events
for each row execute function private.gosvt_prevent_school_invitation_event_mutation();

comment on table public.school_membership_invitations is
 'Email-bound, single-use school invitations. Token hashes only; all access via audited security-definer RPCs.';
