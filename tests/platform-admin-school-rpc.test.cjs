const test=require('node:test');
const assert=require('node:assert/strict');
const {source}=require('./helpers.cjs');

test('platform school manager uses audited RPCs instead of direct writes to restricted class tables',()=>{
 const js=source('admin-virtual-school.js');
 for(const rpc of ['gosvt_school_admin_create_class','gosvt_school_admin_enroll_students','gosvt_school_admin_assign_teacher','gosvt_school_admin_archive_class']) assert.ok(js.includes(rpc));
 assert.doesNotMatch(js,/from\('school_classes'\)\.(?:insert|update|delete)/);
 assert.doesNotMatch(js,/from\('school_class_members'\)\.(?:insert|update|delete)/);
 assert.doesNotMatch(js,/from\('school_teacher_assignments'\)\.(?:insert|update|delete)/);
});

test('restricted class operations permit platform owner or delegated schools.manage capability',()=>{
 const sql=source('supabase/migrations/20261223001200_school_class_management_operations.sql');
 assert.equal((sql.match(/public\.gosvt_platform_admin\(\)/g)||[]).length,5);
 assert.equal((sql.match(/gosvt_platform_has_permission\('schools\.manage'\)/g)||[]).length,5);
});

test('class batch enrollment is atomic and archival refuses active class members or teachers',()=>{
 const sql=source('supabase/migrations/20261223001300_school_class_management_batch_archive.sql');
 assert.match(sql,/gosvt_school_admin_enroll_students/);
 assert.match(sql,/perform public\.gosvt_school_admin_enroll_student/);
 assert.match(sql,/class_has_active_members_or_assignments/);
 assert.match(sql,/class_archived/);
});
