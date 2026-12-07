-- Track each paid student's progress through published course resources.
-- A progress row is scoped to one resource and one verified enrollment.
create table if not exists public.tutoring_resource_progress (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.tutoring_course_resources(id) on delete cascade,
  course_id uuid not null references public.tutoring_courses(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'started' check (status in ('started','completed')),
  first_accessed_at timestamptz not null default now(),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (resource_id, student_id),
  check ((status = 'started' and completed_at is null) or (status = 'completed' and completed_at is not null))
);

create index if not exists tutoring_resource_progress_student_idx
  on public.tutoring_resource_progress(student_id, course_id, updated_at desc);
create index if not exists tutoring_resource_progress_course_idx
  on public.tutoring_resource_progress(course_id, student_id, status);

alter table public.tutoring_resource_progress enable row level security;
revoke all on public.tutoring_resource_progress from public, anon, authenticated;
grant select on public.tutoring_resource_progress to authenticated;
grant insert (resource_id, course_id, student_id, status) on public.tutoring_resource_progress to authenticated;
grant update (status) on public.tutoring_resource_progress to authenticated;
grant all on public.tutoring_resource_progress to service_role;

create or replace function public.gosvt_tutoring_guard_resource_progress()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_resource_course uuid;
begin
  if auth.uid() is null or auth.uid() <> new.student_id then
    raise exception 'tutoring_progress_student_mismatch';
  end if;

  select course_id into v_resource_course
    from public.tutoring_course_resources
   where id = new.resource_id and is_published = true;

  if v_resource_course is null or v_resource_course <> new.course_id then
    raise exception 'tutoring_progress_resource_unavailable';
  end if;

  if not exists (
    select 1 from public.tutoring_enrollments e
     where e.course_id = new.course_id
       and e.student_id = new.student_id
       and e.status in ('active','completed')
  ) then
    raise exception 'tutoring_progress_enrollment_required';
  end if;

  if tg_op = 'UPDATE' then
    if new.resource_id <> old.resource_id
       or new.course_id <> old.course_id
       or new.student_id <> old.student_id
       or new.first_accessed_at <> old.first_accessed_at then
      raise exception 'tutoring_progress_identity_immutable';
    end if;
  end if;

  if new.status = 'completed' then
    if tg_op = 'UPDATE' then
      new.completed_at := coalesce(old.completed_at, now());
    else
      new.completed_at := now();
    end if;
  else
    new.completed_at := null;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.gosvt_tutoring_guard_resource_progress() from public, anon, authenticated;

drop trigger if exists tutoring_resource_progress_guard on public.tutoring_resource_progress;
create trigger tutoring_resource_progress_guard
before insert or update on public.tutoring_resource_progress
for each row execute function public.gosvt_tutoring_guard_resource_progress();

create policy tutoring_resource_progress_read_related
on public.tutoring_resource_progress for select to authenticated
using (
  student_id = (select auth.uid())
  or (select public.gosvt_tutoring_is_admin())
  or exists (
    select 1 from public.tutoring_courses c
     where c.id = course_id and c.teacher_id = (select auth.uid())
  )
);

create policy tutoring_resource_progress_student_insert
on public.tutoring_resource_progress for insert to authenticated
with check (
  student_id = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'student')
);

create policy tutoring_resource_progress_student_update
on public.tutoring_resource_progress for update to authenticated
using (
  student_id = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'student')
)
with check (
  student_id = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'student')
);

comment on table public.tutoring_resource_progress is
  'Per-student completion state for published resources in paid tutoring courses; requires an active or completed enrollment.';
