-- Complete school class administration: atomic multi-enrollment and safe archival.
-- Platform owners and delegated schools.manage staff share the same audited operations.
alter table public.school_class_management_events
  drop constraint if exists school_class_management_events_event_type_check;
alter table public.school_class_management_events
  add constraint school_class_management_events_event_type_check
  check (event_type in ('class_created','student_enrolled','student_withdrawn','teacher_assigned','teacher_assignment_ended','class_archived'));

create or replace function public.gosvt_school_admin_enroll_students(
 p_school_id uuid,p_class_id uuid,p_student_ids uuid[]
) returns integer
language plpgsql security definer set search_path=''
as $$
declare v_student uuid; v_count integer:=0;
begin
 if p_student_ids is null or cardinality(p_student_ids)=0 or cardinality(p_student_ids)>100 then
  raise exception 'invalid_student_batch_size' using errcode='22023';
 end if;
 for v_student in select distinct unnest(p_student_ids) loop
  perform public.gosvt_school_admin_enroll_student(p_school_id,p_class_id,v_student);
  v_count:=v_count+1;
 end loop;
 return v_count;
end;
$$;
revoke all on function public.gosvt_school_admin_enroll_students(uuid,uuid,uuid[]) from public,anon;
grant execute on function public.gosvt_school_admin_enroll_students(uuid,uuid,uuid[]) to authenticated;

create or replace function public.gosvt_school_admin_archive_class(
 p_school_id uuid,p_class_id uuid,p_reason text default 'Archived by school administration'
) returns boolean
language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_status text;
begin
 if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
 if char_length(btrim(coalesce(p_reason,''))) not between 5 and 500 then
  raise exception 'meaningful_class_archive_reason_required' using errcode='22023';
 end if;
 if not (public.gosvt_platform_admin() or public.gosvt_platform_has_permission('schools.manage') or exists(
  select 1 from public.school_memberships sm join public.virtual_schools vs on vs.id=sm.school_id
  where sm.school_id=p_school_id and sm.user_id=v_actor and sm.status='active' and vs.status='active'
   and sm.role in ('school_owner','school_admin','academic_director')
 )) then raise exception 'school_class_management_not_authorized' using errcode='42501'; end if;
 select status into v_status from public.school_classes where id=p_class_id and school_id=p_school_id for update;
 if not found or v_status<>'active' then raise exception 'active_class_not_found' using errcode='P0002'; end if;
 if exists(select 1 from public.school_class_members where school_id=p_school_id and class_id=p_class_id and status='active')
  or exists(select 1 from public.school_teacher_assignments where school_id=p_school_id and class_id=p_class_id and status='active') then
  raise exception 'class_has_active_members_or_assignments' using errcode='23514';
 end if;
 update public.school_classes set status='archived',updated_at=now() where id=p_class_id and school_id=p_school_id;
 insert into public.school_class_management_events(school_id,actor_user_id,event_type,class_id,details)
 values(p_school_id,v_actor,'class_archived',p_class_id,jsonb_build_object('reason',btrim(p_reason)));
 return true;
end;
$$;
revoke all on function public.gosvt_school_admin_archive_class(uuid,uuid,text) from public,anon;
grant execute on function public.gosvt_school_admin_archive_class(uuid,uuid,text) to authenticated;
