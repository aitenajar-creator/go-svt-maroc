const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'admin.html'),'utf8');
const script=fs.readFileSync(path.join(root,'admin-learning-platform.js'),'utf8');

test('admin dashboard loads a dedicated learning-platform authoring panel',()=>{
 assert.match(html,/data-admin-tab="learning-platform-admin-panel"/);
 assert.match(html,/id="learning-platform-admin-panel"/);
 assert.match(html,/admin-learning-platform\.js/);
 assert.match(html,/مركز الاختبارات والتمارين التفاعلية/);
});

test('authoring tools wait for the existing verified admin-session event and clear on logout',()=>{
 assert.match(script,/gosvt:admin-session/);
 assert.match(script,/client\.auth\.getUser\(\)/);
 assert.match(script,/data\?\.role==='admin'/);
 assert.match(script,/clearSession\(\)/);
});

test('protected resources and assessments are written only through guarded RPCs',()=>{
 assert.match(script,/gosvt_platform_save_resource/);
 assert.match(script,/gosvt_platform_save_assessment/);
 assert.doesNotMatch(script,/from\(['"]learning_(?:resources|assessments|questions)['"]\)\.(?:insert|update|upsert|delete)\(/);
});

test('external learning resources require HTTPS while approved local content paths remain supported',()=>{
 assert.match(script,/u\.protocol==='https:'/);
 assert.doesNotMatch(script,/u\.protocol==='https:'\|\|u\.protocol==='http:'/);
 assert.ok(script.includes("value.startsWith('/')"));
 assert.ok(script.includes('cours|exercices|examens'));
});

test('assessment publication requires explicit review and at least three questions',()=>{
 assert.match(script,/questions\.length<3/);
 assert.match(script,/learning-assessment-reviewed/);
 assert.match(script,/reviewed:\$\('learning-assessment-reviewed'\)\.checked/);
});

test('clearing the admin session disables results export',()=>{
 assert.match(script,/function clearSession\(\)\{[\s\S]*?\$\('learning-results-export'\)\.disabled=true/);
});

test('results view and export do not select or export answer snapshots or keys',()=>{
 assert.match(script,/select\('id,student_id,assessment_id,title_snapshot,started_at,deadline_at,submitted_at,score,max_score'\)/);
 assert.doesNotMatch(script,/question_snapshot/);
});


test('late assessment-question responses cannot repopulate the editor after logout or account change',()=>{
 const handlerStart=script.indexOf("$('learning-assessments-list').addEventListener('click'");
 const handlerEnd=script.indexOf("$('learning-results-export').addEventListener",handlerStart);
 const handler=script.slice(handlerStart,handlerEnd);
 assert.match(handler,/requestGeneration=generation,requestUser=activeUser/);
 assert.ok(handler.indexOf('await client.from(\'learning_questions\')')<handler.indexOf('!current(requestGeneration)||activeUser!==requestUser'));
 assert.match(handler,/if\(!current\(requestGeneration\)\|\|activeUser!==requestUser\)return/);
 assert.match(handler,/catch\(err\)\{if\(current\(requestGeneration\)&&activeUser===requestUser\)/);
});


test('late resource-save responses cannot show success or reset forms after logout or account change',()=>{
 const start=script.indexOf("$('learning-resource-form').addEventListener('submit'");
 const end=script.indexOf("$('learning-assessment-form').addEventListener('submit'",start);
 const handler=script.slice(start,end);
 assert.match(handler,/requestGeneration=generation,requestUser=activeUser/);
 assert.ok(handler.indexOf('await client.rpc(\'gosvt_platform_save_resource\'')<handler.indexOf('!current(requestGeneration)||activeUser!==requestUser'));
 assert.match(handler,/if\(!current\(requestGeneration\)\|\|activeUser!==requestUser\)return/);
 assert.match(handler,/catch\(err\)\{if\(current\(requestGeneration\)&&activeUser===requestUser\)/);
});

test('late assessment-save responses cannot show success or reset forms after logout or account change',()=>{
 const start=script.indexOf("$('learning-assessment-form').addEventListener('submit'");
 const end=script.indexOf("$('learning-resources-list').addEventListener('click'",start);
 const handler=script.slice(start,end);
 assert.match(handler,/requestGeneration=generation,requestUser=activeUser/);
 assert.ok(handler.indexOf('await client.rpc(\'gosvt_platform_save_assessment\'')<handler.indexOf('!current(requestGeneration)||activeUser!==requestUser'));
 assert.match(handler,/if\(!current\(requestGeneration\)\|\|activeUser!==requestUser\)return/);
 assert.match(handler,/catch\(err\)\{if\(current\(requestGeneration\)&&activeUser===requestUser\)/);
});


test('clearing an admin session restores form controls for the next verified session',()=>{
 const start=script.indexOf('function clearSession(){');
 const end=script.indexOf('async function verifyAdmin',start);
 const handler=script.slice(start,end);
 assert.match(handler,/querySelectorAll\('button'\)\.forEach\(button=>\{button\.disabled=false;\}\)/);
 assert.match(handler,/learning-results-export'\)\.disabled=true/);
});

test('admin can select a reviewed JSON package and choose one assessment locally',()=>{
 assert.match(html,/id="learning-assessment-package"/);
 assert.match(html,/id="learning-assessment-package-choice"/);
 assert.match(script,/file\.text\(\)/);
 assert.match(script,/validateImportedPackage\(pack\)/);
 assert.match(script,/loadImportedAssessment\(Number\(event\.target\.value\)\)/);
 assert.match(script,/if\(event\.target\.value===''\)return/);
});

test('package import rejects non-review packages and validates every question before populating the form',()=>{
 assert.match(script,/pack\.status!=='review_draft_not_published'/);
 assert.match(script,/pack\.target\?\.study_level!=='2BAC'/);
 assert.match(script,/pack\.target\.study_tracks\.includes\('2BACSVT'\)/);
 assert.match(script,/q\.answer<0\|\|q\.answer>=q\.options\.length/);
 assert.match(script,/q\.explanation\.trim\(\)\.length<5/);
});

test('imported assessments populate a fresh unpublished draft without saving or publishing automatically',()=>{
 const start=script.indexOf('function loadImportedAssessment(index)');
 const end=script.indexOf('function clearSession()',start);
 const handler=script.slice(start,end);
 assert.match(handler,/learning-assessment-id'\)\.value=''/);
 assert.match(handler,/learning-assessment-revision'\)\.value=''/);
 assert.match(handler,/learning-assessment-reviewed'\)\.checked=false/);
 assert.match(handler,/learning-assessment-json'\)\.value=JSON\.stringify/);
 assert.doesNotMatch(handler,/client\.rpc|submit\(|data-assessment-publish/);
 assert.match(handler,/لم يتم الحفظ أو النشر/);
});


test('assessment package import enforces file size, field bounds and the 2BACSVT draft target',()=>{
 assert.match(script,/file\.size>2\*1024\*1024/);
 assert.match(script,/a\.title\.length>180/);
 assert.match(script,/a\.description\.length>2000/);
 assert.match(script,/q\.prompt\.length>4000/);
 assert.match(script,/q\.explanation\.length>3000/);
 assert.match(script,/o\.length>2000/);
 assert.match(script,/a\.is_published===true/);
 assert.match(script,/a\.study_tracks\.some\(track=>!allowedTracks\.includes\(track\)\)/);
});

test('assessment package import is discarded when the verified admin session changes during file reading',()=>{
 const start=script.indexOf("$('learning-assessment-package').addEventListener('change'");
 const end=script.indexOf("$('learning-assessment-package-choice').addEventListener",start);
 const handler=script.slice(start,end);
 assert.match(handler,/importGeneration=generation,importUser=activeUser/);
 assert.match(handler,/await file\.text\(\)/);
 assert.match(handler,/!current\(importGeneration\)\|\|activeUser!==importUser/);
 assert.match(script,/function clearSession\(\)[\s\S]*?importedAssessmentPackage=\[\]/);
 assert.match(script,/learning-assessment-package'\)\)\$\('learning-assessment-package'\)\.value=''/);
});


test('interactive assessment admin clearly separates ready-made HTML publishing from platform-authored assessments',()=>{
 assert.match(html,/مركز الاختبارات والتمارين التفاعلية/);
 assert.match(html,/نشر ملف HTML تفاعلي جاهز/);
 assert.match(html,/href="#site-content-manager"/);
 assert.match(html,/التمارين.*الامتحانات/);
 assert.match(html,/حتى 10MB/);
 assert.match(html,/إضافة مورد برابط/);
 assert.match(html,/إنشاء اختبار داخل المنصة/);
 assert.match(html,/نتائج محاولات التلاميذ/);
});
