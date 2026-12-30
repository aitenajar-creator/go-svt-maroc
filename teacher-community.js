(function () {
  'use strict';
  function tr(value) { return window.GOSVTLanguage ? window.GOSVTLanguage.t(value) : value; }
  function confirmAction(message,title,confirmLabel){
    if (!window.GOSVTAuditDialog || typeof window.GOSVTAuditDialog.confirm !== 'function') return Promise.resolve(false);
    return window.GOSVTAuditDialog.confirm({title:title||tr('تأكيد الإجراء'),message,cancelLabel:tr('إلغاء'),confirmLabel:confirmLabel||tr('تأكيد')});
  }
  const config = window.GoSVTTeacherSupabaseConfig;
  const $ = id => document.getElementById(id);
  const text = (id, value) => { const el = $(id); if (el) el.textContent = value; };
  const escapeHtml = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const memberProfileColumns = 'user_id,display_name,professional_title,school_name,status,created_at,updated_at,bio,city,region,teaching_levels,streams,interests,skills,is_profile_public';
  const resourceLevelLabels = {tc:'الجذع المشترك','1bac':'الأولى باكالوريا','2bac':'الثانية باكالوريا'};
  const resourceStreamLabels = {experimental:'العلوم التجريبية',svt:'علوم الحياة والأرض',physics:'العلوم الفيزيائية',math:'العلوم الرياضية',other:'مسالك أخرى'};
  const resourceLanguageLabels = {fr:'الفرنسية',ar:'العربية'};
  const categories = {
    curriculum:'المناهج والتوجيهات', lesson:'الدروس', worksheet:'الجذاذات', presentation:'العروض التقديمية',
    assessment:'الفروض والتقويم', exam:'الامتحانات', correction:'التصحيح',
    planning:'التخطيط السنوي', professional:'وثائق مهنية', training:'التكوين المستمر', other:'موارد أخرى'
  };
  const trainingDomains = [
    {id:'didactic-foundations',title:'أسس ديداكتيك SVT: النقل والنمذجة والإبستيمولوجيا',group:'ديداكتيك علوم الحياة والأرض',icon:'🧬',files:['01-']},
    {id:'didactic-planning',title:'تخطيط التعلمات والسيناريوهات',group:'ديداكتيك علوم الحياة والأرض',icon:'🧭',files:['02-']},
    {id:'didactic-management',title:'تدبير التعلمات والطرائق والنهج العلمي',group:'ديداكتيك علوم الحياة والأرض',icon:'🧪',files:['03-']},
    {id:'didactic-assessment',title:'تقويم التعلمات وصعوبات التعلم والدعم',group:'ديداكتيك علوم الحياة والأرض',icon:'📊',files:['07-']},
    {id:'edu-psychology',title:'سيكولوجيا التربية والتعلم',group:'علوم التربية',icon:'🧠',files:[]},
    {id:'edu-sociology',title:'سوسيولوجيا التربية وسيسيوسيكولوجيا التربية',group:'علوم التربية',icon:'👥',files:[]},
    {id:'edu-assessment',title:'التقويم والدعم التربويان',group:'علوم التربية',icon:'📝',files:[]},
    {id:'professional-practice',title:'الكفايات وتحليل الممارسة المهنية',group:'الوضعية المهنية',icon:'🎓',files:['06-']},
    {id:'institution',title:'الحياة المدرسية وآليات اشتغال المؤسسة',group:'الوضعية المهنية',icon:'🏫',files:['04-','05-']},
    {id:'communication',title:'التواصل والعلاقات التربوية والإدارية',group:'الوضعية المهنية',icon:'🤝',files:[]}
  ];
  let activeTrainingDomain = 'all';
  const icons = {pdf:'📕',doc:'📘',docx:'📘',ppt:'📊',pptx:'📊',xls:'📗',xlsx:'📗',odt:'📘',odp:'📊',jpg:'🖼️',jpeg:'🖼️',png:'🖼️',webp:'🖼️',zip:'🗜️',txt:'📄',html:'🌐'};
  const allowed = new Set(['pdf','doc','docx','ppt','pptx','xls','xlsx','odt','odp','jpg','jpeg','png','webp','txt','zip','html']);
  const MAX_FILE = 50 * 1024 * 1024;
  let client = null, user = null, member = null, isAdmin = false, authView = 'login', resources = [];
  let favoriteResourceIds = new Set(), favoriteOffset = 0, favoriteHasMore = false, favoriteLoading = false, favoriteRefreshPending = false, favoriteLoadRequest = 0;
  const pendingFavoriteIds = new Set();
  const publicationRequests = new Map();
  const memberStatusLabels = {pending:'قيد المراجعة', approved:'مقبول', suspended:'معلق'};
  const publicationStatusLabels = {pending:'طلب النشر العام قيد المراجعة', approved:'منشور في المكتبة العامة', rejected:'طلب النشر العام مرفوض', withdrawn:'تم سحب طلب النشر العام'};
  let uploadInProgress = false;
  let resourceScope = 'all';
  let sessionGeneration = 0;
  let authorizationKey = null;

  function captureCommunitySession() {
    return { user, generation: sessionGeneration };
  }
  function communitySessionIsCurrent(snapshot) {
    return !!(snapshot && snapshot.user && user && snapshot.user.id === user.id && snapshot.generation === sessionGeneration);
  }
  function clearCommunityView() {
    resources = [];
    publicationRequests.clear();
    favoriteResourceIds.clear();
    adminMembersById.clear();
    adminSelectedMembers.clear();
    favoriteOffset = 0; favoriteHasMore = false;
    favoriteLoadRequest++; favoriteLoading = false; favoriteRefreshPending = false;
    ['tc-resource-grid','tc-my-resources','tc-favorites-grid','tc-admin-members','tc-admin-resources','tc-admin-activity'].forEach(id => {
      const node = $(id); if (node) node.replaceChildren();
    });
    if ($('tc-admin-members-summary')) $('tc-admin-members-summary').textContent = '';
    const memberExportButton = $('tc-admin-members-export');
    if (memberExportButton) { memberExportButton.disabled = false; memberExportButton.textContent = '⬇ تصدير الأعضاء CSV'; }
    if ($('tc-admin-member-bulk-status')) $('tc-admin-member-bulk-status').textContent = '';
    syncAdminMemberSelection();
    if ($('tc-member-dialog')?.open) $('tc-member-dialog').close();
    ['tc-admin-panel','tc-admin-tab','tc-dashboard'].forEach(id => { if ($(id)) $(id).hidden = true; });
    document.querySelectorAll('.tc-dashboard-tabs [data-panel]').forEach(tab => {
      const active = tab.dataset.panel === 'mine';
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      const panel = $('tc-' + tab.dataset.panel + '-panel');
      if (panel) { panel.hidden = !active; panel.setAttribute('aria-hidden', String(!active)); }
    });
    ['tc-edit-dialog','tc-upload-dialog','tc-auth-dialog'].forEach(id => { const dialog = $(id); if (dialog && dialog.open) dialog.close(); });
    ['tc-edit-form','tc-upload-form','tc-profile-form'].forEach(id => { const form = $(id); if (form) form.reset(); });
    const profileMessage = $('tc-profile-message');
    if (profileMessage) { profileMessage.textContent = ''; profileMessage.classList.remove('success'); }
    const actionStatus = $('tc-action-status');
    if (actionStatus) { actionStatus.textContent = ''; actionStatus.classList.remove('is-error','is-success'); }
    if ($('tc-password')) $('tc-password').value = '';
    if ($('tc-member-label')) $('tc-member-label').textContent = '';
    const workspaceNav = $('tc-workspace-nav');
    if (workspaceNav) workspaceNav.hidden = true;
  }
  const PAGE_SIZE = 50;
  let adminActivitySearchTimer = null;
  let libraryOffset = 0, libraryHasMore = false, libraryRequest = 0, libraryLoading = false, libraryRefreshPending = false, librarySearchTimer = null, mySearchTimer = null, myOffset = 0, myHasMore = false, myLoading = false, myRefreshPending = false, adminMembersLoading = false, adminResourcesLoading = false, adminMembersOffset = 0, adminResourcesOffset = 0, adminMembersMore = false, adminResourcesMore = false, adminMembersRefreshPending = false, adminResourcesRefreshPending = false, adminMemberSearchTimer = null, adminResourceSearchTimer = null, adminActivityOffset = 0, adminActivityMore = false, adminActivityLoading = false, adminActivityRefreshPending = false;
  const adminMembersById = new Map();
  const adminSelectedMembers = new Set();
  let adminMembersBulkBusy = false;

  function message(id, value, good) {
    const el = $(id); if (!el) return;
    el.textContent = value || ''; el.classList.toggle('success', !!good);
  }
  let actionStatusTimer = null;
  function notifyAction(value, tone = 'info') {
    const el = $('tc-action-status'); if (!el) return;
    clearTimeout(actionStatusTimer);
    el.textContent = value || '';
    el.classList.toggle('is-error', tone === 'error');
    el.classList.toggle('is-success', tone === 'success');
    if (!value) return;
    actionStatusTimer = setTimeout(() => {
      if (el.textContent === value) { el.textContent = ''; el.classList.remove('is-error','is-success'); }
    }, 9000);
  }
  function updateSelectedFileHint() {
    const input = $('tc-file');
    const hint = $('tc-file-hint');
    if (!input || !hint) return;
    const file = input.files && input.files[0];
    hint.classList.remove('tc-file-hint-error', 'tc-file-hint-valid');
    if (!file) {
      hint.textContent = 'HTML وPDF وWord وPowerPoint وExcel وغيرها · الحد الأقصى 50 MB';
      return;
    }
    const ext = fileExt(file.name);
    const size = (file.size / 1048576).toFixed(1);
    if (!allowed.has(ext)) {
      hint.textContent = 'صيغة غير مدعومة: .' + (ext || 'غير معروفة') + ' · اختر PDF أو Office أو صورة أو TXT أو ZIP.';
      hint.classList.add('tc-file-hint-error');
      return;
    }
    if (file.size <= 0) {
      hint.textContent = 'الملف فارغ ولا يحتوي على بيانات. اختر ملفاً آخر.';
      hint.classList.add('tc-file-hint-error');
      return;
    }
    if (file.size > MAX_FILE) {
      hint.textContent = file.name + ' · ' + size + ' MB — تجاوز الحد الأقصى المسموح به (50 MB).';
      hint.classList.add('tc-file-hint-error');
      return;
    }
    hint.textContent = '✓ ' + file.name + ' · ' + size + ' MB · جاهز للرفع';
    hint.classList.add('tc-file-hint-valid');
  }
  function openAuth(view) {
    authView = view || 'login';
    const dialog = $('tc-auth-dialog');
    const registering = authView === 'register';
    $('tc-auth-title').textContent = registering ? 'إنشاء حساب في مجتمع الأساتذة' : 'الدخول إلى مجتمع الأساتذة';
    $('tc-register-fields').hidden = !registering;
    $('tc-name').required = registering;
    $('tc-password').autocomplete = registering ? 'new-password' : 'current-password';
    $('tc-auth-submit').textContent = registering ? 'إنشاء الحساب' : 'دخول';
    document.querySelectorAll('[data-auth-view]').forEach(b => {
      const selected = b.dataset.authView === authView;
      b.classList.toggle('active', selected);
      b.setAttribute('aria-pressed', String(selected));
    });
    message('tc-auth-message', '');
    // Tabs can switch views while the native dialog is already open.
    // Calling showModal() again on an open dialog throws InvalidStateError.
    if (!dialog.open) dialog.showModal();
    (registering ? $('tc-name') : $('tc-email')).focus();
  }
  function setSignedInUI() {
    const approved = isAdmin || (member && member.status === 'approved');
    if ($('tc-workspace-nav')) $('tc-workspace-nav').hidden = !user;
    if ($('tc-workspace-admin')) $('tc-workspace-admin').hidden = !isAdmin;
    $('tc-account').textContent = user ? 'حسابي المهني' : 'دخول الأساتذة';
    $('tc-dashboard').hidden = !user;
    $('tc-upload-open').disabled = !approved;
    $('tc-hero-join').textContent = user ? 'الانتقال إلى مساحتي المهنية ←' : 'انضم إلى مجتمع الأساتذة ←';
    if (!user) {
      $('tc-library-state').hidden = false;
      $('tc-library-state').textContent = 'سجّل الدخول إلى مجتمع الأساتذة للاطلاع على الموارد المشتركة.';
      $('tc-resource-grid').innerHTML = '';
      return;
    }
    $('tc-member-label').textContent = (member && member.display_name) || user.email || '';
    fillProfileForm();
    $('tc-admin-tab').hidden = !isAdmin;
    if (!isAdmin) {
      $('tc-admin-panel').hidden = true;
      $('tc-admin-panel').setAttribute('aria-hidden', 'true');
      ['tc-admin-members','tc-admin-resources','tc-admin-activity'].forEach(id => $(id).replaceChildren());
      if ($('tc-admin-tab').classList.contains('active')) {
        $('tc-admin-tab').classList.remove('active');
        $('tc-admin-tab').setAttribute('aria-selected', 'false');
        $('tc-tab-mine').click();
      }
    }
    $('tc-membership-status').textContent = isAdmin
      ? 'أنت مدير المنصة. يمكنك إدارة طلبات الانضمام والموارد المشتركة.'
      : member && member.status === 'approved'
        ? 'عضويتك مفعّلة. يمكنك رفع مواردك ومشاركتها وتحميل موارد الزملاء.'
        : member && member.status === 'suspended'
          ? 'تم تعليق عضويتك في مجتمع الأساتذة. يرجى التواصل مع إدارة المنصة.'
          : 'تم استلام طلبك. ستصبح المكتبة والرفع متاحين بعد موافقة إدارة المنصة.';
    if (approved) loadLibrary();
    else {
      $('tc-library-state').hidden = false;
      $('tc-library-state').textContent = 'طلب عضويتك قيد المراجعة. ستظهر المكتبة بعد موافقة إدارة المنصة.';
      $('tc-resource-grid').innerHTML = '';
    }
    loadMyResources();
    if (isAdmin) { loadAdmin(); loadAdminActivity(true); }
  }
  function fillProfileForm() {
    if (!member || !$('tc-profile-form')) return;
    $('tc-profile-name').value = member.display_name || '';
    if ($('tc-profile-public')) $('tc-profile-public').checked = member.is_profile_public === true;
    $('tc-profile-title').value = member.professional_title || '';
    $('tc-profile-school').value = member.school_name || '';
    $('tc-profile-city').value = member.city || '';
    $('tc-profile-region').value = member.region || '';
    $('tc-profile-bio').value = member.bio || '';
    $('tc-profile-interests').value = Array.isArray(member.interests) ? member.interests.join('، ') : '';
    $('tc-profile-skills').value = Array.isArray(member.skills) ? member.skills.join('، ') : '';
    const levels = new Set(Array.isArray(member.teaching_levels) ? member.teaching_levels : []);
    const streams = new Set(Array.isArray(member.streams) ? member.streams : []);
    document.querySelectorAll('input[name="profile-level"]').forEach(input => { input.checked = levels.has(input.value); });
    document.querySelectorAll('input[name="profile-stream"]').forEach(input => { input.checked = streams.has(input.value); });
  }
  function profileTags(value, limit, maxLength) {
    const seen = new Set();
    return String(value || '').split(/[,،;؛\n]/).map(item => item.trim().slice(0,maxLength))
      .reduce((tags,item) => {
        const key = item.toLocaleLowerCase();
        if (item && !seen.has(key) && tags.length < limit) {
          seen.add(key);
          tags.push(item);
        }
        return tags;
      },[]);
  }
  async function handleProfileSave(event) {
    event.preventDefault();
    message('tc-profile-message','');
    if (!user || !member || !member.user_id) {
      return message('tc-profile-message','تعذر العثور على ملف العضوية الحالي. حدّث الصفحة أو تواصل مع إدارة المجتمع.');
    }
    const displayName = $('tc-profile-name').value.trim();
    const title = $('tc-profile-title').value.trim();
    const school = $('tc-profile-school').value.trim();
    const city = $('tc-profile-city').value.trim();
    const region = $('tc-profile-region').value.trim();
    const bio = $('tc-profile-bio').value.trim();
    if (displayName.length < 2 || displayName.length > 100) return message('tc-profile-message','يجب أن يتراوح الاسم المعروض بين حرفين و100 حرف.');
    if (title.length > 120 || school.length > 160 || city.length > 100 || region.length > 100 || bio.length > 1200) {
      return message('tc-profile-message','تحقق من أطوال الحقول؛ النبذة لا تتجاوز 1200 حرف.');
    }
    const teachingLevels = Array.from(document.querySelectorAll('input[name="profile-level"]:checked'), input => input.value);
    const streams = Array.from(document.querySelectorAll('input[name="profile-stream"]:checked'), input => input.value);
    const interests = profileTags($('tc-profile-interests').value,12,80);
    const skills = profileTags($('tc-profile-skills').value,20,60);
    const session = captureCommunitySession();
    const submit = $('tc-profile-save');
    submit.disabled = true;
    submit.textContent = 'جارٍ حفظ الملف...';
    try {
      if (!communitySessionIsCurrent(session)) return;
      const result = await client.from('teacher_community_members').update({
        display_name:displayName, professional_title:title, school_name:school,
        city, region, bio, teaching_levels:teachingLevels, streams, interests, skills,
        is_profile_public: $('tc-profile-public').checked,
        updated_at:new Date().toISOString()
      }).eq('user_id',user.id).select(memberProfileColumns).maybeSingle();
      if (!communitySessionIsCurrent(session)) return;
      if (result.error) throw result.error;
      if (!result.data) throw new Error('لم يُحفظ الملف. تحقق من حالة العضوية أو أعد تحميل الصفحة.');
      member = result.data;
      $('tc-member-label').textContent = displayName;
      fillProfileForm();
      message('tc-profile-message','تم حفظ ملفك المهني بنجاح.',true);
    } catch (error) {
      if (communitySessionIsCurrent(session)) {
        console.warn('[Teacher community profile]',error);
        message('tc-profile-message','تعذر حفظ الملف المهني. تحقق من الاتصال ثم حاول مرة أخرى.');
      }
    } finally {
      if (communitySessionIsCurrent(session)) {
        submit.disabled = false;
        submit.textContent = 'حفظ الملف المهني';
      }
    }
  }
  async function ensureMember(requestUser = user, allowAdminRegistration = false) {
    const user = requestUser;
    if (!user) return null;
    const { data, error } = await client.from('teacher_community_members')
      .select(memberProfileColumns)
      .eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    if (data) return data;
    const meta = user.user_metadata || {};
    const displayName = String(meta.teacher_display_name || meta.display_name || (user.email || 'أستاذ').split('@')[0]).trim().slice(0,100) || 'أستاذ';
    const row = {
      user_id: user.id, display_name: displayName,
      professional_title: String(meta.professional_title || '').slice(0,120),
      school_name: String(meta.school_name || '').slice(0,160), status: allowAdminRegistration ? 'approved' : 'pending'
    };
    const inserted = await client.from('teacher_community_members').insert(row).select().single();
    if (inserted.error) {
      // SIGNED_IN and the form handler can refresh the session almost simultaneously.
      // If both try to create the first membership row, reuse the row created by the other request.
      if (inserted.error.code === '23505') {
        const existing = await client.from('teacher_community_members')
          .select(memberProfileColumns)
          .eq('user_id', user.id).maybeSingle();
        if (existing.error) throw existing.error;
        if (existing.data) return existing.data;
      }
      throw inserted.error;
    }
    return inserted.data;
  }
  async function refreshSession() {
    if (!client) return;
    const generation = ++sessionGeneration;
    const { data, error } = await client.auth.getUser();
    if (generation !== sessionGeneration) return;
    if (error && error.name !== 'AuthSessionMissingError') throw error;
    const sessionUser = data && data.user || null;
    let nextAdmin = false, nextMember = null;
    if (sessionUser) {
      const adminCheck = await client.rpc('gosvt_teacher_community_is_admin');
      if (generation !== sessionGeneration) return;
      if (adminCheck.error) throw adminCheck.error;
      nextAdmin = adminCheck.data === true;
      nextMember = await ensureMember(sessionUser,nextAdmin);
    }
    if (generation !== sessionGeneration) return;
    const nextKey = sessionUser ? sessionUser.id + ':' + (nextAdmin ? 'admin' : nextMember && nextMember.status) : 'guest';
    if (authorizationKey && authorizationKey !== nextKey) {
      clearCommunityView();
      window.location.reload();
      return;
    }
    authorizationKey = nextKey;
    user = sessionUser; member = nextMember; isAdmin = nextAdmin;
    setSignedInUI();
  }
  function fileExt(name) { return (String(name).split('.').pop() || '').toLowerCase(); }
  function fileMime(file) {
    // Prefer the allow-listed extension mapping over browser-provided MIME.
    // Some browsers/operating systems report application/octet-stream for valid files.
    const byExtension = {
      pdf:'application/pdf', html:'text/html', doc:'application/msword',
      docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ppt:'application/vnd.ms-powerpoint',
      pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      xls:'application/vnd.ms-excel',
      xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      odt:'application/vnd.oasis.opendocument.text',
      odp:'application/vnd.oasis.opendocument.presentation',
      jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', webp:'image/webp',
      txt:'text/plain', zip:'application/zip'
    };
    return byExtension[fileExt(file.name)] || (file.type && file.type !== 'application/octet-stream' ? file.type : '');
  }
  function fileIcon(name) { return icons[fileExt(name)] || '📄'; }
  function dateLabel(value) {
    try { return new Intl.DateTimeFormat('ar-MA',{year:'numeric',month:'short',day:'numeric'}).format(new Date(value)); }
    catch (_) { return ''; }
  }
  function resourceMetadata(prefix) {
    const year = $('tc-' + prefix + '-school-year').value.trim();
    if (year && !/^\d{4}-\d{4}$/.test(year)) throw new Error('اكتب السنة الدراسية بالصيغة 2026-2027.');
    return {
      school_level:$('tc-' + prefix + '-level').value || null,
      school_stream:$('tc-' + prefix + '-stream').value || null,
      language:$('tc-' + prefix + '-language').value || null,
      school_year:year || null,
      chapter:$('tc-' + prefix + '-chapter').value.trim() || null,
      theme:$('tc-' + prefix + '-theme').value.trim() || null
    };
  }
  function fillResourceMetadata(prefix, resource) {
    $('tc-' + prefix + '-level').value = resource.school_level || '';
    $('tc-' + prefix + '-stream').value = resource.school_stream || '';
    $('tc-' + prefix + '-language').value = resource.language || '';
    $('tc-' + prefix + '-school-year').value = resource.school_year || '';
    $('tc-' + prefix + '-chapter').value = resource.chapter || '';
    $('tc-' + prefix + '-theme').value = resource.theme || '';
  }
  function resourceMetadataLabel(resource) {
    return [
      resourceLevelLabels[resource.school_level], resourceStreamLabels[resource.school_stream],
      resourceLanguageLabels[resource.language], resource.school_year,
      (trainingDomains.find(domain => domain.id === resource.chapter)?.title || resource.chapter), resource.theme
    ].filter(Boolean).map(value => '<span class="tc-resource-facet">' + escapeHtml(value) + '</span>').join('');
  }
  function publicationState(resource, own) {
    const request = publicationRequests.get(resource.id);
    return {
      request,
      label: request ? (publicationStatusLabels[request.status] || '') : '',
      canWithdraw: Boolean(own && request && ['pending','approved'].includes(request.status)),
      canSubmit: Boolean(own && resource.status === 'published' && (!request || ['withdrawn','rejected'].includes(request.status)))
    };
  }
  function resourceCard(r, own) {
    const owner = r.owner_id === (user && user.id) ? 'ملفي' : 'مساهمة من المجتمع';
    const adminOwn = isAdmin && r.owner_id === user.id ? 'إدارة المنصة' : owner;
    const publication = publicationState(r, own);
    const statusLabel = r.status === 'hidden' ? 'مخفي عن المكتبة' : (r.is_shared ? 'منشور ومشترك' : 'منشور — خاص');
    const statusClass = r.status === 'hidden' ? 'tc-resource-status-hidden' : (r.is_shared ? 'tc-resource-status-shared' : 'tc-resource-status-private');
    const canFavorite = !!(user && (isAdmin || (member && member.status === 'approved')) && r.status === 'published' && r.is_shared);
    const favoriteOn = favoriteResourceIds.has(r.id);
    return '<article class="tc-resource-card" data-resource-id="' + escapeHtml(r.id) + '">' +
      '<div class="tc-resource-top"><span class="tc-file-icon">' + fileIcon(r.file_name) + '</span><span class="tc-pill">' + escapeHtml(categories[r.category] || categories.other) + '</span></div>' +
      '<h3>' + escapeHtml(r.title) + '</h3><p>' + escapeHtml(r.description || 'لا يوجد وصف إضافي لهذه الوثيقة.') + '</p>' +
      '<div class="tc-resource-meta"><span>' + escapeHtml(adminOwn) + '</span><span>· ' + escapeHtml(dateLabel(r.created_at)) + '</span><span>· ' + (r.size_bytes/1048576).toFixed(1) + ' MB</span></div>' +
      '<div class="tc-resource-meta"><span>' + escapeHtml(r.file_name) + '</span><span class="tc-resource-status ' + statusClass + '" role="status">' + statusLabel + '</span>' +
      (publication.label ? '<span class="tc-publication-status is-' + escapeHtml(publication.request.status) + '" role="status">' + escapeHtml(publication.label) + '</span>' : '') + '</div>' +
      (resourceMetadataLabel(r) ? '<div class="tc-resource-facets">' + resourceMetadataLabel(r) + '</div>' : '') +
      '<div class="tc-resource-actions">' +
      (canFavorite ? '<button type="button" class="tc-favorite-button ' + (favoriteOn ? 'is-active' : '') + '" data-favorite="' + escapeHtml(r.id) + '" aria-pressed="' + String(favoriteOn) + '">' + (favoriteOn ? '★ محفوظة' : '☆ أضف للمفضلة') + '</button>' : '') +
      (['application/pdf','image/jpeg','image/png','image/webp','text/html'].includes(r.mime_type) ? '<button type="button" data-preview="' + escapeHtml(r.id) + '">👁 معاينة</button>' : '') +
      ((isAdmin || !(r.mime_type === 'text/html' || ['html','htm'].includes(fileExt(r.file_name)))) ? '<button type="button" data-download="' + escapeHtml(r.id) + '">⬇ تحميل</button>' : '<button type="button" data-download="' + escapeHtml(r.id) + '">⬇ تحميل PDF</button>') +
      ((isAdmin || (own && member && member.status === 'approved')) ? '<button type="button" data-edit-resource="' + escapeHtml(r.id) + '">تعديل البيانات</button>' : '') +
      ((own || isAdmin) ? '<button type="button" class="danger" data-delete="' + escapeHtml(r.id) + '">حذف</button>' : '') +
      (publication.canSubmit ? '<button type="button" data-publication-submit="' + escapeHtml(r.id) + '">طلب النشر في المكتبة العامة</button>' : '') +
      (publication.canWithdraw ? '<button type="button" data-publication-withdraw="' + escapeHtml(r.id) + '">' + (publication.request.status === 'approved' ? 'إيقاف النشر العام' : 'سحب طلب النشر العام') + '</button>' : '') +
      ((isAdmin || (own && member && member.status === 'approved')) ? '<button type="button" data-toggle-share="' + escapeHtml(r.id) + '">' + (r.is_shared ? 'إلغاء المشاركة' : 'مشاركة') + '</button>' : '') +
      '</div></article>';
  }
  async function loadFavoriteIds(resourceIds, session = captureCommunitySession()) {
    if (!user || !(isAdmin || (member && member.status === 'approved')) || !resourceIds.length) return;
    try {
      const result = await client.from('teacher_community_resource_favorites')
        .select('resource_id').eq('user_id',user.id).in('resource_id',resourceIds);
      if (!communitySessionIsCurrent(session)) return;
      if (result.error) throw result.error;
      resourceIds.forEach(id => favoriteResourceIds.delete(id));
      (result.data || []).forEach(row => favoriteResourceIds.add(row.resource_id));
    } catch (error) {
      if (communitySessionIsCurrent(session)) console.warn('[Teacher community favorites]',error);
    }
  }
  async function loadPublicationRequests(resourceIds, session = captureCommunitySession()) {
    if (!user || !resourceIds || !resourceIds.length) return;
    try {
      const result = await client.from('teacher_publication_requests')
        .select('id,resource_id,status,review_note,reviewed_at,updated_at')
        .in('resource_id', resourceIds);
      if (!communitySessionIsCurrent(session)) return;
      if (result.error) throw result.error;
      (result.data || []).forEach(row => {
        if (row && row.resource_id && row.status) publicationRequests.set(row.resource_id, row);
      });
    } catch (error) {
      if (communitySessionIsCurrent(session)) console.warn('[Teacher community publication status]',error);
    }
  }
  let teacherDirectoryRows = [];
  function renderTeacherDirectory(rows) {
    teacherDirectoryRows = rows || [];
    const grid = $('tc-directory-grid');
    const empty = $('tc-directory-empty');
    if (!grid || !empty) return;
    const q = ($('tc-directory-search')?.value || '').trim().toLocaleLowerCase();
    const filtered = teacherDirectoryRows.filter(row => !q || [
      row.display_name,row.professional_title,row.bio,row.region,
      ...(row.teaching_levels || []),...(row.streams || []),
      ...(row.interests || []),...(row.skills || [])
    ].join(' ').toLocaleLowerCase().includes(q));
    grid.innerHTML = filtered.map(row => {
      const tags = [...(row.teaching_levels || []),...(row.streams || [])].map(v => escapeHtml(v)).join(' · ');
      const chips = [...(row.interests || []),...(row.skills || [])].slice(0,8)
        .map(v => '<span class="tc-directory-chip">' + escapeHtml(v) + '</span>').join('');
      return '<article class="tc-directory-card"><div class="tc-directory-avatar" aria-hidden="true">👩‍🏫</div>' +
        '<h3>' + escapeHtml(row.display_name || 'أستاذ(ة)') + '</h3>' +
        '<p class="tc-directory-title">' + escapeHtml(row.professional_title || 'عضو في مجتمع الأساتذة') + '</p>' +
        (row.region ? '<p class="tc-directory-region">📍 ' + escapeHtml(row.region) + '</p>' : '') +
        (row.bio ? '<p class="tc-directory-bio">' + escapeHtml(row.bio) + '</p>' : '') +
        (tags ? '<p class="tc-directory-levels">' + tags + '</p>' : '') +
        (chips ? '<div class="tc-directory-chips">' + chips + '</div>' : '') +
        '</article>';
    }).join('');
    empty.hidden = filtered.length > 0;
    empty.textContent = q && !filtered.length ? 'لا توجد ملفات مهنية تطابق بحثك.' : 'لا توجد ملفات مهنية منشورة بعد. يمكنك تفعيل ظهور ملفك من تبويب «ملفي المهني».';
  }
  async function loadTeacherDirectory() {
    const state = $('tc-directory-state');
    if (!user || !(isAdmin || (member && member.status === 'approved'))) {
      if (state) state.textContent = 'دليل الأساتذة متاح للأعضاء المقبولين بعد تسجيل الدخول.';
      return;
    }
    const session = captureCommunitySession();
    if (state) state.textContent = 'جارٍ تحميل الملفات المهنية المنشورة...';
    try {
      const result = await client.from('teacher_community_public_profiles')
        .select('display_name,professional_title,bio,region,teaching_levels,streams,interests,skills')
        .order('display_name',{ascending:true}).limit(200);
      if (!communitySessionIsCurrent(session)) return;
      if (result.error) throw result.error;
      renderTeacherDirectory(result.data || []);
      if (state) state.textContent = (result.data || []).length
        ? 'الملفات الظاهرة هنا نُشرت بموافقة أصحابها فقط. لا تُعرض عناوين البريد أو أسماء المؤسسات.'
        : 'لا توجد ملفات مهنية منشورة حالياً.';
    } catch (error) {
      if (!communitySessionIsCurrent(session)) return;
      console.warn('[Teacher directory]',error);
      if (state) state.textContent = 'تعذر تحميل دليل الأساتذة. تحقق من الاتصال ثم أعد المحاولة.';
    }
  }

  async function loadCategoryCounts(session) {
    try {
      const { data, error } = await client.from('teacher_community_resources')
        .select('category').eq('status','published').eq('is_shared',true).limit(2000);
      if (error || !communitySessionIsCurrent(session)) return;
      const counts = {};
      (data || []).forEach(row => { counts[row.category] = (counts[row.category] || 0) + 1; });
      document.querySelectorAll('[data-category-count]').forEach(node => {
        const category = node.dataset.categoryCount;
        node.textContent = String(counts[category] || 0) + ' مورد';
      });
    } catch (error) {
      console.warn('[Teacher community category counts]', error);
    }
  }

  async function loadLibrary(reset = true) {
    if (!user || !(isAdmin || (member && member.status === 'approved'))) return;
    const session = captureCommunitySession();
    if (reset) void loadCategoryCounts(session);
    if (libraryLoading) {
      // Queue a fresh query when search/category changes during an active request.
      // Ignore duplicate pagination clicks so the same range is never appended twice.
      if (reset) libraryRefreshPending = true;
      return;
    }
    libraryLoading = true;
    const moreButton = $('tc-library-more');
    if (moreButton) moreButton.disabled = true;
    if (reset) {
      resources = []; libraryOffset = 0; libraryHasMore = false;
      publicationRequests.clear();
      $('tc-resource-grid').replaceChildren();
      if ($('tc-library-results-summary')) $('tc-library-results-summary').hidden = true;
      $('tc-library-state').hidden = false;
      $('tc-library-state').textContent = 'جارٍ البحث في جميع الموارد المشتركة...';
      $('tc-library-more').hidden = true;
    }
    const requestId = ++libraryRequest;
    try {
      const rawSearch = ($('tc-search').value || '').trim();
      // Restrict PostgREST filter syntax characters so user input remains plain search text.
      const q = rawSearch.replace(/[^\p{L}\p{N}\s_-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
      const category = $('tc-category').value;
      const fileType = $('tc-file-type') ? $('tc-file-type').value : '';
      const level = $('tc-level').value, stream = $('tc-stream').value, language = $('tc-language').value;
      const schoolYear = $('tc-school-year-filter').value.trim();
      if (schoolYear && !/^\d{4}-\d{4}$/.test(schoolYear)) {
        $('tc-library-state').hidden = false;
        $('tc-library-state').textContent = 'اكتب السنة الدراسية بالصيغة 2026-2027.';
        return;
      }
      const sort = $('tc-library-sort') ? $('tc-library-sort').value : 'newest';
      let query = client.from('teacher_community_resources')
        .select('*').eq('status','published').eq('is_shared',true);
      if (category) query = query.eq('category', category);
      if (typeof resourceScope !== 'undefined' && resourceScope === 'general') {
        query = query.is('school_level', null).in('category', ['curriculum','presentation','planning','professional','training','other']);
      } else if (typeof resourceScope !== 'undefined' && resourceScope === 'unassigned') {
        query = query.is('school_level', null).in('category', ['lesson','assessment','exam','correction']);
      } else if (level) query = query.eq('school_level',level);
      if (stream) query = query.eq('school_stream',stream);
      if (language) query = query.eq('language',language);
      if (schoolYear) query = query.eq('school_year',schoolYear);
      const fileMimeTypes = {
        pdf: ['application/pdf'],
        word: ['application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.oasis.opendocument.text'],
        presentation: ['application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/vnd.oasis.opendocument.presentation'],
        spreadsheet: ['application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
        image: ['image/jpeg','image/png','image/webp'],
        other: ['text/plain','application/zip']
      };
      if (fileType && fileMimeTypes[fileType]) query = query.in('mime_type', fileMimeTypes[fileType]);
      if (q) {
        const pattern = '%' + q + '%';
        query = query.or('title.ilike.' + pattern + ',description.ilike.' + pattern + ',file_name.ilike.' + pattern + ',chapter.ilike.' + pattern + ',theme.ilike.' + pattern + ',school_year.ilike.' + pattern);
      }
      const start = reset ? 0 : libraryOffset;
      const primaryOrder = sort === 'title' ? 'title' : 'created_at';
      const ascending = sort === 'oldest' || sort === 'title';
      const { data, error } = await query
        .order(primaryOrder,{ascending}).order('id',{ascending:sort === 'title' || sort === 'oldest'})
        .range(start, start + PAGE_SIZE - 1);
      if (requestId !== libraryRequest || !communitySessionIsCurrent(session)) return;
      if (error) {
        $('tc-library-state').hidden = false;
        $('tc-library-state').textContent = 'تعذر تحميل المكتبة: ' + error.message;
        return;
      }
      const page = data || [];
      await loadFavoriteIds(page.map(resource => resource.id),session);
      await loadPublicationRequests(page.map(resource => resource.id),session);
      if (!communitySessionIsCurrent(session)) return;
      if (reset) void updateMyStats();
      resources = reset ? page : resources.concat(page);
      libraryOffset = start + page.length;
      libraryHasMore = page.length === PAGE_SIZE;
      $('tc-library-more').hidden = !libraryHasMore;
      renderLibrary();
    } catch (err) {
      if (requestId === libraryRequest && communitySessionIsCurrent(session)) {
        $('tc-library-state').hidden = false;
        $('tc-library-state').textContent = 'تعذر الاتصال بالمكتبة. تحقق من اتصالك بالإنترنت ثم أعد المحاولة.';
        if (reset) $('tc-library-more').hidden = true;
      }
    } finally {
      libraryLoading = false;
      if (communitySessionIsCurrent(session) && moreButton) moreButton.disabled = false;
      if (communitySessionIsCurrent(session) && libraryRefreshPending && user) {
        libraryRefreshPending = false;
        void loadLibrary(true);
      }
    }
  }
  function updateLibraryResetVisibility() {
    const active = Boolean(($('tc-search').value || '').trim() || $('tc-category').value ||
      $('tc-file-type').value || resourceScope !== 'all' || $('tc-level').value || $('tc-stream').value || $('tc-language').value ||
      ($('tc-school-year-filter').value || '').trim() || $('tc-library-sort').value !== 'newest');
    $('tc-library-reset').hidden = !active;
  }
  function updateMyResetVisibility() {
    const active = Boolean(($('tc-my-search').value || '').trim() ||
      $('tc-my-filter').value !== 'all' || $('tc-my-sort').value !== 'newest');
    $('tc-my-reset').hidden = !active;
  }
  function trainingDomainMatches(resource, domain) {
    if (!domain || domain === 'all') return true;
    const config = trainingDomains.find(item => item.id === domain);
    if (!config) return false;
    if (resource.chapter === config.id) return true;
    if (!config.files.length) return false;
    const name = String(resource.file_name || '');
    return config.files.some(prefix => name.startsWith(prefix));
  }
  function mountTrainingDomains() {
    if (new URLSearchParams(window.location.search).get('category') !== 'training') return;
    const library = $('library');
    if (!library || $('tc-training-domain-nav')) return;
    const heading = library.querySelector('.tc-section-heading h2');
    const intro = library.querySelector('.tc-section-heading p');
    if (heading) heading.textContent = 'التكوين المستمر';
    if (intro) intro.textContent = 'اختر مجال التكوين لعرض الدروس المرتبطة به. تبقى موارد التكوين المستمر مستقلة عن باقي تصنيفات المكتبة.';

    // The training library has its own domain navigation; hide only the
    // general school-level, stream, language, category and file-type filters.
    ['tc-resource-scope-nav','tc-resource-facet-nav','tc-level','tc-stream','tc-language','tc-category','tc-file-type'].forEach(id => {
      const control = $(id);
      if (control) {
        control.hidden = true;
        control.style.display = 'none';
      }
    });
    // Keep the training category fixed and prevent stale general filters.
    $('tc-category').value = 'training';
    ['tc-level','tc-stream','tc-language','tc-file-type'].forEach(id => {
      const control = $(id);
      if (control) control.value = '';
    });
    resourceScope = 'all';
    const nav = document.createElement('section');
    nav.id = 'tc-training-domain-nav';
    nav.setAttribute('aria-label','تصنيفات دروس التكوين المستمر');
    nav.innerHTML = `
      <style>
        #tc-training-domain-nav{margin:18px 0 22px;padding:18px;border:1px solid #dce9e2;border-radius:18px;background:linear-gradient(145deg,#f7fbf8,#eef7f1)}
        #tc-training-domain-nav .training-domain-group{margin:0 0 16px}
        #tc-training-domain-nav .training-domain-group:last-child{margin-bottom:0}
        #tc-training-domain-nav h3{margin:0 0 10px;color:#155743;font-size:1rem}
        #tc-training-domain-nav .training-domain-buttons{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px}
        #tc-training-domain-nav button{display:flex;align-items:center;gap:10px;text-align:right;min-height:62px;padding:11px 13px;border:1px solid #d5e5dc;border-radius:13px;background:#fff;color:#155743;cursor:pointer;font:inherit}
        #tc-training-domain-nav button[aria-pressed="true"]{border-color:#176b54;background:#e4f3e9;box-shadow:inset 0 0 0 1px #176b54}
        #tc-training-domain-nav .training-domain-icon{font-size:1.45rem}
        #tc-training-domain-nav .training-domain-copy{display:flex;flex:1;flex-direction:column;gap:4px}
        #tc-training-domain-nav .training-domain-copy strong{font-size:.92rem}
        #tc-training-domain-nav .training-domain-copy small{color:#668174;font-size:.78rem}
        #tc-training-domain-nav .training-domain-count{white-space:nowrap;border-radius:20px;background:#edf4ef;padding:4px 8px;font-size:.75rem}
        @media(max-width:560px){#tc-training-domain-nav{padding:12px}#tc-training-domain-nav .training-domain-buttons{grid-template-columns:1fr}}
      </style>
      <div class="training-domain-group">
        <h3>📚 جميع دروس التكوين المستمر</h3>
        <div class="training-domain-buttons">
          <button type="button" data-training-domain="all" aria-pressed="true"><span class="training-domain-icon">📚</span><span class="training-domain-copy"><strong>جميع الدروس</strong><small>عرض جميع الدروس المنشورة</small></span><span class="training-domain-count" data-training-count="all">7 دروس</span></button>
        </div>
      </div>
      ${['ديداكتيك علوم الحياة والأرض','علوم التربية','الوضعية المهنية'].map(group => `
        <div class="training-domain-group">
          <h3>${group}</h3>
          <div class="training-domain-buttons">
            ${trainingDomains.filter(item => item.group === group).map(item => `
              <button type="button" data-training-domain="${item.id}" aria-pressed="false">
                <span class="training-domain-icon">${item.icon}</span>
                <span class="training-domain-copy"><strong>${item.title}</strong><small>عرض دروس هذا المجال</small></span>
                <span class="training-domain-count" data-training-count="${item.id}">—</span>
              </button>`).join('')}
          </div>
        </div>`).join('')}
    `;
    const results = $('tc-library-results-summary');
    library.insertBefore(nav, results || $('tc-resource-grid'));
    nav.addEventListener('click', event => {
      const button = event.target.closest('[data-training-domain]');
      if (!button) return;
      activeTrainingDomain = button.dataset.trainingDomain || 'all';
      nav.querySelectorAll('[data-training-domain]').forEach(item => {
        item.setAttribute('aria-pressed',String(item === button));
      });
      renderLibrary();
    });
  }
  function updateTrainingDomainCounts() {
    const nav = $('tc-training-domain-nav');
    if (!nav) return;
    const all = resources.length;
    const allCount = nav.querySelector('[data-training-count="all"]');
    if (allCount) allCount.textContent = all + ' دروس';
    trainingDomains.forEach(domain => {
      const count = resources.filter(resource => trainingDomainMatches(resource,domain.id)).length;
      const node = nav.querySelector('[data-training-count="' + domain.id + '"]');
      if (node) node.textContent = count + ' دروس';
    });
  }
  function renderLibrary() {
    const isTrainingPage = new URLSearchParams(window.location.search).get('category') === 'training';
    const visibleResources = isTrainingPage
      ? resources.filter(resource => trainingDomainMatches(resource,activeTrainingDomain))
      : resources;
    updateTrainingDomainCounts();
    $('tc-library-state').hidden = visibleResources.length > 0;
    $('tc-library-state').textContent = visibleResources.length
      ? ''
      : (isTrainingPage && activeTrainingDomain !== 'all'
        ? 'لا يوجد درس منشور مخصص لهذا المجال ضمن الموارد الحالية. ستظهر الدروس هنا عند إضافتها إلى التكوين المستمر.'
        : 'لا توجد موارد مطابقة. جرّب تغيير كلمات البحث أو التصنيف.');
    const summary = $('tc-library-results-summary');
    if (summary) {
      summary.hidden = visibleResources.length === 0;
      summary.textContent = visibleResources.length ? 'الدروس المعروضة في هذا المجال: ' + visibleResources.length : '';
    }
    $('tc-resource-grid').innerHTML = visibleResources.map(r => resourceCard(r, r.owner_id === user.id)).join('');
  }
  function syncFavoriteButtons(resourceId) {
    const active = favoriteResourceIds.has(resourceId);
    document.querySelectorAll('[data-favorite]').forEach(button => {
      if (button.dataset.favorite !== resourceId) return;
      button.setAttribute('aria-pressed',String(active));
      button.classList.toggle('is-active',active);
      button.textContent = active ? '★ محفوظة' : '☆ أضف للمفضلة';
    });
  }
  async function toggleFavorite(resourceId) {
    if (!user || !(isAdmin || (member && member.status === 'approved'))) throw new Error('تتاح المفضلة للأعضاء المقبولين فقط.');
    const session = captureCommunitySession();
    const pendingKey = session.user.id + ':' + resourceId;
    if (pendingFavoriteIds.has(pendingKey)) return;
    pendingFavoriteIds.add(pendingKey);
    const adding = !favoriteResourceIds.has(resourceId);
    try {
      if (!communitySessionIsCurrent(session)) return;
      if (adding) {
        const result = await client.from('teacher_community_resource_favorites')
          .insert({user_id:user.id,resource_id:resourceId}).select('resource_id').maybeSingle();
        if (!communitySessionIsCurrent(session)) return;
        if (result.error && result.error.code !== '23505') throw result.error;
        favoriteResourceIds.add(resourceId);
      } else {
        const result = await client.from('teacher_community_resource_favorites').delete()
          .eq('user_id',user.id).eq('resource_id',resourceId).select('resource_id').maybeSingle();
        if (!communitySessionIsCurrent(session)) return;
        if (result.error) throw result.error;
        favoriteResourceIds.delete(resourceId);
      }
      syncFavoriteButtons(resourceId);
      await updateMyStats();
      if ($('tc-tab-favorites').classList.contains('active')) await loadFavorites(true);
    } finally {
      pendingFavoriteIds.delete(pendingKey);
      if (communitySessionIsCurrent(session)) syncFavoriteButtons(resourceId);
    }
  }
  async function loadFavorites(reset = true) {
    if (!user) return;
    const panelState = $('tc-favorites-state');
    if (!(isAdmin || (member && member.status === 'approved'))) {
      panelState.hidden = false;
      panelState.textContent = 'تتاح المفضلة للأعضاء المقبولين فقط.';
      $('tc-favorites-grid').replaceChildren();
      $('tc-favorites-more').hidden = true;
      return;
    }
    const session = captureCommunitySession();
    if (favoriteLoading) {
      if (reset) favoriteRefreshPending = true;
      return;
    }
    const requestId = ++favoriteLoadRequest;
    favoriteLoading = true;
    const moreButton = $('tc-favorites-more');
    if (moreButton) moreButton.disabled = true;
    if (reset) {
      favoriteOffset = 0; favoriteHasMore = false;
      $('tc-favorites-grid').replaceChildren();
      panelState.hidden = false;
      panelState.textContent = 'جارٍ تحميل مواردك المفضلة...';
      moreButton.hidden = true;
    }
    try {
      const start = reset ? 0 : favoriteOffset;
      const favoritesResult = await client.from('teacher_community_resource_favorites')
        .select('resource_id,created_at').eq('user_id',user.id)
        .order('created_at',{ascending:false}).order('resource_id',{ascending:false})
        .range(start,start + PAGE_SIZE - 1);
      if (!communitySessionIsCurrent(session)) return;
      if (favoritesResult.error) throw favoritesResult.error;
      const favoriteRows = favoritesResult.data || [];
      const ids = favoriteRows.map(row => row.resource_id);
      let page = [];
      if (ids.length) {
        const resourcesResult = await client.from('teacher_community_resources').select('*')
          .in('id',ids).eq('status','published').eq('is_shared',true);
        if (!communitySessionIsCurrent(session)) return;
        if (resourcesResult.error) throw resourcesResult.error;
        const byId = new Map((resourcesResult.data || []).map(resource => [resource.id,resource]));
        page = ids.map(id => byId.get(id)).filter(Boolean);
        await loadPublicationRequests(page.map(resource => resource.id),session);
        if (!communitySessionIsCurrent(session)) return;
        page.forEach(resource => favoriteResourceIds.add(resource.id));
      }
      favoriteOffset = start + favoriteRows.length;
      favoriteHasMore = favoriteRows.length === PAGE_SIZE;
      moreButton.hidden = !favoriteHasMore;
      panelState.hidden = reset ? page.length > 0 : true;
      panelState.textContent = favoriteRows.length && !page.length
        ? 'الموارد المحفوظة لم تعد متاحة في المكتبة المشتركة.'
        : 'لم تحفظ موارد بعد. اضغط «أضف للمفضلة» على أي مورد مشترك.';
      $('tc-favorites-grid').insertAdjacentHTML('beforeend',page.map(resource => resourceCard(resource,resource.owner_id === user.id)).join(''));
      if (reset && page.length) void updateMyStats();
    } catch (error) {
      if (communitySessionIsCurrent(session)) {
        console.warn('[Teacher community favorites]',error);
        panelState.hidden = false;
        panelState.textContent = 'تعذر تحميل المفضلة. تحقق من الاتصال ثم أعد المحاولة.';
        moreButton.hidden = true;
      }
    } finally {
      if (requestId === favoriteLoadRequest) {
        favoriteLoading = false;
        if (communitySessionIsCurrent(session) && moreButton) moreButton.disabled = false;
        if (communitySessionIsCurrent(session) && favoriteRefreshPending && user) {
          favoriteRefreshPending = false;
          void loadFavorites(true);
        }
      }
    }
  }
  async function updateMyStats() {
    if (!user) return;
    const session = captureCommunitySession();
    const ids = ['total','shared','private','hidden','favorites'];
    ids.forEach(id => { const node = $('tc-my-stat-' + id); if (node) node.textContent = '…'; });
    try {
      const base = () => client.from('teacher_community_resources').select('id', { count: 'exact', head: true }).eq('owner_id', user.id);
      const results = await Promise.all([
        base(),
        base().eq('status','published').eq('is_shared',true),
        base().eq('status','published').eq('is_shared',false),
        base().eq('status','hidden'),
        client.from('teacher_community_resource_favorites').select('resource_id',{count:'exact',head:true}).eq('user_id',user.id)
      ]);
      if (!communitySessionIsCurrent(session)) return;
      const failed = results.find(result => result.error);
      if (failed) throw failed.error;
      results.forEach((result,index) => {
        const node = $('tc-my-stat-' + ids[index]);
        if (node) node.textContent = Number(result.count || 0).toLocaleString('ar-MA');
      });
      $('tc-my-stats-status').textContent = 'تم تحديث ملخص ملفاتك.';
    } catch (error) {
      if (communitySessionIsCurrent(session)) {
        ids.forEach(id => { const node = $('tc-my-stat-' + id); if (node) node.textContent = '—'; });
        $('tc-my-stats-status').textContent = 'تعذر تحديث ملخص ملفاتك. يمكنك إعادة تحميل الصفحة.';
      }
      console.warn('[Teacher community stats]', error);
    }
  }
  async function loadMyResources(reset = true) {
    if (!user) return;
    const session = captureCommunitySession();
    if (myLoading) {
      // A successful upload/delete may request a refresh while pagination is
      // still in flight. Queue that refresh instead of silently dropping it.
      if (reset) myRefreshPending = true;
      return;
    }
    myLoading = true;
    const moreButton = $('tc-my-resources-more');
    if (moreButton) moreButton.disabled = true;
    if (reset) { myOffset = 0; myHasMore = false; $('tc-my-resources').replaceChildren(); $('tc-my-resources-status').textContent = 'جارٍ تحميل ملفاتك...'; }
    const retry = '<div class="tc-state" role="alert">تعذر تحميل ملفاتك. تحقق من الاتصال ثم أعد المحاولة.<br><button type="button" class="tc-filter-reset" data-retry-my-resources>إعادة تحميل ملفاتي</button></div>';
    try {
      const start = reset ? 0 : myOffset;
      const filter = $('tc-my-filter') ? $('tc-my-filter').value : 'all';
      const sort = $('tc-my-sort') ? $('tc-my-sort').value : 'newest';
      const rawSearch = $('tc-my-search') ? $('tc-my-search').value : '';
      const q = rawSearch.trim().replace(/[^\p{L}\p{N}\s_-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
      let query = client.from('teacher_community_resources').select('*').eq('owner_id',user.id);
      if (q) { const pattern = '%' + q + '%'; query = query.or('title.ilike.' + pattern + ',description.ilike.' + pattern + ',file_name.ilike.' + pattern + ',chapter.ilike.' + pattern + ',theme.ilike.' + pattern + ',school_year.ilike.' + pattern); }
      if (filter === 'shared') query = query.eq('status','published').eq('is_shared',true);
      if (filter === 'private') query = query.eq('status','published').eq('is_shared',false);
      if (filter === 'hidden') query = query.eq('status','hidden');
      const primaryOrder = sort === 'title' ? 'title' : 'created_at';
      const ascending = sort === 'oldest' || sort === 'title';
      const { data, error } = await query.order(primaryOrder,{ascending}).order('id',{ascending:sort === 'title' || sort === 'oldest'})
        .range(start, start + PAGE_SIZE - 1);
      if (!communitySessionIsCurrent(session)) return;
      if (error) {
        $('tc-my-resources-status').textContent = 'تعذر تحميل ملفاتك. تحقق من الاتصال ثم أعد المحاولة.';
        if (reset) $('tc-my-resources').innerHTML = retry;
        else $('tc-my-resources').insertAdjacentHTML('beforeend', retry);
        if (reset) $('tc-my-resources-more').hidden = true;
        return;
      }
      const page = data || [];
      await loadFavoriteIds(page.map(resource => resource.id),session);
      await loadPublicationRequests(page.map(resource => resource.id),session);
      if (!communitySessionIsCurrent(session)) return;
      myOffset = start + page.length; myHasMore = page.length === PAGE_SIZE;
      $('tc-my-resources').insertAdjacentHTML('beforeend', page.map(r => resourceCard(r,true)).join(''));
      $('tc-my-resources-more').hidden = !myHasMore;
      if (page.length) $('tc-my-resources-status').textContent = tr('تم تحميل') + ' ' + myOffset + ' ' + tr('من ملفاتك.');
      if (reset && !page.length) {
        const emptyText = q ? 'لا توجد ملفات تطابق عبارة البحث. جرّب كلمات أخرى.' : filter === 'all'
          ? 'لم ترفع أي ملفات بعد. ابدأ بمشاركة أول مورد تربوي.'
          : filter === 'shared' ? 'لا توجد موارد مشتركة ضمن ملفاتك حالياً.'
          : filter === 'private' ? 'لا توجد ملفات خاصة ضمن مواردك المنشورة.'
          : 'لا توجد ملفات مخفية ضمن مواردك حالياً.';
        $('tc-my-resources').innerHTML = '<div class="tc-state">' + emptyText + '</div>'; $('tc-my-resources-status').textContent = emptyText;
      }
    } catch (err) {
      if (communitySessionIsCurrent(session)) {
        $('tc-my-resources-status').textContent = 'تعذر الاتصال بملفاتك. تحقق من اتصالك بالإنترنت ثم أعد المحاولة.';
      if (reset) $('tc-my-resources').innerHTML = retry;
      else $('tc-my-resources').insertAdjacentHTML('beforeend', retry);
        if (reset) $('tc-my-resources-more').hidden = true;
      }
    } finally {
      myLoading = false;
      if (communitySessionIsCurrent(session) && moreButton) moreButton.disabled = false;
      if (communitySessionIsCurrent(session) && myRefreshPending && user) {
        myRefreshPending = false;
        void loadMyResources(true);
      }
    }
  }
  async function downloadResource(id) {
    // Teachers receive HTML resources as a printable PDF; only admins can fetch
    // the original HTML file. Start the PDF flow directly in the click gesture.
    const knownResource = resources.find(x => x.id === id);
    const isHtmlResource = knownResource && (knownResource.mime_type === 'text/html' || ['html','htm'].includes(fileExt(knownResource.file_name)));
    if (isHtmlResource && !isAdmin) return previewResource(id, true);
    // Open the tab during the original click gesture; browsers may block window.open
    // when it is called only after the asynchronous signed-URL request completes.
    const downloadTab = window.open('about:blank', '_blank');
    if (downloadTab) {
      try { downloadTab.opener = null; } catch (_) {}
      try { downloadTab.document.title = 'جارٍ تجهيز التنزيل…'; } catch (_) {}
    }
    const session = captureCommunitySession();
    try {
      const r = resources.find(x => x.id === id) || await findResource(id);
      if (!communitySessionIsCurrent(session)) { if (downloadTab && !downloadTab.closed) downloadTab.close(); return; }
      if (!r) throw new Error('لم يتم العثور على الملف.');
      if (!isAdmin && (r.mime_type === 'text/html' || ['html','htm'].includes(fileExt(r.file_name)))) {
        throw new Error('تنزيل ملفات HTML متاح لمدير المجتمع فقط.');
      }
      const { data, error } = await client.storage.from('teacher-community').createSignedUrl(r.storage_path, 90, { download: r.file_name });
      if (!communitySessionIsCurrent(session)) { if (downloadTab && !downloadTab.closed) downloadTab.close(); return; }
      if (error) throw error;
      // Accept only a signed URL served by this community's configured Supabase project.
      // A malformed or unexpected redirect must never be opened as a download target.
      let signedUrl;
      try {
        signedUrl = new URL(data && data.signedUrl);
      } catch (_) {
        throw new Error('تعذر تجهيز رابط تنزيل صالح. أعد المحاولة.');
      }
      if (signedUrl.protocol !== 'https:' || signedUrl.origin !== new URL(config.url).origin) {
        throw new Error('رابط التنزيل غير موثوق. أعد المحاولة أو أبلغ إدارة المنصة.');
      }
      if (!downloadTab || downloadTab.closed) {
        throw new Error('منع المتصفح فتح نافذة التنزيل. اسمح بالنوافذ المنبثقة لهذا الموقع ثم أعد المحاولة.');
      }
      downloadTab.location.replace(data.signedUrl);
    } catch (err) {
      if (downloadTab && !downloadTab.closed) downloadTab.close();
      throw err;
    }
  }
  async function previewResource(id) {
    const printAsPdf = arguments[1] === true;
    // Open synchronously from the user's click so popup blockers do not reject the preview.
    const previewTab = window.open('about:blank', '_blank');
    if (previewTab) {
      try { previewTab.opener = null; } catch (_) {}
      try { previewTab.document.title = 'جارٍ تجهيز المعاينة…'; } catch (_) {}
    }
    const session = captureCommunitySession();
    try {
      const r = resources.find(x => x.id === id) || await findResource(id);
      if (!communitySessionIsCurrent(session)) { if (previewTab && !previewTab.closed) previewTab.close(); return; }
      if (!r) throw new Error('لم يتم العثور على الملف.');
      const previewableTypes = ['application/pdf','image/jpeg','image/png','image/webp','text/html'];
      if (!previewableTypes.includes(r.mime_type)) {
        throw new Error('المعاينة متاحة حالياً لملفات PDF والصور وHTML فقط.');
      }
      const { data, error } = await client.storage.from('teacher-community').createSignedUrl(r.storage_path, 90);
      if (!communitySessionIsCurrent(session)) { if (previewTab && !previewTab.closed) previewTab.close(); return; }
      if (error) throw error;
      let signedUrl;
      try {
        signedUrl = new URL(data && data.signedUrl);
      } catch (_) {
        throw new Error('تعذر تجهيز رابط معاينة صالح. أعد المحاولة.');
      }
      if (signedUrl.protocol !== 'https:' || signedUrl.origin !== new URL(config.url).origin) {
        throw new Error('رابط المعاينة غير موثوق. أعد المحاولة أو أبلغ إدارة المنصة.');
      }
      if (!previewTab || previewTab.closed) {
        throw new Error('منع المتصفح فتح نافذة المعاينة. اسمح بالنوافذ المنبثقة لهذا الموقع ثم أعد المحاولة.');
      }
      if (r.mime_type === 'text/html') {
        // Fetch bytes and decode explicitly so Arabic lesson text is not dependent on browser defaults.
        const response = await fetch(data.signedUrl, {cache:'no-store', credentials:'omit'});
        if (!communitySessionIsCurrent(session)) { try { if (previewTab && !previewTab.closed) previewTab.close(); } finally { return; } }
        if (!response.ok) throw new Error('تعذر تحميل محتوى الدرس للمعاينة (' + response.status + ').');
        const bytes = await response.arrayBuffer();
        const sample = new TextDecoder('ascii').decode(bytes.slice(0, Math.min(bytes.byteLength, 8192)));
        const headerCharset = (response.headers.get('content-type') || '').match(/charset\s*=\s*["']?([^;"'\s]+)/i);
        const metaCharset = sample.match(/<meta[^>]+charset\s*=\s*["']?([^\s"'/>]+)/i);
        const bom = new Uint8Array(bytes.slice(0, 3));
        let charset = headerCharset && headerCharset[1] || metaCharset && metaCharset[1] || 'utf-8';
        if (bom.length === 3 && bom[0] === 0xEF && bom[1] === 0xBB && bom[2] === 0xBF) charset = 'utf-8';
        let html;
        try { html = new TextDecoder(charset).decode(bytes); }
        catch (_) { html = new TextDecoder('utf-8').decode(bytes); }
        if (!/<meta[^>]+charset\s*=/i.test(html)) {
          if (/<head(?:\s[^>]*)?>/i.test(html)) html = html.replace(/<head(?:\s[^>]*)?>/i, match => match + '<meta charset="utf-8">');
          else html = '<!doctype html><html><head><meta charset="utf-8"></head><body>' + html + '</body></html>';
        }
        // Resolve resource URLs against the uploaded HTML file without changing
        // fragment-only links. A <base> element would make #section links reload the
        // signed Storage URL, which can fail inside this isolated srcdoc preview.
        const parsedHtml = new DOMParser().parseFromString(html, 'text/html');
        parsedHtml.querySelectorAll('base').forEach(node => node.remove());

        const resolveUploadedUrl = value => {
          const raw = (value || '').trim();
          if (!raw || raw.startsWith('#') || /^(?:data:|blob:|https?:|mailto:|tel:|javascript:)/i.test(raw)) return value;
          try { return new URL(raw, signedUrl.href).href; }
          catch (_) { return value; }
        };
        parsedHtml.querySelectorAll('[href], [src], [poster], [action], [formaction], [data], [xlink\\:href]').forEach(node => {
          ['href','src','poster','action','formaction','data','xlink:href'].forEach(name => {
            if (!node.hasAttribute(name)) return;
            const raw = node.getAttribute(name);
            // Keep same-document anchors untouched so native in-document scrolling works.
            if (name === 'href' && raw.trim().startsWith('#')) return;
            node.setAttribute(name, resolveUploadedUrl(raw));
          });
        });
        const rewriteCssUrls = css => css.replace(/url\(\s*(['"]?)(?!data:|blob:|https?:|#)([^)'"]+)\1\s*\)/gi,
          (match, quote, url) => 'url("' + resolveUploadedUrl(url.trim()) + '")');
        parsedHtml.querySelectorAll('style').forEach(node => { node.textContent = rewriteCssUrls(node.textContent); });
        parsedHtml.querySelectorAll('[style]').forEach(node => {
          node.setAttribute('style', rewriteCssUrls(node.getAttribute('style')));
        });
        html = '<!doctype html>' + parsedHtml.documentElement.outerHTML;

        // An opaque-origin sandbox keeps uploaded HTML isolated from the community page.
        const frame = previewTab.document.createElement('iframe');
        frame.title = r.title || 'معاينة الدرس';
        // Keep uploaded HTML script-disabled. For PDF export, allow same-origin
        // access only so the parent tab can render the document with html2pdf;
        // the sandbox deliberately does not grant allow-scripts.
        frame.setAttribute('sandbox', printAsPdf ? 'allow-same-origin' : '');
        frame.setAttribute('referrerpolicy', 'no-referrer');
        frame.style.cssText = 'display:block;width:100%;height:100%;border:0;background:#fff';
        previewTab.document.documentElement.style.cssText = 'height:100%;margin:0';
        previewTab.document.body.style.cssText = 'height:100%;margin:0';
        previewTab.document.title = r.title || 'معاينة الدرس';
        previewTab.document.body.appendChild(frame);
        if (printAsPdf) {
          previewTab.document.body.style.cssText = 'height:100%;margin:0;background:#f4f7f5';
          frame.style.cssText = 'display:block;width:100%;height:100vh;border:0;background:#fff';
          frame.addEventListener('load', async () => {
            try {
              // Load a pinned client-side converter. The uploaded document remains
              // isolated in a script-disabled iframe; only its DOM is read for rendering.
              const converter = previewTab.document.createElement('script');
              converter.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
              converter.async = true;
              await new Promise((resolve, reject) => {
                converter.onload = resolve;
                converter.onerror = () => reject(new Error('تعذر تحميل أداة تحويل HTML إلى PDF. تحقق من الاتصال ثم أعد المحاولة.'));
                previewTab.document.head.appendChild(converter);
              });
              const documentToExport = frame.contentDocument;
              if (!documentToExport || !documentToExport.body || typeof previewTab.html2pdf !== 'function') {
                throw new Error('تعذر تجهيز محتوى الدرس للتحويل إلى PDF.');
              }
              if (documentToExport.fonts && documentToExport.fonts.ready) {
                await Promise.race([documentToExport.fonts.ready, new Promise(resolve => setTimeout(resolve, 10000))]);
              }
              const images = Array.from(documentToExport.images || []);
              await Promise.all(images.map(image => image.complete ? Promise.resolve() : new Promise(resolve => {
                image.addEventListener('load', resolve, { once: true });
                image.addEventListener('error', resolve, { once: true });
                setTimeout(resolve, 10000);
              })));
              const baseName = String(r.file_name || r.title || 'lesson').replace(/\.(?:html?)$/i, '');
              const filename = (baseName.replace(/[\\/:*?"<>|]+/g, '-').trim().slice(0, 120) || 'lesson') + '.pdf';
              await previewTab.html2pdf().set({
                margin: 10,
                filename,
                image: { type: 'jpeg', quality: 0.96 },
                html2canvas: { scale: 2, useCORS: true, allowTaint: false, backgroundColor: '#ffffff', logging: false },
                jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
                pagebreak: { mode: ['css', 'legacy'] }
              }).from(documentToExport.body).save();
              previewTab.document.title = 'تم تنزيل PDF';
            } catch (error) {
              console.error('[Teacher community HTML to PDF]', error);
              previewTab.document.body.replaceChildren();
              const notice = previewTab.document.createElement('p');
              notice.dir = 'rtl';
              notice.style.cssText = 'max-width:680px;margin:3rem auto;padding:1.5rem;background:#fff;border-radius:12px;font:16px/1.8 Cairo,Arial,sans-serif;color:#7f1d1d';
              notice.textContent = error && error.message ? error.message : 'تعذر تحويل هذا الملف إلى PDF. قد تكون بعض الصور أو الموارد الخارجية غير متاحة للتحويل.';
              previewTab.document.body.appendChild(notice);
            }
          }, { once: true });
        }
        frame.srcdoc = html;
      } else {
        previewTab.location.replace(data.signedUrl);
      }
    } catch (err) {
      if (previewTab && !previewTab.closed) previewTab.close();
      throw err;
    }
  }
  let editingResourceId = null, editInProgress = false;
  async function openEditResource(id) {
    if (!user) throw new Error('سجّل الدخول أولاً.');
    const session = captureCommunitySession();
    if (!communitySessionIsCurrent(session)) return;
    const r = resources.find(x => x.id === id) || await findResource(id);
    if (!communitySessionIsCurrent(session)) return;
    if (!r) throw new Error('لم يتم العثور على الوثيقة.');
    const canEdit = isAdmin || (r.owner_id === user.id && member && member.status === 'approved');
    if (!canEdit) throw new Error('لا تملك صلاحية تعديل بيانات هذه الوثيقة.');
    editingResourceId = r.id;
    $('tc-edit-title').value = r.title || '';
    $('tc-edit-description').value = r.description || '';
    $('tc-edit-category').value = r.category || 'other';
    fillResourceMetadata('edit',r);
    $('tc-edit-share').checked = r.is_shared === true;
    message('tc-edit-message','');
    $('tc-edit-dialog').showModal();
    $('tc-edit-title').focus();
  }
  async function handleEditResource(e) {
    e.preventDefault();
    if (editInProgress || !editingResourceId) return;
    const session = captureCommunitySession();
    const title = $('tc-edit-title').value.trim();
    const description = $('tc-edit-description').value.trim();
    if (title.length < 2 || title.length > 180) return message('tc-edit-message','يجب أن يتراوح العنوان بين حرفين و180 حرفاً.');
    if (description.length > 3000) return message('tc-edit-message','الوصف أطول من الحد المسموح.');
    const category = $('tc-edit-category').value;
    if (!Object.prototype.hasOwnProperty.call(categories, category)) return message('tc-edit-message','اختر تصنيفاً صالحاً.');
    let metadata;
    try { metadata = resourceMetadata('edit'); }
    catch (error) { return message('tc-edit-message',error.message); }
    editInProgress = true;
    const submit = $('tc-edit-submit');
    const closeButton = $('tc-edit-dialog').querySelector('.tc-dialog-close');
    submit.disabled = true; submit.textContent = 'جارٍ حفظ التعديلات...';
    if (closeButton) closeButton.disabled = true;
    try {
      if (!communitySessionIsCurrent(session)) return;
      const updated = await client.from('teacher_community_resources').update({
        title, description, category, ...metadata, is_shared: $('tc-edit-share').checked,
        updated_at: new Date().toISOString()
      }).eq('id', editingResourceId).select('id').maybeSingle();
      if (!communitySessionIsCurrent(session)) return;
      if (updated.error) throw updated.error;
      if (!updated.data) throw new Error('لم تُحفظ التعديلات. تحقق من صلاحية إدارة الوثيقة ثم أعد المحاولة.');
      $('tc-edit-dialog').close();
      editingResourceId = null;
      await Promise.all([loadLibrary(), loadMyResources(), isAdmin ? loadAdmin() : Promise.resolve(), isAdmin ? loadAdminActivity(true) : Promise.resolve()]);
    } catch (err) {
      if (communitySessionIsCurrent(session)) {
        message('tc-edit-message', err.message || 'تعذر حفظ التعديلات.');
      }
    } finally {
      editInProgress = false;
      // An older edit must never repaint controls after the account changes.
      if (communitySessionIsCurrent(session)) {
        submit.disabled = false; submit.textContent = 'حفظ التعديلات';
        if (closeButton) closeButton.disabled = false;
      }
    }
  }
  async function findResource(id) {
    const { data, error } = await client.from('teacher_community_resources').select('*').eq('id',id).maybeSingle();
    if (error) throw error; return data;
  }
  // Hide metadata before removing the private object. If storage or metadata
  // deletion fails, the resource stays hidden and can be retried by its owner/admin.
  async function safelyDeleteResource(r, session = captureCommunitySession()) {
    if (!communitySessionIsCurrent(session)) return;
    const hidden = await client.from('teacher_community_resources')
      .update({status:'hidden',updated_at:new Date().toISOString()})
      .eq('id',r.id).select('id').maybeSingle();
    if (!communitySessionIsCurrent(session)) return;
    if (hidden.error) throw new Error('تعذر إخفاء الوثيقة قبل حذفها: ' + hidden.error.message);
    if (!hidden.data) throw new Error('لم تعد الوثيقة متاحة للحذف أو لا تملك صلاحية إدارتها.');

    // Refresh immediately so other members no longer see a stale shared card
    // if the subsequent Storage deletion needs to be retried.
    await Promise.all([loadLibrary(),loadMyResources(),isAdmin ? loadAdmin() : Promise.resolve()]);

    if (!communitySessionIsCurrent(session)) return;
    const removed = await client.storage.from('teacher-community').remove([r.storage_path]);
    if (!communitySessionIsCurrent(session)) return;
    if (removed.error) {
      throw new Error('أُخفيت الوثيقة لحمايتها، لكن تعذر حذف الملف من التخزين. أعد المحاولة لاحقاً. ' + removed.error.message);
    }

    if (!communitySessionIsCurrent(session)) return;
    const deleted = await client.from('teacher_community_resources').delete().eq('id',r.id).select('id').maybeSingle();
    if (!communitySessionIsCurrent(session)) return;
    if (deleted.error) {
      throw new Error('حُذف الملف من التخزين، لكن تعذر حذف بياناته. بقي السجل مخفياً ويمكن إعادة محاولة الحذف. ' + deleted.error.message);
    }
    if (!deleted.data) {
      throw new Error('حُذف الملف من التخزين، لكن لم يُحذف سجل الوثيقة. بقي السجل مخفياً؛ أعد المحاولة أو أبلغ الإدارة.');
    }
  }
  async function deleteResource(id) {
    const session = captureCommunitySession();
    const r = await findResource(id);
    if (!communitySessionIsCurrent(session) || !r) return;
    if (r.owner_id !== user.id && !isAdmin) throw new Error('لا يمكنك حذف ملف أستاذ آخر.');
    if (!await confirmAction('هل تريد حذف هذه الوثيقة نهائياً؟',tr('تأكيد الحذف'),tr('حذف'))) return;
    if (!communitySessionIsCurrent(session) || !user) return;

    if (!isAdmin && member && member.status === 'suspended') {
      // Suspended owners cannot UPDATE metadata. Delete the private object first:
      // this also invalidates any previously issued signed download URL.
      // Keep the metadata row until Storage confirms deletion so the owner can retry.
      const removed = await client.storage.from('teacher-community').remove([r.storage_path]);
      if (!communitySessionIsCurrent(session)) return;
      if (removed.error) {
        throw new Error('تعذر حذف الملف من التخزين؛ لم نحذف بيانات الوثيقة حتى تتمكن من إعادة المحاولة. ' + removed.error.message);
      }
      const deleted = await client.from('teacher_community_resources')
        .delete().eq('id',r.id).select('id').maybeSingle();
      if (!communitySessionIsCurrent(session)) return;
      if (deleted.error) throw new Error('حُذف الملف من التخزين، لكن تعذر حذف بيانات الوثيقة. أبلغ الإدارة لتنظيف السجل المتبقي.');
      if (!deleted.data) throw new Error('حُذف الملف من التخزين، لكن تعذر العثور على سجل الوثيقة لإزالته. أبلغ الإدارة.');
    } else {
      await safelyDeleteResource(r, session);
    }
    await Promise.all([loadLibrary(),loadMyResources(),isAdmin ? loadAdmin() : Promise.resolve()]);
  }
  async function toggleShare(id) {
    const session = captureCommunitySession();
    const r = await findResource(id);
    if (!communitySessionIsCurrent(session) || !r) return;
    if (r.owner_id !== user.id && !isAdmin) throw new Error('لا يمكنك تعديل ملف أستاذ آخر.');
    if (!communitySessionIsCurrent(session)) return;
    const updated = await client.from('teacher_community_resources').update({is_shared:!r.is_shared,updated_at:new Date().toISOString()})
      .eq('id',id).select('id').maybeSingle();
    if (!communitySessionIsCurrent(session)) return;
    if (updated.error) throw updated.error;
    if (!updated.data) throw new Error('لم يتم تغيير حالة المشاركة؛ قد تكون العضوية معلقة أو لم تعد تملك صلاحية تعديل هذه الوثيقة.');
    await Promise.all([loadLibrary(),loadMyResources()]);
  }
  async function loadAdmin(reset = true, only = 'both') {
    const loadMembers = only !== 'resources', loadResources = only !== 'members';
    if (!isAdmin) return;
    const session = captureCommunitySession();
    if ((loadMembers && adminMembersLoading) || (loadResources && adminResourcesLoading)) {
      if (reset && loadMembers) adminMembersRefreshPending = true;
      if (reset && loadResources) adminResourcesRefreshPending = true;
      return;
    }
    if (loadMembers) adminMembersLoading = true;
    if (loadResources) adminResourcesLoading = true;
    const memberMoreButton = $('tc-admin-members-more'), resourceMoreButton = $('tc-admin-resources-more');
    if (loadMembers && memberMoreButton) memberMoreButton.disabled = true;
    if (loadResources && resourceMoreButton) resourceMoreButton.disabled = true;
    try {
    if (reset) {
      if (loadMembers) {
        adminMembersOffset = 0; adminMembersMore = false;
        adminMembersById.clear();
        adminSelectedMembers.clear();
        if ($('tc-admin-member-bulk-status')) $('tc-admin-member-bulk-status').textContent = '';
        $('tc-admin-members').replaceChildren();
        if ($('tc-admin-members-summary')) $('tc-admin-members-summary').textContent = '';
      }
      if (loadResources) {
        adminResourcesOffset = 0; adminResourcesMore = false;
        $('tc-admin-resources').replaceChildren();
      }
    }
    let adminMemberQuery = client.from('teacher_community_members').select('*');
    const adminMemberSearch = ($('tc-admin-member-search')?.value || '').trim()
      .replace(/[^\p{L}\p{N}\s_-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
    const adminMemberStatus = $('tc-admin-member-status')?.value || 'all';
    if (adminMemberSearch) {
      const pattern = '%' + adminMemberSearch + '%';
      adminMemberQuery = adminMemberQuery.or('display_name.ilike.' + pattern + ',professional_title.ilike.' + pattern + ',school_name.ilike.' + pattern + ',city.ilike.' + pattern + ',region.ilike.' + pattern);
    }
    if (['pending','approved','suspended'].includes(adminMemberStatus)) adminMemberQuery = adminMemberQuery.eq('status', adminMemberStatus);
    let adminResourceQuery = client.from('teacher_community_resources').select('*');
    const adminSearch = ($('tc-admin-resource-search')?.value || '').trim()
      .replace(/[^\p{L}\p{N}\s_-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
    const adminStatus = $('tc-admin-resource-status')?.value || 'all';
    const adminCategory = $('tc-admin-resource-category')?.value || '';
    if (adminSearch) {
      const pattern = '%' + adminSearch + '%';
      adminResourceQuery = adminResourceQuery.or('title.ilike.' + pattern + ',description.ilike.' + pattern + ',file_name.ilike.' + pattern + ',chapter.ilike.' + pattern + ',theme.ilike.' + pattern + ',school_year.ilike.' + pattern);
    }
    if (adminCategory) adminResourceQuery = adminResourceQuery.eq('category', adminCategory);
    if (adminStatus === 'hidden') adminResourceQuery = adminResourceQuery.eq('status', 'hidden');
    if (adminStatus === 'shared') adminResourceQuery = adminResourceQuery.eq('status', 'published').eq('is_shared', true);
    if (adminStatus === 'private') adminResourceQuery = adminResourceQuery.eq('status', 'published').eq('is_shared', false);
    const [members, docs] = await Promise.all([
      only === 'resources' ? Promise.resolve({data:[],error:null}) : adminMemberQuery.order('created_at',{ascending:false}).order('user_id',{ascending:false})
        .range(adminMembersOffset, adminMembersOffset + PAGE_SIZE - 1),
      only === 'members' ? Promise.resolve({data:[],error:null}) : adminResourceQuery.order('created_at',{ascending:false}).order('id',{ascending:false})
        .range(adminResourcesOffset, adminResourcesOffset + PAGE_SIZE - 1)
    ]);
    if (!communitySessionIsCurrent(session)) return;
    const memberPage = members.error ? [] : (members.data || []);
    const resourcePage = docs.error ? [] : (docs.data || []);
    let resourceOwners = {};
    if (loadResources && resourcePage.length) {
      const ownerIds = [...new Set(resourcePage.map(r => r.owner_id).filter(Boolean))];
      const ownerResult = ownerIds.length
        ? await client.from('teacher_community_members').select('user_id,display_name,professional_title,school_name').in('user_id', ownerIds)
        : {data:[],error:null};
      if (!communitySessionIsCurrent(session)) return;
      if (ownerResult.error) console.warn('[Teacher community admin resource owners]', ownerResult.error);
      else resourceOwners = Object.fromEntries((ownerResult.data || []).map(m => [m.user_id, m]));
    }
    if (loadResources && resourcePage.length) {
      await loadPublicationRequests(resourcePage.map(r => r.id),session);
      if (!communitySessionIsCurrent(session)) return;
    }
    if (loadMembers) {
      if (members.error) {
        console.error('[Teacher community admin members]', members.error);
        $('tc-admin-members').insertAdjacentHTML('beforeend',
          '<div class="tc-state" role="alert">تعذر تحميل طلبات العضوية. <button type="button" data-retry-admin-members>إعادة المحاولة</button></div>');
      } else {
        adminMembersOffset += memberPage.length;
        adminMembersMore = memberPage.length === PAGE_SIZE;
        $('tc-admin-members').insertAdjacentHTML('beforeend', memberPage.map(m => {
          adminMembersById.set(m.user_id, m);
          return '<div class="tc-admin-row"><label class="tc-admin-member-select"><input type="checkbox" data-select-member="' + escapeHtml(m.user_id) + '" aria-label="تحديد ' + escapeHtml(m.display_name || 'العضو') + '"' + (adminSelectedMembers.has(m.user_id) ? ' checked' : '') + '></label><span><b>' + escapeHtml(m.display_name) + '</b><br>' + escapeHtml(m.professional_title || m.school_name || memberStatusLabels[m.status] || m.status || '') + '</span><span class="tc-member-status is-' + escapeHtml(m.status || 'unknown') + '">' + escapeHtml(memberStatusLabels[m.status] || m.status || '') + '</span><span>' +
          '<button type="button" data-view-member="' + escapeHtml(m.user_id) + '">عرض الملف</button>' +
          (m.status !== 'approved' ? '<button data-approve-member="' + escapeHtml(m.user_id) + '">موافقة</button>' : '') +
          (m.status !== 'suspended' ? '<button class="reject" data-suspend-member="' + escapeHtml(m.user_id) + '">تعليق</button>' : '') + '</span></div>';
        }).join(''));
        const memberSummary = $('tc-admin-members-summary');
        if (memberSummary) memberSummary.textContent = memberPage.length
          ? 'عرض ' + memberPage.length + ' من الأعضاء' + (adminMembersMore ? ' · توجد نتائج إضافية ضمن الدفعة التالية.' : '')
          : '';
        if (reset && !memberPage.length) {
          const filtered = adminMemberSearch || adminMemberStatus !== 'all';
          $('tc-admin-members').innerHTML = '<div class="tc-state">' + (filtered ? 'لا يوجد أعضاء يطابقون البحث والتصفية الحالية.' : 'لا توجد طلبات.') + '</div>';
        }
      }
      $('tc-admin-members-more').hidden = !adminMembersMore;
      syncAdminMemberSelection();
    }
    if (loadResources) {
      if (docs.error) {
        console.error('[Teacher community admin resources]', docs.error);
        $('tc-admin-resources').insertAdjacentHTML('beforeend',
          '<div class="tc-state" role="alert">تعذر تحميل الموارد. <button type="button" data-retry-admin-resources>إعادة المحاولة</button></div>');
      } else {
        adminResourcesOffset += resourcePage.length;
        adminResourcesMore = resourcePage.length === PAGE_SIZE;
        $('tc-admin-resources').insertAdjacentHTML('beforeend', resourcePage.map(r => {
          const owner = resourceOwners[r.owner_id];
          const ownerLabel = owner ? owner.display_name : 'عضو غير متاح';
          const ownerDetail = owner && (owner.professional_title || owner.school_name);
          const statusLabel = r.status === 'hidden' ? 'مخفي' : (r.is_shared ? 'مشترك' : 'خاص');
          const publication = publicationRequests.get(r.id);
          const publicationBadge = publication && publication.status
            ? '<span class="tc-publication-status is-' + escapeHtml(publication.status) + '">' + escapeHtml(publicationStatusLabels[publication.status] || publication.status) + '</span>'
            : '';
          return '<article class="tc-admin-resource-row">' +
            '<div class="tc-admin-resource-main"><b>' + escapeHtml(r.title) + '</b><span>' + escapeHtml(r.file_name) + '</span>' +
            '<small>صاحب المورد: ' + escapeHtml(ownerLabel) + (ownerDetail ? ' · ' + escapeHtml(ownerDetail) : '') + '</small></div>' +
            '<div class="tc-admin-resource-meta"><span class="tc-admin-resource-status ' + (r.status === 'hidden' ? 'is-hidden' : (r.is_shared ? 'is-shared' : 'is-private')) + '">' + statusLabel + '</span>' +
            publicationBadge +
            '<span>' + escapeHtml(categories[r.category] || categories.other) + '</span><span>' + escapeHtml(dateLabel(r.created_at)) + '</span>' +
            '<span>' + (Number(r.size_bytes) / 1048576).toFixed(1) + ' MB</span></div>' +
            '<div class="tc-admin-resource-actions"><button type="button" data-hide-resource="' + escapeHtml(r.id) + '">' + (r.status === 'hidden' ? 'إعادة النشر' : 'إخفاء') + '</button>' +
            '<button type="button" class="danger" data-admin-delete="' + escapeHtml(r.id) + '">حذف نهائياً</button></div></article>';
        }).join(''));
        if (reset && !resourcePage.length) $('tc-admin-resources').innerHTML = '<div class="tc-state">لا توجد موارد تطابق معايير البحث والتصفية الحالية.</div>';
      }
      $('tc-admin-resources-more').hidden = !adminResourcesMore;
    }
    } catch (err) {
      if (communitySessionIsCurrent(session) && loadMembers) {
        $('tc-admin-members').insertAdjacentHTML('beforeend', '<div class="tc-state" role="alert">تعذر الاتصال بطلبات العضوية. <button type="button" data-retry-admin-members>إعادة المحاولة</button></div>');
      }
      if (communitySessionIsCurrent(session) && loadResources) {
        $('tc-admin-resources').insertAdjacentHTML('beforeend', '<div class="tc-state" role="alert">تعذر الاتصال بموارد المجتمع. <button type="button" data-retry-admin-resources>إعادة المحاولة</button></div>');
      }
    } finally {
      if (loadMembers) adminMembersLoading = false;
      if (loadResources) adminResourcesLoading = false;
      if (communitySessionIsCurrent(session) && loadMembers && memberMoreButton) memberMoreButton.disabled = false;
      if (communitySessionIsCurrent(session) && loadResources && resourceMoreButton) resourceMoreButton.disabled = false;
      if (communitySessionIsCurrent(session) && loadResources && adminResourcesRefreshPending) {
        adminResourcesRefreshPending = false;
        void loadAdmin(true, 'resources');
      }
      if (communitySessionIsCurrent(session) && loadMembers && adminMembersRefreshPending) {
        adminMembersRefreshPending = false;
        void loadAdmin(true, 'members');
      }
    }
  }
  const activityActions = {
    uploaded: 'رفع مورد جديد', updated: 'تعديل بيانات مورد',
    hidden: 'إخفاء مورد', restored: 'إعادة نشر مورد',
    shared: 'مشاركة مورد', unshared: 'إلغاء مشاركة مورد',
    deleted: 'حذف مورد نهائياً'
  };
  const activityFields = {title:'العنوان',description:'الوصف',category:'التصنيف',status:'حالة النشر',is_shared:'المشاركة'};
  function activityDate(value) {
    try { return new Intl.DateTimeFormat('ar-MA',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(value)); }
    catch (_) { return ''; }
  }
  function activityDetails(details) {
    if (!details || typeof details !== 'object') return '';
    const displayValue = (key, value) => {
      if (value === null || value === undefined || value === '') return '—';
      if (key === 'category') return categories[value] || String(value);
      if (key === 'status') return ({published:'منشور',hidden:'مخفي'})[value] || String(value);
      if (key === 'is_shared') return value === true ? 'مشترك' : value === false ? 'خاص' : String(value);
      return String(value);
    };
    return Object.entries(details).map(([key,value]) => {
      const label = activityFields[key] || key;
      if (value && typeof value === 'object' && ('before' in value || 'after' in value)) {
        const before = displayValue(key, value.before);
        const after = displayValue(key, value.after);
        return label + ': ' + before + ' ← ' + after;
      }
      return label + ': ' + displayValue(key, value);
    }).join(' · ');
  }
  function applyAuditDateFilters(query) {
    const fromValue = $('tc-admin-activity-from') ? $('tc-admin-activity-from').value : '';
    const toValue = $('tc-admin-activity-to') ? $('tc-admin-activity-to').value : '';
    if (fromValue && toValue && fromValue > toValue) {
      throw new Error('تاريخ البداية يجب أن يسبق تاريخ النهاية أو يساويه.');
    }
    if (fromValue) {
      const fromDate = new Date(fromValue + 'T00:00:00');
      if (Number.isNaN(fromDate.getTime())) throw new Error('تاريخ البداية غير صالح.');
      query = query.gte('created_at', fromDate.toISOString());
    }
    if (toValue) {
      const toExclusive = new Date(toValue + 'T00:00:00');
      if (Number.isNaN(toExclusive.getTime())) throw new Error('تاريخ النهاية غير صالح.');
      toExclusive.setDate(toExclusive.getDate() + 1);
      query = query.lt('created_at', toExclusive.toISOString());
    }
    return query;
  }
  async function findActivityActorIds(search) {
    const actorIds = new Set();
    // The platform administrator may not have a teacher membership row.
    // Include the current admin account when the search refers to platform management.
    if (/[إا]دار[هة]/u.test(search) || search.includes('المنصة')) actorIds.add(user.id);
    const actorResult = await client.from('teacher_community_members')
      .select('user_id').ilike('display_name', '%' + search + '%').limit(100);
    if (actorResult.error) throw actorResult.error;
    (actorResult.data || []).forEach(person => { if (person.user_id) actorIds.add(person.user_id); });
    return [...actorIds];
  }
  async function loadAdminActivity(reset = true) {
    if (!isAdmin) return;
    const session = captureCommunitySession();
    if (adminActivityLoading) {
      if (reset) adminActivityRefreshPending = true;
      return;
    }
    adminActivityLoading = true;
    const moreButton = $('tc-admin-activity-more');
    if (moreButton) moreButton.disabled = true;
    const panel = $('tc-admin-activity');
    if (reset) {
      adminActivityOffset = 0; adminActivityMore = false;
      panel.replaceChildren();
      panel.textContent = 'جارٍ تحميل سجل النشاط...';
      moreButton.hidden = true;
    }
    try {
      const start = reset ? 0 : adminActivityOffset;
      let activityQuery = client.from('teacher_community_resource_activity')
        .select('id,resource_id,resource_title,owner_id,actor_id,action,details,created_at');
      const actionFilter = $('tc-admin-activity-action') ? $('tc-admin-activity-action').value : '';
      const rawActivitySearch = $('tc-admin-activity-search') ? $('tc-admin-activity-search').value.trim() : '';
      const activitySearch = rawActivitySearch.replace(/[^\p{L}\p{N}\s_-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
      const rawActorSearch = $('tc-admin-activity-actor') ? $('tc-admin-activity-actor').value.trim() : '';
      const actorSearch = rawActorSearch.replace(/[^\p{L}\p{N}\s_-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
      if (actionFilter) activityQuery = activityQuery.eq('action', actionFilter);
      if (activitySearch) activityQuery = activityQuery.ilike('resource_title', '%' + activitySearch + '%');
      if (actorSearch) {
        const actorIds = await findActivityActorIds(actorSearch);
        if (!communitySessionIsCurrent(session)) return;
        if (!actorIds.length) {
          adminActivityOffset = 0; adminActivityMore = false;
          panel.innerHTML = '<div class="tc-state">لا توجد عمليات باسم المنفذ يطابق البحث.</div>';
          moreButton.hidden = true;
          return;
        }
        activityQuery = activityQuery.in('actor_id', actorIds);
      }
      activityQuery = applyAuditDateFilters(activityQuery);
      const {data,error} = await activityQuery
        .order('created_at',{ascending:false}).order('id',{ascending:false})
        .range(start,start + PAGE_SIZE - 1);
      if (error) throw error;
      if (!communitySessionIsCurrent(session)) return;
      const page = data || [];
      const personIds = [...new Set(page.flatMap(row => [row.actor_id,row.owner_id]).filter(Boolean))];
      let people = {};
      if (personIds.length) {
        const peopleResult = await client.from('teacher_community_members')
          .select('user_id,display_name,professional_title,school_name').in('user_id',personIds);
        if (!communitySessionIsCurrent(session)) return;
        if (peopleResult.error) console.warn('[Teacher community activity people]',peopleResult.error);
        else people = Object.fromEntries((peopleResult.data || []).map(person => [person.user_id,person]));
      }
      adminActivityOffset = start + page.length;
      adminActivityMore = page.length === PAGE_SIZE;
      if (reset) panel.replaceChildren();
      if (!page.length && reset) {
        panel.innerHTML = '<div class="tc-state">لا توجد عمليات مسجلة بعد. ستظهر هنا عمليات رفع الموارد وتعديلها وإخفائها وإعادة نشرها وحذفها.</div>';
      } else {
        panel.insertAdjacentHTML('beforeend',page.map(row => {
          const actor = people[row.actor_id];
          const owner = people[row.owner_id];
          const actorName = row.actor_id === user.id ? 'إدارة المنصة' : (actor ? actor.display_name : 'حساب غير متاح');
          const actorRole = actor && (actor.professional_title || actor.school_name);
          const ownerName = owner ? owner.display_name : (row.owner_id === user.id ? 'إدارة المنصة' : 'عضو غير متاح');
          const action = activityActions[row.action] || 'عملية على مورد';
          const detail = activityDetails(row.details);
          return '<article class="tc-activity-row">' +
            '<div class="tc-activity-icon" aria-hidden="true">◷</div>' +
            '<div class="tc-activity-main"><b>' + escapeHtml(action) + '</b>' +
            '<span>' + escapeHtml(row.resource_title || 'مورد محذوف') + '</span>' +
            '<small>المنفذ: ' + escapeHtml(actorName) + (actorRole ? ' · ' + escapeHtml(actorRole) : '') +
            ' | صاحب المورد: ' + escapeHtml(ownerName) + '</small>' +
            (detail ? '<small class="tc-activity-details">' + escapeHtml(detail) + '</small>' : '') +
            '</div><time datetime="' + escapeHtml(row.created_at) + '">' + escapeHtml(activityDate(row.created_at)) + '</time></article>';
        }).join(''));
      }
      moreButton.hidden = !adminActivityMore;
    } catch (error) {
      if (communitySessionIsCurrent(session)) {
        console.error('[Teacher community activity]',error);
        const dateError = error && typeof error.message === 'string' && error.message.startsWith('تاريخ');
      const feedback = dateError ? error.message : 'تعذر تحميل سجل النشاط. تأكد من تطبيق ترحيل سجل التدقيق في قاعدة البيانات ثم أعد المحاولة.';
        panel.innerHTML = '<div class="tc-state" role="alert">' + escapeHtml(feedback) + '</div>';
        moreButton.hidden = true;
      }
    } finally {
      adminActivityLoading = false;
      if (communitySessionIsCurrent(session) && moreButton) moreButton.disabled = false;
      if (communitySessionIsCurrent(session) && adminActivityRefreshPending) {
        adminActivityRefreshPending = false;
        void loadAdminActivity(true);
      }
    }
  }
  function csvCell(value) {
    let normalized = value == null ? '' : String(value);
    // Prevent spreadsheet formula execution when exported text starts with
    // a formula marker, including after leading spaces or control characters.
    if (typeof value !== 'number' && /^[\p{White_Space}\u0000-\u001F\u007F\uFEFF]*[=+@-]/u.test(normalized)) {
      normalized = "'" + normalized;
    }
    return '"' + normalized.replace(/"/g, '""') + '"';
  }
  async function exportMyResources() {
    if (!user) return;
    const button = $('tc-my-export');
    const status = $('tc-my-export-status');
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = 'جارٍ تجهيز الملف...';
    if (status) status.textContent = 'جارٍ جمع ملفاتك المطابقة للفلاتر الحالية...';
    try {
      const filter = $('tc-my-filter').value;
      const rawSearch = $('tc-my-search').value.trim();
      const search = rawSearch.replace(/[^\p{L}\p{N}\s_-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
      const sort = $('tc-my-sort').value;
      const rows = [];
      const pageSize = 500;
      for (let offset = 0; offset < 10000; offset += pageSize) {
        let query = client.from('teacher_community_resources')
          .select('id,title,description,category,file_name,mime_type,size_bytes,is_shared,status,created_at,updated_at')
          .eq('owner_id', user.id);
        if (search) {
          const pattern = '%' + search + '%';
          query = query.or('title.ilike.' + pattern + ',description.ilike.' + pattern + ',file_name.ilike.' + pattern + ',chapter.ilike.' + pattern + ',theme.ilike.' + pattern + ',school_year.ilike.' + pattern);
        }
        if (filter === 'shared') query = query.eq('status','published').eq('is_shared',true);
        if (filter === 'private') query = query.eq('status','published').eq('is_shared',false);
        if (filter === 'hidden') query = query.eq('status','hidden');
        const primaryOrder = sort === 'title' ? 'title' : 'created_at';
        const result = await query.order(primaryOrder,{ascending:sort === 'oldest' || sort === 'title'})
          .order('id',{ascending:sort === 'oldest' || sort === 'title'})
          .range(offset, offset + pageSize - 1);
        if (result.error) throw result.error;
        const page = result.data || [];
        rows.push(...page);
        if (page.length < pageSize) break;
        if (offset + pageSize >= 10000) throw new Error('تجاوزت النتائج 10000 ملف. ضيّق البحث أو اختر تصنيفاً محدداً ثم أعد التصدير.');
      }
      const categoryNames = {curriculum:'المناهج والتوجيهات',lesson:'الدروس',worksheet:'الجذاذات',presentation:'العروض التقديمية',assessment:'الفروض والتقويم',exam:'الامتحانات',correction:'التصحيح',planning:'التخطيط السنوي',professional:'وثائق مهنية',training:'التكوين المستمر',other:'موارد أخرى'};
      const lines = [['العنوان','الوصف','التصنيف','اسم الملف','نوع الملف','الحجم بالبايت','حالة النشر','المشاركة','تاريخ الإضافة','آخر تحديث','معرّف المورد'],
        ...rows.map(row => [row.title,row.description,categoryNames[row.category] || row.category,row.file_name,row.mime_type,row.size_bytes,
          row.status === 'hidden' ? 'مخفي' : 'منشور',row.is_shared ? 'مشترك' : 'خاص',row.created_at,row.updated_at,row.id])];
      const csv = '\uFEFF' + lines.map(line => line.map(csvCell).join(',')).join('\r\n');
      const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'my-teacher-resources-' + new Date().toISOString().slice(0,10) + '.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (status) status.textContent = 'تم تصدير ' + rows.length + ' ملفاً من ملفاتك وفق الفلاتر الحالية.';
    } catch (error) {
      console.error('[Teacher community personal export]', error);
      if (status) status.textContent = error.message || 'تعذر تصدير ملفاتك.';
    } finally {
      button.disabled = false;
      button.textContent = '⬇ تصدير ملفاتي CSV';
    }
  }
  async function exportAdminActivity() {
    if (!isAdmin || !user) return;
    const button = $('tc-admin-activity-export');
    const status = $('tc-admin-activity-export-status');
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = 'جارٍ تجهيز الملف...';
    if (status) status.textContent = 'جارٍ جمع العمليات المطابقة للفلاتر الحالية...';
    try {
      const actionFilter = $('tc-admin-activity-action').value;
      const rawSearch = $('tc-admin-activity-search').value.trim();
      const search = rawSearch.replace(/[^\p{L}\p{N}\s_-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
      const rawActorSearch = $('tc-admin-activity-actor').value.trim();
      const actorSearch = rawActorSearch.replace(/[^\p{L}\p{N}\s_-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
      let actorIds = null;
      if (actorSearch) actorIds = await findActivityActorIds(actorSearch);
      const rows = [];
      const pageSize = 500;
      for (let offset = 0; offset < 10000; offset += pageSize) {
        let query = client.from('teacher_community_resource_activity')
          .select('id,resource_id,resource_title,owner_id,actor_id,action,details,created_at');
        if (actionFilter) query = query.eq('action', actionFilter);
        if (search) query = query.ilike('resource_title', '%' + search + '%');
        if (actorIds !== null) {
          if (!actorIds.length) break;
          query = query.in('actor_id', actorIds);
        }
        query = applyAuditDateFilters(query);
        const result = await query.order('created_at', {ascending:false})
          .order('id', {ascending:false}).range(offset, offset + pageSize - 1);
        if (result.error) throw result.error;
        const page = result.data || [];
        rows.push(...page);
        if (page.length < pageSize) break;
        if (offset + pageSize >= 10000) throw new Error('تجاوزت النتائج 10000 عملية. ضيّق البحث أو اختر نوع عملية محدداً ثم أعد التصدير.');
      }
      const ids = [...new Set(rows.flatMap(row => [row.actor_id, row.owner_id]).filter(Boolean))];
      const people = {};
      for (let i = 0; i < ids.length; i += 200) {
        const result = await client.from('teacher_community_members')
          .select('user_id,display_name').in('user_id', ids.slice(i, i + 200));
        if (result.error) throw result.error;
        (result.data || []).forEach(person => { people[person.user_id] = person.display_name; });
      }
      const actionNames = {uploaded:'رفع مورد',updated:'تعديل البيانات',hidden:'إخفاء مورد',restored:'إعادة نشر',shared:'مشاركة',unshared:'إلغاء المشاركة',deleted:'حذف مورد'};
      const header = ['التاريخ والوقت','العملية','عنوان المورد','المنفذ','صاحب المورد','معرّف المورد','تفاصيل التغيير'];
      const lines = [header, ...rows.map(row => [
        row.created_at, actionNames[row.action] || row.action, row.resource_title || 'مورد محذوف',
        row.actor_id === user.id ? 'إدارة المنصة' : (people[row.actor_id] || row.actor_id || ''),
        row.owner_id === user.id ? 'إدارة المنصة' : (people[row.owner_id] || row.owner_id || ''),
        row.resource_id || '', row.details ? JSON.stringify(row.details) : ''
      ])];
      const csv = '\uFEFF' + lines.map(line => line.map(csvCell).join(',')).join('\r\n');
      const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'teacher-community-activity-' + new Date().toISOString().slice(0,10) + '.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      // Keep the object URL alive briefly so the browser can start consuming the download.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (status) status.textContent = 'تم تجهيز ملف CSV ويحتوي على ' + rows.length + ' عملية مطابقة.';
    } catch (error) {
      console.error('[Teacher community activity export]', error);
      const dateError = error && typeof error.message === 'string' && error.message.startsWith('تاريخ');
      if (status) status.textContent = dateError ? error.message : 'تعذر تصدير سجل النشاط.';
    } finally {
      button.disabled = false;
      button.textContent = '⬇ تصدير CSV';
    }
  }
  async function handleAuth(e) {
    e.preventDefault(); message('tc-auth-message','');
    const email = $('tc-email').value.trim().toLowerCase(), password = $('tc-password').value;
    const submit = $('tc-auth-submit'); submit.disabled = true;
    try {
      if (authView === 'register') {
        const name = $('tc-name').value.trim();
        if (name.length < 2) throw new Error('يرجى إدخال الاسم الكامل.');
        const { data, error } = await client.auth.signUp({email,password,options:{data:{
          teacher_display_name:name, professional_title:$('tc-title').value.trim(), school_name:$('tc-school').value.trim(), account_area:'teacher_community'
        },emailRedirectTo:location.origin + location.pathname}});
        if (error) throw error;
        if (data.session) { user=data.user; member=await ensureMember(); await refreshSession(); $('tc-auth-dialog').close(); }
        else message('tc-auth-message','تم إرسال طلب التسجيل. تحقق من بريدك الإلكتروني لتأكيد الحساب، ثم سجّل الدخول. بعد ذلك ستراجع الإدارة طلب عضويتك.',true);
      } else {
        const { error } = await client.auth.signInWithPassword({email,password});
        if (error) throw error;
        await refreshSession(); $('tc-auth-dialog').close();
      }
    } catch(err) { message('tc-auth-message',err.message || 'تعذر إتمام العملية.'); }
    finally { submit.disabled = false; }
  }
  async function handleUpload(e) {
    e.preventDefault(); message('tc-upload-message','');
    if (uploadInProgress) return;
    if (!user || !(isAdmin || (member && member.status === 'approved'))) { message('tc-upload-message','يجب تفعيل عضويتك قبل رفع الملفات.'); return; }
    const file = $('tc-file').files[0], title = $('tc-file-title').value.trim();
    if (!file) return message('tc-upload-message','اختر ملفاً أولاً.');
    const ext = fileExt(file.name);
    if (!allowed.has(ext)) return message('tc-upload-message','صيغة الملف غير مسموح بها.');
    if (file.size <= 0 || file.size > MAX_FILE) return message('tc-upload-message','حجم الملف يجب ألا يتجاوز 50 MB.');
    if (file.name.length > 255) return message('tc-upload-message','اسم الملف طويل جداً. أعد تسميته إلى أقل من 256 حرفاً.');
    if (title.length < 2) return message('tc-upload-message','أدخل عنواناً واضحاً للوثيقة.');
    const mimeType = fileMime(file);
    if (!mimeType) return message('tc-upload-message','تعذر تحديد نوع الملف. أعد حفظه بصيغة مدعومة ثم حاول مجدداً.');
    let metadata;
    try { metadata = resourceMetadata('file'); }
    catch (error) { return message('tc-upload-message',error.message); }
    uploadInProgress = true;
    const submit = $('tc-upload-submit'); submit.disabled = true; submit.textContent = 'جارٍ رفع الملف...';
    const closeButton = $('tc-upload-dialog').querySelector('.tc-dialog-close');
    if (closeButton) closeButton.disabled = true;
    const session = captureCommunitySession();
    try {
      // Never start a storage mutation from a session that has already expired.
      if (!communitySessionIsCurrent(session)) return;
      // Keep path generation inside the guarded upload flow so any runtime error
      // still reaches finally and releases the dialog and submit-button locks.
      const path = user.id + '/' + crypto.randomUUID() + '.' + ext;
      const upload = await client.storage.from('teacher-community').upload(path,file,{contentType:mimeType,upsert:false});
      if (!communitySessionIsCurrent(session)) {
        // The shared client may now carry another user's token. Do not attempt
        // removal under that identity; the owner-scoped Storage policy must
        // remain authoritative. Record the exact orphan path for admin cleanup.
        if (!upload.error) console.warn('[Teacher community] Upload completed after its session expired; owner-scoped cleanup is required:', path);
        return;
      }
      if (upload.error) throw upload.error;
      const row = {owner_id:user.id,title,description:$('tc-file-description').value.trim(),category:$('tc-file-category').value,...metadata,
        file_name:file.name,mime_type:mimeType,size_bytes:file.size,storage_path:path,
        is_shared:$('tc-file-share').checked,status:'published'};
      const saved = await client.from('teacher_community_resources').insert(row).select('id').single();
      if (!communitySessionIsCurrent(session)) return;
      if (saved.error) {
        const cleanup = await client.storage.from('teacher-community').remove([path]);
        if (cleanup.error) {
          console.error('[Teacher community] Uploaded object cleanup failed:', path, cleanup.error);
          throw new Error('تعذر حفظ بيانات الوثيقة، كما تعذر تنظيف الملف المؤقت تلقائياً. أبلغ إدارة المنصة ليتم تنظيفه بأمان. ' + saved.error.message);
        }
        throw saved.error;
      }
      let publicationNotice = '', publicationFailed = false;
      if ($('tc-file-public-consent') && $('tc-file-public-consent').checked) {
        const publication = await client.functions.invoke('teacher-publication', {
          body: { action: 'submit', resource_id: saved.data.id, consent: true }
        });
        if (publication.error || (publication.data && publication.data.error)) {
          publicationNotice = 'تم حفظ المورد داخل المجتمع، لكن تعذر إرسال طلب النشر العام. يمكنك إعادة المحاولة لاحقاً.';
          publicationFailed = true;
          console.warn('[Teacher publication request]', publication.error || publication.data.error);
        } else {
          publicationNotice = 'تم إرسال طلب النشر العام، وسيبقى المورد خاصاً بالمجتمع إلى أن توافق الإدارة.';
        }
      }
      $('tc-upload-form').reset(); updateSelectedFileHint(); $('tc-upload-dialog').close();
      if (publicationNotice) notifyAction(publicationNotice, publicationFailed ? 'error' : 'success');
      await Promise.all([loadLibrary(),loadMyResources(),isAdmin ? loadAdminActivity(true) : Promise.resolve()]);
    } catch(err) {
      if (communitySessionIsCurrent(session)) message('tc-upload-message',err.message || 'فشل رفع الملف.');
    }
    finally {
      uploadInProgress = false;
      // Do not let an old upload repaint controls belonging to a new account.
      if (communitySessionIsCurrent(session)) {
        submit.disabled=false;
        submit.textContent='رفع وحفظ الوثيقة';
        if (closeButton) closeButton.disabled = false;
      }
    }
  }

  function analyzeTrainingHtml(html, fileName) {
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    doc.querySelectorAll('script,style,noscript,svg').forEach(node => node.remove());
    const bodyText = (doc.body ? doc.body.textContent : '').replace(/\s+/g,' ').trim();
    const arabicCount = (bodyText.match(/[\u0600-\u06FF]/g) || []).length;
    const latinCount = (bodyText.match(/[A-Za-zÀ-ÿ]/g) || []).length;
    const declaredLanguage = String(doc.documentElement.lang || '').toLowerCase();
    const language = /^(ar|ara)(-|$)/.test(declaredLanguage) || arabicCount > Math.max(20, latinCount * 0.12) ? 'ar'
      : (/^(fr|fra|fre)(-|$)/.test(declaredLanguage) || latinCount > 20 ? 'fr' : null);
    const isArabic = value => /[\u0600-\u06FF]/.test(String(value || ''));
    const headingCandidates = Array.from(doc.querySelectorAll('h1,h2,h3,[role="heading"]'))
      .map(node => ({value:(node.textContent || '').replace(/\s+/g,' ').trim(), level:node.tagName === 'H1' ? 1 : node.tagName === 'H2' ? 2 : 3}))
      .filter(item => item.value.length >= 4);
    const matchingHeading = headingCandidates
      .filter(item => language === 'ar' ? isArabic(item.value) : language === 'fr' ? !isArabic(item.value) : true)
      .sort((a,b) => a.level - b.level)[0]?.value || '';
    const documentTitle = (doc.querySelector('meta[property="og:title"]')?.content || doc.querySelector('title')?.textContent || '')
      .replace(/\s+/g,' ').trim();
    const fileBase = String(fileName || '').replace(/\.(html?|HTML?)$/i,'').replace(/[-_]+/g,' ').trim();
    const sameLanguage = value => language === 'ar' ? isArabic(value) : language === 'fr' ? !isArabic(value) : true;
    const fallbackTitle = language === 'fr' ? 'Ressource de formation continue' : 'وثيقة التكوين المستمر';
    const title = (matchingHeading || (sameLanguage(documentTitle) ? documentTitle : '') ||
      (sameLanguage(fileBase) ? fileBase : fallbackTitle)).slice(0,180);
    const source = (fileBase + ' ' + bodyText.slice(0,18000)).toLocaleLowerCase();
    const rules = [
      {id:'didactic-foundations',terms:['النقل الديداكتيكي','النمذجة','الإبستيمولوجيا','الهدف العائق','التمثلات','transposition didactique','epistemologie','modélisation']},
      {id:'didactic-planning',terms:['تخطيط التعلمات','التخطيط السنوي','التخطيط','السيناريو البيداغوجي','planification','planifier','scénario pédagogique']},
      {id:'didactic-management',terms:['تدبير التعلمات','تدبير التعلم','النهج التجريبي','طرائق التدريس النشيطة','العمل بالمجموعات','الوضعية-المسألة','النهوج العلمية','الوثائق المدرسية','تكنولوجيا المعلومات والاتصالات','التدبير','gestion des apprentissages','gestion de classe']},
      {id:'didactic-assessment',terms:['تقويم التعلمات','تقويم التعلم','صعوبات التعلم','صعوبات تعلم','الدعم والمعالجة','التمثلات','évaluation des apprentissages','remédiation']},
      {id:'edu-psychology',terms:['سيكولوجيا التربية','علم النفس التربوي','علم نفس الطفل','psychologie de l’éducation',"psychologie de l'education"]},
      {id:'edu-sociology',terms:['سوسيولوجيا التربية','سوسيولوجيا','سيسيوسيكولوجيا','sociologie de l’éducation',"sociologie de l'education"]},
      {id:'edu-assessment',terms:['التقويم والدعم التربويان','التقويم التربوي','الدعم التربوي','évaluation et soutien']},
      {id:'professional-practice',terms:['الكفايات المهنية للمدرس','الكفايات المهنية','تحليل الممارسة المهنية','تحليل الممارسة','الممارسات المهنية','تنمية الممارسات','الحياة المهنية','pratiques professionnelles','développement professionnel']},
      {id:'institution',terms:['المؤسسة التعليمية','الحياة المدرسية','مجالس المؤسسة','آليات اشتغال المؤسسة','تدبير المختبر','السلامة المخبرية','الخرجات الميدانية','التربية البيئية','établissement scolaire','conseil d’établissement']},
      {id:'communication',terms:['التواصل التربوي','العلاقات التربوية','العلاقات الإدارية','التواصل الإداري','communication pédagogique','relations éducatives']}
    ];
    let domain = null, bestScore = 0;
    for (const rule of rules) {
      const score = rule.terms.reduce((total,term) => total + (source.includes(term.toLocaleLowerCase()) ? Math.max(1,term.length/8) : 0),0);
      if (score > bestScore) { domain = rule; bestScore = score; }
    }
    return {title,language,domain:bestScore >= 1.5 ? domain : null};
  }

  async function handleAdminHtmlBatchUpload() {
    const input = $('tc-admin-html-files');
    const status = $('tc-admin-html-import-status');
    const button = $('tc-admin-html-import-button');
    if (!isAdmin || !user) { if (status) status.textContent = 'هذه العملية متاحة لمدير المجتمع فقط.'; return; }
    const files = Array.from(input && input.files || []);
    if (!files.length) { status.textContent = 'اختر ملف HTML واحداً على الأقل.'; return; }

    // Accept any HTML filename (.html or .htm); retain the 50 MB per-file safety limit.
    const invalid = files.filter(file => !['html','htm'].includes(fileExt(file.name)) || file.size <= 0 || file.size > MAX_FILE);
    if (invalid.length) {
      status.textContent = 'تعذر قبول الملفات التالية: يجب أن تكون بصيغة HTML أو HTM وألا يتجاوز حجم الملف الواحد 50 MB: ' + invalid.map(file => file.name).join('، ');
      return;
    }
    const names = files.map(file => file.name);
    const duplicateNames = names.filter((name,index) => names.indexOf(name) !== index);
    if (duplicateNames.length) {
      status.textContent = 'توجد أسماء مكررة ضمن الملفات المختارة. احتفظ بنسخة واحدة من كل اسم ثم أعد المحاولة: ' + [...new Set(duplicateNames)].join('، ');
      return;
    }

    const session = captureCommunitySession();
    button.disabled = true;
    status.textContent = 'جارٍ التحقق من الملفات وتجهيز الرفع...';
    let uploaded = 0, skipped = 0;
    try {
      if (!communitySessionIsCurrent(session) || !isAdmin) throw new Error('انتهت جلسة المدير. أعد تسجيل الدخول.');
      const existing = await client.from('teacher_community_resources')
        .select('file_name').eq('owner_id', user.id).in('file_name', names);
      if (!communitySessionIsCurrent(session)) return;
      if (existing.error) throw existing.error;
      const existingNames = new Set((existing.data || []).map(row => row.file_name));
      const pending = files.filter(file => !existingNames.has(file.name));
      skipped = files.length - pending.length;

      for (const file of pending) {
        if (!communitySessionIsCurrent(session) || !isAdmin) throw new Error('تغيرت صلاحية الجلسة أثناء الرفع. أوقفنا العملية بأمان.');
        const analysis = analyzeTrainingHtml(await file.text(), file.name);
        const title = analysis.title;
        const path = user.id + '/' + crypto.randomUUID() + '.html';
        const upload = await client.storage.from('teacher-community').upload(path, file, {contentType:'text/html; charset=utf-8',upsert:false});
        if (!communitySessionIsCurrent(session)) {
          if (!upload.error) console.warn('[Teacher community] Admin HTML import completed after session changed; cleanup required:',path);
          return;
        }
        if (upload.error) throw upload.error;
        const row = {
          owner_id:user.id, title, description:'ملف HTML مستورد إلى مكتبة التكوين المستمر.',
          category:'training', file_name:file.name, mime_type:'text/html',
          language:analysis.language, chapter:analysis.domain ? analysis.domain.id : null,
          size_bytes:file.size, storage_path:path, is_shared:true, status:'published'
        };
        const saved = await client.from('teacher_community_resources').insert(row);
        if (!communitySessionIsCurrent(session)) return;
        if (saved.error) {
          const cleanup = await client.storage.from('teacher-community').remove([path]);
          if (cleanup.error) console.error('[Teacher community] HTML import cleanup failed:',path,cleanup.error);
          throw new Error('تعذر حفظ بيانات ' + file.name + ': ' + saved.error.message);
        }
        uploaded++;
        status.textContent = 'تم رفع ' + uploaded + ' من ' + pending.length + ' ملف HTML...';
      }
      input.value = '';
      status.textContent = 'اكتمل الاستيراد: ' + uploaded + ' ملف HTML جديد، ' + skipped + ' ملفاً سبق استيراده بالاسم نفسه وتُرك دون تكرار. أُدرجت الملفات ضمن تصنيف التكوين المستمر.';
      await Promise.all([loadLibrary(true),loadMyResources(true),loadAdmin(true,'resources'),loadAdminActivity(true)]);
    } catch (error) {
      if (communitySessionIsCurrent(session)) status.textContent = 'توقف الاستيراد بعد رفع ' + uploaded + ' ملف. ' + (error.message || 'تعذر إكمال العملية.') + ' يمكنك إعادة المحاولة؛ الملفات السابقة لن تُكرر.';
    } finally {
      if (communitySessionIsCurrent(session)) button.disabled = false;
    }
  }

  async function handleAdminHtmlReclassify() {
    const status = $('tc-admin-html-import-status');
    const button = $('tc-admin-html-reclassify-button');
    if (!isAdmin || !user) { if (status) status.textContent = 'هذه العملية متاحة لمدير المجتمع فقط.'; return; }
    const session = captureCommunitySession();
    button.disabled = true;
    let updated = 0, failed = [];
    try {
      const result = await client.from('teacher_community_resources')
        .select('id,file_name,storage_path')
        .eq('owner_id',user.id).eq('mime_type','text/html');
      if (result.error) throw result.error;
      const rows = result.data || [];
      if (!rows.length) { status.textContent = 'لا توجد ملفات HTML سابقة لإعادة تصنيفها.'; return; }
      for (const row of rows) {
        if (!communitySessionIsCurrent(session) || !isAdmin) throw new Error('انتهت جلسة المدير.');
        try {
          const download = await client.storage.from('teacher-community').download(row.storage_path);
          if (download.error) throw download.error;
          const analysis = analyzeTrainingHtml(await download.data.text(),row.file_name);
          const saved = await client.from('teacher_community_resources').update({
            title:analysis.title, category:'training', language:analysis.language,
            chapter:analysis.domain ? analysis.domain.id : null
          }).eq('id',row.id);
          if (saved.error) throw saved.error;
          updated++;
          status.textContent = 'جارٍ تحديث بيانات الملفات: ' + updated + ' من ' + rows.length + '...';
        } catch (error) {
          failed.push(row.file_name + ': ' + (error.message || 'خطأ غير معروف'));
        }
      }
      if (!communitySessionIsCurrent(session)) return;
      status.textContent = 'اكتملت إعادة المعالجة: تم تحديث ' + updated + ' من ' + rows.length +
        ' ملفاً.' + (failed.length ? ' تعذر تحديث ' + failed.length + ' ملف: ' + failed.slice(0,3).join('؛ ') : '');
      await Promise.all([loadLibrary(true),loadMyResources(true),loadAdmin(true,'resources'),loadAdminActivity(true)]);
    } catch (error) {
      if (communitySessionIsCurrent(session)) status.textContent = 'تعذرت إعادة معالجة الملفات: ' + (error.message || 'خطأ غير معروف');
    } finally {
      if (communitySessionIsCurrent(session)) button.disabled = false;
    }
  }

  function classifySiteResource(path) {
    const lower = path.toLocaleLowerCase();
    const name = path.split('/').pop() || path;
    const nameLower = name.toLocaleLowerCase();
    if (lower.startsWith('training/')) return 'training';
    if (lower.startsWith('examens/')) {
      return /(^|\/)correction(\/|$)|corrig[eé]|correction|تصحيح/.test(lower) ? 'correction' : 'exam';
    }
    if (lower.startsWith('exercices/')) return 'assessment';
    if (lower.startsWith('cours/')) return 'lesson';
    if (lower.startsWith('fiches/')) return 'worksheet';
    if (lower.startsWith('documents/')) {
      if (/programme|curriculum|orientation|منهاج|توجيه/.test(nameLower)) return 'curriculum';
      if (/planning|planification|distribution|تخطيط|توزيع/.test(nameLower)) return 'planning';
      return 'professional';
    }
    return 'other';
  }
  function siteResourceFacets(path) {
    const lower = path.toLocaleLowerCase();
    let school_level = null, school_stream = null, language = null;
    if (/(^|\/)tc(\/|$)|tcs/.test(lower)) school_level = 'tc';
    else if (/(^|\/)1bac(\/|$)|1bacse|1bacsm|1bacl/.test(lower)) school_level = '1bac';
    else if (/(^|\/)2bac(\/|$)|2bac(svt|sp|sm)/.test(lower)) school_level = '2bac';
    if (/2bacsvt|2bac svt/.test(lower)) school_stream = 'svt';
    else if (/2bacsp|2bac sp|sciences-physiques/.test(lower)) school_stream = 'physics';
    else if (/2bacsm|2bac sm|sciences-maths/.test(lower)) school_stream = 'math';
    else if (/1bacse|1bacsm|tcs/.test(lower)) school_stream = 'experimental';
    if (/(^|\/)arabe(\/|$)|[\u0600-\u06ff]/.test(path)) language = 'ar';
    else if (/(^|\/)francais(\/|$)/.test(lower)) language = 'fr';
    return { school_level, school_stream, language };
  }
  function flattenSiteManifest(tree) {
    const found = [];
    function visit(node, prefix) {
      if (!node || typeof node !== 'object') return;
      for (const file of Array.isArray(node.__files) ? node.__files : []) {
        const path = prefix ? prefix + '/' + file : file;
        if (/\.webmanifest$/i.test(file)) continue;
        const ext = fileExt(file);
        if (!allowed.has(ext)) continue;
        found.push(path);
      }
      Object.keys(node).filter(key => key !== '__files').forEach(key => visit(node[key], prefix ? prefix + '/' + key : key));
    }
    visit(tree, '');
    const seen = new Set();
    return found.filter(path => {
      // The manifest repeats the same five TCS PDFs inside chapter folders and at the level root.
      const canonical = path.replace(/\/Chapitre\s+\d+\//i, '/');
      if (seen.has(canonical)) return false;
      seen.add(canonical);
      return true;
    });
  }
  function siteMime(ext) {
    return ({pdf:'application/pdf',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      odt:'application/vnd.oasis.opendocument.text',odp:'application/vnd.oasis.opendocument.presentation',
      jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',txt:'text/plain',zip:'application/zip',html:'text/html'})[ext] || 'application/octet-stream';
  }
  async function handleAdminSiteResourcesImport() {
    const status = $('tc-admin-site-import-status');
    const button = $('tc-admin-site-import-button');
    if (!isAdmin || !user) { if (status) status.textContent = 'هذه العملية متاحة لمدير المجتمع فقط.'; return; }
    const session = captureCommunitySession();
    if (!await confirmAction('سيتم نسخ موارد الموقع المنشورة إلى المكتبة الخاصة لمجتمع الأساتذة، مع الاحتفاظ بنسخ الموقع الأصلية. هل تريد المتابعة؟','استيراد موارد الموقع',tr('متابعة'))) return;
    if (!isAdmin || !user || !communitySessionIsCurrent(session)) return;
    button.disabled = true;
    let uploaded = 0, skipped = 0, failed = [];
    try {
      status.textContent = 'جارٍ قراءة فهرس موارد الموقع...';
      const manifestUrl = new URL('manifest.json', location.origin + location.pathname.replace(/[^/]*$/, '')).href;
      if (new URL(manifestUrl).origin !== location.origin) throw new Error('مصدر الفهرس غير موثوق.');
      const manifestResponse = await fetch(manifestUrl, {cache:'no-store', credentials:'same-origin'});
      if (!manifestResponse.ok) throw new Error('تعذر قراءة فهرس الموقع (' + manifestResponse.status + ').');
      const manifest = await manifestResponse.json();
      const paths = flattenSiteManifest(manifest.tree);
      const excludedSources = Array.isArray(manifest.excluded_from_public_manifest) ? manifest.excluded_from_public_manifest : [];
      const exclusionNotice = excludedSources.includes('fiches') ? ' الجذاذات الخاصة مستثناة من فهرس الموقع العام؛ يلزم استيرادها عبر مسار خاص آمن.' : '';
      if (!paths.length) throw new Error('لم يعثر الفهرس على موارد قابلة للاستيراد.');
      if (!communitySessionIsCurrent(session) || !isAdmin) throw new Error('انتهت جلسة المدير.');
      const existingResult = await client.from('teacher_community_resources').select('description')
        .eq('owner_id', user.id).like('description', 'مصدر الموقع: %');
      if (!communitySessionIsCurrent(session)) return;
      if (existingResult.error) throw existingResult.error;
      const existingSources = new Set((existingResult.data || []).map(row => (row.description || '').replace(/^مصدر الموقع: /, '')));
      const pending = paths.filter(path => !existingSources.has(path));
      skipped = paths.length - pending.length;
      status.textContent = 'عُثر على ' + paths.length + ' مورداً فريداً؛ الجديد ' + pending.length + '، والمتجاوز لوجود نسخة ' + skipped + '.' + exclusionNotice;
      for (let index = 0; index < pending.length; index++) {
        if (!communitySessionIsCurrent(session) || !isAdmin) throw new Error('تغيرت جلسة المدير أو صلاحياته أثناء الاستيراد.');
        const path = pending[index];
        try {
          const encodedPath = path.split('/').map(encodeURIComponent).join('/');
          const sourceUrl = new URL(encodedPath, location.origin + location.pathname.replace(/[^/]*$/, '')).href;
          if (new URL(sourceUrl).origin !== location.origin) throw new Error('تم رفض مصدر خارج نطاق الموقع.');
          const response = await fetch(sourceUrl, {cache:'no-store', credentials:'same-origin'});
          if (!response.ok) throw new Error('تعذر جلب الملف (' + response.status + ').');
          const blob = await response.blob();
          if (!blob.size || blob.size > MAX_FILE) throw new Error('الملف فارغ أو يتجاوز حد 50 MB.');
          const fileName = path.split('/').pop();
          const ext = fileExt(fileName);
          const mimeType = siteMime(ext);
          const title = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0,180) || fileName;
          const description = 'مصدر الموقع: ' + path;
          const storagePath = user.id + '/' + crypto.randomUUID() + '.' + ext;
          const upload = await client.storage.from('teacher-community').upload(storagePath, blob, {contentType:mimeType,upsert:false});
          if (!communitySessionIsCurrent(session)) {
            if (!upload.error) console.warn('[Teacher community] Site import upload completed after session changed; cleanup required:',storagePath);
            return;
          }
          if (upload.error) throw upload.error;
          const row = {owner_id:user.id,title,description,category:classifySiteResource(path),...siteResourceFacets(path),
            file_name:fileName,mime_type:mimeType,size_bytes:blob.size,storage_path:storagePath,is_shared:true,status:'published'};
          const saved = await client.from('teacher_community_resources').insert(row);
          if (!communitySessionIsCurrent(session)) return;
          if (saved.error) {
            const cleanup = await client.storage.from('teacher-community').remove([storagePath]);
            if (cleanup.error) console.error('[Teacher community] Site import cleanup failed:',storagePath,cleanup.error);
            throw saved.error;
          }
          uploaded++;
        } catch (error) {
          failed.push({path,error:error.message || 'فشل غير محدد'});
        }
        status.textContent = 'تقدم الاستيراد: ' + (index + 1) + '/' + pending.length + ' · أضيف ' + uploaded + ' · تعذر ' + failed.length + ' · تخطي ' + skipped + exclusionNotice;
      }
      const summary = 'انتهى الاستيراد: أضيف ' + uploaded + ' مورداً، تم تجاوز ' + skipped + ' مكرراً.';
      status.textContent = (failed.length ? summary + ' تعذر استيراد ' + failed.length + ' ملفاً: ' + failed.slice(0,8).map(item => item.path.split('/').pop() + ' (' + item.error + ')').join('؛ ') : summary) + exclusionNotice;
      await Promise.all([loadLibrary(true),loadMyResources(true),loadAdmin(true,'resources'),loadAdminActivity(true)]);
    } catch (error) {
      if (communitySessionIsCurrent(session)) status.textContent = 'توقف الاستيراد بعد إضافة ' + uploaded + ' مورداً. ' + (error.message || 'تعذر إكمال العملية.') + ' يمكنك إعادة المحاولة دون تكرار الملفات التي أضيفت.';
    } finally {
      if (communitySessionIsCurrent(session)) button.disabled = false;
    }
  }

  function openMemberProfile(memberRow) {
    const dialog = $('tc-member-dialog'), body = $('tc-member-dialog-body');
    if (!dialog || !body || !memberRow) return;
    body.replaceChildren();
    const joined = value => Array.isArray(value) ? value.filter(Boolean).join('، ') : '';
    const rows = [
      ['الاسم الكامل', memberRow.display_name],
      ['الصفة المهنية', memberRow.professional_title],
      ['المؤسسة', memberRow.school_name],
      ['المدينة', memberRow.city],
      ['الجهة', memberRow.region],
      ['السيرة المهنية', memberRow.bio],
      ['الاهتمامات', joined(memberRow.interests)],
      ['المهارات', joined(memberRow.skills)],
      ['المستويات الدراسية', joined(memberRow.teaching_levels)],
      ['المسالك', joined(memberRow.streams)],
      ['حالة العضوية', memberStatusLabels[memberRow.status] || memberRow.status],
      ['تاريخ الانضمام', memberRow.created_at ? dateLabel(memberRow.created_at) : ''],
      ['آخر تحديث', memberRow.updated_at ? dateLabel(memberRow.updated_at) : ''],
      ['الملف المهني عام', memberRow.is_profile_public ? 'نعم' : 'لا']
    ];
    rows.forEach(([label, value]) => {
      if (value === undefined || value === null || value === '') return;
      const term = document.createElement('dt');
      term.textContent = label;
      const detail = document.createElement('dd');
      detail.textContent = String(value);
      body.append(term, detail);
    });
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else dialog.setAttribute('open', '');
  }
  async function handleAdminAction(e) {
    const b=e.target.closest('button'); if(!b || !isAdmin || b.disabled) return;
    const session = captureCommunitySession();
    b.disabled = true;
    try {
      if (!communitySessionIsCurrent(session)) return;
      if (b.dataset.retryAdminMembers) {
        await loadAdmin(true,'members');
      } else if (b.dataset.retryAdminResources) {
        await loadAdmin(true,'resources');
      } else if (b.dataset.viewMember) {
        const selectedMember = adminMembersById.get(b.dataset.viewMember);
        if (!selectedMember) throw new Error('لم يعد ملف العضو متاحاً في القائمة الحالية.');
        openMemberProfile(selectedMember);
      } else if (b.dataset.approveMember || b.dataset.suspendMember) {
        const id=b.dataset.approveMember || b.dataset.suspendMember, status=b.dataset.approveMember?'approved':'suspended';
        const updated=await client.from('teacher_community_members').update({status,updated_at:new Date().toISOString()})
          .eq('user_id',id).select('user_id').maybeSingle();
        if (!communitySessionIsCurrent(session)) return;
        if(updated.error) throw updated.error;
        if(!updated.data) throw new Error('لم يتغير وضع العضوية؛ لم يتم العثور على السجل أو لا تملك صلاحية تعديله.');
        await loadAdmin();
      } else if (b.dataset.hideResource) {
        const id=b.dataset.hideResource, r=await findResource(id);
        if(!r) throw new Error('لم تعد الوثيقة موجودة. حدّث القائمة.');
        if (!communitySessionIsCurrent(session)) return;
        const updated=await client.from('teacher_community_resources').update({status:r.status==='hidden'?'published':'hidden',updated_at:new Date().toISOString()})
          .eq('id',id).select('id').maybeSingle();
        if (!communitySessionIsCurrent(session)) return;
        if(updated.error) throw updated.error;
        if(!updated.data) throw new Error('لم تتغير حالة الوثيقة؛ تحقق من صلاحيات الإدارة ثم أعد تحميل القائمة.');
        await Promise.all([loadAdmin(),loadLibrary(),loadAdminActivity(true)]);
      } else if (b.dataset.adminDelete) {
        const id=b.dataset.adminDelete, r=await findResource(id);
        if (!communitySessionIsCurrent(session) || !r) return;
        if (!await confirmAction('هل تريد حذف هذه الوثيقة من المجتمع نهائياً؟',tr('تأكيد الحذف'),tr('حذف'))) return;
        if (!communitySessionIsCurrent(session)) return;
        await safelyDeleteResource(r);
        await Promise.all([loadAdmin(),loadLibrary(),loadMyResources(),loadAdminActivity(true)]);
      }
    } catch(err) { notifyAction(err.message || 'تعذر تنفيذ العملية.', 'error'); }
    finally { if (b.isConnected) b.disabled = false; }
  }
  async function inviteFriends() {
    const url = location.origin + location.pathname;
    const shareData = {
      title: 'مجتمع الأساتذة | GO SVT Maroc',
      text: 'انضم إلى مجتمع أساتذة علوم الحياة والأرض لتبادل الدروس والجذاذات والعروض والموارد المهنية.',
      url
    };
    try {
      if (navigator.share && (!navigator.canShare || navigator.canShare(shareData))) {
        await navigator.share(shareData);
        return;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const field = document.createElement('textarea');
        field.value = url;
        field.setAttribute('readonly', '');
        field.style.position = 'fixed';
        field.style.opacity = '0';
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand('copy');
        field.remove();
        if (!copied) throw new Error('تعذر نسخ الرابط تلقائياً.');
      }
      notifyAction('تم نسخ رابط مجتمع الأساتذة. يمكنك إرساله إلى زملائك.', 'success');
    } catch (error) {
      if (error && error.name === 'AbortError') return;
      console.warn('[Teacher community invite]', error);
      notifyAction('تعذر فتح المشاركة أو نسخ الرابط. يمكنك نسخ رابط الصفحة من شريط العنوان.', 'error');
    }
  }
  function syncAdminMemberSelection() {
    const memberList = $('tc-admin-members');
    const boxes = memberList && typeof memberList.querySelectorAll === 'function'
      ? memberList.querySelectorAll('[data-select-member]') : [];
    const loadedIds = [...adminMembersById.keys()];
    for (const id of [...adminSelectedMembers]) {
      if (!adminMembersById.has(id)) adminSelectedMembers.delete(id);
    }
    boxes.forEach(box => {
      if (box && box.dataset && box.dataset.selectMember) box.checked = adminSelectedMembers.has(box.dataset.selectMember);
    });
    const selectedCount = adminSelectedMembers.size;
    const countLabel = $('tc-admin-member-selected-count');
    if (countLabel) countLabel.textContent = selectedCount ? 'تم تحديد ' + selectedCount + ' عضواً' : 'لم يتم تحديد أي عضو';
    const selectAll = $('tc-admin-member-select-all');
    if (selectAll) {
      selectAll.checked = loadedIds.length > 0 && loadedIds.every(id => adminSelectedMembers.has(id));
      selectAll.indeterminate = !selectAll.checked && loadedIds.some(id => adminSelectedMembers.has(id));
      selectAll.disabled = loadedIds.length === 0;
    }
    const approve = $('tc-admin-member-bulk-approve');
    const suspend = $('tc-admin-member-bulk-suspend');
    if (approve) approve.disabled = selectedCount === 0;
    if (suspend) suspend.disabled = selectedCount === 0;
  }
  function handleMemberSelectionChange(e) {
    const target = e && e.target;
    if (!target) return;
    if (target.id === 'tc-admin-member-select-all') {
      if (target.checked) [...adminMembersById.keys()].forEach(id => adminSelectedMembers.add(id));
      else adminSelectedMembers.clear();
      syncAdminMemberSelection();
      return;
    }
    const id = target.dataset && target.dataset.selectMember;
    if (!id || !adminMembersById.has(id)) return;
    if (target.checked) adminSelectedMembers.add(id);
    else adminSelectedMembers.delete(id);
    syncAdminMemberSelection();
  }
  async function updateSelectedMemberStatus(status) {
    if (!isAdmin || !user || !['approved','suspended'].includes(status) || adminMembersBulkBusy) return;
    const session = captureCommunitySession();
    if (!communitySessionIsCurrent(session)) return;
    const selected = [...adminSelectedMembers].filter(id => adminMembersById.has(id));
    if (!selected.length) {
      notifyAction('اختر عضواً واحداً على الأقل من القائمة المحمّلة.', 'error');
      return;
    }
    const targets = selected.filter(id => adminMembersById.get(id).status !== status);
    if (!targets.length) {
      notifyAction('جميع الأعضاء المحددين في هذه الحالة بالفعل.', 'info');
      return;
    }
    const statusLabel = memberStatusLabels[status] || status;
    const confirmed = await confirmAction(
      'سيتم تغيير حالة ' + targets.length + ' عضواً إلى «' + statusLabel + '». هل تريد المتابعة؟',
      'تحديث جماعي لحالة الأعضاء',
      tr('تأكيد')
    );
    if (!confirmed || !communitySessionIsCurrent(session)) return;
    adminMembersBulkBusy = true;
    const approveButton = $('tc-admin-member-bulk-approve');
    const suspendButton = $('tc-admin-member-bulk-suspend');
    const statusEl = $('tc-admin-member-bulk-status');
    if (approveButton) approveButton.disabled = true;
    if (suspendButton) suspendButton.disabled = true;
    if (statusEl) statusEl.textContent = 'جارٍ تحديث حالة ' + targets.length + ' عضواً...';
    try {
      const updated = await client.from('teacher_community_members')
        .update({status, updated_at:new Date().toISOString()})
        .in('user_id', targets).select('user_id');
      if (!communitySessionIsCurrent(session)) return;
      if (updated.error) throw updated.error;
      const changed = Array.isArray(updated.data) ? updated.data.length : 0;
      if (!changed) throw new Error('لم تتغير حالة أي عضو؛ تحقق من صلاحيات الإدارة أو أعد تحميل القائمة.');
      adminSelectedMembers.clear();
      await loadAdmin();
      if (!communitySessionIsCurrent(session)) return;
      const partial = changed < targets.length;
      if (statusEl) statusEl.textContent = partial
        ? 'تم تحديث حالة ' + changed + ' عضواً فقط من أصل ' + targets.length + '؛ قد تكون صلاحيات بعض السجلات محدودة.'
        : 'تم تحديث حالة ' + changed + ' عضواً بنجاح.';
      notifyAction(statusEl ? statusEl.textContent : (partial ? 'تم تحديث جزء من الأعضاء المحددين.' : 'تم تحديث حالة الأعضاء المحددين.'), partial ? 'error' : 'success');
    } catch (error) {
      if (communitySessionIsCurrent(session)) {
        const errorMessage = error && error.message ? error.message : 'تعذر تحديث حالة الأعضاء.';
        if (statusEl) statusEl.textContent = errorMessage;
        notifyAction(errorMessage, 'error');
      }
    } finally {
      adminMembersBulkBusy = false;
      if (communitySessionIsCurrent(session)) syncAdminMemberSelection();
    }
  }
  async function exportAdminMembers() {
    if (!isAdmin || !user) return;
    const button = $('tc-admin-members-export');
    const status = $('tc-admin-member-bulk-status');
    if (!button || button.disabled) return;
    const session = captureCommunitySession();
    button.disabled = true;
    button.textContent = 'جارٍ تجهيز الملف...';
    if (status) status.textContent = 'جارٍ جمع الأعضاء المطابقين للفلاتر الحالية...';
    try {
      const rawSearch = ($('tc-admin-member-search')?.value || '').trim();
      const search = rawSearch.replace(/[^\p{L}\p{N}\s_-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
      const rawStatus = $('tc-admin-member-status')?.value || 'all';
      const statusFilter = ['pending','approved','suspended'].includes(rawStatus) ? rawStatus : 'all';
      const rows = [];
      const pageSize = 500;
      for (let offset = 0; offset < 10000; offset += pageSize) {
        let query = client.from('teacher_community_members')
          .select('user_id,display_name,professional_title,school_name,city,region,status,created_at,is_profile_public');
        if (search) {
          const pattern = '%' + search + '%';
          query = query.or('display_name.ilike.' + pattern + ',professional_title.ilike.' + pattern + ',school_name.ilike.' + pattern + ',city.ilike.' + pattern + ',region.ilike.' + pattern);
        }
        if (statusFilter !== 'all') query = query.eq('status', statusFilter);
        const result = await query.order('created_at', {ascending:false})
          .order('user_id', {ascending:false}).range(offset, offset + pageSize - 1);
        if (!communitySessionIsCurrent(session)) return;
        if (result.error) throw result.error;
        const page = Array.isArray(result.data) ? result.data : [];
        rows.push(...page);
        if (page.length < pageSize) break;
        if (offset + pageSize >= 10000) throw new Error('تجاوزت النتائج 10000 عضو. ضيّق البحث أو اختر حالة محددة ثم أعد التصدير.');
      }
      const header = ['الاسم الكامل','الصفة المهنية','المؤسسة','المدينة','الجهة','حالة العضوية','تاريخ الانضمام','الملف المهني عام'];
      const lines = [header, ...rows.map(row => [
        row.display_name || '',
        row.professional_title || '',
        row.school_name || '',
        row.city || '',
        row.region || '',
        memberStatusLabels[row.status] || row.status || '',
        row.created_at ? dateLabel(row.created_at) : '',
        row.is_profile_public ? 'نعم' : 'لا'
      ])];
      const csv = '\uFEFF' + lines.map(line => line.map(csvCell).join(',')).join('\r\n');
      const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'teacher-community-members-' + new Date().toISOString().slice(0,10) + '.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (status) status.textContent = 'تم تجهيز ملف CSV ويحتوي على ' + rows.length + ' عضواً مطابقاً.';
    } catch (error) {
      if (communitySessionIsCurrent(session)) {
        console.error('[Teacher community member export]', error);
        if (status) status.textContent = error && error.message && error.message.startsWith('تجاوزت') ? error.message : 'تعذر تصدير قائمة الأعضاء.';
      }
    } finally {
      if (communitySessionIsCurrent(session)) {
        button.disabled = false;
        button.textContent = '⬇ تصدير الأعضاء CSV';
      }
    }
  }
  function wire() {
    function openUploadDialog() {
      if (!user) openAuth('login');
      else if (isAdmin || member?.status === 'approved') $('tc-upload-dialog').showModal();
      else notifyAction('طلب عضويتك قيد المراجعة.');
    }
    $('tc-invite-friends').addEventListener('click', inviteFriends);
    $('tc-account').addEventListener('click',()=>{if(!user){openAuth('login');return;}if(document.body.classList.contains('tc-standalone-category')){window.location.href='teacher-community.html#tc-dashboard';return;}$('tc-dashboard').scrollIntoView({behavior:'smooth'});});
    $('tc-hero-join').addEventListener('click',()=>user?$('tc-dashboard').scrollIntoView({behavior:'smooth'}):openAuth('register'));
    $('tc-auth-form').addEventListener('submit',handleAuth);
    $('tc-profile-form').addEventListener('submit',handleProfileSave);
    $('tc-directory-search').addEventListener('input',()=>renderTeacherDirectory(teacherDirectoryRows));
    document.querySelectorAll('[data-auth-view]').forEach(b=>b.addEventListener('click',()=>{authView=b.dataset.authView;openAuth(authView);}));
    $('tc-upload-open').addEventListener('click',openUploadDialog);
    $('tc-upload-form').addEventListener('submit',handleUpload);
    if ($('tc-admin-html-import-button')) $('tc-admin-html-import-button').addEventListener('click',handleAdminHtmlBatchUpload);
    if ($('tc-admin-html-reclassify-button')) $('tc-admin-html-reclassify-button').addEventListener('click',handleAdminHtmlReclassify);
    if ($('tc-admin-site-import-button')) $('tc-admin-site-import-button').addEventListener('click',handleAdminSiteResourcesImport);
    $('tc-edit-form').addEventListener('submit',handleEditResource);
    $('tc-edit-dialog').addEventListener('cancel',e=>{if(editInProgress)e.preventDefault();});
    $('tc-upload-dialog').addEventListener('cancel',e=>{if(uploadInProgress)e.preventDefault();});
    $('tc-file').addEventListener('change',updateSelectedFileHint);
    $('tc-search').addEventListener('input',()=>{$('tc-search-clear').hidden = !$('tc-search').value;updateLibraryResetVisibility();clearTimeout(librarySearchTimer);librarySearchTimer=setTimeout(()=>loadLibrary(true),300);});
    $('tc-search-clear').addEventListener('click',()=>{clearTimeout(librarySearchTimer);$('tc-search').value='';$('tc-search-clear').hidden=true;updateLibraryResetVisibility();loadLibrary(true);$('tc-search').focus();});
    $('tc-category').addEventListener('change',()=>{updateLibraryResetVisibility();clearTimeout(librarySearchTimer);loadLibrary(true);});
    const scopeNav = $('tc-resource-scope-nav');
    if (scopeNav) scopeNav.addEventListener('click', event => {
      const button = event.target.closest('[data-resource-scope]');
      if (!button) return;
      resourceScope = button.dataset.resourceScope || 'all';
      if (resourceScope === 'tc' || resourceScope === '1bac' || resourceScope === '2bac') $('tc-level').value = resourceScope;
      else if (resourceScope === 'general' || resourceScope === 'unassigned' || resourceScope === 'all') $('tc-level').value = '';
      scopeNav.querySelectorAll('[data-resource-scope]').forEach(item => {
        const active = item === button;
        item.classList.toggle('active', active);
        item.setAttribute('aria-pressed', String(active));
      });
      updateLibraryResetVisibility();
      loadLibrary(true);
    });
    const facetNav = $('tc-resource-facet-nav');
    if (facetNav) facetNav.addEventListener('click', event => {
      const streamButton = event.target.closest('[data-resource-stream]');
      const languageButton = event.target.closest('[data-resource-language]');
      if (!streamButton && !languageButton) return;
      if (streamButton) $('tc-stream').value = streamButton.dataset.resourceStream || '';
      if (languageButton) $('tc-language').value = languageButton.dataset.resourceLanguage || '';
      facetNav.querySelectorAll('[data-resource-stream]').forEach(item => {
        const active = item.dataset.resourceStream === $('tc-stream').value;
        item.classList.toggle('active', active);
        item.setAttribute('aria-pressed', String(active));
      });
      facetNav.querySelectorAll('[data-resource-language]').forEach(item => {
        const active = item.dataset.resourceLanguage === $('tc-language').value;
        item.classList.toggle('active', active);
        item.setAttribute('aria-pressed', String(active));
      });
      updateLibraryResetVisibility();
      loadLibrary(true);
    });
    $('tc-file-type').addEventListener('change',()=>{updateLibraryResetVisibility();clearTimeout(librarySearchTimer);loadLibrary(true);});
    ['tc-level','tc-stream','tc-language'].forEach(id=>$(id).addEventListener('change',()=>{
      if (id === 'tc-level' && resourceScope !== 'all') {
        resourceScope = 'all';
        document.querySelectorAll('[data-resource-scope]').forEach(item => {
          const active = item.dataset.resourceScope === 'all';
          item.classList.toggle('active', active);
          item.setAttribute('aria-pressed', String(active));
        });
      }
      if (id === 'tc-stream' || id === 'tc-language') {
        const facetNav = $('tc-resource-facet-nav');
        if (facetNav) {
          facetNav.querySelectorAll('[data-resource-stream]').forEach(item => {
            const active = item.dataset.resourceStream === $('tc-stream').value;
            item.classList.toggle('active', active);
            item.setAttribute('aria-pressed', String(active));
          });
          facetNav.querySelectorAll('[data-resource-language]').forEach(item => {
            const active = item.dataset.resourceLanguage === $('tc-language').value;
            item.classList.toggle('active', active);
            item.setAttribute('aria-pressed', String(active));
          });
        }
      }
      updateLibraryResetVisibility();clearTimeout(librarySearchTimer);loadLibrary(true);
    }));
    $('tc-school-year-filter').addEventListener('input',()=>{updateLibraryResetVisibility();clearTimeout(librarySearchTimer);librarySearchTimer=setTimeout(()=>loadLibrary(true),350);});
    $('tc-library-sort').addEventListener('change',()=>{updateLibraryResetVisibility();clearTimeout(librarySearchTimer);loadLibrary(true);});
    $('tc-library-reset').addEventListener('click',()=>{
      clearTimeout(librarySearchTimer);
      $('tc-search').value=''; $('tc-search-clear').hidden=true; $('tc-category').value=''; $('tc-file-type').value='';
      $('tc-level').value=''; $('tc-stream').value=''; $('tc-language').value=''; $('tc-school-year-filter').value=''; $('tc-library-sort').value='newest'; resourceScope='all';
      const facetNav = $('tc-resource-facet-nav');
      if (facetNav) facetNav.querySelectorAll('[data-resource-stream],[data-resource-language]').forEach(item => {
        const active = item.dataset.resourceStream === '' || item.dataset.resourceLanguage === '';
        item.classList.toggle('active', active);
        item.setAttribute('aria-pressed', String(active));
      });
      document.querySelectorAll('[data-resource-scope]').forEach(item => { const active=item.dataset.resourceScope==='all'; item.classList.toggle('active',active); item.setAttribute('aria-pressed',String(active)); });
      updateLibraryResetVisibility(); loadLibrary(true);
    });
    $('tc-resource-grid').addEventListener('click',resourceAction); $('tc-my-resources').addEventListener('click',resourceAction); $('tc-favorites-grid').addEventListener('click',resourceAction);
    $('tc-admin-members').addEventListener('click',handleAdminAction); $('tc-admin-resources').addEventListener('click',handleAdminAction);
    $('tc-admin-members')?.addEventListener('change',handleMemberSelectionChange);
    $('tc-admin-member-select-all')?.addEventListener('change',handleMemberSelectionChange);
    $('tc-admin-member-bulk-approve')?.addEventListener('click',()=>updateSelectedMemberStatus('approved'));
    $('tc-admin-member-bulk-suspend')?.addEventListener('click',()=>updateSelectedMemberStatus('suspended'));
    $('tc-admin-members-export')?.addEventListener('click',exportAdminMembers);
    $('tc-admin-member-search')?.addEventListener('input',()=>{
      clearTimeout(adminMemberSearchTimer);
      adminMemberSearchTimer=setTimeout(()=>loadAdmin(true,'members'),300);
    });
    $('tc-admin-member-status')?.addEventListener('change',()=>loadAdmin(true,'members'));
    $('tc-admin-member-reset')?.addEventListener('click',()=>{
      clearTimeout(adminMemberSearchTimer);
      $('tc-admin-member-search').value='';
      $('tc-admin-member-status').value='all';
      loadAdmin(true,'members');
    });
    $('tc-admin-resource-search').addEventListener('input',()=>{
      clearTimeout(adminResourceSearchTimer);
      adminResourceSearchTimer=setTimeout(()=>loadAdmin(true,'resources'),300);
    });
    $('tc-admin-resource-status').addEventListener('change',()=>loadAdmin(true,'resources'));
    $('tc-admin-resource-category').addEventListener('change',()=>loadAdmin(true,'resources'));
    $('tc-admin-resource-reset').addEventListener('click',()=>{
      clearTimeout(adminResourceSearchTimer);
      $('tc-admin-resource-search').value='';
      $('tc-admin-resource-status').value='all';
      $('tc-admin-resource-category').value='';
      loadAdmin(true,'resources');
    });
    $('tc-logout').addEventListener('click',async()=>{await client.auth.signOut();user=null;member=null;isAdmin=false;setSignedInUI();});
    const communityTabs = Array.from(document.querySelectorAll('.tc-dashboard-tabs [data-panel]'));
    function activateCommunityTab(tab, moveFocus) {
      if (!tab || tab.hidden) return;
      communityTabs.forEach(button => {
        const selected = button === tab;
        button.classList.toggle('active', selected);
        button.setAttribute('aria-selected', String(selected));
        button.tabIndex = selected ? 0 : -1;
      });
      ['mine','favorites','profile','directory','pending','admin'].forEach(panelName => {
        const panel = $('tc-' + panelName + '-panel');
        const selected = panelName === tab.dataset.panel;
        panel.hidden = !selected;
        panel.setAttribute('aria-hidden', String(!selected));
      });
      if (moveFocus) tab.focus();
    }
    communityTabs.forEach(tab => {
      tab.addEventListener('click', () => {
        activateCommunityTab(tab, false);
        if (tab.dataset.panel === 'directory') loadTeacherDirectory();
        if (tab.dataset.panel === 'admin' && isAdmin) { loadAdmin(); loadAdminActivity(true); }
        if (tab.dataset.panel === 'favorites') loadFavorites(true);
      });
      tab.addEventListener('keydown', event => {
        const visibleTabs = communityTabs.filter(button => !button.hidden);
        const index = visibleTabs.indexOf(tab);
        const rtl = getComputedStyle(tab.parentElement).direction === 'rtl';
        let nextIndex = null;
        if (event.key === 'ArrowRight') nextIndex = (index + (rtl ? -1 : 1) + visibleTabs.length) % visibleTabs.length;
        else if (event.key === 'ArrowLeft') nextIndex = (index + (rtl ? 1 : -1) + visibleTabs.length) % visibleTabs.length;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = visibleTabs.length - 1;
        if (nextIndex !== null) {
          event.preventDefault();
          activateCommunityTab(visibleTabs[nextIndex], true);
        }
      });
    });
    const workspaceNav = $('tc-workspace-nav');
    if (workspaceNav) workspaceNav.addEventListener('click', event => {
      const uploadButton = event.target.closest('[data-workspace-upload]');
      if (uploadButton) { openUploadDialog(); return; }
      const panelButton = event.target.closest('[data-workspace-panel]');
      if (!panelButton) return;
      const panelName = panelButton.dataset.workspacePanel;
      if (panelName === 'library') return;
      if (document.body.classList.contains('tc-standalone-category')) {
        window.location.href = 'teacher-community.html' + (panelName === 'admin' ? '#tc-admin-panel' : '#tc-dashboard');
        return;
      }
      const targetTab = communityTabs.find(button => button.dataset.panel === panelName);
      if (!targetTab || targetTab.hidden) return;
      activateCommunityTab(targetTab, false);
      if (panelName === 'directory') loadTeacherDirectory();
      if (panelName === 'favorites') loadFavorites(true);
      if (panelName === 'admin' && isAdmin) { loadAdmin(); loadAdminActivity(true); }
      $('tc-dashboard').scrollIntoView({behavior:'smooth'});
    });

    $('tc-admin-activity-more').addEventListener('click',()=>loadAdminActivity(false));
    $('tc-favorites-more').addEventListener('click',()=>loadFavorites(false));
    $('tc-library-more').addEventListener('click',()=>loadLibrary(false));
    $('tc-my-resources-more').addEventListener('click',()=>loadMyResources(false));
    $('tc-my-filter').addEventListener('change',()=>{updateMyResetVisibility();loadMyResources(true);});
    $('tc-my-sort').addEventListener('change',()=>{updateMyResetVisibility();loadMyResources(true);});
    $('tc-my-search').addEventListener('input',()=>{ $('tc-my-search-clear').hidden = !$('tc-my-search').value; updateMyResetVisibility(); clearTimeout(mySearchTimer);mySearchTimer=setTimeout(()=>loadMyResources(true),300);});
    $('tc-my-search-clear').addEventListener('click',()=>{ clearTimeout(mySearchTimer); $('tc-my-search').value=''; $('tc-my-search-clear').hidden=true; updateMyResetVisibility(); loadMyResources(true); $('tc-my-search').focus(); });
    $('tc-my-reset').addEventListener('click',()=>{clearTimeout(mySearchTimer);$('tc-my-search').value='';$('tc-my-search-clear').hidden=true;$('tc-my-filter').value='all';$('tc-my-sort').value='newest';updateMyResetVisibility();loadMyResources(true);});
    $('tc-my-export').addEventListener('click',exportMyResources);
    $('tc-admin-members-more').addEventListener('click',()=>loadAdmin(false,'members'));
    $('tc-admin-resources-more').addEventListener('click',()=>loadAdmin(false,'resources'));
    $('tc-admin-activity-export').addEventListener('click',exportAdminActivity);
    $('tc-admin-activity-refresh').addEventListener('click',()=>loadAdminActivity(true));
    $('tc-admin-activity-action').addEventListener('change',()=>loadAdminActivity(true));
    $('tc-admin-activity-from').addEventListener('change',()=>loadAdminActivity(true));
    $('tc-admin-activity-to').addEventListener('change',()=>loadAdminActivity(true));
    const scheduleActivitySearch = () => {
      clearTimeout(adminActivitySearchTimer);
      adminActivitySearchTimer=setTimeout(()=>loadAdminActivity(true),300);
    };
    $('tc-admin-activity-search').addEventListener('input',scheduleActivitySearch);
    $('tc-admin-activity-actor').addEventListener('input',scheduleActivitySearch);
    $('tc-admin-activity-reset').addEventListener('click',()=>{
      clearTimeout(adminActivitySearchTimer);
      $('tc-admin-activity-search').value='';
      $('tc-admin-activity-actor').value='';
      $('tc-admin-activity-from').value='';
      $('tc-admin-activity-to').value='';
      $('tc-admin-activity-action').value='';
      loadAdminActivity(true);
    });
  }
  async function resourceAction(e) {
    const b=e.target.closest('button'); if(!b || b.disabled)return;
    if (!b.dataset.preview && !b.dataset.download && !b.dataset.editResource && !b.dataset.delete && !b.dataset.toggleShare && !b.dataset.favorite && !b.dataset.retryMyResources && !b.dataset.publicationWithdraw && !b.dataset.publicationSubmit) return;
    b.disabled = true;
    try {
      if(b.dataset.retryMyResources) await loadMyResources(true);
      if(b.dataset.preview) await previewResource(b.dataset.preview);
      if(b.dataset.editResource) await openEditResource(b.dataset.editResource);
      if(b.dataset.download) await downloadResource(b.dataset.download);
      if(b.dataset.delete) await deleteResource(b.dataset.delete);
      if(b.dataset.toggleShare) await toggleShare(b.dataset.toggleShare);
      if(b.dataset.favorite) await toggleFavorite(b.dataset.favorite);
      if(b.dataset.publicationSubmit) {
        if (!user) throw new Error('سجّل الدخول أولاً.');
        const session = captureCommunitySession();
        const resource = await findResource(b.dataset.publicationSubmit);
        if (!communitySessionIsCurrent(session)) return;
        if (!resource) throw new Error('لم يتم العثور على المورد.');
        if (resource.owner_id !== user.id) throw new Error('لا يمكنك طلب نشر مورد أستاذ آخر.');
        const accepted = await confirmAction('أؤكد أنني أملك حق نشر هذا المورد في المكتبة العامة، وأوافق على عرضه وتنزيله للجميع بعد مراجعة الإدارة. يمكنني سحب الموافقة لاحقاً.','طلب النشر في المكتبة العامة','إرسال الطلب');
        if (!accepted || !communitySessionIsCurrent(session)) return;
        const result = await client.functions.invoke('teacher-publication', {
          body: { action: 'submit', resource_id: resource.id, consent: true }
        });
        if (!communitySessionIsCurrent(session)) return;
        if (result.error || (result.data && result.data.error)) throw result.error || new Error(result.data.error);
        const savedRequest = result.data && result.data.request ? result.data.request : {};
        publicationRequests.set(resource.id,{id:savedRequest.id,resource_id:resource.id,status:savedRequest.status || 'pending'});
        notifyAction('تم إرسال طلب النشر العام، وسيبقى المورد خاصاً بالمجتمع إلى أن توافق الإدارة.', 'success');
        await Promise.all([loadLibrary(true),loadMyResources(true),isAdmin?loadAdmin(true,'resources'):Promise.resolve(),isAdmin?loadAdminActivity(true):Promise.resolve()]);
      }
      if(b.dataset.publicationWithdraw) {
        if (!user) throw new Error('سجّل الدخول أولاً.');
        const session = captureCommunitySession();
        const resourceId = b.dataset.publicationWithdraw;
        let request = publicationRequests.get(resourceId);
        if (!request || !request.id) {
          const response = await client.from('teacher_publication_requests').select('id,resource_id,status')
            .eq('resource_id', resourceId).eq('owner_id', user.id).maybeSingle();
          if (!communitySessionIsCurrent(session)) return;
          if (response.error) throw response.error;
          request = response.data;
        }
        if (!communitySessionIsCurrent(session)) return;
        if (!request) throw new Error('لا يوجد طلب نشر عام لهذا المورد.');
        if (!['pending','approved'].includes(request.status)) throw new Error('لا يوجد طلب نشر عام نشط لهذا المورد.');
        const result = await client.functions.invoke('teacher-publication', {
          body: { action: 'withdraw', request_id: request.id }
        });
        if (!communitySessionIsCurrent(session)) return;
        if (result.error || (result.data && result.data.error)) throw result.error || new Error(result.data.error);
        publicationRequests.set(resourceId,{...request,status:'withdrawn'});
        notifyAction(request.status === 'approved' ? 'تم إيقاف نشر المورد في المكتبة العامة وسحب الموافقة.' : 'تم سحب طلب النشر العام.', 'success');
        await Promise.all([loadLibrary(true),loadMyResources(true),isAdmin?loadAdmin(true,'resources'):Promise.resolve(),isAdmin?loadAdminActivity(true):Promise.resolve()]);
      }
      if(isAdmin && (b.dataset.editResource || b.dataset.delete || b.dataset.toggleShare)) await loadAdminActivity(true);
    } catch(err) { notifyAction(err.message || 'تعذر تنفيذ العملية.', 'error'); }
    finally { if (b.isConnected) b.disabled = false; }
  }
  async function init() {
    wire();
    const requestedCategory = new URLSearchParams(window.location.search).get('category');
    const validCategory = Object.prototype.hasOwnProperty.call(categories, requestedCategory);
    if (!validCategory) {
      document.body.classList.add('tc-category-index');
    }
    if (validCategory) {
      document.body.classList.add('tc-standalone-category');
      const style = document.createElement('style');
      style.id = 'tc-standalone-category-style';
      style.textContent = `
        body.tc-standalone-category .tc-header nav,
        body.tc-standalone-category #tc-invite-friends,
        body.tc-standalone-category .tc-hero,
        body.tc-standalone-category .tc-benefits,
        body.tc-standalone-category .tc-category-hub,
        body.tc-standalone-category #contribute,
        body.tc-standalone-category #tc-dashboard,
        body.tc-standalone-category .tc-admin-activity-section,
        body.tc-standalone-category footer { display:none !important; }
        body.tc-standalone-category .tc-header { position:relative; }
        body.tc-standalone-category #library { padding-top:24px; min-height:calc(100vh - 90px); }
        body.tc-standalone-category main { padding-bottom:32px; }
      `;
      document.head.appendChild(style);
      const back = document.createElement('a');
      back.href = 'teacher-community.html#resource-categories';
      back.textContent = '← العودة إلى تصنيفات مجتمع الأساتذة';
      back.className = 'tc-category-back-link';
      back.style.cssText = 'display:inline-flex;margin:0 0 16px;padding:11px 15px;border-radius:11px;background:#176b54;color:#fff;text-decoration:none;font-weight:800';
      const library = document.getElementById('library');
      if (library) library.insertBefore(back, library.firstChild);
    }
    if (requestedCategory === 'training') mountTrainingDomains();
    const categorySelect = $('tc-category');
    if (requestedCategory && categorySelect && Array.from(categorySelect.options).some(option => option.value === requestedCategory)) categorySelect.value = requestedCategory;
    if (!config || !config.url || !config.publishableKey || !window.supabase || !window.supabase.createClient) {
      $('tc-library-state').textContent='إعداد الاتصال غير متاح. تحقق من تحميل إعداد Supabase.';
      return;
    }
    // This portal connects to its own Supabase project, separate from student and legacy teacher accounts.
    // Its independent Auth project permits the same email address to register a distinct community account.
    client=window.supabase.createClient(config.url,config.publishableKey,{auth:{
      storageKey:'gosvt_teacher_community_auth_v1',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true
    }});
    window.GoSVTTeacherSupabase = client;
    if(window.GOSVTAuthRecovery)window.GOSVTAuthRecovery.attach({client,formId:'tc-auth-form',emailId:'tc-email',messageId:'tc-auth-message',forgotId:'tc-forgot-password',redirectTo:()=>location.origin+location.pathname});
    client.auth.onAuthStateChange((event,session)=>{
      if(event==='SIGNED_OUT'){
        sessionGeneration++;
        user=null;member=null;isAdmin=false;authorizationKey=null;
        clearCommunityView();setSignedInUI();
        window.location.reload();
        return;
      }
      if(event==='SIGNED_IN' || event==='TOKEN_REFRESHED') setTimeout(()=>refreshSession().catch(err=>console.warn('[Teacher community]',err)),0);
    });
    try { await refreshSession(); } catch(err) { console.error('[Teacher community]',err); $('tc-library-state').textContent='تعذر التحقق من الحساب. أعد تحميل الصفحة.'; }
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init); else init();
})();