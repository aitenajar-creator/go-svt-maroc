-- Virtual school homework publishing, student submissions and teacher grading.
create table if not exists public.school_homework (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.virtual_schools(id) on delete cascade,
  class_id uuid not null,
  teacher_assignment_id uuid not null,
  title text not null check (char_length(trim(title)) between 3 and 180),
  instructions text not null default '' check (char_length(instructions) <= 10000),
  due_at timestamptz,
  max_score numeric(7,2) not null default 20 check (max_score > 0),
  allow_late boolean not null default false,
  is_published boolean not null default false,
  created_by uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id,class_id,school_id),
  constraint school_homework_assignment_class_fk
    foreign key (teacher_assignment_id,class_id,school_id)
    references public.school_teacher_assignments(id,class_id,school_id) on delete cascade
);
create index if not exists school_homework_class_published_due_idx
  on public.school_homework(school_id,class_id,is_published,due_at);

create table if not exists public.school_homework_submissions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  class_id uuid not null,
  homework_id uuid not null,
  student_id uuid not null references public.profiles(id) on delete cascade,
  response text not null check (char_length(trim(response)) between 1 and 20000),
  status text not null default 'submitted' check (status in ('submitted','returned','graded')),
  score numeric(7,2),
  feedback text not null default '' check (char_length(feedback) <= 5000),
  submitted_at timestamptz not null default now(),
  graded_by uuid references public.profiles(id) on delete set null,
  graded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (homework_id,student_id),
  constraint school_homework_submission_homework_fk
    foreign key (homework_id,class_id,school_id)
    references public.school_homework(id,class_id,school_id) on delete cascade,
  constraint school_homework_submission_roster_fk
    foreign key (class_id,student_id)
    references public.school_class_members(class_id,student_id) on delete cascade,
  constraint school_homework_submission_score_nonnegative check (score is null or score >= 0)
);
create index if not exists school_homework_submissions_class_idx
  on public.school_homework_submissions(school_id,class_id,homework_id,status);
create index if not exists school_homework_submissions_student_idx
  on public.school_homework_submissions(student_id,submitted_at desc);

create or replace function private.gosvt_validate_homework_submission_score()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_max_score numeric; v_teacher_allowed boolean;
begin
  select h.max_score into v_max_score
  from public.school_homework h
  where h.id=new.homework_id
    and h.school_id=new.school_id
    and h.class_id=new.class_id;
  if not found then
    raise exception 'Homework item does not match the submitted class and school';
  end if;

  if tg_op='UPDATE' then
    if auth.uid()=old.student_id then
      -- Learners may only edit the response after the teacher returns it.
      if old.status<>'returned'
        or new.id<>old.id
        or new.status<>'submitted'
        or new.school_id<>old.school_id
        or new.class_id<>old.class_id
        or new.homework_id<>old.homework_id
        or new.student_id<>old.student_id
        or new.score is not null
        or new.feedback<>old.feedback
        or new.graded_by is distinct from old.graded_by
        or new.graded_at is distinct from old.graded_at
        or new.created_at<>old.created_at then
        raise exception 'Learners may only resubmit returned work without changing grading or identity fields';
      end if;
      new.submitted_at := now();
    else
      -- Teacher grading cannot rewrite the learner's identity, answer or submission record.
      if auth.uid() is null
        or new.id<>old.id
        or new.school_id<>old.school_id
        or new.class_id<>old.class_id
        or new.homework_id<>old.homework_id
        or new.student_id<>old.student_id
        or new.response<>old.response
        or new.submitted_at<>old.submitted_at
        or new.created_at<>old.created_at
        or new.status not in ('returned','graded')
        or new.graded_by is distinct from auth.uid()
        or new.graded_at is null then
        raise exception 'Teachers may only grade or return a submission without changing its identity or response';
      end if;
      select exists (
        select 1
        from public.school_homework h
        join public.school_teacher_assignments sta on sta.id=h.teacher_assignment_id
        where h.id=old.homework_id
          and h.school_id=old.school_id
          and h.class_id=old.class_id
          and sta.teacher_id=auth.uid()
          and sta.status='active'
          and (select private.gosvt_is_school_member(sta.school_id,array['teacher']::text[]))
      ) into v_teacher_allowed;
      if not v_teacher_allowed then
        raise exception 'Only the assigned active teacher may grade this submission';
      end if;
      if (new.score is null and new.status<>'returned')
        or (new.score is not null and new.status<>'graded') then
        raise exception 'A returned submission has no score; a graded submission must have a score';
      end if;
    end if;
  end if;

  if new.score is not null and new.score > v_max_score then
    raise exception 'Homework score exceeds the configured maximum';
  end if;
  if new.status='graded' and (new.score is null or new.graded_by is null or new.graded_at is null) then
    raise exception 'Graded submissions require a score and grading metadata';
  end if;
  return new;
