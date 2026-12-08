const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('paid tutoring is integrated into the real Masahati navigation without replacing free learning views', () => {
  const masahati = read('masahati.js');
  assert.match(masahati, /\['tutoring',\s*'user',\s*'الدروس الخصوصية'/);
  assert.match(masahati, /VIEWS\.tutoring\s*=\s*async function/);
  assert.match(masahati, /tutoringEnroll/);
  assert.match(masahati, /data-tutoring-payment/);
  assert.match(masahati, /tutoring-payment-proofs/);
  assert.match(masahati, /payment_method:'manual'/);
  assert.match(masahati, /status:'pending_review'/);
  assert.match(masahati, /Validation avant paiement|موافقة الإدارة قبل الأداء/);
});

test('site owner dashboard has an isolated tutoring administration panel', () => {
  const html = read('admin.html');
  const script = read('admin-tutoring-platform.js');
  assert.match(html, /data-admin-tab="tutoring-admin-panel"/);
  assert.match(html, /id="tutoring-admin-panel"/);
  assert.match(html, /admin-tutoring-platform\.js/);
  assert.match(script, /profiles/);
  assert.match(script, /eq\('role','teacher'\)/);
  assert.match(script, /tutoring_compensation_rules/);
  assert.match(script, /status:'awaiting_payment'/);
  assert.match(script, /status:'paid'/);
  assert.match(html, /tutoring-teacher-form/);
  assert.match(read('student-space.js'), /admin\.html#tutoring-admin-panel/);
  assert.match(script, /tutoring-admin-panel/);
  assert.match(script, /admin-invite-tutoring-teacher/);
  const invite = read('supabase/functions/admin-invite-tutoring-teacher/index.ts');
  assert.match(invite, /actor\?\.role !== "admin"/);
  assert.match(invite, /inviteUserByEmail/);
  assert.match(invite, /tutoring_teacher_invite/);
});

test('tutoring schema keeps payment confirmation server/admin controlled and enrollment manager-approved', () => {
  const sql = read('supabase/migrations/20261207000400_paid_tutoring_platform.sql');
  for (const table of ['tutoring_subjects','tutoring_courses','tutoring_compensation_rules','tutoring_enrollments','tutoring_payments']) {
    assert.match(sql, new RegExp('create table if not exists public\\.'+table));
    assert.match(sql, new RegExp('alter table public\\.'+table+' enable row level security'));
  }
  assert.match(sql, /status = 'pending_review'/);
  assert.match(sql, /payment_method = 'manual'/);
  assert.match(sql, /status = 'awaiting_payment'/);
  assert.match(sql, /gosvt_tutoring_activate_enrollment/);
  assert.match(sql, /gosvt_tutoring_check_capacity/);
  assert.match(sql, /revoke all on public\.tutoring_subjects[\s\S]*public\.tutoring_payments from public, anon, authenticated/);
  assert.match(sql, /grant insert\(enrollment_id, student_id, payment_method, amount, currency, status, payment_reference, proof_path\) on public\.tutoring_payments to authenticated/);
  assert.match(sql, /create policy tutoring_payment_proof_upload/);
  assert.match(sql, /create policy tutoring_payment_proof_read/);
});

test('tutoring migration is assigned to the main Supabase project only', () => {
  const manifest = JSON.parse(read('supabase/project-manifest.json'));
  assert.ok(manifest.projects.main.migrations.includes('20261207000400_paid_tutoring_platform.sql'));
  assert.ok(!manifest.projects['teacher-community'].migrations.includes('20261207000400_paid_tutoring_platform.sql'));
});

test('student dashboard preserves its existing tabs and adds tutoring as a lazy section', () => {
  const source = read('student-space.js');
  assert.match(source, /data-tab="tutoring"/);
  assert.match(source, /data-lazy-panel="tutoring"/);
  assert.match(source, /case 'tutoring'/);
  const modernSpace = read('masahati.js');
  assert.match(read('masahati.css'), /mh-nav button\[data-v="tutoring"\]/);
  assert.match(modernSpace, /mh-tutoring-promo/);
  assert.match(modernSpace, /data-a="go" data-v="tutoring"/);
  assert.match(source, /منصة الدروس الخصوصية — إدارة مساحتي/);
  assert.match(source, /فتح لوحة إدارة منصة الدروس/);
});


test('virtual school foundation creates tenant-isolated school administration structures', () => {
  const sql = read('supabase/migrations/20261208000200_virtual_school_foundation.sql');
  for (const table of ['virtual_schools','school_memberships','school_academic_years','school_departments','school_classes','school_class_members','school_teacher_assignments','school_timetable_entries']) {
    assert.ok(sql.includes('create table if not exists public.' + table));
    assert.ok(sql.includes('alter table public.' + table + ' enable row level security'));
  }
  for (const marker of [
    'private.gosvt_is_school_member',
    'school_memberships_admin_write',
    'school_one_current_academic_year',
    'tutoring_courses_default_school',
    'tutoring_courses_catalog_read',
    'tutoring_enrollments_student_request',
    'foreign key (teacher_assignment_id,class_id,school_id)'
  ]) assert.ok(sql.includes(marker), 'missing migration marker: ' + marker);
  assert.ok(sql.indexOf('tutoring_courses_catalog_read') < sql.indexOf('school_memberships'));
  assert.ok(sql.indexOf('tutoring_enrollments_student_request') < sql.lastIndexOf('school_memberships'));
});
