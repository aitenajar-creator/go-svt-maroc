const test=require('node:test');
const assert=require('node:assert/strict');
const {source,between,browser}=require('./helpers.cjs');

test('classroom panel is rebuilt when the signed-in account changes or signs out',()=>{
 const js=source('teacher-classroom.js');
 let existing=null,inserts=0,removes=0;const loaded=[];
 const root={
  querySelector:selector=>selector==='#gs-classroom'?existing:null,
  insertAdjacentHTML:(position,html)=>{
   inserts++;
   const panel={html,isConnected:true,remove(){removes++;if(existing===panel)existing=null;}};
   existing=panel;
  }
 };
 let account={ready:true,user:{id:'teacher-a'},profile:{id:'teacher-a',role:'teacher'}};
 const b=browser();
 b.context.recordLoad=profile=>loaded.push(profile);
 b.context.document.getElementById=id=>id==='student-space-content'?root:null;
 b.context.window.StudentAccount={
  isReady:()=>account.ready,
  isLoggedIn:()=>!!account.user,
  getProfile:()=>account.profile,
  getUser:()=>account.user
 };
 b.run(`const rootId='student-space-content';const styles=()=>{};const panelShell=role=>'<section id="gs-classroom" class="gs-cl-'+role+'-view"></section>';const esc=value=>String(value);const tr=(arabic)=>arabic;const load=profile=>{recordLoad(profile);return Promise.resolve();};let mountedFor=null;\n`+
  between(js,'  function mount() {','  async function load(profile)')+'\nglobalThis.mountPanel=mount;');
 b.context.mountPanel();
 assert.equal(inserts,1);assert.equal(loaded.length,1);assert.equal(loaded[0].role,'teacher');
 assert.match(existing.html,/gs-cl-teacher-view/);
 b.context.mountPanel();
 assert.equal(inserts,1);assert.equal(loaded.length,1);
 account={ready:true,user:{id:'student-b'},profile:{id:'student-b',role:'student'}};
 b.context.mountPanel();
 assert.equal(removes,1);assert.equal(inserts,2);assert.equal(loaded.length,2);assert.equal(loaded[1].role,'student');
 assert.match(existing.html,/gs-cl-student-view/);
 account={ready:true,user:null,profile:null};
 b.context.mountPanel();
 assert.equal(removes,2);assert.equal(inserts,2);assert.equal(existing,null);
 account={ready:true,user:{id:'admin-c'},profile:{id:'admin-c',role:'admin'}};
 b.context.mountPanel();
 assert.equal(inserts,3);assert.equal(loaded.length,3);assert.match(existing.html,/gs-cl-admin-view/);
 account={ready:true,user:{id:'admin-c'},profile:{id:'admin-c',role:'unknown'}};
 b.context.mountPanel();
 assert.equal(removes,3);assert.equal(inserts,3);assert.equal(existing,null);
});

test('auth changes detach the previous classroom panel and refresh cache key is current',()=>{
 const js=source('teacher-classroom.js'),html=source('index.html');
 assert.match(js,/gosvt:auth-changed',\(\)=>\{mountedFor=null;const panel=document\.querySelector\('#gs-classroom'\);if\(panel\)panel\.remove\(\);setTimeout\(mount,0\);\}\)/);
 assert.match(html,/teacher-classroom\.js\?v=20261230-classroom-resource-edit-v1/);
});
