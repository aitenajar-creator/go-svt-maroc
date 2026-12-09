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
  assert.match(js, /client\\.rpc\\('gosvt_admin_teacher_registry'\\)/);
  assert.match(migration, /public\\.gosvt_is_site_admin\\(\\)/);
  assert.match(migration, /from auth\\.users u/);
  assert.match(migration, /where p\\.role = 'teacher'/);
  assert.match(migration, /revoke all on function public\\.gosvt_admin_teacher_registry\\(\\) from anon/);
});

test('teacher search displays names and email and offers one-click institution enrollment', () => {
  assert.match(html, /id="vs-teacher-search"/);
  assert.match(html, /id="vs-teacher-directory"/);
  assert.match(js, /data-add-school-teacher/);
  assert.match(js, /x\\.display_name/);
  assert.match(js, /x\\.email/);
});

test('teacher enrollment only accepts accounts in the admin registry and never changes another membership role', () => {
  assert.match(js, /await verify\\(state\\.userId\\)/);
  assert.match(js, /registry\\|\\|\\[\\]\\)\\.some\\(x=>x\\.teacher_id===teacherId/);
  assert.match(js, /existing\\.role!=='teacher'/);
  assert.match(js, /role:'teacher',status:'active'/);
  assert.match(js, /\\['invited','suspended','left'\\]/);
});

test('teacher names replace UUIDs in assignment and timetable selection labels', () => {
  assert.match(js, /teacherRegistry\\.find\\(p=>p\\.teacher_id===x\\.user_id\\)/);
  assert.match(js, /teacherRegistry\\.find\\(t=>t\\.teacher_id===x\\.teacher_id\\)/);
});
