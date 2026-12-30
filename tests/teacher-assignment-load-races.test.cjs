const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const js=fs.readFileSync(path.join(__dirname,'..','teacher-school.js'),'utf8');

test('teacher assignment changes invalidate every previous asynchronous loader',()=>{
 assert.match(js,/let assignmentLoadRequest=0/);
 assert.match(js,/function isCurrentAssignment\(a,requestId\)\{return requestId===assignmentLoadRequest&&state\.assignment\?\.id===a\?\.id;\}/);
 const load=js.split('\n').find(line=>line.startsWith('async function loadAssignment(){'));
 assert.ok(load,'assignment loader exists');
 assert.match(load,/const requestId=\+\+assignmentLoadRequest/);
 assert.match(load,/if\(!isCurrentAssignment\(a,requestId\)\)return/);
 for(const name of ['loadAttendance','loadAssessments','loadHomework','loadLessonPlans','loadResources','loadClassMeetings']){
  const start=js.indexOf('async function '+name+'(');
  assert.notEqual(start,-1,name+' exists');
  const end=js.indexOf('\n}',start);
  const body=js.slice(start,end<0?js.length:end);
  assert.match(body,/requestId=assignmentLoadRequest/,name+' captures current request');
  assert.match(body,/isCurrentAssignment\(a,requestId\)/,name+' rejects stale assignment results');
 }
 assert.match(load,/loadAttendance\(requestId\).*loadAssessments\(requestId\).*loadHomework\(requestId\).*loadLessonPlans\(requestId\).*loadClassMeetings\(requestId\).*loadResources\(requestId\)/);
 new Function(js);
});

test('late homework and score detail responses cannot replace a newer selection',()=>{
 assert.match(js,/homeworkDetailRequest=0,scoreDetailRequest=0/);
 const homework=js.split('\n').find(line=>line.startsWith('async function openHomeworkSubmissions('));
 const scores=js.split('\n').find(line=>line.startsWith('async function openScores('));
 assert.match(homework,/detailId=\+\+homeworkDetailRequest/);
 assert.match(homework,/!isCurrentAssignment\(a,requestId\)\|\|detailId!==homeworkDetailRequest/);
 assert.match(homework,/state\.activeHomework=item;state\.homeworkSubmissions=data\|\|\[\]/);
 assert.match(scores,/detailId=\+\+scoreDetailRequest/);
 assert.match(scores,/!isCurrentAssignment\(a,requestId\)\|\|detailId!==scoreDetailRequest/);
 assert.match(scores,/state\.activeAssessment=assessment;state\.scores=data\|\|\[\]/);
});
test('teacher homework and assessment records retain their school and class scope',()=>{
 const assessments=js.split('\n').find(line=>line.startsWith('async function loadAssessments('));
 const homework=js.split('\n').find(line=>line.startsWith('async function loadHomework('));
 assert.match(assessments,/select\('id,school_id,class_id,(?:teacher_assignment_id,)?title,/);
 assert.match(homework,/select\('id,school_id,class_id,title,/);
});
 
test('score editing and saving remain bound to the active teacher assignment',()=>{
 const assessments=js.split('\n').find(line=>line.startsWith('async function loadAssessments('));
 const open=js.split('\n').find(line=>line.startsWith('async function openScores('));
 const save=js.slice(js.indexOf('async function saveScores('),js.indexOf('async function publish('));
 assert.match(assessments,/teacher_assignment_id,title/);
 assert.match(open,/assessment\.teacher_assignment_id!==a\.id/);
 assert.match(save,/assessment\.teacher_assignment_id!==a\.id/);
 assert.match(save,/isCurrentAssignment\(a,requestId\)/);
 assert.match(save,/state\.activeAssessment\?\.id!==assessment\.id/);
});
test('assignment switching clears previous-class data and open editors before loading',()=>{
 const load=js.split('\n').find(line=>line.startsWith('async function loadAssignment(){'));
 assert.match(load,/state\.students=\[\]/);
 assert.match(load,/state\.homeworkSubmissions=\[\]/);
 assert.match(load,/state\.lessonPlans=\[\]/);
 assert.match(load,/\$\('ts-homework-submissions'\)\.hidden=true/);
 assert.match(load,/\$\('ts-score-editor'\)\.hidden=true/);
});
