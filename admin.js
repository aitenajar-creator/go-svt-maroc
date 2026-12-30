(function () {
  'use strict';
  const client = window.supabaseClient;
  const $ = (id) => document.getElementById(id);
  const loginPanel = $('login-panel');
  const dashboard = $('dashboard');
  const loginMessage = $('login-message');
  const uploadMessage = $('upload-message');
  const MAX_FILE_SIZE = 50 * 1024 * 1024;
  const MAX_INTERACTIVE_HTML_SIZE = 10 * 1024 * 1024;
  const notify = (message, title = 'إدارة المنصة') => window.GOSVTAuditDialog
    ? window.GOSVTAuditDialog.notice({ title, message: String(message ?? ''), confirmLabel: 'حسناً' })
    : Promise.resolve();
  const confirmAction = (message, title = 'تأكيد الإجراء') => window.GOSVTAuditDialog
    ? window.GOSVTAuditDialog.confirm({ title, message: String(message ?? ''), confirmLabel: 'متابعة', cancelLabel: 'إلغاء' })
    : Promise.resolve(false);
  const ALLOWED = new Set([
    'application/pdf','application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/jpeg','image/png','image/webp'
  ]);
  const categoryLabels = {cours:'الدروس',exercices:'التمارين',examens:'الامتحانات',fiches:'الجذاذات',resumes:'الملخصات',documents:'الوثائق',ressources:'الموارد',divers:'متفرقات'};
  let currentUser = null;
  let adminSessionGeneration = 0;
  let entering = null;

  function clearAdminSession() {
    adminSessionGeneration++;
    currentUser = null;
    dashboard.hidden = true;
    loginPanel.hidden = false;
    resourceCache = []; roleRequestCache = []; accountCache = []; activityCache = [];
    pedagogicalReportRows = null;
    ['resource-list','accounts-list','accounts-table-body','role-requests-list','activity-list',
      'private-lessons-list','private-lessons-summary','platform-health-list',
      'pedagogical-reports-body','pedagogical-tracks-body','trends-table-body'].forEach(id => {
      const node = $(id); if (node) node.replaceChildren();
    });
    $('admin-identity').textContent = '';
    $('admin-password').value = '';
    const resourceEditForm = $('resource-edit-form');
    if (resourceEditForm) { resourceEditForm.reset(); resourceEditForm.hidden = true; }
    const resourceEditMessage = $('resource-edit-message');
    if (resourceEditMessage) { resourceEditMessage.textContent = ''; resourceEditMessage.className = 'message'; }
    document.dispatchEvent(new CustomEvent('gosvt:admin-session', { detail: { userId: null } }));
  }
  let resourceCache = [];
  let roleRequestCache = [];
  let roleRequestsHasMore = false;
  let roleRequestsLoading = false;
  let uploadInProgress = false;
  let pedagogicalReportRows = null;

  async function getFileSha256(file) {
    const bytes = await file.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  function message(node, text, kind) {
    node.textContent = text || '';
    node.className = 'message' + (kind ? ' ' + kind : '');
  }
  function buildResourceMetadataUpdate(item, values, replacementFile) {
    if (!item || item.is_deleted) throw new Error('لا يمكن تعديل مورد مخفي أو غير موجود.');
    const title = String(values && values.title || '').trim();
    if (title.length < 2 || title.length > 180) throw new Error('عنوان المورد يجب أن يكون بين حرفين و180 حرفاً.');
    const category = String(values && values.category || '').trim();
    if (!['cours','exercices','examens','fiches','resumes','documents','ressources','divers'].includes(category)) {
      throw new Error('تصنيف المورد غير صالح.');
    }
    const audience = String(item.audience || '');
    if (!['student','teacher','shared'].includes(audience)) {
      throw new Error('جمهور المورد الحالي غير محدد؛ تحقق من السجل قبل تعديل بياناته.');
    }
    const requiredAudience = ({ fiches: 'teacher', documents: 'teacher', ressources: 'student', divers: 'shared' })[category];
    if (requiredAudience && audience !== requiredAudience) {
      throw new Error('جمهور هذا المورد لا يطابق التصنيف المختار وفق تنظيم المنصة.');
    }
    const effectiveFile = replacementFile || item;
    const isInteractiveHtml = /\.html?$/i.test(String(effectiveFile.file_name || '')) ||
      ['text/html','application/xhtml+xml'].includes(String(effectiveFile.mime_type || ''));
    if (isInteractiveHtml && (!['exercices','examens'].includes(category) || audience !== 'student')) {
      throw new Error('ملفات HTML التفاعلية تبقى ضمن التمارين أو الامتحانات لفضاء التلميذ فقط.');
    }
    const language = String(values && values.language || '').trim() || null;
    if (language !== null && !['francais','arabe'].includes(language)) throw new Error('لغة المورد غير صالحة.');
    const studyLevel = String(values && values.study_level || '').trim() || null;
    if (studyLevel !== null && !['TC','1BAC','2BAC'].includes(studyLevel)) throw new Error('المستوى الدراسي غير صالح.');
    const studyTrack = String(values && values.study_track || '').trim() || null;
    if (studyTrack !== null && !['TCS','TCL','1BACSE','1BACSM','1BACL','2BACSVT','2BACSP','2BACSM'].includes(studyTrack)) {
      throw new Error('الشعبة أو المسلك غير صالح.');
    }
    if (['cours','exercices','examens','fiches','resumes'].includes(category) && (!language || !studyLevel)) {
      throw new Error('يرجى تحديد اللغة والمستوى لهذا التصنيف.');
    }
    const tracksByLevel = { TC: ['TCS','TCL'], '1BAC': ['1BACSE','1BACSM','1BACL'], '2BAC': ['2BACSVT','2BACSP','2BACSM'] };
    if (studyTrack !== null && (!studyLevel || !tracksByLevel[studyLevel].includes(studyTrack))) {
      throw new Error('الشعبة أو المسلك لا يطابق المستوى الدراسي المحدد.');
    }
    return { title, category, language, study_level: studyLevel, study_track: studyTrack };
  }
  function safeName(name) {
    const normalized = String(name || 'file').normalize('NFKD').replace(/\p{M}+/gu, '');
    const asciiName = normalized.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^[.-]+|[.-]+$/g, '').slice(-120).replace(/^[.-]+/g, '');
    return asciiName || 'file';
  }
  function supportedStorageMime(fileName, declaredMime, blobMime) {
    const extension = String(fileName || '').toLowerCase().split('.').pop();
    const knownTypes = {
      pdf: 'application/pdf',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    };
    if (knownTypes[extension]) return knownTypes[extension];
    return [declaredMime, blobMime].find(type =>
      typeof type === 'string' && type.trim() &&
      !['application/octet-stream', 'binary/octet-stream'].includes(type.trim().toLowerCase())
    ) || 'application/octet-stream';
  }
  function buildResourceReplacementFile(file) {
    if (!file) throw new Error('لم يتم اختيار ملف بديل.');
    const fileName = String(file.name || '').trim();
    if (!fileName) throw new Error('اسم الملف البديل غير صالح.');
    const sizeBytes = Number(file.size);
    if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) throw new Error('حجم الملف البديل غير صالح.');
    const isInteractiveHtml = /\.html?$/i.test(fileName);
    if (isInteractiveHtml && sizeBytes > MAX_INTERACTIVE_HTML_SIZE) throw new Error('حجم تمرين HTML يتجاوز 10MB.');
    if (!isInteractiveHtml && sizeBytes > MAX_FILE_SIZE) throw new Error('حجم الملف يتجاوز 50MB.');
    const mimeType = isInteractiveHtml ? 'text/html' : supportedStorageMime(fileName, file.type, file.type);
    if (!isInteractiveHtml && !ALLOWED.has(mimeType)) throw new Error('نوع الملف غير مسموح به.');
    return { file_name: fileName, mime_type: mimeType, size_bytes: sizeBytes };
  }

  function publicUrl(path) {
    return client.storage.from('site-content').getPublicUrl(path).data.publicUrl;
  }
  function storageBucketFor(item) {
    return item && item.audience === 'teacher' && String(item.storage_path || '').startsWith('private/')
      ? 'teacher-content-private' : 'site-content';
  }
  async function resourceAccessUrl(item) {
    const bucketName = storageBucketFor(item);
    const bucket = client.storage.from(bucketName);
    if (bucketName === 'teacher-content-private') {
      const { data, error } = await bucket.createSignedUrl(item.storage_path, 60);
      if (error) throw error;
      return data && data.signedUrl;
    }
    return bucket.getPublicUrl(item.storage_path).data.publicUrl;
  }
  async function openResourceItem(item, button) {
    if (!currentUser || !item || item.is_deleted || !item.storage_path || button.disabled) return;
    // Open the tab synchronously in the click gesture; then assign the short-lived URL.
    const tab = window.open('about:blank', '_blank');
    if (!tab) {
      await notify('تعذر فتح تبويب جديد. اسمح بفتح النوافذ المنبثقة لهذا الموقع ثم أعد المحاولة.');
      return;
    }
    button.disabled = true;
    const previous = button.textContent;
    button.textContent = 'جارٍ إصدار رابط آمن…';
    try {
      const url = await resourceAccessUrl(item);
      if (!url || !url.startsWith('https://')) throw new Error('تعذر إصدار رابط صالح للملف.');
      tab.location.replace(url);
    } catch (error) {
      tab.close();
      await notify('تعذر فتح الملف: ' + (error.message || String(error)));
    } finally {
      button.disabled = false;
      button.textContent = previous;
    }
  }
  async function verifyAdmin(user) {
    if (!user) return false;
    const { data, error } = await client.from('profiles').select('role,display_name').eq('id', user.id).maybeSingle();
    if (error) throw error;
    if (!data || data.role !== 'admin') return false;
    return data;
  }
  function showDenied() {
    dashboard.hidden = true;
    loginPanel.hidden = false;
    message(loginMessage, 'هذا الحساب غير مخوّل لإدارة الموقع. يرجى الدخول بحساب المدير المعتمد.', 'error');
  }
  function initAdminTabs() {
    const tabs = Array.from(document.querySelectorAll('[data-admin-tab]'));
    const panels = Array.from(document.querySelectorAll('[data-admin-tab-content], .admin-tab-content'));
    const tablist = document.getElementById('admin-tabs');
    if (tablist) tablist.setAttribute('role', 'tablist');
    tabs.forEach((tab, index) => {
      const panelId = tab.dataset.adminTab;
      tab.id = tab.id || 'admin-tab-' + panelId;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-controls', panelId);
      tab.tabIndex = index === 0 ? 0 : -1;
      const panel = document.getElementById(panelId);
      if (panel) {
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', tab.id);
        panel.tabIndex = 0;
      }
    });
    function activate(id, moveFocus = false) {
      panels.forEach(panel => { panel.hidden = panel.id !== id; });
      tabs.forEach(tab => {
        const active = tab.dataset.adminTab === id;
        tab.classList.toggle('active', active);
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
        tab.tabIndex = active ? 0 : -1;
        if (active && moveFocus) tab.focus();
      });
    }
    tabs.forEach((tab, index) => {
      if (tab.dataset.bound === 'true') return;
      tab.dataset.bound = 'true';
      tab.addEventListener('click', () => activate(tab.dataset.adminTab));
      tab.addEventListener('keydown', event => {
        const rtl = document.documentElement.dir === 'rtl';
        let nextIndex = index;
        if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = tabs.length - 1;
        else if (event.key === (rtl ? 'ArrowLeft' : 'ArrowRight')) nextIndex = (index + 1) % tabs.length;
        else if (event.key === (rtl ? 'ArrowRight' : 'ArrowLeft')) nextIndex = (index - 1 + tabs.length) % tabs.length;
        else return;
        event.preventDefault();
        activate(tabs[nextIndex].dataset.adminTab, true);
      });
    });
    document.querySelectorAll('.admin-shortcuts a[href^="#"], .admin-launch-action[href^="#"]').forEach(link => {
      if (link.dataset.shortcutBound === 'true') return;
      link.dataset.shortcutBound = 'true';
      link.addEventListener('click', event => {
        const targetId = link.getAttribute('href').slice(1);
        const matchingTab = tabs.find(tab => tab.dataset.adminTab === targetId);
        if (!matchingTab) return;
        event.preventDefault();
        activate(targetId);
        const panel = document.getElementById(targetId);
        if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
    activate('platform-home');
  }

  async function enter(user) {
    if (!user) { clearAdminSession(); return; }
    if (entering && entering.uid === user.id) return entering.promise;
    if (currentUser && currentUser.id === user.id) return;
    const generation = ++adminSessionGeneration;
    const promise = (async () => {
      const admin = await verifyAdmin(user);
      if (generation !== adminSessionGeneration) return;
      if (!admin) { clearAdminSession(); showDenied(); return; }
      currentUser = user;
      $('admin-identity').textContent = admin.display_name || user.email || '';
      loginPanel.hidden = true;
      dashboard.hidden = false;
      initAdminTabs();
      document.dispatchEvent(new CustomEvent('gosvt:admin-session', { detail: { userId: user.id } }));
      await Promise.allSettled([
        loadResources(), loadFounderProfile(), loadPlatformOverview(),
        loadAccounts(), loadRoleRequests(), loadPlatformHealth(), loadActivity(), loadPlatformTrends(), loadPedagogicalReports()
      ]);
    })();
    entering = { uid: user.id, promise };
    try { await promise; } finally { if (entering && entering.promise === promise) entering = null; }
  }
  async function loadPlatformTrends() {
    const days = Number($('trend-period').value) || 30;
    const end = new Date();
    const start = new Date(end.getTime() - days * 86400000);
    const previousStart = new Date(start.getTime() - days * 86400000);
    const iso = date => date.toISOString();
    const sources = [
      { label: 'الحسابات الجديدة', table: 'profiles' },
      { label: 'الموارد المضافة للمكتبة', table: 'site_content_items' },
      { label: 'الدروس الخاصة المضافة', table: 'private_student_lessons' },
      { label: 'التمارين المنشأة', table: 'exercises' },
      { label: 'الأقسام المنشأة', table: 'classes' },
      { label: 'طلبات تغيير الأدوار', table: 'role_change_requests' }
    ];
    const status = $('trends-message');
    const body = $('trends-table-body');
    status.textContent = 'جارٍ حساب مؤشرات النمو...';
    body.replaceChildren();
    const results = await Promise.all(sources.map(async source => {
      const countRange = async (from, to) => {
        let query = client.from(source.table).select('id', { count: 'exact', head: true })
          .gte('created_at', iso(from)).lt('created_at', iso(to));
        if (source.table === 'site_content_items') query = query.eq('is_deleted', false);
        if (source.table === 'exercises') query = query.eq('is_published', true);
        if (source.table === 'private_student_lessons') query = query.eq('is_published', true);
        const { count, error } = await query;
        if (error) throw error;
        return count ?? 0;
      };
      try {
        const [current, previous] = await Promise.all([
          countRange(start, end), countRange(previousStart, start)
        ]);
        return { label: source.label, current, previous };
      } catch (error) {
        return { label: source.label, error: error.message || String(error) };
      }
    }));
    results.forEach(result => {
      const tr = document.createElement('tr');
      const label = document.createElement('td'); label.textContent = result.label; tr.append(label);
      if (result.error) {
        const cell = document.createElement('td'); cell.colSpan = 3;
        cell.textContent = 'تعذر حساب المؤشر: ' + result.error; tr.append(cell);
      } else {
        const current = document.createElement('td'); current.textContent = String(result.current);
        const previous = document.createElement('td'); previous.textContent = String(result.previous);
        const change = document.createElement('td');
        const delta = result.current - result.previous;
        const percent = result.previous === 0 ? (result.current === 0 ? '0%' : 'جديد') : ((delta / result.previous) * 100).toFixed(1).replace(/\.0$/, '') + '%';
        change.textContent = (delta > 0 ? '+' : '') + delta + ' (' + percent + ')';
        change.className = delta > 0 ? 'trend-up' : delta < 0 ? 'trend-down' : 'trend-flat';
        tr.append(current, previous, change);
      }
      body.append(tr);
    });
    const failed = results.filter(x => x.error);
    status.textContent = 'الفترة الحالية: ' + start.toLocaleDateString('ar-MA') + ' – ' + end.toLocaleDateString('ar-MA') +
      ' · الفترة السابقة: ' + previousStart.toLocaleDateString('ar-MA') + ' – ' + start.toLocaleDateString('ar-MA') +
      (failed.length ? ' · تعذر حساب ' + failed.length + ' مؤشرات.' : ' · اكتمل الحساب بنجاح.');
    status.className = 'message ' + (failed.length ? 'error' : 'success');
  }
  let activityCache = [];
  let activityLoading = false;
  async function loadActivity() {
    if (activityLoading) return;
    activityLoading = true;
    const refreshButton = $('activity-refresh');
    if (refreshButton) { refreshButton.disabled = true; refreshButton.textContent = 'جارٍ التحديث...'; }
    try {
      const host = $('activity-list');
      const summary = $('activity-summary');
      summary.textContent = 'جارٍ تحديث سجل الأنشطة؛ ستبقى البيانات الحالية ظاهرة أثناء التحديث.';
      summary.className = 'message';
    const sources = [
      { type: 'accounts', label: 'حساب جديد', run: () => client.from('profiles').select('display_name,role,created_at').order('created_at', { ascending: false }).limit(12), map: row => ({ title: row.display_name || 'حساب جديد', detail: 'إنشاء حساب · ' + (({admin:'مدير',teacher:'أستاذ',student:'تلميذ'})[row.role] || row.role || 'دور غير محدد') }) },
      { type: 'content', label: 'مورد جديد في المكتبة', run: () => client.from('site_content_items').select('title,category,study_level,study_track,created_at,is_deleted').order('created_at', { ascending: false }).limit(12), map: row => ({ title: row.title || 'مورد دون عنوان', detail: [categoryLabels[row.category] || row.category, row.study_level, row.study_track, row.is_deleted ? 'مخفي' : 'نشط'].filter(Boolean).join(' · ') }) },
      { type: 'lessons', label: 'درس جديد لمساحة التلميذ', run: () => client.from('private_student_lessons').select('title,study_level,study_track,is_published,created_at').order('created_at', { ascending: false }).limit(12), map: row => ({ title: row.title || 'درس دون عنوان', detail: [row.study_level, row.study_track, row.is_published ? 'منشور' : 'مسودة'].filter(Boolean).join(' · ') }) },
      { type: 'requests', label: 'طلب تغيير دور', run: () => client.from('role_change_requests').select('requested_role,status,created_at').order('created_at', { ascending: false }).limit(12), map: row => ({ title: 'طلب دور ' + (({admin:'مدير',teacher:'أستاذ',student:'تلميذ'})[row.requested_role] || row.requested_role || 'غير محدد'), detail: ({pending:'قيد المراجعة',approved:'مقبول',rejected:'مرفوض'})[row.status] || row.status || 'حالة غير محددة' }) },
      { type: 'learning', label: 'تمرين جديد', run: () => client.from('exercises').select('title,is_published,created_at').order('created_at', { ascending: false }).limit(12), map: row => ({ title: row.title || 'تمرين دون عنوان', detail: row.is_published ? 'تمرين منشور' : 'مسودة' }) },
      { type: 'learning', label: 'قسم دراسي جديد', run: () => client.from('classes').select('name,academic_year,is_active,created_at').order('created_at', { ascending: false }).limit(12), map: row => ({ title: row.name || 'قسم دون اسم', detail: [row.academic_year, row.is_active ? 'نشط' : 'غير نشط'].filter(Boolean).join(' · ') }) }
    ];
    const results = await Promise.all(sources.map(async source => {
      try {
        const { data, error } = await source.run();
        if (error) return { source: source.label, error: error.message, rows: [] };
        return { source: source.label, rows: (data || []).map(row => ({ sourceKey: source.label, type: source.type, ...source.map(row), created_at: row.created_at })) };
      } catch (error) {
        return { source: source.label, error: error.message || String(error), rows: [] };
      }
    }));
    const previousCache = activityCache;
    activityCache = results.flatMap(result => result.error
      ? previousCache.filter(item => item.sourceKey === result.source)
      : result.rows
    ).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    $('activity-export').disabled = activityCache.length === 0;
    renderActivity();
    const failed = results.filter(result => result.error);
    summary.textContent = 'تم تحميل أو الاحتفاظ بـ ' + activityCache.length + ' نشاطاً' +
      (failed.length ? ' · تعذر تحديث ' + failed.length + ' مصدر، فاحتُفظ ببياناته السابقة إن توفرت: ' + failed.map(x => x.source).join('، ') : ' · جميع المصادر استجابت بنجاح') +
      '. تُعرض حتى 12 إضافة أو طلباً من كل مصدر.';
    summary.className = 'message ' + (failed.length ? 'error' : 'success');
    } finally {
      activityLoading = false;
      if (refreshButton) { refreshButton.disabled = false; refreshButton.textContent = 'تحديث ↻'; }
    }
  }
  function renderActivity() {
    const host = $('activity-list');
    const filter = $('activity-type-filter').value;
    const query = normalizeResourceSearch($('activity-search').value);
    const rows = activityCache.filter(item => {
      const text = normalizeResourceSearch(item.title + ' ' + item.detail);
      return (filter === 'all' || item.type === filter) && text.includes(query);
    });
    $('activity-summary').textContent = 'الأنشطة المطابقة: ' + rows.length + ' من أصل ' + activityCache.length + ' نشاطاً محمّلاً. يُعرض هنا حتى 60 نشاطاً؛ زر التصدير يشمل جميع النتائج المطابقة المحمّلة.';
    host.replaceChildren();
    if (!rows.length) { host.textContent = 'لا توجد أنشطة مطابقة لمعايير البحث.'; return; }
    rows.slice(0, 60).forEach(item => {
      const row = document.createElement('article');
      row.className = 'health-row activity-row';
      const info = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = item.title;
      const detail = document.createElement('small');
      detail.textContent = item.detail + ' · ' + new Date(item.created_at).toLocaleString('ar-MA');
      info.append(title, detail);
      const tag = document.createElement('span');
      tag.className = 'activity-tag';
      tag.textContent = ({content:'المكتبة',lessons:'الدروس',accounts:'الحسابات',learning:'التعلم',requests:'الطلبات'})[item.type] || 'نشاط';
      row.append(info, tag);
      host.append(row);
    });
  }
  async function loadPedagogicalReports() {
    const status = $('pedagogical-reports-message');
    const body = $('pedagogical-reports-body');
    status.textContent = 'جارٍ إعداد التقرير التربوي...';
    body.replaceChildren();
    const count = async (table, filters = []) => {
      let query = client.from(table).select('id', { count: 'exact', head: true });
      filters.forEach(([column, operator, value]) => { query = query[operator](column, value); });
      const { count: total, error } = await query;
      if (error) throw error;
      return total ?? 0;
    };
    try {
      const [lessons, exercises, resources] = await Promise.all([
        count('private_student_lessons', [['is_published','eq',true]]),
        count('exercises', [['is_published','eq',true]]),
        count('site_content_items', [['is_deleted','eq',false]])
      ]);
      $('report-total-lessons').textContent = String(lessons);
      $('report-total-exercises').textContent = String(exercises);
      $('report-total-resources').textContent = String(resources);
      const levels = ['TC','1BAC','2BAC'];
      const rows = await Promise.all(levels.map(async level => {
        const [levelLessons, levelResources] = await Promise.all([
          count('private_student_lessons', [['is_published','eq',true],['study_level','eq',level]]),
          count('site_content_items', [['is_deleted','eq',false],['study_level','eq',level]])
        ]);
        return { level, lessons: levelLessons, resources: levelResources };
      }));
      const shareCell = share => {
        const td = document.createElement('td');
        const wrap = document.createElement('div');
        wrap.className = 'report-share';
        const value = document.createElement('strong');
        value.textContent = share.toFixed(1).replace(/\.0$/, '') + '%';
        const track = document.createElement('span');
        track.className = 'report-share-track';
        const fill = document.createElement('span');
        fill.className = 'report-share-fill';
        fill.style.width = Math.max(0, Math.min(100, share)) + '%';
        track.append(fill);
        wrap.append(value, track);
        td.append(wrap);
        return td;
      };
      rows.forEach(item => {
        const tr = document.createElement('tr');
        [item.level, String(item.lessons)].forEach(value => {
          const td = document.createElement('td'); td.textContent = value; tr.append(td);
        });
        tr.append(shareCell(lessons ? item.lessons / lessons * 100 : 0));
        const resourceCell = document.createElement('td'); resourceCell.textContent = String(item.resources); tr.append(resourceCell);
        body.append(tr);
      });
      const trackBody = $('pedagogical-tracks-body');
      trackBody.replaceChildren();
      const tracks = [
        ['TC','TCS'], ['TC','TCL'],
        ['1BAC','1BACSE'], ['1BAC','1BACSM'], ['1BAC','1BACL'],
        ['2BAC','2BACSVT'], ['2BAC','2BACSP'], ['2BAC','2BACSM']
      ];
      const trackRows = await Promise.all(tracks.map(async ([level, track]) => {
        const [trackLessons, trackResources] = await Promise.all([
          count('private_student_lessons', [['is_published','eq',true],['study_level','eq',level],['study_track','eq',track]]),
          count('site_content_items', [['is_deleted','eq',false],['study_level','eq',level],['study_track','eq',track]])
        ]);
        return { level, track, lessons: trackLessons, resources: trackResources };
      }));
      pedagogicalReportRows = [
        ...rows.map(item => ({ level: item.level, track: 'كل المسالك', lessons: item.lessons, share: lessons ? Number((item.lessons / lessons * 100).toFixed(1)) : 0, resources: item.resources })),
        ...trackRows.map(item => ({ ...item, share: lessons ? Number((item.lessons / lessons * 100).toFixed(1)) : 0 }))
      ];
      $('pedagogical-reports-export').disabled = false;
      trackRows.forEach(item => {
        const tr = document.createElement('tr');
        [item.level, item.track, String(item.lessons)].forEach(value => {
          const td = document.createElement('td'); td.textContent = value; tr.append(td);
        });
        tr.append(shareCell(lessons ? item.lessons / lessons * 100 : 0));
        const resourceCell = document.createElement('td'); resourceCell.textContent = String(item.resources); tr.append(resourceCell);
        trackBody.append(tr);
      });
      status.textContent = 'تم تحديث التقرير بنجاح · الأرقام إجمالية للمحتوى المنشور فقط.';
      status.className = 'message success';
    } catch (error) {
      status.textContent = 'تعذر إكمال التقرير: ' + (error.message || String(error));
      status.className = 'message error';
    }
  }
  async function loadPlatformHealth() {
    const list = $('platform-health-list');
    const stamp = $('platform-health-time');
    list.replaceChildren();
    const checks = [
      ['profiles', 'حسابات المستخدمين', () => client.from('profiles').select('id', { count: 'exact', head: true })],
      ['student_progress', 'تقدم التلاميذ', () => client.from('student_progress').select('student_id', { count: 'exact', head: true })],
      ['student_notes', 'ملاحظات التلاميذ', () => client.from('student_notes').select('student_id', { count: 'exact', head: true })],
      ['student_study_plan', 'خطط المراجعة', () => client.from('student_study_plan').select('student_id', { count: 'exact', head: true })],
      ['student_favorites', 'المفضلة', () => client.from('student_favorites').select('student_id', { count: 'exact', head: true })],
      ['private_student_lessons', 'دروس مساحة التلميذ الخاصة', () => client.from('private_student_lessons').select('id', { count: 'exact', head: true })],
      ['site_content_items', 'مكتبة محتوى الموقع', () => client.from('site_content_items').select('id', { count: 'exact', head: true })],
      ['role_change_requests', 'طلبات تغيير الأدوار', () => client.from('role_change_requests').select('id', { count: 'exact', head: true })]
    ];
    const results = await Promise.all(checks.map(async ([key, label, run]) => {
      try {
        const result = await run();
        return { key, label, ok: !result.error, count: result.count, error: result.error && result.error.message };
      } catch (error) {
        return { key, label, ok: false, error: error.message || String(error) };
      }
    }));
    results.forEach(item => {
      const row = document.createElement('article');
      row.className = 'health-row';
      const info = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = item.label;
      const detail = document.createElement('small');
      detail.textContent = item.ok ? 'استجابة ناجحة · ' + (item.count ?? 0) + ' سجل' : 'تعذر الفحص: ' + (item.error || 'خطأ غير محدد');
      info.append(title, detail);
      const badge = document.createElement('span');
      badge.className = 'health-status ' + (item.ok ? 'ok' : 'fail');
      badge.textContent = item.ok ? 'متصل' : 'يحتاج مراجعة';
      row.append(info, badge);
      list.append(row);
    });
    const failed = results.filter(x => !x.ok).length;
    stamp.textContent = 'آخر فحص: ' + new Date().toLocaleString('ar-MA') + (failed ? ' · خدمات تحتاج مراجعة: ' + failed : ' · جميع الفحوصات ناجحة');
    stamp.className = 'message ' + (failed ? 'error' : 'success');
  }
  let accountCache = [];
  let accountsHasMore = false;
  let accountsLoading = false;
  async function loadPlatformOverview() {
    const status = $('overview-message');
    status.textContent = 'جارٍ تحديث مؤشرات المنصة...';
    const jobs = await Promise.all([
      client.from('profiles').select('id', { count: 'exact', head: true }),
      client.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student'),
      client.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'teacher'),
      client.from('classes').select('id', { count: 'exact', head: true }),
      client.from('exercises').select('id', { count: 'exact', head: true }).eq('is_published', true),
      client.from('role_change_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      client.from('private_student_lessons').select('id', { count: 'exact', head: true }).eq('is_published', true),
      client.from('site_content_items').select('id', { count: 'exact', head: true }).eq('is_deleted', false)
    ]);
    const [usersResult, studentsResult, teachersResult, classesResult, exercisesResult, requestsResult, privateLessonsResult, libraryResult] = jobs;
    const errors = jobs.filter(x => x.error).map(x => x.error.message);
    $('overview-users').textContent = usersResult.error ? '—' : String(usersResult.count ?? 0);
    $('overview-students').textContent = studentsResult.error ? '—' : String(studentsResult.count ?? 0);
    $('overview-teachers').textContent = teachersResult.error ? '—' : String(teachersResult.count ?? 0);
    $('overview-classes').textContent = classesResult.error ? '—' : String(classesResult.count ?? 0);
    $('overview-exercises').textContent = exercisesResult.error ? '—' : String(exercisesResult.count ?? 0);
    $('overview-requests').textContent = requestsResult.error ? '—' : String(requestsResult.count ?? 0);
    $('overview-private-lessons').textContent = privateLessonsResult.error ? '—' : String(privateLessonsResult.count ?? 0);
    $('overview-library').textContent = libraryResult.error ? '—' : String(libraryResult.count ?? 0);
    status.textContent = errors.length ? 'تعذر تحميل بعض المؤشرات: ' + errors.join(' | ') : 'تم تحديث المؤشرات بنجاح.';
    status.className = 'message ' + (errors.length ? 'error' : 'success');
  }
  async function loadAccounts() {
    if (accountsLoading) return;
    const previousCache = accountCache;
    const previousHasMore = accountsHasMore;
    accountCache = [];
    accountsHasMore = false;
    $('accounts-load-more').hidden = true;
    const loaded = await loadMoreAccounts(true);
    if (loaded === false) {
      accountCache = previousCache;
      accountsHasMore = previousHasMore;
      renderAccounts();
      $('accounts-message').textContent = 'تعذر تحديث الحسابات؛ احتُفظ بالقائمة السابقة ويمكن إعادة المحاولة.';
      $('accounts-message').className = 'message error';
      $('accounts-load-more').hidden = !accountsHasMore;
      $('accounts-export').disabled = accountCache.length === 0;
    }
  }
  async function loadMoreAccounts(initial = false) {
    if (accountsLoading) return;
    if (!currentUser) return false;
    accountsLoading = true;
    const button = $('accounts-load-more');
    const status = $('accounts-message');
    button.disabled = true;
    button.textContent = 'جارٍ تحميل الحسابات...';
    try {
      const from = accountCache.length;
      const to = from + 249;
      const result = await client.from('profiles').select('id,display_name,role,created_at').order('created_at', { ascending: false }).order('id', { ascending: true }).range(from, to);
      if (result.error) throw result.error;
      const batch = result.data || [];
      accountCache = accountCache.concat(batch);
      $('accounts-export').disabled = accountCache.length === 0;
      accountsHasMore = batch.length === 250;
      renderAccounts();
      status.textContent = 'تم تحميل ' + accountCache.length + ' حساباً' + (accountsHasMore ? '، ويمكن تحميل الدفعة التالية.' : '، وصلت إلى نهاية القائمة.');
      return true;
    } catch (error) {
      status.textContent = 'تعذر تحميل الحسابات: ' + (error.message || String(error));
      if (initial && !accountCache.length) $('accounts-list').textContent = 'تعذر تحميل الحسابات.';
      return false;
    } finally {
      accountsLoading = false;
      button.disabled = false;
      button.hidden = !accountsHasMore;
      button.textContent = 'تحميل 250 حساباً إضافياً ↓';
    }
  }
  function renderAccounts() {
    const list = $('accounts-list');
    const query = ($('accounts-search').value || '').trim().toLocaleLowerCase();
    const roleFilter = $('accounts-role-filter').value;
    const knownRoles = ['admin', 'teacher', 'student'];
    const rows = accountCache.filter(account => {
      const role = String(account.role || '').trim().toLocaleLowerCase();
      const matchesRole = roleFilter === 'all' ||
        (roleFilter === 'other' && !knownRoles.includes(role)) ||
        role === roleFilter;
      const searchable = (String(account.display_name || '') + ' ' + account.id + ' ' + String(account.role || '')).toLocaleLowerCase();
      return matchesRole && searchable.includes(query);
    });
    $('accounts-count').textContent = 'النتائج المطابقة: ' + rows.length + ' من أصل ' + accountCache.length + ' حساباً محمّلاً' + (accountsHasMore ? ' · توجد دفعات إضافية لم تُحمّل بعد؛ البحث يشمل الحسابات المحمّلة فقط.' : ' · تم تحميل القائمة كاملة.');
    list.replaceChildren();
    if (!rows.length) { list.textContent = 'لا توجد حسابات مطابقة لهذه المعايير.'; return; }
    rows.forEach(account => {
      const row = document.createElement('article'); row.className = 'resource-row';
      const info = document.createElement('div');
      const name = document.createElement('strong'); name.textContent = account.display_name || 'دون اسم معروض';
      const meta = document.createElement('small');
      const roleLabel = ({admin:'مدير المنصة',teacher:'أستاذ',student:'تلميذ'})[account.role] || account.role || 'غير محدد';
      meta.textContent = roleLabel + ' · ' + new Date(account.created_at).toLocaleDateString('ar-MA') + ' · ' + account.id;
      info.append(name, meta);
      const copy = document.createElement('button'); copy.type='button'; copy.className='quiet-btn'; copy.textContent='نسخ المعرّف';
      copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(account.id); copy.textContent='تم النسخ'; } catch (_) { copy.textContent='تعذر النسخ'; } });
      row.append(info, copy); list.append(row);
    });
  }
  async function loadRoleRequests() {
    if (roleRequestsLoading) return;
    const previousCache = roleRequestCache;
    const previousHasMore = roleRequestsHasMore;
    roleRequestCache = [];
    roleRequestsHasMore = false;
    $('role-requests-load-more').hidden = true;
    const loaded = await loadMoreRoleRequests(true);
    if (loaded === false) {
      roleRequestCache = previousCache;
      roleRequestsHasMore = previousHasMore;
      renderRoleRequests();
      $('role-requests-message').textContent = 'تعذر تحديث الطلبات؛ احتُفظ بالقائمة السابقة ويمكن إعادة المحاولة.';
      $('role-requests-message').className = 'message error';
      $('role-requests-load-more').hidden = !roleRequestsHasMore;
      const exportButton = $('role-requests-export');
      if (exportButton) exportButton.disabled = getFilteredRoleRequests().length === 0;
    }
  }
  async function loadMoreRoleRequests(initial = false) {
    if (roleRequestsLoading || !currentUser || (!initial && !roleRequestsHasMore)) return;
    roleRequestsLoading = true;
    const button = $('role-requests-load-more');
    if (button) {
      button.disabled = true;
      button.textContent = 'جارٍ تحميل الطلبات...';
    }
    const from = roleRequestCache.length;
    try {
      const { data, error } = await client.from('role_change_requests')
        .select('id,requested_by,target_user_id,requested_role,status,created_at,reviewed_by,reviewed_at')
        .order('created_at', { ascending: false }).order('id', { ascending: true }).range(from, from + 49);
      if (error) throw error;
      const incoming = data || [];
      roleRequestCache = roleRequestCache.concat(incoming);
      roleRequestsHasMore = incoming.length === 50;
      renderRoleRequests();
      $('role-requests-message').textContent = roleRequestCache.length
        ? 'هذه القائمة للعرض فقط؛ لا يمكن تغيير حالة الطلب من خلالها.'
        : 'لا توجد طلبات تغيير أدوار مسجلة.';
      $('role-requests-message').className = 'message muted';
      return true;
    } catch (error) {
      if (initial) {
        roleRequestCache = [];
        roleRequestsHasMore = false;
      } else {
        // Keep the retry option visible when a later batch fails.
        roleRequestsHasMore = true;
      }
      if (roleRequestCache.length) {
        renderRoleRequests();
        $('role-requests-message').textContent = 'تعذر تحميل الدفعة التالية؛ الطلبات السابقة ما زالت معروضة ومحفوظة. يمكنك إعادة المحاولة.';
      } else {
        $('role-requests-list').textContent = 'تعذر تحميل الطلبات. حاول تحديث القائمة.';
        $('role-requests-count').textContent = 'تعذر تحميل النتائج.';
        $('role-requests-message').textContent = 'تعذر تحميل الطلبات: ' + (error.message || String(error));
      }
      $('role-requests-message').className = 'message error';
      if (initial) return false;
    } finally {
      roleRequestsLoading = false;
      if (button) {
        button.hidden = !roleRequestsHasMore;
        button.disabled = false;
        button.textContent = 'إعادة المحاولة / تحميل 50 طلباً إضافياً ↓';
      }
    }
  }
  function getFilteredRoleRequests() {
    const filter = $('role-requests-filter').value;
    const query = normalizeResourceSearch($('role-requests-search').value);
    const knownStatuses = ['pending', 'approved', 'rejected'];
    return roleRequestCache.filter(item => {
      const state = String(item.status || '').trim().toLocaleLowerCase();
      const matchesStatus = filter === 'all' || (filter === 'other' && !knownStatuses.includes(state)) || state === filter;
      const searchable = normalizeResourceSearch([
        item.requested_role, item.status, item.requested_by, item.target_user_id,
        item.reviewed_by, item.created_at, item.reviewed_at
      ].filter(Boolean).join(' '));
      return matchesStatus && (!query || searchable.includes(query));
    });
  }
  function renderRoleRequests() {
    const list = $('role-requests-list');
    const rows = getFilteredRoleRequests();
    $('role-requests-count').textContent =
      'الطلبات المطابقة: ' + rows.length + ' من أصل ' + roleRequestCache.length +
      ' طلباً محمّلاً' + (roleRequestsHasMore
        ? ' — توجد نتائج أخرى يمكن تحميلها.'
        : ' — تم تحميل جميع النتائج المتاحة.');
    const exportButton = $('role-requests-export');
    if (exportButton) exportButton.disabled = !rows.length;
    list.replaceChildren();
    if (!rows.length) { list.textContent = 'لا توجد طلبات مطابقة لمعايير البحث والتصفية.'; return; }
    rows.forEach(item => {
      const row = document.createElement('article'); row.className = 'resource-row';
      const info = document.createElement('div');
      const title = document.createElement('strong');
      const requestedRole = ({student:'تلميذ',teacher:'أستاذ',admin:'مدير'})[item.requested_role] || item.requested_role || 'غير محدد';
      const state = ({pending:'قيد المراجعة',approved:'مقبول',rejected:'مرفوض'})[item.status] || item.status || 'غير محدد';
      title.textContent = 'طلب ' + requestedRole + ' — ' + state;
      const meta = document.createElement('small');
      meta.textContent = 'مقدم الطلب: ' + item.requested_by + ' · الحساب المستهدف: ' + item.target_user_id + ' · ' + new Date(item.created_at).toLocaleString('ar-MA');
      info.append(title, meta);
      row.append(info); list.append(row);
    });
  }
  async function loadResources() {
    const list = $('resource-list');
    list.textContent = 'جارٍ تحميل المحتوى...';
    const { data, error } = await client.from('site_content_items')
      .select('id,title,category,audience,language,study_level,study_track,file_name,mime_type,size_bytes,file_sha256,storage_path,created_at,is_deleted')
      .order('created_at', { ascending: false }).limit(100);
    if (error) {
      resourceCache = [];
      list.textContent = 'تعذر تحميل الملفات: ' + error.message;
      $('resource-summary').textContent = 'تعذر تحميل ملخص الموارد.';
      return;
    }
    resourceCache = (data || []).map(item => ({
      ...item,
      // Public URLs are stable; private URLs are minted only when the administrator opens the file.
      access_url: item.is_deleted || storageBucketFor(item) === 'teacher-content-private'
        ? null : publicUrl(item.storage_path)
    }));
    $('resource-count').textContent = String(resourceCache.filter(item => !item.is_deleted).length);
    const editingId = $('resource-edit-id')?.value;
    if (editingId && !resourceCache.some(item => item.id === editingId && !item.is_deleted)) hideResourceEdit();
    renderResources();
  }
  function normalizeResourceSearch(value) {
    return String(value || '').toLocaleLowerCase().normalize('NFKD')
      .replace(/[\u064B-\u065F\u0670]/g, '').replace(/\u0640/g, '').trim();
  }
  function renderResourceStatistics() {
    const host = $('resource-statistics');
    if (!host) return;
    host.replaceChildren();
    const dimensions = [
      { title: 'حسب التصنيف', key: 'category', labels: categoryLabels },
      { title: 'حسب المستوى', key: 'study_level', labels: { TC: 'TC', '1BAC': '1BAC', '2BAC': '2BAC' } },
      { title: 'حسب الشعبة والمسلك', key: 'study_track', labels: {} },
      { title: 'حسب اللغة', key: 'language', labels: { francais: 'Français', arabe: 'العربية' } }
    ];
    dimensions.forEach(dimension => {
      const counts = new Map();
      resourceCache.filter(item => !item.is_deleted).forEach(item => {
        const raw = item[dimension.key];
        const key = raw || 'غير محدد';
        counts.set(key, (counts.get(key) || 0) + 1);
      });
      const card = document.createElement('article');
      card.className = 'stat-card resource-stat-card';
      const heading = document.createElement('strong');
      heading.textContent = dimension.title;
      const detail = document.createElement('small');
      const entries = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
      detail.textContent = entries.length
        ? entries.map(([key, count]) => (dimension.labels[key] || key) + ': ' + count).join(' · ')
        : 'لا توجد موارد نشطة';
      card.append(heading, detail);
      host.append(card);
    });
    const note = document.createElement('p');
    note.className = 'muted resource-stats-note';
    note.textContent = 'الإحصائيات محسوبة من الموارد النشطة ضمن آخر ' + resourceCache.length + ' مورداً محمّلاً (بحد أقصى 100)، وليست حصيلة شاملة إذا تجاوزت المكتبة هذا العدد.';
    host.append(note);
  }
  function renderResources() {
    const list = $('resource-list');
    renderResourceStatistics();
    const filter = $('resource-state-filter').value;
    const categoryFilter = $('resource-category-filter').value;
    const levelFilter = $('resource-level-filter').value;
    const trackFilter = $('resource-track-filter').value;
    const languageFilter = $('resource-language-filter').value;
    const searchTerm = normalizeResourceSearch($('resource-search').value);
    const rows = resourceCache.filter(item => {
      const matchesState = filter === 'all' || (filter === 'active' && !item.is_deleted) || (filter === 'deleted' && item.is_deleted);
      const matchesCategory = categoryFilter === 'all' || item.category === categoryFilter;
      const matchesLevel = levelFilter === 'all' || (levelFilter === 'none' && !item.study_level) || item.study_level === levelFilter;
      const matchesTrack = trackFilter === 'all' || (trackFilter === 'none' && !item.study_track) || item.study_track === trackFilter;
      const matchesLanguage = languageFilter === 'all' || (languageFilter === 'none' && !item.language) || item.language === languageFilter;
      const searchableText = normalizeResourceSearch([item.title,item.file_name,item.study_track,item.category,item.language,item.study_level].filter(Boolean).join(' '));
      const matchesSearch = !searchTerm || searchableText.includes(searchTerm);
      return matchesState && matchesCategory && matchesLevel && matchesTrack && matchesLanguage && matchesSearch;
    });
    const activeCount = resourceCache.filter(item => !item.is_deleted).length;
    const hiddenCount = resourceCache.length - activeCount;
    $('resource-summary').textContent = 'الموارد النشطة: ' + activeCount + ' · المخفية أو التي تنتظر استكمال الحذف: ' + hiddenCount + ' · النتائج المطابقة: ' + rows.length + ' من أصل ' + resourceCache.length + ' مورد محمّل (بحد أقصى 100).';
    list.replaceChildren();
    if (!rows.length) {
      list.textContent = filter === 'deleted' ? 'لا توجد موارد مخفية أو عمليات حذف معلقة.' :
        filter === 'active' ? 'لا توجد موارد نشطة ضمن العناصر المحمّلة.' : 'لم تضف ملفات بعد. ابدأ بإضافة أول مورد.';
      return;
    }
    rows.forEach(item => {
      const row = document.createElement('article'); row.className = 'resource-row';
      const info = document.createElement('div');
      const title = document.createElement('strong'); title.textContent = item.title;
      const meta = document.createElement('small');
      meta.textContent = [categoryLabels[item.category] || item.category,({student:'التلميذ',teacher:'الأستاذ',shared:'مشترك'})[item.audience] || 'غير مصنف',item.study_level,item.study_track,item.language === 'arabe' ? 'العربية' : 'Français'].filter(Boolean).join(' · ');
      info.append(title,meta);
      const expectedAudience = ({ fiches: 'teacher', documents: 'teacher', ressources: 'student', divers: 'shared' })[item.category];
      if (expectedAudience && item.audience !== expectedAudience) {
        const warning = document.createElement('small');
        warning.className = 'muted resource-audience-warning';
        warning.textContent = 'تنبيه: جمهور هذا السجل لا يطابق تصنيف المنصة (' +
          ({ teacher: 'الأستاذ', student: 'التلميذ', shared: 'مشترك' })[expectedAudience] +
          '). لم نغيّر بياناته؛ يلزم التحقق من محتواه قبل أي تعديل.';
        info.append(warning);
      }
      const actions = document.createElement('div'); actions.className = 'resource-actions';
      if (!item.is_deleted) {
        if (item.audience === 'teacher' && !String(item.storage_path || '').startsWith('private/')) {
          const migrate = document.createElement('button');
          migrate.type = 'button';
          migrate.className = 'quiet-btn';
          migrate.textContent = 'ترحيل إلى المكتبة الخاصة والتحقق';
          migrate.title = 'ينشئ نسخة في مكتبة الأستاذ الخاصة ويتحقق من حجمها وبصمة SHA-256، مع الاحتفاظ بالنسخة الأصلية دون حذفها.';
          migrate.addEventListener('click', () => migrateLegacyTeacherResource(item, migrate));
          actions.append(migrate);
        }
        if (storageBucketFor(item) === 'teacher-content-private') {
          const open = document.createElement('button');
          open.type = 'button';
          open.className = 'quiet-btn';
          open.textContent = 'فتح الملف برابط مؤقت';
          open.title = 'يُنشأ الرابط الخاص عند الطلب حتى لا تنتهي صلاحيته قبل فتح الملف.';
          open.addEventListener('click', () => openResourceItem(item, open));
          actions.append(open);
        } else if (item.access_url) {
          const open = document.createElement('a'); open.href = item.access_url; open.target = '_blank'; open.rel = 'noopener'; open.textContent = 'فتح الملف';
          actions.append(open);
        } else {
          const unavailable = document.createElement('small'); unavailable.textContent = 'رابط الملف غير متاح'; unavailable.className = 'muted';
          actions.append(unavailable);
        }
      } else {
        const pending = document.createElement('small'); pending.textContent = 'مخفي عن الزوار — في انتظار إتمام حذف الملف'; pending.className = 'muted'; info.append(pending);
      }
      const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'quiet-btn'; edit.textContent = 'تعديل البيانات';
      edit.title = 'تعديل العنوان والتصنيف واللغة والمستوى والشعبة، مع إمكانية استبدال الملف المرفوع اختيارياً دون تغيير الجمهور.';
      edit.addEventListener('click', () => startResourceEdit(item));
      const del = document.createElement('button'); del.type = 'button'; del.className = 'delete-btn'; del.textContent = item.is_deleted ? 'إعادة محاولة الحذف' : 'حذف';
      if (!item.is_deleted) actions.append(edit, del);
      else actions.append(del);
      row.append(info,actions); list.append(row);
    });
  }
  function hideResourceEdit() {
    const form = $('resource-edit-form');
    if (!form) return;
    form.reset();
    form.hidden = true;
    const idField = $('resource-edit-id');
    if (idField) idField.value = '';
  }
  function startResourceEdit(item) {
    if (!currentUser || !item || item.is_deleted) return;
    $('resource-edit-id').value = item.id;
    $('resource-edit-title').value = item.title || '';
    $('resource-edit-category').value = item.category || 'cours';
    $('resource-edit-language').value = item.language || '';
    $('resource-edit-level').value = item.study_level || '';
    $('resource-edit-track').value = item.study_track || '';
    if ($('resource-edit-file')) $('resource-edit-file').value = '';
    const audienceLabel = ({ student: 'التلميذ', teacher: 'الأستاذ', shared: 'مشترك' })[item.audience] || 'غير مصنف';
    $('resource-edit-info').textContent = 'الملف الحالي: ' + (item.file_name || '—') + ' · الجمهور: ' + audienceLabel +
      ' · تعديل البيانات لا يغيّر الملف المرفوع ولا رابط تخزينه. عند اختيار ملف بديل يُستبدل الملف بأمان بعد التحقق.';
    const form = $('resource-edit-form');
    form.hidden = false;
    message($('resource-edit-message'), '');
    $('resource-edit-title').focus();
    if (typeof form.scrollIntoView === 'function') form.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  async function verifyPrivateStoredObject({ bucket, path, expectedSize, expectedHash, sessionIsCurrent, hashBytes, fetchImpl = fetch }) {
    const assertCurrent = () => {
      if (!sessionIsCurrent()) throw new Error('انتهت جلسة المدير أو تغيرت؛ أوقفنا التحقق.');
    };
    assertCurrent();
    const { data, error } = await bucket.createSignedUrl(path, 60);
    assertCurrent();
    if (error) throw error;
    const signedUrl = data && data.signedUrl;
    if (!signedUrl || !String(signedUrl).startsWith('https://')) throw new Error('تعذر إصدار رابط مؤقت للتحقق من النسخة الخاصة.');
    const response = await fetchImpl(signedUrl, { cache: 'no-store', credentials: 'omit' });
    assertCurrent();
    if (!response.ok) throw new Error('تعذر تنزيل النسخة الخاصة للتحقق: HTTP ' + response.status);
    const bytes = await response.arrayBuffer();
    assertCurrent();
    if (expectedSize != null && bytes.byteLength !== Number(expectedSize)) {
      throw new Error('حجم النسخة الخاصة لا يطابق الحجم المتوقع.');
    }
    const actualHash = await hashBytes(bytes);
    assertCurrent();
    if (expectedHash && actualHash.toLowerCase() !== String(expectedHash).toLowerCase()) {
      throw new Error('بصمة النسخة الخاصة لا تطابق البصمة المتوقعة.');
    }
    return { sizeBytes: bytes.byteLength, sha256: actualHash };
  }

  async function migrateLegacyTeacherResource(item, button) {
    if (!currentUser || !item || item.audience !== 'teacher' || item.is_deleted ||
        !item.storage_path || String(item.storage_path).startsWith('private/')) return;
    if (!window.crypto || !window.crypto.subtle || typeof window.crypto.subtle.digest !== 'function') {
      await notify('المتصفح لا يدعم التحقق التشفيري SHA-256. لم يتم تغيير الملف.');
      return;
    }
    const confirmed = await confirmAction(
      'سيتم إنشاء نسخة في الحاوية الخاصة والتحقق من تطابق SHA-256 ثم تحديث سجل المكتبة إلى النسخة الخاصة.\\n\\n' +
      'لن تُحذف النسخة الأصلية من site-content وستبقى قابلة للوصول عبر رابطها العام القديم إلى أن تُنفذ مرحلة منفصلة لإغلاق الوصول العام.\\n\\nهل تريد المتابعة؟',
      'نقل المورد إلى الحاوية الخاصة'
    );
    if (!confirmed) return;

    const userId = currentUser.id;
    const sessionGeneration = adminSessionGeneration;
    const sessionIsCurrent = () => !!currentUser && currentUser.id === userId && adminSessionGeneration === sessionGeneration;
    const assertSession = () => { if (!sessionIsCurrent()) throw new Error('انتهت جلسة المدير أو تغيرت؛ أوقفنا العملية.'); };
    let privatePath = '';
    let privateUploaded = false;
    let updateAttempted = false;
    button.disabled = true;
    const previousLabel = button.textContent;
    button.textContent = 'جارٍ نسخ الملف والتحقق…';
    const hash = async buffer => {
      const digest = await window.crypto.subtle.digest('SHA-256', buffer);
      return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
    };
    try {
      const sourceUrl = client.storage.from('site-content').getPublicUrl(item.storage_path).data.publicUrl;
      if (!sourceUrl || !/^https:\/\//i.test(sourceUrl)) throw new Error('تعذر إنشاء رابط قراءة المصدر.');
      assertSession();
      const sourceResponse = await fetch(sourceUrl, { cache: 'no-store', credentials: 'omit' });
      assertSession();
      if (!sourceResponse.ok) throw new Error('تعذر تنزيل النسخة الأصلية للتحقق: HTTP ' + sourceResponse.status);
      const sourceBlob = await sourceResponse.blob();
      assertSession();
      const sourceBytes = await sourceBlob.arrayBuffer();
      assertSession();
      if (item.size_bytes != null && Number(item.size_bytes) !== sourceBytes.byteLength) {
        throw new Error('حجم النسخة الأصلية لا يطابق metadata؛ أوقفنا النقل.');
      }
      const sourceHash = await hash(sourceBytes);
      assertSession();
      const uploadMime = supportedStorageMime(item.file_name || item.title, item.mime_type, sourceBlob.type);
      const uploadBlob = new Blob([sourceBytes], { type: uploadMime });
      if (item.file_sha256 && String(item.file_sha256).toLowerCase() !== sourceHash) {
        throw new Error('بصمة النسخة الأصلية لا تطابق بصمة السجل؛ لم يتم النقل.');
      }

      assertSession();
      privatePath = 'private/legacy-migrated/' + crypto.randomUUID() + '-' + safeName(item.file_name);
      const { error: uploadError } = await client.storage.from('teacher-content-private')
        .upload(privatePath, uploadBlob, {
          contentType: uploadMime,
          upsert: false
        });
      if (uploadError) throw uploadError;
      privateUploaded = true;
      assertSession();

      await verifyPrivateStoredObject({
        bucket: client.storage.from('teacher-content-private'),
        path: privatePath,
        expectedSize: sourceBytes.byteLength,
        expectedHash: sourceHash,
        sessionIsCurrent,
        hashBytes: hash
      });
      assertSession();

      assertSession();
      updateAttempted = true;
      const { data: updated, error: updateError } = await client.from('site_content_items')
        .update({ storage_path: privatePath, file_sha256: sourceHash })
        .eq('id', item.id)
        .eq('audience', 'teacher')
        .eq('is_deleted', false)
        .eq('storage_path', item.storage_path)
        .select('id')
        .maybeSingle();
      if (updateError) throw updateError;
      if (!updated) throw new Error('لم يتغير سجل المكتبة؛ ربما عُدّل المورد في جلسة أخرى.');
      item.storage_path = privatePath;
      item.file_sha256 = sourceHash;
      item.access_url = null;
      await notify(
        'نجح إنشاء النسخة الخاصة والتحقق من SHA-256.\\n' +
        'البصمة: ' + sourceHash + '\\n\\n' +
        'تم تحديث سجل المكتبة إلى النسخة الخاصة، واحتُفظ بالنسخة الأصلية العامة دون حذف. تظل النسخة القديمة متاحة برابطها السابق إلى أن تُغلق الحاوية العامة في مرحلة مستقلة.',
        'اكتمل النقل إلى الحاوية الخاصة'
      );
      if (sessionIsCurrent()) await loadResources();
    } catch (error) {
      if (privateUploaded && !updateAttempted) {
        const { error: cleanupError } = await client.storage.from('teacher-content-private').remove([privatePath]);
        if (cleanupError) {
          await notify('فشلت عملية النسخ أو التحقق، وتعذر تنظيف النسخة الخاصة غير المعتمدة. احتفظنا بالأصل. المسار الجديد: ' + privatePath + ' — ' + cleanupError.message);
        } else {
          await notify('لم يكتمل النسخ والتحقق؛ لم يتغير سجل المكتبة ولم تُحذف النسخة الأصلية. التفاصيل: ' + (error.message || String(error)));
        }
      } else if (updateAttempted) {
        await notify('تعذر تأكيد تحديث سجل المكتبة بعد محاولة الحفظ. لم نحذف الأصل أو النسخة الخاصة لتجنب فقدان البيانات. تحقق من السجل والمسار الخاص قبل إعادة المحاولة. التفاصيل: ' + (error.message || String(error)));
      } else {
        await notify('تعذر نسخ الملف؛ لم يتغير سجل المكتبة ولم تُحذف النسخة الأصلية. التفاصيل: ' + (error.message || String(error)));
      }
    } finally {
      button.disabled = false;
      button.textContent = previousLabel;
    }
  }


  const STATIC_TEACHER_FICHES = [
    { path:"fiches/francais/1BAC/1BACSE/FICHE D'Expérience 1bacS-Exp-option français.docx", name:"FICHE D'Expérience 1bacS-Exp-option français.docx", title:"Fiche d'expérience — 1BAC Sciences expérimentales", level:"1BAC", track:"1BACSE", bytes:70985, mime:"application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
    { path:"fiches/francais/2BAC/2BACSVT/Fiche pédagogique svt 2bac unite 1 2023 2024.pdf", name:"Fiche pédagogique svt 2bac unite 1 2023 2024.pdf", title:"Fiche pédagogique SVT 2BAC — Unité 1 (2023–2024)", level:"2BAC", track:"2BACSVT", bytes:667403, mime:"application/pdf" },
    { path:"fiches/francais/2BAC/2BACSVT/Fiche pédagogique svt 2bac unite 1.pdf", name:"Fiche pédagogique svt 2bac unite 1.pdf", title:"Fiche pédagogique SVT 2BAC — Unité 1", level:"2BAC", track:"2BACSVT", bytes:646688, mime:"application/pdf" },
    { path:"fiches/francais/2BAC/2BACSVT/Fiche pédagogique svt 2bac unite 2.pdf", name:"Fiche pédagogique svt 2bac unite 2.pdf", title:"Fiche pédagogique SVT 2BAC — Unité 2", level:"2BAC", track:"2BACSVT", bytes:559465, mime:"application/pdf" },
    { path:"fiches/francais/2BAC/2BACSVT/Fiche pédagogique svt 2bac unite 4.pdf", name:"Fiche pédagogique svt 2bac unite 4.pdf", title:"Fiche pédagogique SVT 2BAC — Unité 4", level:"2BAC", track:"2BACSVT", bytes:536968, mime:"application/pdf" },
    { path:"fiches/francais/TC/TCS/Fiche pédagogique 2027.pdf", name:"Fiche pédagogique 2027.pdf", title:"Fiche pédagogique SVT — TC Sciences", level:"TC", track:"TCS", bytes:790368, mime:"application/pdf" }
  ];
  async function importLegacyStaticFiches(button) {
    if (!currentUser || !button || button.disabled) return;
    if (!window.crypto || !window.crypto.subtle || typeof window.crypto.subtle.digest !== 'function' ||
        typeof window.crypto.randomUUID !== 'function') {
      message($('static-fiches-migration-status'), 'المتصفح لا يدعم أدوات التحقق التشفيري المطلوبة. لم يتم نقل أي ملف.', 'error');
      return;
    }
    if (!await confirmAction(
      'سيتم نسخ 6 جذاذات ثابتة من نسخة GitHub موثوقة إلى الحاوية الخاصة، والتحقق من الحجم وSHA-256 قبل إنشاء سجلات مكتبة الأستاذ.\n\n' +
      'لن تُحذف الملفات الأصلية من المستودع العام أو من تاريخ Git. ستبقى النسخ الأصلية محفوظة كما هي.\n\nهل تريد المتابعة؟',
      'نقل الجذاذات الثابتة إلى الحاوية الخاصة'
    )) return;

    const userId = currentUser.id;
    const sessionGeneration = adminSessionGeneration;
    const status = $('static-fiches-migration-status');
    const previousLabel = button.textContent;
    let imported = 0, skipped = 0;
    const failures = [];
    const hashBytes = async bytes => {
      const digest = await window.crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
    };
    const sessionIsCurrent = () => !!currentUser && currentUser.id === userId &&
      adminSessionGeneration === sessionGeneration;

    button.disabled = true;
    button.textContent = 'جارٍ نقل الجذاذات والتحقق…';
    try {
      for (let index = 0; index < STATIC_TEACHER_FICHES.length; index++) {
        const file = STATIC_TEACHER_FICHES[index];
        let privatePath = '';
        let privateUploaded = false;
        let metadataAttempted = false;
        try {
          if (!sessionIsCurrent()) throw new Error('انتهت جلسة المدير؛ أوقفنا العملية.');
          status.textContent = 'الملف ' + (index + 1) + '/' + STATIC_TEACHER_FICHES.length + ': ' + file.name;
          const encodedPath = file.path.split('/').map(encodeURIComponent).join('/');
          const sourceUrl = 'https://raw.githubusercontent.com/aitenajar-creator/go-svt-maroc/4283dcfe574c486bfa5cdeb6fd71724f94ed8969/' + encodedPath;
          const sourceResponse = await fetch(sourceUrl, { cache: 'no-store', credentials: 'omit' });
          if (!sessionIsCurrent()) throw new Error('انتهت جلسة المدير أثناء جلب المصدر؛ أوقفنا الاستيراد قبل الرفع.');
          if (!sourceResponse.ok) throw new Error('تعذر جلب النسخة الأصلية من GitHub: HTTP ' + sourceResponse.status);
          const sourceBlob = await sourceResponse.blob();
          if (!sessionIsCurrent()) throw new Error('انتهت جلسة المدير أثناء قراءة المصدر.');
          const sourceBytes = await sourceBlob.arrayBuffer();
          if (!sessionIsCurrent()) throw new Error('انتهت جلسة المدير أثناء حساب بيانات المصدر.');
          if (sourceBytes.byteLength !== file.bytes) throw new Error('الحجم المستلم (' + sourceBytes.byteLength + ') لا يطابق الحجم المرجعي (' + file.bytes + ').');
          const sourceHash = await hashBytes(sourceBytes);
          if (!sessionIsCurrent()) throw new Error('انتهت جلسة المدير أثناء حساب بصمة المصدر.');
          const uploadMime = supportedStorageMime(file.name, file.mime, sourceBlob.type);
          const uploadBlob = new Blob([sourceBytes], { type: uploadMime });

          if (!sessionIsCurrent()) throw new Error('انتهت جلسة المدير بعد جلب المصدر؛ أوقفنا الاستيراد قبل أي رفع.');
          const { data: existing, error: duplicateError } = await client.from('site_content_items')
            .select('id,storage_path,is_deleted,size_bytes,file_sha256')
            .eq('audience', 'teacher')
            .eq('category', 'fiches')
            .eq('file_sha256', sourceHash)
            .limit(1)
            .maybeSingle();
          if (!sessionIsCurrent()) throw new Error('تغيرت جلسة المدير أثناء فحص السجل السابق.');
          if (duplicateError) throw duplicateError;
          if (existing) {
            if (existing.is_deleted || !String(existing.storage_path || '').startsWith('private/')) {
              throw new Error('يوجد سجل سابق غير صالح أو غير خاص (' + existing.id + '). لم نعد رفع الملف؛ راجع السجل يدوياً.');
            }
            const verifiedExisting = await verifyPrivateStoredObject({
              bucket: client.storage.from('teacher-content-private'),
              path: existing.storage_path,
              expectedSize: existing.size_bytes == null ? sourceBytes.byteLength : existing.size_bytes,
              expectedHash: existing.file_sha256 || sourceHash,
              sessionIsCurrent,
              hashBytes
            });
            if (verifiedExisting.sizeBytes !== sourceBytes.byteLength || verifiedExisting.sha256 !== sourceHash) {
              throw new Error('النسخة الخاصة السابقة لا تطابق المصدر الحالي؛ تحتاج إلى تسوية يدوية دون استبدال السجل.');
            }
            skipped++;
            continue;
          }

          if (!sessionIsCurrent()) throw new Error('تغيرت جلسة المدير قبل رفع الملف.');
          privatePath = 'private/legacy-static-fiches/' + file.level + '/' +
            window.crypto.randomUUID() + '-' + safeName(file.name);
          const { error: uploadError } = await client.storage.from('teacher-content-private')
            .upload(privatePath, uploadBlob, { contentType: uploadMime, upsert: false });
          if (uploadError) throw uploadError;
          privateUploaded = true;
          if (!sessionIsCurrent()) throw new Error('تغيرت جلسة المدير بعد الرفع؛ ستُحاول الأداة تنظيف النسخة الجديدة غير المعتمدة.');

          await verifyPrivateStoredObject({
            bucket: client.storage.from('teacher-content-private'),
            path: privatePath,
            expectedSize: sourceBytes.byteLength,
            expectedHash: sourceHash,
            sessionIsCurrent,
            hashBytes
          });
          if (!sessionIsCurrent()) throw new Error('تغيرت جلسة المدير قبل حفظ بيانات الملف.');

          metadataAttempted = true;
          if (!sessionIsCurrent()) throw new Error('تغيرت جلسة المدير قبل إنشاء سجل المكتبة.');
          const { data: inserted, error: insertError } = await client.from('site_content_items').insert({
            title: file.title,
            category: 'fiches',
            audience: 'teacher',
            language: 'francais',
            study_level: file.level,
            study_track: file.track,
            file_sha256: sourceHash,
            storage_path: privatePath,
            file_name: file.name,
            mime_type: file.mime,
            size_bytes: sourceBytes.byteLength,
            created_by: userId
          }).select('id').maybeSingle();
          if (insertError) throw insertError;
          if (!inserted || !inserted.id) throw new Error('لم يصل تأكيد سجل المكتبة؛ احتُفظ بالنسخة الخاصة للتحقق اليدوي: ' + privatePath);
          imported++;
        } catch (error) {
          if (privateUploaded && !metadataAttempted) {
            const { error: cleanupError } = await client.storage.from('teacher-content-private').remove([privatePath]);
            if (cleanupError) failures.push(file.name + ': ' + (error.message || String(error)) + ' — تعذر تنظيف النسخة غير المعتمدة: ' + privatePath);
            else failures.push(file.name + ': ' + (error.message || String(error)));
          } else if (metadataAttempted) {
            failures.push(file.name + ': ' + (error.message || String(error)) + ' — تحقق من سجل المكتبة والمسار ' + privatePath);
          } else {
            failures.push(file.name + ': ' + (error.message || String(error)));
          }
        }
      }
      if (sessionIsCurrent()) await loadResources();
      if (failures.length) {
        status.textContent = 'اكتمل المرور على الملفات: نُقل ' + imported + '، وتُجاوز ' + skipped + '، وتعذر ' + failures.length + '. التفاصيل: ' + failures.join(' | ');
        status.className = 'message error';
      } else {
        status.textContent = 'اكتمل التحقق: نُقل ' + imported + ' ملفاً إلى مكتبة الأستاذ الخاصة، وتُجاوز ' + skipped + ' ملفاً موجوداً مسبقاً. لم تُحذف أي نسخة أصلية.';
        status.className = 'message success';
      }
    } finally {
      button.disabled = false;
      button.textContent = previousLabel;
    }
  }

  async function removeResource(item, button) {
    if (!item.is_deleted && !await confirmAction('هل تريد حذف هذا الملف من الموقع؟', 'حذف الملف من الموقع')) return;
    button.disabled = true;
    try {
      // Hide the database record first. Public catalogue queries are then filtered by RLS.
      if (!item.is_deleted) {
        const { data, error } = await client.from('site_content_items')
          .update({ is_deleted: true }).eq('id', item.id).select('id').maybeSingle();
        if (error) throw error;
        if (!data) throw new Error('لم يتم العثور على المورد أو لا تملك صلاحية حذفه.');
        item.is_deleted = true;
      }

      // If storage cleanup fails, the hidden row remains as a retryable deletion task.
      const { error: storageError } = await client.storage.from(storageBucketFor(item)).remove([item.storage_path]);
      if (storageError) {
        await notify('أُخفي المورد عن الزوار، لكن تعذر حذف الملف من التخزين. يمكنك الضغط على «إعادة محاولة الحذف» لاحقاً. التفاصيل: ' + storageError.message);
        await loadResources();
        return;
      }

      const { error: metadataError } = await client.from('site_content_items').delete().eq('id', item.id);
      if (metadataError) {
        await notify('حُذف الملف من التخزين، لكن بقي سجل إداري مخفي. أعد محاولة الحذف لإكمال التنظيف. التفاصيل: ' + metadataError.message);
        await loadResources();
        return;
      }
      await loadResources();
    } catch (error) {
      await notify('تعذر حذف المورد: ' + (error.message || error));
    } finally {
      button.disabled = false;
    }
  }
  if (window.GOSVTAuthRecovery) window.GOSVTAuthRecovery.attach({ client, formId: 'login-form', emailId: 'admin-email', messageId: 'login-message', forgotId: 'admin-forgot-password' });
  $('login-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (!client) { message(loginMessage, window.GoSVTAuthConfigError || 'تعذر الاتصال بخدمة الدخول.', 'error'); return; }
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true; message(loginMessage, 'جارٍ التحقق من الحساب...');
    try {
      const { data, error } = await client.auth.signInWithPassword({ email: $('admin-email').value.trim(), password: $('admin-password').value });
      if (error) throw error;
      await enter(data.user);
    } catch (error) { message(loginMessage, error.message || 'تعذر تسجيل الدخول.', 'error'); }
    finally { button.disabled = false; }
  });
  $('upload-form').addEventListener('submit', async event => {
    event.preventDefault();
    const uploadForm = event.currentTarget;
    if (!currentUser || uploadInProgress) return;
    const file = $('resource-file').files[0];
    if (!file) return message(uploadMessage, 'اختر ملفاً أولاً.', 'error');
    const isInteractiveHtml = /\.html?$/i.test(file.name);
    if (isInteractiveHtml && file.size > MAX_INTERACTIVE_HTML_SIZE) return message(uploadMessage, 'حجم تمرين HTML يتجاوز 10MB.', 'error');
    if (file.size > MAX_FILE_SIZE) return message(uploadMessage, 'حجم الملف يتجاوز 50MB.', 'error');
    if (!ALLOWED.has(file.type) && !isInteractiveHtml) return message(uploadMessage, 'نوع الملف غير مسموح به.', 'error');
    if (isInteractiveHtml && !['exercices','examens'].includes($('category').value)) return message(uploadMessage, 'ملفات HTML التفاعلية تُنشر ضمن التمارين أو الامتحانات فقط.', 'error');
    if (isInteractiveHtml && $('audience').value !== 'student') return message(uploadMessage, 'تمارين HTML التفاعلية مخصصة لفضاء التلميذ فقط.', 'error');
    const button = $('upload-btn');
    uploadInProgress = true;
    button.disabled = true;
    $('upload-progress').hidden = false; message(uploadMessage, 'جارٍ التحقق من الملف...');
    const category = $('category').value;
    if (['cours','exercices','examens','fiches','resumes'].includes(category) &&
        (!$('language').value || !$('study-level').value)) {
      uploadInProgress = false; button.disabled = false; $('upload-progress').hidden = true;
      return message(uploadMessage, 'يرجى تحديد اللغة والمستوى لهذا القسم.', 'error');
    }
    const audience = $('audience').value;
    const requiredAudience = ({ fiches: 'teacher', documents: 'teacher', ressources: 'student', divers: 'shared' })[category];
    if (requiredAudience && audience !== requiredAudience) {
      uploadInProgress = false; button.disabled = false; $('upload-progress').hidden = true;
      return message(uploadMessage, 'جمهور هذا التصنيف محدد وفق تنظيم المنصة: ' +
        ({ teacher: 'الأستاذ', student: 'التلميذ', shared: 'مشترك' })[requiredAudience] + '.', 'error');
    }
    if (!['student','teacher','shared'].includes(audience)) {
      uploadInProgress = false; button.disabled = false; $('upload-progress').hidden = true;
      return message(uploadMessage, 'يرجى تحديد جمهور صحيح للمحتوى.', 'error');
    }
    if (['fiches','documents'].includes(category) && audience !== 'teacher') {
      uploadInProgress = false; button.disabled = false; $('upload-progress').hidden = true;
      return message(uploadMessage, 'الجذاذات والوثائق مخصصتان للأستاذ فقط.', 'error');
    }
    const targetBucket = audience === 'teacher' ? 'teacher-content-private' : 'site-content';
    const path = (audience === 'teacher' ? 'private/' : '') + category + '/' + crypto.randomUUID() + '-' + safeName(file.name);
    try {
      const fileSha256 = await getFileSha256(file);
      let duplicateQuery = client.from('site_content_items').select('id').eq('category', category).eq('file_sha256', fileSha256);
      const language = $('language').value || null;
      const studyLevel = $('study-level').value || null;
      const studyTrack = $('study-track').value || null;
      duplicateQuery = language === null ? duplicateQuery.is('language', null) : duplicateQuery.eq('language', language);
      duplicateQuery = studyLevel === null ? duplicateQuery.is('study_level', null) : duplicateQuery.eq('study_level', studyLevel);
      duplicateQuery = studyTrack === null ? duplicateQuery.is('study_track', null) : duplicateQuery.eq('study_track', studyTrack);
      const { data: duplicates, error: duplicateError } = await duplicateQuery.limit(1);
      if (duplicateError) throw duplicateError;
      if (duplicates && duplicates.length) {
        message(uploadMessage, 'هذا الملف سبق نشره في القسم والتصنيف نفسيهما. لم تتم إعادة رفعه.', 'error');
        return;
      }
      message(uploadMessage, 'جارٍ رفع الملف...');
      const storedMimeType = isInteractiveHtml ? 'text/html' : file.type;
      const { error: uploadError } = await client.storage.from(targetBucket).upload(path, file, { contentType: storedMimeType, upsert: false });
      if (uploadError) throw uploadError;
      const row = {
        title: $('resource-title').value.trim(), category, audience,
        language,
        study_level: studyLevel,
        study_track: studyTrack,
        file_sha256: fileSha256,
        storage_path: path, file_name: file.name, mime_type: storedMimeType,
        size_bytes: file.size, created_by: currentUser.id
      };
      const { error: insertError } = await client.from('site_content_items').insert(row);
      if (insertError) {
        await client.storage.from(targetBucket).remove([path]);
        throw insertError;
      }
      $('upload-form').reset();
      message(uploadMessage, 'تم رفع الملف وحفظ بياناته بنجاح. سيظهر في مكتبة الإدارة.', 'success');
      await loadResources();
    } catch (error) { message(uploadMessage, error.message || 'تعذر رفع الملف.', 'error'); }
    finally { uploadInProgress = false; button.disabled = false; $('upload-progress').hidden = true; }
  });
  const founderFields = {
    name_ar:'founder-name-ar', name_fr:'founder-name-fr',
    role_ar:'founder-role-ar', role_fr:'founder-role-fr',
    bio_ar:'founder-bio-ar', bio_fr:'founder-bio-fr',
    vision_ar:'founder-vision-ar', vision_fr:'founder-vision-fr'
  };
  let currentPortraitPath = null;
  async function loadFounderProfile() {
    const {data,error}=await client.from('site_founder_profile').select('*').eq('id','main').maybeSingle();
    if(error) { message($('founder-message'),'تعذر تحميل النبذة: '+error.message,'error'); return; }
    if(!data) return;
    Object.entries(founderFields).forEach(([key,id])=>{ $(id).value=data[key] || ''; });
    currentPortraitPath=data.portrait_path || null;
    if(currentPortraitPath) {
      const url=publicUrl(currentPortraitPath);
      $('founder-photo-preview').src=url; $('founder-photo-preview').hidden=false;
    }
  }
  $('founder-form').addEventListener('submit',async event=>{
    event.preventDefault();
    if(!currentUser) return;
    const button=$('founder-save'); button.disabled=true;
    message($('founder-message'),'جارٍ حفظ التعديلات...');
    let uploadedPath=null;
    try {
      const photo=$('founder-photo').files[0];
      if(photo) {
        if(!['image/jpeg','image/png','image/webp'].includes(photo.type) || photo.size>5*1024*1024)
          throw new Error('الصورة يجب أن تكون JPG أو PNG أو WebP وألا يتجاوز حجمها 5MB.');
        uploadedPath='founder/'+crypto.randomUUID()+'-'+safeName(photo.name);
        const {error}=await client.storage.from('site-content').upload(uploadedPath,photo,{contentType:photo.type,upsert:false});
        if(error) throw error;
      }
      const row={id:'main',updated_by:currentUser.id,updated_at:new Date().toISOString()};
      Object.entries(founderFields).forEach(([key,id])=>{row[key]=$(id).value.trim();});
      row.portrait_path=uploadedPath || currentPortraitPath;
      const {error}=await client.from('site_founder_profile').upsert(row,{onConflict:'id'});
      if(error) {
        if(uploadedPath) await client.storage.from('site-content').remove([uploadedPath]);
        throw error;
      }
      if(uploadedPath && currentPortraitPath) await client.storage.from('site-content').remove([currentPortraitPath]);
      currentPortraitPath=row.portrait_path;
      if(currentPortraitPath){$('founder-photo-preview').src=publicUrl(currentPortraitPath);$('founder-photo-preview').hidden=false;}
      $('founder-photo').value='';
      message($('founder-message'),'تم حفظ النبذة والصورة بنجاح. ستظهر التعديلات في الصفحة الرئيسية بعد تحديثها.','success');
    } catch(error) { message($('founder-message'),error.message || 'تعذر حفظ النبذة.','error'); }
    finally { button.disabled=false; }
  });
  $('refresh-btn').addEventListener('click', loadResources);
  $('resource-edit-cancel').addEventListener('click', () => {
    hideResourceEdit();
    message($('resource-edit-message'), '');
  });
  $('resource-edit-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (!currentUser) return;
    const editMessage = $('resource-edit-message');
    const button = event.currentTarget.querySelector('button[type="submit"]');
    const userId = currentUser.id, sessionGeneration = adminSessionGeneration;
    const sessionIsCurrent = () => !!currentUser && currentUser.id === userId && adminSessionGeneration === sessionGeneration;
    const item = resourceCache.find(row => row.id === $('resource-edit-id').value && !row.is_deleted);
    let uploadedPath = null, replacementBucketName = null;
    try {
      if (!item) throw new Error('لم يعد المورد متاحاً للتعديل؛ حدّث القائمة وحاول مجدداً.');
      const selectedFile = $('resource-edit-file').files[0] || null;
      const replacementFile = selectedFile ? buildResourceReplacementFile(selectedFile) : null;
      const payload = buildResourceMetadataUpdate(item, {
        title: $('resource-edit-title').value,
        category: $('resource-edit-category').value,
        language: $('resource-edit-language').value,
        study_level: $('resource-edit-level').value,
        study_track: $('resource-edit-track').value
      }, replacementFile);
      if (!sessionIsCurrent()) throw new Error('انتهت جلسة المدير أو تغيرت؛ أُوقف التعديل.');
      button.disabled = true;
      message(editMessage, replacementFile ? 'جارٍ رفع الملف البديل والتحقق من بصمته...' : 'جارٍ حفظ تعديلات بيانات المورد...');
      if (replacementFile) {
        const fileSha256 = await getFileSha256(selectedFile);
        if (!sessionIsCurrent()) throw new Error('انتهت جلسة المدير أو تغيرت؛ أُوقف التعديل.');
        let duplicateQuery = client.from('site_content_items').select('id')
          .eq('category', payload.category).eq('file_sha256', fileSha256).neq('id', item.id);
        duplicateQuery = payload.language === null ? duplicateQuery.is('language', null) : duplicateQuery.eq('language', payload.language);
        duplicateQuery = payload.study_level === null ? duplicateQuery.is('study_level', null) : duplicateQuery.eq('study_level', payload.study_level);
        duplicateQuery = payload.study_track === null ? duplicateQuery.is('study_track', null) : duplicateQuery.eq('study_track', payload.study_track);
        const { data: duplicates, error: duplicateError } = await duplicateQuery.limit(1);
        if (duplicateError) throw duplicateError;
        if (duplicates && duplicates.length) {
          throw new Error('هذا الملف نفسه منشور مسبقاً في التصنيف واللغة والمستوى والشعبة المحددين. اختر ملفاً آخر أو غيّر التصنيف.');
        }
        replacementBucketName = storageBucketFor(item);
        const prefix = replacementBucketName === 'teacher-content-private' ? 'private/' : '';
        const nextPath = prefix + payload.category + '/' + crypto.randomUUID() + '-' + safeName(replacementFile.file_name);
        const { error: uploadError } = await client.storage.from(replacementBucketName)
          .upload(nextPath, selectedFile, { contentType: replacementFile.mime_type, upsert: false });
        if (uploadError) throw uploadError;
        uploadedPath = nextPath;
        Object.assign(payload, {
          file_sha256: fileSha256,
          storage_path: nextPath,
          file_name: replacementFile.file_name,
          mime_type: replacementFile.mime_type,
          size_bytes: replacementFile.size_bytes
        });
        if (!sessionIsCurrent()) throw new Error('انتهت جلسة المدير أو تغيرت؛ أُوقف التعديل.');
      }
      const updateQuery = client.from('site_content_items')
        .update(payload)
        .eq('id', item.id)
        .eq('is_deleted', false);
      if (uploadedPath && item.storage_path) updateQuery.eq('storage_path', item.storage_path);
      const { data: updated, error } = await updateQuery.select('id').maybeSingle();
      if (error) throw error;
      if (!updated || !updated.id) throw new Error('لم يتم العثور على المورد أو عُدّل في جلسة أخرى.');
      let cleanupWarning = '';
      if (uploadedPath && item.storage_path) {
        const previousPath = item.storage_path;
        uploadedPath = null;
        const { error: removeError } = await client.storage.from(replacementBucketName).remove([previousPath]);
        if (removeError) cleanupWarning = 'تم تحديث المورد وملفه الجديد، لكن تعذر حذف الملف القديم من التخزين.';
      } else uploadedPath = null;
      if (!sessionIsCurrent()) return;
      Object.assign(item, payload);
      hideResourceEdit();
      await loadResources();
      if (!sessionIsCurrent()) return;
      if (cleanupWarning) message(editMessage, cleanupWarning, 'error');
      else if (replacementFile) message(editMessage, 'تم استبدال ملف المورد وتحديث بياناته. حُذف الملف القديم بعد نجاح التحديث.', 'success');
      else message(editMessage, 'تم حفظ تعديلات بيانات المورد. لم يُغيَّر الملف المرفوع ولا رابط تخزينه.', 'success');
    } catch (error) {
      if (uploadedPath) {
        await client.storage.from(replacementBucketName).remove([uploadedPath]).catch(() => {});
        uploadedPath = null;
      }
      if (sessionIsCurrent()) message(editMessage, error.message || 'تعذر حفظ تعديلات المورد.', 'error');
    } finally {
      button.disabled = false;
    }
  });
  $('import-static-fiches').addEventListener('click', event => importLegacyStaticFiches(event.currentTarget));
  $('resource-state-filter').addEventListener('change', renderResources);
  $('resource-category-filter').addEventListener('change', renderResources);
  document.querySelectorAll('[data-library-category-filter]').forEach(button => {
    button.addEventListener('click', () => {
      $('resource-state-filter').value = 'all';
      $('resource-category-filter').value = button.dataset.libraryCategoryFilter;
      renderResources();
      document.querySelectorAll('[data-library-category-filter]').forEach(item => {
        item.setAttribute('aria-pressed', item === button ? 'true' : 'false');
      });
      $('resource-list').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  });
  let htmlPreviewUrl = null;
  $('resource-file').addEventListener('change', () => {
    const file = $('resource-file').files[0];
    const preview = $('resource-html-preview');
    if (htmlPreviewUrl) URL.revokeObjectURL(htmlPreviewUrl);
    htmlPreviewUrl = null;
    preview.hidden = true; preview.removeAttribute('src');
    if (!file || !/\.html?$/i.test(file.name)) return;
    $('category').value = 'exercices';
    $('audience').value = 'student';
    $('audience-guidance').textContent = 'تم اختيار تمرين HTML مستقل: سيُنشر في قسم التمارين لفضاء التلميذ فقط. يمكنك تغيير التصنيف إلى الامتحانات عند الحاجة.';
    $('file-hint').textContent = 'معاينة محلية للملف أدناه. تأكد من أن الصور والأنماط والبرامج النصية مضمنة داخله.';
    htmlPreviewUrl = URL.createObjectURL(file);
    preview.src = htmlPreviewUrl;
    preview.hidden = false;
  });
  $('upload-form').addEventListener('reset', () => {
    if (htmlPreviewUrl) URL.revokeObjectURL(htmlPreviewUrl);
    htmlPreviewUrl = null;
    const preview = $('resource-html-preview');
    if (preview) { preview.hidden = true; preview.removeAttribute('src'); }
  });
  $('category').addEventListener('change', () => {
    const category = $('category').value;
    const requiredAudience = ({ fiches: 'teacher', documents: 'teacher', ressources: 'student', divers: 'shared' })[category];
    const guidance = $('audience-guidance');
    if (!requiredAudience) {
      guidance.textContent = 'اختر الجمهور المناسب لهذا المحتوى. الجذاذات والوثائق للأستاذ، والموارد للتلميذ، ومتفرقات مشتركة.';
      return;
    }
    $('audience').value = requiredAudience;
    guidance.textContent = 'تم ضبط الجمهور تلقائياً: ' +
      ({ teacher: 'الأستاذ فقط — تخزين خاص', student: 'التلميذ', shared: 'مشترك بين التلميذ والأستاذ' })[requiredAudience] + '.';
  });
  $('resource-level-filter').addEventListener('change', renderResources);
  $('resource-track-filter').addEventListener('change', renderResources);
  $('resource-language-filter').addEventListener('change', renderResources);
  $('resource-search').addEventListener('input', renderResources);
  $('overview-refresh').addEventListener('click', loadPlatformOverview);
  $('health-refresh').addEventListener('click', loadPlatformHealth);
  $('pedagogical-reports-refresh').addEventListener('click', loadPedagogicalReports);
  $('pedagogical-reports-export').addEventListener('click', () => {
    if (!currentUser || !pedagogicalReportRows || !pedagogicalReportRows.length) return;
    const csvCell = value => '"' + String(value ?? '').replace(/"/g, '""') + '"';
    const rows = [
      ['المستوى','الشعبة أو المسلك','الدروس المنشورة','حصة من إجمالي الدروس (%)','موارد المكتبة'],
      ...pedagogicalReportRows.map(item => [item.level, item.track, item.lessons, item.share, item.resources])
    ];
    const csv = '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'go-svt-maroc-pedagogical-report-' + new Date().toISOString().slice(0,10) + '.csv';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  $('activity-export').addEventListener('click', () => {
    if (!currentUser || !activityCache.length) return;
    const filter = $('activity-type-filter').value;
    const query = normalizeResourceSearch($('activity-search').value);
    const rows = activityCache.filter(item => {
      const text = normalizeResourceSearch(item.title + ' ' + item.detail);
      return (filter === 'all' || item.type === filter) && text.includes(query);
    });
    if (!rows.length) return;
    const csvCell = value => '"' + String(value ?? '').replace(/"/g, '""') + '"';
    const output = [
      ['التصنيف','العنوان','التفاصيل','التاريخ'],
      ...rows.map(item => [
        ({content:'المكتبة',lessons:'الدروس',accounts:'الحسابات',learning:'التعلم',requests:'الطلبات'})[item.type] || 'نشاط',
        item.title, item.detail, new Date(item.created_at).toLocaleString('ar-MA')
      ])
    ];
    const csv = '\uFEFF' + output.map(row => row.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'go-svt-maroc-activity-' + new Date().toISOString().slice(0,10) + '.csv';
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  $('activity-refresh').addEventListener('click', loadActivity);
  $('trends-refresh').addEventListener('click', loadPlatformTrends);
  $('trend-period').addEventListener('change', loadPlatformTrends);
  $('activity-type-filter').addEventListener('change', renderActivity);
  $('activity-search').addEventListener('input', renderActivity);
  $('accounts-export').addEventListener('click', () => {
    if (!currentUser || !accountCache.length) return;
    const query = ($('accounts-search').value || '').trim().toLocaleLowerCase();
    const roleFilter = $('accounts-role-filter').value;
    const knownRoles = ['admin','teacher','student'];
    const rows = accountCache.filter(account => {
      const role = String(account.role || '').trim().toLocaleLowerCase();
      const matchesRole = roleFilter === 'all' || (roleFilter === 'other' && !knownRoles.includes(role)) || role === roleFilter;
      const searchable = (String(account.display_name || '') + ' ' + account.id + ' ' + String(account.role || '')).toLocaleLowerCase();
      return matchesRole && searchable.includes(query);
    });
    if (!rows.length) return;
    const labels = {admin:'مدير المنصة',teacher:'أستاذ',student:'تلميذ'};
    const cell = value => '"' + String(value ?? '').replace(/"/g,'""') + '"';
    const output = [
      ['الاسم المعروض','الدور','معرّف الحساب','تاريخ التسجيل'],
      ...rows.map(account => [
        account.display_name || 'دون اسم معروض',
        labels[account.role] || account.role || 'غير محدد',
        account.id,
        new Date(account.created_at).toLocaleString('ar-MA')
      ])
    ];
    const csv = '\uFEFF' + output.map(row => row.map(cell).join(',')).join('\r\n');
    const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'go-svt-maroc-accounts-' + new Date().toISOString().slice(0,10) + '.csv';
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    const partialNotice = accountsHasMore ? ' — تنبيه: الملف يشمل الحسابات المحمّلة فقط، ولم تكتمل القائمة.' : ' — الملف يشمل القائمة كاملة.';
    $('accounts-message').textContent = 'تم تصدير ' + rows.length + ' حساباً مطابقاً من ' + accountCache.length + ' حساباً محمّلاً' + partialNotice;
    $('accounts-message').className = 'message success';
  });
  $('accounts-refresh').addEventListener('click', loadAccounts);
  $('accounts-load-more').addEventListener('click', function () { loadMoreAccounts(false); });
  $('role-requests-export').addEventListener('click', () => {
    if (!currentUser || !roleRequestCache.length) return;
    const rows = getFilteredRoleRequests();
    if (!rows.length) return;
    const labels = {student:'تلميذ',teacher:'أستاذ',admin:'مدير'};
    const states = {pending:'قيد المراجعة',approved:'مقبول',rejected:'مرفوض'};
    const cell = value => '"' + String(value ?? '').replace(/"/g, '""') + '"';
    const output = [
      ['الدور المطلوب','الحالة','مقدم الطلب (معرّف)','الحساب المستهدف (معرّف)','تاريخ الطلب','راجع الطلب (معرّف)','تاريخ المراجعة'],
      ...rows.map(item => [
        labels[item.requested_role] || item.requested_role || 'غير محدد',
        states[item.status] || item.status || 'غير محدد',
        item.requested_by, item.target_user_id,
        item.created_at ? new Date(item.created_at).toLocaleString('ar-MA') : '',
        item.reviewed_by || '',
        item.reviewed_at ? new Date(item.reviewed_at).toLocaleString('ar-MA') : ''
      ])
    ];
    const csv = String.fromCodePoint(0xfeff) + output.map(row => row.map(cell).join(',')).join('\r\n');
    const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'go-svt-maroc-role-requests-' + new Date().toISOString().slice(0,10) + '.csv';
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    $('role-requests-message').textContent =
      'تم تصدير ' + rows.length + ' طلباً مطابقاً من ' + roleRequestCache.length +
      ' طلباً محمّلاً' + (roleRequestsHasMore
        ? ' — قد توجد طلبات أخرى لم تُحمّل بعد.'
        : ' — تم تحميل جميع النتائج المتاحة.');
    $('role-requests-message').className = 'message success';
  });
  $('role-requests-refresh').addEventListener('click', loadRoleRequests);
  $('role-requests-load-more').addEventListener('click', () => loadMoreRoleRequests(false));
  $('role-requests-filter').addEventListener('change', renderRoleRequests);
  $('role-requests-search').addEventListener('input', renderRoleRequests);
  $('accounts-search').addEventListener('input', renderAccounts);
  $('accounts-role-filter').addEventListener('change', renderAccounts);
  $('signout-btn').addEventListener('click', async () => {
    const { error } = await client.auth.signOut();
    if (error) { message(loginMessage, error.message, 'error'); return; }
    clearAdminSession();
  });
  if (!client) { message(loginMessage, window.GoSVTAuthConfigError || 'تعذر تحميل Supabase.', 'error'); return; }
  client.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT' || (currentUser && session && currentUser.id !== session.user.id) || event === 'USER_UPDATED') {
      // A new document also discards all pending requests and closures from the old identity.
      clearAdminSession();
      window.location.reload();
      return;
    }
    if (event === 'SIGNED_IN' && session) setTimeout(() => enter(session.user).catch(error => {
      clearAdminSession(); message(loginMessage, error.message, 'error');
    }), 0);
  });
  client.auth.getSession().then(({ data, error }) => {
    if (error) throw error;
    if (data.session) return enter(data.session.user);
  }).catch(error => message(loginMessage, error.message || 'تعذر استعادة الجلسة.', 'error'));
})();