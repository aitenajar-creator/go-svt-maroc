const test=require('node:test');
const assert=require('node:assert/strict');
const {source,between,browser,node,query}=require('./helpers.cjs');

function setNode(b,id,value){const n=node();if(value!==undefined)n.value=value;b.nodes.set(id,n);b.context.document.getElementById=key=>b.nodes.get(key)||null;return n;}
function bindDollar(b){b.context.$=id=>{if(!b.nodes.has(id))b.nodes.set(id,node());return b.nodes.get(id);};return b.context.$;}

test('attendance keeps unmarked learners explicit instead of defaulting them to present',async()=>{
  const ops=[];
  const b=browser({
    statusNames:{present:'حاضر',late:'متأخر',absent:'غائب',excused:'مبرر'},
    esc:v=>String(v??''),
    assignmentLoadRequest:1,
    isCurrentAssignment:()=>true,
    state:{assignment:{id:'assign-1',school_id:'s1',class_id:'c1'},students:[{student_id:'stu-a',profile:{display_name:'أ' }},{student_id:'stu-b',profile:{display_name:'ب' }}],attendance:[{id:'att-a',student_id:'stu-a',attendance_status:'present'}]},
    client:{from:()=>query({data:[{id:'att-a',student_id:'stu-a',attendance_status:'present'}],error:null},ops)}
  });
  const $=bindDollar(b);$('ts-date').value='2026-12-30';
  b.run(between(source('teacher-school.js'),'async function loadAttendance(','async function saveAttendance('));
  await b.context.loadAttendance();
  const html=$('ts-attendance-list').innerHTML;
  assert.match(html,/<option value="" >غير مسجل<\/option>|<option value="" selected>غير مسجل<\/option>/);
  assert.equal((html.match(/<option value="" selected>غير مسجل<\/option>/g)||[]).length,1,'only the unrecorded learner is selected as unmarked');
  assert.ok(html.includes('<option value="present" selected>حاضر</option>'),'recorded present row stays selected');
  assert.equal($('ts-present-count').textContent,1);
});

test('saving attendance upserts marked learners and removes learners set back to unmarked',async()=>{
  const ops=[],messages=[];
  const b=browser({
    assignmentLoadRequest:1,
    isCurrentAssignment:()=>true,
    msg:(text)=>messages.push(text),
    loadAttendance:async()=>{},
    state:{assignment:{id:'assign-1',school_id:'s1',class_id:'c1'},user:{id:'teacher-1'},attendance:[{id:'att-b',student_id:'stu-b',attendance_status:'absent'}]},
    client:{from:()=>query({data:null,error:null},ops)}
  });
  const $=bindDollar(b);$('ts-date').value='2026-12-30';
  const rows=[
    {dataset:{student:'stu-a'},querySelector:sel=>sel==='.ts-att-status'?{value:'late'}:{value:'ملاحظة'}},
    {dataset:{student:'stu-b'},querySelector:sel=>sel==='.ts-att-status'?{value:''}:{value:''}}
  ];
  $('ts-attendance-list').querySelectorAll=()=>rows;
  b.run(between(source('teacher-school.js'),'async function saveAttendance(','async function loadAssessments('));
  await b.context.saveAttendance();
  assert.ok(ops.some(op=>op[0]==='upsert'&&op[1].student_id==='stu-a'&&op[1].attendance_status==='late'&&op[1].recorded_by==='teacher-1'));
  assert.ok(ops.some(op=>op[0]==='delete'));
  assert.ok(ops.some(op=>op[0]==='eq'&&op[1]==='id'&&op[2]==='att-b'));
  assert.ok(ops.some(op=>op[0]==='eq'&&op[1]==='teacher_assignment_id'&&op[2]==='assign-1'));
  assert.ok(!ops.some(op=>op[0]==='upsert'&&op[1].student_id==='stu-b'),'unmarked learner is not stored as present');
  assert.match(messages[messages.length-1],/1 حالة مسجلة/);
});

