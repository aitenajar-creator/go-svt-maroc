const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'tutoring-resource-progress-ui.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const admin = fs.readFileSync(path.join(root, 'admin.html'), 'utf8');

test('progress UI is loaded only in the existing student/teacher and site-admin surfaces', () => {
  assert.match(index, /tutoring-resource-progress-ui\.js\?v=/);
  assert.match(admin, /tutoring-resource-progress-ui\.js\?v=/);
  assert.doesNotMatch(ui, /window\.location\s*=|location\.href\s*=/);
});

test('student progress is limited to active or completed paid tutoring enrollments', () => {
  assert.match(ui, /tutoring_enrollments[\s\S]*?\.in\('status', \['active', 'completed'\]\)/);
  assert.match(ui, /tutoring_course_resources[\s\S]*?\.eq\('is_published', true\)/);
  assert.match(ui, /tutoring_resource_progress[\s\S]*?\.eq\('student_id', user\.id\)/);
});

test('students can only record started/completed progress through the restricted table contract', () => {
  assert.match(ui, /status: 'started'/);
  assert.match(ui, /status: 'completed'/);
  assert.match(ui, /update\(\{ status: 'completed' \}\)/);
  assert.match(ui, /createSignedUrl\(resource\.file_path, 300\)/);
});

test('teacher progress is scoped to courses owned by the authenticated teacher', () => {
  assert.match(ui, /\.eq\('teacher_id', user\.id\)/);
  assert.match(ui, /tutoring_resource_progress[\s\S]*?\.in\('course_id', ids\)/);
  assert.match(ui, /window\.StudentAccount\?\.getProfile\?\.\(\)\?\.role !== 'teacher'/);
});

test('administrator progress view verifies the admin role before reading all progress', () => {
  assert.match(ui, /profiles[\s\S]*?\.eq\('id', user\.id\)\.maybeSingle\(\)/);
  assert.match(ui, /role\?\.role !== 'admin'/);
  assert.match(ui, /gosvt:masahati-manager-ready/);
  assert.match(ui, /gosvt:admin-session/);
});
