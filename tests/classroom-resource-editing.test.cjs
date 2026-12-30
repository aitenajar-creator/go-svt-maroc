const test=require('node:test');
const assert=require('node:assert/strict');
const {source,between,browser,node,query}=require('./helpers.cjs');

async function mountFixture({resources,updateError=null,missingRow=false,staleAfterUpload=false}={}){
  let current=true,updateCalls=0;
  const events=[],uploads=[],removes=[],operations=[];
  const client={
    from(table){
      const ops=[];operations.push({table,ops});
      return query(operation=>{
        if(table==='tutoring_course_resources'&&operation.some(op=>op[0]==='update')){
          updateCalls++;events.push('update');
          if(updateError)return {data:null,error:updateError};
          if(missingRow)return {data:null,error:null};
          const id=(operation.find(op=>op[0]==='eq'&&op[1]==='id')||[])[2];
          return {data:{id},error:null};
        }
        if(table==='tutoring_course_resources')return {data:resources.map(r=>({...r})),error:null};
        return {data:null,error:null};
      },ops);
    }
  };
  const storage={
    from:bucket=>({
      upload:async(path,body,opts)=>{events.push('upload');uploads.push({bucket,path,body,opts});if(staleAfterUpload)current=false;return {error:null};},
      remove:async(paths)=>{events.push('remove');removes.push(Array.from(paths));return {error:null};}
    })
  };
  const b=browser({
    client:{...client,storage},
    tr:(arabic)=>arabic,
    sessionIsCurrent:()=>current,
    confirmAction:async()=>false
  });
  b.context.document.documentElement.lang='ar';
  b.context.document.documentElement.dir='rtl';
  b.context.document.createTextNode=text=>({textContent:text});
  const created=[];
  b.context.document.createElement=tag=>{const element=node();element.tag=tag;created.push(element);return element;};
  const card=node(),panel=node(),course={id:'course-1'},user={id:'teacher-1'};
  const js=source('teacher-classroom.js');
  b.run(between(js,'  async function mountTutoringCourseResources(course,card,user,panel){','  async function refreshSessions(courseId,host,user){'));
  await b.context.mountTutoringCourseResources(course,card,user,panel);
  const form=created.find(el=>el.tag==='form');
  const title=created.find(el=>el.tag==='input'&&el.required===true&&el.maxLength===160);
  const description=created.find(el=>el.tag==='textarea');
  const type=created.find(el=>el.tag==='select');
  const file=created.find(el=>el.tag==='input'&&el.type==='file');
  const link=created.find(el=>el.tag==='input'&&el.type==='url');
  const publish=created.find(el=>el.tag==='input'&&el.type==='checkbox');
  const submit=created.find(el=>el.tag==='button'&&el.type==='submit');
  const cancelEdit=created.find(el=>el.tag==='button'&&el.type==='button'&&el.textContent==='إلغاء التعديل');
  const editHint=created.find(el=>el.tag==='p'&&el.className==='gs-cl-muted'&&el.hidden===true)||created.find(el=>el.tag==='p'&&el.className==='gs-cl-muted');
  const feedback=created.find(el=>el.tag==='p'&&el.getAttribute('role')==='status');
  const list=created.find(el=>el.tag==='div'&&el.className==='gs-cl-list');
  const rowFor=resourceTitle=>list.children.find(row=>row.children[0]&&row.children[0].textContent===resourceTitle);
  const editFor=resourceTitle=>rowFor(resourceTitle).children[3].children[2];
  const formSubmit=()=>form.handlers.submit({preventDefault(){}});
  return {b,title,description,type,file,link,publish,submit,cancelEdit,editHint,feedback,list,rowFor,editFor,formSubmit,events,uploads,removes,operations,get updateCalls(){return updateCalls;},setCurrent:value=>{current=value;}};
}

const fileResource={
  id:'res-file',course_id:'course-1',title:'ملف الدرس',description:'قديم',resource_type:'file',
  file_path:'course-1/res-file/old.pdf',file_name:'old.pdf',external_url:null,is_published:true,created_at:'2026-12-01T00:00:00Z'
};
const linkResource={
  id:'res-link',course_id:'course-1',title:'رابط الدرس',description:'وصف',resource_type:'link',
  file_path:null,file_name:null,external_url:'https://old.example/lesson',is_published:true,created_at:'2026-12-02T00:00:00Z'
};

test('teacher course resource edit validates and saves metadata without touching its file',async()=>{
  const fx=await mountFixture({resources:[fileResource]});
  fx.editFor('ملف الدرس').click();
  assert.equal(fx.type.disabled,true);
  assert.equal(fx.editHint.hidden,false);
  assert.equal(fx.cancelEdit.hidden,false);
  assert.equal(fx.submit.textContent,'حفظ التعديل');
  fx.title.value='ملف محدث';fx.description.value='وصف محدث';fx.publish.checked=false;
  await fx.formSubmit();
  assert.equal(fx.uploads.length,0);
  assert.equal(fx.removes.length,0);
  const update=fx.operations.find(entry=>entry.ops.some(op=>op[0]==='update'));
  const set=update.ops.find(op=>op[0]==='update')[1];
  assert.equal(set.title,'ملف محدث');
  assert.equal(set.description,'وصف محدث');
  assert.equal(set.is_published,false);
  assert.equal(set.file_path,undefined,'metadata-only edit must preserve the existing storage path');
  assert.equal(set.file_name,undefined);
  assert.ok(update.ops.some(op=>op[0]==='eq'&&op[1]==='id'&&op[2]==='res-file'));
  assert.ok(update.ops.some(op=>op[0]==='eq'&&op[1]==='course_id'&&op[2]==='course-1'));
  assert.equal(fx.editHint.hidden,true);
  assert.equal(fx.submit.textContent,'إضافة المورد');
  assert.match(fx.feedback.textContent,/تم تحديث المورد بنجاح/);
});

