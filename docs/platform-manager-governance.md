# Platform manager governance — phase 1

## Scope

This migration introduces a delegated platform-staff model without changing `profiles.role`, the existing `gosvt_platform_admin()` helper, or school-level roles.

- The platform owner remains the account whose `profiles.role = 'admin'`.
- The owner-only `gosvt_platform_set_manager` RPC grants, updates, or revokes a delegated manager's explicit permission set.
- Browser clients cannot read or write `platform_staff_roles` directly.
- `platform_governance_audit` is append-only for application roles. It records manager changes and privileged conversation reviews without copying message content into the audit record.
- The conversation-review RPC requires the `chat.review` capability and a reason of 20–1000 characters. It returns at most 200 recent message rows from one direct or group conversation and records the review before returning message content. **It is disabled by default in the database** until a separate reviewed rollout publishes and confirms the privacy notice for affected users.
- `gosvt_platform_admin()` is intentionally unchanged; delegated managers do not inherit existing owner-only administration policies.

## Initial permission keys

The grantable capabilities in this increment are `audit.read`, `chat.review`, `platform.overview`, and `schools.read`. The overview endpoint returns aggregate counts only (accounts by role, schools, classes, memberships, homework, submissions, assessments, attendance records, and guardian links); it does not return names, emails, message bodies, or individual learner records. Every overview request is recorded in the append-only governance audit. The `schools.read` capability provides a searchable, paginated, read-only directory and an institution detail view. Details include the institution's name, slug, status, creation date and timezone plus aggregate class, membership-status and role, homework, submission, assessment, and attendance counts. No personal names, emails, learner identifiers, submission text, grades, or contact details are returned. Directory searches and detail views are audited. Additional permissions will be added only alongside their working database operations, tests, and manager UI modules; there are no placeholder grants.

## Interface and language

The command centre uses the same three-language selector and persisted language preference as the main site: Arabic, French, and English. Its static labels use the shared language system, while dynamic manager, school-directory, overview, audit, and review states are translated in the page module. Arabic uses RTL; French and English use LTR.

## Important rollout boundary

This PR adds a responsive command-centre page at `platform-management.html`, connected to the authenticated governance RPCs. The mobile app reveals its entry only after the permission RPC authorizes the signed-in account. The page uses the site's shared Arabic/French/English language system (`language-system.js`), including RTL/LTR direction switching. The page does not grant permissions itself, and existing RLS policies are not widened. The aggregate overview and school directory modules are separately permission-gated and use server-side security-definer RPCs with bounded, aggregate-only responses. School directory and detail access are read-only in this increment; they do not suspend schools, edit records, or change memberships. The migration has not been applied to production and no manager account has been activated; the page remains unavailable until the reviewed migration is applied. Additional domain permissions and management modules will be delivered only with their own backend enforcement and tests.

Conversation review remains disabled by default. A future, separate reviewed migration must enable it only after a clear platform privacy notice has been published to affected users, explaining that authorized safety staff may review conversations for documented safeguarding and platform-governance reasons. Access must remain reasoned and audited; no hidden bulk export is provided.

## Migration creation note

The repository is being edited through the remote GitHub connector in this session; a local checkout and Supabase CLI are not available here. The migration is therefore committed as a proposed migration file and must be generated/validated with the project's Supabase CLI workflow in the local repository before any production application.


## School lifecycle access gate

The `20261222000400_enforce_school_lifecycle_access.sql` migration updates the shared school-membership authorization helper used by the virtual-school RLS policies and workflows. Students, teachers, guardians, and finance managers require an active school as well as an active membership. The school owner, school administrator, academic director, and coordinator retain access to manage or recover a draft, suspended, or archived institution. A user's unrelated second role cannot bypass a role-specific check. The change does not edit school records or membership rows and does not grant platform-manager capabilities.


## Delegated institution lifecycle controls

The `schools.manage` capability is separate from `schools.read` and requires the latter as a prerequisite. It exposes only audited transitions: draft to active, active to suspended, and suspended to active. Archived institutions are terminal in this workflow. Every transition requires a 20–1000 character reason, locks the target row during the change, and writes an append-only audit event in the same transaction. A delegated manager cannot suspend the primary `go-svt-maroc` institution; the platform owner retains that authority. No institution is changed by the migration itself.


## Official multilingual communications

The `communications.send` capability publishes Arabic, French, and English announcements to selected active school-membership audiences. Recipient selection is role-based and deduplicated across active institutions; suspended, draft, and archived institutions are excluded. A single announcement is capped at 5,000 recipients and requires a documented publication reason. The RPC records the audience and recipient total in the governance audit log without exposing recipient identities to the manager.

Canonical announcement content is stored separately from per-user delivery receipts. Users can read only their own delivery rows; the content is returned through an authenticated, user-scoped RPC and read receipts are updated through a second user-scoped RPC. The existing meeting and homework notification types are not modified. The mobile app uses the site's shared three-language system to display the appropriate translation and receives new deliveries through Supabase Realtime.


## Official announcement archive

The `gosvt_platform_list_announcements` RPC provides a paginated archive to managers with either `communications.send` or `audit.read`. It returns translated titles, target role groups, recipient totals, and aggregate read/unread counts only. It does not return announcement bodies, recipient identities, or publisher identifiers. Every archive page read is recorded in the append-only governance audit log. Opening the archive does not mark any user's announcement as read or change an individual delivery receipt. The command centre displays the archive in Arabic, French, and English using the shared language system. The archive migration is registered after the announcement-centre migration and has not been applied to production.


## Private two-way platform contact

The `20261222000800_platform_direct_messaging.sql` migration adds one-to-one threads between a delegated platform manager and each selected active school-community member. Sending to multiple roles creates a separate thread for every distinct recipient; no recipient can discover another recipient or their conversation. The manager needs `communications.send`, and manager-side thread access is revoked when that capability is revoked. A recipient retains access to their own thread.

The manager and recipient can exchange Arabic, French, and English messages. Thread and message access is performed through bounded, permission-checked RPCs; both message tables have RLS enabled and no direct client table grants. The initial release is text-only and does not enable conversation surveillance or bulk export.

## Private message notifications

The `20261222000900_platform_contact_notifications.sql` migration creates one private notification event per new message. A notification contains only a generic translated prompt and a link to the protected thread; it never contains the message body. RLS exposes each event only to its intended user. The mobile app combines these events with existing notifications and listens for inserts through the existing Supabase Realtime channel. Opening the linked thread verifies that the signed-in user is already an authorized participant, then marks the message and its notification as read.

This is in-app realtime delivery while the app is active. It is not a claim of background Web Push delivery; push delivery remains a separate integration and must be tested with real devices and configured secrets before it is advertised as available. Both migrations are proposed only and have not been applied to production.
