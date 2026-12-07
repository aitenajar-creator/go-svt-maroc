-- Attendance and verified student feedback for paid tutoring sessions.
create or replace function public.gosvt_tutoring_can_manage_session(
  p_session_id uuid,
  p_course_id uuid
) returns boolean
language sql stable security definer
set search_path = pg_catalog, public
as $$
  select auth.uid() is not null and (
    public.gosvt_tutoring_is_admin()
    or exists (
      select 1
      from public.live_sessions s
      join public.tutoring_courses c on c.id = s.tutoring_course_id
      where s.id = p_session_id
        and s.tutoring_course_id = p_course_id
        and c.teacher_id = auth.uid()
    )
  )
$$;
revoke all on function public.gosvt_tutoring_can_manage_session(uuid,uuid) from public, anon;
grant execute on function public.gosvt_tutoring_can_manage_session(uuid,uuid) to authenticated;

create or replace function public.gosvt_tutoring_can_mark_attendance(
  p_session_id uuid,
  p_course_id uuid,
  p_student_id uuid
) returns boolean
language sql stable security definer
set search_path = pg_catalog, public
as $$
  select auth.uid() is not null
    and public.gosvt_tutoring_can_manage_session(p_session_id,p_course_id)
    and exists (
      select 1 from public.live_sessions s
      where s.id = p_session_id
        and s.tutoring_course_id = p_course_id
        and s.status in ('live','ended')
    )
    and exists (
      select 1 from public.tutoring_enrollments e
      where e.course_id = p_course_id
        and e.student_id = p_student_id
        and e.status in ('active','completed')
    )
$$;
revoke all on function public.gosvt_tutoring_can_mark_attendance(uuid,uuid,uuid) from public, anon;
grant execute on function public.gosvt_tutoring_can_mark_attendance(uuid,uuid,uuid) to authenticated;

create or replace function public.gosvt_tutoring_can_review_session(
  p_session_id uuid,
  p_course_id uuid,
  p_student_id uuid
) returns boolean
language sql stable security definer
set search_path = pg_catalog, public
as $$
  select auth.uid() is not null
    and auth.uid() = p_student_id
    and exists (
      select 1 from public.live_sessions s
      where s.id = p_session_id
        and s.tutoring_course_id = p_course_id
        and s.status = 'ended'
    )
    and exists (
      select 1 from public.tutoring_enrollments e
      where e.course_id = p_course_id
        and e.student_id = p_student_id
        and e.status in ('active','completed')
    )
$$;
revoke all on function public.gosvt_tutoring_can_review_session(uuid,uuid,uuid) from public, anon;
grant execute on function public.gosvt_tutoring_can_review_session(uuid,uuid,uuid) to authenticated;

create table if not exists public.tutoring_session_attendance (
  session_id uuid not null references public.live_sessions(id) on delete cascade,
  course_id uuid not null references public.tutoring_courses(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  attendance_status text not null check (attendance_status in ('present','absent','excused')),
  note text not null default '' check (char_length(note) <= 500),
  marked_by uuid not null references public.profiles(id) on delete restrict,
  marked_at timestamptz not null default now(),
  primary key (session_id, student_id)
);
-- Course/session linkage is checked by the restricted SECURITY DEFINER authorization helper.

create index if not exists tutoring_attendance_course_student_idx
  on public.tutoring_session_attendance(course_id, student_id, marked_at desc);

alter table public.tutoring_session_attendance enable row level security;
revoke all on public.tutoring_session_attendance from public, anon, authenticated;
grant select on public.tutoring_session_attendance to authenticated;
grant insert (session_id, course_id, student_id, attendance_status, note, marked_by)
  on public.tutoring_session_attendance to authenticated;
grant update (session_id, course_id, student_id, attendance_status, note, marked_by)
  on public.tutoring_session_attendance to authenticated;
grant all on public.tutoring_session_attendance to service_role;

create policy tutoring_attendance_read_related on public.tutoring_session_attendance
for select to authenticated
using (
  student_id = (select auth.uid())
  or (select public.gosvt_tutoring_can_manage_session(session_id,course_id))
);
create policy tutoring_attendance_teacher_insert on public.tutoring_session_attendance
for insert to authenticated
with check (
  marked_by = (select auth.uid())
  and (select public.gosvt_tutoring_can_mark_attendance(session_id,course_id,student_id))
);
create policy tutoring_attendance_teacher_update on public.tutoring_session_attendance
for update to authenticated
using (
  (select public.gosvt_tutoring_can_mark_attendance(session_id,course_id,student_id))
)
with check (
  marked_by = (select auth.uid())
  and (select public.gosvt_tutoring_can_mark_attendance(session_id,course_id,student_id))
);

create table if not exists public.tutoring_session_reviews (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.live_sessions(id) on delete cascade,
  course_id uuid not null references public.tutoring_courses(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 1000),
  created_at timestamptz not null default now(),
  unique (session_id, student_id)
);
create index if not exists tutoring_session_reviews_course_idx
  on public.tutoring_session_reviews(course_id, created_at desc);

alter table public.tutoring_session_reviews enable row level security;
revoke all on public.tutoring_session_reviews from public, anon, authenticated;
grant select on public.tutoring_session_reviews to authenticated;
grant insert (session_id, course_id, student_id, rating, comment)
  on public.tutoring_session_reviews to authenticated;
grant all on public.tutoring_session_reviews to service_role;

create policy tutoring_reviews_read_related on public.tutoring_session_reviews
for select to authenticated
using (
  student_id = (select auth.uid())
  or (select public.gosvt_tutoring_can_manage_session(session_id,course_id))
);
create policy tutoring_reviews_student_insert on public.tutoring_session_reviews
for insert to authenticated
with check (
  (select public.gosvt_tutoring_can_review_session(session_id,course_id,student_id))
);

comment on table public.tutoring_session_attendance is 'Teacher-managed attendance for paid tutoring sessions; only active paid enrollments can be marked.';
comment on table public.tutoring_session_reviews is 'One verified feedback record per active student per completed paid tutoring session.';
