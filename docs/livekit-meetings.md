# GO SVT Live — LiveKit foundation

This PR introduces the secure backend foundation only. It deliberately does not publish a meeting UI or enable recording.

## Database separation
- `supabase/migrations/20261207000100_livekit_sessions.sql` belongs to project `faztvkeyrxvmjzzfuyiu` (student space + professional-exam area).
- `supabase/teacher-community/migrations/20261207000100_livekit_sessions.sql` belongs to independent project `gymofjissiuwpnaxsmcw` (teacher community).

Apply each SQL migration only to its named project. Do not combine them.

## Edge Functions
- Deploy `livekit-token` to the primary project.
- Deploy `teacher-livekit-token` to the teacher-community project.
- Both functions require Supabase's standard function secrets plus `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET`.
- Never put LiveKit API credentials in browser code.

## API
POST JSON with Supabase access token in Authorization:
- `{ action: "create", title, area? }` — teacher/admin only; returns a one-time join code and host token.
- `{ action: "join", sessionId, joinCode }` — authenticated account with valid code; returns participant token.
- `{ action: "end", sessionId }` — host or admin only.

The primary project checks the authoritative `profiles.role` column. The independent teacher project checks approved membership or the admin table. User-editable auth metadata is never used for authorization.

## Safety and scope
- Meeting tokens expire after two hours.
- Recording is not implemented and cannot start from this backend. Add explicit, documented consent and an appropriate private recording-storage policy before implementing recording, especially for sessions involving students who may be minors.
- This foundation does not yet add the front-end room UI, screen sharing controls, chat UI, attendance dashboard, or recording. Those belong in the next implementation stage after reviewing this backend PR.
