-- LiveKit meeting foundation for the independent teacher-community Supabase project.
-- Keep this migration separate from the primary student/professional-exam database.
create table if not exists public.live_sessions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 140),
  room_name text not null unique,
  join_code_hash text not null,
  created_by uuid not null references auth.users(id) on delete cascade,
  status text not null default 'scheduled' check (status in ('scheduled','live','ended','cancelled')),
  starts_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  check (ended_at is null or ended_at >= created_at)
);
create index if not exists live_sessions_created_by_idx on public.live_sessions(created_by, created_at desc);
create index if not exists live_sessions_status_idx on public.live_sessions(status, starts_at);
create table if not exists public.live_session_participants (
  session_id uuid not null references public.live_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  participant_role text not null default 'participant' check (participant_role in ('host','participant')),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (session_id,user_id)
);
create index if not exists live_session_participants_user_idx on public.live_session_participants(user_id, joined_at desc);
alter table public.live_sessions enable row level security;
alter table public.live_session_participants enable row level security;
revoke all on table public.live_sessions from anon, authenticated;
revoke all on table public.live_session_participants from anon, authenticated;
grant all on public.live_sessions, public.live_session_participants to service_role;
comment on table public.live_sessions is 'Private LiveKit session registry; approved community members only, via teacher-livekit-token.';
comment on table public.live_session_participants is 'Private participant roster; role assignments are server controlled.';
