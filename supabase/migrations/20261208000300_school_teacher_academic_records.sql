-- Virtual school: teacher attendance, assessment and scorebook
-- RLS scopes teachers to their own active class assignments and students to their own published records.

create table if not exists public.school_attendance_records (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.virtual_schools(id) on delete cascade,
  class_id uuid not null,
  teacher_assignment_id uuid not null,
  student_id uuid not null references public.profiles(id) on delete cascade,
  session_date date not null,
  attendance_status text not null default 'present'
    check (attendance_status in ('present','late','absent','excused')),
  note text not null default '' check (char_length(note) <= 1000),
  recorded_by uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint school_attendance_assignment_class_fk
    foreign key (teacher_assignment_id,class_id,school_id)
    references public.school_teacher_assignments(id,class_id,school_id) on delete cascade,
  constraint school_attendance_student_roster_fk
    foreign key (class_id,student_id)
    references public.school_class_members(class_id,student_id) on delete cascade,
  constraint school_attendance_unique_per_lesson
    unique (teacher_assignment_id,student_id,session_date)
);

create table if not exists public.school_assessments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.virtual_schools(id) on delete cascade,
  class_id uuid not null,
  teacher_assignment_id uuid not null,
  title text not null check (char_length(trim(title)) between 2 and 180),
  assessment_type text not null default 'quiz'
    check (assessment_type in ('quiz','exam','homework','oral','practical','project')),
  held_on date not null,
  max_score numeric(7,2) not null default 20 check (max_score > 0 and max_score <= 1000),
  coefficient numeric(5,2) not null default 1 check (coefficient > 0 and coefficient <= 20),
  description text not null default '' check (char_length(description) <= 3000),
  is_published boolean not null default false,
  created_by uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint school_assessments_assignment_class_fk
    foreign key (teacher_assignment_id,class_id,school_id)
    references public.school_teacher_assignments(id,class_id,school_id) on delete cascade,
  constraint school_assessments_id_school_class_key unique (id,school_id,class_id)
);

create table if not exists public.school_assessment_scores (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  class_id uuid not null,
  assessment_id uuid not null,
  student_id uuid not null references public.profiles(id) on delete cascade,
  score numeric(7,2) not null check (score >= 0),
  feedback text not null default '' check (char_length(feedback) <= 1500),
  entered_by uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint school_scores_assessment_fk
    foreign key (assessment_id,school_id,class_id)
    references public.school_assessments(id,school_id,class_id) on delete cascade,
  constraint school_scores_student_roster_fk
    foreign key (class_id,student_id)
    references public.school_class_members(class_id,student_id) on delete cascade,
  constraint school_scores_unique_student_assessment unique (assessment_id,student_id)
);

create index if not exists school_attendance_teacher_date_idx
  on public.school_attendance_records(teacher_assignment_id,session_date desc);
create index if not exists school_attendance_student_date_idx
  on public.school_attendance_records(student_id,session_date desc);
create index if not exists school_assessments_class_date_idx
  on public.school_assessments(class_id,held_on desc);
create index if not exists school_scores_student_assessment_idx
  on public.school_assessment_scores(student_id,assessment_id);

alter table public.school_attendance_records enable row level security;
alter table public.school_assessments enable row level security;
alter table public.school_assessment_scores enable row level security;

drop policy if exists school_attendance_read on public.school_attendance_records;
create policy school_attendance_read on public.school_attendance_records
for select to authenticated using (
  (select gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id, array['school_owner','school_admin','academic_director']::text[]))
  or exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id=school_attendance_records.teacher_assignment_id
      and sta.school_id=school_attendance_records.school_id
      and sta.class_id=school_attendance_records.class_id
      and sta.teacher_id=(select auth.uid()) and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id, array['teacher']::text[]))
  )
);

drop policy if exists school_attendance_insert on public.school_attendance_records;
create policy school_attendance_insert on public.school_attendance_records
for insert to authenticated with check (
  recorded_by=(select auth.uid())
  and exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id=school_attendance_records.teacher_assignment_id
      and sta.school_id=school_attendance_records.school_id
      and sta.class_id=school_attendance_records.class_id
      and sta.teacher_id=(select auth.uid()) and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id, array['teacher']::text[]))
  )
  and exists (
    select 1 from public.school_class_members scm
    where scm.class_id=school_attendance_records.class_id
      and scm.student_id=school_attendance_records.student_id and scm.status='active'
  )
);

