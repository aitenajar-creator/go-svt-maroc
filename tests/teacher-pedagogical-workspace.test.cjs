const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');

test('teacher workspace exposes lesson planning and a dedicated live meeting panel',()=>{
 const html=read('teacher-school.html'),js=read('teacher-school.js');
 for(const id of ['ts-planning','ts-plan-form','ts-plan-title','ts-plan-objectives','ts-plan-prerequisites','ts-plan-situation','ts-plan-steps','ts-plan-materials','ts-plan-assessment','ts-plan-list','ts-meetings','ts-open-meeting'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(html,/live-meetings\.css/);assert.match(html,/live-meetings\.js/);
 assert.match(js,/school_teacher_lesson_plans/);assert.match(js,/saveLessonPlan/);assert.match(js,/showLessonPlan/);
 new Function(js);
});

test('lesson plans are always scoped to the selected assignment and authenticated teacher',()=>{
 const js=read('teacher-school.js');
 assert.match(js,/eq\('teacher_assignment_id',a\.id\)/);
 assert.match(js,/school_id:a\.school_id,class_id:a\.class_id,teacher_assignment_id:a\.id/);
 assert.match(js,/created_by:state\.user\.id/);
 assert.match(js,/data-plan-delete/);
});

test('lesson planning migration enforces active assignment ownership and private RLS',()=>{
 const sql=read('supabase/migrations/20261209000200_school_teacher_lesson_plans.sql');
 assert.match(sql,/enable row level security/);assert.match(sql,/revoke all .* from anon, authenticated/);
 assert.match(sql,/grant select,insert,update,delete .* to authenticated/);
 assert.match(sql,/created_by = \(select auth\.uid\(\)\)/);
 assert.match(sql,/sta\.teacher_id = \(select auth\.uid\(\)\)/);
 assert.match(sql,/sta\.status = 'active'/);
 assert.match(sql,/gosvt_is_school_member\(sta\.school_id, array\['teacher'\]/);
 assert.match(sql,/foreign key \(teacher_assignment_id,class_id,school_id\)/);
});

test('live meeting launcher supports the authenticated teacher school portal without changing community mode',()=>{
 const js=read('live-meetings.js');new Function(js);
 assert.match(js,/const isSchoolTeacher = !!document\.getElementById\('ts-dashboard'\)/);
 assert.match(js,/ts-dashboard'\)\?\.hidden !== false/);
 assert.match(js,/const fnName = isTeacher \? 'teacher-livekit-token' : 'livekit-token'/);
 assert.match(js,/screen/);assert.match(js,/microphone|mic/);
});
