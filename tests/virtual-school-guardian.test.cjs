const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');

test('guardian portal is private and provides child, timetable, assessments, results and attendance views',()=>{
 const html=read('school-guardian.html'),js=read('school-guardian.js');
 assert.match(html,/name="robots" content="noindex,nofollow,noarchive"/);
 assert.match(html,/supabase-config\.js/);
 for(const id of ['sg-login','sg-dashboard','sg-child-select','sg-schedule','sg-assessments','sg-results','sg-attendance','sg-signout'])assert.match(html,new RegExp('id="'+id+'"'));
 for(const table of ['school_memberships','school_guardian_students','school_class_members','school_classes','school_teacher_assignments','school_timetable_entries','school_assessments','school_assessment_scores','school_guardian_attendance_summary'])assert.ok(js.includes(table),table);
 assert.match(js,/eq\('role','guardian'\)/);
 assert.match(js,/eq\('status','active'\)/);
 assert.match(js,/not\('verified_at','is',null\)/);
 assert.match(js,/eq\('guardian_id',user\.id\)/);
 assert.match(js,/eq\('student_id',child\.student_id\)/);
 assert.match(js,/eq\('is_published',true\)/);
 assert.match(js,/signInWithPassword/);
 assert.match(js,/signOut/);
});

test('guardian portal references only elements present in its page and JavaScript parses',()=>{
 const html=read('school-guardian.html'),js=read('school-guardian.js');
 const ids=[...js.matchAll(/\$\('([^']+)'\)/g)].map(m=>m[1]);
 for(const id of new Set(ids))assert.ok(html.includes('id="'+id+'"'),'missing DOM id '+id);
 assert.match(html,/school-guardian\.css/);
 new Function(js);
});

test('guardian access requires a verified school relationship and excludes internal attendance notes',()=>{
 const sql=read('supabase/migrations/20261208000700_school_guardian_relationships.sql');
 assert.match(sql,/school_guardian_students/);
 assert.match(sql,/g\.status='active'/);
 assert.match(sql,/g\.verified_at is not null/);
 assert.match(sql,/array\['guardian'\]::text\[\]/);
 assert.match(sql,/school_scores_read_guardians/);
 const attendance=read('supabase/migrations/20261208000800_guardian_attendance_summary.sql');
 assert.match(attendance,/school_guardian_attendance_summary/);
 assert.match(attendance,/security_invoker=true/);
 assert.match(attendance,/attendance_status,created_at/);
 assert.doesNotMatch(attendance,/select .*note.*from public\.school_attendance_records/is);
});

test('school admin can create, verify, revoke and re-verify guardian links',()=>{
 const html=read('admin.html'),js=read('admin-virtual-school.js');
 for(const id of ['vs-guardian-form','vs-guardian-id','vs-guardian-student-id','vs-guardian-links'])assert.ok(html.includes('id="'+id+'"'));
 assert.match(html,/href="school-guardian\.html"/);
 assert.match(js,/school_guardian_students/);
 assert.match(js,/data-guardian-verify/);
 assert.match(js,/data-guardian-revoke/);
 assert.match(js,/verified_by:state\.userId/);
 assert.match(js,/status:'revoked'/);
 assert.match(js,/\.update\(row\)/);
 new Function(js);
});

test('guardian migrations are registered in deployment manifest',()=>{
 const manifest=JSON.parse(read('supabase/project-manifest.json'));
 for(const f of ['20261208000700_school_guardian_relationships.sql','20261208000800_guardian_attendance_summary.sql','20261208000900_enforce_guardian_link_integrity.sql'])assert.ok(manifest.projects.main.migrations.includes(f),f);
});

test('guardian relationship database integrity enforces school and active role membership',()=>{
 const sql=read('supabase/migrations/20261208000900_enforce_guardian_link_integrity.sql');
 assert.match(sql,/school_guardian_students_school_fk/);
 assert.match(sql,/references public\.virtual_schools\(id\)/);
 assert.match(sql,/school_memberships gm/);
 assert.match(sql,/gm\.role = 'guardian'/);
 assert.match(sql,/sm\.role = 'student'/);
 assert.match(sql,/new\.status = 'active'/);
 assert.match(sql,/new\.verified_by is null or new\.verified_at is null/);
 assert.match(sql,/create trigger school_guardian_student_link_validate/);
});

test('switching guardian child clears previous child records before fetching the next child',()=>{
 const js=read('school-guardian.js');
 const start=js.indexOf('async function loadChild()');
 const end=js.indexOf('\nfunction subjectName',start);
 const body=js.slice(start,end);
 const reset=body.indexOf('state.activeChild=child;state.roster=[];');
 const fetch=body.indexOf('client.from(\'school_class_members\')');
 assert.ok(reset>=0,'child switch must reset all child-scoped state');
 assert.ok(fetch>reset,'old child data must be cleared before new child queries begin');
 for(const field of ['classes','assignments','timetable','assessments','scores','attendance','homework','homeworkSubmissions'])assert.ok(body.slice(reset,fetch).includes('state.'+field+'=[]'),field+' must be cleared');
 assert.ok(body.slice(reset,fetch).includes('render()'),'cleared state must immediately replace the previous child display');
});


test('guardian child switching ignores stale asynchronous results from a previously selected child',()=>{
 const js=read('school-guardian.js');
 assert.match(js,/let childLoadRequest=0/);
 assert.match(js,/const requestId=\+\+childLoadRequest/);
 assert.ok((js.match(/requestId!==childLoadRequest/g)||[]).length>=5,'each asynchronous child data stage must verify the active request');
 assert.match(js,/state\.activeChild\?\.id!==child\.id/);
});