drop policy if exists school_attendance_update on public.school_attendance_records;
create policy school_attendance_update on public.school_attendance_records
for update to authenticated using (
  (select gosvt_tutoring_is_admin())
  or exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id=school_attendance_records.teacher_assignment_id
      and sta.school_id=school_attendance_records.school_id
      and sta.class_id=school_attendance_records.class_id
      and sta.teacher_id=(select auth.uid()) and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id, array['teacher']::text[]))
  )
) with check (
  (select gosvt_tutoring_is_admin())
  or (recorded_by=(select auth.uid()) and exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id=school_attendance_records.teacher_assignment_id
      and sta.school_id=school_attendance_records.school_id
      and sta.class_id=school_attendance_records.class_id
      and sta.teacher_id=(select auth.uid()) and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id, array['teacher']::text[]))
  ))
);

drop policy if exists school_attendance_delete on public.school_attendance_records;
create policy school_attendance_delete on public.school_attendance_records
for delete to authenticated using (
  (select gosvt_tutoring_is_admin())
  or exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id=school_attendance_records.teacher_assignment_id
      and sta.school_id=school_attendance_records.school_id
      and sta.class_id=school_attendance_records.class_id
      and sta.teacher_id=(select auth.uid()) and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id, array['teacher']::text[]))
  )
);

drop policy if exists school_assessments_read on public.school_assessments;
create policy school_assessments_read on public.school_assessments
for select to authenticated using (
  (select gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id, array['school_owner','school_admin','academic_director']::text[]))
  or exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id=school_assessments.teacher_assignment_id
      and sta.school_id=school_assessments.school_id
      and sta.class_id=school_assessments.class_id
      and sta.teacher_id=(select auth.uid()) and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id, array['teacher']::text[]))
  )
  or (is_published and exists (
    select 1 from public.school_class_members scm
    where scm.class_id=school_assessments.class_id
      and scm.student_id=(select auth.uid()) and scm.status='active'
  ))
);

drop policy if exists school_assessments_insert on public.school_assessments;
create policy school_assessments_insert on public.school_assessments
for insert to authenticated with check (
  created_by=(select auth.uid()) and exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id=school_assessments.teacher_assignment_id
      and sta.school_id=school_assessments.school_id
      and sta.class_id=school_assessments.class_id
      and sta.teacher_id=(select auth.uid()) and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id, array['teacher']::text[]))
  )
);

drop policy if exists school_assessments_update on public.school_assessments;
create policy school_assessments_update on public.school_assessments
for update to authenticated using (
  (select gosvt_tutoring_is_admin())
  or exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id=school_assessments.teacher_assignment_id
      and sta.school_id=school_assessments.school_id
      and sta.class_id=school_assessments.class_id
      and sta.teacher_id=(select auth.uid()) and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id, array['teacher']::text[]))
  )
) with check (
  (select gosvt_tutoring_is_admin())
  or (created_by=(select auth.uid()) and exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id=school_assessments.teacher_assignment_id
      and sta.school_id=school_assessments.school_id
      and sta.class_id=school_assessments.class_id
      and sta.teacher_id=(select auth.uid()) and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id, array['teacher']::text[]))
  ))
);

drop policy if exists school_assessments_delete on public.school_assessments;
create policy school_assessments_delete on public.school_assessments
for delete to authenticated using (
  (select gosvt_tutoring_is_admin())
  or exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id=school_assessments.teacher_assignment_id
      and sta.school_id=school_assessments.school_id
      and sta.class_id=school_assessments.class_id
      and sta.teacher_id=(select auth.uid()) and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id, array['teacher']::text[]))
  )
);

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
  or (student_id=(select auth.uid()) and exists (
    select 1 from public.school_assessments sa
    where sa.id=school_assessment_scores.assessment_id
      and sa.is_published=true
  ))
);

