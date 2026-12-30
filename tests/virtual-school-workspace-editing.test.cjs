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

test('partial attendance save keeps going, reports saved and failed rows, and marks only failed learners',async()=>{
  const log=[],messages=[];
  const rowFor=(student,status)=>{const row=node();row.dataset.student=student;row.querySelector=sel=>sel==='.ts-att-status'?{value:status}:sel==='.ts-att-note'?{value:''}:sel==='strong'?{textContent:student}:null;return row;};
  const b=browser({
    assignmentLoadRequest:1,
    isCurrentAssignment:()=>true,
    msg:(text)=>messages.push(text),
    loadAttendance:async()=>{},
    state:{assignment:{id:'assign-1',school_id:'s1',class_id:'c1'},user:{id:'teacher-1'},attendance:[]},
    client:{from:()=>query(operations=>{const upsert=operations.find(op=>op[0]==='upsert');if(upsert){log.push(upsert[1].student_id);if(upsert[1].student_id==='stu-b')return {data:null,error:new Error('Fixture failure')};}return {data:null,error:null};})}
  });
  const $=bindDollar(b);$('ts-date').value='2026-12-30';
  const rows=[rowFor('stu-a','late'),rowFor('stu-b','absent'),rowFor('stu-c','present')];
  $('ts-attendance-list').querySelectorAll=()=>rows;
  b.run(between(source('teacher-school.js'),'async function saveAttendance(','async function loadAssessments('));
  await b.context.saveAttendance();
  assert.deepEqual(log,['stu-a','stu-b','stu-c'],'all learners are attempted even after one row fails');
  assert.equal(rows[0].classList.contains('has-error'),false);
  assert.equal(rows[1].classList.contains('has-error'),true);
  assert.equal(rows[2].classList.contains('has-error'),false);
  assert.ok(rows[1].children.some(child=>child.className==='ts-att-error'),'failed row receives an inline error message');
  assert.match(messages[messages.length-1],/تم حفظ 2 حالة/);
  assert.match(messages[messages.length-1],/تعذر حفظ 1 حالة/);
});

