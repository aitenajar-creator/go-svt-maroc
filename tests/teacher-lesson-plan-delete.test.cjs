const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');

test('lesson plan deletion resolves the selected plan before issuing a scoped delete',()=>{
 const js=read('teacher-school.js');
 const handler=js.split('\n').find(line=>line.startsWith('async function deleteLessonPlan(id){'));
 assert.ok(handler,'deleteLessonPlan handler exists');
 const body=handler;
 assert.match(body,/const plan=state\.lessonPlans\.find\(x=>x\.id===id\)/);
 assert.match(body,/if\(!plan\)return/);
 assert.match(body,/\.eq\('id',id\)\.eq\('school_id',state\.assignment\.school_id\)\.eq\('class_id',state\.assignment\.class_id\)\.eq\('teacher_assignment_id',state\.assignment\.id\)/);
 assert.doesNotMatch(body,/\bp\.(school_id|class_id)\b/);
 assert.match(body,/await loadLessonPlans\(\)/);
 new Function(js);
});
