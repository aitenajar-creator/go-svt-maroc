-- Allow Supabase Storage to evaluate existing recording-object RLS policies.
-- RLS remains enabled; the existing policy delegates every row decision to
-- can_access_live_session_recording(id), which is SECURITY DEFINER and checks
-- the current user's school role/class membership.
grant select on table public.live_session_recordings to authenticated;