drop policy if exists school_scores_insert on public.school_assessment_scores;
create policy school_scores_insert on public.school_assessment_scores
for insert to authenticated with check (
  entered_by=(select auth.uid()) and exists (
    select 1 from public.school_assessments sa
    join public.school_teacher_assignments sta on sta.id=sa.teacher_assignment_id
    where sa.id=school_assessment_scores.assessment_id
      and sa.school_id=school_assessment_scores.school_id
      and sa.class_id=school_assessment_scores.class_id
      and sta.teacher_id=(select auth.uid()) and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id, array['teacher']::text[]))
  )
);

drop policy if exists school_scores_update on public.school_assessment_scores;
create policy school_scores_update on public.school_assessment_scores
for update to authenticated using (
  (select gosvt_tutoring_is_admin())
  or exists (
    select 1 from public.school_assessments sa
    join public.school_teacher_assignments sta on sta.id=sa.teacher_assignment_id
    where sa.id=school_assessment_scores.assessment_id
      and sa.school_id=school_assessment_scores.school_id
      and sa.class_id=school_assessment_scores.class_id
      and sta.teacher_id=(select auth.uid()) and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id, array['teacher']::text[]))
  )
) with check (
  (select gosvt_tutoring_is_admin())
  or (entered_by=(select auth.uid()) and exists (
    select 1 from public.school_assessments sa
    join public.school_teacher_assignments sta on sta.id=sa.teacher_assignment_id
    where sa.id=school_assessment_scores.assessment_id
      and sa.school_id=school_assessment_scores.school_id
      and sa.class_id=school_assessment_scores.class_id
      and sta.teacher_id=(select auth.uid()) and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id, array['teacher']::text[]))
  ))
);

drop policy if exists school_scores_delete on public.school_assessment_scores;
create policy school_scores_delete on public.school_assessment_scores
for delete to authenticated using (
  (select gosvt_tutoring_is_admin())
  or exists (
    select 1 from public.school_assessments sa
    join public.school_teacher_assignments sta on sta.id=sa.teacher_assignment_id
    where sa.id=school_assessment_scores.assessment_id
      and sa.school_id=school_assessment_scores.school_id
      and sa.class_id=school_assessment_scores.class_id
      and sta.teacher_id=(select auth.uid()) and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id, array['teacher']::text[]))
  )
);

drop policy if exists profiles_read_school_assigned_students on public.profiles;
create policy profiles_read_school_assigned_students on public.profiles
for select to authenticated using (
  exists (
    select 1 from public.school_class_members scm
    join public.school_teacher_assignments sta
      on sta.class_id=scm.class_id and sta.school_id=scm.school_id
    where scm.student_id=profiles.id
      and scm.status='active'
      and sta.teacher_id=(select auth.uid())
      and sta.status='active'
  )
);

grant select,insert,update,delete on public.school_attendance_records to authenticated;
grant select,insert,update,delete on public.school_assessments to authenticated;
grant select,insert,update,delete on public.school_assessment_scores to authenticated;

-- Keep entered marks within the assessment's configured maximum, including later changes.
create or replace function public.school_validate_assessment_score()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_max_score numeric(7,2);
begin
  if tg_table_name = 'school_assessment_scores' then
    select sa.max_score into v_max_score
    from public.school_assessments sa
    where sa.id = new.assessment_id
      and sa.school_id = new.school_id
      and sa.class_id = new.class_id;
    if v_max_score is null then
      raise exception 'Assessment is unavailable for this score.';
    end if;
    if new.score > v_max_score then
      raise exception 'Score cannot exceed the assessment maximum (%).', v_max_score;
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' and new.max_score is distinct from old.max_score then
    if exists (
      select 1 from public.school_assessment_scores s
      where s.assessment_id = new.id and s.score > new.max_score
    ) then
      raise exception 'Maximum score cannot be reduced below an already recorded score.';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.school_validate_assessment_score() from public, anon, authenticated;

drop trigger if exists school_assessment_score_validate on public.school_assessment_scores;
create trigger school_assessment_score_validate
before insert or update of score, assessment_id, school_id, class_id
on public.school_assessment_scores
for each row execute function public.school_validate_assessment_score();

drop trigger if exists school_assessment_max_score_validate on public.school_assessments;
create trigger school_assessment_max_score_validate
before update of max_score on public.school_assessments
for each row execute function public.school_validate_assessment_score();
