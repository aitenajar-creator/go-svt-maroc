-- A guardian-facing attendance projection that deliberately excludes internal teacher notes.
drop policy if exists school_attendance_read_guardians on public.school_attendance_records;
create policy school_attendance_read_guardians on public.school_attendance_records
for select to authenticated using (
  exists (
    select 1 from public.school_guardian_students g
    join public.school_class_members scm
      on scm.school_id=g.school_id and scm.student_id=g.student_id
    where g.school_id=school_attendance_records.school_id
      and g.student_id=school_attendance_records.student_id
      and scm.class_id=school_attendance_records.class_id
      and g.guardian_id=(select auth.uid())
      and g.status='active' and g.verified_at is not null
      and scm.status='active'
      and (select private.gosvt_is_school_member(g.school_id,array['guardian']::text[]))
  )
);
create or replace view public.school_guardian_attendance_summary
with (security_invoker=true)
as
select school_id,class_id,student_id,session_date,attendance_status,created_at
from public.school_attendance_records;
grant select on public.school_guardian_attendance_summary to authenticated;
comment on view public.school_guardian_attendance_summary is 'Guardian-visible attendance status only; internal teacher notes and recorder identity are excluded.';
