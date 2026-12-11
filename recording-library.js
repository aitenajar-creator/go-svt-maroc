/* GO SVT Maroc — secure class recording library */
(() => {
  'use strict';
  const client = window.supabaseClient;
  if (!client) return;
  const $ = (id, root=document) => root.querySelector(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const style = `
    .gsl-library{margin:22px 0;padding:20px;border:1px solid #dce8df;border-radius:18px;background:linear-gradient(145deg,#fbfdfb,#f3f8f4);color:#20352a}
    .gsl-library h3{margin:0 0 6px;font-size:1.15rem}.gsl-library p{margin:0 0 14px;color:#617368;line-height:1.7}
    .gsl-library-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px}
    .gsl-library-card{background:#fff;border:1px solid #e1eae3;border-radius:14px;padding:14px;min-width:0}
    .gsl-library-card h4{margin:0 0 6px;font-size:1rem}.gsl-library-meta{font-size:.82rem;color:#708078;margin:0 0 10px}
    .gsl-library-card input,.gsl-library-card textarea{width:100%;box-sizing:border-box;border:1px solid #d5e0d8;border-radius:9px;padding:9px;margin:5px 0;font:inherit;background:#fff;color:#20352a}
    .gsl-library-card textarea{min-height:65px;resize:vertical}
    .gsl-library-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:9px}
    .gsl-library-actions button{border:0;border-radius:9px;padding:9px 13px;background:#246b43;color:#fff;font:inherit;cursor:pointer}
    .gsl-library-actions button.secondary{background:#e9f0eb;color:#294c37}.gsl-library-actions button:disabled{opacity:.55;cursor:wait}
    .gsl-library-state{padding:12px;border:1px dashed #cbd9ce;border-radius:10px;color:#617368;background:#fff}
    .gsl-library-player{width:100%;max-height:420px;background:#101713;border-radius:12px;margin-top:10px}
    .gsl-library-label{display:inline-block;border-radius:20px;padding:3px 9px;font-size:.75rem;background:#edf3ee;color:#315d40;margin-bottom:8px}
    @media(max-width:600px){.gsl-library{padding:14px}.gsl-library-grid{grid-template-columns:1fr}}
  `;
  if (!document.getElementById('gsl-library-style')) {
    const s=document.createElement('style');s.id='gsl-library-style';s.textContent=style;document.head.append(s);
  }
  let busy=false, mountedTeacher=false, mountedStudent=false, studentUserId=null, teacherLoaded=false;
  async function invoke(action, extra={}) {
    const {data,error}=await client.functions.invoke('livekit-token',{body:{action,...extra}});
    if(error) {
      let message=error.message||'تعذر الاتصال بخدمة التسجيلات.';
      try{if(error.context?.json){const x=await error.context.json();message=x.error||message;}}catch(_){}
      throw new Error(message);
    }
    if(data?.error) throw new Error(data.error);
    return data;
  }
  const dateText = v => v ? new Date(v).toLocaleString('ar-MA',{dateStyle:'medium',timeStyle:'short'}) : '';
  function message(node,text,isError=false){node.textContent=text;node.style.color=isError?'#b42318':'#56705f';}
  function mountTeacher(){
    const panel=$('#ts-resources'), target=$('#ts-resource-list');
    if(!panel||!target||$('#gsl-teacher-library'))return;
    const box=document.createElement('section');box.id='gsl-teacher-library';box.className='gsl-library';
    box.innerHTML='<h3>🎥 تسجيلات الحصص المباشرة</h3><p>تظهر التسجيلات هنا بعد اكتمال حفظها. لا يراها تلاميذ القسم حتى تضغط أنت على «نشر للقسم».</p><div class="gsl-library-actions"><button type="button" id="ts-refresh-recordings" class="secondary">تحديث التسجيلات</button></div><div class="gsl-library-status gsl-library-state">جارٍ تحميل التسجيلات…</div><div class="gsl-library-grid"></div>';
    target.insertAdjacentElement('afterend',box);mountedTeacher=true;
    loadTeacher();
  }
  async function loadTeacher(){
    const box=$('#gsl-teacher-library');if(!box)return;
    const status=$('.gsl-library-status',box),grid=$('.gsl-library-grid',box);
    status.hidden=false;message(status,'جارٍ تحميل التسجيلات…');grid.replaceChildren();
    try{
      const result=await invoke('recording-library-list');
      teacherLoaded=true;\n      const rows=Array.isArray(result.recordings)?result.recordings:[];
      status.hidden=rows.length>0;
      if(!rows.length){message(status,'لا توجد تسجيلات مرتبطة بحسابك بعد. بعد إيقاف تسجيل حصة مباشرة والتحقق من اكتمال حفظه سيظهر هنا.');return;}
      rows.forEach(row=>{
        const card=document.createElement('article');card.className='gsl-library-card';
        const state=row.status==='ready'?(row.is_published?'منشور للقسم':'جاهز — غير منشور'):row.status==='processing'?'قيد المعالجة':row.status==='recording'?'جارٍ التسجيل':row.status==='failed'?'فشل الحفظ':'قيد البدء';
        card.innerHTML='<span class="gsl-library-label">'+esc(state)+'</span><h4>'+esc(row.title||'تسجيل حصة مباشرة')+'</h4><p class="gsl-library-meta">تاريخ التسجيل: '+esc(dateText(row.started_at))+(row.duration_seconds?' · '+Math.round(row.duration_seconds/60)+' دقيقة':'')+'</p>';
        if(row.status==='ready'){
          const title=document.createElement('input');title.maxLength=140;title.placeholder='عنوان التسجيل للتلاميذ';title.value=row.title||'تسجيل حصة مباشرة';title.setAttribute('aria-label','عنوان التسجيل');
          const desc=document.createElement('textarea');desc.maxLength=1200;desc.placeholder='وصف مختصر أو المحور الدراسي';desc.value=row.description||'';desc.setAttribute('aria-label','وصف التسجيل');
          const actions=document.createElement('div');actions.className='gsl-library-actions';
          const toggle=document.createElement('button');toggle.textContent=row.is_published?'إلغاء النشر':'نشر للقسم';
          toggle.addEventListener('click',async()=>{
            toggle.disabled=true;message(status,'جارٍ تحديث حالة النشر…');
            try{await invoke(row.is_published?'recording-unpublish':'recording-publish',{sessionId:row.session_id,recordingId:row.id,title:title.value,description:desc.value});await loadTeacher();}
            catch(e){message(status,e.message,true);toggle.disabled=false;}
          });
          const watch=document.createElement('button');watch.className='secondary';watch.textContent='معاينة التسجيل';
          watch.addEventListener('click',async()=>{
            watch.disabled=true;
            try{const x=await invoke('recording-watch',{recordingId:row.id});let video=$('.gsl-library-player',card);if(!video){video=document.createElement('video');video.className='gsl-library-player';video.controls=true;video.playsInline=true;card.append(video);}video.src=x.url;video.load();}
            catch(e){message(status,e.message,true);}finally{watch.disabled=false;}
          });
          actions.append(toggle,watch);card.append(title,desc,actions);
          if(row.is_published){const tag=document.createElement('p');tag.className='gsl-library-meta';tag.textContent='متاح الآن لتلاميذ القسم المسجلين فقط.';card.append(tag);}
        } else if(row.status==='failed'&&row.error_message){const detail=document.createElement('p');detail.className='gsl-library-meta';detail.textContent=row.error_message;card.append(detail);}
        grid.append(card);
      });
    }catch(e){status.hidden=false;message(status,e.message,true);}
  }
  function mountStudent(){
    const root=$('#student-space-content');if(!root||$('#gsl-student-library'))return;
    const box=document.createElement('section');box.id='gsl-student-library';box.className='gsl-library';
    box.innerHTML='<h3>🎥 تسجيلات دروس قسمي</h3><p>تسجيلات الحصص التي نشرها الأستاذ مرجعاً للمراجعة. لا تظهر إلا تسجيلات الأقسام المسجل بها حسابك.</p><div class="gsl-library-status gsl-library-state">جارٍ تحميل التسجيلات…</div><div class="gsl-library-grid"></div>';
    root.insertAdjacentElement('afterend',box);mountedStudent=true;
  }
  async function loadStudent(){
    const box=$('#gsl-student-library');if(!box)return;
    const status=$('.gsl-library-status',box),grid=$('.gsl-library-grid',box);
    status.hidden=false;message(status,'جارٍ تحميل التسجيلات المنشورة…');grid.replaceChildren();
    try{
      const result=await invoke('recording-library-list');
      const rows=Array.isArray(result.recordings)?result.recordings:[];
      status.hidden=rows.length>0;
      if(!rows.length){message(status,'لم ينشر الأستاذ تسجيلات لهذا القسم بعد. ستظهر التسجيلات هنا فور اعتماد نشرها.');return;}
      rows.forEach(row=>{
        const card=document.createElement('article');card.className='gsl-library-card';
        card.innerHTML='<span class="gsl-library-label">مورد ديداكتيكي منشور</span><h4>'+esc(row.title||'تسجيل حصة')+'</h4><p class="gsl-library-meta">'+esc(dateText(row.published_at||row.started_at))+'</p>'+(row.description?'<p>'+esc(row.description)+'</p>':'');
        const button=document.createElement('button');button.textContent='مشاهدة التسجيل';button.addEventListener('click',async()=>{
          button.disabled=true;
          try{
            const x=await invoke('recording-watch',{recordingId:row.id});
            let video=$('.gsl-library-player',card);if(!video){video=document.createElement('video');video.className='gsl-library-player';video.controls=true;video.playsInline=true;video.preload='metadata';card.append(video);}
            video.src=x.url;video.load();video.scrollIntoView({behavior:'smooth',block:'nearest'});
          }catch(e){message(status,e.message,true);}finally{button.disabled=false;}
        });
        const actions=document.createElement('div');actions.className='gsl-library-actions';actions.append(button);card.append(actions);grid.append(card);
      });
    }catch(e){status.hidden=false;message(status,e.message,true);}
  }
  async function refresh(){
    const teacher=!!$('#ts-dashboard');
    if(teacher){mountTeacher();if(!teacherLoaded)await loadTeacher();return;}
    const root=$('#student-space-content');if(!root)return;
    const {data,error}=await client.auth.getUser();
    if(error||!data?.user){$('#gsl-student-library')?.remove();mountedStudent=false;studentUserId=null;return;}
    if(studentUserId!==data.user.id){studentUserId=data.user.id;mountStudent();await loadStudent();}
    else if(!$('#gsl-student-library')){mountStudent();await loadStudent();}
  }
  document.addEventListener('DOMContentLoaded',refresh);
  document.addEventListener('gosvt:auth-changed',()=>{studentUserId=null;setTimeout(refresh,0);});
  document.addEventListener('change',e=>{if(e.target?.id==='ts-assignment')loadTeacher();});
  document.addEventListener('click',e=>{if(e.target?.id==='ts-refresh-recordings'||e.target?.closest?.('[data-ts-tab="resources"]'))loadTeacher();});
  const observer=new MutationObserver(()=>{if(!busy){busy=true;Promise.resolve(refresh()).finally(()=>busy=false);}});
  observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
  window.GoSVTRecordingLibrary={refresh,refreshTeacher:loadTeacher,refreshStudent:loadStudent};
})();