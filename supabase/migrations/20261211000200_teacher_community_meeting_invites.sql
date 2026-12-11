-- Independent teacher-community project: private meeting invitees and notifications.
-- Apply this migration only to gymofjissiuwpnaxsmcw, not the primary school project.
create table if not exists public.live_session_invitees (
  session_id uuid not null references public.live_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  invited_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (session_id, user_id)
);
create index if not exists live_session_invitees_user_idx
  on public.live_session_invitees(user_id, session_id);
alter table public.live_session_invitees enable row level security;
revoke all on public.live_session_invitees from anon, authenticated;
grant select on public.live_session_invitees to authenticated;
grant all on public.live_session_invitees to service_role;
drop policy if exists live_session_invitees_select_own on public.live_session_invitees;
create policy live_session_invitees_select_own on public.live_session_invitees
  for select to authenticated using (auth.uid() = user_id or auth.uid() = invited_by);

create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  notification_type text not null check (notification_type in ('meeting_invitation','meeting_started','meeting_cancelled')),
  title text not null,
  message text not null default '',
  entity_id uuid,
  action_url text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint user_notifications_dedupe unique (user_id, notification_type, entity_id)
);
create index if not exists user_notifications_user_created_idx
  on public.user_notifications(user_id, created_at desc);
alter table public.user_notifications enable row level security;
revoke all on public.user_notifications from anon, authenticated;
grant select, update on public.user_notifications to authenticated;
grant all on public.user_notifications to service_role;
drop policy if exists user_notifications_select_own on public.user_notifications;
create policy user_notifications_select_own on public.user_notifications
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists user_notifications_update_own on public.user_notifications;
create policy user_notifications_update_own on public.user_notifications
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
