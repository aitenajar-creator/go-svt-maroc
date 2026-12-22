const test=require('node:test');
const assert=require('node:assert/strict');
const {source}=require('./helpers.cjs');

test('school class management operations are permission checked and audited',()=>{
 const sql=source('supabase/migrations/20261222001400_school_class_management_operations.sql');
 for(const name of [
  'gosvt_school_admin_create_class',
  'gosvt_school_admin_enroll_student',
  'gosvt_school_admin_withdraw_student',
  'gosvt_school_admin_assign_teacher',
  'gosvt_school_admin_end_teacher_assignment'
 ]) assert.match(sql,new RegExp('function public\\.'+name+'\\s*\\(','i'));
 assert.equal((sql.match(/school_class_management_not_authorized/g)||[]).length,5);
 assert.match(sql,/status='current'/i);
 assert.match(sql,/for update/i);
 assert.match(sql,/class_capacity_reached/i);
 assert.match(sql,/student_already_enrolled_in_another_class/i);
 assert.match(sql,/active_current_year_class_required/i);
 assert.match(sql,/for update/i);
 assert.match(sql,/active_school_student_required/i);
 assert.match(sql,/active_school_teacher_required/i);
 assert.match(sql,/invalid_study_level/i);
 assert.match(sql,/study_track_level_mismatch/i);
 assert.doesNotMatch(sql,/sm\.role in \('school_owner','school_admin','academic_director','coordinator'\)/i);
 assert.match(sql,/active_subject_required/i);
 assert.match(sql,/p_weekly_hours\*2<>trunc\(p_weekly_hours\*2\)/i);
 assert.match(sql,/meaningful_withdrawal_reason_required/i);
 assert.match(sql,/active_current_year_class_required/i);
 assert.match(sql,/meaningful_assignment_end_reason_required/i);
 assert.match(sql,/school_class_management_events_are_append_only/i);
 assert.match(sql,/revoke all on public\.school_class_management_events from public,anon,authenticated/i);
 assert.match(sql,/grant execute on function public\.gosvt_school_admin_create_class/i);
 assert.match(sql,/grant execute on function public\.gosvt_school_admin_enroll_student/i);
 assert.match(sql,/grant execute on function public\.gosvt_school_admin_assign_teacher/i);
});

test('school class management migration is registered after invitation foundation',()=>{
 const manifest=JSON.parse(source('supabase/project-manifest.json'));
 const migrations=manifest.projects.main.migrations;
 const invite=migrations.indexOf('20261222001300_school_membership_invitations.sql');
 const classes=migrations.indexOf('20261222001400_school_class_management_operations.sql');
 assert.ok(invite>=0 && classes>invite);
});

test('school admin interface wires all class operations in three languages',()=>{
 const html=source('school-admin.html');
 const js=source('school-admin.js');
 for(const id of ['create-class-form','enroll-student-form','assign-teacher-form','withdraw-student-form','end-assignment-form'])
  assert.match(html,new RegExp('id="'+id+'"'));
 for(const rpc of [
  'gosvt_school_admin_create_class',
  'gosvt_school_admin_enroll_student',
  'gosvt_school_admin_assign_teacher',
  'gosvt_school_admin_withdraw_student',
  'gosvt_school_admin_end_teacher_assignment'
 ]) assert.ok(js.includes(rpc), 'Missing UI RPC '+rpc);
 assert.match(html,/data-lang-ar=/);
 assert.match(html,/data-lang-fr=/);
 assert.match(html,/data-lang-en=/);
 assert.match(html,/id="class-operations-forms" class="class-forms hidden"/);
 assert.match(html,/school-admin\.js\?v=20261222-class-ops-v2/);
 assert.match(js,/school_academic_years/);
 assert.match(js,/tutoring_subjects/);
 assert.match(js,/async function loadAllClassMembers/);
 assert.match(js,/rows\.filter\(x=>x\.membership_status==='active'\)/);
 assert.match(js,/eq\('class_id',classId\)/);
 assert.match(js,/enrolledIds\.has\(x\.user_id\)/);
 assert.match(js,/if\(\(years\.data\|\|\[\]\)\.length\)\$\('class-year'\)\.value=years\.data\[0\]\.id/);
 assert.match(js,/Confirm withdrawing this student from the class/);
 assert.match(js,/Confirm ending this assignment/);
});
