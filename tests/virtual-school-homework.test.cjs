const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');

test('homework schema enforces school, assignment, roster, one submission and score ceilings',()=>{
 const sql=read('supabase/migrations/20261208162225_school_homework_workflow.sql');
 for(const x of ['school_homework','school_homework_submissions','school_homework_assignment_class_fk','school_homework_submission_homework_fk','school_homework_submission_roster_fk','unique (homework_id,student_id)','gosvt_validate_homework_submission_score','new.score > v_max_score','graded_by is null','graded_at is null'])assert.ok(sql.includes(x),x);
 assert.match(sql,/enable row level security/);
});

test('homework RLS scopes publication and student submissions to active class membership',()=>{
 const sql=read('supabase/migrations/20261208162225_school_homework_workflow.sql');
 assert.match(sql,/is_published/);
 assert.match(sql,/scm\.student_id=\(select auth\.uid\(\)\)/);
 assert.match(sql,/scm\.status='active'/);
 assert.match(sql,/h\.due_at is null or h\.due_at >= now\(\) or h\.allow_late=true/);
 assert.match(sql,/student_id=\(select auth\.uid\(\)\)/);
});

test('teachers can grade only homework created through their own subject assignment',()=>{
 const sql=read('supabase/migrations/20261208162225_school_homework_workflow.sql');
 assert.match(sql,/join public\.school_teacher_assignments sta on sta\.id=h\.teacher_assignment_id/);
 assert.match(sql,/sta\.teacher_id=\(select auth\.uid\(\)\)/);
 assert.match(sql,/school_homework_submissions_update/);
 assert.match(sql,/school_homework_submissions_student_resubmit/);
 assert.match(sql,/old\.status<>'returned'/);
 assert.match(sql,/new\.feedback<>old\.feedback/);
});

test('guardians can read only published homework and submissions for their verified linked child',()=>{
 const sql=read('supabase/migrations/20261208162225_school_homework_workflow.sql');
 assert.match(sql,/g\.guardian_id=\(select auth\.uid\(\)\)/);
 assert.match(sql,/g\.status='active' and g\.verified_at is not null/);
 assert.match(sql,/h\.is_published=true/);
 assert.match(sql,/array\['guardian'\]::text\[\]/);
});

test('teacher workspace creates homework and reviews and grades submissions',()=>{
 const html=read('teacher-school.html'),js=read('teacher-school.js');
 for(const id of ['ts-homework','ts-homework-form','ts-homework-title','ts-homework-list','ts-homework-submissions','ts-homework-submission-list'])assert.ok(html.includes('id="'+id+'"'));
 assert.match(js,/from\('school_homework'\)/);
 assert.match(js,/from\('school_homework_submissions'\)/);
 assert.match(js,/data-homework-submissions/);
 assert.match(js,/data-save-homework-grade/);
 assert.match(js,/graded_by:state\.user\.id/);
});

