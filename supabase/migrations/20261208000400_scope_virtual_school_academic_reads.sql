-- Narrow school catalogue visibility to assigned or enrolled classes.
-- Teacher, learner and manager reads remain isolated by school and role.

drop policy if exists school_classes_read on public.school_classes;
create policy school_classes_read on public.school_classes
for select to authenticated using (
  (select gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id, array['school_owner','school_admin','academic_director','coordinator']::text[]))
  or (
    (select private.gosvt_is_school_member(school_id, array['teacher']::text[]))
    and exists (
      select 1 from public.school_teacher_assignments sta
      where sta.school_id=school_classes.school_id
        and sta.class_id=school_classes.id
        and sta.teacher_id=(select auth.uid())
        and sta.status='active'
    )
  )
  or (
    (select private.gosvt_is_school_member(school_id, array['student']::text[]))
    and exists (
      select 1 from public.school_class_members scm
      where scm.school_id=school_classes.school_id
        and scm.class_id=school_classes.id
        and scm.student_id=(select auth.uid())
        and scm.status='active'
    )
  )
);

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
);

drop policy if exists school_academic_years_read on public.school_academic_years;
create policy school_academic_years_read on public.school_academic_years
for select to authenticated using (
  (select gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id, array['school_owner','school_admin','academic_director','coordinator']::text[]))
  or exists (
    select 1 from public.school_classes c
    where c.school_id=school_academic_years.school_id
      and c.academic_year_id=school_academic_years.id
      and (
        exists (select 1 from public.school_teacher_assignments sta
          where sta.school_id=c.school_id and sta.class_id=c.id
            and sta.teacher_id=(select auth.uid()) and sta.status='active')
        or exists (select 1 from public.school_class_members scm
          where scm.school_id=c.school_id and scm.class_id=c.id
            and scm.student_id=(select auth.uid()) and scm.status='active')
      )
  )
);

drop policy if exists school_departments_read on public.school_departments;
create policy school_departments_read on public.school_departments
for select to authenticated using (
  (select gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id, array['school_owner','school_admin','academic_director','coordinator']::text[]))
  or exists (
    select 1 from public.school_classes c
    where c.school_id=school_departments.school_id
      and c.department_id=school_departments.id
      and (
        exists (select 1 from public.school_teacher_assignments sta
          where sta.school_id=c.school_id and sta.class_id=c.id
            and sta.teacher_id=(select auth.uid()) and sta.status='active')
        or exists (select 1 from public.school_class_members scm
          where scm.school_id=c.school_id and scm.class_id=c.id
            and scm.student_id=(select auth.uid()) and scm.status='active')
      )
  )
);

-- A published mark is visible only while the learner remains actively enrolled in that class.
drop policy if exists school_scores_read on public.school_assessment_scores;
create policy school_scores_read on public.school_assessment_scores
for select to authenticated using (
  (select gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id, array['school_owner','school_admin','academic_director']::text[]))
  or exists (
    select 1 from public.school_assessments sa
    join public.school_teacher_assignments sta on sta.id=sa.teacher_assignment_id
    where sa.id=school_assessment_scores.assessment_id
      and sa.school_id=school_assessment_scores.school_id
      and sa.class_id=school_assessment_scores.class_id
      and sta.teacher_id=(select auth.uid()) and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id, array['teacher']::text[]))
  )
  or (
    student_id=(select auth.uid())
    and exists (
      select 1 from public.school_assessments sa
      join public.school_class_members scm
        on scm.class_id=sa.class_id and scm.school_id=sa.school_id
      where sa.id=school_assessment_scores.assessment_id
        and sa.school_id=school_assessment_scores.school_id
        and sa.class_id=school_assessment_scores.class_id
        and sa.is_published=true
        and scm.student_id=(select auth.uid())
        and scm.status='active'
    )
  )
);
