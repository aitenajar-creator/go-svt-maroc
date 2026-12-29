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
  const uploads=[
    {id:'upload-course',title:'Course',category:'cours',audience:'student',language:'arabe',study_level:'2BAC',study_track:'2BACSVT',file_name:'cours.pdf',storage_path:'fixtures/cours.pdf',size_bytes:100},
    {id:'upload-course-teacher',title:'Teacher course',category:'cours',audience:'teacher',language:'arabe',study_level:'2BAC',study_track:'2BACSVT',file_name:'teacher-course.pdf',storage_path:'fixtures/teacher-course.pdf',size_bytes:100},
    {id:'upload-fiches',title:'Fiches',category:'fiches',audience:'teacher',language:'arabe',study_level:'2BAC',study_track:'2BACSVT',file_name:'fiches.pdf',storage_path:'fixtures/fiches.pdf',size_bytes:100},
    {id:'upload-documents',title:'Documents',category:'documents',audience:'teacher',language:'arabe',study_level:'2BAC',study_track:'2BACSVT',file_name:'documents.pdf',storage_path:'fixtures/documents.pdf',size_bytes:100},
    {id:'upload-resource-student',title:'Student resource',category:'ressources',audience:'student',language:'arabe',study_level:'2BAC',study_track:'2BACSVT',file_name:'student.pdf',storage_path:'fixtures/student.pdf',size_bytes:100},
    {id:'upload-resource-shared',title:'Shared resource',category:'ressources',audience:'shared',language:'arabe',study_level:'2BAC',study_track:'2BACSVT',file_name:'shared.pdf',storage_path:'fixtures/shared.pdf',size_bytes:100},
    {id:'upload-resource-teacher',title:'Teacher resource',category:'ressources',audience:'teacher',language:'arabe',study_level:'2BAC',study_track:'2BACSVT',file_name:'teacher.pdf',storage_path:'fixtures/teacher.pdf',size_bytes:100},
    {id:'upload-resource-unclassified',title:'Unclassified resource',category:'ressources',language:'arabe',study_level:'2BAC',study_track:'2BACSVT',file_name:'unclassified.pdf',storage_path:'fixtures/unclassified.pdf',size_bytes:100},
    {id:'upload-divers',title:'Divers',category:'divers',audience:'shared',language:'arabe',study_level:'2BAC',study_track:'2BACSVT',file_name:'divers.pdf',storage_path:'fixtures/divers.pdf',size_bytes:100},
    {id:'upload-resumes',title:'Resumes',category:'resumes',audience:'student',language:'arabe',study_level:'2BAC',study_track:'2BACSVT',file_name:'resumes.pdf',storage_path:'fixtures/resumes.pdf',size_bytes:100}
  ];
  const rows={
    learning_resources:[],
    learning_assessments:[],
    private_student_lessons:[],
    site_content_items:uploads,
    student_favorites:[],
    student_learning_events:[],
    learning_attempts:[]
  };
  const publicUrlPaths=[];
  const client={
    auth:{getUser:async()=>({data:{user:{id:profile.id}},error:null})},
    storage:{from:()=>({getPublicUrl:(name,options)=>{publicUrlPaths.push(name);return {data:{publicUrl:'https://storage.example.invalid/'+name+(options?'?download=1':'')}};}})},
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
  assert.deepEqual(Array.from(visible,item=>item.type).sort(),['cours','divers','ressources','ressources','resumes']);
  assert.equal(visible.some(item=>item.type==='fiches'||item.type==='documents'),false);
  assert.equal(visible.some(item=>['Teacher course','Teacher resource','Unclassified resource'].includes(item.title)),false);
  assert.equal(visible.some(item=>item.title==='Student resource'),true);
  assert.equal(visible.some(item=>item.title==='Shared resource'),true);
  const summary=visible.find(item=>item.title==='Resumes');
  assert.ok(summary.progress_key.startsWith('/resumes/arabe/2BAC/2BACSVT/__cloud/'));
  assert.equal(summary.progress_key.includes('/fiches/'),false,'learner summaries must not reuse the teacher-only fiches progress path');
  assert.equal(publicUrlPaths.some(path=>/teacher|unclassified/.test(path)),false,'teacher and unclassified objects must not receive public URLs');
  store.dispose();
});
