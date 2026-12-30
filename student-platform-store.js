/* Account-scoped platform data. Public resources stay available if optional cloud features fail. */
(function () {
  'use strict';
  const D=window.GoSVTPlatformDomain;
  const CATALOG_CACHE_KEY='gosvt-platform-catalog-v1';
  const CATALOG_CACHE_MAX_AGE=7*86400000;
  function cachedCatalog(){
    try{
      const cached=JSON.parse(localStorage.getItem(CATALOG_CACHE_KEY)||'null');
      if(!cached||!Array.isArray(cached.resources)||!Number.isFinite(cached.savedAt))return null;
      const age=Date.now()-cached.savedAt;
      if(age<0||age>CATALOG_CACHE_MAX_AGE)return null;
      return cached.resources;
    }catch(_){return null;}
  }
  function saveCatalog(resources){
    try{localStorage.setItem(CATALOG_CACHE_KEY,JSON.stringify({savedAt:Date.now(),resources}));}catch(_){}
  }
  let catalogPromise=null;
  function catalog(force){
    if(force)catalogPromise=null;
    if(!catalogPromise)catalogPromise=fetch('student-platform-catalog.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw new Error('تعذر تحميل فهرس الموارد.');return r.json();}).then(data=>{if(!data||!Array.isArray(data.resources))throw new Error('فهرس الموارد غير صالح.');saveCatalog(data.resources);return data.resources;}).catch(e=>{catalogPromise=null;throw e;});
    return catalogPromise;
  }
  const uuid=()=>crypto.randomUUID();
  const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const DIGITAL_LAB_TOTALS={physiology:{digestive:5,respiratory:4},molecular:{plant:6,animal:5,dna:3}};
  const clampLabInt=(value,min,max,fallback)=>{const n=Number(value);return Number.isFinite(n)?Math.min(max,Math.max(min,Math.round(n))):fallback;};
  const clampLabTenth=(value,min,max,fallback)=>{const n=Number(value);return Number.isFinite(n)?Math.round(Math.min(max,Math.max(min,n))*10)/10:fallback;};
  const safeLabLanguage=value=>value==='fr'?'fr':'ar';
  function cleanLabEvent(event,studentId){
    if(!event||typeof event!=='object'||Array.isArray(event))return null;
    if(typeof event.id!=='string'||!UUID_RE.test(event.id))return null;
    if(event.student_id!==studentId||event.event_kind!=='lab')return null;
    if(typeof event.resource_key!=='string'||!Number.isFinite(Date.parse(event.occurred_at)))return null;
    const key=event.resource_key,payload=event.payload;
    const base={id:event.id,student_id:studentId,event_kind:'lab',resource_key:key,occurred_at:event.occurred_at};
    const station=/^laboratory:([a-z0-9-]+)$/.exec(key);
    if(station)return {...base,payload:{station:station[1],source:'laboratory',kind:'station-completion'}};
    if(!payload||typeof payload!=='object'||Array.isArray(payload))return null;
    const guided=/^lab:(genetics|photosynthesis|soil|enzyme|glycemia)$/.exec(key);
    if(guided){
      const lab=guided[1];
      if(payload.source==='guided-check'&&payload.kind==='understanding-check'&&payload.lab===lab){
        return {...base,payload:{lab,source:'guided-check',kind:'understanding-check',selected:clampLabInt(payload.selected,0,2,0),correct:payload.correct===true,model:'illustrative-check-v1'}};
      }
      const parameters=payload.parameters;
      if(!parameters||typeof parameters!=='object'||Array.isArray(parameters))return null;
      if(lab==='genetics'){
        const mother=String(parameters.mother||''),father=String(parameters.father||'');
        if(!['AA','Aa','aa'].includes(mother)||!['AA','Aa','aa'].includes(father))return null;
        return {...base,payload:{parameters:{mother,father},model:'illustrative-v1'}};
      }
      if(lab==='soil'){
        if(!Number.isFinite(Number(parameters.sand)))return null;
        return {...base,payload:{parameters:{sand:clampLabInt(parameters.sand,0,100,50)},model:'illustrative-v1'}};
      }
      if(lab==='enzyme'){
        if(![parameters.temperature,parameters.ph,parameters.substrate].every(value=>Number.isFinite(Number(value))))return null;
        return {...base,payload:{parameters:{temperature:clampLabInt(parameters.temperature,0,60,37),ph:clampLabInt(parameters.ph,0,14,7),substrate:clampLabInt(parameters.substrate,0,100,60)},model:'illustrative-v1'}};
      }
      if(lab==='glycemia'){
        if(![parameters.glucose,parameters.insulin,parameters.glucagon].every(value=>Number.isFinite(Number(value))))return null;
        return {...base,payload:{parameters:{glucose:clampLabTenth(parameters.glucose,0.4,2.2,1.4),insulin:clampLabInt(parameters.insulin,0,100,20),glucagon:clampLabInt(parameters.glucagon,0,100,20)},model:'illustrative-v1'}};
      }
      if(![parameters.light,parameters.co2,parameters.temperature].every(value=>Number.isFinite(Number(value))))return null;
      return {...base,payload:{parameters:{light:clampLabInt(parameters.light,0,100,55),co2:clampLabInt(parameters.co2,0,1200,600),temperature:clampLabInt(parameters.temperature,0,50,25)},model:'illustrative-v1'}};
    }
    const physiology=/^physiology:(digestive|respiratory)$/.exec(key);
    if(physiology){
      const system=physiology[1],total=DIGITAL_LAB_TOTALS.physiology[system];
      if(payload.source!=='physiology-lab')return null;
      if(payload.kind==='journey-complete')return {...base,payload:{system,source:'physiology-lab',kind:'journey-complete',stagesVisited:clampLabInt(payload.stagesVisited,0,total,total),language:safeLabLanguage(payload.language)}};
      if(payload.kind==='quiz-complete'){
        const quizTotal=clampLabInt(payload.total,1,20,3);
        return {...base,payload:{system,source:'physiology-lab',kind:'quiz-complete',score:clampLabInt(payload.score,0,quizTotal,0),total:quizTotal,stagesVisited:clampLabInt(payload.stagesVisited,0,total,0),language:safeLabLanguage(payload.language)}};
      }
      return null;
    }
    const molecular=/^molecular:(plant|animal|dna)$/.exec(key);
    if(molecular){
      const model=molecular[1],total=DIGITAL_LAB_TOTALS.molecular[model];
      if(payload.source!=='molecular-lab'||payload.kind!=='model-complete')return null;
      return {...base,payload:{model,source:'molecular-lab',kind:'model-complete',partsExplored:clampLabInt(payload.partsExplored,0,total,0),totalParts:total,language:safeLabLanguage(payload.language)}};
    }
    return null;
  }
  function create(profile){
    const key='gosvt-platform-v1:'+profile.id;
    const client=window.GoSVTPlatformPreview?null:window.supabaseClient;
    let alive=true, generation=0, syncing=null, authSubscription=null;
    let local;
    try{local=JSON.parse(localStorage.getItem(key)||'null');}catch(_){local=null;}
    if(!local||local.owner!==profile.id)local={owner:profile.id,version:1,events:[],pending:[],preferences:{},practiceHistory:[]};
    for(const field of ['events','pending','practiceHistory'])if(!Array.isArray(local[field]))local[field]=[];
    local.events=local.events.filter(x=>x&&x.student_id===profile.id&&['lab','focus'].includes(x.event_kind));
    local.pending=local.pending.filter(x=>x&&x.student_id===profile.id&&['lab','focus'].includes(x.event_kind));
    if(!local.preferences||typeof local.preferences!=='object'||Array.isArray(local.preferences))local.preferences={};
    const state={profile,resources:[],assessments:[],history:[],historyMore:false,privateFavorites:new Set(),events:local.events,ready:false,loading:false,cloud:client?'loading':'local',errors:[]};
    const current=()=>alive&&window.StudentAccount&&window.StudentAccount.getUser&&window.StudentAccount.getUser()?.id===profile.id;
    const notify=()=>{if(current())document.dispatchEvent(new CustomEvent('gosvt:platform-data',{detail:{userId:profile.id}}));};
    function persist(){localStorage.setItem(key,JSON.stringify(local));}
    async function timed(request){
      let timer;try{return await Promise.race([Promise.resolve(request),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('انتهت مهلة الاتصال.')),12000);})]);}finally{clearTimeout(timer);}
    }
    async function result(request){const response=await timed(request);if(response.error)throw response.error;if(!current())throw new Error('تغيّر الحساب؛ أُلغيت العملية.');return response;}
    async function ensureIdentity(){
      if(!client||!current())throw new Error('هذه الخدمة تتطلب حسابًا متصلًا.');
      const {data,error}=await timed(client.auth.getUser());
      if(error||!data.user||data.user.id!==profile.id||!current())throw new Error('تغيّرت جلسة الحساب.');
    }
    if(client?.auth?.onAuthStateChange){
      const listener=client.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||(session?.user?.id&&session.user.id!==profile.id)){alive=false;generation++;}});
      authSubscription=listener?.data?.subscription;
    }
    async function load(force=false){
      const version=++generation;state.loading=true;state.errors=[];
      const cached=force?null:cachedCatalog();
      let renderedFromCache=false;
      if(cached){if(!current()||version!==generation)return;state.resources=cached.filter(r=>D.allowed(r,profile));state.ready=true;renderedFromCache=true;notify();}
      const identityCheck=client?ensureIdentity().then(()=>({ok:true}),error=>({ok:false,error})):null;
      try{const resources=await catalog(force);if(!current()||version!==generation)return;state.resources=resources.filter(r=>D.allowed(r,profile));state.ready=true;notify();}
      catch(error){
        if(!current()||version!==generation)return;
        const fallback=renderedFromCache?null:cachedCatalog();
        if(fallback){state.resources=fallback.filter(r=>D.allowed(r,profile));state.ready=true;}
        state.errors.push(fallback||renderedFromCache?'catalog-refresh':'catalog');
        state.cloud='partial';
        if(!client){state.loading=false;notify();return;}
      }
      if(!client){state.loading=false;notify();return;}
      const identity=await identityCheck;
      if(!current()||version!==generation)return;
      if(!identity.ok){state.cloud='partial';state.errors.push('session');state.loading=false;notify();return;}
      const jobs=[
        ['resources',()=>client.from('learning_resources').select('id,title,description,source_url,resource_kind,study_level,study_tracks,language,is_published,position').eq('is_published',true).eq('study_level',profile.level).order('position',{ascending:true}).order('id',{ascending:true})],
        ['assessments',()=>client.from('learning_assessments').select('id,title,description,study_level,study_tracks,duration_minutes,question_count,revision').eq('is_published',true).eq('study_level',profile.level).order('updated_at',{ascending:false}).order('id',{ascending:false})],
        ['private',()=>client.from('private_student_lessons').select('id,title,description,study_level,study_track,language').eq('is_published',true).eq('study_level',profile.level).eq('study_track',profile.track).order('title')],
        ['uploads',()=>client.from('site_content_items').select('id,title,category,audience,language,study_level,study_track,file_name,mime_type,storage_path,size_bytes').eq('study_level',profile.level).order('created_at',{ascending:false}).order('id',{ascending:false})],
        ['privateFavorites',()=>client.from('student_favorites').select('content_key').eq('student_id',profile.id).eq('content_type','lesson').order('content_key') ]
      ];
      const extraJobs=['events','history'];
      const tasks=[
        ...jobs.map(([name,make])=>async()=>{
          const all=[];let start=0;
          for(;;){const response=await result(make().range(start,start+199));const rows=response.data||[];all.push(...rows);if(rows.length<200)break;start+=rows.length;}
          return [name,all];
        }),
        async()=>{await loadEvents(version);return [extraJobs[0],null];},
        async()=>{await loadHistory(true,version);return [extraJobs[1],null];}
      ];
      const responses=await Promise.allSettled(tasks.map(task=>task()));
      if(!current()||version!==generation)return;
      responses.forEach((response,index)=>{
        const name=index<jobs.length?jobs[index][0]:extraJobs[index-jobs.length];
        if(response.status==='rejected'){state.errors.push(name);return;}
        if(index>=jobs.length)return;
        const [rowName,rows]=response.value;
        if(rowName==='assessments')state.assessments=rows.filter(r=>D.allowed(r,profile));
        if(rowName==='privateFavorites')state.privateFavorites=new Set(rows.map(r=>r.content_key));
        if(rowName==='resources')state.resources.push(...rows.filter(r=>D.allowed(r,profile)).map(r=>({id:'managed:'+r.id,path:r.source_url,title:r.title,description:r.description,type:r.resource_kind,level:r.study_level,tracks:r.study_tracks,language:r.language,sequence:r.position,source:'managed'})));
        if(rowName==='private')state.resources.push(...rows.filter(r=>r.study_level===profile.level&&r.study_track===profile.track).map(r=>({id:'private-lesson:'+r.id,path:'/lesson-reader.html?reader=20261125-platform&id='+encodeURIComponent(r.id),title:r.title,description:r.description,type:'private',level:r.study_level,tracks:[r.study_track],language:r.language==='ar'?'arabe':'francais',source:'private'})));
        if(rowName==='uploads')state.resources.push(...rows.filter(r=>
          r.study_level===profile.level&&(!r.study_track||r.study_track===profile.track)&&
          ['student','shared'].includes(r.audience)&&
          D.allowed({type:r.category,audience:r.audience,level:r.study_level,tracks:r.study_track?[r.study_track]:D.TRACKS[r.study_level],is_published:true},profile)
        ).map(r=>{
          const category=r.category;
          const parts=[category];if(['cours','exercices','examens','fiches','resumes'].includes(category)){parts.push(r.language||'francais',r.study_level);if(r.study_track)parts.push(r.study_track);}parts.push('__cloud',r.id,r.file_name);
          const bucket=client.storage.from('site-content');
          return {id:'uploaded:'+r.id,path:bucket.getPublicUrl(r.storage_path).data.publicUrl,download_url:bucket.getPublicUrl(r.storage_path,{download:r.file_name}).data.publicUrl,progress_key:'/'+parts.join('/'),title:r.title||r.file_name,original_title:r.file_name,type:r.category,level:r.study_level,tracks:r.study_track?[r.study_track]:D.TRACKS[r.study_level],language:r.language||'francais',source:'uploaded',bytes:r.size_bytes,is_interactive_html:/\.html?$/i.test(r.file_name||'')||['text/html','application/xhtml+xml'].includes(r.mime_type)};
        }));
      });
      const unique=new Map();
      state.resources.forEach(item=>{
        const safe=D.safeUrl(item.path,location.origin);if(!safe)return;
        const url=new URL(safe);if(url.origin===location.origin){url.searchParams.delete('v');url.searchParams.delete('reader');url.searchParams.sort();}
        const old=unique.get(url.href);
        if(!old)unique.set(url.href,item);
        else if(item.source==='private')unique.set(url.href,{...item,...old,id:item.id,type:'private',source:'private',path:item.path});
        else if(item.source==='managed')unique.set(url.href,{...old,...item,id:old.id});
      });
      state.resources=[...unique.values()];
      state.cloud=state.errors.length?'partial':'ready';state.loading=false;notify();syncEvents();
    }
    function retainEvents(events){
      const labs=events.filter(x=>x.event_kind==='lab').slice(-1000);
      const other=events.filter(x=>x.event_kind!=='lab').slice(-300);
      return [...labs,...other].sort((a,b)=>Date.parse(a.occurred_at)-Date.parse(b.occurred_at));
    }
    async function loadEvents(version){
      if(!client)return;
      const since=new Date(Date.now()-30*86400000).toISOString();
      async function fetchAll(makeQuery){
        const rows=[];let start=0;
        for(;;){const response=await result(makeQuery().range(start,start+199));const page=response.data||[];rows.push(...page);if(page.length<200)break;start+=page.length;}
        return rows;
      }
      const select='id,student_id,event_kind,resource_key,payload,occurred_at';
      const [labs,recentFocus]=await Promise.all([
        fetchAll(()=>client.from('student_learning_events').select(select).eq('student_id',profile.id).eq('event_kind','lab').order('occurred_at',{ascending:false}).order('id',{ascending:false})),
        fetchAll(()=>client.from('student_learning_events').select(select).eq('student_id',profile.id).eq('event_kind','focus').gte('occurred_at',since).order('occurred_at',{ascending:false}).order('id',{ascending:false}))
      ]);
      if(!current()||(version!==undefined&&version!==generation))return;
      const merged=new Map([...local.events,...labs,...recentFocus,...local.pending].map(x=>[x.id,x]));
      const cutoff=Date.parse(since);
      state.events=[...merged.values()].filter(x=>x.event_kind==='lab'||Date.parse(x.occurred_at)>=cutoff).sort((a,b)=>Date.parse(a.occurred_at)-Date.parse(b.occurred_at));
      local.events=retainEvents(state.events);persist();
    }
    async function loadHistory(reset,version){
      if(!client)return;
      const start=reset?0:state.history.length;
      const {data,count}=await result(client.from('learning_attempts').select('id,assessment_id,title_snapshot,started_at,submitted_at,score,max_score',{count:'exact'}).eq('student_id',profile.id).not('submitted_at','is',null).order('started_at',{ascending:false}).order('id',{ascending:false}).range(start,start+19));
      if(!current()||(version!==undefined&&version!==generation))return;
      state.history=reset?(data||[]):state.history.concat(data||[]);state.historyMore=count==null?(data||[]).length===20:state.history.length<count;notify();
    }
    function record(event){
      if(!current())throw new Error('تغير الحساب.');
      const value={id:uuid(),student_id:profile.id,event_kind:event.event_kind,resource_key:event.resource_key,payload:event.payload,occurred_at:new Date().toISOString()};
      const previousEvents=local.events,previousPending=local.pending;
      local.events=retainEvents(local.events.concat(value));local.pending=local.pending.concat(value);
      try{persist();}catch(error){local.events=previousEvents;local.pending=previousPending;throw new Error('تعذر الحفظ في المتصفح. تحقق من مساحة التخزين.');}
      state.events=state.events.concat(value);
      try{window.StudentSpace?.updateStreak?.();}catch(error){console.warn('[Learning platform] Streak update deferred:',error.message);}
      notify();syncEvents();return value;
    }
    async function syncEvents(){
      if(!client||syncing||!local.pending.length||!current())return syncing;
      syncing=(async()=>{
        try{
          await ensureIdentity();
          while(local.pending.length&&current()){
            const batch=local.pending.slice(0,50);
            await result(client.from('student_learning_events').upsert(batch,{onConflict:'id',ignoreDuplicates:true}));
            const ids=new Set(batch.map(x=>x.id));local.pending=local.pending.filter(x=>!ids.has(x.id));persist();
          }
        }catch(_){if(current()){state.cloud='partial';if(!state.errors.includes('events'))state.errors.push('events');}}
        finally{syncing=null;notify();}
      })();return syncing;
    }
    function preference(name,value){if(!current())return;local.preferences[name]=value;persist();}
    function activeExam(value){if(arguments.length){if(!current())return;local.activeExam=value;persist();}return local.activeExam&&local.activeExam.owner===profile.id?local.activeExam:null;}
    function activeFocus(value){if(arguments.length){if(!current())return;local.activeFocus=value;persist();}return local.activeFocus&&local.activeFocus.owner===profile.id?local.activeFocus:null;}
    function savePractice(value){
      if(!current())return;
      if(!local.practiceHistory.some(x=>x.id===value.id))local.practiceHistory.unshift(value);
      local.practiceHistory=local.practiceHistory.slice(0,30);persist();notify();
    }
    async function rpc(name,params){await ensureIdentity();return (await result(client.rpc(name,params))).data;}
    function ingestLabEvent(event){
      if(!current())return false;
      if(!event||event.student_id!==profile.id)return false;
      const value=cleanLabEvent(event,profile.id);
      if(!value)return false;
      if(!local.events.some(x=>x.id===value.id)){
        local.events=retainEvents(local.events.concat(value));
        try{persist();}catch(_){}
      }
      if(!state.events.some(x=>x.id===value.id)){state.events=state.events.concat(value).sort((a,b)=>Date.parse(a.occurred_at)-Date.parse(b.occurred_at));}
      notify();return true;
    }
    async function refreshEvents(){
      if(!client||!current())return;
      try{await loadEvents();notify();}
      catch(error){if(current()){state.cloud='partial';if(!state.errors.includes('events'))state.errors.push('events');}throw error;}
    }
    return {
      state,local,client,load,loadHistory,record,syncEvents,preference,activeExam,activeFocus,savePractice,current,ingestLabEvent,refreshEvents,
      async togglePrivateFavorite(contentKey){
        if(!/^private-lesson:[a-f0-9-]{36}$/i.test(contentKey))throw new Error('معرّف درس غير صالح.');
        await ensureIdentity();
        const remove=state.privateFavorites.has(contentKey);
        if(remove)await result(client.from('student_favorites').delete().eq('student_id',profile.id).eq('content_key',contentKey).eq('content_type','lesson'));
        else await result(client.from('student_favorites').upsert({student_id:profile.id,content_key:contentKey,content_type:'lesson'},{onConflict:'student_id,content_key,content_type',ignoreDuplicates:true}));
        if(remove)state.privateFavorites.delete(contentKey);else state.privateFavorites.add(contentKey);
        notify();return !remove;
      },
      startAssessment:id=>rpc('gosvt_platform_start_assessment',{p_assessment_id:id,p_expected_student:profile.id}),
      saveAnswers:(id,answers,sequence)=>rpc('gosvt_platform_save_answers',{p_attempt_id:id,p_answers:answers,p_sequence:sequence,p_expected_student:profile.id}),
      submitAssessment:(id,answers,sequence)=>rpc('gosvt_platform_submit_assessment',{p_attempt_id:id,p_answers:answers,p_sequence:sequence,p_expected_student:profile.id}),
      async attempt(id){return (await result(client.from('learning_attempts').select('id,title_snapshot,submitted_at,score,max_score,feedback').eq('student_id',profile.id).eq('id',id).maybeSingle())).data;},
      dispose(){alive=false;generation++;authSubscription?.unsubscribe();}
    };
  }
  window.GoSVTPlatformStore=Object.freeze({create});
})();
