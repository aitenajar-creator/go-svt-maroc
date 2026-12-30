(() => {
  'use strict';
  const client = window.supabaseClient;
  const $ = id => document.getElementById(id);
  if (!client || !$('admin-live-sessions-panel')) return;
  let generation = 0, students = [], sessions = [], invitees = [];
  const tracks = { TC: ['TCS','TCL'], '1BAC': ['1BACSE','1BACSM','1BACL'], '2BAC': ['2BACSVT','2BACSP','2BACSM'] };
  const panel = $('admin-live-sessions-panel');
  const form = $('admin-live-session-form');
  const status = $('admin-live-session-message');
  const list = $('admin-live-session-list');
  const targetBox = $('admin-live-session-targets');
  const kind = $('admin-live-session-kind');
  const level = $('admin-live-session-level');
  const track = $('admin-live-session-track');
  const area = $('admin-live-session-area');
  const search = $('admin-live-session-target-search');
  const targetWrap = $('admin-live-session-target-wrap');
  const say = (text, error = false) => { status.textContent = text || ''; status.className = 'message ' + (error ? 'error' : 'success'); };
  const invoke = async body => {
    const { data, error } = await client.functions.invoke('livekit-token', { body });
    if (error) {
      let message = error.message || 'تعذر الاتصال بخدمة الحصص.';
      try { if (error.context?.json) message = (await error.context.json()).error || message; } catch (_) {}
      throw new Error(message);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  };
  function syncTracks() {
    const choices = tracks[level.value] || [];
    track.replaceChildren(...choices.map(value => { const option=document.createElement('option'); option.value=value; option.textContent=value; return option; }));
    renderTargets();
  }
  function selectedIds() {
    return [...targetBox.querySelectorAll('input[type="checkbox"]:checked')].map(x => x.value);
  }
  function renderTargets() {
    const previouslySelected = new Set(selectedIds());
    targetBox.replaceChildren();
    const privateMode = kind.value === 'private_tutoring';
    targetWrap.hidden = !privateMode;
    if (!privateMode) return;
    const query = (search.value || '').trim().toLocaleLowerCase();
    const matches = students.filter(s => s.study_level === level.value && s.study_track === track.value &&
      (!query || (s.display_name + ' ' + s.id).toLocaleLowerCase().includes(query)));
    if (!matches.length) { targetBox.textContent = 'لا يوجد تلاميذ مسجلون بهذا المستوى والشعبة.'; return; }
    matches.forEach(student => {
      const label = document.createElement('label');
      label.className = 'admin-live-target';
      const checkbox = document.createElement('input'); checkbox.type='checkbox'; checkbox.value=student.id; checkbox.checked=previouslySelected.has(student.id);
      const name = document.createElement('span'); name.textContent = student.display_name || 'تلميذ دون اسم';
      const meta = document.createElement('small'); meta.textContent = student.study_level + ' · ' + student.study_track;
      label.append(checkbox, name, meta); targetBox.append(label);
    });
  }
  async function loadStudents(version) {
    const [p, a] = await Promise.all([
      client.from('profiles').select('id,display_name').eq('role','student').order('display_name').limit(1000),
      client.from('student_academic_profiles').select('student_id,study_level,study_track')
    ]);
    if (version !== generation) return;
    if (p.error) throw p.error;
    if (a.error) throw a.error;
    const academics = new Map((a.data || []).map(x => [x.student_id, x]));
    students = (p.data || []).filter(x => academics.has(x.id)).map(x => ({...x,...academics.get(x.id)}));
    renderTargets();
  }
  function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'موعد غير محدد' : date.toLocaleString('ar-MA', { dateStyle:'full', timeStyle:'short' });
  }
  function renderSessions() {
    list.replaceChildren();
    if (!sessions.length) { list.textContent='لا توجد حصص مبرمجة حالياً.'; return; }
    sessions.forEach(session => {
      const card=document.createElement('article'); card.className='admin-live-session-card';
      const heading=document.createElement('div');
      const title=document.createElement('strong'); title.textContent=session.title;
      const meta=document.createElement('small');
      const kindLabel=session.session_kind==='revision'?'حصة مراجعة عامة':'درس خصوصي';
      const audienceLabel=session.audience==='public'?'متاحة للمستوى والشعبة':'موجهة لتلاميذ محددين';
      meta.textContent=kindLabel+' · '+session.study_level+' · '+session.study_track+' · '+(session.area==='professional-exam'?'الامتحان المهني':'مساحة التلميذ')+' · '+audienceLabel;
      const description=document.createElement('p'); description.textContent=session.description||'';
      const date=document.createElement('p'); date.textContent='📅 '+formatDate(session.starts_at)+' · '+session.duration_minutes+' دقيقة · '+({scheduled:'مبرمجة',live:'مباشرة',ended:'منتهية',cancelled:'ملغاة'})[session.status];
      heading.append(title,meta,description,date);
      const actions=document.createElement('div'); actions.className='admin-live-session-actions';
      if(session.status==='scheduled'||session.status==='live'){
        const start=document.createElement('button'); start.type='button'; start.className='primary-btn'; start.textContent=session.status==='live'?'العودة إلى الحصة':'بدء الحصة';
        start.addEventListener('click',async()=>{start.disabled=true;try{if(!window.GoSVTLive?.openScheduledSession)throw new Error('واجهة الاجتماعات لم تُحمّل بعد.');await window.GoSVTLive.openScheduledSession(session.id,session.area);}catch(e){say(e.message,true);start.disabled=false;}});
        actions.append(start);
      }
      if(session.status==='scheduled'){
        const cancel=document.createElement('button');cancel.type='button';cancel.className='quiet-btn';cancel.textContent='إلغاء الحصة';
        cancel.addEventListener('click',async()=>{if(!window.GOSVTAuditDialog||!await window.GOSVTAuditDialog.confirm({title:'إلغاء الحصة',message:'هل تريد إلغاء هذه الحصة المبرمجة؟',confirmLabel:'إلغاء الحصة',cancelLabel:'تراجع'}))return;cancel.disabled=true;try{await invoke({action:'cancel',sessionId:session.id});say('تم إلغاء الحصة.');await loadSessions();}catch(e){say(e.message,true);cancel.disabled=false;}});
        actions.append(cancel);
      }
      const invited=invitees.filter(x=>x.session_id===session.id).length;
      if(session.audience==='private'){const count=document.createElement('small');count.textContent='عدد التلاميذ المدعوين: '+invited;actions.append(count);}
      card.append(heading,actions);list.append(card);
    });
  }
  async function loadSessions() {
    const version=generation; list.textContent='جارٍ تحميل الحصص...';
    try { const data=await invoke({action:'list-managed'}); if(version!==generation)return; sessions=data.sessions||[]; invitees=data.invitees||[]; renderSessions(); }
    catch(e){if(version===generation){list.textContent='تعذر تحميل الحصص: '+e.message;say(e.message,true);}}
  }
  async function boot() {
    const version=++generation; panel.hidden=true; students=[]; sessions=[]; invitees=[];
    try {
      const {data:{user},error}=await client.auth.getUser();
      if(error||!user||version!==generation)return;
      const {data:profile,error:profileError}=await client.from('profiles').select('role').eq('id',user.id).maybeSingle();
      if(profileError||profile?.role!=='admin'||version!==generation)return;
      panel.hidden=false;
      await loadStudents(version);
      await loadSessions();
      const now=new Date(Date.now()+10*60*1000); now.setMinutes(now.getMinutes()-now.getTimezoneOffset()); $('admin-live-session-starts').min=now.toISOString().slice(0,16);
    } catch(e) { if(version===generation)say(e.message,true); }
  }
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const button=$('admin-live-session-save');button.disabled=true;say('جارٍ حفظ الحصة وربطها بالمساحة...');
    try{
      const ids=selectedIds();
      if(kind.value==='private_tutoring'&&!ids.length)throw new Error('اختر تلميذاً واحداً على الأقل للدروس الخصوصية.');
      const startsAt=new Date($('admin-live-session-starts').value);
      if(!Number.isFinite(startsAt.getTime()))throw new Error('حدد تاريخ ووقت الحصة.');
      const data=await invoke({
        action:'schedule',title:$('admin-live-session-title').value.trim(),
        description:$('admin-live-session-description').value.trim(),
        sessionKind:kind.value,area:area.value,studyLevel:level.value,studyTrack:track.value,
        startsAt:startsAt.toISOString(),durationMinutes:Number($('admin-live-session-duration').value),
        targetUserIds:kind.value==='private_tutoring'?ids:[]
      });
      say('تمت برمجة الحصة وربطها بالموقع بنجاح. ستظهر للفئة المستهدفة ضمن الحصص القادمة.');
      form.reset();syncTracks();await loadSessions();
    }catch(e){say(e.message||'تعذر برمجة الحصة.',true);}
    finally{button.disabled=false;}
  });
  kind.addEventListener('change',renderTargets);
  level.addEventListener('change',syncTracks);
  track.addEventListener('change',renderTargets);
  search.addEventListener('input',renderTargets);
  $('admin-live-sessions-refresh').addEventListener('click',loadSessions);
  document.addEventListener('gosvt:admin-session',event=>{
    generation++;
    if(event.detail?.userId)boot();
    else {panel.hidden=true;sessions=[];invitees=[];list.replaceChildren();}
  });
  syncTracks();
  document.addEventListener('DOMContentLoaded',()=>{boot();},{once:true});
})();