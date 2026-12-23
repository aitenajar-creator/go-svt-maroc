'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const migrationPath = path.join(__dirname, '..', 'supabase', 'migrations', '20261223200000_platform_manager_governance.sql');
const sql = fs.readFileSync(migrationPath, 'utf8');

test('platform managers are separate from the platform owner role', () => {
  assert.match(sql, /create table if not exists public\.platform_staff_roles/i);
  assert.match(sql, /p\.role::text = 'admin'/i);
  assert.doesNotMatch(sql, /\bas \$(?=\r?\n)|\r?\n\$;/);
  assert.doesNotMatch(sql, /create or replace function public\.gosvt_platform_admin/i);
});

test('only the owner can grant or revoke platform managers', () => {
  assert.match(sql, /gosvt_governance_private\.platform_owner\(\)/i);
  assert.match(sql, /raise exception 'owner_only'/i);
  assert.match(sql, /not \(v_permissions <@ v_allowed\)/i);
  assert.match(sql, /p_user_id = \(select auth\.uid\(\)\)/i);
  assert.match(sql, /revoke all on function public\.gosvt_platform_set_manager\(uuid,text\[\],boolean,text\) from public, anon/i);
  assert.match(sql, /grant execute on function public\.gosvt_platform_set_manager\(uuid,text\[\],boolean,text\) to authenticated/i);
});

test('manager records cannot be changed directly by browser roles', () => {
  assert.match(sql, /alter table public\.platform_staff_roles enable row level security/i);
  assert.match(sql, /revoke all on public\.platform_staff_roles from public, anon, authenticated/i);
  assert.match(sql, /intentionally no client-facing policies or grants/i);
});

test('governance audit is append-only and readable only with audit permission', () => {
  assert.match(sql, /before update or delete on public\.platform_governance_audit/i);
  assert.match(sql, /platform_governance_audit_is_append_only/i);
  assert.match(sql, /gosvt_platform_has_permission\('audit\.read'\)/i);
  assert.doesNotMatch(sql, /grant\s+(?:insert|update|delete|all)\s+on\s+public\.platform_governance_audit\s+to\s+authenticated/i);
});

test('conversation content review requires a reason and is audited before messages are returned', () => {
  assert.match(sql, /gosvt_platform_review_chat/i);
  assert.match(sql, /gosvt_governance_private\.platform_has_permission\('chat\.review'\)/i);
  assert.match(sql, /char_length\(btrim\(p_reason\)\) not between 20 and 1000/i);
  assert.match(sql, /'chat\.reviewed'/i);
  assert.match(sql, /from public\.chat_messages m/i);
  assert.match(sql, /from public\.chat_group_messages m/i);
  assert.match(sql, /limit v_limit/i);
});

test('conversation review RPC is not executable by anonymous users', () => {
  assert.match(sql, /revoke all on function public\.gosvt_platform_review_chat\(text,uuid,text,integer\) from public, anon/i);
  assert.match(sql, /grant execute on function public\.gosvt_platform_review_chat\(text,uuid,text,integer\) to authenticated/i);
});

test('owner can list delegated managers and signed-in users can read only their own permission context', () => {
  assert.match(sql, /create or replace function public\.gosvt_platform_list_managers\(\)/i);
  assert.match(sql, /not gosvt_governance_private\.platform_owner\(\)/i);
  assert.match(sql, /create or replace function public\.gosvt_platform_my_permissions\(\)/i);
  assert.match(sql, /r\.user_id = \(select auth\.uid\(\)\) and r\.is_active/i);
  assert.match(sql, /revoke all on function public\.gosvt_platform_list_managers\(\) from public, anon/i);
  assert.match(sql, /grant execute on function public\.gosvt_platform_list_managers\(\) to authenticated/i);
});

test('governance settings are inaccessible to browser roles', () => {
  assert.match(sql, /alter table public\.platform_governance_settings enable row level security/i);
  assert.match(sql, /revoke all on public\.platform_governance_settings from anon, authenticated/i);
});

