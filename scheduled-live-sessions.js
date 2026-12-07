(() => {
  'use strict';
  const client = window.supabaseClient;
  if (!client) return;
  const isExam = location.pathname.includes('/professional-exam/');
  const area = isExam ? 'professional-exam' : 'student-space';
  const host = isExam
    ? (document.querySelector('.pexam-main') || document.querySelector('main') || document.body)
    : (document.getElementById('student-space') || document.querySelector('.gs-learning-platform'));
  if (!host) return;
  const style = document.createElement('style');
  style.textContent = `
    .gsl-scheduled-panel{margin:18px 0;padding:18px;border:1px solid #dce9df;border-radius:18px;background:linear-gradient(135deg,#f7fcf8,#fff);color:#234432}
    .gsl-scheduled-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
    .gsl-scheduled-head h2{margin:0;font-size:1.15rem}
    .gsl-scheduled-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(245px,1fr));gap:12px;margin-top:14px}
    .gsl-scheduled-card{padding:14px;border:1px solid #e1ebe3;border-radius:13px;background:#fff;min-width:0}
    .gsl-scheduled-card h3{margin:0 0 6px;font-size:1rem}
    .gsl-scheduled-card p{margin:5px 0;color:#607568;font-size:.88rem;line-height:1.7}
    .gsl-scheduled-card button{margin-top:8px;border:0;border-radius:9px;padding:9px 14px;background:#176b54;color:white;font-weight:800;cursor:pointer}
    .gsl-scheduled-card button:disabled{background:#e7eee9;color:#728177;cursor:not-allowed}
    .gsl-scheduled-refresh{border:1px solid #d5e4d9;border-radius:9px;padding:7px 12px;background:#fff;color:#24563e;cursor:pointer}
    .gsl-scheduled-status{color:#667a6c;font-size:.9rem}
  `;
  document.head.append(style);
  const panel = document.createElement('section');
  panel.className='gsl-scheduled-panel';
  panel.setAttribute('aria-labelledby','gsl-scheduled-title');
  const head=document.createElement('div');head.className='gsl-scheduled-head';
  const title=document.createElement('h2');title.id='gsl-scheduled-title';title.textContent='📅 الحصص المباشرة القادمة';
  const refresh=document.createElement('button');refresh.type='button';refresh.className='gsl-scheduled-refresh';refresh.textContent='تحديث ↻';
  head.append(title,refresh);
  const status=document.createElement('p');status.className='gsl-scheduled-status';status.setAttribute('role','status');
  const list=document.createElement('div');list.className='gsl-scheduled-list';
  panel.append(head,status,list);
  if(isExam){host.insertAdjacentElement('afterbegin',panel);}else{
    const content=document.getElementById('student-space-content');
    if(content?.parentElement===host)content.insertAdjacentElement('beforebegin',panel);else host.append(panel);
  }
  function localDate(value){const d=new Date(value);return Number.isNaN(d.getTime())?'موعد غير محدد':d.toLocaleString('ar-MA',{dateStyle:'full',timeStyle:'short'});}
  function render(sessions){
    list.replaceChildren();
    if(!sessions.length){status.textContent='لا توجد حصص مبرمجة متاحة لهذا الحساب حالياً.';return;}
    status.textContent='تظهر هنا حصص المراجعة المطابقة لمستواك وشعبتك، والدروس الخصوصية الموجهة إلى حسابك.';
    sessions.forEach(session=>{
      const card=document.createElement('article');card.className='gsl-scheduled-card';
      const h=document.createElement('h3');h.textContent=session.title;
      const type=document.createElement('p');type.textContent=session.session_kind==='private_tutoring'?'درس خصوصي · دعوة شخصية':'حصة مراجعة مفتوحة للمستوى والشعبة';
      const meta=document.createElement('p');meta.textContent=session.study_level+' · '+session.study_track+' · '+session.duration_minutes+' دقيقة';
      const date=document.createElement('p');date.textContent='🗓 '+localDate(session.starts_at);
      const desc=document.createElement('p');desc.textContent=session.description||'';
      const button=document.createElement('button');button.type='button';
      const start=new Date(session.starts_at).getTime(),now=Date.now(),ready=session.status==='live'||start<=now+15*60*1000;
      button.disabled=!ready;button.textContent=ready?'الالتحاق بالحصة':'تتاح قبل الموعد بـ 15 دقيقة';
      button.addEventListener('click',async()=>{
        button.disabled=true;button.textContent='جارٍ الالتحاق...';
        try{
          if(!window.GoSVTLive?.openScheduledSession)throw new Error('خدمة الاجتماعات غير جاهزة. أعد تحميل الصفحة.');
          await window.GoSVTLive.openScheduledSession(session.id,area);
        }catch(error){status.textContent=error.message||'تعذر الالتحاق بالحصة.';button.disabled=false;button.textContent='إعادة المحاولة';}
      });
      card.append(h,type,meta,date,desc,button);list.append(card);
    });
  }
  async function load(){
    refresh.disabled=true;status.textContent='جارٍ تحميل الحصص القادمة...';list.replaceChildren();
    try{
      const {data:{session},error:authError}=await client.auth.getSession();
      if(authError)throw authError;
      if(!session){status.textContent='سجّل الدخول إلى حسابك لعرض الحصص المتاحة لك.';return;}
      const {data,error}=await client.functions.invoke('livekit-token',{body:{action:'list-upcoming',area}});
      if(error){
        let message=error.message||'تعذر تحميل الحصص.';
        try{if(error.context?.json)message=(await error.context.json()).error||message;}catch(_){}
        throw new Error(message);
      }
      render(data?.sessions||[]);
    }catch(error){status.textContent=error.message||'تعذر تحميل الحصص القادمة.';}
    finally{refresh.disabled=false;}
  }
  refresh.addEventListener('click',load);
  client.auth.onAuthStateChange(()=>{load();});
  load();
})();