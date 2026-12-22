# Platform manager governance — phase 1

## Scope

This migration introduces a delegated platform-staff model without changing `profiles.role`, the existing `gosvt_platform_admin()` helper, or school-level roles.

- The platform owner remains the account whose `profiles.role = 'admin'`.
- The owner-only `gosvt_platform_set_manager` RPC grants, updates, or revokes a delegated manager's explicit permission set.
- Browser clients cannot read or write `platform_staff_roles` directly.
- `platform_governance_audit` is append-only for application roles. It records manager changes and privileged conversation reviews without copying message content into the audit record.
- The conversation-review RPC requires the `chat.review` capability and a reason of 20–1000 characters. It returns at most 200 recent message rows from one direct or group conversation and records the review before returning message content.
- `gosvt_platform_admin()` is intentionally unchanged; delegated managers do not inherit existing owner-only administration policies.

## Initial permission keys

`platform.overview`, `accounts.read`, `accounts.manage`, `content.review`, `content.manage`, `school.support`, `reports.read`, `chat.monitor`, `chat.review`, and `audit.read`.

Only `audit.read` and `chat.review` are wired to database operations in this phase. The other keys are reserved for subsequent modules and must not be exposed in the manager UI until their corresponding database policies/RPCs are implemented and tested.

## Important rollout boundary

This PR only adds the governance backend foundation. It does not add a manager login shortcut or a manager dashboard, does not change any existing RLS policy to grant managers broad access, does not apply the migration to production, and does not activate any manager account. The UI and each domain permission must be delivered in separate reviewed increments.

Before enabling conversation review for real users, publish a clear platform privacy notice explaining that authorized safety staff may review conversations for documented safeguarding and platform-governance reasons. Access must remain reasoned and audited; no hidden bulk export is provided.

## Migration creation note

The repository is being edited through the remote GitHub connector in this session; a local checkout and Supabase CLI are not available here. The migration is therefore committed as a proposed migration file and must be generated/validated with the project's Supabase CLI workflow in the local repository before any production application.
