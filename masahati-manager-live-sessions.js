(() => {
  'use strict';
  const client = window.supabaseClient;
  if (!client) return;
  let generation = 0;
  const tracks = { TC:['TCS','TCL'], '1BAC':['1BACSE','1BACSM','1BACL'], '2BAC':['2BACSVT','2BACSP','2BACSM'] };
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
  document.addEventListener('gosvt:masahati-manager-ready', event => {
    const mount = event.detail?.container?.querySelector('#gs-manager-live-sessions-mount');
    if (!mount) return;
    init(mount);
  });
  async function init(mount) {
    const version = ++generation;
    mount.replaceChildren();
    const root = document.createElement('div');
    root.className = 'gsl-manager-tools';
    root.innerHTML = `
      <style>
        .gsl-manager-tools{color:inherit}.gsl-manager-tools .gsl-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:12px 0}
        .gsl-manager-tools label{display:grid;gap:5px;font-weight:700;font-size:.9rem}
        .gsl-manager-tools input,.gsl-manager-tools select,.gsl-manager-tools textarea{width:100%;min-width:0;padding:10px;border:1px solid #d9e4dc;border-radius:9px;background:#fff;color:#203b2b;font:inherit}
        .gsl-manager-tools .wide{grid-column:1/-1}.gsl-manager-tools .gsl-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
        .gsl-manager-tools button{border:0;border-radius:9px;padding:9px 14px;background:#176b54;color:#fff;font:700 14px inherit;cursor:pointer}
        .gsl-manager-tools button.secondary{background:#edf4ef;color:#28563e;border:1px solid #d5e4d9}
        .gsl-manager-tools button:disabled{opacity:.55;cursor:not-allowed}
        .gsl-manager-tools .gsl-message{min-height:1.5em;color:#587160}.gsl-manager-tools .gsl-message.error{color:#a22b2b}
        .gsl-manager-tools .gsl-targets{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:7px;max-height:220px;overflow:auto;padding:8px;border:1px solid #e1ebe3;border-radius:10px}
        .gsl-manager-tools .gsl-target{display:flex;align-items:center;gap:8px;padding:7px;background:#f5f9f5;border-radius:8px}.gsl-manager-tools .gsl-target input{width:auto}
        .gsl-manager-tools .gsl-session{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:12px 0;border-bottom:1px solid #e3ebe4}
        .gsl-manager-tools .gsl-session small,.gsl-manager-tools .gsl-session p{display:block;color:#65776a;margin:4px 0}
        @media(max-width:640px){.gsl-manager-tools .gsl-form{grid-template-columns:1fr}.gsl-manager-tools .gsl-session{align-items:flex-start;flex-direction:column}}
      </style>
      <form class="gsl-form" id="gsl-manager-form">
        <label>نوع الحصة<select name="kind"><option value="revision">حصة مراجعة</option><option value="private_tutoring">درس خصوصي</option></select></label>
        <label>المستوى<select name="level"><option value="TC">TC</option><option value="1BAC">1BAC</option><option value="2BAC">2BAC</option></select></label>
        <label>الشعبة / المسلك<select name="track"></select></label>
        <label>موعد الحصة<input name="starts" type="datetime-local" required></label>
        <label>المدة بالدقائق<input name="duration" type="number" min="15" max="240" step="5" value="60" required></label>
        <label class="wide">عنوان الحصة<input name="title" required minlength="3" maxlength="140" placeholder="مثلاً: مراجعة درس المناعة"></label>
        <label class="wide">وصف الحصة<textarea name="description" rows="2" maxlength="2000"></textarea></label>
        <div class="wide" id="gsl-manager-invite-wrap" hidden>
          <label>التلاميذ المدعوون</label>
          <input id="gsl-manager-search" type="search" placeholder="البحث باسم التلميذ">
          <div class="gsl-targets" id="gsl-manager-targets"></div>
          <small>لا يمكن الالتحاق بالدرس الخصوصي إلا للحسابات المحددة هنا.</small>
        </div>
        <div class="wide gsl-actions"><button type="submit" id="gsl-manager-save">برمجة الحصة</button><button class="secondary" type="button" id="gsl-manager-refresh">تحديث الحصص</button></div>
      </form>
      <p class="gsl-message" id="gsl-manager-message" role="status"></p>
      <div><h5>الحصص المبرمجة</h5><div id="gsl-manager-list">جارٍ تحميل الحصص…</div></div>`;
    mount.append(root);
    const form=root.querySelector('#gsl-manager-form'), kind=form.elements.kind, level=form.elements.level, track=form.elements.track;
    const targetWrap=root.querySelector('#gsl-manager-invite-wrap'), targets=root.querySelector('#gsl-manager-targets');
    const message=root.querySelector('#gsl-manager-message'), list=root.querySelector('#gsl-manager-list');
    let students=[], sessions=[], invitees=[];
    const say=(value,error=false)=>{message.textContent=value;message.classList.toggle('error',error);};
    function selected(){return [...targets.querySelectorAll('input:checked')].map(x=>x.value);}
    function syncTracks(){
      const previous=track.value;
      track.replaceChildren(...(tracks[level.value]||[]).map(v=>{const o=document.createElement('option');o.value=v;o.textContent=v;return o;}));
      if((tracks[level.value]||[]).includes(previous))track.value=previous;
      renderTargets();
    }
    function renderTargets(){
      const keep=new Set(selected());targets.replaceChildren();
      targetWrap.hidden=kind.value!=='private_tutoring';
      if(targetWrap.hidden)return;
      const q=root.querySelector('#gsl-manager-search').value.trim().toLocaleLowerCase();
      const rows=students.filter(s=>s.study_level===level.value&&s.study_track===track.value&&(!q||String(s.display_name||'').toLocaleLowerCase().includes(q)));
      if(!rows.length){targets.textContent='لا يوجد تلاميذ مسجلون بهذا المستوى والشعبة.';return;}
      rows.forEach(student=>{
        const label=document.createElement('label');label.className='gsl-target';
        const input=document.createElement('input');input.type='checkbox';input.value=student.id;input.checked=keep.has(student.id);
        const name=document.createElement('span');name.textContent=student.display_name||'تلميذ دون اسم';
        label.append(input,name);targets.append(label);
      });
    }
    async function loadStudents(){
      const [p,a]=await Promise.all([
        client.from('profiles').select('id,display_name').eq('role','student').order('display_name').limit(1000),
        client.from('student_academic_profiles').select('student_id,study_level,study_track')
      ]);
      if(p.error)throw p.error;if(a.error)throw a.error;
      const academic=new Map((a.data||[]).map(x=>[x.student_id,x]));
      students=(p.data||[]).filter(x=>academic.has(x.id)).map(x=>({...x,...academic.get(x.id)}));
      renderTargets();
    }
    function dateLabel(value){const d=new Date(value);return Number.isNaN(d.getTime())?'موعد غير محدد':d.toLocaleString('ar-MA',{dateStyle:'medium',timeStyle:'short'});}
    function renderSessions(){
      list.replaceChildren();
      if(!sessions.length){list.textContent='لا توجد حصص مبرمجة حالياً.';return;}
      sessions.forEach(session=>{
        const card=document.createElement('article');card.className='gsl-session';
        const info=document.createElement('div'),title=document.createElement('strong'),meta=document.createElement('small'),desc=document.createElement('p');
        title.textContent=session.title;meta.textContent=(session.session_kind==='revision'?'حصة مراجعة':'درس خصوصي')+' · '+session.study_level+' · '+session.study_track+' · '+dateLabel(session.starts_at)+' · '+session.duration_minutes+' دقيقة';
        desc.textContent=session.description||'';info.append(title,meta,desc);
        const actions=document.createElement('div');actions.className='gsl-actions';
        if(session.status==='scheduled'||session.status==='live'){
          const join=document.createElement('button');join.textContent=session.status==='live'?'العودة إلى الحصة':'بدء الحصة';
          join.addEventListener('click',async()=>{join.disabled=true;try{if(!window.GoSVTLive?.openScheduledSession)throw new Error('خدمة الاجتماعات غير جاهزة.');await window.GoSVTLive.openScheduledSession(session.id,'student-space');}catch(e){say(e.message,true);join.disabled=false;}});
          actions.append(join);
        }
        if(session.status==='scheduled'){
          const cancel=document.createElement('button');cancel.className='secondary';cancel.textContent='إلغاء';
          cancel.addEventListener('click',async()=>{if(!window.GOSVTAuditDialog||!await window.GOSVTAuditDialog.confirm({title:'إلغاء الحصة',message:'هل تريد إلغاء هذه الحصة؟',confirmLabel:'إلغاء الحصة',cancelLabel:'تراجع'}))return;cancel.disabled=true;try{await invoke({action:'cancel',sessionId:session.id});say('تم إلغاء الحصة.');await loadSessions();}catch(e){say(e.message,true);cancel.disabled=false;}});
          actions.append(cancel);
        }
        card.append(info,actions);list.append(card);
      });
    }
    async function loadSessions(){
      const data=await invoke({action:'list-managed'});
      if(version!==generation)return;
      sessions=(data.sessions||[]).filter(x=>x.area==='student-space');invitees=data.invitees||[];renderSessions();
    }
    kind.addEventListener('change',renderTargets);level.addEventListener('change',syncTracks);track.addEventListener('change',renderTargets);
    root.querySelector('#gsl-manager-search').addEventListener('input',renderTargets);
    root.querySelector('#gsl-manager-refresh').addEventListener('click',async()=>{try{await loadSessions();say('تم تحديث قائمة الحصص.');}catch(e){say(e.message,true);}});
    form.addEventListener('submit',async e=>{
      e.preventDefault();const button=root.querySelector('#gsl-manager-save');button.disabled=true;say('جارٍ برمجة الحصة…');
      try{
        const ids=selected(),start=new Date(form.elements.starts.value);
        if(kind.value==='private_tutoring'&&!ids.length)throw new Error('اختر تلميذاً واحداً على الأقل.');
        if(!Number.isFinite(start.getTime()))throw new Error('حدد تاريخ ووقت الحصة.');
        const local=new Date(start.getTime()-start.getTimezoneOffset()*60000);
        await invoke({action:'schedule',title:form.elements.title.value.trim(),description:form.elements.description.value.trim(),sessionKind:kind.value,area:'student-space',studyLevel:level.value,studyTrack:track.value,startsAt:start.toISOString(),durationMinutes:Number(form.elements.duration.value),targetUserIds:kind.value==='private_tutoring'?ids:[]});
        say('تمت برمجة الحصة في مساحة التلميذ بنجاح.');form.reset();syncTracks();await loadSessions();
      }catch(e){say(e.message||'تعذر برمجة الحصة.',true);}
      finally{button.disabled=false;}
    });
    try{
      const {data:{user},error}=await client.auth.getUser();if(error)throw error;
      const {data:profile,error:profileError}=await client.from('profiles').select('role').eq('id',user?.id).maybeSingle();
      if(profileError||profile?.role!=='admin')throw new Error('هذه الإدارة متاحة لمدير مساحتي فقط.');
      syncTracks();await loadStudents();await loadSessions();
      const min=new Date(Date.now()+10*60000);min.setMinutes(min.getMinutes()-min.getTimezoneOffset());form.elements.starts.min=min.toISOString().slice(0,16);
    }catch(e){say(e.message||'تعذر تهيئة إدارة الحصص.',true);}
  }
})();