(function () {
  'use strict';

  const client = window.supabaseClient;
  const $ = id => document.getElementById(id);
  const tr = {
    ar: {
      loading:'جارٍ تحميل مركز القيادة…', noSession:'لم يتم العثور على جلسة دخول.',
      denied:'لا تملك صلاحية الوصول إلى مركز القيادة.', loadError:'تعذر تحميل بيانات الصلاحيات.',
      owner:'مالك المنصة', manager:'مدير مفوض', managersLoad:'تعذر تحميل قائمة المديرين.',
      noManagers:'لا يوجد مديرون مفوضون بعد.', active:'نشط', revoked:'مسحوب',
      grantSuccess:'تم حفظ التفويض بنجاح.', revokeSuccess:'تم سحب التفويض.',
      choosePermission:'اختر صلاحية واحدة على الأقل.', grantFailed:'تعذر حفظ التفويض.',
      reasonRequired:'يرجى إدخال سبب إداري واضح.', reviewFailed:'تعذرت مراجعة المحادثة.',
      reviewSuccess:'تم تسجيل المراجعة. الرسائل المعروضة محدودة بآخر 200 رسالة.',
      noMessages:'لا توجد رسائل في هذه المحادثة.', auditFailed:'تعذر تحميل سجل التدقيق.',
      noAudit:'لا توجد سجلات بعد.', notConfigured:'خدمة قاعدة البيانات غير متاحة.',
      permissions:'الصلاحيات', grantedAt:'تاريخ التفويض', action:'الإجراء',
      target:'العنصر المستهدف', reason:'السبب', date:'التاريخ', actor:'المنفذ',
      sender:'المرسل', message:'الرسالة', conversation:'المحادثة', review:'مراجعة',
      direct:'فردية', group:'جماعية', unnamed:'غير محدد', readOnly:'قراءة فقط',
      cancel:'إلغاء', revoke:'سحب الصلاحية', revokedTag:'مسحوب', auditTitle:'سجل التدقيق',
      noPermission:'لا توجد صلاحية لهذا القسم.', managerUpdated:'تم تحديث صلاحيات المدير.',
      permissionAudit:'قراءة سجل التدقيق', permissionChat:'مراجعة المحادثات', permissionOverview:'عرض الإحصائيات الإجمالية', overviewFailed:'تعذر تحميل الإحصائيات الإجمالية.', permissionSchools:'الاطلاع على المؤسسات المدرسية', permissionManageSchools:'تفعيل المؤسسات وتعليقها', permissionCommunications:'إرسال الإعلانات الرسمية', schoolsLoad:'تعذر تحميل المؤسسات المدرسية.', noSchools:'لا توجد مؤسسات مطابقة.', schoolSearch:'اسم المؤسسة أو رمزها', schoolPage:'صفحة', schoolOf:'من', schoolStatus:'الحالة', schoolCreated:'تاريخ الإنشاء', schoolClasses:'الأقسام', schoolMembers:'الانخراطات', schoolHomework:'الواجبات', schoolActive:'نشطة', schoolDetails:'التفاصيل', schoolDescription:'نبذة', schoolTimezone:'المنطقة الزمنية', schoolClassesActive:'الأقسام النشطة', schoolClassesPaused:'الأقسام المتوقفة مؤقتاً', schoolClassesArchived:'الأقسام المؤرشفة', schoolMembersActive:'انخراطات نشطة', schoolMembersInvited:'دعوات معلقة', schoolMembersSuspended:'انخراطات موقوفة', schoolMembersLeft:'منسحبون', schoolStudents:'انخراطات التلاميذ النشطة', schoolTeachers:'انخراطات الأساتذة النشطة', schoolGuardians:'انخراطات أولياء الأمور النشطة', schoolHomeworkPublished:'واجبات منشورة', schoolSubmissions:'التسليمات', schoolSubmissionsGraded:'تسليمات مصححة', schoolAssessments:'التقويمات', schoolAssessmentsPublished:'تقويمات منشورة', schoolAttendance:'سجلات الحضور', schoolDetailFailed:'تعذر تحميل تفاصيل المؤسسة.', schoolStatusDraft:'مسودة', schoolStatusSuspended:'موقوفة', schoolStatusArchived:'مؤرشفة', schoolSuspend:'تعليق المؤسسة', schoolActivate:'تفعيل المؤسسة', schoolConfirmSuspend:'هل تؤكد تعليق هذه المؤسسة؟ سيُمنع الوصول الدراسي العادي.', schoolConfirmActivate:'هل تؤكد تفعيل هذه المؤسسة؟', schoolStatusReason:'أدخل سبباً إدارياً موثقاً (20 حرفاً على الأقل):', schoolStatusSuccessSuspend:'تم تعليق المؤسسة وتسجيل العملية في سجل التدقيق.', schoolStatusSuccessActivate:'تم تفعيل المؤسسة وتسجيل العملية في سجل التدقيق.', schoolStatusFailed:'تعذر تغيير حالة المؤسسة.', primarySchoolProtected:'لا يمكن للمدير المفوض تعليق المؤسسة الرئيسية للمنصة.', statusTransitionInvalid:'انتقال الحالة غير مسموح. المؤسسة المؤرشفة لا يمكن استعادتها بهذه العملية.', manageRequiresRead:'صلاحية التحكم بالمؤسسات تتطلب صلاحية الاطلاع عليها.', announcementPublishTitle:'نشر الإعلان الرسمي', announcementPublish:'نشر الإعلان', announcementConfirm:'هل تؤكد نشر الإعلان للفئات المختارة؟ لا يمكن التراجع عن إرسال التنبيهات.', announcementNoAudience:'اختر فئة واحدة على الأقل.', announcementReasonRequired:'أدخل سبب النشر (20 حرفاً على الأقل).', announcementSuccess:'تم نشر الإعلان وإرسال التنبيهات إلى {count} مستفيد.', announcementFailed:'تعذر نشر الإعلان.', announcementNoRecipients:'لا يوجد مستفيدون نشطون ضمن الفئات المختارة.', announcementTooLarge:'عدد المستفيدين يتجاوز الحد الآمن البالغ 5000.', announcementContentInvalid:'تحقق من العناوين والنصوص باللغات الثلاث.', announcementAudienceInvalid:'الفئات المستهدفة غير صالحة.', announcementUnauthorized:'لا تملك صلاحية إرسال الإعلانات الرسمية.', announcementArchiveTitle:'عنوان الإعلان', announcementArchiveAudience:'الفئات', announcementArchiveRecipients:'المستلمون', announcementArchiveRead:'قرأوا', announcementArchiveUnread:'لم يقرؤوا', announcementArchiveDate:'تاريخ النشر', announcementArchivePage:'صفحة', announcementArchiveOf:'من', announcementArchiveEmpty:'لا توجد إعلانات منشورة بعد.', announcementArchiveFailed:'تعذر تحميل أرشيف الإعلانات.', audienceStudents:'التلاميذ', audienceTeachers:'الأساتذة', audienceGuardians:'أولياء الأمور', audienceSchoolManagement:'إدارة المؤسسات', revokePrompt:'سبب سحب التفويض:', reviewDisabled:'مراجعة محتوى المحادثات غير مفعلة بعد نشر سياسة الخصوصية.'
    },
    fr: {
      loading:'Chargement du centre de pilotage…', noSession:'Aucune session de connexion trouvée.',
      denied:'Vous n’êtes pas autorisé à accéder au centre de pilotage.', loadError:'Impossible de charger les autorisations.',
      owner:'Propriétaire de la plateforme', manager:'Responsable délégué', managersLoad:'Impossible de charger la liste des responsables.',
      noManagers:'Aucun responsable délégué pour le moment.', active:'Actif', revoked:'Révoqué',
      grantSuccess:'Délégation enregistrée.', revokeSuccess:'Autorisation révoquée.',
      choosePermission:'Sélectionnez au moins une autorisation.', grantFailed:'Impossible d’enregistrer la délégation.',
      reasonRequired:'Veuillez saisir un motif administratif précis.', reviewFailed:'Impossible d’examiner la conversation.',
      reviewSuccess:'Examen journalisé. Les messages affichés sont limités aux 200 plus récents.',
      noMessages:'Aucun message dans cette conversation.', auditFailed:'Impossible de charger le journal d’audit.',
      noAudit:'Aucune entrée pour le moment.', notConfigured:'Service de base de données indisponible.',
      permissions:'Autorisations', grantedAt:'Date de délégation', action:'Action',
      target:'Élément cible', reason:'Motif', date:'Date', actor:'Auteur',
      sender:'Expéditeur', message:'Message', conversation:'Conversation', review:'Examen',
      direct:'Individuelle', group:'Groupe', unnamed:'Non défini', readOnly:'Lecture seule',
      cancel:'Annuler', revoke:'Révoquer', revokedTag:'Révoqué', auditTitle:'Journal d’audit',
      noPermission:'Aucune autorisation pour cette section.', managerUpdated:'Autorisations mises à jour.',
      permissionAudit:'Consulter le journal d’audit', permissionChat:'Examiner les conversations', permissionOverview:'Consulter les statistiques agrégées', overviewFailed:'Impossible de charger les statistiques agrégées.', permissionSchools:'Consulter les établissements scolaires', permissionManageSchools:'Activer ou suspendre les établissements', permissionCommunications:'Envoyer des annonces officielles', schoolsLoad:'Impossible de charger les établissements.', noSchools:'Aucun établissement correspondant.', schoolSearch:'Nom ou code de l’établissement', schoolPage:'Page', schoolOf:'sur', schoolStatus:'Statut', schoolCreated:'Créé le', schoolClasses:'Classes', schoolMembers:'Adhésions', schoolHomework:'Devoirs', schoolActive:'Active', schoolDetails:'Détails', schoolDescription:'Description', schoolTimezone:'Fuseau horaire', schoolClassesActive:'Classes actives', schoolClassesPaused:'Classes en pause', schoolClassesArchived:'Classes archivées', schoolMembersActive:'Adhésions actives', schoolMembersInvited:'Invitations en attente', schoolMembersSuspended:'Adhésions suspendues', schoolMembersLeft:'Départs', schoolStudents:'Adhésions actives des élèves', schoolTeachers:'Adhésions actives des enseignants', schoolGuardians:'Adhésions actives des parents', schoolHomeworkPublished:'Devoirs publiés', schoolSubmissions:'Remises', schoolSubmissionsGraded:'Remises corrigées', schoolAssessments:'Évaluations', schoolAssessmentsPublished:'Évaluations publiées', schoolAttendance:'Présences', schoolDetailFailed:'Impossible de charger les détails de l’établissement.', schoolStatusDraft:'Brouillon', schoolStatusSuspended:'Suspendu', schoolStatusArchived:'Archivé', schoolSuspend:'Suspendre l’établissement', schoolActivate:'Activer l’établissement', schoolConfirmSuspend:'Confirmez-vous la suspension de cet établissement ? L’accès scolaire normal sera bloqué.', schoolConfirmActivate:'Confirmez-vous l’activation de cet établissement ?', schoolStatusReason:'Saisissez un motif administratif documenté (20 caractères minimum) :', schoolStatusSuccessSuspend:'Établissement suspendu et opération inscrite au journal d’audit.', schoolStatusSuccessActivate:'Établissement activé et opération inscrite au journal d’audit.', schoolStatusFailed:'Impossible de modifier le statut de l’établissement.', primarySchoolProtected:'Un responsable délégué ne peut pas suspendre l’établissement principal de la plateforme.', statusTransitionInvalid:'Transition de statut non autorisée. Un établissement archivé ne peut pas être restauré par cette opération.', manageRequiresRead:'La gestion des établissements exige également le droit de consultation.', announcementPublishTitle:'Publier l’annonce officielle', announcementPublish:'Publier l’annonce', announcementConfirm:'Confirmez-vous la publication vers les publics sélectionnés ? L’envoi ne peut pas être annulé.', announcementNoAudience:'Sélectionnez au moins un public.', announcementReasonRequired:'Saisissez un motif de publication (20 caractères minimum).', announcementSuccess:'Annonce publiée et notifications envoyées à {count} destinataires.', announcementFailed:'Impossible de publier l’annonce.', announcementNoRecipients:'Aucun destinataire actif dans les catégories sélectionnées.', announcementTooLarge:'Le nombre de destinataires dépasse la limite de sécurité de 5000.', announcementContentInvalid:'Vérifiez les titres et les textes dans les trois langues.', announcementAudienceInvalid:'Les publics sélectionnés ne sont pas valides.', announcementUnauthorized:'Vous ne disposez pas du droit d’envoyer des annonces officielles.', announcementArchiveTitle:'Titre de l’annonce', announcementArchiveAudience:'Publics', announcementArchiveRecipients:'Destinataires', announcementArchiveRead:'Lues', announcementArchiveUnread:'Non lues', announcementArchiveDate:'Date de publication', announcementArchivePage:'Page', announcementArchiveOf:'sur', announcementArchiveEmpty:'Aucune annonce publiée pour le moment.', announcementArchiveFailed:'Impossible de charger les archives des annonces.', audienceStudents:'Élèves', audienceTeachers:'Enseignants', audienceGuardians:'Parents', audienceSchoolManagement:'Directions', revokePrompt:'Motif de révocation :', reviewDisabled:'L’examen des conversations n’est pas encore activé après publication de la politique de confidentialité.'
    },
    en: {
      loading:'Loading command centre…', noSession:'No signed-in session was found.',
      denied:'You are not authorized to access the command centre.', loadError:'Could not load permissions.',
      owner:'Platform owner', manager:'Delegated manager', managersLoad:'Could not load the manager list.',
      noManagers:'No delegated managers yet.', active:'Active', revoked:'Revoked',
      grantSuccess:'Delegation saved successfully.', revokeSuccess:'Permission revoked.',
      choosePermission:'Select at least one permission.', grantFailed:'Could not save delegation.',
      reasonRequired:'Enter a clear administrative reason.', reviewFailed:'Could not review the conversation.',
      reviewSuccess:'Review recorded. Display is limited to the latest 200 messages.',
      noMessages:'No messages in this conversation.', auditFailed:'Could not load the audit log.',
      noAudit:'No audit entries yet.', notConfigured:'Database service is unavailable.',
      permissions:'Permissions', grantedAt:'Granted', action:'Action',
      target:'Target', reason:'Reason', date:'Date', actor:'Actor',
      sender:'Sender', message:'Message', conversation:'Conversation', review:'Review',
      direct:'Direct', group:'Group', unnamed:'Unknown', readOnly:'Read only',
      cancel:'Cancel', revoke:'Revoke access', revokedTag:'Revoked', auditTitle:'Audit log',
      noPermission:'No permission for this section.', managerUpdated:'Manager permissions updated.',
      permissionAudit:'Read audit log', permissionChat:'Review conversations', permissionOverview:'View aggregate statistics', overviewFailed:'Could not load aggregate statistics.', permissionSchools:'View school institutions', permissionManageSchools:'Activate or suspend institutions', permissionCommunications:'Send official announcements', schoolsLoad:'Could not load school institutions.', noSchools:'No matching institutions.', schoolSearch:'Institution name or code', schoolPage:'Page', schoolOf:'of', schoolStatus:'Status', schoolCreated:'Created', schoolClasses:'Classes', schoolMembers:'Memberships', schoolHomework:'Homework', schoolActive:'Active', schoolDetails:'Details', schoolDescription:'Description', schoolTimezone:'Time zone', schoolClassesActive:'Active classes', schoolClassesPaused:'Paused classes', schoolClassesArchived:'Archived classes', schoolMembersActive:'Active memberships', schoolMembersInvited:'Pending invitations', schoolMembersSuspended:'Suspended memberships', schoolMembersLeft:'Departures', schoolStudents:'Active student memberships', schoolTeachers:'Active teacher memberships', schoolGuardians:'Active guardian memberships', schoolHomeworkPublished:'Published homework', schoolSubmissions:'Submissions', schoolSubmissionsGraded:'Graded submissions', schoolAssessments:'Assessments', schoolAssessmentsPublished:'Published assessments', schoolAttendance:'Attendance records', schoolDetailFailed:'Could not load institution details.', schoolStatusDraft:'Draft', schoolStatusSuspended:'Suspended', schoolStatusArchived:'Archived', schoolSuspend:'Suspend institution', schoolActivate:'Activate institution', schoolConfirmSuspend:'Confirm suspension of this institution? Normal school access will be blocked.', schoolConfirmActivate:'Confirm activation of this institution?', schoolStatusReason:'Enter a documented administrative reason (at least 20 characters):', schoolStatusSuccessSuspend:'Institution suspended and action recorded in the audit log.', schoolStatusSuccessActivate:'Institution activated and action recorded in the audit log.', schoolStatusFailed:'Could not change institution status.', primarySchoolProtected:'A delegated manager cannot suspend the platform’s primary institution.', statusTransitionInvalid:'Status transition is not allowed. Archived institutions cannot be restored through this action.', manageRequiresRead:'Institution management also requires institution read access.', announcementPublishTitle:'Publish official announcement', announcementPublish:'Publish announcement', announcementConfirm:'Publish this announcement to the selected audiences? Notification delivery cannot be undone.', announcementNoAudience:'Select at least one audience.', announcementReasonRequired:'Enter a publication reason (at least 20 characters).', announcementSuccess:'Announcement published and notifications sent to {count} recipients.', announcementFailed:'Could not publish the announcement.', announcementNoRecipients:'No active recipients were found in the selected audiences.', announcementTooLarge:'The recipient count exceeds the 5,000-recipient safety limit.', announcementContentInvalid:'Check the titles and message text in all three languages.', announcementAudienceInvalid:'The selected audiences are invalid.', announcementUnauthorized:'You do not have permission to send official announcements.', announcementArchiveTitle:'Announcement title', announcementArchiveAudience:'Audiences', announcementArchiveRecipients:'Recipients', announcementArchiveRead:'Read', announcementArchiveUnread:'Unread', announcementArchiveDate:'Published', announcementArchivePage:'Page', announcementArchiveOf:'of', announcementArchiveEmpty:'No announcements have been published yet.', announcementArchiveFailed:'Could not load the announcement archive.', audienceStudents:'Students', audienceTeachers:'Teachers', audienceGuardians:'Guardians', audienceSchoolManagement:'School management', revokePrompt:'Reason for revocation:', reviewDisabled:'Conversation review is not enabled yet; the privacy notice rollout is still pending.'
    }
  };
  let lang = 'ar';
  let sessionUser = null;
  let permissions = [];
  let isOwner = false;
  let busy = false;
  let schoolOffset = 0;
  let schoolTotal = 0;
  let selectedSchoolId = null;
  const schoolPageSize = 50;
  let announcementArchiveOffset = 0;
  let announcementArchiveTotal = 0;
  const announcementArchivePageSize = 20;

  function language() {
    const current = window.GOSVTLanguage && window.GOSVTLanguage.get();
    return Object.prototype.hasOwnProperty.call(tr, current) ? current : lang;
  }
  function t(key) { return (tr[language()] || tr.ar)[key] || tr.ar[key] || key; }
  function friendlyError(error, fallback) {
    const code = String(error?.message || error || '');
    const known = {
      chat_review_policy_not_enabled: t('reviewDisabled'),
      chat_review_not_authorized: t('denied'),
      conversation_review_reason_required: t('reasonRequired'),
      administrative_reason_required: t('reasonRequired'),
      owner_only: t('denied'),
      invalid_manager_target: t('grantFailed'),
      invalid_manager_permissions: t('manageRequiresRead'),
      platform_communications_not_authorized: t('announcementUnauthorized'),
      platform_announcement_content_invalid: t('announcementContentInvalid'),
      platform_announcement_audience_invalid: t('announcementAudienceInvalid'),
      platform_announcement_no_recipients: t('announcementNoRecipients'),
      platform_announcement_audience_too_large: t('announcementTooLarge'),
      platform_school_manage_not_authorized: t('denied'),
      platform_primary_school_protected: t('primarySchoolProtected'),
      platform_school_status_transition_invalid: t('statusTransitionInvalid'),
      platform_school_status_unchanged: t('statusTransitionInvalid'),
      platform_school_not_found: t('schoolDetailFailed'),
      conversation_not_found: t('reviewFailed')
    };
    return known[code] || (code.length < 120 ? code : fallback);
  }

  function setStatus(id, text, kind) {
    const node = $(id);
    if (!node) return;
    node.textContent = text || '';
    node.className = 'pm-status' + (kind ? ' ' + kind : '');
  }
  function node(tag, text, className) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = String(text);
    if (className) el.className = className;
    return el;
  }
  function emptyState(target, text) {
    target.replaceChildren(node('div', text, 'pm-empty'));
  }
  function formatDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat(language() === 'ar' ? 'ar-MA' : language() === 'fr' ? 'fr-FR' : 'en-GB', {
      dateStyle: 'medium', timeStyle: 'short'
    }).format(date);
  }
  function permissionNames(list) {
    return (Array.isArray(list) ? list : []).map(value => value === 'audit.read' ? t('permissionAudit') :
      value === 'chat.review' ? t('permissionChat') : value === 'platform.overview' ? t('permissionOverview') : value === 'schools.read' ? t('permissionSchools') : value === 'schools.manage' ? t('permissionManageSchools') : value === 'communications.send' ? t('permissionCommunications') : value).join(' · ') || '—';
  }
  function canReadSchools() { return isOwner || permissions.includes('schools.read') || permissions.includes('schools.manage'); }

  function show(section) {
    ['pm-login','pm-denied','pm-app'].forEach(id => $(id).classList.toggle('pm-hidden', id !== section));
  }
  function setBusy(value) {
    busy = value;
    $('pm-refresh').disabled = value;
    document.querySelectorAll('#pm-app button[type="submit"]').forEach(button => { button.disabled = value; });
  }

  async function rpc(name, args) {
    if (!client || typeof client.rpc !== 'function') throw new Error(t('notConfigured'));
    const result = await client.rpc(name, args || {});
    if (result.error) throw result.error;
    return result.data;
  }

  async function loadOverview() {
    const target = $('pm-overview-status');
    setStatus('pm-overview-status', '', '');
    try {
      const data = await rpc('gosvt_platform_overview');
      const locale = language() === 'ar' ? 'ar-MA' : language() === 'fr' ? 'fr-FR' : 'en-GB';
      const metrics = {
        'pm-stat-profiles': data.profiles_total,
        'pm-stat-students': data.students_total,
        'pm-stat-teachers': data.teachers_total,
        'pm-stat-schools': data.schools_total,
        'pm-stat-classes': data.classes_total,
        'pm-stat-memberships': data.memberships_total,
        'pm-stat-homework': data.homework_total,
        'pm-stat-published': data.homework_published,
        'pm-stat-submissions': data.submissions_total,
        'pm-stat-assessments': data.assessments_total,
        'pm-stat-attendance': data.attendance_records_total,
        'pm-stat-guardians': data.guardian_links_total
      };
      Object.entries(metrics).forEach(([id, value]) => {
        $(id).textContent = Number.isFinite(Number(value))
          ? new Intl.NumberFormat(locale).format(Number(value)) : '—';
      });
    } catch (error) {
      setStatus('pm-overview-status', friendlyError(error, t('overviewFailed')), 'error');
    }
  }

  async function loadSchools(offset = 0) {
    const target = $('pm-schools-list');
    $('pm-schools-search').placeholder = t('schoolSearch');
    $('pm-schools-search').setAttribute('aria-label', t('schoolSearch'));
    schoolOffset = Math.max(0, Number(offset) || 0);
    target.replaceChildren(node('div', t('loading'), 'pm-empty'));
    setStatus('pm-schools-status', '', '');
    try {
      const rows = await rpc('gosvt_platform_list_schools', {
        p_search: $('pm-schools-search').value.trim() || null,
        p_limit: schoolPageSize,
        p_offset: schoolOffset
      });
      if (!Array.isArray(rows) || !rows.length) {
        schoolTotal = 0;
        emptyState(target, t('noSchools'));
      } else {
        schoolTotal = Number(rows[0].total_count) || 0;
        rows.forEach(row => {
          const item = node('article', null, 'pm-item');
          const details = node('div');
          details.append(node('strong', row.school_name || row.school_slug || row.school_id));
          details.append(node('small', row.school_slug || row.school_id));
          details.append(node('small', t('schoolStatus') + ': ' + schoolStatusLabel(row.school_status)));
          details.append(node('small', t('schoolCreated') + ': ' + formatDate(row.school_created_at)));
          details.append(node('small', t('schoolClasses') + ': ' + Number(row.classes_count || 0).toLocaleString()));
          details.append(node('small', t('schoolMembers') + ': ' + Number(row.memberships_count || 0).toLocaleString()));
          details.append(node('small', t('schoolHomework') + ': ' + Number(row.homework_count || 0).toLocaleString()));
          item.append(details);
          const actions = node('div', null, 'pm-actions');
          const detailButton = node('button', t('schoolDetails'), 'pm-btn secondary');
          detailButton.type = 'button';
          detailButton.addEventListener('click', () => loadSchoolDetails(row.school_id));
          actions.append(detailButton);
          item.append(actions);
          target.append(item);
        });
      }
      const currentPage = schoolTotal ? Math.floor(schoolOffset / schoolPageSize) + 1 : 0;
      const totalPages = Math.ceil(schoolTotal / schoolPageSize);
      $('pm-schools-page').textContent = currentPage ? t('schoolPage') + ' ' + currentPage + ' ' + t('schoolOf') + ' ' + totalPages : '—';
      $('pm-schools-prev').disabled = schoolOffset <= 0;
      $('pm-schools-next').disabled = schoolOffset + schoolPageSize >= schoolTotal;
    } catch (error) {
      schoolTotal = 0;
      emptyState(target, t('schoolsLoad'));
      setStatus('pm-schools-status', friendlyError(error, t('schoolsLoad')), 'error');
      $('pm-schools-page').textContent = '—';
      $('pm-schools-prev').disabled = true;
      $('pm-schools-next').disabled = true;
    }
  }


  function addDetailGroup(target, title, pairs) {
    const group = node('section', null, 'pm-item');
    const content = node('div');
    content.append(node('strong', title));
    pairs.forEach(([label, value]) => {
      content.append(node('small', label + ': ' + (Number.isFinite(Number(value)) ? Number(value).toLocaleString() : value || '—')));
    });
    group.append(content);
    target.append(group);
  }

  function schoolStatusLabel(status) {
    return ({
      active: t('schoolActive'), draft: t('schoolStatusDraft'),
      suspended: t('schoolStatusSuspended'), archived: t('schoolStatusArchived')
    })[status] || status || '—';
  }

  async function loadSchoolDetails(id) {
    selectedSchoolId = id;
    const card = $('pm-school-detail');
    const target = $('pm-school-detail-content');
    card.classList.remove('pm-hidden');
    target.replaceChildren(node('div', t('loading'), 'pm-empty'));
    setStatus('pm-school-detail-status', '', '');
    try {
      const rows = await rpc('gosvt_platform_school_detail', { p_school_id: id });
      const data = Array.isArray(rows) ? rows[0] : rows;
      if (!data) throw new Error('school_not_found');
      const locale = language() === 'ar' ? 'ar-MA' : language() === 'fr' ? 'fr-FR' : 'en-GB';
      const number = value => new Intl.NumberFormat(locale).format(Number(value || 0));
      const heading = node('div', null, 'pm-item');
      const intro = node('div');
      intro.append(node('strong', data.school_name || data.school_slug));
      intro.append(node('small', data.school_slug || data.school_id));
      intro.append(node('small', t('schoolStatus') + ': ' + schoolStatusLabel(data.school_status)));
      intro.append(node('small', t('schoolCreated') + ': ' + formatDate(data.school_created_at)));
      intro.append(node('small', t('schoolTimezone') + ': ' + (data.school_timezone || '—')));
      heading.append(intro);
      target.replaceChildren(heading);
      appendSchoolStatusActions(target, data);
      addDetailGroup(target, t('schoolClasses'), [
        [t('schoolClasses'), number(data.classes_total)],
        [t('schoolClassesActive'), number(data.classes_active)],
        [t('schoolClassesPaused'), number(data.classes_paused)],
        [t('schoolClassesArchived'), number(data.classes_archived)]
      ]);
      addDetailGroup(target, t('schoolMembers'), [
        [t('schoolMembers'), number(data.memberships_total)],
        [t('schoolMembersActive'), number(data.memberships_active)],
        [t('schoolMembersInvited'), number(data.memberships_invited)],
        [t('schoolMembersSuspended'), number(data.memberships_suspended)],
        [t('schoolMembersLeft'), number(data.memberships_left)],
        [t('schoolStudents'), number(data.students_total)],
        [t('schoolTeachers'), number(data.teachers_total)],
        [t('schoolGuardians'), number(data.guardians_total)]
      ]);
      addDetailGroup(target, t('schoolHomework'), [
        [t('schoolHomework'), number(data.homework_total)],
        [t('schoolHomeworkPublished'), number(data.homework_published)],
        [t('schoolSubmissions'), number(data.submissions_total)],
        [t('schoolSubmissionsGraded'), number(data.submissions_graded)]
      ]);
      addDetailGroup(target, t('schoolAssessments'), [
        [t('schoolAssessments'), number(data.assessments_total)],
        [t('schoolAssessmentsPublished'), number(data.assessments_published)],
        [t('schoolAttendance'), number(data.attendance_total)]
      ]);
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (error) {
      emptyState(target, t('schoolDetailFailed'));
      setStatus('pm-school-detail-status', friendlyError(error, t('schoolDetailFailed')), 'error');
    }
  }


  function appendSchoolStatusActions(target, data) {
    if (!canReadSchools() || !(isOwner || permissions.includes('schools.manage'))) return;
    let nextStatus = null;
    let label = '';
    if (data.school_status === 'active') {
      nextStatus = 'suspended';
      label = t('schoolSuspend');
    } else if (data.school_status === 'draft' || data.school_status === 'suspended') {
      nextStatus = 'active';
      label = t('schoolActivate');
    }
    if (!nextStatus) return;
    const actions = node('div', null, 'pm-actions');
    const button = node('button', label, nextStatus === 'suspended' ? 'pm-btn danger' : 'pm-btn');
    button.type = 'button';
    if (nextStatus === 'suspended' && data.school_slug === 'go-svt-maroc' && !isOwner) {
      button.disabled = true;
      button.title = t('primarySchoolProtected');
    }
    button.addEventListener('click', () => changeSchoolStatus(data, nextStatus, button));
    actions.append(button);
    target.append(actions);
  }

  async function changeSchoolStatus(data, nextStatus, button) {
    if (busy || !data || !(isOwner || permissions.includes('schools.manage'))) return;
    const confirmation = nextStatus === 'suspended' ? t('schoolConfirmSuspend') : t('schoolConfirmActivate');
    const actionLabel = nextStatus === 'suspended' ? t('schoolSuspend') : t('schoolActivate');
    const reason = await window.GOSVTAuditDialog.open({
      title: actionLabel,
      message: confirmation,
      label: t('schoolStatusReason'),
      confirmLabel: actionLabel,
      cancelLabel: t('cancel'),
      minLength: 20,
      maxLength: 1000,
      errorMessage: t('reasonRequired')
    });
    if (reason === null) return;
    if (!reason || reason.trim().length < 20) {
      setStatus('pm-school-detail-status', t('reasonRequired'), 'error');
      return;
    }
    button.disabled = true;
    setBusy(true);
    try {
      await rpc('gosvt_platform_set_school_status', {
        p_school_id: data.school_id,
        p_status: nextStatus,
        p_reason: reason.trim()
      });
      await loadSchoolDetails(data.school_id);
      await loadSchools(schoolOffset);
      if (isOwner || permissions.includes('audit.read')) await loadAudit();
      setStatus('pm-school-detail-status', nextStatus === 'suspended' ? t('schoolStatusSuccessSuspend') : t('schoolStatusSuccessActivate'), 'success');
    } catch (error) {
      setStatus('pm-school-detail-status', friendlyError(error, t('schoolStatusFailed')), 'error');
      button.disabled = false;
    } finally { setBusy(false); }
  }

  async function loadManagers() {
    const target = $('pm-managers-list');
    target.replaceChildren();
    try {
      const rows = await rpc('gosvt_platform_list_managers');
      if (!Array.isArray(rows) || !rows.length) return emptyState(target, t('noManagers'));
      rows.forEach(row => {
        const item = node('article', null, 'pm-item');
        const details = node('div');
        details.append(node('strong', row.display_name || row.user_id));
        details.append(node('small', row.user_id));
        details.append(node('small', permissionNames(row.permissions)));
        details.append(node('small', t('grantedAt') + ': ' + formatDate(row.granted_at)));
        details.append(node('small', row.is_active ? t('active') : t('revoked')));
        item.append(details);
        if (row.is_active) {
          const revoke = node('button', t('revoke'), 'pm-btn danger');
          revoke.type = 'button';
          revoke.addEventListener('click', () => revokeManager(row.user_id));
          item.append(revoke);
        }
        target.append(item);
      });
    } catch (error) {
      emptyState(target, t('managersLoad'));
    }
  }

  async function revokeManager(userId) {
    if (busy) return;
    const reason = await window.GOSVTAuditDialog.open({
      title: t('revoke'),
      message: t('revokePrompt'),
      label: t('reason'),
      confirmLabel: t('revoke'),
      cancelLabel: t('cancel'),
      minLength: 10,
      maxLength: 1000,
      errorMessage: t('reasonRequired')
    });
    if (reason === null) return;
    if (!reason || reason.trim().length < 10) {
      setStatus('pm-grant-status', t('reasonRequired'), 'error');
      return;
    }
    setBusy(true);
    try {
      await rpc('gosvt_platform_set_manager', {
        p_user_id: userId, p_permissions: [], p_is_active: false, p_reason: reason.trim()
      });
      setStatus('pm-grant-status', t('revokeSuccess'), 'success');
      await loadManagers();
      await loadAudit();
    } catch (error) {
      setStatus('pm-grant-status', friendlyError(error, t('grantFailed')), 'error');
    } finally { setBusy(false); }
  }

  async function saveManager(event) {
    event.preventDefault();
    if (busy) return;
    const userId = $('pm-user-id').value.trim();
    const selected = Array.from(document.querySelectorAll('input[name="pm-permission"]:checked')).map(input => input.value);
    const reason = $('pm-grant-reason').value.trim();
    if (!selected.length) return setStatus('pm-grant-status', t('choosePermission'), 'error');
    if (reason.length < 10) return setStatus('pm-grant-status', t('reasonRequired'), 'error');
    setBusy(true);
    try {
      await rpc('gosvt_platform_set_manager', {
        p_user_id: userId, p_permissions: selected, p_is_active: true, p_reason: reason
      });
      $('pm-grant-form').reset();
      setStatus('pm-grant-status', t('grantSuccess'), 'success');
      await loadManagers();
      await loadAudit();
    } catch (error) {
      setStatus('pm-grant-status', friendlyError(error, t('grantFailed')), 'error');
    } finally { setBusy(false); }
  }


  async function publishAnnouncement(event) {
    event.preventDefault();
    if (busy || !(isOwner || permissions.includes('communications.send'))) return;
    const selectedAudiences = Array.from(document.querySelectorAll('input[name="pm-audience"]:checked')).map(input => input.value);
    const audienceRoles = [];
    if (selectedAudiences.includes('student')) audienceRoles.push('student');
    if (selectedAudiences.includes('teacher')) audienceRoles.push('teacher');
    if (selectedAudiences.includes('guardian')) audienceRoles.push('guardian');
    if (selectedAudiences.includes('school_management')) {
      audienceRoles.push('school_owner','school_admin','academic_director','coordinator','finance_manager');
    }
    if (!audienceRoles.length) return setStatus('pm-announcement-status', t('announcementNoAudience'), 'error');
    const values = {
      p_title_ar: $('pm-announcement-title-ar').value.trim(),
      p_body_ar: $('pm-announcement-body-ar').value.trim(),
      p_title_fr: $('pm-announcement-title-fr').value.trim(),
      p_body_fr: $('pm-announcement-body-fr').value.trim(),
      p_title_en: $('pm-announcement-title-en').value.trim(),
      p_body_en: $('pm-announcement-body-en').value.trim(),
      p_audience_roles: audienceRoles,
      p_reason: $('pm-announcement-reason').value.trim()
    };
    if ([values.p_title_ar,values.p_title_fr,values.p_title_en].some(value => value.length < 3 || value.length > 180)
        || [values.p_body_ar,values.p_body_fr,values.p_body_en].some(value => !value || value.length > 5000)) {
      return setStatus('pm-announcement-status', t('announcementContentInvalid'), 'error');
    }
    if (values.p_reason.length < 20) return setStatus('pm-announcement-status', t('announcementReasonRequired'), 'error');
    if (!(await window.GOSVTAuditDialog.confirm({
      title: t('announcementPublishTitle'),
      message: t('announcementConfirm'),
      confirmLabel: t('announcementPublish'),
      cancelLabel: t('cancel')
    }))) return;
    setBusy(true);
    try {
      const result = await rpc('gosvt_platform_publish_announcement', values);
      const row = Array.isArray(result) ? result[0] : result;
      const locale = language() === 'ar' ? 'ar-MA' : language() === 'fr' ? 'fr-FR' : 'en-GB';
      const count = new Intl.NumberFormat(locale).format(Number(row?.recipient_count || 0));
      $('pm-announcement-form').reset();
      setStatus('pm-announcement-status', t('announcementSuccess').replace('{count}', count), 'success');
      if (isOwner || permissions.includes('audit.read')) await loadAudit();
    } catch (error) {
      setStatus('pm-announcement-status', friendlyError(error, t('announcementFailed')), 'error');
    } finally { setBusy(false); }
  }

  function canReadAnnouncementArchive() {
    return isOwner || permissions.includes('communications.send') || permissions.includes('audit.read');
  }

  function announcementAudienceLabel(roles) {
    const values = Array.isArray(roles) ? roles : [];
    const labels = [];
    if (values.includes('student')) labels.push(t('audienceStudents'));
    if (values.includes('teacher')) labels.push(t('audienceTeachers'));
    if (values.includes('guardian')) labels.push(t('audienceGuardians'));
    if (values.some(role => ['school_owner','school_admin','academic_director','coordinator','finance_manager'].includes(role))) labels.push(t('audienceSchoolManagement'));
    return labels.join(' · ') || '—';
  }

  async function loadAnnouncementArchive(offset = 0) {
    if (!canReadAnnouncementArchive()) return;
    announcementArchiveOffset = Math.max(0, Number(offset) || 0);
    const target = $('pm-announcement-archive-list');
    target.replaceChildren(node('div', t('loading'), 'pm-empty'));
    setStatus('pm-announcement-archive-status', '', '');
    try {
      const rows = await rpc('gosvt_platform_list_announcements', {
        p_limit: announcementArchivePageSize,
        p_offset: announcementArchiveOffset
      });
      target.replaceChildren();
      if (!Array.isArray(rows) || !rows.length) {
        announcementArchiveTotal = 0;
        emptyState(target, t('announcementArchiveEmpty'));
      } else {
        announcementArchiveTotal = Number(rows[0].total_count) || 0;
        const table = node('table');
        const head = node('thead');
        const header = node('tr');
        [t('announcementArchiveTitle'),t('announcementArchiveAudience'),t('announcementArchiveRecipients'),t('announcementArchiveRead'),t('announcementArchiveUnread'),t('announcementArchiveDate')]
          .forEach(label => header.append(node('th', label)));
        head.append(header); table.append(head);
        const body = node('tbody');
        rows.forEach(row => {
          const title = language() === 'fr' ? row.title_fr : language() === 'en' ? row.title_en : row.title_ar;
          const tr = node('tr');
          [
            title || row.title_ar || '—',
            announcementAudienceLabel(row.audience_roles),
            Number(row.recipient_count || 0).toLocaleString(),
            Number(row.read_count || 0).toLocaleString(),
            Number(row.unread_count || 0).toLocaleString(),
            formatDate(row.published_at || row.created_at)
          ].forEach(value => tr.append(node('td', value)));
          body.append(tr);
        });
        table.append(body); target.append(table);
      }
      const currentPage = announcementArchiveTotal ? Math.floor(announcementArchiveOffset / announcementArchivePageSize) + 1 : 0;
      const totalPages = Math.ceil(announcementArchiveTotal / announcementArchivePageSize);
      $('pm-announcement-archive-page').textContent = currentPage
        ? t('announcementArchivePage') + ' ' + currentPage + ' ' + t('announcementArchiveOf') + ' ' + totalPages : '—';
      $('pm-announcement-archive-prev').disabled = announcementArchiveOffset <= 0;
      $('pm-announcement-archive-next').disabled = announcementArchiveOffset + announcementArchivePageSize >= announcementArchiveTotal;
    } catch (error) {
      announcementArchiveTotal = 0;
      emptyState(target, t('announcementArchiveFailed'));
      setStatus('pm-announcement-archive-status', friendlyError(error, t('announcementArchiveFailed')), 'error');
      $('pm-announcement-archive-page').textContent = '—';
      $('pm-announcement-archive-prev').disabled = true;
      $('pm-announcement-archive-next').disabled = true;
    }
  }

  async function reviewConversation(event) {
    event.preventDefault();
    if (busy) return;
    const kind = $('pm-chat-kind').value;
    const id = $('pm-chat-id').value.trim();
    const reason = $('pm-chat-reason').value.trim();
    if (reason.length < 20) return setStatus('pm-chat-status', t('reasonRequired'), 'error');
    setBusy(true);
    $('pm-chat-results').replaceChildren();
    try {
      const rows = await rpc('gosvt_platform_review_chat', {
        p_conversation_kind: kind, p_conversation_id: id, p_reason: reason, p_limit: 100
      });
      setStatus('pm-chat-status', t('reviewSuccess'), 'success');
      renderMessages(Array.isArray(rows) ? rows : []);
      await loadAudit();
    } catch (error) {
      setStatus('pm-chat-status', friendlyError(error, t('reviewFailed')), 'error');
    } finally { setBusy(false); }
  }

  function renderMessages(rows) {
    const target = $('pm-chat-results');
    target.replaceChildren();
    if (!rows.length) return emptyState(target, t('noMessages'));
    const table = node('table');
    const head = node('thead');
    const header = node('tr');
    [t('date'), t('sender'), t('message')].forEach(label => header.append(node('th', label)));
    head.append(header); table.append(head);
    const body = node('tbody');
    rows.forEach(row => {
      const trNode = node('tr');
      trNode.append(node('td', formatDate(row.message_created_at)));
      trNode.append(node('td', row.sender_id || '—'));
      trNode.append(node('td', row.message_body || ''));
      body.append(trNode);
    });
    table.append(body); target.append(table);
  }

  async function loadAudit() {
    const target = $('pm-audit-list');
    if (!permissions.includes('audit.read') && !isOwner) {
      $('pm-audit-card').classList.add('pm-hidden');
      return;
    }
    target.replaceChildren();
    try {
      const { data, error } = await client.from('platform_governance_audit')
        .select('id,actor_id,action,target_type,target_id,reason,created_at')
        .order('created_at', { ascending: false }).limit(50);
      if (error) throw error;
      if (!data || !data.length) return emptyState(target, t('noAudit'));
      const table = node('table');
      const head = node('thead');
      const header = node('tr');
      [t('date'), t('actor'), t('action'), t('target'), t('reason')].forEach(label => header.append(node('th', label)));
      head.append(header); table.append(head);
      const body = node('tbody');
      data.forEach(row => {
        const trNode = node('tr');
        [formatDate(row.created_at), row.actor_id || '—', row.action, [row.target_type, row.target_id].filter(Boolean).join(' · '), row.reason || '—']
          .forEach(value => trNode.append(node('td', value)));
        body.append(trNode);
      });
      table.append(body); target.append(table);
    } catch (error) {
      emptyState(target, t('auditFailed'));
    }
  }

  async function refresh() {
    if (busy) return;
    setBusy(true);
    try {
      permissions = await rpc('gosvt_platform_my_permissions');
      permissions = Array.isArray(permissions) ? permissions : [];
      isOwner = false;
      try { await rpc('gosvt_platform_list_managers'); isOwner = true; } catch (_) {}
      if (!permissions.length && !isOwner) { show('pm-denied'); return; }
      show('pm-app');
      $('pm-role').textContent = isOwner ? t('owner') : t('manager');
      $('pm-managers-card').classList.toggle('pm-hidden', !isOwner);
      $('pm-chat-card').classList.toggle('pm-hidden', !(isOwner || permissions.includes('chat.review')));
      $('pm-audit-card').classList.toggle('pm-hidden', !(isOwner || permissions.includes('audit.read')));
      $('pm-overview-card').classList.toggle('pm-hidden', !(isOwner || permissions.includes('platform.overview')));
      $('pm-schools-card').classList.toggle('pm-hidden', !canReadSchools());
      $('pm-communications-card').classList.toggle('pm-hidden', !(isOwner || permissions.includes('communications.send')));
      $('pm-announcement-archive-card').classList.toggle('pm-hidden', !canReadAnnouncementArchive());
      $('pm-school-detail').classList.add('pm-hidden');
      const nameResult = await client.from('profiles').select('display_name').eq('id', sessionUser.id).maybeSingle();
      $('pm-identity-name').textContent = nameResult.data?.display_name || sessionUser.email || sessionUser.id;
      const tasks = [];
      if (isOwner) tasks.push(loadManagers());
      if (isOwner || permissions.includes('audit.read')) tasks.push(loadAudit());
      if (isOwner || permissions.includes('platform.overview')) tasks.push(loadOverview());
      if (canReadSchools()) tasks.push(loadSchools(0));
      if (canReadAnnouncementArchive()) tasks.push(loadAnnouncementArchive(0));
      if (!(isOwner || permissions.includes('chat.review'))) $('pm-chat-card').classList.add('pm-hidden');
      await Promise.allSettled(tasks);
    } catch (error) {
      show('pm-denied');
      setStatus('pm-global-status', friendlyError(error, t('loadError')), 'error');
    } finally { setBusy(false); }
  }

  async function start() {
    if (!client || !client.auth) { show('pm-login'); return; }
    const { data, error } = await client.auth.getSession();
    if (error || !data?.session?.user) { show('pm-login'); return; }
    sessionUser = data.session.user;
    await refresh();
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('pm-grant-form').addEventListener('submit', saveManager);
    const schoolsReadPermission = document.querySelector('input[name="pm-permission"][value="schools.read"]');
    const schoolsManagePermission = document.querySelector('input[name="pm-permission"][value="schools.manage"]');
    schoolsManagePermission.addEventListener('change', () => {
      if (schoolsManagePermission.checked) schoolsReadPermission.checked = true;
    });
    schoolsReadPermission.addEventListener('change', () => {
      if (!schoolsReadPermission.checked) schoolsManagePermission.checked = false;
    });
    $('pm-announcement-form').addEventListener('submit', publishAnnouncement);
    $('pm-announcement-archive-prev').addEventListener('click', () => loadAnnouncementArchive(Math.max(0, announcementArchiveOffset - announcementArchivePageSize)));
    $('pm-announcement-archive-next').addEventListener('click', () => loadAnnouncementArchive(announcementArchiveOffset + announcementArchivePageSize));
    $('pm-chat-form').addEventListener('submit', reviewConversation);
    $('pm-school-detail-back').addEventListener('click', () => { selectedSchoolId = null; $('pm-school-detail').classList.add('pm-hidden'); });
    $('pm-schools-search-form').addEventListener('submit', event => {
      event.preventDefault();
      loadSchools(0);
    });
    $('pm-schools-prev').addEventListener('click', () => loadSchools(Math.max(0, schoolOffset - schoolPageSize)));
    $('pm-schools-next').addEventListener('click', () => loadSchools(schoolOffset + schoolPageSize));
    $('pm-refresh').addEventListener('click', refresh);
    document.addEventListener('gosvt:languagechange', event => {
      lang = event.detail?.language || lang;
      if (sessionUser) {
        $('pm-role').textContent = isOwner ? t('owner') : t('manager');
        if (isOwner) loadManagers();
        if (isOwner || permissions.includes('audit.read')) loadAudit();
        if (isOwner || permissions.includes('platform.overview')) loadOverview();
        if (canReadSchools()) loadSchools(schoolOffset);
        if (canReadAnnouncementArchive()) loadAnnouncementArchive(announcementArchiveOffset);
        if (selectedSchoolId && canReadSchools()) loadSchoolDetails(selectedSchoolId);
      }
    });
    if (client?.auth?.onAuthStateChange) {
      client.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT' || !session?.user) {
          sessionUser = null; permissions = []; isOwner = false; show('pm-login');
        } else if (session.user.id !== sessionUser?.id) {
          sessionUser = session.user; refresh();
        }
      });
    }
    start();
  });
})();
