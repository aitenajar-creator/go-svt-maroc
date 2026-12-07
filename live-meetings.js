/* GO SVT Live — shared LiveKit room UI. Credentials stay on Supabase Edge Functions. */
(() => {
  'use strict';
  const VERSION = '20261207-livekit-ui-v1';
  const isTeacher = document.body?.dataset?.teacherCommunity === 'true';
  const isExam = location.pathname.includes('/professional-exam/');
  const fnName = isTeacher ? 'teacher-livekit-token' : 'livekit-token';
  let room = null, dialog = null, sdkPromise = null, currentSession = null, client = null;
  let mounted = false, observer = null;

  const $ = (tag, attrs = {}, text = '') => {
    const el = document.createElement(tag);
    Object.entries(attrs).forEach(([k,v]) => {
      if (k === 'className') el.className = v;
      else if (k === 'hidden') el.hidden = !!v;
      else if (k === 'type') el.type = v;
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

  function getClient() {
    if (isTeacher) return window.GoSVTTeacherSupabase || null;
    return window.supabaseClient || null;
  }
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
      try { const context = error.context; if (context?.json) { const detail = await context.json(); message = detail.error || message; } } catch (_) {}
      throw new Error(message);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  }

  function makeDialog() {
    if (dialog) return dialog;
    dialog = $('dialog', { className: 'gsl-dialog', 'aria-label': 'GO SVT Live' });
    dialog.innerHTML = '<div class="gsl-shell"><header class="gsl-head"><div><span>GO SVT LIVE</span><h2>الجلسات المباشرة</h2></div><button type="button" class="gsl-close" aria-label="إغلاق">×</button></header><div class="gsl-body"></div></div>';
    document.body.append(dialog);
    dialog.querySelector('.gsl-close').addEventListener('click', closeDialog);
    dialog.addEventListener('cancel', e => { e.preventDefault(); closeDialog(); });
    dialog.addEventListener('click', e => { if (e.target === dialog) closeDialog(); });
    return dialog;
  }
  function closeDialog() {
    const leavingSession = currentSession?.sessionId;
    if (leavingSession && room) invoke({ action: 'leave', sessionId: leavingSession }).catch(() => {});
    if (room) room.disconnect();
    room = null; currentSession = null;
    if (dialog?.open) dialog.close();
    if (dialog) dialog.querySelector('.gsl-body').replaceChildren();
  }
  function showHome(message = '') {
    const d = makeDialog(), body = d.querySelector('.gsl-body');
    body.replaceChildren();
    const intro = $('p', { className: 'gsl-intro' }, 'أنشئ جلسة مباشرة أو انضم إلى جلسة باستخدام رمز الدعوة. يتطلب الدخول حساباً مسجلاً في الفضاء المناسب.');
    const status = $('p', { className: 'gsl-status', role: 'status' }, message);
    const hostForm = $('form', { className: 'gsl-form' });
    hostForm.innerHTML = '<h3>إنشاء جلسة</h3><label>عنوان الجلسة<input name="title" minlength="3" maxlength="140" required placeholder="مثلاً: مراجعة درس المناعة"></label>' + (!isTeacher ? '<label>الفضاء<select name="area"><option value="student-space">مساحة التلميذ</option><option value="professional-exam">التحضير للامتحان المهني</option></select></label>' : '') + '<button class="gsl-primary" type="submit">إنشاء الجلسة وبدؤها</button>';
    const joinForm = $('form', { className: 'gsl-form gsl-join-form' });
    joinForm.innerHTML = '<h3>الانضمام إلى جلسة</h3><label>رمز الدعوة<input name="code" minlength="10" maxlength="10" required autocomplete="off" placeholder="10 أحرف وأرقام" dir="ltr"></label><label>معرّف الجلسة<input name="session" required autocomplete="off" placeholder="الصقه من دعوة المضيف" dir="ltr"></label><button class="gsl-secondary" type="submit">الانضمام</button><p class="gsl-hint">اطلب من مضيف الجلسة إرسال رمز الدعوة ومعرّف الجلسة إليك.</p>';
    hostForm.addEventListener('submit', async e => {
      e.preventDefault();
      const submit = hostForm.querySelector('button'); submit.disabled = true;
      try {
        const fd = new FormData(hostForm);
        const data = await invoke({ action: 'create', title: fd.get('title'), area: fd.get('area') });
        currentSession = data;
        await enterRoom(data);
        const invite = $('div', { className: 'gsl-invite' });
        invite.append($('strong', {}, 'رمز الدعوة: '), $('code', {}, data.joinCode), $('strong', {}, 'معرّف الجلسة: '), $('code', {}, data.sessionId));
        body.prepend(invite);
      } catch (err) { say(status, err.message, true); submit.disabled = false; }
    });
    joinForm.addEventListener('submit', async e => {
      e.preventDefault();
      const submit = joinForm.querySelector('button'); submit.disabled = true;
      try {
        const fd = new FormData(joinForm);
        const data = await invoke({ action: 'join', sessionId: fd.get('session').trim(), joinCode: fd.get('code').trim() });
        currentSession = data; await enterRoom(data);
      } catch (err) { say(status, err.message, true); submit.disabled = false; }
    });
    body.append(intro, status, hostForm, joinForm);
    d.showModal();
  }

  async function enterRoom(data) {
    const { Room, RoomEvent, Track } = await sdk();
    const d = makeDialog(), body = d.querySelector('.gsl-body');
    body.replaceChildren();
    const toolbar = $('div', { className: 'gsl-toolbar' });
    const mic = $('button', { type: 'button' }, 'إيقاف الميكروفون');
    const camera = $('button', { type: 'button' }, 'إيقاف الكاميرا');
    const screen = $('button', { type: 'button' }, 'مشاركة الشاشة');
    const end = $('button', { type: 'button', className: 'gsl-danger' }, 'إنهاء الجلسة');
    toolbar.append(mic, camera, screen, end);
    const stage = $('div', { className: 'gsl-stage' });
    const people = $('div', { className: 'gsl-people', 'aria-live': 'polite' });
    const chat = $('section', { className: 'gsl-chat' });
    const log = $('div', { className: 'gsl-chat-log', role: 'log', 'aria-live': 'polite' });
    const chatForm = $('form', { className: 'gsl-chat-form' });
    chatForm.innerHTML = '<input name="message" maxlength="500" required placeholder="اكتب رسالة للمشاركين…" aria-label="رسالة الدردشة"><button type="submit">إرسال</button>';
    chat.append($('h3', {}, 'الدردشة'), log, chatForm);
    body.append(toolbar, stage, people, chat);
    room = new Room({ adaptiveStream: true, dynacast: true });
    const addTrack = (track, participant) => {
      const el = track.attach();
      if (track.kind === Track.Kind.Video) {
        const tile = $('div', { className: 'gsl-tile' });
        tile.append(el, $('span', {}, participant.identity || 'مشارك'));
        stage.append(tile);
      } else {
        el.autoplay = true; el.className = 'gsl-audio'; body.append(el);
      }
    };
    const addParticipant = p => {
      const label = p.identity || 'مشارك';
      if (![...people.children].some(x => x.dataset.identity === label)) {
        const item = $('span', { className: 'gsl-person' }, label); item.dataset.identity = label; people.append(item);
      }
      p.trackPublications.forEach(pub => { if (pub.track) addTrack(pub.track, p); });
    };
    room.on(RoomEvent.TrackSubscribed, (track, publication, participant) => addTrack(track, participant));
    room.on(RoomEvent.TrackUnsubscribed, track => track.detach().forEach(el => el.remove()));
    room.on(RoomEvent.ParticipantConnected, addParticipant);
    room.on(RoomEvent.ParticipantDisconnected, p => { [...people.children].filter(x => x.dataset.identity === p.identity).forEach(x => x.remove()); });
    room.on(RoomEvent.DataReceived, (payload, participant) => {
      const message = new TextDecoder().decode(payload);
      const line = $('p', {}, (participant?.identity || 'مشارك') + ': ' + message);
      log.append(line); log.scrollTop = log.scrollHeight;
    });
    room.on(RoomEvent.LocalTrackPublished, publication => {
      if (publication.track) addTrack(publication.track, room.localParticipant);
    });
    mic.addEventListener('click', async () => {
      const enabled = room.localParticipant.isMicrophoneEnabled;
      await room.localParticipant.setMicrophoneEnabled(!enabled);
      mic.textContent = enabled ? 'تشغيل الميكروفون' : 'إيقاف الميكروفون';
    });
    camera.addEventListener('click', async () => {
      const enabled = room.localParticipant.isCameraEnabled;
      await room.localParticipant.setCameraEnabled(!enabled);
      camera.textContent = enabled ? 'تشغيل الكاميرا' : 'إيقاف الكاميرا';
    });
    screen.addEventListener('click', async () => {
      try {
        const enabled = room.localParticipant.isScreenShareEnabled;
        await room.localParticipant.setScreenShareEnabled(!enabled);
        screen.textContent = enabled ? 'مشاركة الشاشة' : 'إيقاف مشاركة الشاشة';
      } catch (err) { say($('p', { className: 'gsl-status' }), err.message || 'تعذرت مشاركة الشاشة'); }
    });
    chatForm.addEventListener('submit', async e => {
      e.preventDefault();
      const input = chatForm.elements.message, value = input.value.trim();
      if (!value || !room) return;
      await room.localParticipant.publishData(new TextEncoder().encode(value), { reliable: true });
      log.append($('p', {}, 'أنت: ' + value)); log.scrollTop = log.scrollHeight; input.value = '';
    });
    end.addEventListener('click', async () => {
      end.disabled = true;
      try { if (currentSession?.sessionId) await invoke({ action: 'end', sessionId: currentSession.sessionId }); }
      catch (err) { say($('p', { className: 'gsl-status' }), err.message, true); }
      currentSession = null;
      closeDialog();
    });
    try {
      await room.connect(data.serverUrl, data.token);
      await room.localParticipant.setMicrophoneEnabled(true);
      await room.localParticipant.setCameraEnabled(true);
      addParticipant(room.localParticipant);
      room.remoteParticipants.forEach(addParticipant);
      const heading = $('p', { className: 'gsl-room-heading' }, 'متصل بالجلسة · ' + (data.role === 'host' ? 'المضيف' : 'مشارك'));
      body.prepend(heading);
    } catch (err) {
      room.disconnect(); room = null;
      say($('p', { className: 'gsl-status' }), 'تعذر الاتصال بالغرفة: ' + (err.message || 'خطأ غير معروف'), true);
    }
  }

  function addLauncher() {
    if (mounted || !document.body) return;
    if (isTeacher) {
      if (!document.querySelector('.tc-header')) return;
      if (!window.GoSVTTeacherSupabase) return;
    } else if (isExam) {
      if (!document.querySelector('.pexam-topbar') || document.getElementById('pexam-auth-gate')?.hidden !== true) return;
      if (!window.supabaseClient) return;
    } else {
      if (!document.querySelector('.gs-learning-platform') || !window.supabaseClient) return;
    }
    const button = $('button', { type: 'button', className: 'gsl-launcher' }, '● الجلسات المباشرة');
    button.addEventListener('click', async () => {
      try {
        const session = await getSession();
        if (!session) throw new Error('سجّل الدخول أولاً إلى هذا الفضاء.');
        showHome();
      } catch (err) { window.alert(err.message); }
    });
    document.body.append(button);
    mounted = true;
  }
  function boot() {
    if (observer) observer.disconnect();
    observer = new MutationObserver(addLauncher);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden','class'] });
    addLauncher();
    if (isTeacher) {
      const timer = setInterval(() => { addLauncher(); if (mounted) clearInterval(timer); }, 500);
      setTimeout(() => clearInterval(timer), 15000);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
})();
