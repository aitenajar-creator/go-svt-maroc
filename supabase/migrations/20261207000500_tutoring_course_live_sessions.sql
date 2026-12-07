-- Link scheduled LiveKit sessions to paid tutoring offers.
alter table public.live_sessions
  add column if not exists tutoring_course_id uuid
  references public.tutoring_courses(id) on delete set null;
create index if not exists live_sessions_tutoring_course_idx
  on public.live_sessions(tutoring_course_id, starts_at)
  where tutoring_course_id is not null;

comment on column public.live_sessions.tutoring_course_id is
  'Optional paid tutoring course owner; course scheduling is authorized server-side against tutoring_courses.teacher_id.';
