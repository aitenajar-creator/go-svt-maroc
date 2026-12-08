-- Break the mutual RLS dependency between class rosters and teacher assignments.
-- These private SECURITY DEFINER predicates are narrowly scoped to auth.uid()
-- and bypass only the reciprocal table policy checks, not the row ownership rules.

create or replace function private.gosvt_is_teacher_assigned_to_class(p_school_id uuid, p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select auth.uid() is not null and exists (
    select 1
    from public.school_teacher_assignments sta
    where sta.school_id = p_school_id
      and sta.class_id = p_class_id
      and sta.teacher_id = auth.uid()
      and sta.status = 'active'
  );
$function$;

create or replace function private.gosvt_is_student_in_class(p_school_id uuid, p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select auth.uid() is not null and exists (
    select 1
    from public.school_class_members scm
    where scm.school_id = p_school_id
      and scm.class_id = p_class_id
      and scm.student_id = auth.uid()
      and scm.status = 'active'
  );
$function$;

revoke all on function private.gosvt_is_teacher_assigned_to_class(uuid, uuid) from public, anon;
revoke all on function private.gosvt_is_student_in_class(uuid, uuid) from public, anon;
grant execute on function private.gosvt_is_teacher_assigned_to_class(uuid, uuid) to authenticated;
grant execute on function private.gosvt_is_student_in_class(uuid, uuid) to authenticated;

drop policy if exists school_class_members_read on public.school_class_members;
create policy school_class_members_read
on public.school_class_members
for select
to authenticated
using (
  (
    student_id = (select auth.uid())
    and (select private.gosvt_is_school_member(school_id, array['student']::text[]))
  )
  or (select gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(
    school_id,
    array['school_owner','school_admin','academic_director','coordinator']::text[]
  ))
  or (
    (select private.gosvt_is_school_member(school_id, array['teacher']::text[]))
    and (select private.gosvt_is_teacher_assigned_to_class(school_id, class_id))
  )
);

drop policy if exists school_teacher_assignments_read on public.school_teacher_assignments;
create policy school_teacher_assignments_read
on public.school_teacher_assignments
for select
to authenticated
using (
  (select gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(
    school_id,
    array['school_owner','school_admin','academic_director','coordinator']::text[]
  ))
  or (
    teacher_id = (select auth.uid())
    and status = 'active'
    and (select private.gosvt_is_school_member(school_id, array['teacher']::text[]))
  )
  or (
    status = 'active'
    and (select private.gosvt_is_school_member(school_id, array['student']::text[]))
    and (select private.gosvt_is_student_in_class(school_id, class_id))
  )
);
