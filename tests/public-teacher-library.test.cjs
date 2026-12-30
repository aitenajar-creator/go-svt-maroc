const test=require('node:test');
const assert=require('node:assert/strict');
const {source,browser,node,flush}=require('./helpers.cjs');

const IDS=['status','q','category','level','stream','language','school-year','sort','resources','pagination','page-prev','page-info','page-next'];

function makeHarness(makeBuilder){
  const b=browser({
    GoSVTTeacherSupabaseConfig:{url:'https://fixture.supabase.co',publishableKey:'anon-key'},
    supabase:{createClient:()=>({from:()=>{assert.ok(makeBuilder);return makeBuilder();},functions:{invoke:async()=>({data:{signedUrl:'https://example.invalid/file'},error:null})}})},
    open:()=>null
  });
  const nodes={};
  for(const id of IDS){
    const n=node();
    n.value=id==='sort'?'newest':'';
    n.scrollIntoView=()=>{};
    nodes[id]=n;
    b.nodes.set(id,n);
  }
  b.context.document.getElementById=id=>b.nodes.get(id)||null;
  return {b,nodes};
}

function makeBuilderRecorder(calls,resolveResult){
  return ()=>{
    const ops=[];
    const builder={};
    for(const method of ['select','eq','or','order','range'])builder[method]=(...args)=>{ops.push([method,...args]);return builder;};
    builder.then=(yes,no)=>Promise.resolve().then(()=>resolveResult(calls.length)).then(yes,no);
    calls.push(ops);
    return builder;
  };
}

test('public library pages server results instead of loading a fixed batch of 500',async()=>{
  const calls=[];
  const rows=Array.from({length:2},(_,i)=>({id:'r'+(i+1),title:'مورد '+(i+1),description:'',category:'lesson',school_level:'2bac',school_stream:'svt',language:'ar',school_year:'2025-2026',chapter:'',theme:'',file_name:'a.pdf',mime_type:'application/pdf',size_bytes:10,public_object_path:'p/'+i,published_at:'2026-12-01T00:00:00Z'}));
  const {b,nodes}=makeHarness(makeBuilderRecorder(calls,()=>({data:rows,count:30,error:null})));
  b.run(source('teacher-public-library.js'));
  await flush();
  const ops=calls[0];
  const select=ops.find(op=>op[0]==='select');
  assert.equal(select[2].count,'exact');
  assert.ok(ops.some(op=>op[0]==='order'&&op[1]==='published_at'&&op[2].ascending===false));
  assert.ok(ops.some(op=>op[0]==='range'&&op[1]===0&&op[2]===11));
  assert.ok(!ops.some(op=>op[0]==='limit'),'no fixed 500-row limit');
  assert.match(nodes.resources.innerHTML,/مورد 1/);
  assert.match(nodes.resources.innerHTML,/2025-2026/);
  assert.equal(nodes.pagination.hidden,false);
  assert.equal(nodes['page-info'].textContent,'الصفحة 1 من 3');
  assert.equal(nodes['page-prev'].disabled,true);
  assert.equal(nodes['page-next'].disabled,false);
  assert.match(nodes.status.textContent,/2 من أصل 30/);
});

test('filters, school year, search sanitization and sort are sent to the server and reset page',async()=>{
  const calls=[];
  const makeBuilder=makeBuilderRecorder(calls,index=>({
    data:index===0?Array.from({length:12},(_,i)=>({id:'r'+i,title:'مورد',category:'lesson',mime_type:'application/pdf'})):[],
    count:30,
    error:null
  }));
  const {b,nodes}=makeHarness(makeBuilder);
  b.run(source('teacher-public-library.js'));
  await flush();
  assert.equal(calls.length,1);
  assert.ok(calls[0].some(op=>op[0]==='range'&&op[1]===0&&op[2]===11));

  nodes['page-next'].handlers.click();
  await flush();
  assert.equal(calls.length,2);
  assert.ok(calls[1].some(op=>op[0]==='range'&&op[1]===12&&op[2]===23),'next page requests a new range');

  nodes.q.value='  مناعة, (تجربة) "خلية" ';
  nodes.q.handlers.input();
  await new Promise(resolve=>setTimeout(resolve,320));
  assert.equal(calls.length,3);
  const last=calls[2];
  assert.ok(last.some(op=>op[0]==='range'&&op[1]===0&&op[2]===11),'search resets to first page');
  const orOp=last.find(op=>op[0]==='or');
  assert.ok(orOp,'search uses a server-side or filter');
  assert.ok(orOp[1].includes('title.ilike.%مناعة تجربة خلية%'));
  assert.ok(!orOp[1].includes('"')&&!orOp[1].includes('(')&&!orOp[1].includes(')'),'search sanitization removes PostgREST filter syntax');

  nodes.category.value='worksheet';
  nodes['school-year'].value='2025-2026';
  nodes.sort.value='title';
  nodes['school-year'].handlers.change();
  await flush();
  const filtered=calls[calls.length-1];
  assert.ok(filtered.some(op=>op[0]==='eq'&&op[1]==='category'&&op[2]==='worksheet'));
  assert.ok(filtered.some(op=>op[0]==='eq'&&op[1]==='school_year'&&op[2]==='2025-2026'));
  assert.ok(filtered.some(op=>op[0]==='order'&&op[1]==='title'&&op[2].ascending===true));
  assert.ok(filtered.some(op=>op[0]==='range'&&op[1]===0&&op[2]===11));
});

test('stale public library responses cannot overwrite a newer filtered page',async()=>{
  const deferred=[];
  const {b,nodes}=makeHarness(()=>{
    const builder={};
    for(const method of ['select','eq','or','order','range'])builder[method]=()=>builder;
    const promise=new Promise(resolve=>deferred.push(resolve));
    builder.then=(yes,no)=>promise.then(yes,no);
    return builder;
  });
  b.run(source('teacher-public-library.js'));
  assert.equal(deferred.length,1,'initial load started');
  nodes.category.value='exam';
  nodes.category.handlers.change();
  assert.equal(deferred.length,2,'filtered load started');
  deferred[1]({data:[{id:'new',title:'نتيجة جديدة',category:'exam',mime_type:'application/pdf'}],count:1,error:null});
  await flush();
  assert.match(nodes.resources.innerHTML,/نتيجة جديدة/);
  deferred[0]({data:[{id:'old',title:'نتيجة قديمة',category:'lesson',mime_type:'application/pdf'}],count:5,error:null});
  await flush();
  assert.match(nodes.resources.innerHTML,/نتيجة جديدة/);
  assert.doesNotMatch(nodes.resources.innerHTML,/نتيجة قديمة/);
  assert.match(nodes.status.textContent,/1 من أصل 1/);
});

test('public library page exposes year filter, sort and pagination controls',()=>{
  const html=source('teacher-public-library.html');
  for(const id of ['school-year','sort','pagination','page-prev','page-info','page-next'])assert.ok(html.includes('id="'+id+'"'),id);
  assert.ok(html.includes('teacher-public-library.js?v=20261230-public-library-paging-v1'));
  for(const year of ['2026-2027','2025-2026','2024-2025'])assert.ok(html.includes('value="'+year+'"'),year);
  const js=source('teacher-public-library.js');
  assert.match(js,/count:'exact'/);
  assert.match(js,/\.range\(/);
  assert.match(js,/safeSearch/);
  assert.doesNotMatch(js,/\.limit\(500\)/);
});
