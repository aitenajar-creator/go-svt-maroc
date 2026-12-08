-- Verified guardian-to-learner links and strictly scoped guardian read access.
create table if not exists public.school_guardian_students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  guardian_id uuid not null,
  student_id uuid not null,
  relationship text not null default 'ولي أمر' check (char_length(trim(relationship)) between 2 and 40),
  status text not null default 'pending' check (status in ('pending','active','revoked')),
  verified_by uuid references public.profiles(id) on delete set null,
  verified_at timestamptz,
  created_by uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint school_guardian_students_not_self check (guardian_id <> student_id),
  constraint school_guardian_membership_fk
    foreign key (school_id,guardian_id) references public.school_memberships(school_id,user_id) on delete cascade,
  constraint school_student_membership_fk
    foreign key (school_id,student_id) references public.school_memberships(school_id,user_id) on delete cascade,
  unique (school_id,guardian_id,student_id)
);
create index if not exists school_guardian_students_guardian_idx
  on public.school_guardian_students(school_id,guardian_id,status);
create index if not exists school_guardian_students_student_idx
  on public.school_guardian_students(school_id,student_id,status);

-- A relationship is activated only after both accounts hold the correct active school roles.
create or replace function private.gosvt_validate_guardian_student_link()
returns trigger
language plpgsql
security definer
set search_path = ''
as $
begin
  if not exists (
    select 1 from public.school_memberships gm
    where gm.school_id=new.school_id and gm.user_id=new.guardian_id
      and gm.role='guardian' and gm.status='active'
  ) then
    raise exception 'Guardian must have an active guardian membership in this school';
  end if;
  if not exists (
    select 1 from public.school_memberships sm
    where sm.school_id=new.school_id and sm.user_id=new.student_id
      and sm.role='student' and sm.status='active'
  ) then
    raise exception 'Learner must have an active student membership in this school';
  end if;
  if new.status='active' and (new.verified_at is null or new.verified_by is null) then
    raise exception 'Active guardian links require school verification';
  end if;
  return new;
end;
$;
revoke all on function private.gosvt_validate_guardian_student_link() from public,anon,authenticated;
drop trigger if exists school_guardian_student_link_validate on public.school_guardian_students;
create trigger school_guardian_student_link_validate
before insert or update on public.school_guardian_students
for each row execute function private.gosvt_validate_guardian_student_link();

alter table public.school_guardian_students enable row level security;
grant select,insert,update,delete on public.school_guardian_students to authenticated;
grant all on public.school_guardian_students to service_role;

