const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('admin scheduler is present in the site owner dashboard and loads after auth bootstrap', () => {
  const html = read('admin.html');
  assert.match(html, /data-admin-tab="admin-live-sessions-panel"/);
  assert.match(html, /id="admin-live-session-form"/);
  assert.match(html, /admin-live-sessions\.js/);
  assert.match(html, /id="admin-live-session-targets"/);
});

test('scheduled session manager only calls the authenticated server function', () => {
  const source = read('admin-live-sessions.js');
  assert.match(source, /functions\.invoke\('livekit-token'/);
  assert.match(source, /action:'schedule'/);
  assert.match(source, /action:'list-managed'/);
  assert.match(source, /action:'cancel'/);
  assert.match(source, /gosvt:admin-session/);
  assert.match(source, /profiles.*role.*student/s);
  assert.match(source, /student_academic_profiles/);
});

test('private tutoring UI requires at least one selected student and preserves target selection while searching', () => {
  const source = read('admin-live-sessions.js');
  assert.match(source, /private_tutoring.*!ids\.length/s);
  assert.match(source, /previouslySelected/);
  assert.match(source, /targetUserIds:kind\.value==='private_tutoring'\?ids:\[\]/);
});

test('scheduled session controls are limited to Masahati and site manager pages', () => {
  const source = read('masahati-manager-live-sessions.js');
  assert.match(source, /action:'list-managed'/);
  assert.match(source, /action:'schedule'/);
  assert.match(source, /openScheduledSession\(session\.id,'student-space'\)/);
  assert.match(read('student-space.js'), /gosvt:masahati-manager-ready/);
  assert.match(read('index.html'), /masahati-manager-live-sessions\.js/);
  assert.doesNotMatch(read('index.html'), /scheduled-live-sessions\.js/);
  assert.doesNotMatch(read('professional-exam/index.html'), /scheduled-live-sessions\.js/);
});
test('private tutoring authorization is invite-only and public revision sessions match academic profile', () => {
  const source = read('supabase/functions/livekit-token/index.ts');
  assert.match(source, /Only the site manager can schedule sessions/);
  assert.match(source, /Every invited student must match the selected study level and track/);
  assert.match(source, /session\.session_kind === "private_tutoring" \|\| session\.session_kind === "class_lesson"/);
  assert.match(source, /session\.audience === "private"/);
  assert.match(source, /session\.study_level/);
  assert.match(source, /session\.study_track/);
  assert.match(source, /session\.area === "professional-exam"/);
  assert.match(source, /isAdmin \|\| approved/);
  assert.match(source, /live_session_invitees/);
});

test('scheduled session schema keeps invitee records server-only under RLS', () => {
  const sql = read('supabase/migrations/20261207000300_admin_scheduled_live_sessions.sql');
  assert.match(sql, /alter table public\.live_sessions/);
  assert.match(sql, /create table if not exists public\.live_session_invitees/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.live_session_invitees from anon, authenticated/);
  assert.match(sql, /grant all on public\.live_session_invitees to service_role/);
});
