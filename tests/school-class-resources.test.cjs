const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('class resource file storage is private, size-limited and membership-scoped',()=>{
 const sql=read('supabase/migrations/20261209000500_school_class_resource_file_uploads.sql');
 assert.match(sql,/public=false/);
 assert.match(sql,/file_size_limit=52428800/);
 assert.match(sql,/school_class_resources_storage_insert/);
 assert.match(sql,/school_class_resources_storage_select/);
 assert.match(sql,/school_class_resources_storage_delete/);
 assert.match(sql,/sta\.teacher_id=\(select auth\.uid\(\)\)/);
 assert.match(sql,/scm\.student_id=\(select auth\.uid\(\)\)/);
 assert.match(sql,/r\.is_published/);
 assert.match(sql,/r\.storage_path=objects\.name/);
 assert.match(sql,/resource_source_check/);
});
test('teacher can upload private files and students receive short-lived signed access',()=>{
 const teacher=read('teacher-school.js'),teacherHtml=read('teacher-school.html');
 const student=read('school-student.js');
 assert.match(teacherHtml,/id="ts-resource-file"/);
 assert.match(teacher,/storage\.from\(RESOURCE_BUCKET\)\.upload/);
 assert.match(teacher,/RESOURCE_MAX_BYTES=50\*1024\*1024/);
 assert.match(teacher,/upsert:false/);
 assert.match(student,/createSignedUrl\(r\.storage_path,600\)/);
 assert.match(student,/r\.is_published|is_published',true/);
});
