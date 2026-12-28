const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const D=require('../student-platform-domain.js');

function query(rows){
  const builder={};
  for(const method of ['select','eq','in','is','not','gte','order','range','upsert','insert','update','delete']){
    builder[method]=()=>builder;
  }
  builder.then=(resolve,reject)=>Promise.resolve({data:rows,count:rows.length,error:null}).then(resolve,reject);
  builder.maybeSingle=()=>Promise.resolve({data:rows[0]||null,error:null});
  return builder;
}

test('cloud uploads exclude teacher and unclassified resources before generating public URLs',async()=>{
  const profile=D.profile({id:'cloud-audience-student',role:'student',study_level:'2BAC',study_track:'2BACSVT'});
  const uploads=['cours','fiches','documents','ressources','divers','resumes'].map((category,index)=>({
    id:'upload-'+index,title:'Fixture '+category,category,language:'arabe',study_level:'2BAC',
    study_track:'2BACSVT',file_name:category+'.pdf',storage_path:'fixtures/'+category+'.pdf',size_bytes:100
  }));
  const rows={
    learning_resources:[],
    learning_assessments:[],
    private_student_lessons:[],
    site_content_items:uploads,
    student_favorites:[],
    student_learning_events:[],
    learning_attempts:[]
  };
  const client={
    auth:{getUser:async()=>({data:{user:{id:profile.id}},error:null})},
    storage:{from:()=>({getPublicUrl:(name,options)=>({data:{publicUrl:'https://storage.example.invalid/'+name+(options?'?download=1':'')}})})},
    from:table=>query(rows[table]||[])
  };
  const data=new Map();
  const context={
    GoSVTPlatformDomain:D,
    supabaseClient:client,
    StudentAccount:{getUser:()=>({id:profile.id})},
    GoSVTPlatformPreview:false,
    location:{origin:'https://gosvtmaroc.test'},
    URL,URLSearchParams,Promise,Date,Map,Set,setTimeout,clearTimeout,CustomEvent:class{constructor(type,options){this.type=type;this.detail=options?.detail;}},
    document:{dispatchEvent(){}},
    localStorage:{getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,String(value))},
    fetch:async()=>({ok:true,json:async()=>({resources:[]})}),
    console
  };
  context.window=context;
  vm.createContext(context);
  const fs=require('node:fs');
  const path=require('node:path');
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','student-platform-store.js'),'utf8'),context);
  const store=context.GoSVTPlatformStore.create(profile);
  await store.load();
  const visible=store.state.resources.filter(item=>item.source==='uploaded');
  assert.deepEqual(Array.from(visible,item=>item.type).sort(),['cours','divers','resumes']);
  assert.equal(visible.some(item=>item.type==='fiches'||item.type==='documents'||item.type==='ressources'),false);
  store.dispose();
});
