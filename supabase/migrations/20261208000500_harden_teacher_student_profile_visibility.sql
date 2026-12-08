-- Profile directory access for teachers is limited to currently active school memberships and class rosters.
drop policy if exists profiles_read_school_assigned_students on public.profiles;
create policy profiles_read_school_assigned_students on public.profiles
for select to authenticated using (
  exists (
    select 1
    from public.school_class_members scm
    join public.school_teacher_assignments sta
      on sta.class_id=scm.class_id
     and sta.school_id=scm.school_id
    where scm.student_id=profiles.id
      and scm.status='active'
      and sta.teacher_id=(select auth.uid())
      and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id, array['teacher']::text[]))
  )
);
