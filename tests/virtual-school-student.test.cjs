const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');

test('student school portal is private, authenticated and exposes only school learning modules',()=>{
 const html=read('school-student.html'),js=read('school-student.js');
 assert.match(html,/name="robots" content="noindex,nofollow,noarchive"/);
 assert.match(html,/supabase-config\.js/);
 for(const id of ['ss-login','ss-dashboard','ss-class-select','ss-schedule','ss-assessments','ss-results','ss-signout'])assert.match(html,new RegExp('id="'+id+'"'));
 for(const table of ['school_memberships','school_class_members','school_classes','school_academic_years','school_teacher_assignments','school_timetable_entries','school_assessments','school_assessment_scores'])assert.ok(js.includes(table),table);
 assert.match(js,/eq\('student_id',user\.id\)/);
 assert.match(js,/eq\('is_published',true\)/);
 assert.match(js,/eq\('student_id',state\.user\.id\)/);
 assert.match(js,/signInWithPassword/);
 assert.match(js,/signOut/);
});

test('student portal DOM references all exist and JavaScript parses',()=>{
 const html=read('school-student.html'),js=read('school-student.js');
 const ids=[...js.matchAll(/\$\('([^']+)'\)/g)].map(m=>m[1]);
 for(const id of new Set(ids))assert.ok(html.includes('id="'+id+'"'),'missing DOM id '+id);
 assert.match(html,/school-student\.css/);
});

test('student portal link appears only in authenticated academic banner and restores cleanly',()=>{
 const js=read('student-space-academic.js');
 assert.match(js,/gs-school-portal-link/);
 assert.match(js,/school-student\.html/);
 assert.match(js,/schoolLink\.remove\(\)/);
});

test('student portal RLS allows students to read only their own class teaching assignments',()=>{
 const sql=read('supabase/migrations/20261208000600_allow_students_read_own_class_assignments.sql');
 assert.match(sql,/school_teacher_assignments_read/);
 assert.match(sql,/gosvt_is_school_member\(school_id, array\['student'\]/);
 assert.match(sql,/scm\.student_id=\(select auth\.uid\(\)\)/);
 assert.match(sql,/scm\.status='active'/);
});

test('student portal registers each state-changing control exactly once',()=>{
 const js=read('school-student.js');
 for(const [label,pattern] of [
  ['sign out',/\$\('ss-signout'\)\.addEventListener\('click'/g],
  ['homework submission',/\$\('ss-homework-list'\)\.addEventListener\('submit'/g],
  ['class switching',/\$\('ss-class-select'\)\.addEventListener\('change'/g]
 ])assert.equal((js.match(pattern)||[]).length,1,label+' listener must be registered once');
 new Function(js);
});

test('student resubmission updates are scoped to the active school, class, homework and student',()=>{
 const js=read('school-student.js');
 assert.match(js,/\.update\(payload\)\.eq\('id',submissionId\)\.eq\('school_id',state\.activeClass\.school_id\)\.eq\('class_id',state\.activeClass\.id\)\.eq\('homework_id',h\.id\)\.eq\('student_id',state\.user\.id\)/);
});


test('student class switching ignores stale asynchronous results from a previously selected class',()=>{
 const js=read('school-student.js');
 assert.match(js,/let (?:studentBootRequest=0,)?classLoadRequest=0/);
 assert.match(js,/const requestId=\+\+classLoadRequest/);
 assert.ok((js.match(/requestId!==classLoadRequest/g)||[]).length>=2,'initial class read and the parallel follow-up read batch must verify the active request');
 assert.match(js,/const \[[^\]]+\]=await Promise\.all\(\[client\.from\('tutoring_subjects'\)[\s\S]*school_homework_submissions[\s\S]*school_assessment_scores/);
 assert.match(js,/state\.activeClass\?\.id!==c\.id/);
});


test('student portal applies the shared responsive workspace system and real microscope brand',()=>{
 const html=read('school-student.html');
 const css=read('school-workspace-design.css');
 assert.ok(html.includes('school-workspace-design.css?v=20261224-v1'));
 assert.ok(html.includes('a11y-skip-link'));
 assert.equal(html.includes('sw-skip-link'),false,'student workspace must expose a single skip link');
 assert.ok(html.includes('assets/brand/microscope-generated.jpg'));
 assert.ok(css.includes('overflow-x:auto'));
 assert.ok(css.includes('grid-template-columns:258px minmax(0,1fr)'));
 assert.ok(css.includes('prefers-reduced-motion:reduce'));
 assert.ok(css.includes('focus-visible'));
});
