const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('teacher workspace is private, authenticates against the primary Supabase project and exposes its academic modules', () => {
  const html = read('teacher-school.html');
  const js = read('teacher-school.js');
  assert.match(html, /name="robots" content="noindex,nofollow,noarchive"/);
  assert.match(html, /supabase-config\.js/);
  assert.match(html, /teacher-school\.js/);
  for (const id of ['ts-login','ts-dashboard','ts-assignment','ts-attendance','ts-assessments','ts-roster','ts-save-attendance','ts-assessment-form','ts-save-scores']) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(js, /signInWithPassword/);
  assert.match(js, /school_memberships/);
  assert.match(js, /eq\('role','teacher'\)/);
  assert.match(js, /school_teacher_assignments/);
  assert.match(js, /school_attendance_records/);
  assert.match(js, /school_assessments/);
  assert.match(js, /school_assessment_scores/);
  assert.match(js, /score>assessment\.max_score/);
  assert.match(js, /signOut/);
});

test('teacher workspace data access is scoped to the authenticated teacher assignments', () => {
  const js = read('teacher-school.js');
  assert.match(js, /eq\('teacher_id',user\.id\)/);
  assert.match(js, /eq\('status','active'\)/);
  assert.match(js, /\.eq\('school_id',a\.school_id\)\.eq\('class_id',a\.class_id\)/);
  assert.match(js, /recorded_by:state\.user\.id/);
  assert.match(js, /entered_by:state\.user\.id/);
  assert.match(js, /is_published:!item\.is_published/);
  assert.match(js, /eq\('homework_id',id\)\.eq\('school_id',item\.school_id\)\.eq\('class_id',item\.class_id\)/);
  assert.match(js, /eq\('assessment_id',id\)\.eq\('school_id',assessment\.school_id\)\.eq\('class_id',assessment\.class_id\)/);
  assert.match(js, /eq\('id',box\.dataset\.homeworkSubmission\)\.eq\('school_id',item\.school_id\)\.eq\('class_id',item\.class_id\)/);
});

test('school academic record migration enforces roster integrity, teacher membership and score ceilings', () => {
  const sql = read('supabase/migrations/20261208000300_school_teacher_academic_records.sql');
  assert.match(sql, /school_attendance_records/);
  assert.match(sql, /school_assessments/);
  assert.match(sql, /school_assessment_scores/);
  assert.match(sql, /school_attendance_student_roster_fk/);
  assert.match(sql, /school_scores_student_roster_fk/);
  assert.match(sql, /gosvt_is_school_member\(sta\.school_id, array\['teacher'\]/);
  assert.match(sql, /school_validate_assessment_score/);
  assert.match(sql, /new\.score > v_max_score/);
  assert.match(sql, /is_published=true/);
  assert.match(sql, /enable row level security/);
});

test('school academic read policies scope class lists and published marks to active enrolments', () => {
  const sql = read('supabase/migrations/20261208000400_scope_virtual_school_academic_reads.sql');
  assert.match(sql, /drop policy if exists school_classes_read/);
  assert.match(sql, /school_teacher_assignments sta/);
  assert.match(sql, /school_class_members scm/);
  assert.match(sql, /scm\.status='active'/);
  assert.match(sql, /sa\.is_published=true/);
  assert.match(sql, /drop policy if exists school_scores_read/);
});

test('teacher student profile visibility requires active class roster and active teacher membership', () => {
  const sql = read('supabase/migrations/20261208000500_harden_teacher_student_profile_visibility.sql');
  assert.match(sql, /scm\.status='active'/);
  assert.match(sql, /sta\.status='active'/);
  assert.match(sql, /gosvt_is_school_member\(sta\.school_id, array\['teacher'\]/);
});

test('site administration links to the private teacher workspace without altering the student space', () => {
  const admin = read('admin.html');
  assert.match(admin, /href="teacher-school\.html"/);
  assert.match(admin, /id="virtual-school-admin-panel"/);
  assert.match(admin, /admin-virtual-school\.js/);
  assert.match(read('student-space.js'), /student-space-content/);
});


test('teacher portal applies the shared responsive workspace system and real microscope brand',()=>{
 const html=read('teacher-school.html');
 const css=read('school-workspace-design.css');
 assert.ok(html.includes('school-workspace-design.css?v=20261224-v1'));
 assert.ok(html.includes('a11y-skip-link'));
 assert.equal(html.includes('sw-skip-link'),false,'teacher workspace must expose a single skip link');
 assert.ok(html.includes('assets/brand/microscope-generated.jpg'));
 assert.ok(css.includes('overflow-x:auto'));
 assert.ok(css.includes('grid-template-columns:258px minmax(0,1fr)'));
 assert.ok(css.includes('prefers-reduced-motion:reduce'));
 assert.ok(css.includes('focus-visible'));
});
