(() => {
  'use strict';
  const client = window.supabaseClient;
  if (!client) return;

  const tr = (ar, fr) => {
    const language = (document.documentElement.lang || 'ar').toLowerCase();
    if (language === 'fr') return fr;
    if (language === 'en' && window.GOSVTLanguage && typeof window.GOSVTLanguage.t === 'function') {
      const translated = window.GOSVTLanguage.t(ar);
      if (translated && translated !== ar) return translated;
    }
    return ar;
  };
  const statusText = status => status === 'completed'
    ? tr('مكتمل', 'Terminé')
    : tr('قيد التقدم', 'En cours');
  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined && text !== null) node.textContent = String(text);
    if (className) node.className = className;
    return node;
  };
  const panel = (title, description) => {
    const section = el('section', null, 'gs-tutoring-progress');
    section.append(el('h3', title), el('p', description, 'gs-tp-muted'));
    return section;
  };
  const say = (host, message, bad) => {
    const node = el('p', message, bad ? 'gs-tp-message is-error' : 'gs-tp-message');
    node.setAttribute('role', 'status');
    host.append(node);
    return node;
  };
  const injectStyles = () => {
    if (document.getElementById('gs-tutoring-progress-style')) return;
    const style = el('style');
    style.id = 'gs-tutoring-progress-style';
    style.textContent = `
      .gs-tutoring-progress{display:grid;gap:10px;margin:16px 0;padding:16px;border:1px solid #dce8df;border-radius:14px;background:#f8fbf8;color:inherit}
      .gs-tutoring-progress h3{margin:0;color:#20543a}.gs-tp-muted,.gs-tp-message{margin:0;color:#66786b;font-size:.9rem}
      .gs-tp-message.is-error{color:#b42318}.gs-tp-course{display:grid;gap:8px;padding:12px;border:1px solid #e0e9e2;border-radius:11px;background:#fff}
      .gs-tp-course h4{margin:0;color:#24583b}.gs-tp-meter{height:9px;overflow:hidden;border-radius:99px;background:#e7eee8}
      .gs-tp-meter span{display:block;height:100%;background:#2c8057;border-radius:99px}
      .gs-tp-resource,.gs-tp-row{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:9px 0;border-top:1px solid #edf1ed}
      .gs-tp-resource p,.gs-tp-row p{margin:2px 0}.gs-tp-resource small,.gs-tp-row small{color:#68796d}
      .gs-tp-actions{display:flex;gap:7px;flex-wrap:wrap}.gs-tp-actions button{border:1px solid #cdded1;border-radius:8px;padding:7px 10px;background:#edf5ef;color:#20583a;font:700 13px inherit;cursor:pointer}
      .gs-tp-actions button.primary{background:#216b47;border-color:#216b47;color:#fff}.gs-tp-actions button:disabled{opacity:.55;cursor:wait}
      .gs-tp-stats{display:flex;gap:8px;flex-wrap:wrap}.gs-tp-stat{padding:7px 10px;border-radius:9px;background:#edf4ee;color:#28553a;font-size:.88rem}
      html.gs-dark .gs-tutoring-progress,html.gs-dark .gs-tp-course{background:#25372c;border-color:#405846;color:#e5f1e8}
      html.gs-dark .gs-tutoring-progress h3,html.gs-dark .gs-tp-course h4{color:#e5f1e8}
      @media(max-width:560px){.gs-tp-resource,.gs-tp-row{align-items:flex-start;flex-direction:column}}
    `;
    document.head.append(style);
  };

  async function currentUser() {
    const { data: { user }, error } = await client.auth.getUser();
    if (error || !user) throw new Error(tr('يرجى تسجيل الدخول أولاً.', 'Veuillez vous connecter.'));
    return user;
  }

  async function markStarted(resource, courseId, userId, current) {
    if (current) return current;
    const { data, error } = await client.from('tutoring_resource_progress').insert({
      resource_id: resource.id, course_id: courseId, student_id: userId, status: 'started'
    }).select('id,resource_id,course_id,student_id,status,first_accessed_at,completed_at').single();
    if (error) throw error;
    return data;
  }

  async function openResource(resource, courseId, userId, current, feedback) {
    const popup = window.open('about:blank', '_blank');
    if (popup) popup.opener = null;
    if (!popup) throw new Error(tr('اسمح بفتح النوافذ المنبثقة لعرض المورد.', 'Autorisez les fenêtres contextuelles pour ouvrir la ressource.'));
    try {
      let url = resource.external_url;
      if (resource.resource_type === 'file') {
        const { data, error } = await client.storage.from('tutoring-course-resources').createSignedUrl(resource.file_path, 300);
        if (error) throw error;
        url = data?.signedUrl;
      }
      const safe = new URL(url || '');
      if (safe.protocol !== 'https:') throw new Error(tr('رابط المورد غير آمن أو غير صالح.', 'Le lien de la ressource est invalide ou non sécurisé.'));
      popup.location.href = safe.href;
      if (!current) await markStarted(resource, courseId, userId, current);
      if (feedback) feedback.textContent = tr('تم تسجيل بدء الاطلاع على المورد.', 'Consultation enregistrée.');
    } catch (error) {
      popup.close();
      throw error;
    }
  }

  async function renderStudent(root, force) {
    if (!root || (!force && root.dataset.gsProgressMounted === 'true')) return;
    root.dataset.gsProgressMounted = 'true';
    const old = root.querySelector('.gs-tutoring-progress');
    if (old) old.remove();
    const host = panel(tr('تقدمك في موارد الدروس الخصوصية', 'Votre progression dans les ressources'),
      tr('تظهر هنا الموارد الخاصة بالعروض التي فُعّل تسجيلك وأُكد أداؤها فقط.', 'Seules les ressources des cours auxquels votre inscription et votre paiement ont été validés apparaissent ici.'));
    const anchor = root.querySelector('.gs-tutoring-grid');
    if (anchor?.parentNode) anchor.parentNode.insertBefore(host, anchor.nextSibling);
    else root.append(host);
    try {
      const user = await currentUser();
      const { data: enrollments, error: enrollmentError } = await client.from('tutoring_enrollments')
        .select('course_id,status').eq('student_id', user.id).in('status', ['active', 'completed']);
      if (enrollmentError) throw enrollmentError;
      const courseIds = [...new Set((enrollments || []).map(x => x.course_id))];
      if (!courseIds.length) {
        say(host, tr('لا توجد موارد مدفوعة متاحة بعد. ستظهر الموارد بعد تفعيل تسجيلك وتأكيد الأداء.', 'Aucune ressource payante disponible pour le moment.'));
        return;
      }
      const [courseResult, resourceResult, progressResult] = await Promise.all([
        client.from('tutoring_courses').select('id,title,teacher_label').in('id', courseIds),
        client.from('tutoring_course_resources').select('id,course_id,title,description,resource_type,file_path,file_name,external_url').in('course_id', courseIds).eq('is_published', true).order('created_at', { ascending: true }),
        client.from('tutoring_resource_progress').select('id,resource_id,course_id,status,first_accessed_at,completed_at').eq('student_id', user.id).in('course_id', courseIds)
      ]);
      for (const result of [courseResult, resourceResult, progressResult]) if (result.error) throw result.error;
      const courses = new Map((courseResult.data || []).map(x => [x.id, x]));
      const progress = new Map((progressResult.data || []).map(x => [x.resource_id, x]));
      const grouped = new Map();
      (resourceResult.data || []).forEach(resource => {
        if (!grouped.has(resource.course_id)) grouped.set(resource.course_id, []);
        grouped.get(resource.course_id).push(resource);
      });
      if (!grouped.size) {
        say(host, tr('لا توجد موارد منشورة في عروضك المفعّلة حالياً.', 'Aucune ressource publiée dans vos cours actifs.'));
        return;
      }
      grouped.forEach((resources, courseId) => {
        const course = courses.get(courseId) || {};
        const done = resources.filter(r => progress.get(r.id)?.status === 'completed').length;
        const card = el('article', null, 'gs-tp-course');
        card.append(el('h4', course.title || tr('عرض تعليمي', 'Cours')), el('p',
          (course.teacher_label ? tr('الأستاذ: ', 'Enseignant : ') + course.teacher_label + ' · ' : '') +
          done + ' / ' + resources.length + ' ' + tr('موارد مكتملة', 'ressources terminées'), 'gs-tp-muted'));
        const meter = el('div', null, 'gs-tp-meter');
        const fill = el('span'); fill.style.width = (done / resources.length * 100) + '%'; meter.append(fill); card.append(meter);
        resources.forEach(resource => {
          const record = progress.get(resource.id);
          const row = el('div', null, 'gs-tp-resource');
          const info = el('div');
          info.append(el('strong', resource.title), el('p', resource.description || resource.file_name || '', 'gs-tp-muted'),
            el('small', statusText(record?.status || 'not_started')));
          const actions = el('div', null, 'gs-tp-actions');
          const feedback = el('small');
          const open = el('button', tr('فتح المورد', 'Ouvrir'));
          open.type = 'button';
          open.addEventListener('click', async () => {
            open.disabled = true;
            try {
              await openResource(resource, courseId, user.id, record, feedback);
              if (!record) await renderStudent(root, true);
            } catch (error) { feedback.textContent = error.message || tr('تعذر فتح المورد.', 'Impossible d’ouvrir la ressource.'); }
            finally { open.disabled = false; }
          });
          actions.append(open);
          if (record?.status !== 'completed') {
            const complete = el('button', tr('تحديد كمكتمل', 'Marquer terminé'), 'primary');
            complete.type = 'button';
            complete.addEventListener('click', async () => {
              complete.disabled = true;
              try {
                const result = record
                  ? await client.from('tutoring_resource_progress').update({ status: 'completed' }).eq('id', record.id)
                  : await client.from('tutoring_resource_progress').insert({ resource_id: resource.id, course_id: courseId, student_id: user.id, status: 'completed' });
                if (result.error) throw result.error;
                await renderStudent(root, true);
              } catch (error) { feedback.textContent = error.message || tr('تعذر تحديث التقدم.', 'Impossible de mettre à jour la progression.'); complete.disabled = false; }
            });
            actions.append(complete);
          }
          row.append(info, actions, feedback); card.append(row);
        });
        host.append(card);
      });
    } catch (error) {
      say(host, error.message || tr('تعذر تحميل تقدم الموارد.', 'Impossible de charger la progression.'), true);
    }
  }

  async function renderTeacher(host) {
    if (!host || host.dataset.gsProgressMounted === 'true') return;
    const account = window.StudentAccount;
    const profile = account?.getProfile?.();
    if (profile?.role !== 'teacher') return;
    host.dataset.gsProgressMounted = 'true';
    const section = panel(tr('متابعة تقدم تلاميذك في الموارد المدفوعة', 'Progression des élèves dans les ressources payantes'),
      tr('هذه البيانات تخص عروضك التعليمية فقط.', 'Ces données concernent uniquement vos propres cours.'));
    host.append(section);
    try {
      const user = await currentUser();
      const { data: courses, error: courseError } = await client.from('tutoring_courses')
        .select('id,title').eq('teacher_id', user.id).order('created_at', { ascending: false });
      if (courseError) throw courseError;
      const ids = (courses || []).map(x => x.id);
      if (!ids.length) { say(section, tr('لا توجد عروض مرتبطة بحسابك بعد.', 'Aucun cours associé à votre compte.')); return; }
      const { data: progress, error } = await client.from('tutoring_resource_progress')
        .select('id,resource_id,course_id,student_id,status,updated_at').in('course_id', ids).order('updated_at', { ascending: false }).limit(1000);
      if (error) throw error;
      const studentIds = [...new Set((progress || []).map(x => x.student_id))];
      const resourceIds = [...new Set((progress || []).map(x => x.resource_id))];
      const [profilesResult, resourcesResult] = await Promise.all([
        studentIds.length ? client.from('profiles').select('id,display_name').in('id', studentIds) : Promise.resolve({ data: [], error: null }),
        resourceIds.length ? client.from('tutoring_course_resources').select('id,title').in('id', resourceIds) : Promise.resolve({ data: [], error: null })
      ]);
      if (profilesResult.error) throw profilesResult.error;
      if (resourcesResult.error) throw resourcesResult.error;
      const names = new Map((profilesResult.data || []).map(x => [x.id, x.display_name || tr('تلميذ', 'Élève')]));
      const titles = new Map((resourcesResult.data || []).map(x => [x.id, x.title]));
      const courseMap = new Map((courses || []).map(x => [x.id, x.title]));
      if (!progress?.length) { say(section, tr('لم يبدأ التلاميذ الاطلاع على موارد عروضك بعد.', 'Aucune progression enregistrée pour le moment.')); return; }
      const grouped = new Map();
      progress.forEach(item => {
        if (!grouped.has(item.course_id)) grouped.set(item.course_id, []);
        grouped.get(item.course_id).push(item);
      });
      grouped.forEach((items, courseId) => {
        const card = el('article', null, 'gs-tp-course');
        card.append(el('h4', courseMap.get(courseId) || tr('عرض تعليمي', 'Cours')),
          el('p', items.filter(x => x.status === 'completed').length + ' / ' + items.length + ' ' + tr('حالات مكتملة', 'éléments terminés'), 'gs-tp-muted'));
        items.forEach(item => {
          const row = el('div', null, 'gs-tp-row');
          row.append(el('strong', names.get(item.student_id) || item.student_id),
            el('span', titles.get(item.resource_id) || tr('مورد', 'Ressource')),
            el('small', statusText(item.status) + ' · ' + new Date(item.updated_at).toLocaleString(document.documentElement.lang === 'fr' ? 'fr-FR' : 'ar-MA')));
          card.append(row);
        });
        section.append(card);
      });
    } catch (error) { say(section, error.message || tr('تعذر تحميل متابعة التلاميذ.', 'Impossible de charger le suivi.'), true); }
  }

  async function renderAdmin(host, mode) {
    if (!host || host.dataset.gsProgressMounted === 'true') return;
    host.dataset.gsProgressMounted = 'true';
    const section = panel(
      tr(mode === 'manager' ? 'مؤشرات تقدم موارد الدروس الخصوصية' : 'متابعة تقدم التلاميذ في موارد الدروس الخصوصية',
        mode === 'manager' ? 'Indicateurs de progression des cours particuliers' : 'Suivi de progression des élèves'),
      tr('متابعة مركزية للعروض المدفوعة؛ لا تتغير بها الموارد المجانية أو واجهاتها.', 'Vue centrale des cours payants uniquement.'));
    if (mode === 'manager') host.append(section);
    else host.append(section);
    try {
      const user = await currentUser();
      const { data: role, error: roleError } = await client.from('profiles').select('role').eq('id', user.id).maybeSingle();
      if (roleError) throw roleError;
      if (role?.role !== 'admin') throw new Error(tr('هذه البيانات متاحة للمدير فقط.', 'Accès réservé à l’administration.'));
      const { data: progress, error } = await client.from('tutoring_resource_progress')
        .select('id,resource_id,course_id,student_id,status,updated_at').order('updated_at', { ascending: false }).limit(1000);
      if (error) throw error;
      const ids = [...new Set((progress || []).map(x => x.course_id))];
      const students = [...new Set((progress || []).map(x => x.student_id))];
      const resources = [...new Set((progress || []).map(x => x.resource_id))];
      const [coursesResult, profilesResult, resourcesResult] = await Promise.all([
        ids.length ? client.from('tutoring_courses').select('id,title').in('id', ids) : Promise.resolve({ data: [], error: null }),
        students.length ? client.from('profiles').select('id,display_name').in('id', students) : Promise.resolve({ data: [], error: null }),
        resources.length ? client.from('tutoring_course_resources').select('id,title').in('id', resources) : Promise.resolve({ data: [], error: null })
      ]);
      for (const result of [coursesResult, profilesResult, resourcesResult]) if (result.error) throw result.error;
      const courseMap = new Map((coursesResult.data || []).map(x => [x.id, x.title]));
      const nameMap = new Map((profilesResult.data || []).map(x => [x.id, x.display_name || tr('تلميذ', 'Élève')]));
      const resourceMap = new Map((resourcesResult.data || []).map(x => [x.id, x.title]));
      const completed = (progress || []).filter(x => x.status === 'completed').length;
      const stats = el('div', null, 'gs-tp-stats');
      stats.append(el('span', (progress || []).length + ' ' + tr('سجل تقدم', 'suivis'), 'gs-tp-stat'),
        el('span', completed + ' ' + tr('مورد مكتمل', 'ressources terminées'), 'gs-tp-stat'),
        el('span', students.length + ' ' + tr('تلميذاً', 'élèves'), 'gs-tp-stat'),
        el('span', ids.length + ' ' + tr('عرضاً', 'cours'), 'gs-tp-stat'));
      section.append(stats);
      if (mode !== 'manager') {
        (progress || []).forEach(item => {
          const row = el('div', null, 'gs-tp-row');
          row.append(el('strong', nameMap.get(item.student_id) || item.student_id),
            el('span', courseMap.get(item.course_id) || tr('عرض تعليمي', 'Cours')),
            el('span', resourceMap.get(item.resource_id) || tr('مورد', 'Ressource')),
            el('small', statusText(item.status) + ' · ' + new Date(item.updated_at).toLocaleString(document.documentElement.lang === 'fr' ? 'fr-FR' : 'ar-MA')));
          section.append(row);
        });
      }
      if (!(progress || []).length) say(section, tr('لا توجد سجلات تقدم بعد. ستظهر هنا بعد استخدام التلاميذ للموارد.', 'Aucun suivi enregistré pour le moment.'));
    } catch (error) { say(section, error.message || tr('تعذر تحميل مؤشرات التقدم.', 'Impossible de charger les indicateurs.'), true); }
  }

  function scan() {
    injectStyles();
    const studentRoot = document.querySelector('#panel-tutoring #gs-tutoring-student-root');
    if (studentRoot?.querySelector('.gs-tutoring')) renderStudent(studentRoot);
    const teacherHost = document.querySelector('#gs-classroom #gs-cl-content');
    if (teacherHost && window.StudentAccount?.getProfile?.()?.role === 'teacher' && teacherHost.querySelector('.gs-cl-grid, .gs-cl-card')) renderTeacher(teacherHost);
    const adminHost = document.querySelector('#tutoring-admin-panel');
    if (adminHost && !adminHost.hidden) renderAdmin(adminHost, 'admin');
  }

  const observer = new MutationObserver(scan);
  function start() {
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    scan();
    document.addEventListener('gosvt:masahati-manager-ready', event => {
      const card = event.detail?.container?.querySelector('#gs-manager-tutoring');
      if (card) renderAdmin(card.parentElement, 'manager');
    });
    document.addEventListener('gosvt:admin-session', event => {
      const host = document.querySelector('#tutoring-admin-panel');
      if (host && event.detail?.userId) renderAdmin(host, 'admin');
    });
    document.addEventListener('DOMContentLoaded', () => {
      const admin = document.querySelector('#tutoring-admin-panel');
      if (admin && !admin.hidden) renderAdmin(admin, 'admin');
    }, { once: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();