test('partial score save keeps going, reports saved and failed rows, and restores failed input after reload',async()=>{
  const log=[],messages=[];
  const rowFor=(student,value,feedback)=>{const row=node();row.dataset.student=student;const scoreInput={value:String(value)},feedbackInput={value:feedback};row.inputs={scoreInput,feedbackInput};row.querySelector=sel=>sel==='.ts-score-value'?scoreInput:sel==='.ts-score-feedback'?feedbackInput:sel==='strong'?{textContent:student}:null;return row;};
  let loadCalls=0,openCalls=0;
  const rows=[rowFor('stu-a','15','جيد'),rowFor('stu-b','12','يحتاج دعماً'),rowFor('stu-c','','')];
  const b=browser({
    assignmentLoadRequest:1,
    isCurrentAssignment:()=>true,
    msg:(text)=>messages.push(text),
    loadAssessments:async()=>{loadCalls++;},
    openScores:async()=>{openCalls++;rows.forEach(row=>{row.inputs.scoreInput.value='';row.inputs.feedbackInput.value='';});},
    state:{assignment:{id:'assign-1',school_id:'s1',class_id:'c1'},activeAssessment:{id:'assess-1',teacher_assignment_id:'assign-1',school_id:'s1',class_id:'c1',max_score:20},user:{id:'teacher-1'}},
    client:{from:()=>query(operations=>{const upsert=operations.find(op=>op[0]==='upsert');if(upsert){log.push(upsert[1].student_id);if(upsert[1].student_id==='stu-b')return {data:null,error:new Error('Fixture failure')};}return {data:null,error:null};})}
  });
  const $=bindDollar(b);$('ts-score-rows').querySelectorAll=()=>rows;
  b.run(between(source('teacher-school.js'),'async function saveScores(','async function publish('));
  await b.context.saveScores();
  assert.deepEqual(log,['stu-a','stu-b'],'filled learners are attempted even after one row fails');
  assert.equal(loadCalls,1);
  assert.equal(openCalls,1);
  assert.equal(rows[0].classList.contains('has-error'),false);
  assert.equal(rows[1].classList.contains('has-error'),true);
  assert.ok(rows[1].children.some(child=>child.className==='ts-score-error'));
  assert.equal(rows[1].inputs.scoreInput.value,'12','failed score input is restored after reload');
  assert.equal(rows[1].inputs.feedbackInput.value,'يحتاج دعماً');
  assert.match(messages[messages.length-1],/تم حفظ 1 نقطة/);
  assert.match(messages[messages.length-1],/تعذر حفظ 1 نقطة/);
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

test('class resources edit metadata without breaking link and uploaded-file invariants',async()=>{
  const ops=[],messages=[];
  const link={id:'res-link',title:'رابط تعليمي',lesson_topic:'محور',description:'قديم',resource_type:'link',resource_url:'https://example.org/a',storage_path:null,file_name:null,file_size:null,mime_type:null,is_published:false};
  const file={id:'res-file',title:'ملف القسم',lesson_topic:'',description:'',resource_type:'document',resource_url:null,storage_path:'s1/assign-1/res-file/doc.pdf',file_name:'doc.pdf',file_size:120,mime_type:'application/pdf',is_published:true};
  const b=browser({
    state:{assignment:{id:'assign-1',school_id:'s1',class_id:'c1'},user:{id:'teacher-1'},resources:[link,file]},
    editingResourceId:null,
    assignmentLoadRequest:1,
    isCurrentAssignment:()=>true,
    msg:text=>messages.push(text),
    loadResources:async()=>{},
    client:{from:()=>query({data:null,error:null},ops)}
  });
  const $=bindDollar(b);
  $('ts-resource-form').scrollIntoView=()=>{};
  b.run(between(source('teacher-school.js'),'function editResource(','async function toggleResource('));

  b.context.editResource('res-file');
  assert.equal(b.context.editingResourceId,'res-file');
  assert.equal($('ts-resource-title').value,'ملف القسم');
  assert.equal($('ts-resource-url-wrap').hidden,true,'uploaded-file resources hide the link field');
  assert.equal($('ts-resource-file-wrap').hidden,false,'uploaded-file resources offer optional replacement');
  assert.equal($('ts-resource-file').disabled,false);
  assert.equal($('ts-resource-edit-hint').hidden,false);
  assert.equal($('ts-resource-submit').textContent,'تحديث المورد');
  assert.equal($('ts-resource-cancel').hidden,false);
  $('ts-resource-title').value='ملف محدث';$('ts-resource-topic').value='محور';$('ts-resource-description').value='وصف';$('ts-resource-type').value='document';
  await b.context.createResource({preventDefault(){}});
  const fileUpdate=ops.find(op=>op[0]==='update');
  assert.ok(fileUpdate&&fileUpdate[1].title==='ملف محدث');
  assert.equal(fileUpdate[1].resource_url,undefined,'file-backed resources must never receive a resource_url');
  assert.equal(fileUpdate[1].storage_path,undefined,'editing metadata must not rewrite the storage path');
  assert.equal(fileUpdate[1].created_by,undefined);
  assert.ok(ops.some(op=>op[0]==='eq'&&op[1]==='id'&&op[2]==='res-file'));
  assert.ok(ops.some(op=>op[0]==='eq'&&op[1]==='teacher_assignment_id'&&op[2]==='assign-1'));
  assert.equal(b.context.editingResourceId,null);
  assert.equal($('ts-resource-submit').textContent,'إضافة المورد');
  assert.equal($('ts-resource-url-wrap').hidden,false);
  assert.equal($('ts-resource-file-wrap').hidden,false);
  assert.equal($('ts-resource-file').disabled,false);
  assert.match(messages[messages.length-1],/تم تحديث بيانات المورد/);

  ops.length=0;
  b.context.editResource('res-link');
  assert.equal($('ts-resource-url-wrap').hidden,false);
  assert.equal($('ts-resource-url').value,'https://example.org/a');
  $('ts-resource-title').value='رابط محدث';$('ts-resource-url').value='https://example.org/b';
  await b.context.createResource({preventDefault(){}});
  const linkUpdate=ops.find(op=>op[0]==='update');
  assert.ok(linkUpdate&&linkUpdate[1].resource_url==='https://example.org/b');
  assert.equal(linkUpdate[1].storage_path,undefined);

  ops.length=0;
  b.context.editResource('res-link');
  $('ts-resource-title').value='رابط';$('ts-resource-url').value='http://insecure.example';
  await assert.rejects(()=>b.context.createResource({preventDefault(){}}),/HTTPS/);
  assert.equal(ops.length,0,'insecure links must be rejected before any write');

  b.context.editResource('missing-id');
  assert.equal(b.context.editingResourceId,'res-link');
  b.context.cancelResourceEdit();
  assert.equal(b.context.editingResourceId,null);
  assert.equal($('ts-resource-url-wrap').hidden,false);
  assert.equal($('ts-resource-file-wrap').hidden,false);
  assert.equal($('ts-resource-cancel').hidden,true);
});

test('uploaded class resource files can be replaced safely during editing',async()=>{
  const ops=[],messages=[],events=[],uploads=[],removes=[];
  const file={id:'res-file',title:'ملف القسم',lesson_topic:'',description:'',resource_type:'document',resource_url:null,storage_path:'s1/assign-1/res-file/doc.pdf',file_name:'doc.pdf',file_size:120,mime_type:'application/pdf',is_published:true};
  const replacement={name:'new-version.pdf',size:2048,type:'application/pdf'};
  const storage={from:()=>({
    upload:async(path,body,opts)=>{events.push('upload');uploads.push({path,body,opts});return {error:null};},
    remove:async(paths)=>{events.push('remove');removes.push(paths);return {error:null};}
  })};
  const b=browser({
    state:{assignment:{id:'assign-1',school_id:'s1',class_id:'c1'},user:{id:'teacher-1'},resources:[file]},
    editingResourceId:null,
    assignmentLoadRequest:1,
    isCurrentAssignment:()=>true,
    msg:(text,error)=>messages.push({text,error:Boolean(error)}),
    loadResources:async()=>{},
    client:{storage,from:()=>query(operations=>{if(operations.some(op=>op[0]==='update'))events.push('update');return {data:null,error:null};},ops)}
  });
  const $=bindDollar(b);
  $('ts-resource-form').scrollIntoView=()=>{};
  const js=source('teacher-school.js');
  b.run(between(js,'const RESOURCE_BUCKET=','async function loadResources('));
  b.run(between(js,'function editResource(','async function toggleResource('));
  b.context.editResource('res-file');
  assert.equal($('ts-resource-file-wrap').hidden,false);
  assert.equal($('ts-resource-file').disabled,false);
  $('ts-resource-title').value='ملف مستبدل';$('ts-resource-topic').value='محور';$('ts-resource-description').value='وصف';$('ts-resource-type').value='document';
  $('ts-resource-file').files=[replacement];
  await b.context.createResource({preventDefault(){}});
  assert.equal(uploads.length,1);
  assert.match(uploads[0].path,/^s1\/assign-1\/res-file\/[0-9a-f-]{36}-new-version\.pdf$/);
  assert.equal(uploads[0].body,replacement);
  assert.equal(uploads[0].opts.contentType,'application/pdf');
  assert.equal(uploads[0].opts.upsert,false);
  assert.deepEqual(events,['upload','update','remove'],'new file uploads first, row updates second, old file is removed last');
  const fileUpdate=ops.find(op=>op[0]==='update');
  assert.ok(fileUpdate&&fileUpdate[1].title==='ملف مستبدل');
  assert.equal(fileUpdate[1].storage_path,uploads[0].path);
  assert.equal(fileUpdate[1].file_name,'new-version.pdf');
  assert.equal(fileUpdate[1].file_size,2048);
  assert.equal(fileUpdate[1].mime_type,'application/pdf');
  assert.equal(fileUpdate[1].resource_url,undefined);
  assert.equal(fileUpdate[1].created_by,undefined);
  assert.ok(ops.some(op=>op[0]==='eq'&&op[1]==='id'&&op[2]==='res-file'));
  assert.ok(ops.some(op=>op[0]==='eq'&&op[1]==='teacher_assignment_id'&&op[2]==='assign-1'));
  assert.deepEqual(removes.map(paths=>Array.from(paths)),[['s1/assign-1/res-file/doc.pdf']]);
  assert.equal(b.context.editingResourceId,null);
  assert.equal($('ts-resource-file-wrap').hidden,false);
  assert.equal($('ts-resource-file').disabled,false);
  assert.equal(messages[messages.length-1].error,false);
  assert.match(messages[messages.length-1].text,/تم استبدال ملف المورد/);
});

test('replacement file validation and failed updates never leave orphaned or rewritten resources',async()=>{
  const makeBrowser=(updateError=null,staleAfterUpload=false)=>{
    const ops=[],messages=[],uploads=[],removes=[];
    const file={id:'res-file',title:'ملف القسم',lesson_topic:'',description:'',resource_type:'document',resource_url:null,storage_path:'s1/assign-1/res-file/doc.pdf',file_name:'doc.pdf',file_size:120,mime_type:'application/pdf',is_published:true};
    let current=true;
    const storage={from:()=>({
      upload:async(path,body,opts)=>{uploads.push({path,body,opts});if(staleAfterUpload)current=false;return {error:null};},
      remove:async(paths)=>{removes.push(paths);return {error:null};}
    })};
    const b=browser({
      state:{assignment:{id:'assign-1',school_id:'s1',class_id:'c1'},user:{id:'teacher-1'},resources:[file]},
      editingResourceId:null,
      assignmentLoadRequest:1,
      isCurrentAssignment:()=>current,
      msg:(text,error)=>messages.push({text,error:Boolean(error)}),
      loadResources:async()=>{},
      client:{storage,from:()=>query({data:null,error:updateError},ops)}
    });
    const $=bindDollar(b);
    $('ts-resource-form').scrollIntoView=()=>{};
    const js=source('teacher-school.js');
    b.run(between(js,'const RESOURCE_BUCKET=','async function loadResources('));
    b.run(between(js,'function editResource(','async function toggleResource('));
    b.context.editResource('res-file');
    $('ts-resource-title').value='ملف مستبدل';$('ts-resource-topic').value='محور';$('ts-resource-description').value='وصف';$('ts-resource-type').value='document';
    return {b,$,ops,messages,uploads,removes};
  };

  const invalid=makeBrowser();
  invalid.$('ts-resource-file').files=[{name:'payload.exe',size:100,type:'application/x-msdownload'}];
  await assert.rejects(()=>invalid.b.context.createResource({preventDefault(){}}),/نوع الملف الجديد غير مدعوم/);
  assert.equal(invalid.ops.length,0);
  assert.equal(invalid.uploads.length,0);
  assert.equal(invalid.removes.length,0);
  assert.equal(invalid.b.context.editingResourceId,'res-file');
  invalid.$('ts-resource-file').files=[{name:'empty.pdf',size:0,type:'application/pdf'}];
  await assert.rejects(()=>invalid.b.context.createResource({preventDefault(){}}),/الملف الجديد فارغ/);
  assert.equal(invalid.uploads.length,0);

  const failed=makeBrowser(new Error('Fixture update failure'));
  const replacement={name:'new.pdf',size:512,type:'application/pdf'};
  failed.$('ts-resource-file').files=[replacement];
  await assert.rejects(()=>failed.b.context.createResource({preventDefault(){}}),/Fixture update failure/);
  assert.equal(failed.uploads.length,1);
  assert.equal(failed.removes.length,1,'new upload is cleaned up when the row update fails');
  assert.deepEqual(failed.removes.map(paths=>Array.from(paths)),[[failed.uploads[0].path]]);
  assert.notEqual(failed.removes[0][0],'s1/assign-1/res-file/doc.pdf','old file must remain available after a failed replacement');
  assert.equal(failed.b.context.editingResourceId,'res-file');
  assert.equal(failed.messages.some(m=>/تم استبدال ملف المورد/.test(m.text)),false);

  const stale=makeBrowser(null,true);
  stale.$('ts-resource-file').files=[replacement];
  await assert.rejects(()=>stale.b.context.createResource({preventDefault(){}}),/تغير الحساب أو القسم أثناء رفع الملف الجديد/);
  assert.equal(stale.uploads.length,1);
  assert.equal(stale.ops.length,0,'stale session update must not write to the database');
  assert.equal(stale.removes.length,1,'stale upload is cleaned up without touching the old file');
  assert.deepEqual(stale.removes.map(paths=>Array.from(paths)),[[stale.uploads[0].path]]);
});

test('workspace markup exposes class resource edit controls',()=>{
  const html=source('teacher-school.html'),js=source('teacher-school.js');
  for(const id of ['ts-resource-url-wrap','ts-resource-file-wrap','ts-resource-edit-hint','ts-resource-submit','ts-resource-cancel'])assert.ok(html.includes('id="'+id+'"'),id);
  for(const marker of ['data-resource-edit','function editResource','function cancelResourceEdit','cancelResourceEdit()'])assert.ok(js.includes(marker),marker);
});