test('student portal submits one response and displays feedback and scores',()=>{
 const html=read('school-student.html'),js=read('school-student.js');
 for(const id of ['ss-homework','ss-homework-list'])assert.ok(html.includes('id="'+id+'"'));
 assert.match(js,/from\('school_homework'\)/);
 assert.match(js,/from\('school_homework_submissions'\)/);
 assert.match(js,/student_id:state\.user\.id/);
 assert.match(js,/data-homework-form/);
 assert.match(js,/data-submission-id/);
 assert.match(js,/school_homework_submissions'\)\.update\(payload\)/);
 assert.match(js,/sub\.feedback/);
});

test('guardian portal displays only linked learner homework progress',()=>{
 const html=read('school-guardian.html'),js=read('school-guardian.js');
 for(const id of ['sg-homework','sg-homework-list'])assert.ok(html.includes('id="'+id+'"'));
 assert.match(js,/from\('school_homework'\)/);
 assert.match(js,/from\('school_homework_submissions'\)/);
 assert.match(js,/eq\('student_id',child\.student_id\)/);
 assert.match(js,/sub\.response/);
});

test('homework workspace scripts parse and all referenced DOM ids exist',()=>{
 for(const [htmlFile,jsFile] of [['teacher-school.html','teacher-school.js'],['school-student.html','school-student.js'],['school-guardian.html','school-guardian.js']]){
  const html=read(htmlFile),js=read(jsFile);new Function(js);
  const ids=[...js.matchAll(/\$\('([^']+)'\)/g)].map(m=>m[1]);
  for(const id of new Set(ids))assert.ok(html.includes('id="'+id+'"'),jsFile+' missing '+id);
 }
});

test('homework migration is registered in the deployment manifest',()=>{
 const manifest=JSON.parse(read('supabase/project-manifest.json'));
 assert.ok(manifest.projects.main.migrations.includes('20261208162225_school_homework_workflow.sql'));
});

test('teacher grading cannot rewrite submission identity, learner response or submission timestamp',()=>{
 const sql=read('supabase/migrations/20261208162225_school_homework_workflow.sql');
 for(const guard of ['new.id<>old.id','new.school_id<>old.school_id','new.class_id<>old.class_id','new.homework_id<>old.homework_id','new.student_id<>old.student_id','new.response<>old.response','new.submitted_at<>old.submitted_at','new.graded_by is distinct from auth.uid()','sta.teacher_id=auth.uid()'])assert.ok(sql.includes(guard),guard);
 assert.match(sql,/Only the assigned active teacher may grade this submission/);
});

test('learner resubmission preserves grading audit fields and cannot change submission identity',()=>{
 const sql=read('supabase/migrations/20261208162225_school_homework_workflow.sql');
 assert.match(sql,/old\.status<>'returned'/);
 assert.match(sql,/new\.graded_by is distinct from old\.graded_by/);
 assert.match(sql,/new\.graded_at is distinct from old\.graded_at/);
 assert.match(sql,/new\.submitted_at := now\(\)/);
});

test('authenticated users cannot delete homework submissions',()=>{
 const sql=read('supabase/migrations/20261208162225_school_homework_workflow.sql');
 assert.match(sql,/revoke delete on public\.school_homework_submissions from authenticated/);
 assert.doesNotMatch(sql,/create policy school_homework_submissions_delete/);
});

test('returned-work resubmission policy delegates audit-field immutability to the trigger',()=>{
 const sql=read('supabase/migrations/20261208162225_school_homework_workflow.sql');
 const start=sql.indexOf('create policy school_homework_submissions_student_resubmit');
 const end=sql.indexOf('comment on table public.school_homework is',start);
 assert.ok(start>=0&&end>start);
 const policy=sql.slice(start,end);
 assert.doesNotMatch(policy,/graded_by is null|graded_at is null/);
 assert.match(sql,/new\.graded_by is distinct from old\.graded_by/);
 assert.match(sql,/new\.graded_at is distinct from old\.graded_at/);
});

test('homework publication and review create private in-app notifications for learners and verified guardians',()=>{
 const sql=read('supabase/migrations/20261222000100_school_homework_notifications.sql');
 assert.match(sql,/'homework_published','homework_graded','homework_returned'/);
 assert.match(sql,/school_homework_notify_published/);
 assert.match(sql,/school_homework_submission_notify_reviewed/);
 assert.match(sql,/scm\.status = 'active'/);
 assert.match(sql,/g\.status = 'active'/);
 assert.match(sql,/g\.verified_at is not null/);
 assert.match(sql,/sm\.role = 'guardian'/);
 assert.match(sql,/sm\.status = 'active'/);
 assert.match(sql,/on conflict \(user_id, notification_type, entity_id\) do update/);
 assert.match(sql,/revoke all on function private\.gosvt_notify_homework_published\(\)[\s\S]*from public, anon, authenticated/);
 assert.match(sql,/revoke all on function private\.gosvt_notify_homework_reviewed\(\)[\s\S]*from public, anon, authenticated/);
 assert.match(sql,/v_notification_type := 'homework_graded'/);
 assert.match(sql,/v_notification_type := 'homework_returned'/);
 assert.doesNotMatch(sql,/new\.response/);
 assert.ok(JSON.parse(read('supabase/project-manifest.json')).projects.main.migrations.includes('20261222000100_school_homework_notifications.sql'));
});