drop policy if exists school_guardian_students_read on public.school_guardian_students;
create policy school_guardian_students_read on public.school_guardian_students
for select to authenticated using (
  guardian_id=(select auth.uid())
  or student_id=(select auth.uid())
  or (select gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin','academic_director','coordinator']::text[]))
);
drop policy if exists school_guardian_students_manage on public.school_guardian_students;
create policy school_guardian_students_manage on public.school_guardian_students
for all to authenticated using (
  (select gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin','academic_director']::text[]))
) with check (
  (select gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin','academic_director']::text[]))
);

-- Guardians only see children explicitly verified by the school.
drop policy if exists profiles_read_guardian_children on public.profiles;
create policy profiles_read_guardian_children on public.profiles
for select to authenticated using (
  exists (
    select 1 from public.school_guardian_students g
    where g.student_id=profiles.id
      and g.guardian_id=(select auth.uid())
      and g.status='active'
      and (select private.gosvt_is_school_member(g.school_id,array['guardian']::text[]))
      and g.verified_at is not null
  )
);

drop policy if exists school_class_members_read_guardians on public.school_class_members;
create policy school_class_members_read_guardians on public.school_class_members
for select to authenticated using (
  exists (
    select 1 from public.school_guardian_students g
    where g.school_id=school_class_members.school_id
      and g.student_id=school_class_members.student_id
      and g.guardian_id=(select auth.uid())
      and g.status='active'
      and (select private.gosvt_is_school_member(g.school_id,array['guardian']::text[])) and g.verified_at is not null
      and (select private.gosvt_is_school_member(g.school_id,array['guardian']::text[]))
  )
);
drop policy if exists school_classes_read_guardians on public.school_classes;
create policy school_classes_read_guardians on public.school_classes
for select to authenticated using (
  exists (
    select 1 from public.school_guardian_students g
    join public.school_class_members scm
      on scm.school_id=g.school_id and scm.student_id=g.student_id
    where g.school_id=school_classes.school_id
      and scm.class_id=school_classes.id
      and g.guardian_id=(select auth.uid())
      and g.status='active'
      and (select private.gosvt_is_school_member(g.school_id,array['guardian']::text[])) and g.verified_at is not null
      and scm.status='active'
  )
);
drop policy if exists school_academic_years_read_guardians on public.school_academic_years;
create policy school_academic_years_read_guardians on public.school_academic_years
for select to authenticated using (
  exists (
    select 1 from public.school_guardian_students g
    join public.school_class_members scm on scm.school_id=g.school_id and scm.student_id=g.student_id
    join public.school_classes c on c.id=scm.class_id and c.school_id=scm.school_id
    where g.school_id=school_academic_years.school_id
      and c.academic_year_id=school_academic_years.id
      and g.guardian_id=(select auth.uid())
      and g.status='active'
      and (select private.gosvt_is_school_member(g.school_id,array['guardian']::text[])) and g.verified_at is not null and scm.status='active'\n      and (select private.gosvt_is_school_member(g.school_id,array['guardian']::text[]))
  )
);
drop policy if exists school_teacher_assignments_read_guardians on public.school_teacher_assignments;
create policy school_teacher_assignments_read_guardians on public.school_teacher_assignments
for select to authenticated using (
  status='active' and exists (
    select 1 from public.school_guardian_students g
    join public.school_class_members scm on scm.school_id=g.school_id and scm.student_id=g.student_id
    where g.school_id=school_teacher_assignments.school_id
      and scm.class_id=school_teacher_assignments.class_id
      and g.guardian_id=(select auth.uid())
      and g.status='active'
      and (select private.gosvt_is_school_member(g.school_id,array['guardian']::text[])) and g.verified_at is not null and scm.status='active'
  )
);
drop policy if exists school_timetable_read_guardians on public.school_timetable_entries;
create policy school_timetable_read_guardians on public.school_timetable_entries
for select to authenticated using (
  is_active and exists (
    select 1 from public.school_guardian_students g
    join public.school_class_members scm on scm.school_id=g.school_id and scm.student_id=g.student_id
    where g.school_id=school_timetable_entries.school_id
      and scm.class_id=school_timetable_entries.class_id
      and g.guardian_id=(select auth.uid())
      and g.status='active'
      and (select private.gosvt_is_school_member(g.school_id,array['guardian']::text[])) and g.verified_at is not null and scm.status='active'
  )
);
drop policy if exists school_assessments_read_guardians on public.school_assessments;
create policy school_assessments_read_guardians on public.school_assessments
for select to authenticated using (
  is_published and exists (
    select 1 from public.school_guardian_students g
    join public.school_class_members scm on scm.school_id=g.school_id and scm.student_id=g.student_id
    where g.school_id=school_assessments.school_id
      and scm.class_id=school_assessments.class_id
      and g.guardian_id=(select auth.uid())
      and g.status='active'
      and (select private.gosvt_is_school_member(g.school_id,array['guardian']::text[])) and g.verified_at is not null and scm.status='active'
  )
);
drop policy if exists school_scores_read_guardians on public.school_assessment_scores;
create policy school_scores_read_guardians on public.school_assessment_scores
for select to authenticated using (
  exists (
    select 1 from public.school_guardian_students g
    join public.school_class_members scm on scm.school_id=g.school_id and scm.student_id=g.student_id
    join public.school_assessments sa
      on sa.school_id=scm.school_id and sa.class_id=scm.class_id
    where g.school_id=school_assessment_scores.school_id
      and g.student_id=school_assessment_scores.student_id
      and sa.id=school_assessment_scores.assessment_id
      and sa.is_published=true
      and g.guardian_id=(select auth.uid())
      and g.status='active'
      and (select private.gosvt_is_school_member(g.school_id,array['guardian']::text[])) and g.verified_at is not null and scm.status='active'
  )
);
comment on table public.school_guardian_students is 'School-verified guardian-to-student relationships; guardian access is limited to linked children.';
