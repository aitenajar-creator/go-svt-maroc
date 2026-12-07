const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('teacher classroom exposes assigned paid tutoring courses and only schedules paid active students', () => {
  const source = read('teacher-classroom.js');
  assert.match(source, /loadTutoringTeacherCourses\(host,user\)/);
  assert.match(source, /eq\('teacher_id',user\.id\)/);
  assert.match(source, /eq\('status','active'\)/);
  assert.match(source, /schedule-course-session/);
  assert.match(source, /list-course-sessions/);
  assert.match(source, /tutoring_course_id/);
});

test('LiveKit course scheduling is restricted to the assigned teacher and active paid enrollments', () => {
  const source = read('supabase/functions/livekit-token/index.ts');
  const start = source.indexOf('if (action === "schedule-course-session")');
  const end = source.indexOf('if (action === "list-course-sessions")', start);
  const action = source.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(action, /course\.teacher_id !== user\.id/);
  assert.match(action, /status", "active"/);
  assert.match(action, /scheduledCount/);
  assert.match(action, /session_count/);
  assert.match(action, /session_kind: "private_tutoring"/);
  assert.match(action, /audience: "private"/);
  assert.match(action, /tutoring_course_id: course\.id/);
  assert.match(action, /live_session_invitees/);
});