test('lesson plans can be edited in place with assignment scope and still insert new plans intact',async()=>{
  const ops=[],messages=[];
  const plan={id:'plan-1',teacher_assignment_id:'assign-1',title:'خطة',lesson_topic:'محور',learning_objectives:'أهداف',prerequisites:'مكتسبات',learning_situation:'وضعية',lesson_steps:'مراحل',didactic_materials:'وسائل',assessment_method:'تقويم',updated_at:'2026-12-01T00:00:00Z'};
  const b=browser({
    state:{assignment:{id:'assign-1',school_id:'s1',class_id:'c1'},user:{id:'teacher-1'},lessonPlans:[plan]},
    editingLessonPlanId:null,
    msg:text=>messages.push(text),
    loadLessonPlans:async()=>{},
    client:{from:()=>query({data:null,error:null},ops)}
  });
  const $=bindDollar(b);
  $('ts-plan-form').scrollIntoView=()=>{};
  b.run(between(source('teacher-school.js'),'async function saveLessonPlan(','function showLessonPlan('));
  b.context.editLessonPlan('plan-1');
  assert.equal($('ts-plan-title').value,'خطة');
  assert.equal($('ts-plan-objectives').value,'أهداف');
  assert.equal($('ts-plan-submit').textContent,'تحديث الجذاذة');
  assert.equal($('ts-plan-cancel').hidden,false);
  assert.equal(b.context.editingLessonPlanId,'plan-1');

  $('ts-plan-title').value='خطة محدثة';$('ts-plan-topic').value='محور';$('ts-plan-materials').value='وسائل';$('ts-plan-objectives').value='أهداف';$('ts-plan-prerequisites').value='مكتسبات';$('ts-plan-situation').value='وضعية';$('ts-plan-steps').value='مراحل';$('ts-plan-assessment').value='تقويم';
  await b.context.saveLessonPlan({preventDefault(){}});
  const update=ops.find(op=>op[0]==='update');
  assert.ok(update&&update[1].title==='خطة محدثة');
  assert.equal(update[1].created_by,undefined,'editing must not rewrite plan ownership');
  assert.ok(ops.some(op=>op[0]==='eq'&&op[1]==='id'&&op[2]==='plan-1'));
  assert.ok(ops.some(op=>op[0]==='eq'&&op[1]==='teacher_assignment_id'&&op[2]==='assign-1'));
  assert.equal(b.context.editingLessonPlanId,null);
  assert.equal($('ts-plan-submit').textContent,'حفظ الجذاذة');
  assert.match(messages[messages.length-1],/تحديث الجذاذة/);

  ops.length=0;
  $('ts-plan-title').value='جذاذة جديدة';
  await b.context.saveLessonPlan({preventDefault(){}});
  const insert=ops.find(op=>op[0]==='insert');
  assert.ok(insert&&insert[1].title==='جذاذة جديدة'&&insert[1].created_by==='teacher-1');
  assert.equal(insert[1].teacher_assignment_id,'assign-1');
});

test('homework edit updates the same record and delete stays scoped to the active assignment',async()=>{
  const ops=[],messages=[];
  const item={id:'hw-1',school_id:'s1',class_id:'c1',teacher_assignment_id:'assign-1',title:'واجب',instructions:'تعليمات',due_at:null,max_score:20,allow_late:false,is_published:true};
  const b=browser({
    state:{assignment:{id:'assign-1',school_id:'s1',class_id:'c1'},user:{id:'teacher-1'},homework:[item],activeHomework:null,homeworkSubmissions:[]},
    editingHomeworkId:null,
    confirmDialog:async()=>true,
    localDateTimeValue:()=>'',
    msg:text=>messages.push(text),
    loadHomework:async()=>{},
    client:{from:()=>query({data:null,error:null},ops)}
  });
  const $=bindDollar(b);
  $('ts-homework-form').scrollIntoView=()=>{};
  b.run(between(source('teacher-school.js'),'async function createHomework(','async function publishHomework('));
  b.context.editHomework('hw-1');
  assert.equal($('ts-homework-title').value,'واجب');
  assert.equal($('ts-homework-publish').checked,true);
  assert.equal($('ts-homework-submit').textContent,'تحديث الواجب');
  $('ts-homework-title').value='واجب محدث';$('ts-homework-instructions').value='تعليمات';$('ts-homework-max').value='15';$('ts-homework-late').checked=true;$('ts-homework-publish').checked=false;
  await b.context.createHomework({preventDefault(){}});
  const update=ops.find(op=>op[0]==='update');
  assert.ok(update&&update[1].title==='واجب محدث'&&update[1].max_score===15);
  assert.equal(update[1].created_by,undefined);
  assert.ok(ops.some(op=>op[0]==='eq'&&op[1]==='teacher_assignment_id'&&op[2]==='assign-1'));
  assert.ok(!ops.some(op=>op[0]==='insert'));
  assert.equal(b.context.editingHomeworkId,null);

  ops.length=0;
  await b.context.deleteHomework('hw-1');
  assert.ok(ops.some(op=>op[0]==='delete'));
  assert.ok(ops.some(op=>op[0]==='eq'&&op[1]==='id'&&op[2]==='hw-1'));
  assert.ok(ops.some(op=>op[0]==='eq'&&op[1]==='school_id'&&op[2]==='s1'));
  assert.ok(ops.some(op=>op[0]==='eq'&&op[1]==='class_id'&&op[2]==='c1'));
  assert.match(messages[messages.length-1],/حذف الواجب/);

  ops.length=0;
  await b.context.deleteHomework('missing-id');
  assert.equal(ops.length,0,'unknown homework must not issue a query');
});

