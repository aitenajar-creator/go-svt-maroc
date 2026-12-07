const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const sql = fs.readFileSync(path.join(root, 'supabase/migrations/20261208000100_tutoring_resource_progress.sql'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'supabase/project-manifest.json'), 'utf8'));

test('paid course resource progress is registered only on the main Supabase project', () => {
  assert.ok(manifest.projects.main.migrations.includes('20261208000100_tutoring_resource_progress.sql'));
  assert.ok(!manifest.projects['teacher-community'].migrations.includes('20261208000100_tutoring_resource_progress.sql'));
});

test('resource progress is unique per enrolled student and published course resource', () => {
  assert.match(sql, /unique \(resource_id, student_id\)/);
  assert.match(sql, /is_published = true/);
  assert.match(sql, /e\.status in \('active','completed'\)/);
  assert.match(sql, /tutoring_progress_enrollment_required/);
});

test('students cannot forge another identity or change progress ownership', () => {
  assert.match(sql, /auth\.uid\(\) <> new\.student_id/);
  assert.match(sql, /tutoring_progress_identity_immutable/);
  assert.match(sql, /grant insert \(resource_id, course_id, student_id, status\)/);
  assert.match(sql, /grant update \(status\)/);
  assert.match(sql, /student_id = \(select auth\.uid\(\)\)/);
});

test('teachers and admins can read related progress without writing student completion state', () => {
  assert.match(sql, /c\.teacher_id = \(select auth\.uid\(\)\)/);
  assert.match(sql, /gosvt_tutoring_is_admin/);
  assert.doesNotMatch(sql, /grant insert[^;]*to service_role[\s\S]*grant update[^;]*to authenticated/);
});

test('student update policy uses the existing profiles role contract', () => {
  assert.doesNotMatch(sql, /gosvt_tutoring_is_student/);
  assert.match(sql, /tutoring_resource_progress_student_update[\\s\\S]*?p\\.role = 'student'/);
});
