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


test('student paid tutoring hub lists only own active-course sessions and accepts completed-session feedback', () => {
  const student = read('tutoring-student.js');
  const edge = read('supabase/functions/livekit-token/index.ts');
  assert.match(student, /list-my-tutoring-sessions/);
  assert.match(student, /openScheduledSession\(session\.id,'student-space'\)/);
  assert.match(student, /tutoring_session_reviews/);
  assert.match(student, /حالة حضورك/);
  assert.match(edge, /attendanceMap/);
  assert.match(edge, /studentProfile\?\.role !== "student"/);
  assert.match(edge, /eq\("student_id", user\.id\)/);
  assert.match(edge, /in\("status", \["active","completed"\]\)/);
});

test('attendance and reviews enforce assigned-teacher and completed-session ownership', () => {
  const migration = read('supabase/migrations/20261207000600_tutoring_attendance_reviews.sql');
  const teacher = read('teacher-classroom.js');
  assert.match(migration, /gosvt_tutoring_can_mark_attendance/);
  assert.match(migration, /s\.status in \('live','ended'\)/);
  assert.match(migration, /gosvt_tutoring_can_review_session/);
  assert.match(migration, /s\.status = 'ended'/);
  assert.match(migration, /unique \(session_id, student_id\)/);
  assert.match(teacher, /tutoring_session_attendance/);
  assert.match(teacher, /onConflict:'session_id,student_id'/);
});


test('teacher settlement management remains manager-controlled and teacher-readable only by ownership', () => {
  const migration = read('supabase/migrations/20261207000700_tutoring_teacher_settlements.sql');
  const admin = read('admin-tutoring-platform.js');
  const teacher = read('teacher-classroom.js');
  assert.match(migration, /tutoring_settlements_read_related/);
  assert.match(migration, /teacher_id = \(select auth\.uid\(\)\)/);
  assert.match(migration, /tutoring_settlements_admin_insert/);
  assert.match(migration, /tutoring_settlements_admin_update/);
  assert.match(admin, /tutoring_teacher_settlements/);
  assert.match(admin, /data-settlement-pay/);
  assert.match(teacher, /tutoring_teacher_settlements/);
  assert.match(teacher, /eq\('teacher_id',user\.id\)/);
});


test('paid tutoring resources are managed by the assigned teacher and rendered only for enrolled students', () => {
  const migration = read('supabase/migrations/20261207000800_tutoring_course_resources.sql');
  const teacher = read('teacher-classroom.js');
  const student = read('masahati.js');
  assert.match(migration, /create table if not exists public\.tutoring_course_resources/);
  assert.match(migration, /tutoring_course_resources_read_related/);
  assert.match(migration, /e\.status in \('active','completed'\)/);
  assert.match(migration, /tutoring_course_resource_upload/);
  assert.match(migration, /tutoring_course_resource_read/);
  assert.match(migration, /public = false/);
  assert.match(teacher, /mountTutoringCourseResources\(course,card,user,panel\)/);
  assert.match(teacher, /tutoring-course-resources/);
  assert.match(teacher, /is_published/);
  assert.match(student, /tutoring_course_resources/);
  assert.match(student, /activeCourseIds/);
  assert.match(student, /createSignedUrl\(resource\.file_path,300\)/);
  assert.match(student, /resourcesMarkup/);
});