test('assessments edit and delete hide stale score editors and keep the active assignment scope',async()=>{
  const ops=[],messages=[];
  const item={id:'as-1',school_id:'s1',class_id:'c1',teacher_assignment_id:'assign-1',title:'فرض',assessment_type:'exam',held_on:'2026-12-10',max_score:20,coefficient:2,description:'وصف',is_published:false};
  const b=browser({
    today:()=>'2026-12-30',
    state:{assignment:{id:'assign-1',school_id:'s1',class_id:'c1'},user:{id:'teacher-1'},assessments:[item],activeAssessment:item,scores:[{student_id:'stu-a',score:12}]},
    editingAssessmentId:null,
    confirmDialog:async()=>true,
    msg:text=>messages.push(text),
    loadAssessments:async()=>{},
    client:{from:()=>query({data:null,error:null},ops)}
  });
  const $=bindDollar(b);
  $('ts-assessment-form').scrollIntoView=()=>{};
  $('ts-score-editor').hidden=false;
  b.run(between(source('teacher-school.js'),'async function createAssessment(','async function openScores('));
  b.context.editAssessment('as-1');
  assert.equal($('ts-assessment-title').value,'فرض');
  assert.equal($('ts-assessment-coef').value,2);
  assert.equal($('ts-assessment-submit').textContent,'تحديث التقويم');
  $('ts-assessment-title').value='فرض محروس';$('ts-assessment-type').value='exam';$('ts-assessment-date').value='2026-12-10';$('ts-assessment-max').value='20';$('ts-assessment-coef').value='2';$('ts-assessment-desc').value='وصف';
  await b.context.createAssessment({preventDefault(){}});
  const update=ops.find(op=>op[0]==='update');
  assert.ok(update&&update[1].title==='فرض محروس');
  assert.equal(update[1].created_by,undefined);
  assert.ok(ops.some(op=>op[0]==='eq'&&op[1]==='teacher_assignment_id'&&op[2]==='assign-1'));
  assert.equal(b.context.state.activeAssessment,null);
  assert.equal($('ts-score-editor').hidden,true);
  assert.equal(b.context.editingAssessmentId,null);

  ops.length=0;
  b.context.state.activeAssessment=item;
  $('ts-score-editor').hidden=false;
  await b.context.deleteAssessment('as-1');
  assert.ok(ops.some(op=>op[0]==='delete'));
  assert.ok(ops.some(op=>op[0]==='eq'&&op[1]==='id'&&op[2]==='as-1'));
  assert.ok(ops.some(op=>op[0]==='eq'&&op[1]==='school_id'&&op[2]==='s1'));
  assert.ok(ops.some(op=>op[0]==='eq'&&op[1]==='class_id'&&op[2]==='c1'));
  assert.equal(b.context.state.activeAssessment,null);
  assert.equal($('ts-score-editor').hidden,true);
  assert.match(messages[messages.length-1],/حذف التقويم/);
});

test('workspace markup exposes edit and cancel controls for lesson plans, homework and assessments',()=>{
  const html=source('teacher-school.html');
  for(const id of ['ts-plan-submit','ts-plan-cancel','ts-homework-submit','ts-homework-cancel','ts-assessment-submit','ts-assessment-cancel'])assert.ok(html.includes('id="'+id+'"'),id);
  const js=source('teacher-school.js');
  for(const attr of ['data-plan-edit','data-homework-edit','data-homework-delete','data-assessment-edit','data-assessment-delete'])assert.ok(js.includes(attr),attr);
  assert.match(js,/<option value="" '\+\(!r\?'selected':''\)\+'>غير مسجل<\/option>/);
});