test('conversation review remains disabled until an approved privacy notice rollout', () => {
  assert.match(sql, /chat_review_enabled boolean not null default false/i);
  assert.match(sql, /chat_review_notice_version text/i);
  assert.match(sql, /chat_review_policy_not_enabled/i);
  assert.match(sql, /s\.chat_review_enabled/i);
  assert.match(sql, /nullif\(btrim\(s\.chat_review_notice_version\), ''\) is not null/i);
});

test('conversation review columns match the direct and class-group chat schemas', () => {
  const groupMigrationPath = path.join(__dirname, '..', 'supabase', 'migrations', '20261222205932_secure_class_chat_groups.sql');
  const groupSql = fs.readFileSync(groupMigrationPath, 'utf8');
  assert.match(groupSql, /create table if not exists public\.chat_group_messages\s*\([\s\S]*?group_id uuid[\s\S]*?sender_id uuid[\s\S]*?body text[\s\S]*?created_at timestamptz/i);
  assert.match(sql, /from public\.chat_messages m[\s\S]*?m\.conversation_id[\s\S]*?m\.sender_id[\s\S]*?m\.body[\s\S]*?m\.created_at/i);
  assert.match(sql, /select 'group'::text, m\.group_id, m\.id, m\.sender_id, m\.body, m\.created_at[\s\S]*?from public\.chat_group_messages m[\s\S]*?where m\.group_id = p_conversation_id/i);
});

test('platform governance migration is ordered after its class-group chat prerequisite', () => {
  const manifestPath = path.join(__dirname, '..', 'supabase', 'project-manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const migrations = manifest.projects.main.migrations;
  const prerequisite = migrations.indexOf('20261222205932_secure_class_chat_groups.sql');
  const governance = migrations.indexOf('20261223200000_platform_manager_governance.sql');
  assert.notEqual(prerequisite, -1, 'class-group chat migration must be registered');
  assert.notEqual(governance, -1, 'platform governance migration must be registered');
  assert.ok(prerequisite < governance, 'platform governance must run after class-group chat');
});

test('aggregate platform overview is permission-gated, audited and excludes personal records', () => {
  assert.match(sql, /create or replace function public\.gosvt_platform_overview\(\)/i);
  assert.match(sql, /platform_has_permission\('platform\.overview'\)/i);
  assert.match(sql, /'platform\.overview_viewed'/i);
  assert.match(sql, /profiles_total/);
  assert.match(sql, /homework_published/);
  assert.match(sql, /guardian_links_total/);
  assert.match(sql, /revoke all on function public\.gosvt_platform_overview\(\) from public, anon/i);
  assert.match(sql, /grant execute on function public\.gosvt_platform_overview\(\) to authenticated/i);
  assert.doesNotMatch(sql.slice(sql.indexOf('create or replace function public.gosvt_platform_overview'), sql.indexOf('create or replace function public.gosvt_platform_review_chat')), /display_name|email|message_body|student_id/i);
  assert.match(sql, /'platform\.overview'/);
});
test('audited overview RPC is volatile and its SQL body has balanced dollar quoting', () => {
  const start = sql.indexOf('create or replace function public.gosvt_platform_overview()');
  const end = sql.indexOf('create or replace function public.gosvt_platform_review_chat', start);
  const body = sql.slice(start, end);
  assert.match(body, /language plpgsql\s+volatile\s+security definer/i);
  assert.match(body, /as \$\$/);
  assert.match(body, /end;\s+\$\$;/);
});
test('school directory RPC is permission-gated, audited, paginated and aggregate-only', () => {
  const start = sql.indexOf('create or replace function public.gosvt_platform_list_schools(');
  const end = sql.indexOf('create or replace function public.gosvt_platform_overview()', start);
  const body = sql.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(body, /platform_has_permission\('schools\.read'\)/i);
  assert.match(body, /'platform\.schools_directory_viewed'/i);
  assert.match(body, /least\(greatest\(coalesce\(p_limit, 50\), 1\), 100\)/i);
  assert.match(body, /limit v_limit offset v_offset/i);
  assert.match(body, /from public\.virtual_schools s/i);
  assert.match(body, /from public\.school_classes sc/i);
  assert.match(body, /from public\.school_memberships sm/i);
  assert.match(body, /from public\.school_homework sh/i);
  assert.match(body, /language plpgsql volatile security definer/i);
  assert.match(body, /revoke all on function public\.gosvt_platform_list_schools\(text,integer,integer\) from public, anon/i);
  assert.match(body, /grant execute on function public\.gosvt_platform_list_schools\(text,integer,integer\) to authenticated/i);
  const functionBody = body.slice(0, body.indexOf('revoke all on function'));
  assert.doesNotMatch(functionBody, /display_name|email|student_id|guardian_id|contact_email/i);
  assert.match(sql, /'schools\.read'/);
});
test('school management and communications are real owner-delegable capabilities with safe read prerequisites', () => {
  for (const permission of ['schools.read','schools.manage','communications.send']) {
    assert.ok(sql.includes(permission), permission+' must be present in the governance migration');
  }
  assert.match(sql, /v_allowed text\[\] := array\[[^\]]*schools\.manage[^\]]*communications\.send[^\]]*\]/i);
  assert.match(sql, /when gosvt_governance_private\.platform_owner\(\) then array\[[^\]]*schools\.manage[^\]]*communications\.send[^\]]*\]/i);
  assert.match(sql, /p_permission = any\(array\[[^\]]*schools\.manage[^\]]*communications\.send[^\]]*\]/i);
  assert.match(sql, /permissions <@ array\[[^\]]*schools\.manage[^\]]*communications\.send[^\]]*\]/i);
  assert.match(sql, /'schools\.manage' = any\(v_permissions\) and not \('schools\.read' = any\(v_permissions\)\)/i);
});
test('school detail RPC is permission-gated, audited and aggregate-only', () => {
  const start = sql.indexOf('create or replace function public.gosvt_platform_school_detail(');
  const end = sql.indexOf('revoke all on function public.gosvt_platform_school_detail', start);
  const body = sql.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(body, /platform_has_permission\('schools\.read'\)/i);
  assert.match(body, /'platform\.school_detail_viewed'/i);
  assert.match(body, /platform_audit_append[\s\S]*?return query/i);
  assert.match(body, /from public\.virtual_schools s/i);
  assert.match(body, /from public\.school_classes c/i);
  assert.match(body, /from public\.school_memberships m/i);
  assert.match(body, /from public\.school_homework_submissions sub/i);
  assert.match(body, /from public\.school_assessments a/i);
  assert.match(body, /from public\.school_attendance_records ar/i);
  assert.match(body, /m\.role = 'student' and m\.status = 'active'/i);
  assert.match(body, /m\.role = 'teacher' and m\.status = 'active'/i);
  assert.match(body, /m\.role = 'guardian' and m\.status = 'active'/i);
  assert.match(body, /language plpgsql volatile security definer/i);
  assert.match(body, /as \$\$[\s\S]*end;\s*\$\$;/i);
  assert.doesNotMatch(body, /contact_email|display_name|student_id|guardian_id|school_description|description|response|feedback|score/i);
  assert.match(sql, /revoke all on function public\.gosvt_platform_school_detail\(uuid\) from public, anon/i);
  assert.match(sql, /grant execute on function public\.gosvt_platform_school_detail\(uuid\) to authenticated/i);
});
test('governance migration uses balanced standard dollar-quoted function bodies', () => {
  const opens = (sql.match(/\bas \$\$/g) || []).length;
  const closes = (sql.match(/\$\$;/g) || []).length;
  assert.ok(opens > 0);
  assert.equal(opens, closes);
  assert.doesNotMatch(sql, /\bas \$(?:\\r?\\n)|\\r?\\n\$;/);
});
