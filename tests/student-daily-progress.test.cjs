const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {root}=require('./helpers.cjs');

test('student dashboard shows daily task progress only from saved and completed tasks',()=>{
  const source=fs.readFileSync(path.join(root,'student-platform.js'),'utf8');
  assert.match(source,/const todayTasks=\(data\(\)\.studyPlan\|\|\[\]\)\.filter\(x=>x\.date===D\.dateKey\(\)\)/);
  assert.match(source,/const todayDone=todayTasks\.filter\(x=>x\.done\)\.length/);
  assert.match(source,/dailyPlanSummary\(todayTasks,todayDone\)\+taskList\(todayTasks\.slice\(0,4\)\)/);
  assert.match(source,/aria-valuenow="'\+done\+'/);
  assert.match(source,/Math\.round\(done\/tasks\.length\*100\)/);
});

test('daily progress indicator has responsive, reduced-motion-aware styling',()=>{
  const css=fs.readFileSync(path.join(root,'student-platform.css'),'utf8');
  assert.match(css,/\.sp-daily-progress-track/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{\.sp-daily-progress-track span\{transition:none\}\}/);
});
