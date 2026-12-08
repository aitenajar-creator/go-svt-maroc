-- Allow learners to read only the teaching assignments attached to their own active class roster.
drop policy if exists school_teacher_assignments_read on public.school_teacher_assignments;
create policy school_teacher_assignments_read on public.school_teacher_assignments
for select to authenticated using (
  (select gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id, array['school_owner','school_admin','academic_director','coordinator']::text[]))
  or (
    teacher_id=(select auth.uid())
    and status='active'
    and (select private.gosvt_is_school_member(school_id, array['teacher']::text[]))
  )
  or (
    status='active'
    and (select private.gosvt_is_school_member(school_id, array['student']::text[]))
    and exists (
      select 1 from public.school_class_members scm
      where scm.school_id=school_teacher_assignments.school_id
        and scm.class_id=school_teacher_assignments.class_id
        and scm.student_id=(select auth.uid())
        and scm.status='active'
    )
  )
);