end;
$$;
revoke all on function private.gosvt_validate_homework_submission_score() from public,anon,authenticated;
drop trigger if exists school_homework_submission_score_validate on public.school_homework_submissions;
create trigger school_homework_submission_score_validate
before insert or update on public.school_homework_submissions
for each row execute function private.gosvt_validate_homework_submission_score();

alter table public.school_homework enable row level security;
alter table public.school_homework_submissions enable row level security;
grant select,insert,update,delete on public.school_homework to authenticated;
grant select,insert,update on public.school_homework_submissions to authenticated;
revoke delete on public.school_homework_submissions from authenticated;
grant all on public.school_homework to service_role;
grant all on public.school_homework_submissions to service_role;

create policy school_homework_read on public.school_homework
for select to authenticated using (
  (select gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin','academic_director','coordinator']::text[]))
  or exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id=school_homework.teacher_assignment_id
      and sta.school_id=school_homework.school_id
      and sta.class_id=school_homework.class_id
      and sta.teacher_id=(select auth.uid())
      and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id,array['teacher']::text[]))
  )
  or (
    is_published
    and (select private.gosvt_is_school_member(school_id,array['student']::text[]))
    and exists (
      select 1 from public.school_class_members scm
      where scm.school_id=school_homework.school_id
        and scm.class_id=school_homework.class_id
        and scm.student_id=(select auth.uid())
        and scm.status='active'
    )
  )
  or (
    is_published
    and exists (
      select 1 from public.school_guardian_students g
      join public.school_class_members scm on scm.school_id=g.school_id and scm.student_id=g.student_id
      where g.school_id=school_homework.school_id
        and scm.class_id=school_homework.class_id
        and g.guardian_id=(select auth.uid())
        and g.status='active' and g.verified_at is not null
        and scm.status='active'
        and (select private.gosvt_is_school_member(g.school_id,array['guardian']::text[]))
    )
  )
);

create policy school_homework_insert on public.school_homework
for insert to authenticated with check (
  created_by=(select auth.uid())
  and exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id=school_homework.teacher_assignment_id
      and sta.school_id=school_homework.school_id
      and sta.class_id=school_homework.class_id
      and sta.teacher_id=(select auth.uid())
      and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id,array['teacher']::text[]))
  )
);
create policy school_homework_update on public.school_homework
for update to authenticated using (
  exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id=school_homework.teacher_assignment_id
      and sta.school_id=school_homework.school_id
      and sta.class_id=school_homework.class_id
      and sta.teacher_id=(select auth.uid())
      and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id,array['teacher']::text[]))
  )
) with check (
  exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id=school_homework.teacher_assignment_id
      and sta.school_id=school_homework.school_id
      and sta.class_id=school_homework.class_id
      and sta.teacher_id=(select auth.uid())
      and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id,array['teacher']::text[]))
  )
);
create policy school_homework_delete on public.school_homework
for delete to authenticated using (
  exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id=school_homework.teacher_assignment_id
      and sta.school_id=school_homework.school_id
      and sta.class_id=school_homework.class_id
      and sta.teacher_id=(select auth.uid())
      and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id,array['teacher']::text[]))
  )
);

