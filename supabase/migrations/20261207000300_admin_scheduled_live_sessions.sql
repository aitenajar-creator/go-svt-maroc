-- Scheduled LiveKit sessions managed from the GO SVT site owner dashboard.
-- This migration is for the primary student/professional-exam Supabase project only.
alter table public.live_sessions
  add column if not exists session_kind text not null default 'instant',
  add column if not exists audience text not null default 'private',
  add column if not exists description text not null default '',
  add column if not exists study_level text,
  add column if not exists study_track text,
  add column if not exists duration_minutes integer not null default 60,
  add column if not exists is_published boolean not null default false;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'live_sessions_session_kind_check') then
    alter table public.live_sessions add constraint live_sessions_session_kind_check
      check (session_kind in ('instant','revision','private_tutoring'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'live_sessions_audience_check') then
    alter table public.live_sessions add constraint live_sessions_audience_check
      check (audience in ('public','private'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'live_sessions_duration_check') then
    alter table public.live_sessions add constraint live_sessions_duration_check
      check (duration_minutes between 15 and 240);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'live_sessions_level_track_check') then
    alter table public.live_sessions add constraint live_sessions_level_track_check
      check (
        (study_level is null and study_track is null) or
        (study_level = 'TC' and study_track in ('TCS','TCL')) or
        (study_level = '1BAC' and study_track in ('1BACSE','1BACSM','1BACL')) or
        (study_level = '2BAC' and study_track in ('2BACSVT','2BACSP','2BACSM'))
      );
  end if;
end $$;

create table if not exists public.live_session_invitees (
  session_id uuid not null references public.live_sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  invited_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (session_id, user_id)
);
create index if not exists live_session_invitees_user_idx
  on public.live_session_invitees(user_id, session_id);
alter table public.live_session_invitees enable row level security;
revoke all on public.live_session_invitees from anon, authenticated;
grant all on public.live_session_invitees to service_role;

create index if not exists live_sessions_public_schedule_idx
  on public.live_sessions(area, study_level, study_track, starts_at)
  where is_published = true and audience = 'public' and status in ('scheduled','live');

comment on column public.live_sessions.session_kind is 'instant, public revision, or individually assigned private tutoring.';
comment on column public.live_sessions.audience is 'public sessions are listed to matching students; private sessions require an invitee record.';
comment on table public.live_session_invitees is 'Private tutoring invitees; only the server-side livekit-token function reads this table.';
