/* GO SVT Live — professional shared meeting experience. LiveKit credentials remain server-side. */
(() => {
  'use strict';
  const VERSION = '20261212-whiteboard-studio-role-permissions-v2';
  // The dedicated community shell is authoritative even if a cached or rewritten HTML response drops the data attribute.
  const isTeacher = document.body?.dataset?.teacherCommunity === 'true' || !!document.querySelector('.tc-header');
  const isExam = location.pathname.includes('/professional-exam/');
  const isSchoolTeacher = !!document.getElementById('ts-dashboard');
  const fnName = isTeacher ? 'teacher-livekit-token' : 'livekit-token';
  let room = null, dialog = null, sdkPromise = null, currentSession = null;
  let mounted = false, observer = null, closing = false;
  const $ = (tag, attrs = {}, text = '') => {
    const el = document.createElement(tag);
    Object.entries(attrs).forEach(([k,v]) => {
      if (k === 'className') el.className = v;
      else if (k === 'hidden') el.hidden = !!v;
      else el.setAttribute(k, String(v));
    });
    if (text) el.textContent = text;
    return el;
  };
  const say = (node, message, error = false) => {
    if (!node) return;
    node.textContent = message || '';
    node.classList.toggle('gsl-error', !!error);
  };
  const sdk = () => sdkPromise ||= import('https://esm.sh/livekit-client@2.15.6?bundle');
  function getClient() { return isTeacher ? window.GoSVTTeacherSupabase || null : window.supabaseClient || null; }
  async function getSession() {
    const c = getClient();
    if (!c?.auth) return null;
    const { data, error } = await c.auth.getSession();
    if (error) throw error;
    return data.session || null;
  }
  async function invoke(body) {
    const c = getClient();
    if (!c) throw new Error('تعذر الوصول إلى حسابك. أعد تحميل الصفحة بعد تسجيل الدخول.');
    const { data, error } = await c.functions.invoke(fnName, { body });
    if (error) {
      let message = error.message || 'تعذر الاتصال بخدمة الاجتماعات.';
      try { if (error.context?.json) { const detail = await error.context.json(); message = detail.error || message; } } catch (_) {}
      throw new Error(message);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  }

  async function openInvitePicker(sessionData, meetingTitle) {
    const overlay = $('div', { className: 'gsl-invite-picker', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'إرسال دعوة للاجتماع' });
    overlay.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(9,20,34,.72);display:grid;place-items:center;padding:18px;';
    const panel = $('section', { className: 'gsl-invite-picker-panel' });
    panel.style.cssText = 'width:min(620px,96vw);max-height:85vh;overflow:auto;background:#fff;color:#172033;border-radius:18px;padding:20px;box-shadow:0 24px 80px #0005;direction:rtl;';
    const heading = $('h3', {}, 'إرسال دعوة إلى الاجتماع');
    const description = $('p', {}, meetingTitle || 'اختر الحسابات التي تريد دعوتها.');
    const search = $('input', { type: 'search', placeholder: 'ابحث بالاسم…', 'aria-label': 'البحث عن حساب' });
    search.style.cssText = 'width:100%;padding:11px;border:1px solid #d4dce5;border-radius:10px;margin:8px 0 12px;';
    const list = $('div', { className: 'gsl-invite-candidates' });
    list.style.cssText = 'display:grid;gap:7px;max-height:42vh;overflow:auto;';
    const status = $('p', { role: 'status', 'aria-live': 'polite' });
    const actions = $('div', {});
    actions.style.cssText = 'display:flex;gap:9px;justify-content:flex-start;margin-top:15px;';
    const send = $('button', { type: 'button', className: 'gsl-copy' }, 'إرسال الدعوة');
    const cancel = $('button', { type: 'button', className: 'gsl-copy' }, 'إلغاء');
    actions.append(send,cancel); panel.append(heading,description,search,list,status,actions); overlay.append(panel); (dialog || document.body).append(overlay);
    let candidates = [];
    const render = () => {
      list.replaceChildren();
      const term = search.value.trim().toLocaleLowerCase();
      const shown = candidates.filter(x => !term || String(x.displayName || '').toLocaleLowerCase().includes(term) || String(x.subtitle || '').toLocaleLowerCase().includes(term));
      if (!shown.length) { list.append($('p', {}, 'لا توجد حسابات مطابقة.')); return; }
      shown.forEach(person => {
        const label = $('label', {});
        label.style.cssText = 'display:flex;align-items:center;gap:10px;padding:9px 11px;border:1px solid #e1e7ee;border-radius:10px;cursor:pointer;';
        const check = $('input', { type: 'checkbox', value: person.userId });
        check.style.cssText = 'width:18px;height:18px;';
        const textBox = $('span', {});
        textBox.append($('strong', {}, person.displayName || 'حساب مستخدم'));
        if (person.subtitle) textBox.append($('small', {}, person.subtitle));
        label.append(check,textBox); list.append(label);
      });
    };
    try {
      say(status,'جارٍ تحميل الحسابات المسموح بدعوتها…');
      const result = await invoke({ action: 'list-invite-candidates', sessionId: sessionData.sessionId });
      candidates = result.candidates || []; render();
      say(status, candidates.length ? 'حدد شخصاً واحداً أو أكثر.' : 'لا توجد حسابات متاحة للدعوة.');
    } catch (error) { say(status,error.message,true); }
    let searchTimer = null;
    search.addEventListener('input',()=>{
      if(searchTimer) clearTimeout(searchTimer);
      searchTimer=setTimeout(async()=>{
        try { const result=await invoke({action:'list-invite-candidates',sessionId:sessionData.sessionId,search:search.value.trim()}); candidates=result.candidates||[]; render(); }
        catch(error){say(status,error.message,true);}
      },320);
    });
    cancel.addEventListener('click',()=>overlay.remove());
    overlay.addEventListener('click',e=>{if(e.target===overlay)overlay.remove();});
    send.addEventListener('click',async()=>{
      const selected=[...list.querySelectorAll('input[type="checkbox"]:checked')].map(x=>x.value);
      if(!selected.length){say(status,'حدد حساباً واحداً على الأقل.',true);return;}
      send.disabled=true; say(status,'جارٍ إرسال الدعوات…');
      try {
        const result=await invoke({action:'send-invites',sessionId:sessionData.sessionId,targetUserIds:selected});
        say(status,'تم إرسال '+result.invited+' دعوة.'+(result.alreadyInvited?' ('+result.alreadyInvited+' سبق دعوتهم)':'')); 
        send.textContent='تم الإرسال ✓';
        setTimeout(()=>overlay.remove(),1100);
      } catch(error){say(status,error.message,true);send.disabled=false;}
    });
  }


  let notificationWatcherStarted = false;
  function showMeetingNotice(row, container) {
    const toast = $('article', { className: 'gsl-notice' });
    toast.style.cssText = 'background:#102c35;color:#fff;border:1px solid #31535b;border-radius:13px;padding:12px 14px;box-shadow:0 12px 35px #0004;direction:rtl;max-width:360px;';
    const title = $('strong', {}, row.title || 'إشعار اجتماع');
    const message = $('p', {}, row.message || '');
    const actions = $('div', {});
    actions.style.cssText = 'display:flex;gap:8px;margin-top:8px;';
    const close = $('button', { type:'button' }, 'إغلاق');
    close.style.cssText='border:0;border-radius:7px;padding:6px 10px;cursor:pointer;';
    const read = $('button', { type:'button' }, 'تحديد كمقروء');
    read.style.cssText='border:0;border-radius:7px;padding:6px 10px;cursor:pointer;';
    actions.append(read);
    if (row.payload?.sessionId) {
      const join = $('button', { type:'button' }, 'الانضمام إلى الاجتماع');
      join.style.cssText='border:0;border-radius:7px;padding:6px 10px;cursor:pointer;';
      join.addEventListener('click',async()=>{if(room){if(currentSession?.sessionId===row.payload.sessionId){toast.remove();return;}message.textContent='أنت داخل اجتماع مباشر حالياً. لن نقطع اتصالك؛ غادر الاجتماع الحالي يدوياً قبل الانضمام إلى اجتماع آخر.';join.disabled=true;return;}try{await getClient().from('user_notifications').update({read_at:new Date().toISOString()}).eq('id',row.id);}catch(_){}toast.remove();showHome('',row.payload.sessionId,row.payload.area || '');});
      actions.append(join);
    }
    if ('Notification' in window && Notification.permission === 'default') {
      const enable = $('button', { type:'button' }, 'تفعيل تنبيهات المتصفح');
      enable.style.cssText='border:0;border-radius:7px;padding:6px 10px;cursor:pointer;';
      enable.addEventListener('click',async()=>{try{const permission=await Notification.requestPermission();enable.textContent=permission==='granted'?'تم التفعيل':'لم يتم التفعيل';}catch(_){enable.textContent='غير متاح';}});
      actions.append(enable);
    }
    actions.append(close);toast.append(title,message,actions);container.prepend(toast);
    close.addEventListener('click',()=>toast.remove());
    read.addEventListener('click',async()=>{try{const client=getClient();await client.from('user_notifications').update({read_at:new Date().toISOString()}).eq('id',row.id);}catch(_){}toast.remove();});
    if ('Notification' in window && Notification.permission === 'granted') {
      try { const n = new Notification(row.title || 'إشعار اجتماع',{body:row.message || '',tag:'gsvt-meeting-'+row.id}); n.onclick=()=>window.focus(); } catch (_) {}
    }
  }
  async function startNotificationWatcher() {
    // Meeting notifications belong only to an authenticated student inside the virtual school.
    // The shared live-meetings script is also loaded on public pages for other meeting features.
    if (!document.getElementById('ss-dashboard') || notificationWatcherStarted || window.__GOSVT_STUDENT_MEETING_NOTICES__) return;
    const client=getClient();
    if(!client?.auth || !client?.from) return;
    notificationWatcherStarted = true;
    window.__GOSVT_STUDENT_MEETING_NOTICES__ = true;
    let container = document.getElementById('gsl-notifications');
    if(!container){container=$('div',{id:'gsl-notifications','aria-live':'polite','aria-label':'إشعارات الاجتماعات'});container.style.cssText='position:fixed;z-index:99990;top:16px;left:16px;display:grid;gap:9px;max-width:calc(100vw - 32px);';document.body.append(container);}
    const seen = new Set();
    const refreshUnread = async()=>{
      try{
        const session = await getSession();
        if (!session) { container.replaceChildren(); seen.clear(); return; }
        const {data,error}=await client.from('user_notifications').select('id,title,message,payload,created_at,read_at').is('read_at',null).order('created_at',{ascending:true}).limit(20);
        if(error)return;
        (data||[]).forEach(row=>{if(!seen.has(row.id)){seen.add(row.id);showMeetingNotice(row,container);}});
      }catch(_){}
    };
    client.auth.onAuthStateChange((event)=>{
      if(event==='SIGNED_OUT'){container.replaceChildren();seen.clear();}
      else if(event==='SIGNED_IN') refreshUnread();
    });
    await refreshUnread();
    window.setInterval(refreshUnread,15000);
  }
  function makeDialog() {
    if (dialog) return dialog;
    dialog = $('dialog', { className: 'gsl-dialog', 'aria-label': 'GO SVT Live — Meeting' });
    dialog.innerHTML = '<div class="gsl-shell"><header class="gsl-head"><div class="gsl-brand"><span class="gsl-brand-mark">●</span><div><span>GO SVT LIVE</span><h2>قاعة الاجتماعات المباشرة</h2></div></div><div class="gsl-head-actions"><span class="gsl-live-pill">LIVE</span><button type="button" class="gsl-close" aria-label="إغلاق">×</button></div></header><div class="gsl-body"></div></div>';
    document.body.append(dialog);
    const headActions = dialog.querySelector('.gsl-head-actions');
    const maximize = $('button', { type: 'button', className: 'gsl-window-action gsl-window-maximize', 'aria-label': 'تكبير شاشة الاجتماع', title: 'تكبير شاشة الاجتماع' }, '□');
    const minimize = $('button', { type: 'button', className: 'gsl-window-action gsl-window-minimize', 'aria-label': 'تصغير نافذة الاجتماع', title: 'تصغير نافذة الاجتماع' }, '▁');
    const close = dialog.querySelector('.gsl-close');
    headActions.insertBefore(maximize, close);
    headActions.insertBefore(minimize, close);
    maximize.addEventListener('click', () => {
      const active = !dialog.classList.contains('gsl-presentation');
      dialog.classList.toggle('gsl-presentation', active);
      dialog.classList.remove('gsl-ui-hidden');
      maximize.textContent = active ? '❐' : '□';
      maximize.title = active ? 'استعادة حجم النافذة' : 'تكبير شاشة الاجتماع';
      maximize.setAttribute('aria-label', maximize.title);
    });
    minimize.addEventListener('click', async () => {
      if (document.fullscreenElement) {
        try { await document.exitFullscreen(); } catch (_) {}
      }
      dialog.classList.remove('gsl-expanded');
      const compact = !dialog.classList.contains('gsl-compact');
      dialog.classList.toggle('gsl-compact', compact);
      maximize.textContent = '□';
      maximize.title = 'تكبير شاشة الاجتماع';
      maximize.setAttribute('aria-label', maximize.title);
      minimize.textContent = compact ? '▢' : '▁';
      minimize.title = compact ? 'استعادة حجم النافذة' : 'تصغير نافذة الاجتماع';
      minimize.setAttribute('aria-label', minimize.title);
    });
    const syncPresentationMode = () => {
      const active = !!document.fullscreenElement || dialog?.classList.contains('gsl-expanded');
      dialog?.classList.toggle('gsl-presentation', active);
      if (!active) {
        dialog?.classList.remove('gsl-presentation');
        if (dialog) {
          dialog.querySelectorAll('.gsl-panel-toggle').forEach(button => { button.setAttribute('aria-expanded', 'false'); button.classList.remove('is-active'); });
          dialog.querySelector('.gsl-sidebar')?.classList.remove('gsl-sidebar-open');
          dialog.querySelectorAll('.gsl-panel').forEach(panel => { panel.hidden = false; });
          const invitePanel = dialog.querySelector('.gsl-invite');
          if (invitePanel) invitePanel.hidden = !data.joinCode;
        }
      } else {
        dialog?.querySelectorAll('.gsl-panel').forEach(panel => panel.hidden = true);
        dialog?.querySelector('.gsl-invite')?.setAttribute('hidden', '');
      }
    };
    close.addEventListener('click', closeDialog);
    dialog.addEventListener('cancel', e => { e.preventDefault(); /* Keep the live room connected; use the explicit leave/close controls. */ });
    dialog.addEventListener('click', e => { if (e.target === dialog) { e.preventDefault(); /* Clicking the backdrop must not disconnect a live meeting. */ } });
    return dialog;
  }
  function leaveRoom() {
    const leavingSession = currentSession?.sessionId;
    if (leavingSession) invoke({ action: 'leave', sessionId: leavingSession }).catch(() => {});
    if (room) room.disconnect();
    room = null; currentSession = null;
  }
  function closeDialog() {
    if (closing) return;
    closing = true;
    leaveRoom();
    if (dialog?.open) dialog.close();
    if (dialog) { dialog.querySelectorAll('.gsl-invite-picker').forEach(node => node.remove()); dialog.querySelector('.gsl-body').replaceChildren(); }
    closing = false;
  }
  function showHome(message = '', invitedSessionId = '', invitedArea = '') {
    const d = makeDialog(), body = d.querySelector('.gsl-body');
    body.replaceChildren();
    const intro = $('div', { className: 'gsl-home-hero' });
    intro.append($('span', { className: 'gsl-eyebrow' }, 'GO SVT · CONNECT & COLLABORATE'),
      $('h3', {}, 'اجعل التعلم والتعاون أكثر تفاعلاً'),
      $('p', {}, 'أنشئ قاعة مباشرة أو انضم إلى اجتماع قائم. ستجد داخل القاعة أدوات الصوت والصورة ومشاركة الشاشة والدردشة.'));
    const status = $('p', { className: 'gsl-status', role: 'status', 'aria-live': 'polite' }, message);
    const cards = $('div', { className: 'gsl-home-grid' });
    const hostForm = $('form', { className: 'gsl-form gsl-create-card' });
    hostForm.innerHTML = '<span class="gsl-card-icon">＋</span><h3>إنشاء اجتماع</h3><p class="gsl-card-desc">ابدأ اجتماعاً جديداً وادعُ المشاركين برمز خاص.</p><label>عنوان الاجتماع<input name="title" minlength="3" maxlength="140" required placeholder="مثلاً: مراجعة درس المناعة"></label>' + (!isTeacher && !isSchoolTeacher ? (isExam ? '<label>الفضاء<input value="التحضير للامتحان المهني" disabled><input type="hidden" name="area" value="professional-exam"></label>' : '<label>الفضاء<select name="area"><option value="student-space">مساحة التلميذ</option><option value="professional-exam">التحضير للامتحان المهني</option></select></label>') : '') + '<button class="gsl-primary" type="submit">إنشاء الاجتماع الآن</button>';
    const joinForm = $('form', { className: 'gsl-form gsl-join-form' });
    const joinAreaField = isTeacher ? '' : (isExam
      ? '<input type="hidden" name="area" value="professional-exam">'
      : '<label>فضاء الاجتماع<select name="area" required><option value="student-space">مساحة التلميذ</option><option value="professional-exam">التحضير للامتحان المهني</option></select></label>');
    joinForm.innerHTML = '<span class="gsl-card-icon">↗</span><h3>الانضمام إلى اجتماع</h3><p class="gsl-card-desc">أدخل معرّف الاجتماع. الحسابات التي تلقت دعوة مباشرة يمكنها الانضمام دون رمز.</p>' + joinAreaField + '<label>رمز الدعوة (اختياري للمدعوين)<input name="code" maxlength="10" autocomplete="off" placeholder="10 أحرف وأرقام" dir="ltr"></label><label>معرّف الاجتماع<input name="session" required autocomplete="off" placeholder="معرّف الاجتماع" dir="ltr"></label><button class="gsl-secondary" type="submit">الانضمام إلى الاجتماع</button><p class="gsl-hint">يمكنك الانضمام برمز الدعوة أو باستخدام الدعوة المرتبطة بحسابك.</p>';
    hostForm.addEventListener('submit', async e => {
      e.preventDefault();
      const submit = hostForm.querySelector('button'); submit.disabled = true; say(status, 'جارٍ إنشاء الاجتماع وتأمين الاتصال…');
      try {
        const fd = new FormData(hostForm);
        const data = await invoke({ action: 'create', title: fd.get('title'), area: fd.get('area'), teacherAssignmentId: isSchoolTeacher ? (window.GOSVTLiveAssignmentId || '') : undefined });
        currentSession = data;
        await enterRoom(data);
      } catch (err) { say(status, err.message, true); submit.disabled = false; }
    });
    if (invitedSessionId) joinForm.querySelector('[name=session]').value = invitedSessionId;
    if (invitedArea) { const areaField = joinForm.querySelector('[name=area]'); if (areaField) areaField.value = invitedArea; }
    joinForm.addEventListener('submit', async e => {
      e.preventDefault();
      const submit = joinForm.querySelector('button'); submit.disabled = true; say(status, 'جارٍ التحقق من الدعوة…');
      try {
        const fd = new FormData(joinForm);
        const data = await invoke({ action: 'join', sessionId: fd.get('session').trim(), joinCode: fd.get('code').trim(), area: isTeacher ? undefined : (fd.get('area') || (isExam ? 'professional-exam' : 'student-space')) });
        currentSession = data; await enterRoom(data);
      } catch (err) { say(status, err.message, true); submit.disabled = false; }
    });
    cards.append(hostForm, joinForm);
    body.append(intro, status, cards);
    if (!d.open) d.showModal();
  }
  async function enterRoom(data) {
    const { Room, RoomEvent, Track } = await sdk();
    const d = makeDialog(), body = d.querySelector('.gsl-body');
    body.replaceChildren();
    const title = data.title || 'اجتماع GO SVT Live';
    const top = $('div', { className: 'gsl-room-top' });
    const heading = $('div', { className: 'gsl-room-title' });
    heading.append($('span', { className: 'gsl-eyebrow' }, data.role === 'host' ? 'أنت مضيف الاجتماع' : 'أنت مشارك في الاجتماع'), $('h3', {}, title));
    const connection = $('span', { className: 'gsl-connection is-connecting', role: 'status' }, 'جارٍ الاتصال…');
    top.append(heading, connection);
    const invite = $('section', { className: 'gsl-invite', hidden: !data.joinCode });
    if (data.joinCode) {
      const inviteText = $('div', { className: 'gsl-invite-copy' });
      inviteText.append($('strong', {}, 'رمز الدعوة'), $('code', {}, data.joinCode));
      const sessionText = $('div', { className: 'gsl-invite-copy' });
      sessionText.append($('strong', {}, 'معرّف الاجتماع'), $('code', {}, data.sessionId));
      const copyCode = $('button', { type: 'button', className: 'gsl-copy' }, 'نسخ الرمز');
      const copyId = $('button', { type: 'button', className: 'gsl-copy' }, 'نسخ المعرّف');
      const copyAll = $('button', { type: 'button', className: 'gsl-copy gsl-copy-all' }, 'نسخ الدعوة كاملة');
      copyCode.addEventListener('click', () => copyValue(data.joinCode, copyCode));
      copyId.addEventListener('click', () => copyValue(data.sessionId, copyId));
      copyAll.addEventListener('click', () => copyValue('دعوة اجتماع GO SVT Live\nالعنوان: ' + title + '\nمعرّف الاجتماع: ' + data.sessionId + '\nرمز الدعوة: ' + data.joinCode + '\nافتح الفضاء المناسب في GO SVT Maroc ثم اختر الانضمام إلى اجتماع.', copyAll));
      const sendInvite = $('button', { type: 'button', className: 'gsl-copy gsl-send-invite' }, 'إرسال دعوة');
      sendInvite.addEventListener('click', () => openInvitePicker(data, title));
      invite.append(inviteText, copyCode, sessionText, copyId, copyAll, sendInvite);
    }
    const workspace = $('div', { className: 'gsl-workspace' });
    const main = $('main', { className: 'gsl-main' });
    const stage = $('div', { className: 'gsl-stage', 'aria-label': 'شاشة المشاركين' });
    const empty = $('div', { className: 'gsl-stage-empty' });
    empty.append($('span', {}, '🎥'), $('strong', {}, 'في انتظار تشغيل الكاميرا'), $('small', {}, 'سيظهر المشاركون هنا عند تشغيل الصوت أو الصورة.'));
    stage.append(empty);
    const sidebar = $('aside', { className: 'gsl-sidebar' });
    const peoplePanel = $('section', { className: 'gsl-panel gsl-participants-panel' });
    const peopleHeader = $('div', { className: 'gsl-panel-heading' });
    const peopleCount = $('span', { className: 'gsl-count' }, '0');
    peopleHeader.append($('h4', {}, 'المشاركون'), peopleCount);
    const recordingBanner = $('div', { className: 'gsl-recording-banner', role: 'status', 'aria-live': 'assertive', hidden: true });
    recordingBanner.style.cssText = 'margin:10px 0;padding:12px 16px;border:1px solid #d97706;border-radius:12px;background:#fff7ed;color:#7c2d12;font-weight:700;text-align:center;';
    const moderationBar = $('div', { className: 'gsl-moderation-bar', hidden: data.role !== 'host' });
    const muteAll = $('button', { type: 'button', className: 'gsl-moderation-action' }, 'كتم ميكروفونات الجميع');
    const lockCamerasAll = $('button', { type: 'button', className: 'gsl-moderation-action' }, 'إيقاف كاميرات الجميع');
    moderationBar.append(muteAll, lockCamerasAll);
    const people = $('div', { className: 'gsl-people', 'aria-live': 'polite' });
    peoplePanel.append(peopleHeader, moderationBar, people);
    const chat = $('section', { className: 'gsl-panel gsl-chat' });
    const chatHeader = $('div', { className: 'gsl-panel-heading' });
    chatHeader.append($('h4', {}, 'محادثة الاجتماع'), $('span', { className: 'gsl-chat-secure' }, '● مباشرة'));
    const log = $('div', { className: 'gsl-chat-log', role: 'log', 'aria-live': 'polite', 'aria-label': 'رسائل الاجتماع' });
    const chatForm = $('form', { className: 'gsl-chat-form' });
    chatForm.innerHTML = '<input name="message" maxlength="500" required placeholder="اكتب رسالة…" aria-label="رسالة الدردشة"><button type="submit" aria-label="إرسال الرسالة">➤</button>';
    chat.append(chatHeader, log, chatForm);
    sidebar.append(peoplePanel, chat);
    main.append(stage);
    workspace.append(main, sidebar);
    const controls = $('footer', { className: 'gsl-controls' });
    const recordStart = $('button', { type: 'button', className: 'gsl-control gsl-record-start' }, '● بدء التسجيل');
    const recordStop = $('button', { type: 'button', className: 'gsl-control gsl-record-stop', hidden: true }, '■ إيقاف التسجيل');
    const recordCheck = $('button', { type: 'button', className: 'gsl-control gsl-record-check', hidden: true }, '↻ التحقق من حفظ التسجيل');
    recordStart.style.cssText = 'border:1px solid #dc2626;color:#b91c1c;';
    recordStop.style.cssText = 'border:1px solid #dc2626;background:#fee2e2;color:#991b1b;';
    recordCheck.style.cssText = 'border:1px solid #2563eb;color:#1d4ed8;';
    let recordingActive = false, recordingId = null;
    const participantsToggle = $('button', { type: 'button', className: 'gsl-control gsl-panel-toggle', 'aria-expanded': 'false' }, '👥 المشاركون');
    const chatToggle = $('button', { type: 'button', className: 'gsl-control gsl-panel-toggle', 'aria-expanded': 'false' }, '💬 المحادثة');
    const inviteToggle = $('button', { type: 'button', className: 'gsl-control gsl-panel-toggle', 'aria-expanded': 'false' }, '🔗 الدعوة');
    const fullscreen = $('button', { type: 'button', className: 'gsl-control gsl-fullscreen' }); fullscreen.innerHTML = '⛶ <span>ملء الشاشة</span>';
    const resizeWindow = $('button', { type: 'button', className: 'gsl-control gsl-resize-window', 'aria-pressed': 'false' }); resizeWindow.innerHTML = '▱ <span>تصغير النافذة</span>';
    // YouTube-like stage gesture: two clicks/taps toggle a viewport-filling presentation mode.
    let lastStageTap = 0, lastGestureAt = 0, uiHideTimer = null;
    const setPresentationMode = async active => {
      // Use the browser Fullscreen API when available; CSS viewport mode remains the safe fallback.
      try {
        if (active && !document.fullscreenElement && d.requestFullscreen) await d.requestFullscreen();
        else if (!active && document.fullscreenElement === d && document.exitFullscreen) await document.exitFullscreen();
      } catch (_) { /* CSS presentation mode still fills the available viewport. */ }
      d.classList.toggle('gsl-presentation', active);
      d.classList.remove('gsl-ui-hidden');
      fullscreen.querySelector('span').textContent = active ? 'إنهاء ملء الشاشة' : 'ملء الشاشة';
      fullscreen.setAttribute('aria-pressed', String(active));
      if (!active) {
        sidebar.classList.remove('gsl-sidebar-open');
        [peoplePanel, chat, invite].forEach(panel => { panel.hidden = panel === invite ? !data.joinCode : false; });
        [participantsToggle, chatToggle, inviteToggle].forEach(button => {
          button.setAttribute('aria-expanded', 'false');
          button.classList.remove('is-active');
        });
      } else {
        [peoplePanel, chat, invite].forEach(panel => panel.hidden = true);
      }
      scheduleUiHide();
    };
    const toggleStageFullscreen = () => {
      lastGestureAt = Date.now();
      void setPresentationMode(!d.classList.contains('gsl-presentation'));
    };
    const scheduleUiHide = () => {
      clearTimeout(uiHideTimer);
      if (!d.classList.contains('gsl-presentation')) return;
      uiHideTimer = setTimeout(() => d.classList.add('gsl-ui-hidden'), 2600);
    };
    const revealPresentationUi = () => {
      if (!d.classList.contains('gsl-presentation')) return;
      d.classList.remove('gsl-ui-hidden');
      scheduleUiHide();
    };
    stage.addEventListener('dblclick', event => {
      if (event.target.closest('button, a, input, select, textarea')) return;
      event.preventDefault();
      if (Date.now() - lastGestureAt > 500) toggleStageFullscreen();
    });
    stage.addEventListener('pointerup', event => {
      if (event.pointerType !== 'touch' || event.target.closest('button, a, input, select, textarea')) return;
      const now = Date.now();
      if (now - lastStageTap < 380) {
        event.preventDefault();
        lastStageTap = 0;
        toggleStageFullscreen();
      } else lastStageTap = now;
    });
    d.addEventListener('pointermove', revealPresentationUi, { passive: true });
    d.addEventListener('pointerdown', revealPresentationUi, { passive: true });
    d.addEventListener('keydown', revealPresentationUi);
    document.addEventListener('fullscreenchange', () => {
      if (document.fullscreenElement === d) return;
      if (d.classList.contains('gsl-presentation') && !document.fullscreenElement) {
        d.classList.remove('gsl-presentation', 'gsl-ui-hidden');
        fullscreen.setAttribute('aria-pressed', 'false');
        fullscreen.querySelector('span').textContent = 'ملء الشاشة';
      }
    });
    const mic = $('button', { type: 'button', className: 'gsl-control' }); mic.innerHTML = '🎙️ <span>الميكروفون</span>';
    const camera = $('button', { type: 'button', className: 'gsl-control' }); camera.innerHTML = '📷 <span>الكاميرا</span>';
    const cameraPicker = $('select', { className: 'gsl-camera-picker', 'aria-label': 'اختيار الكاميرا', title: 'اختيار كاميرا الهاتف أو الحاسوب' });
    cameraPicker.append($('option', { value: '' }, 'اختيار الكاميرا'));
    const refreshCameras = async (preferAutomatic = false) => {
      if (!navigator.mediaDevices?.enumerateDevices) {
        cameraPicker.replaceChildren($('option', { value: '' }, 'اختيار الكاميرا غير مدعوم'));
        return;
      }
      try {
        const devices = (await navigator.mediaDevices.enumerateDevices()).filter(device => device.kind === 'videoinput');
        const previous = cameraPicker.value;
        cameraPicker.replaceChildren($('option', { value: '' }, devices.length ? 'الكاميرا الافتراضية' : 'لا توجد كاميرا متاحة'));
        devices.forEach((device, index) => {
          const option = $('option', { value: device.deviceId }, device.label || ('كاميرا ' + (index + 1)));
          cameraPicker.append(option);
        });
        if (!devices.length) {
          cameraPicker.disabled = true;
          say(connection, 'لم يعثر المتصفح على كاميرا متاحة. تحقق من توصيل الكاميرا وأذوناتها.', true);
          return;
        }
        cameraPicker.disabled = false;
        let selected = devices.find(device => device.deviceId === previous);
        if (preferAutomatic && devices.length > 1) {
          // Avoid a disconnected virtual Iriun device whenever a physical camera is also available.
          selected = devices.find(device => !/iriun/i.test(device.label)) || devices[0];
          try {
            await room.switchActiveDevice('videoinput', selected.deviceId, true);
            cameraPicker.value = selected.deviceId;
            setConnection('تم اختيار الكاميرا المتاحة تلقائياً: ' + (selected.label || 'الكاميرا'), 'is-connected');
          } catch (switchError) {
            setConnection('اشتغلت الكاميرا الافتراضية، لكن تعذر التبديل إلى الكاميرا الأخرى: ' + (switchError.message || ''), 'is-disconnected');
          }
        } else if (selected) cameraPicker.value = selected.deviceId;
        else if (devices.length === 1) cameraPicker.value = devices[0].deviceId;
      } catch (error) {
        say(connection, 'تعذر فحص الكاميرات: ' + (error.message || 'تحقق من إذن الكاميرا'), true);
      }
    };
    cameraPicker.addEventListener('change', async () => {
      if (!cameraPicker.value || !room?.localParticipant.isCameraEnabled) return;
      cameraPicker.disabled = true;
      try {
        await room.switchActiveDevice('videoinput', cameraPicker.value, true);
        setConnection('تم تبديل الكاميرا بنجاح', 'is-connected');
      } catch (error) {
        setConnection('تعذر تشغيل الكاميرا المختارة: ' + (error.message || 'تحقق من الإذن أو اتصال الجهاز'), 'is-disconnected');
        await refreshCameras(false);
      } finally { cameraPicker.disabled = false; }
    });
    const screen = $('button', { type: 'button', className: 'gsl-control' }); screen.innerHTML = '▣ <span>مشاركة الشاشة</span>';
    const whiteboard = $('button', { type: 'button', className: 'gsl-control gsl-whiteboard' }); whiteboard.innerHTML = '▤ <span>السبورة التفاعلية</span>';
    let whiteboardLoadPromise = null;
    const ensureWhiteboard = () => {
      if (window.GOSVTWhiteboard?.open) return Promise.resolve(window.GOSVTWhiteboard);
      if (whiteboardLoadPromise) return whiteboardLoadPromise;
      whiteboardLoadPromise = new Promise((resolve, reject) => {
        const existing = document.querySelector('script[data-gsvt-whiteboard-loader]');
        const script = existing || document.createElement('script');
        script.src = new URL('/interactive-whiteboard.js?v=20261212-whiteboard-drag-v12', location.origin).href;
        script.async = true;
        script.dataset.gsvtWhiteboardLoader = 'true';
        script.onload = () => window.GOSVTWhiteboard?.open ? resolve(window.GOSVTWhiteboard) : reject(new Error('لم يتم تهيئة السبورة بعد تحميل الملف.'));
        script.onerror = () => reject(new Error('تعذر تحميل ملف السبورة التفاعلية.'));
        if (!existing) document.head.append(script);
      }).catch(error => { whiteboardLoadPromise = null; throw error; });
      return whiteboardLoadPromise;
    };
    whiteboard.addEventListener('click', async () => {
      whiteboard.disabled = true;
      const label = whiteboard.querySelector('span');
      if (label) label.textContent = 'جارٍ فتح السبورة…';
      try {
        const board = await ensureWhiteboard();
        board.open({ room, isHost: data.role === 'host', broadcastOpen: false });
        if (data.role === 'host') {
          const sent = await board.sync();
          setConnection(sent ? 'فُتحت السبورة وأُرسل أمر عرضها إلى التلاميذ المتصلين.' : 'فُتحت السبورة على جهازك، لكن تعذّر إرسال أمر عرضها. تحقق من اتصال الاجتماع.', sent ? 'is-connected' : 'is-disconnected');
        } else {
          setConnection('فُتحت السبورة على جهازك. في انتظار مزامنتها مع الأستاذ.', 'is-connected');
        }
      } catch (error) {
        setConnection(error.message || 'تعذر فتح السبورة التفاعلية. أعد المحاولة.', 'is-disconnected');
      } finally {
        whiteboard.disabled = false;
        if (label) label.textContent = 'السبورة التفاعلية';
      }
    });
    const hand = $('button', { type: 'button', className: 'gsl-control gsl-hand' }); hand.innerHTML = '✋ <span>رفع اليد</span>';
    let handRaised = false;
    const leave = $('button', { type: 'button', className: 'gsl-control gsl-leave' }); leave.innerHTML = '↗ <span>مغادرة</span>';
    const end = $('button', { type: 'button', className: 'gsl-control gsl-end' }); end.innerHTML = '■ <span>إنهاء للجميع</span>';
    fullscreen.addEventListener('click', () => { void setPresentationMode(!d.classList.contains('gsl-presentation')); });
    controls.append(participantsToggle, chatToggle, inviteToggle, mic, camera, cameraPicker, screen, whiteboard, hand);
    // Recording controls remain hidden until their server-side actions are implemented.
    controls.append(fullscreen, resizeWindow, leave);
    const presentationButtons = [participantsToggle, chatToggle, inviteToggle];
    const setPresentationPanel = (panel) => {
      const isPresentation = d.classList.contains('gsl-presentation');
      const targets = { participants: peoplePanel, chat, invite };
      const buttons = { participants: participantsToggle, chat: chatToggle, invite: inviteToggle };
      const target = targets[panel];
      const willOpen = target.hidden;
      Object.entries(targets).forEach(([key, node]) => {
        node.hidden = true;
        buttons[key].setAttribute('aria-expanded', 'false');
        buttons[key].classList.remove('is-active');
      });
      if (willOpen) {
        target.hidden = false;
        buttons[panel].setAttribute('aria-expanded', 'true');
        buttons[panel].classList.add('is-active');
        if (panel !== 'invite') sidebar.classList.add('gsl-sidebar-open');
      } else if (isPresentation) sidebar.classList.remove('gsl-sidebar-open');
    };
    participantsToggle.addEventListener('click', () => setPresentationPanel('participants'));
    chatToggle.addEventListener('click', () => setPresentationPanel('chat'));
    inviteToggle.addEventListener('click', () => setPresentationPanel('invite'));
    if (data.role === 'host') controls.append(end);
    body.append(top, recordingBanner, invite, workspace, controls);
    room = new Room({ adaptiveStream: true, dynacast: true, publishDefaults: { videoCodec: 'vp8' } });
    const sendRecordingNotice = async state => {
      const messages = {
        starting: 'تنبيه: طلب الأستاذ بدء التسجيل. لن يبدأ الالتقاط إلا بعد تأكيد خدمة التسجيل.',
        recording: 'تنبيه: التسجيل نشط الآن. يتم تسجيل الصوت والصورة ومشاركة الشاشة المنشورة.',
        stopping: 'تنبيه: أوقف الأستاذ التسجيل. يجري الآن حفظ الملف.',
        failed: 'تنبيه: تعذر بدء التسجيل؛ لم يتم تسجيل هذا الاجتماع.'
      };
      recordingBanner.hidden = false;
      recordingBanner.textContent = messages[state] || messages.starting;
      recordingBanner.classList.toggle('is-recording', state === 'recording');
      await room.localParticipant.publishData(new TextEncoder().encode(JSON.stringify({ type: 'recording_notice', state })), { reliable: true });
    };
    recordStart.addEventListener('click', async () => {
      if (!room || recordingActive || !(window.GOSVTAuditDialog && await window.GOSVTAuditDialog.confirm({ title: 'بدء تسجيل الاجتماع', message: 'سيتم تسجيل الاجتماع وحفظ الصوت والصورة ومشاركة الشاشة المنشورة. سيظهر إشعار لجميع المشاركين. هل تريد البدء؟', confirmLabel: 'بدء التسجيل', cancelLabel: 'إلغاء' }))) return;
      recordStart.disabled = true;
      try {
        await sendRecordingNotice('starting');
        const started = await invoke({ action: 'recording-start', sessionId: data.sessionId });
        recordingId = started.recordingId;
        recordingActive = true;
        try { await sendRecordingNotice('recording'); } catch (_) {}
        recordStart.hidden = true;
        recordStop.hidden = false;
      } catch (err) {
        try { await sendRecordingNotice('failed'); } catch (_) {}
        recordingBanner.textContent = 'لم يبدأ التسجيل: ' + (err.message || 'تعذر تشغيل خدمة التسجيل.');
        recordingBanner.classList.remove('is-recording');
        recordStart.disabled = false;
      }
    });
    recordCheck.addEventListener('click', async () => {
      if (!recordingId) return;
      recordCheck.disabled = true;
      let popup = null;
      try {
        popup = window.open('about:blank', '_blank');
        const refreshed = await invoke({ action: 'recording-refresh', sessionId: data.sessionId, recordingId });
        if (refreshed.status === 'ready') {
          const download = await invoke({ action: 'recording-download', sessionId: data.sessionId, recordingId });
          recordingBanner.textContent = 'اكتمل حفظ التسجيل. بدأ تنزيل الملف.';
          if (popup) popup.location.href = download.url;
          else location.href = download.url;
          recordCheck.hidden = true;
        } else {
          if (popup) popup.close();
          recordingBanner.textContent = refreshed.status === 'failed'
            ? 'تعذر إكمال التسجيل. يرجى مراجعة سجل الخدمة.'
            : 'لا يزال الملف قيد الحفظ. أعد التحقق بعد قليل.';
        }
      } catch (err) {
        if (popup) popup.close();
        recordingBanner.textContent = 'تعذر التحقق من التسجيل: ' + (err.message || 'حاول مجدداً.');
      } finally { recordCheck.disabled = false; }
    });
    recordStop.addEventListener('click', async () => {
      if (!room || !recordingActive || !(window.GOSVTAuditDialog && await window.GOSVTAuditDialog.confirm({ title: 'إيقاف تسجيل الاجتماع', message: 'هل تريد إيقاف التسجيل؟ سيبدأ حفظ الملف بعد الإيقاف.', confirmLabel: 'إيقاف التسجيل', cancelLabel: 'متابعة التسجيل' }))) return;
      recordStop.disabled = true;
      try {
        await sendRecordingNotice('stopping');
        const stopped = await invoke({ action: 'recording-stop', sessionId: data.sessionId });
        recordingId = stopped.recordingId || recordingId;
        recordingActive = false;
        recordStop.hidden = true;
        recordStart.hidden = false;
        recordStart.disabled = true;
        recordCheck.hidden = false;
        recordingBanner.textContent = 'تم إيقاف التسجيل. يجري الآن حفظ الملف ومعالجته.';
      } catch (err) {
        recordingBanner.textContent = 'تعذر إيقاف التسجيل: ' + (err.message || 'حاول مجدداً.');
        recordStop.disabled = false;
      }
    });
    const tiles = new Map(), participants = new Map();
    const moderationLocks = new Map();
    let allMicLocked = false, allCameraLocked = false;
    const updateCount = () => { peopleCount.textContent = String(participants.size); };
    const participantLabel = p => String(p?.name || p?.metadata?.displayName || (p?.isLocal ? 'أنت' : 'مشارك')).trim() || 'مشارك';
    const updateParticipant = p => {
      const key = p.sid || p.identity;
      let item = participants.get(key);
      if (!item) {
        item = $('div', { className: 'gsl-person' });
        item.dataset.identity = key;
        const avatar = $('span', { className: 'gsl-avatar' }, participantLabel(p).slice(0,1).toUpperCase());
        const info = $('span', { className: 'gsl-person-info' });
        info.append($('strong', {}, participantLabel(p)), $('small', {}, p.isLocal ? 'أنت' : 'متصل'));
        const state = $('span', { className: 'gsl-person-state' }, '●');
        item.append(avatar, info, state);
        let micControl = null, cameraControl = null;
        if (data.role === 'host' && !p.isLocal) {
          const controlsBox = $('div', { className: 'gsl-person-moderation' });
          micControl = $('button', { type: 'button', className: 'gsl-person-action' }, 'كتم');
          cameraControl = $('button', { type: 'button', className: 'gsl-person-action' }, 'إيقاف الصورة');
          micControl.addEventListener('click', async () => {
            const locked = !(moderationLocks.get(p.identity)?.microphone);
            micControl.disabled = true;
            try { await moderateParticipant(p.identity, 'microphone', locked); }
            catch (err) { setConnection(err.message || 'تعذر التحكم في الميكروفون', 'is-disconnected'); }
            finally { micControl.disabled = false; }
          });
          cameraControl.addEventListener('click', async () => {
            const locked = !(moderationLocks.get(p.identity)?.camera);
            cameraControl.disabled = true;
            try { await moderateParticipant(p.identity, 'camera', locked); }
            catch (err) { setConnection(err.message || 'تعذر التحكم في الكاميرا', 'is-disconnected'); }
            finally { cameraControl.disabled = false; }
          });
          controlsBox.append(micControl, cameraControl); item.append(controlsBox);
        }
        if (data.role === 'host' && !p.isLocal) {
          const remove = $('button', { type: 'button', className: 'gsl-remove-person', 'aria-label': 'إزالة المشارك' }, 'إزالة');
          remove.addEventListener('click', async () => {
            if (!(window.GOSVTAuditDialog && await window.GOSVTAuditDialog.confirm({ title: 'إزالة مشارك', message: 'هل تريد إخراج هذا المشارك من الاجتماع؟', confirmLabel: 'إخراج المشارك', cancelLabel: 'إلغاء' }))) return;
            remove.disabled = true;
            try {
              await invoke({ action: 'remove-participant', sessionId: currentSession.sessionId, targetIdentity: p.identity });
              remove.textContent = 'تم الطلب';
            } catch (err) {
              setConnection(err.message || 'تعذرت إزالة المشارك', 'is-disconnected');
              remove.disabled = false;
            }
          });
          item.append(remove);
        }
        people.append(item); participants.set(key, { item, participant: p, state, micControl, cameraControl });
      }
      const record = participants.get(key);
      record.participant = p;
      record.state.textContent = p.isMicrophoneEnabled ? '🎙️' : '🔇';
      record.item.classList.toggle('is-muted', !p.isMicrophoneEnabled);
      const locks = moderationLocks.get(p.identity) || {};
      if (record.micControl) record.micControl.textContent = locks.microphone ? 'السماح بالصوت' : 'كتم الصوت';
      if (record.cameraControl) record.cameraControl.textContent = locks.camera ? 'السماح بالكاميرا' : 'إيقاف الصورة';
      updateCount();
    };
    const removeParticipant = p => {
      const key = p.sid || p.identity, record = participants.get(key);
      if (record) record.item.remove();
      participants.delete(key);
      for (const [tileKey, tile] of tiles) if (tile.participantKey === key) { tile.element.remove(); tiles.delete(tileKey); }
      updateCount();
    };
    const addTrack = (track, publication, participant) => {
      if (!track || !participant) return;
      const participantKey = participant.sid || participant.identity;
      if (track.kind === Track.Kind.Audio) {
        const audio = track.attach();
        audio.autoplay = true; audio.className = 'gsl-audio';
        body.append(audio);
        return;
      }
      const source = publication?.source || track.source || '';
      const tileKey = participantKey + ':' + (source || track.sid || 'video');
      if (tiles.has(tileKey)) return;
      const tile = $('article', { className: 'gsl-tile' + (String(source).toLowerCase().includes('screen') ? ' gsl-screen-tile' : '') });
      const media = track.attach();
      media.autoplay = true; media.playsInline = true;
      tile.append(media);
      const caption = $('div', { className: 'gsl-tile-caption' });
      caption.append($('span', {}, participantLabel(participant)), $('small', {}, String(source).toLowerCase().includes('screen') ? 'مشاركة الشاشة' : (participant.isLocal ? 'أنت' : 'كاميرا')));
      tile.append(caption); stage.append(tile); empty.hidden = true;
      tiles.set(tileKey, { element: tile, participantKey, track });
    };
    async function moderateParticipant(targetIdentity, source, locked) {
      await invoke({ action: 'moderate', sessionId: currentSession.sessionId, targetIdentity, source, locked });
      const locks = moderationLocks.get(targetIdentity) || {};
      locks[source] = locked; moderationLocks.set(targetIdentity, locks);
      const record = [...participants.values()].find(x => x.participant?.identity === targetIdentity);
      if (record) {
        if (source === 'microphone' && record.micControl) record.micControl.textContent = locked ? 'السماح بالصوت' : 'كتم الصوت';
        if (source === 'camera' && record.cameraControl) record.cameraControl.textContent = locked ? 'السماح بالكاميرا' : 'إيقاف الصورة';
      }
      appendMessage('إدارة الحصة', (source === 'microphone' ? 'الميكروفون' : 'الكاميرا') + (locked ? ' مقفل للمشارك' : ' متاح للمشارك') + ' ' + (record?.participant ? participantLabel(record.participant) : 'مشارك'), false);
    }
    async function moderateAll(source, locked) {
      const button = source === 'microphone' ? muteAll : lockCamerasAll;
      button.disabled = true;
      try {
        await invoke({ action: 'moderate', sessionId: currentSession.sessionId, targetIdentity: 'all', source, locked });
        if (source === 'microphone') allMicLocked = locked; else allCameraLocked = locked;
        button.textContent = source === 'microphone' ? (locked ? 'السماح بميكروفونات الجميع' : 'كتم ميكروفونات الجميع') : (locked ? 'السماح بكاميرات الجميع' : 'إيقاف كاميرات الجميع');
        for (const record of participants.values()) {
          const identity = record.participant?.identity; if (!identity || record.participant?.isLocal) continue;
          const locks = moderationLocks.get(identity) || {}; locks[source] = locked; moderationLocks.set(identity, locks);
          if (source === 'microphone' && record.micControl) record.micControl.textContent = locked ? 'السماح بالصوت' : 'كتم الصوت';
          if (source === 'camera' && record.cameraControl) record.cameraControl.textContent = locked ? 'السماح بالكاميرا' : 'إيقاف الصورة';
        }
      } catch (err) { setConnection(err.message || 'تعذر تنفيذ التحكم الجماعي', 'is-disconnected'); }
      finally { button.disabled = false; }
    }
    muteAll.addEventListener('click', () => moderateAll('microphone', !allMicLocked));
    lockCamerasAll.addEventListener('click', () => moderateAll('camera', !allCameraLocked));
    const removeTrack = track => {
      track.detach().forEach(el => el.remove());
      for (const [key, tile] of tiles) if (tile.track === track) { tile.element.remove(); tiles.delete(key); }
      if (!tiles.size) empty.hidden = false;
    };
    room.on(RoomEvent.TrackSubscribed, (track, publication, participant) => addTrack(track, publication, participant));
    room.on(RoomEvent.TrackUnsubscribed, track => removeTrack(track));
    room.on(RoomEvent.TrackMuted, (publication, participant) => participant && updateParticipant(participant));
    room.on(RoomEvent.TrackUnmuted, (publication, participant) => participant && updateParticipant(participant));
    room.on(RoomEvent.ParticipantConnected, p => {
      updateParticipant(p);
      if (data.role === 'host') {
        if (window.GOSVTWhiteboard?.isOpen?.()) window.GOSVTWhiteboard.sync().catch(() => {});
        if (allMicLocked) moderateParticipant(p.identity, 'microphone', true).catch(err => setConnection(err.message || 'تعذر تطبيق كتم الميكروفون على المشارك الجديد', 'is-disconnected'));
        if (allCameraLocked) moderateParticipant(p.identity, 'camera', true).catch(err => setConnection(err.message || 'تعذر إيقاف كاميرا المشارك الجديد', 'is-disconnected'));
      }
    });
    room.on(RoomEvent.ParticipantDisconnected, removeParticipant);
    room.on(RoomEvent.DataReceived, (payload, participant) => {
      const raw = new TextDecoder().decode(payload);
      let packet = null;
      try { packet = JSON.parse(raw); } catch (_) {}
      if (packet?.type === 'gsvt-wb-open' && packet.board === 'gosvt' && data.role !== 'host') {
        // The host's open command must open the board on each attendee device.
        // Do not rebroadcast it from attendees, preventing an event loop.
        if (participant?.identity) {
          const ensureBoard = window.GOSVTWhiteboard?.open
            ? Promise.resolve(window.GOSVTWhiteboard)
            : new Promise((resolve, reject) => {
                const existing = document.querySelector('script[data-gsvt-whiteboard-loader]');
                const script = existing || document.createElement('script');
                script.src = new URL('/interactive-whiteboard.js?v=20261212-whiteboard-drag-v12', location.origin).href;
                script.async = true;
                script.dataset.gsvtWhiteboardLoader = 'true';
                script.onload = () => window.GOSVTWhiteboard?.open ? resolve(window.GOSVTWhiteboard) : reject(new Error('Whiteboard unavailable'));
                script.onerror = () => reject(new Error('Whiteboard load failed'));
                if (!existing) document.head.append(script);
              });
          ensureBoard.then(board => board.open({ room, isHost: false, broadcastOpen: false })).catch(() => setConnection('وصل أمر فتح السبورة لكن تعذر تحميلها. أعد المحاولة.', 'is-disconnected'));
        }
        return;
      }
      // Only chat and hand-raise events belong in the chat log.
      // Whiteboard strokes, clear events, recording notices and future app packets
      // must never be rendered as raw JSON or technical payloads.
      if (packet && typeof packet === 'object' && packet.type && !['chat', 'hand', 'recording_notice'].includes(packet.type)) return;
      if (!packet && /^\s*[\[{]/.test(raw)) return;
      if (packet?.type === 'recording_notice') {
        recordingBanner.hidden = false;
        const notices = {
          starting: 'تنبيه: طلب الأستاذ بدء التسجيل. لن يبدأ الالتقاط إلا بعد تأكيد خدمة التسجيل.',
          recording: 'تنبيه: التسجيل نشط الآن. يتم تسجيل الصوت والصورة ومشاركة الشاشة المنشورة.',
          stopping: 'تنبيه: أوقف الأستاذ التسجيل. يجري الآن حفظ الملف.',
          failed: 'تنبيه: تعذر بدء التسجيل؛ لم يتم تسجيل هذا الاجتماع.'
        };
        recordingBanner.textContent = notices[packet.state] || notices.starting;
        recordingBanner.classList.toggle('is-recording', packet.state === 'recording');
        return;
      }
      if (packet?.type === 'hand') appendMessage(participantLabel(participant), packet.raised ? 'رفع يده ✋' : 'أنزل يده', false);
      else if (packet?.type === 'chat') appendMessage(participantLabel(participant), String(packet.text || ''), false);
      // Ignore whiteboard and other application packets; they are not chat messages.
    });
    room.on(RoomEvent.LocalTrackPublished, publication => addTrack(publication.track, publication, room.localParticipant));
    room.on(RoomEvent.LocalTrackUnpublished, publication => publication.track && removeTrack(publication.track));
    room.on(RoomEvent.Reconnecting, () => setConnection('يُعاد الاتصال…', 'is-connecting'));
    room.on(RoomEvent.Reconnected, () => setConnection('الاتصال مستقر', 'is-connected'));
    room.on(RoomEvent.Disconnected, () => setConnection('انقطع الاتصال', 'is-disconnected'));
    function setConnection(label, cls) {
      connection.textContent = label;
      connection.className = 'gsl-connection ' + cls;
    }
    function appendMessage(sender, message, own) {
      const line = $('div', { className: 'gsl-message' + (own ? ' is-own' : '') });
      line.append($('strong', {}, sender), $('p', {}, message), $('time', {}, new Date().toLocaleTimeString('ar-MA', { hour: '2-digit', minute: '2-digit' })));
      log.append(line); log.scrollTop = log.scrollHeight;
    }
    async function copyValue(value, button) {
      try {
        await navigator.clipboard.writeText(String(value));
        const previous = button.textContent; button.textContent = 'تم النسخ ✓';
        setTimeout(() => { button.textContent = previous; }, 1600);
      } catch (_) { say(connection, 'تعذر النسخ تلقائياً؛ حدد النص وانسخه يدوياً.', true); }
    }
    fullscreen.addEventListener('click', async () => {
      try {
        d.classList.remove('gsl-compact');
        resizeWindow.setAttribute('aria-pressed', 'false');
        resizeWindow.querySelector('span').textContent = 'تصغير النافذة';
        if (!document.fullscreenElement) {
          d.classList.remove('gsl-expanded');
          await d.requestFullscreen();
        } else await document.exitFullscreen();
      } catch (_) {
        d.classList.toggle('gsl-expanded');
        fullscreen.classList.toggle('is-active', d.classList.contains('gsl-expanded'));
      }
      fullscreen.querySelector('span').textContent = (document.fullscreenElement || d.classList.contains('gsl-expanded')) ? 'إنهاء ملء الشاشة' : 'ملء الشاشة';
      syncPresentationMode();
    });
    resizeWindow.addEventListener('click', async () => {
      if (document.fullscreenElement) {
        try { await document.exitFullscreen(); } catch (_) {}
      }
      d.classList.remove('gsl-expanded');
      const compact = !d.classList.contains('gsl-compact');
      d.classList.toggle('gsl-compact', compact);
      resizeWindow.setAttribute('aria-pressed', String(compact));
      resizeWindow.querySelector('span').textContent = compact ? 'استعادة الحجم' : 'تصغير النافذة';
      fullscreen.classList.remove('is-active');
      fullscreen.querySelector('span').textContent = 'ملء الشاشة';
      syncPresentationMode();
    });
    document.addEventListener('fullscreenchange', () => {
      if (!fullscreen.isConnected) return;
      const active = !!document.fullscreenElement;
      fullscreen.querySelector('span').textContent = active ? 'إنهاء ملء الشاشة' : 'ملء الشاشة';
      if (!active) fullscreen.classList.remove('is-active');
    });
    mic.addEventListener('click', async () => {
      mic.disabled = true;
      try { await room.localParticipant.setMicrophoneEnabled(!room.localParticipant.isMicrophoneEnabled); mic.classList.toggle('is-off', !room.localParticipant.isMicrophoneEnabled); mic.querySelector('span').textContent = room.localParticipant.isMicrophoneEnabled ? 'إيقاف الميكروفون' : 'تشغيل الميكروفون'; updateParticipant(room.localParticipant); }
      catch (err) { setConnection(err.message || 'تعذر تشغيل الميكروفون', 'is-disconnected'); }
      finally { mic.disabled = false; }
    });
    async function enableBestAvailableCamera() {
      const devices = (await navigator.mediaDevices.enumerateDevices()).filter(device => device.kind === 'videoinput');
      if (!devices.length) {
        // Let the browser ask for permission and resolve its default camera when enumeration is restricted.
        await room.localParticipant.setCameraEnabled(true);
        return null;
      }
      // Try physical/regular cameras first; virtual Iriun devices are a fallback, not the default.
      const candidates = [...devices].sort((a, b) => {
        const aVirtual = /iriun/i.test(a.label || '') ? 1 : 0;
        const bVirtual = /iriun/i.test(b.label || '') ? 1 : 0;
        return aVirtual - bVirtual;
      });
      const failures = [];
      for (const device of candidates) {
        try {
          await room.localParticipant.setCameraEnabled(true, { deviceId: device.deviceId });
          return device;
        } catch (error) {
          failures.push((device.label || 'كاميرا غير مسماة') + ': ' + (error.message || 'تعذر التشغيل'));
        }
      }
      throw new Error('لم نتمكن من تشغيل أي كاميرا متاحة. تحقق من أذونات المتصفح واتصال الكاميرا. ' + failures.join(' | '));
    }
    camera.addEventListener('click', async () => {
      camera.disabled = true;
      try {
        const enable = !room.localParticipant.isCameraEnabled;
        let selectedDevice = null;
        if (enable) selectedDevice = await enableBestAvailableCamera();
        else await room.localParticipant.setCameraEnabled(false);
        camera.classList.toggle('is-off', !room.localParticipant.isCameraEnabled);
        camera.querySelector('span').textContent = room.localParticipant.isCameraEnabled ? 'إيقاف الكاميرا' : 'تشغيل الكاميرا';
        if (enable) {
          await refreshCameras(false);
          if (selectedDevice) cameraPicker.value = selectedDevice.deviceId;
          cameraPicker.disabled = false;
          setConnection('تم تشغيل ' + (selectedDevice?.label || 'الكاميرا المتاحة على جهازك'), 'is-connected');
        } else cameraPicker.disabled = true;
      } catch (err) {
        camera.classList.add('is-off');
        camera.querySelector('span').textContent = 'تشغيل الكاميرا';
        cameraPicker.disabled = true;
        setConnection(err.message || 'تعذر تشغيل أي كاميرا. تحقق من إذن المتصفح واتصال الجهاز.', 'is-disconnected');
      } finally { camera.disabled = false; }
    });
    screen.addEventListener('click', async () => {
      screen.disabled = true;
      try { await room.localParticipant.setScreenShareEnabled(!room.localParticipant.isScreenShareEnabled); screen.classList.toggle('is-active', room.localParticipant.isScreenShareEnabled); screen.querySelector('span').textContent = room.localParticipant.isScreenShareEnabled ? 'إيقاف المشاركة' : 'مشاركة الشاشة'; }
      catch (err) { setConnection(err.message || 'تعذرت مشاركة الشاشة', 'is-disconnected'); }
      finally { screen.disabled = false; }
    });
    hand.addEventListener('click', async () => {
      if (!room) return;
      hand.disabled = true;
      try {
        handRaised = !handRaised;
        await room.localParticipant.publishData(new TextEncoder().encode(JSON.stringify({ type: 'hand', raised: handRaised })), { reliable: true });
        hand.classList.toggle('is-active', handRaised);
        hand.querySelector('span').textContent = handRaised ? 'إنزال اليد' : 'رفع اليد';
      } catch (err) {
        handRaised = !handRaised;
        setConnection(err.message || 'تعذر إرسال إشارة رفع اليد', 'is-disconnected');
      } finally { hand.disabled = false; }
    });
    chatForm.addEventListener('submit', async e => {
      e.preventDefault();
      const input = chatForm.elements.message, value = input.value.trim();
      if (!value || !room) return;
      const send = chatForm.querySelector('button'); send.disabled = true;
      try {
        await room.localParticipant.publishData(new TextEncoder().encode(JSON.stringify({ type: 'chat', text: value })), { reliable: true });
        appendMessage('أنت', value, true); input.value = '';
      } catch (err) { setConnection(err.message || 'تعذر إرسال الرسالة', 'is-disconnected'); }
      finally { send.disabled = false; input.focus(); }
    });
    leave.addEventListener('click', () => { leaveRoom(); if (dialog?.open) dialog.close(); body.replaceChildren(); });
    end.addEventListener('click', async () => {
      end.disabled = true; setConnection('جارٍ إنهاء الاجتماع…', 'is-connecting');
      try {
        if (recordingActive) {
          await sendRecordingNotice('stopping');
          recordingActive = false;
        }
        if (currentSession?.sessionId) await invoke({ action: 'end', sessionId: currentSession.sessionId });
        currentSession = null; if (room) room.disconnect(); room = null;
        if (dialog?.open) dialog.close(); body.replaceChildren();
      } catch (err) { setConnection(err.message || 'تعذر إنهاء الاجتماع', 'is-disconnected'); end.disabled = false; }
    });
    try {
      // Privacy by default: participants explicitly enable microphone/camera after joining.
      await room.connect(data.serverUrl, data.token);
      // Recording endpoints are not implemented by the current meeting functions; do not call them on join.\n      setConnection('متصل — الميكروفون والكاميرا متوقفان حتى تفعّلهما', 'is-connected');
      updateParticipant(room.localParticipant);
      room.remoteParticipants.forEach(updateParticipant);
      for (const p of [room.localParticipant, ...room.remoteParticipants.values()]) {
        p.trackPublications.forEach(pub => { if (pub.track) addTrack(pub.track, pub, p); });
      }
      mic.classList.add('is-off');
      camera.classList.add('is-off');
      cameraPicker.disabled = true;
      // Device labels become visible only after the user grants camera permission.
      mic.querySelector('span').textContent = 'تشغيل الميكروفون';
      camera.querySelector('span').textContent = 'تشغيل الكاميرا';
    } catch (err) {
      const detail = $('p', { className: 'gsl-status gsl-error', role: 'alert' }, 'تعذر الاتصال بالاجتماع: ' + (err.message || 'خطأ غير معروف'));
      body.prepend(detail);
      setConnection('تعذر الاتصال', 'is-disconnected');
      try { await invoke({ action: 'leave', sessionId: data.sessionId }); } catch (_) {}
      room.disconnect(); room = null;
      [mic, camera, screen, hand, chatForm.querySelector('button')].forEach(control => { if (control) control.disabled = true; });
    }
  }
  async function openScheduledSession(sessionId, area) {
    if (!await getSession()) throw new Error('سجّل الدخول أولاً إلى هذا الفضاء.');
    const d = makeDialog();
    if (!d.open) d.showModal();
    const body = d.querySelector('.gsl-body');
    body.replaceChildren($('p', { className: 'gsl-status', role: 'status' }, 'جارٍ التحقق من صلاحية الالتحاق بالحصة...'));
    try {
      const data = await invoke({ action: 'join', sessionId, area: area || (isExam ? 'professional-exam' : 'student-space') });
      currentSession = data;
      await enterRoom(data);
      return true;
    } catch (error) {
      body.replaceChildren(
        $('h3', {}, 'تعذر الالتحاق بالحصة'),
        $('p', { className: 'gsl-status gsl-error', role: 'alert' }, error.message || 'تعذر الاتصال بالاجتماع.'),
        $('button', { type: 'button', className: 'gsl-secondary' }, 'العودة إلى الاجتماعات')
      );
      body.querySelector('button').addEventListener('click', () => showHome());
      throw error;
    }
  }
  window.GoSVTLive = Object.freeze({ openScheduledSession });

  function addLauncher() {
    if (mounted || !document.body) return;
    if (isTeacher) { if (!document.querySelector('.tc-header') || !window.GoSVTTeacherSupabase) return; }
    else if (isExam) { if (!document.querySelector('.pexam-topbar') || document.getElementById('pexam-auth-gate')?.hidden !== true || !window.supabaseClient) return; }
    else if (isSchoolTeacher) { if (document.getElementById('ts-dashboard')?.hidden !== false || !window.supabaseClient) return; }
    else if (!document.querySelector('.gs-learning-platform') || !window.supabaseClient) return;
    const button = $('button', { type: 'button', className: 'gsl-launcher' }, '● الاجتماعات المباشرة');
    button.addEventListener('click', async () => {
      try { if (!await getSession()) throw new Error('سجّل الدخول أولاً إلى هذا الفضاء.'); showHome(); }
      catch (err) { if (window.GOSVTAuditDialog) await window.GOSVTAuditDialog.notice({ title: 'الاجتماعات المباشرة', message: err.message || 'تعذر فتح الاجتماعات المباشرة.', confirmLabel: 'حسناً' }); }
    });
    document.body.append(button); mounted = true;
  }
  function boot() {
    if (observer) observer.disconnect();
    observer = new MutationObserver(addLauncher);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden','class'] });

    // The student shell is rendered only after the account/profile lifecycle finishes.
    // Keep a bounded retry in addition to the observer so delayed auth/profile startup
    // cannot leave the launcher missing if its final DOM transition was missed.
    const retry = () => {
      addLauncher();
      if (mounted) clearInterval(timer);
    };
    const timer = setInterval(retry, 500);
    const stopRetry = () => clearInterval(timer);
    setTimeout(stopRetry, 20000);

    window.addEventListener('gosvt:auth-changed', addLauncher);
    window.addEventListener('pageshow', addLauncher);
    window.addEventListener('hashchange', addLauncher);
    addLauncher();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startNotificationWatcher, { once: true });
  else startNotificationWatcher();
})();