create policy school_homework_submissions_read on public.school_homework_submissions
for select to authenticated using (
  (select gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin','academic_director','coordinator']::text[]))
  or exists (
    select 1 from public.school_homework h
    join public.school_teacher_assignments sta on sta.id=h.teacher_assignment_id
    where h.id=school_homework_submissions.homework_id
      and h.school_id=school_homework_submissions.school_id
      and h.class_id=school_homework_submissions.class_id
      and sta.teacher_id=(select auth.uid())
      and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id,array['teacher']::text[]))
  )
  or (
    student_id=(select auth.uid())
    and (select private.gosvt_is_school_member(school_id,array['student']::text[]))
  )
  or exists (
    select 1 from public.school_guardian_students g
    join public.school_class_members scm on scm.school_id=g.school_id and scm.student_id=g.student_id
    join public.school_homework h on h.school_id=scm.school_id and h.class_id=scm.class_id
    where g.school_id=school_homework_submissions.school_id
      and g.student_id=school_homework_submissions.student_id
      and h.id=school_homework_submissions.homework_id
      and h.is_published=true
      and g.guardian_id=(select auth.uid())
      and g.status='active' and g.verified_at is not null
      and scm.status='active'
      and (select private.gosvt_is_school_member(g.school_id,array['guardian']::text[]))
  )
);
create policy school_homework_submissions_insert on public.school_homework_submissions
for insert to authenticated with check (
  student_id=(select auth.uid())
  and status='submitted'
  and score is null
  and graded_by is null
  and graded_at is null
  and exists (
    select 1 from public.school_class_members scm
    join public.school_homework h
      on h.id=school_homework_submissions.homework_id
     and h.school_id=school_homework_submissions.school_id
     and h.class_id=school_homework_submissions.class_id
    where scm.school_id=school_homework_submissions.school_id
      and scm.class_id=school_homework_submissions.class_id
      and scm.student_id=(select auth.uid())
      and scm.status='active'
      and h.is_published=true
      and (h.due_at is null or h.due_at >= now() or h.allow_late=true)
      and (select private.gosvt_is_school_member(scm.school_id,array['student']::text[]))
  )
);
create policy school_homework_submissions_update on public.school_homework_submissions
for update to authenticated using (
  exists (
    select 1 from public.school_homework h
    join public.school_teacher_assignments sta on sta.id=h.teacher_assignment_id
    where h.id=school_homework_submissions.homework_id
      and h.class_id=school_homework_submissions.class_id
      and h.school_id=school_homework_submissions.school_id
      and sta.teacher_id=(select auth.uid())
      and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id,array['teacher']::text[]))
  )
) with check (
  exists (
    select 1 from public.school_homework h
    join public.school_teacher_assignments sta on sta.id=h.teacher_assignment_id
    where h.id=school_homework_submissions.homework_id
      and h.class_id=school_homework_submissions.class_id
      and h.school_id=school_homework_submissions.school_id
      and sta.teacher_id=(select auth.uid())
      and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id,array['teacher']::text[]))
  )
);
create policy school_homework_submissions_student_resubmit on public.school_homework_submissions
for update to authenticated using (
  student_id=(select auth.uid())
  and status='returned'
  and score is null
  and (select private.gosvt_is_school_member(school_id,array['student']::text[]))
) with check (
  student_id=(select auth.uid())
  and status='submitted'
  and score is null
  and exists (
    select 1 from public.school_class_members scm
    join public.school_homework h
      on h.id=school_homework_submissions.homework_id
     and h.school_id=school_homework_submissions.school_id
     and h.class_id=school_homework_submissions.class_id
    where scm.school_id=school_homework_submissions.school_id
      and scm.class_id=school_homework_submissions.class_id
      and scm.student_id=(select auth.uid())
      and scm.status='active'
      and h.is_published=true
      and (h.due_at is null or h.due_at >= now() or h.allow_late=true)
      and (select private.gosvt_is_school_member(scm.school_id,array['student']::text[]))
  )
);
comment on table public.school_homework is 'Teacher-published assignments scoped to one school, class and subject assignment.';
comment on table public.school_homework_submissions is 'One text submission per learner and homework item; only assigned teachers can grade it.';
