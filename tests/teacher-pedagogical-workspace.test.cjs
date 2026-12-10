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
 assert.match(js,/const isTeacher = document\.body\?\.dataset\?\.teacherCommunity === 'true' \|\| !!document\.querySelector\('\.tc-header'\)/);
 assert.match(js,/const fnName = isTeacher \? 'teacher-livekit-token' : 'livekit-token'/);
 assert.match(js,/function getClient\(\) \{ return isTeacher \? window\.GoSVTTeacherSupabase \|\| null : window\.supabaseClient \|\| null; \}/);
 assert.match(js,/screen/);assert.match(js,/microphone|mic/);
 assert.match(js,/navigator\.mediaDevices\.enumerateDevices/);
 assert.match(js,/filter\(device => device\.kind === 'videoinput'\)/);
 assert.match(js,/room\.switchActiveDevice\('videoinput'/);
 assert.match(js,/gsl-camera-picker/);
 assert.match(js,/!\/iriun\/i\.test\(device\.label\)/);
 assert.match(js,/async function enableBestAvailableCamera\(\)/);
 assert.match(js,/navigator\.mediaDevices\.enumerateDevices\(\)/);
 assert.match(js,/setCameraEnabled\(true, \{ deviceId: device\.deviceId \}\)/);
 assert.match(js,/const aVirtual = \/iriun\/i\.test\(a\.label \|\| ''\)/);
 assert.match(js,/لم نتمكن من تشغيل أي كاميرا متاحة/);

});

test('class live sessions are scheduled against the active assignment and invite the active roster',()=>{
 const html=read('teacher-school.html'),js=read('teacher-school.js'),edge=read('supabase/functions/livekit-token/index.ts');
 for(const id of ['ts-meeting-schedule-form','ts-meeting-title','ts-meeting-start','ts-meeting-duration','ts-meeting-sessions','ts-meeting-invite'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(js,/schedule-school-class/);assert.match(js,/list-school-class-sessions/);assert.match(js,/cancel-school-class-session/);
 assert.match(js,/state\.assignment\.id/);assert.match(js,/data\.invitedStudents/);assert.match(js,/GoSVTLive\?\.openScheduledSession/);
 assert.match(edge,/eq\("teacher_id", user\.id\)/);assert.match(edge,/school_memberships/);assert.match(edge,/school_class_members/);
 assert.match(edge,/session_kind: "class_lesson"/);assert.match(edge,/live_session_invitees/);
 assert.match(edge,/session\.session_kind === "class_lesson"/);
 new Function(js);
});

test('class live session schema uses the existing private LiveKit registry and assignment foreign key',()=>{
 const sql=read('supabase/migrations/20261209000300_school_class_live_sessions.sql');
 assert.match(sql,/add column if not exists school_id/);assert.match(sql,/add column if not exists class_id/);
 assert.match(sql,/add column if not exists teacher_assignment_id/);assert.match(sql,/class_lesson/);
 assert.match(sql,/foreign key \(teacher_assignment_id,class_id,school_id\)/);
 assert.match(sql,/live_sessions_school_assignment_idx/);
 const manifest=JSON.parse(read('supabase/project-manifest.json'));
 assert.ok(manifest.projects.main.migrations.includes('20261209000300_school_class_live_sessions.sql'));
});

test('school students can see their invited class sessions and join from their own portal',()=>{
 const html=read('school-student.html'),js=read('school-student.js'),edge=read('supabase/functions/livekit-token/index.ts');
 assert.ok(html.includes('data-ss-tab="meetings"'));assert.ok(html.includes('id="ss-meeting-list"'));
 assert.match(html,/live-meetings\.js/);assert.match(js,/action:'list-upcoming'/);
 assert.match(js,/GoSVTLive\?\.openScheduledSession/);assert.match(js,/function tab\(name\)/);
 assert.match(edge,/live_session_invitees/);assert.match(edge,/session\.session_kind === "class_lesson"/);
 new Function(js);
});