test('teacher course resource edit replaces an uploaded file after upload and row update',async()=>{
  const fx=await mountFixture({resources:[fileResource]});
  fx.editFor('ملف الدرس').click();
  fx.title.value='نسخة جديدة';fx.description.value='محدث';fx.publish.checked=true;
  fx.file.files=[{name:'new version.pdf',type:'application/pdf',size:2048}];
  await fx.formSubmit();
  assert.deepEqual(fx.events,['upload','update','remove'],'new file uploads first, row updates second, old file is removed last');
  assert.match(fx.uploads[0].path,/^course-1\/res-file\/[0-9a-f-]{36}-new-version\.pdf$/);
  assert.equal(fx.uploads[0].opts.contentType,'application/pdf');
  assert.equal(fx.uploads[0].opts.upsert,false);
  const update=fx.operations.find(entry=>entry.ops.some(op=>op[0]==='update'));
  const set=update.ops.find(op=>op[0]==='update')[1];
  assert.equal(set.title,'نسخة جديدة');
  assert.equal(set.file_path,fx.uploads[0].path);
  assert.equal(set.file_name,'new version.pdf');
  assert.equal(set.file_size_bytes,2048);
  assert.equal(set.mime_type,'application/pdf');
  assert.equal(set.created_by,undefined);
  assert.ok(update.ops.some(op=>op[0]==='eq'&&op[1]==='file_path'&&op[2]==='course-1/res-file/old.pdf'),'replacement is scoped to the previously observed file path');
  assert.deepEqual(fx.removes,[['course-1/res-file/old.pdf']]);
  assert.equal(fx.editHint.hidden,true);
  assert.equal(fx.type.disabled,false);
});

test('teacher course link resource edit validates HTTPS and saves the new URL',async()=>{
  const fx=await mountFixture({resources:[linkResource]});
  fx.editFor('رابط الدرس').click();
  assert.equal(fx.link.value,'https://old.example/lesson');
  fx.title.value='رابط محدث';fx.link.value='http://insecure.example/x';
  await fx.formSubmit();
  assert.equal(fx.updateCalls,0,'insecure links must be rejected before any write');
  assert.match(fx.feedback.textContent,/https:\/\//);
  fx.link.value='https://new.example/lesson?x=1';
  await fx.formSubmit();
  const update=fx.operations.find(entry=>entry.ops.some(op=>op[0]==='update'));
  const set=update.ops.find(op=>op[0]==='update')[1];
  assert.equal(set.external_url,'https://new.example/lesson?x=1');
  assert.equal(set.file_path,undefined);
  assert.equal(fx.uploads.length,0);
  assert.equal(fx.removes.length,0);
});

test('failed or stale teacher course resource replacements clean up new uploads without touching current files',async()=>{
  const failed=await mountFixture({resources:[fileResource],updateError:new Error('Fixture update failure')});
  failed.editFor('ملف الدرس').click();
  failed.file.files=[{name:'new.pdf',type:'application/pdf',size:512}];
  await failed.formSubmit();
  assert.equal(failed.uploads.length,1);
  assert.equal(failed.removes.length,1);
  assert.deepEqual(failed.removes,[[failed.uploads[0].path]],'new upload is cleaned up when the row update fails');
  assert.notEqual(failed.removes[0][0],'course-1/res-file/old.pdf');
  assert.match(failed.feedback.textContent,/Fixture update failure/);
  assert.equal(failed.editHint.hidden,false,'edit state stays active for retry after a failed update');

  const missing=await mountFixture({resources:[fileResource],missingRow:true});
  missing.editFor('ملف الدرس').click();
  missing.file.files=[{name:'new.pdf',type:'application/pdf',size:512}];
  await missing.formSubmit();
  assert.equal(missing.uploads.length,1);
  assert.equal(missing.removes.length,1);
  assert.deepEqual(missing.removes,[[missing.uploads[0].path]],'missing or concurrently changed row removes the new upload');
  assert.match(missing.feedback.textContent,/لم يتم العثور على المورد/);

  const stale=await mountFixture({resources:[fileResource],staleAfterUpload:true});
  stale.editFor('ملف الدرس').click();
  stale.file.files=[{name:'new.pdf',type:'application/pdf',size:512}];
  await stale.formSubmit();
  assert.equal(stale.uploads.length,1);
  assert.equal(stale.removes.length,1);
  assert.deepEqual(stale.removes,[[stale.uploads[0].path]]);
  assert.equal(stale.updateCalls,0,'stale session must not update the database');
  assert.equal(stale.removes[0][0],stale.uploads[0].path);
});

test('teacher course resource edit exposes cancel and preserve existing add action',async()=>{
  const fx=await mountFixture({resources:[fileResource,linkResource]});
  assert.equal(fx.list.children.length,2);
  assert.equal(fx.submit.textContent,'إضافة المورد');
  assert.equal(fx.cancelEdit.hidden,true);
  fx.editFor('ملف الدرس').click();
  assert.equal(fx.title.value,'ملف الدرس');
  assert.equal(fx.file.value,'');
  fx.cancelEdit.click();
  assert.equal(fx.editHint.hidden,true);
  assert.equal(fx.cancelEdit.hidden,true);
  assert.equal(fx.type.disabled,false);
  assert.equal(fx.submit.textContent,'إضافة المورد');
});
