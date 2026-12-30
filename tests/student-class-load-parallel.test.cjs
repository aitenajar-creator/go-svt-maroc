const test=require('node:test');
const assert=require('node:assert/strict');
const {source,between,browser,node,query,flush}=require('./helpers.cjs');

function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}

function setup({emptyLists=false}={}){
  const started=[],renders=[],liveLoads=[];
  const pending={tutoring_subjects:deferred(),school_homework_submissions:deferred(),school_assessment_scores:deferred()};
  const state={user:{id:'student-1'},schools:[{id:'s1',name:'مدرسة الاختبار'}],classes:[{id:'c1',school_id:'s1',academic_year_id:'y1',name:'1BAC',study_track:'SVT'}],activeClass:null,year:null,assignments:[],subjects:[],timetable:[],assessments:[],scores:[],homework:[],homeworkSubmissions:[],resources:[],liveSessions:[]};
  const immediate={
    school_academic_years:{data:{name:'2026/2027',status:'active'},error:null},
    school_teacher_assignments:{data:[{id:'assign-1',subject_id:'sub-1',teacher_id:'teacher-1',weekly_hours:2}],error:null},
    school_timetable_entries:{data:[],error:null},
    school_assessments:{data:emptyLists?[]:[{id:'assess-1',title:'فرض',assessment_type:'exam',held_on:'2026-10-01',max_score:20,coefficient:1,description:'',teacher_assignment_id:'assign-1'}],error:null},
    school_homework:{data:emptyLists?[]:[{id:'hw-1',title:'واجب',instructions:'',due_at:null,max_score:20,allow_late:false,teacher_assignment_id:'assign-1'}],error:null},
    school_class_resources:{data:[],error:null}
  };
  const b=browser({
    state,
    renderSchedule:()=>renders.push('schedule'),
    renderAssessments:()=>renders.push('assessments'),
    renderResults:()=>renders.push('results'),
    renderHomework:()=>renders.push('homework'),
    renderClassResources:()=>renders.push('resources'),
    loadLiveSessions:async()=>{liveLoads.push('meetings');},
    say:()=>{},
    client:{from:table=>{
      started.push(table);
      if(pending[table])return query(pending[table].promise,[]);
      return query(immediate[table]||{data:[],error:null},[]);
    }}
  });
  const nodes=new Map();
  b.context.document.getElementById=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);};
  b.context.$=id=>b.context.document.getElementById(id);
  b.context.$('ss-class-select').value='c1';
  const js=source('school-student.js');
  b.run('var classLoadRequest=0,resourceLoadRequest=0;');
  b.run(between(js,'async function loadClass(){','async function loadLiveSessions(){'));
  return {b,state,started,pending,renders,liveLoads};
}

test('student class hydration starts subject, homework, and score queries in parallel',async()=>{
  const {b,state,started,pending,renders,liveLoads}=setup();
  const loading=b.context.loadClass();
  await flush();
  const afterFirstBatch=started.filter(table=>['tutoring_subjects','school_homework_submissions','school_assessment_scores'].includes(table)).sort();
  assert.deepEqual(afterFirstBatch,['school_assessment_scores','school_homework_submissions','tutoring_subjects'],'all independent follow-up reads start before any of them resolves');
  pending.tutoring_subjects.resolve({data:[{id:'sub-1',name:'SVT'}],error:null});
  pending.school_homework_submissions.resolve({data:[{id:'subm-1',homework_id:'hw-1'}],error:null});
  pending.school_assessment_scores.resolve({data:[{assessment_id:'assess-1',score:16}],error:null});
  await loading;
  assert.match(b.context.$('ss-academic-year').textContent,/2026\/2027/);
  assert.equal(state.subjects.length,1);
  assert.equal(state.homeworkSubmissions.length,1);
  assert.equal(state.scores.length,1);
  assert.equal(state.subjects[0].name,'SVT');
  assert.deepEqual(renders,['schedule','assessments','results','homework','resources']);
  assert.equal(liveLoads.length,1);
  assert.equal(b.context.$('ss-stat-schedule').textContent,0);
  assert.equal(b.context.$('ss-stat-assessments').textContent,1);
  assert.equal(b.context.$('ss-stat-scores').textContent,1);
});

test('stale student class follow-up reads neither mutate state nor surface errors after switching class',async()=>{
  const {b,state,pending,renders,liveLoads}=setup();
  const loading=b.context.loadClass();
  await flush();
  b.run('classLoadRequest++');
  pending.tutoring_subjects.resolve({data:[{id:'sub-1',name:'SVT'}],error:null});
  pending.school_homework_submissions.resolve({data:null,error:new Error('Fixture stale submission error')});
  pending.school_assessment_scores.resolve({data:null,error:new Error('Fixture stale score error')});
  await loading;
  assert.equal(state.subjects.length,0);
  assert.equal(state.homeworkSubmissions.length,0);
  assert.equal(state.scores.length,0);
  assert.equal(renders.length,0,'stale class data must not render');
  assert.equal(liveLoads.length,0);
});

test('student class load skips submission and score queries when there are no homework or assessments',async()=>{
  const {b,state,started,pending}=setup({emptyLists:true});
  const loading=b.context.loadClass();
  await flush();
  assert.equal(started.includes('school_homework_submissions'),false);
  assert.equal(started.includes('school_assessment_scores'),false);
  assert.equal(started.includes('tutoring_subjects'),true);
  pending.tutoring_subjects.resolve({data:[{id:'sub-1',name:'SVT'}],error:null});
  await loading;
  assert.equal(state.subjects.length,1);
  assert.equal(state.homeworkSubmissions.length,0);
  assert.equal(state.scores.length,0);
});
