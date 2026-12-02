const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const script=fs.readFileSync(path.join(root,'student-managed-learning.js'),'utf8');

test('student page loads the managed-learning client without replacing existing modules',()=>{
 assert.match(html,/student-managed-learning\.js/);
 assert.match(html,/student-space\.js/);
 assert.match(html,/student-account\.js/);
});

test('learner client requires a verified student account and matching Supabase user',()=>{
 assert.match(script,/role/);
 assert.match(script,/auth\(\)/);
 assert.match(script,/c\.auth\.getUser\(\)/);
 assert.match(script,/p_expected_student/);
});

test('learner reads only published resources and assessments through RLS',()=>{
 assert.match(script,/from\('learning_resources'\)\.select/);
 assert.match(script,/from\('learning_assessments'\)\.select/);
 assert.match(script,/eq\('is_published',true\)/);
 assert.doesNotMatch(script,/from\('learning_questions'\)/);
});

test('assessment lifecycle uses server RPCs and does not select answer keys',()=>{
 assert.match(script,/gosvt_platform_start_assessment/);
 assert.match(script,/gosvt_platform_save_answers/);
 assert.match(script,/gosvt_platform_submit_assessment/);
 assert.doesNotMatch(script,/question_snapshot/);
 assert.doesNotMatch(script,/select\([^)]*answer/);
});

test('answers are sequenced and final grading is accepted only from server response',()=>{
 assert.match(script,/sequence/);
 assert.match(script,/server_graded!==true/);
 assert.match(script,/Array\.isArray\(d\.feedback\)/);
});

test('student panel is added to the existing dashboard and remains optional',()=>{
 assert.match(script,/student-space-content/);
 assert.match(script,/gosvt-managed-learning/);
 assert.match(script,/MutationObserver/);
});

test('assessment countdown compensates for half the measured request round-trip and anchors on response receipt',()=>{
 const requestStart=script.indexOf('const requestStartedMono=performance.now()');
 const rpcCall=script.indexOf("await c.rpc('gosvt_platform_start_assessment'");
 const responseReceipt=script.indexOf('const responseReceivedMono=performance.now()');
 assert.ok(requestStart>=0 && requestStart<rpcCall && rpcCall<responseReceipt);
 assert.match(script,/serverTimeAt:serverTimeAt\+roundTrip\/2/);
 assert.match(script,/startedMono:responseReceivedMono/);
 assert.match(script,/attempt\.serverTimeAt\+\(performance\.now\(\)-attempt\.startedMono\)/);
 assert.doesNotMatch(script,/attempt\.deadline-Date\.now\(\)/);
 const declaration=script.match(/function estimateServerTiming\([^\n]+/);
 assert.ok(declaration,'timing estimator must be present as a standalone pure function');
 const estimate=vm.runInNewContext('('+declaration[0]+')');
 const result=estimate('2026-12-02T12:00:00.000Z','2026-12-02T12:10:00.000Z',1000,1400);
 assert.equal(result.serverTimeAt,Date.parse('2026-12-02T12:00:00.000Z')+200);
 assert.equal(result.deadline,Date.parse('2026-12-02T12:10:00.000Z'));
 assert.equal(result.startedMono,1400);
 assert.throws(()=>estimate('invalid','2026-12-02T12:10:00.000Z',1000,1400),/Invalid server timing data/);
});

test('grading response is discarded after account/session generation changes',()=>{
 assert.match(script,/const ticket=generation,s=panel\.querySelector\('\.gml-session'\)/);
 assert.match(script,/ticket!==generation\|\|attempt!==a/);
 assert.match(script,/verified\.user\.id!==a\.studentId/);
});

test('student history displays only own submitted attempts and detailed server feedback',()=>{
 assert.match(script,/from\('learning_attempts'\)\.select\('id,title_snapshot,started_at,submitted_at,score,max_score,feedback'\)/);
 assert.match(script,/eq\('student_id',studentId\)/);
 assert.match(script,/renderHistory\(host,data\|\|\[\]\)/);
 assert.match(script,/gml-history-details/);
});
