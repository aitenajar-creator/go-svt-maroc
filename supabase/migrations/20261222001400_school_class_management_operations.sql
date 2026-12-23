-- Secure school class operations: server-side validation and append-only audit.
-- Direct client mutations are closed; all class/roster/assignment writes must use audited RPCs.
drop policy if exists school_classes_manage on public.school_classes;
drop policy if exists school_class_members_manage on public.school_class_members;
drop policy if exists school_teacher_assignments_manage on public.school_teacher_assignments;
revoke all on public.school_classes,public.school_class_members,public.school_teacher_assignments
 from public,anon,authenticated;
grant select on public.school_classes,public.school_class_members,public.school_teacher_assignments
 to authenticated;
grant all on public.school_classes,public.school_class_members,public.school_teacher_assignments
 to service_role;

create table if not exists public.school_class_management_events (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.virtual_schools(id) on delete cascade,
 actor_user_id uuid not null references public.profiles(id),
 event_type text not null check(event_type in ('class_created','student_enrolled','student_withdrawn','teacher_assigned','teacher_assignment_ended')),
 class_id uuid references public.school_classes(id) on delete set null,
 target_user_id uuid references public.profiles(id) on delete set null,
 subject_id uuid,
 details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index if not exists school_class_management_events_school_idx
 on public.school_class_management_events(school_id,created_at desc);
alter table public.school_class_management_events enable row level security;
revoke all on public.school_class_management_events from public,anon,authenticated;
revoke all on public.school_class_management_events from anon, authenticated;
grant all on public.school_class_management_events to service_role;

create or replace function private.gosvt_prevent_class_management_event_mutation()
returns trigger language plpgsql set search_path=''
as $$
begin
 raise exception 'school_class_management_events_are_append_only' using errcode='42501';
end;
$$;
revoke all on function private.gosvt_prevent_class_management_event_mutation() from public,anon,authenticated;
drop trigger if exists school_class_management_events_append_only on public.school_class_management_events;
create trigger school_class_management_events_append_only
before update or delete on public.school_class_management_events
for each row execute function private.gosvt_prevent_class_management_event_mutation();

create or replace function public.gosvt_school_admin_create_class(
 p_school_id uuid,p_academic_year_id uuid,p_name text,p_code text,
 p_study_level text,p_study_track text default null,p_capacity integer default 30,
 p_department_id uuid default null
) returns uuid
language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_id uuid; v_name text:=btrim(coalesce(p_name,'')); v_code text:=upper(btrim(coalesce(p_code,'')));
begin
 if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
 if not (
   public.gosvt_platform_admin()
   or public.gosvt_platform_has_permission('schools.manage')
   or exists(select 1 from public.school_memberships sm join public.virtual_schools vs on vs.id=sm.school_id
     where sm.school_id=p_school_id and sm.user_id=v_actor and sm.status='active'
     and vs.status='active' and sm.role in ('school_owner','school_admin','academic_director'))
 ) then
  raise exception 'school_class_management_not_authorized' using errcode='42501';
 end if;
 if char_length(v_name) not between 2 and 100 or char_length(v_code) not between 2 and 40 then
  raise exception 'invalid_class_name_or_code' using errcode='22023';
 end if;
 if p_study_level is null or upper(btrim(p_study_level)) not in ('TC','1BAC','2BAC') then
  raise exception 'invalid_study_level' using errcode='22023';
 end if;
 if p_study_track is not null and not (
   (upper(btrim(p_study_level))='TC' and upper(btrim(p_study_track)) in ('TCS','TCL'))
   or (upper(btrim(p_study_level))='1BAC' and upper(btrim(p_study_track)) in ('1BACSE','1BACSM','1BACL'))
   or (upper(btrim(p_study_level))='2BAC' and upper(btrim(p_study_track)) in ('2BACSVT','2BACSP','2BACSM'))
 ) then
  raise exception 'study_track_level_mismatch' using errcode='22023';
 end if;
 if p_capacity is null or p_capacity not between 1 and 500 then
  raise exception 'invalid_class_capacity' using errcode='22023';
 end if;
 if not exists(select 1 from public.school_academic_years ay
   where ay.id=p_academic_year_id and ay.school_id=p_school_id and ay.status='current') then
  raise exception 'current_academic_year_required' using errcode='23503';
 end if;
 if p_department_id is not null and not exists(select 1 from public.school_departments d
   where d.id=p_department_id and d.school_id=p_school_id) then
  raise exception 'department_school_mismatch' using errcode='23503';
 end if;
 insert into public.school_classes(school_id,academic_year_id,department_id,name,code,study_level,study_track,capacity)
 values(p_school_id,p_academic_year_id,p_department_id,v_name,v_code,upper(btrim(coalesce(p_study_level,''))),nullif(upper(btrim(coalesce(p_study_track,''))),''),p_capacity)
 returning id into v_id;
 insert into public.school_class_management_events(school_id,actor_user_id,event_type,class_id,details)
 values(p_school_id,v_actor,'class_created',v_id,jsonb_build_object('name',v_name,'code',v_code,'capacity',p_capacity));
 return v_id;
end;
$$;
revoke all on function public.gosvt_school_admin_create_class(uuid,uuid,text,text,text,text,integer,uuid) from public,anon;
grant execute on function public.gosvt_school_admin_create_class(uuid,uuid,text,text,text,text,integer,uuid) to authenticated;

create or replace function public.gosvt_school_admin_enroll_student(
 p_school_id uuid,p_class_id uuid,p_student_id uuid
) returns boolean
language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_capacity integer; v_status text; v_count integer; v_year uuid; v_year_status text;
begin
 if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
 if not (
   public.gosvt_platform_admin()
   or public.gosvt_platform_has_permission('schools.manage')
   or exists(select 1 from public.school_memberships sm join public.virtual_schools vs on vs.id=sm.school_id
     where sm.school_id=p_school_id and sm.user_id=v_actor and sm.status='active'
     and vs.status='active' and sm.role in ('school_owner','school_admin','academic_director'))
 ) then
  raise exception 'school_class_management_not_authorized' using errcode='42501';
 end if;
 perform 1 from public.school_memberships sm where sm.school_id=p_school_id
   and sm.user_id=p_student_id and sm.role='student' and sm.status='active' for update;
 if not found then raise exception 'active_school_student_required' using errcode='23503'; end if;
 select c.capacity,c.status,c.academic_year_id,ay.status into v_capacity,v_status,v_year,v_year_status
 from public.school_classes c join public.school_academic_years ay on ay.id=c.academic_year_id and ay.school_id=c.school_id
 where c.id=p_class_id and c.school_id=p_school_id for update of c;
 if not found or v_status<>'active' or v_year_status<>'current' then raise exception 'active_current_year_class_required' using errcode='23503'; end if;
 if exists(select 1 from public.school_class_members scm
   join public.school_classes c on c.id=scm.class_id and c.school_id=scm.school_id
   where scm.school_id=p_school_id and scm.student_id=p_student_id
   and scm.status='active' and c.academic_year_id=v_year and scm.class_id<>p_class_id) then
  raise exception 'student_already_enrolled_in_another_class' using errcode='23505';
 end if;
 select count(*) into v_count from public.school_class_members
 where class_id=p_class_id and school_id=p_school_id and status='active';
 if exists(select 1 from public.school_class_members where class_id=p_class_id and student_id=p_student_id and status='active') then
  raise exception 'student_already_enrolled' using errcode='23505';
 end if;
 if v_count>=v_capacity then raise exception 'class_capacity_reached' using errcode='23514'; end if;
 insert into public.school_class_members(school_id,class_id,student_id,status)
 values(p_school_id,p_class_id,p_student_id,'active')
 on conflict(class_id,student_id) do update set status='active',enrolled_at=current_date
 where public.school_class_members.status in ('withdrawn','transferred');
 if not found then raise exception 'student_already_enrolled' using errcode='23505'; end if;
 insert into public.school_class_management_events(school_id,actor_user_id,event_type,class_id,target_user_id)
 values(p_school_id,v_actor,'student_enrolled',p_class_id,p_student_id);
 return true;
end;
$$;
revoke all on function public.gosvt_school_admin_enroll_student(uuid,uuid,uuid) from public,anon;
grant execute on function public.gosvt_school_admin_enroll_student(uuid,uuid,uuid) to authenticated;

create or replace function public.gosvt_school_admin_withdraw_student(
 p_school_id uuid,p_class_id uuid,p_student_id uuid,p_reason text
) returns boolean
language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid();
begin
 if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
 if char_length(btrim(coalesce(p_reason,''))) not between 5 and 500 then
  raise exception 'meaningful_withdrawal_reason_required' using errcode='22023';
 end if;
 if not (
   public.gosvt_platform_admin()
   or public.gosvt_platform_has_permission('schools.manage')
   or exists(select 1 from public.school_memberships sm join public.virtual_schools vs on vs.id=sm.school_id
     where sm.school_id=p_school_id and sm.user_id=v_actor and sm.status='active'
     and vs.status='active' and sm.role in ('school_owner','school_admin','academic_director'))
 ) then
  raise exception 'school_class_management_not_authorized' using errcode='42501';
 end if;
 if not exists(
  select 1 from public.school_classes c
  join public.school_academic_years ay on ay.id=c.academic_year_id and ay.school_id=c.school_id
  where c.id=p_class_id and c.school_id=p_school_id and c.status='active' and ay.status='current'
 ) then raise exception 'active_current_year_class_required' using errcode='23503'; end if;
 update public.school_class_members set status='withdrawn'
 where school_id=p_school_id and class_id=p_class_id and student_id=p_student_id and status='active';
 if not found then raise exception 'active_class_enrollment_not_found' using errcode='P0002'; end if;
 insert into public.school_class_management_events(school_id,actor_user_id,event_type,class_id,target_user_id,details)
 values(p_school_id,v_actor,'student_withdrawn',p_class_id,p_student_id,jsonb_build_object('reason',btrim(p_reason)));
 return true;
end;
$$;
revoke all on function public.gosvt_school_admin_withdraw_student(uuid,uuid,uuid,text) from public,anon;
grant execute on function public.gosvt_school_admin_withdraw_student(uuid,uuid,uuid,text) to authenticated;

create or replace function public.gosvt_school_admin_assign_teacher(
 p_school_id uuid,p_class_id uuid,p_teacher_id uuid,p_subject_id uuid,p_weekly_hours numeric default 1
) returns uuid
language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_id uuid;
begin
 if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
 if not (
   public.gosvt_platform_admin()
   or public.gosvt_platform_has_permission('schools.manage')
   or exists(select 1 from public.school_memberships sm join public.virtual_schools vs on vs.id=sm.school_id
     where sm.school_id=p_school_id and sm.user_id=v_actor and sm.status='active'
     and vs.status='active' and sm.role in ('school_owner','school_admin','academic_director'))
 ) then
  raise exception 'school_class_management_not_authorized' using errcode='42501';
 end if;
 if p_weekly_hours is null or p_weekly_hours<0.5 or p_weekly_hours>40
   or p_weekly_hours*2<>trunc(p_weekly_hours*2) then
  raise exception 'invalid_weekly_hours' using errcode='22023';
 end if;
 if not exists(select 1 from public.tutoring_subjects ts where ts.id=p_subject_id and ts.is_active=true) then
  raise exception 'active_subject_required' using errcode='23503';
 end if;
 if not exists(select 1 from public.school_classes c join public.school_academic_years ay on ay.id=c.academic_year_id and ay.school_id=c.school_id
   where c.id=p_class_id and c.school_id=p_school_id and c.status='active' and ay.status='current') then
  raise exception 'active_current_year_class_required' using errcode='23503';
 end if;
 if not exists(select 1 from public.school_memberships sm where sm.school_id=p_school_id
   and sm.user_id=p_teacher_id and sm.role='teacher' and sm.status='active') then
  raise exception 'active_school_teacher_required' using errcode='23503';
 end if;
 insert into public.school_teacher_assignments(school_id,class_id,teacher_id,subject_id,weekly_hours,status)
 values(p_school_id,p_class_id,p_teacher_id,p_subject_id,p_weekly_hours,'active')
 on conflict(class_id,teacher_id,subject_id) do update
 set weekly_hours=excluded.weekly_hours,status='active'
 returning id into v_id;
 insert into public.school_class_management_events(school_id,actor_user_id,event_type,class_id,target_user_id,subject_id,details)
 values(p_school_id,v_actor,'teacher_assigned',p_class_id,p_teacher_id,p_subject_id,jsonb_build_object('weekly_hours',p_weekly_hours));
 return v_id;
end;
$$;
revoke all on function public.gosvt_school_admin_assign_teacher(uuid,uuid,uuid,uuid,numeric) from public,anon;
grant execute on function public.gosvt_school_admin_assign_teacher(uuid,uuid,uuid,uuid,numeric) to authenticated;

create or replace function public.gosvt_school_admin_end_teacher_assignment(
 p_school_id uuid,p_assignment_id uuid,p_reason text
) returns boolean
language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_class uuid; v_teacher uuid; v_subject uuid;
begin
 if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
 if char_length(btrim(coalesce(p_reason,''))) not between 5 and 500 then
  raise exception 'meaningful_assignment_end_reason_required' using errcode='22023';
 end if;
 if not (
   public.gosvt_platform_admin()
   or public.gosvt_platform_has_permission('schools.manage')
   or exists(select 1 from public.school_memberships sm join public.virtual_schools vs on vs.id=sm.school_id
     where sm.school_id=p_school_id and sm.user_id=v_actor and sm.status='active'
     and vs.status='active' and sm.role in ('school_owner','school_admin','academic_director'))
 ) then
  raise exception 'school_class_management_not_authorized' using errcode='42501';
 end if;
 update public.school_teacher_assignments set status='ended'
 where id=p_assignment_id and school_id=p_school_id and status in ('active','paused')
 returning class_id,teacher_id,subject_id into v_class,v_teacher,v_subject;
 if not found then raise exception 'active_teacher_assignment_not_found' using errcode='P0002'; end if;
 insert into public.school_class_management_events(school_id,actor_user_id,event_type,class_id,target_user_id,subject_id,details)
 values(p_school_id,v_actor,'teacher_assignment_ended',v_class,v_teacher,v_subject,jsonb_build_object('reason',btrim(p_reason)));
 return true;
end;
$$;
revoke all on function public.gosvt_school_admin_end_teacher_assignment(uuid,uuid,text) from public,anon;
grant execute on function public.gosvt_school_admin_end_teacher_assignment(uuid,uuid,text) to authenticated;

comment on table public.school_class_management_events is
 'Append-only audit trail for school class creation, student enrollment/withdrawal and teacher assignment changes.';
