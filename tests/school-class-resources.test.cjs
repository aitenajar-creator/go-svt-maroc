const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('class resources are scoped to a valid teacher assignment and active class roster',()=>{
 const sql=read('supabase/migrations/20261209000400_school_class_didactic_resources.sql');
 assert.match(sql,/foreign key \(teacher_assignment_id,class_id,school_id\)/);
 assert.match(sql,/sta\.teacher_id=\(select auth\.uid\(\)\)/);
 assert.match(sql,/sta\.status='active'/);
 assert.match(sql,/private\.gosvt_is_school_member\(sta\.school_id,array\['teacher'\]/);
 assert.match(sql,/scm\.student_id=\(select auth\.uid\(\)\)/);
 assert.match(sql,/scm\.status='active'/);
 assert.match(sql,/is_published/);
 assert.match(sql,/resource_url ~\* '\^https\?:\/\/'/);
 assert.match(sql,/alter table public\.school_class_resources enable row level security/);
});
test('teacher and student portals expose class resource workflows',()=>{
 const teacherHtml=read('teacher-school.html'),teacherJs=read('teacher-school.js');
 const studentHtml=read('school-student.html'),studentJs=read('school-student.js');
 assert.match(teacherHtml,/data-ts-tab="resources"/);
 assert.match(teacherHtml,/id="ts-resource-form"/);
 assert.match(teacherJs,/createResource/);
 assert.match(teacherJs,/toggleResource/);
 assert.match(studentHtml,/data-ss-tab="resources"/);
 assert.match(studentHtml,/id="ss-resource-list"/);
 assert.match(studentJs,/loadClassResources/);
 assert.match(studentJs,/is_published',true/);
});

test('class resource file storage is private, size-limited and membership-scoped',()=>{
 const sql=read('supabase/migrations/20261209000500_school_class_resource_file_uploads.sql');
 assert.match(sql,/public=false/);
 assert.match(sql,/file_size_limit/);
 assert.ok(sql.includes('  false,'));
 assert.ok(sql.includes('  52428800,'));
 assert.match(sql,/school_class_resources_storage_insert/);
 assert.match(sql,/school_class_resources_storage_select/);
 assert.match(sql,/school_class_resources_storage_delete/);
 assert.match(sql,/sta\.teacher_id=\(select auth\.uid\(\)\)/);
 assert.match(sql,/scm\.student_id=\(select auth\.uid\(\)\)/);
 assert.match(sql,/r\.is_published/);
 assert.match(sql,/r\.storage_path=objects\.name/);
 assert.match(sql,/school_class_resources_source_check/);
});
test('teacher can upload private files and students receive short-lived signed access',()=>{
 const teacher=read('teacher-school.js'),teacherHtml=read('teacher-school.html');
 const student=read('school-student.js');
 assert.match(teacherHtml,/id="ts-resource-file"/);
 assert.match(teacher,/storage\.from\(RESOURCE_BUCKET\)\.upload/);
 assert.match(teacher,/RESOURCE_MAX_BYTES=50\*1024\*1024/);
 assert.match(teacher,/upsert:false/);
 assert.match(student,/createSignedUrl\(r\.storage_path,600\)/);
 assert.match(student,/is_published',true/);
 assert.match(student,/resourceRequestId=\+\+resourceLoadRequest/);
});

test('teacher resource upload aborts safely when the active account or assignment changes',()=>{
 const teacher=read('teacher-school.js');
 const start=teacher.indexOf('async function createResource(e){');
 const end=teacher.indexOf('async function toggleResource(',start);
 assert.ok(start>=0&&end>start,'resource upload handler exists');
 const upload=teacher.slice(start,end);
 assert.match(upload,/requestId=assignmentLoadRequest,teacherId=state\.user\?\.id/);
 assert.match(upload,/operationIsCurrent=\(\)=>isCurrentAssignment\(a,requestId\)&&state\.user\?\.id===teacherId/);
 assert.match(upload,/if\(!operationIsCurrent\(\)\)[\s\S]*cleanupUploadedFile\(\)[\s\S]*لم يتم إنشاء سجل جديد/);
 assert.match(upload,/if\(error\)\{[\s\S]*cleanupUploadedFile\(\)/);
 assert.match(upload,/if\(!operationIsCurrent\(\)\)return/);
 assert.match(upload,/created_by:teacherId/);
 assert.match(upload,/cleanupUploadedFile=async\(\)=>\{if\(!storagePath\)return null;const result=await client\.storage\.from\(RESOURCE_BUCKET\)\.remove\(\[storagePath\]\)/,
  'cleanup must still be attempted after account changes so failures are reported instead of silently treating orphan files as removed');
 assert.match(teacher,/event==='SIGNED_OUT'\|\|\(state\.user\?\.id&&nextId&&nextId!==state\.user\.id\)/);
 assert.match(teacher,/assignmentLoadRequest\+\+;resourceLoadRequest\+\+;state\.user=null;state\.assignment=null/);
});

test('teacher resource publish and delete stay scoped to the active assignment and session',()=>{
 const teacher=read('teacher-school.js');
 assert.match(teacher,/resourceRequestId=\+\+resourceLoadRequest/);
 const start=teacher.indexOf('async function toggleResource(id){');
 const end=teacher.indexOf('async function loadLessonPlans(',start);
 assert.ok(start>=0&&end>start,'publish and delete handlers exist');
 const actions=teacher.slice(start,end);
 assert.match(actions,/requestId=assignmentLoadRequest,teacherId=state\.user\?\.id/);
 assert.match(actions,/\.eq\('teacher_assignment_id',a\.id\)/);
 assert.match(actions,/isCurrentAssignment\(a,requestId\)/);
 assert.match(actions,/state\.user\?\.id!==teacherId/);
 assert.match(actions,/await loadResources\(requestId\)/);
 assert.match(actions,/if\(!isCurrentAssignment\(a,requestId\)\|\|state\.user\?\.id!==teacherId\)return/);
});

test('teacher portal boot stops stale account hydration after sign-out or account switch',()=>{
 const teacher=read('teacher-school.js');
 assert.match(teacher,/teacherBootRequest=0/);
 const start=teacher.indexOf('async function boot(user){');
 const end=teacher.indexOf('async function loadAssignment(',start);
 assert.ok(start>=0&&end>start,'teacher boot handler exists');
 const boot=teacher.slice(start,end);
 assert.match(boot,/const bootRequest=\+\+teacherBootRequest/);
 assert.match(boot,/isCurrentBoot=\(\)=>teacherBootRequest===bootRequest&&state\.user\?\.id===user\.id/);
 assert.equal((boot.match(/if\(!isCurrentBoot\(\)\)return/g)||[]).length,3,'boot checks session after each awaited account-data stage');
 assert.match(teacher,/teacherBootRequest\+\+;assignmentLoadRequest\+\+;resourceLoadRequest\+\+;state\.user=null/);
});

test('teacher login suppresses stale boot errors after the session has changed',()=>{
 const teacher=read('teacher-school.js');
 assert.match(teacher,/await boot\(data\.user\)\.catch\(error=>\{if\(state\.user\?\.id===data\.user\.id\)throw error;\}\)/);
 assert.match(teacher,/boot\(data\.user\)\.catch\(e=>\{if\(state\.user\?\.id!==data\.user\.id\)return;/);
});
