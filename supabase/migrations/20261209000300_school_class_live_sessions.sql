-- Link GO SVT Live sessions to an active school teacher assignment and its class roster.
alter table public.live_sessions
  add column if not exists school_id uuid references public.virtual_schools(id) on delete cascade,
  add column if not exists class_id uuid,
  add column if not exists teacher_assignment_id uuid;

alter table public.live_sessions
  drop constraint if exists live_sessions_session_kind_check;
alter table public.live_sessions
  add constraint live_sessions_session_kind_check
  check (session_kind in ('instant','revision','private_tutoring','class_lesson'));

alter table public.live_sessions
  drop constraint if exists live_sessions_school_assignment_check;
alter table public.live_sessions
  add constraint live_sessions_school_assignment_check
  check (
    (school_id is null and class_id is null and teacher_assignment_id is null)
    or (school_id is not null and class_id is not null and teacher_assignment_id is not null)
  );

alter table public.live_sessions
  drop constraint if exists live_sessions_teacher_assignment_fk;
alter table public.live_sessions
  add constraint live_sessions_teacher_assignment_fk
  foreign key (teacher_assignment_id,class_id,school_id)
  references public.school_teacher_assignments(id,class_id,school_id)
  on delete cascade;

create index if not exists live_sessions_school_assignment_idx
  on public.live_sessions(teacher_assignment_id,starts_at desc)
  where session_kind='class_lesson';

comment on column public.live_sessions.teacher_assignment_id is
  'Active school teaching assignment for a class lesson session; roster invitations are created server-side.';
