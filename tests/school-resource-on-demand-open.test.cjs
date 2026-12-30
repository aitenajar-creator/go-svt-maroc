const test=require('node:test');
const assert=require('node:assert/strict');
const {source,between,browser}=require('./helpers.cjs');

function makeTab(){
  return {closed:false,opener:null,document:{title:''},location:{replace(url){this.url=url;}},close(){this.closed=true;}};
}

test('teacher portal signs class resource files only when opening them',async()=>{
  const calls=[],tabs=[];
  let current=true;
  const b=browser({
    RESOURCE_BUCKET:'school-class-resources',
    assignmentLoadRequest:1,
    isCurrentAssignment:()=>current,
    state:{assignment:{id:'assign-1',school_id:'s1',class_id:'c1'},user:{id:'teacher-1'},resources:[{id:'res-1',storage_path:'s1/assign-1/res-1/doc.pdf'}]},
    client:{storage:{from:bucket=>({createSignedUrl:async(path,ttl)=>{calls.push({bucket,path,ttl});return {data:{signedUrl:'https://signed.invalid/'+calls.length},error:null};}})}},
    open:()=>{const tab=makeTab();tabs.push(tab);return tab;}
  });
  const js=source('teacher-school.js');
  b.run(between(js,'function openResourceTab(){','function editResource('));
  await b.context.openResourceFile('res-1');
  assert.deepEqual(calls,[{bucket:'school-class-resources',path:'s1/assign-1/res-1/doc.pdf',ttl:600}]);
  assert.equal(tabs.length,1);
  assert.equal(tabs[0].opener,null,'new tab is detached from the opener before the signed link is revealed');
  assert.equal(tabs[0].location.url,'https://signed.invalid/1');
  await b.context.openResourceFile('res-1');
  assert.equal(calls.length,2,'each click obtains a fresh signed link');
  assert.equal(tabs[1].location.url,'https://signed.invalid/2');
});

test('student portal signs class resource files only when opening them',async()=>{
  const calls=[],tabs=[];
  const b=browser({
    RESOURCE_BUCKET:'school-class-resources',
    state:{user:{id:'student-1'},activeClass:{id:'c1',school_id:'s1'},resources:[{id:'res-1',storage_path:'s1/c1/res-1/doc.pdf'}]},
    client:{storage:{from:bucket=>({createSignedUrl:async(path,ttl)=>{calls.push({bucket,path,ttl});return {data:{signedUrl:'https://signed.invalid/student'},error:null};}})}},
    open:()=>{const tab=makeTab();tabs.push(tab);return tab;}
  });
  const js=source('school-student.js');
  b.run(between(js,'function openResourceTab(){','async function loadClassResources(){'));
  await b.context.openResourceFile('res-1');
  assert.deepEqual(calls,[{bucket:'school-class-resources',path:'s1/c1/res-1/doc.pdf',ttl:600}]);
  assert.equal(tabs.length,1);
  assert.equal(tabs[0].opener,null);
  assert.equal(tabs[0].location.url,'https://signed.invalid/student');
});

test('resource opening handles blocked popups, signing failures, and stale sessions safely',async()=>{
  const make=(portal,{blocked=false,signError=null,stale=false}={})=>{
    const tabs=[],calls=[];
    let current=!stale;
    const shared={
      RESOURCE_BUCKET:'school-class-resources',
      assignmentLoadRequest:1,
      isCurrentAssignment:()=>current,
      state:{user:{id:'user-1'},assignment:{id:'assign-1',school_id:'s1',class_id:'c1'},activeClass:{id:'c1',school_id:'s1'},resources:[{id:'res-1',storage_path:'s1/c1/res-1/doc.pdf'}]},
      client:{storage:{from:()=>({createSignedUrl:async(path,ttl)=>{calls.push({path,ttl});if(signError)return {data:null,error:signError};if(stale){if(portal==='teacher')current=false;else shared.state.user={id:'user-2'};}return {data:{signedUrl:'https://signed.invalid/file'},error:null};}})}},
      open:()=>{if(blocked)return null;const tab=makeTab();tabs.push(tab);return tab;}
    };
    const b=browser(shared);
    const js=source(portal==='teacher'?'teacher-school.js':'school-student.js');
    b.run(portal==='teacher'
      ?between(js,'function openResourceTab(){','function editResource(')
      :between(js,'function openResourceTab(){','async function loadClassResources(){'));
    return {b,tabs,calls};
  };

  for(const portal of ['teacher','student']){
    const blocked=make(portal,{blocked:true});
    await assert.rejects(()=>blocked.b.context.openResourceFile('res-1'),/تعذر فتح نافذة جديدة/);
    assert.equal(blocked.calls.length,0,'no signing request is sent when the browser blocks the tab');

    const failed=make(portal,{signError:new Error('Fixture signing failure')});
    await assert.rejects(()=>failed.b.context.openResourceFile('res-1'),/Fixture signing failure/);
    assert.equal(failed.tabs.length,1);
    assert.equal(failed.tabs[0].closed,true,'blank tab is closed when signing fails');
    assert.equal(failed.tabs[0].location.url,undefined);

    const stale=make(portal,{stale:true});
    await assert.rejects(()=>stale.b.context.openResourceFile('res-1'),/تغير الحساب أو القسم قبل تجهيز الملف/);
    assert.equal(stale.tabs.length,1);
    assert.equal(stale.tabs[0].closed,true,'stale session closes the blank tab without revealing the link');
    assert.equal(stale.tabs[0].location.url,undefined);
  }
});

test('virtual school resource lists no longer batch presign files during loads',()=>{
  const teacher=source('teacher-school.js'),student=source('school-student.js');
  const teacherLoad=between(teacher,'async function loadResources(','function openResourceTab(){');
  assert.doesNotMatch(teacherLoad,/createSignedUrl/);
  assert.match(teacherLoad,/const resources=data\|\|\[\]/);
  const studentLoad=between(student,'async function loadClassResources(){','function renderSchedule(){');
  assert.doesNotMatch(studentLoad,/createSignedUrl/);
  assert.match(studentLoad,/state\.resources=data\|\|\[\]/);
  const teacherOpen=between(teacher,'function openResourceTab(){','function editResource(');
  const studentOpen=between(student,'function openResourceTab(){','async function loadClassResources(){');
  for(const opener of [teacherOpen,studentOpen]){
    assert.match(opener,/createSignedUrl\(r\.storage_path,600\)/);
    assert.match(opener,/tab\.location\.replace\(signed\.signedUrl\)/);
    assert.match(opener,/try\{tab\.close\(\);\}catch\(_\)\{\}/);
  }
});
