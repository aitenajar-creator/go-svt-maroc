# GO SVT Live — LiveKit meetings

This pull request adds the meeting backend foundation and a shared browser meeting interface for the three GO SVT spaces.

## Where each part belongs
- `supabase/migrations/20261207000100_livekit_sessions.sql` and `supabase/functions/livekit-token` belong to project `faztvkeyrxvmjzzfuyiu` (student space + professional-exam area).
- `supabase/migrations/20261207000200_teacher_community_livekit_sessions.sql` and `supabase/functions/teacher-livekit-token` belong to independent project `gymofjissiuwpnaxsmcw` (teacher community).
- Do not combine the two Supabase projects or apply the teacher migration to the primary project.

## Browser interface
The shared `live-meetings.js` and `live-meetings.css` files add a launcher to:
- Student space on the main site.
- Professional-exam area.
- Teacher community.

The room UI supports microphone, camera, screen-share toggle, participant list, text chat, invite code/session ID display, and host end-session action. Host termination calls LiveKit's room service to close the active room; participant departures are recorded when the room UI closes.

## Edge Functions and secrets
Deploy `livekit-token` to the primary project and `teacher-livekit-token` to the teacher-community project. Both functions require the standard Supabase function secrets plus:
- `LIVEKIT_URL`
- `LIVEKIT_API_KEY`
- `LIVEKIT_API_SECRET`

Never place LiveKit API credentials in browser code. The browser imports the public LiveKit client SDK only; all privileged token signing happens server-side.

## API
POST JSON with a Supabase access token in Authorization:
- `{ action: "create", title, area? }` — teacher/admin only; returns a session-specific invitation code and host token.
- `{ action: "join", sessionId, joinCode }` — authenticated account with a valid invitation code; returns a participant token.
- `{ action: "leave", sessionId }` — records the authenticated participant's departure.
- `{ action: "end", sessionId }` — host or admin only.

The primary project checks the authoritative `profiles.role` column. The independent teacher project checks approved membership or the admin table. User-editable auth metadata is never used for authorization.

## Deployment status and safety
No live database migration or Edge Function deployment has been performed by this pull request. The UI will remain unavailable until the corresponding migrations and functions are deployed to both projects. Deploy the paired migration and function only after reviewing the PR and confirming the three LiveKit secrets exist in each project.

Meeting tokens expire after two hours. Recording is intentionally not implemented and cannot start from this version. Do not enable recording until explicit participant/guardian consent, a private recording-storage policy, access controls, and retention/deletion rules are implemented and tested. This is especially important for sessions involving students who may be minors.

## Verification still required
Before production release, test all three spaces with real accounts and separate browsers: student join permissions, teacher/admin host permissions, approved teacher-community membership, invalid invitation codes, session end behavior, camera/microphone permissions, screen sharing, reconnects, and participant departure records.