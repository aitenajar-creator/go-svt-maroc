const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const js = read('admin-virtual-school.js');
const html = read('admin.html');
const migration = read('supabase/migrations/20261209000100_admin_teacher_registry.sql');

test('teacher directory is backed by an administrator-only registry RPC', () => {
  assert.ok(js.includes("client.rpc('gosvt_admin_teacher_registry')"));
  assert.ok(migration.includes('public.gosvt_is_site_admin()'));
  assert.ok(migration.includes('from auth.users u'));
  assert.ok(migration.includes("where p.role = 'teacher'"));
  assert.ok(migration.includes('revoke all on function public.gosvt_admin_teacher_registry() from anon'));
});

test('teacher search displays names and email and offers one-click institution enrollment', () => {
  assert.ok(html.includes('id="vs-teacher-search"'));
  assert.ok(html.includes('id="vs-teacher-directory"'));
  assert.ok(js.includes('data-add-school-teacher'));
  assert.ok(js.includes('x.display_name'));
  assert.ok(js.includes('x.email'));
});

test('teacher enrollment only accepts accounts in the admin registry and never changes another membership role', () => {
  assert.ok(js.includes('await verify(state.userId)'));
  assert.ok(js.includes("(registry||[]).some(x=>x.teacher_id===teacherId)"));
  assert.ok(js.includes("existing.role!=='teacher'"));
  assert.ok(js.includes("role:'teacher',status:'active'"));
  assert.ok(js.includes("['invited','suspended','left']"));
});

test('teacher names replace UUIDs in assignment and timetable selection labels', () => {
  assert.ok(js.includes('teacherRegistry.find(p=>p.teacher_id===x.user_id)'));
  assert.ok(js.includes('teacherRegistry.find(t=>t.teacher_id===x.teacher_id)'));
});
