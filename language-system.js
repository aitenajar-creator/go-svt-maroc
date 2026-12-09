/* GO SVT Maroc — site-wide Arabic / French / English interface */
(function () {
  'use strict';
  if (window.__GOSVT_LANGUAGE_SYSTEM__) return;
  window.__GOSVT_LANGUAGE_SYSTEM__ = true;

  var STORAGE_KEY = 'gosvt-language';
  var LANGS = ['ar', 'fr', 'en'];
  var labels = { ar: 'اللغة', fr: 'Langue', en: 'Language' };
  var dict = {

    'المكتبة العلمية': {fr:'Bibliothèque scientifique',en:'Science library'},
    'المكتبة التربوية': {fr:'Bibliothèque pédagogique',en:'Pedagogical library'},
    'موارد الأستاذ': {fr:'Ressources de l’enseignant',en:'Teacher resources'},
    'فضاء الإدارة': {fr:'Espace administration',en:'Administration space'},
    'فضاء التكوين': {fr:'Espace de formation',en:'Training space'},
    'التكوين المستمر': {fr:'Formation continue',en:'Continuing professional development'},
    'الدعم التربوي': {fr:'Soutien pédagogique',en:'Educational support'},
    'التعلم الذاتي': {fr:'Apprentissage autonome',en:'Self-directed learning'},
    'الامتحانات الوطنية': {fr:'Examens nationaux',en:'National exams'},
    'فروض محروسة': {fr:'Devoirs surveillés',en:'Class tests'},
    'ملخصات': {fr:'Résumés',en:'Summaries'},
    'جميع المستويات': {fr:'Tous les niveaux',en:'All grade levels'},
    'الجذع المشترك': {fr:'Tronc commun',en:'Common core'},
    'الأولى باكالوريا': {fr:'1ère année du baccalauréat',en:'First-year baccalaureate'},
    'الثانية باكالوريا': {fr:'2ème année du baccalauréat',en:'Second-year baccalaureate'},
    'علوم الحياة والأرض': {fr:'Sciences de la vie et de la Terre',en:'Life and Earth Sciences'},
    'علوم الحياة والأرض - SVT': {fr:'Sciences de la vie et de la Terre - SVT',en:'Life and Earth Sciences - SVT'},
    'تلميذ': {fr:'Élève',en:'Student'},
    'أستاذ': {fr:'Enseignant',en:'Teacher'},
    'ولي الأمر': {fr:'Parent / tuteur',en:'Parent / guardian'},
    'المدير': {fr:'Directeur',en:'Principal'},
    'المسؤول': {fr:'Responsable',en:'Administrator'},
    'الحضور والغياب': {fr:'Présence et absences',en:'Attendance and absences'},
    'الحضور': {fr:'Présence',en:'Attendance'},
    'الغياب': {fr:'Absence',en:'Absence'},
    'التأخر': {fr:'Retard',en:'Late arrival'},
    'المواظبة': {fr:'Assiduité',en:'Attendance record'},
    'الجدول الدراسي': {fr:'Emploi du temps',en:'Timetable'},
    'جدول الحصص': {fr:'Emploi du temps',en:'Class timetable'},
    'الحصة': {fr:'Séance',en:'Session'},
    'الحصص': {fr:'Séances',en:'Sessions'},
    'الحصة المباشرة': {fr:'Cours en direct',en:'Live lesson'},
    'إنشاء حصة': {fr:'Créer une séance',en:'Create session'},
    'بدء الحصة': {fr:'Démarrer la séance',en:'Start session'},
    'الانضمام إلى الحصة': {fr:'Rejoindre la séance',en:'Join session'},
    'الواجبات': {fr:'Devoirs',en:'Assignments'},
    'واجب جديد': {fr:'Nouveau devoir',en:'New assignment'},
    'إضافة مورد': {fr:'Ajouter une ressource',en:'Add resource'},
    'عنوان المورد': {fr:'Titre de la ressource',en:'Resource title'},
    'نوع المورد': {fr:'Type de ressource',en:'Resource type'},
    'اختر نوع المورد': {fr:'Choisir le type de ressource',en:'Choose resource type'},
    'درس': {fr:'Cours',en:'Lesson'},
    'ملف': {fr:'Fichier',en:'File'},
    'صورة': {fr:'Image',en:'Image'},
    'فيديو': {fr:'Vidéo',en:'Video'},
    'صوت': {fr:'Audio',en:'Audio'},
    'عرض تقديمي': {fr:'Présentation',en:'Presentation'},
    'وثيقة': {fr:'Document',en:'Document'},
    'نشاط': {fr:'Activité',en:'Activity'},
    'تمرين': {fr:'Exercice',en:'Exercise'},
    'فرض': {fr:'Devoir surveillé',en:'Test'},
    'منشور': {fr:'Publié',en:'Published'},
    'مسودة': {fr:'Brouillon',en:'Draft'},
    'قيد الانتظار': {fr:'En attente',en:'Pending'},
    'مكتمل': {fr:'Terminé',en:'Completed'},
    'نشط': {fr:'Actif',en:'Active'},
    'غير نشط': {fr:'Inactif',en:'Inactive'},
    'متاح': {fr:'Disponible',en:'Available'},
    'غير متاح': {fr:'Indisponible',en:'Unavailable'},
    'كل المواد': {fr:'Toutes les matières',en:'All subjects'},
    'كل الأقسام': {fr:'Toutes les classes',en:'All classes'},
    'كل المستويات': {fr:'Tous les niveaux',en:'All grade levels'},
    'الكل': {fr:'Tout',en:'All'},
    'أخرى': {fr:'Autre',en:'Other'},
    'بدون': {fr:'Aucun',en:'None'},
    'نعم': {fr:'Oui',en:'Yes'},
    'لا': {fr:'Non',en:'No'},
    'موافق': {fr:'D’accord',en:'OK'},
    'غير محدد': {fr:'Non défini',en:'Not specified'},
    'تاريخ': {fr:'Date',en:'Date'},
    'الوقت': {fr:'Heure',en:'Time'},
    'المدة': {fr:'Durée',en:'Duration'},
    'النقطة': {fr:'Note',en:'Grade'},
    'المعدل': {fr:'Moyenne',en:'Average'},
    'ملاحظة': {fr:'Remarque',en:'Note'},
    'ملاحظات': {fr:'Remarques',en:'Notes'},
    'التقدم': {fr:'Progression',en:'Progress'},
    'نسبة الإنجاز': {fr:'Taux de réalisation',en:'Completion rate'},
    'المزيد': {fr:'Plus',en:'More'},
    'عرض الكل': {fr:'Tout afficher',en:'View all'},
    'عرض التفاصيل': {fr:'Voir les détails',en:'View details'},
    'إظهار': {fr:'Afficher',en:'Show'},
    'إخفاء': {fr:'Masquer',en:'Hide'},
    'تصفية': {fr:'Filtrer',en:'Filter'},
    'ترتيب حسب': {fr:'Trier par',en:'Sort by'},
    'الأحدث': {fr:'Les plus récents',en:'Newest'},
    'الأقدم': {fr:'Les plus anciens',en:'Oldest'},
    'من الألف إلى الياء': {fr:'De A à Z',en:'A to Z'},
    'من الياء إلى الألف': {fr:'De Z à A',en:'Z to A'},
    'اسم المستخدم': {fr:'Nom d’utilisateur',en:'Username'},
    'الاسم الكامل': {fr:'Nom complet',en:'Full name'},
    'رقم الهاتف': {fr:'Numéro de téléphone',en:'Phone number'},
    'تغيير كلمة المرور': {fr:'Changer le mot de passe',en:'Change password'},
    'تحديث البيانات': {fr:'Mettre à jour les données',en:'Update information'},
    'حسابي': {fr:'Mon compte',en:'My account'},
    'ملفي الشخصي': {fr:'Mon profil',en:'My profile'},
    'المساعدة': {fr:'Aide',en:'Help'},
    'الدعم التقني': {fr:'Support technique',en:'Technical support'},
    'شروط الاستخدام': {fr:'Conditions d’utilisation',en:'Terms of use'},
    'سياسة الخصوصية': {fr:'Politique de confidentialité',en:'Privacy policy'},
    'اللغة': {fr:'Langue',en:'Language'},
    'الرئيسية': {fr:'Accueil',en:'Home'},
    'بوابة المنصة': {fr:'Portail de la plateforme',en:'Platform portal'},
    'الدروس': {fr:'Cours',en:'Lessons'},
    'التمارين': {fr:'Exercices',en:'Exercises'},
    'الامتحانات': {fr:'Examens',en:'Exams'},
    'مساحتي': {fr:'Mon espace',en:'My space'},
    'فضاء التلميذ': {fr:'Espace élève',en:'Student space'},
    'فضاء الأستاذ': {fr:'Espace enseignant',en:'Teacher space'},
    'فضاء الولي': {fr:'Espace parent',en:'Parent space'},
    'مجتمع الأساتذة': {fr:'Communauté des enseignants',en:'Teachers community'},
    'المكتبة الرقمية': {fr:'Bibliothèque numérique',en:'Digital library'},
    'المختبر الرقمي': {fr:'Laboratoire numérique',en:'Digital laboratory'},
    'المدرسة الافتراضية': {fr:'École virtuelle',en:'Virtual school'},
    'تسجيل الدخول': {fr:'Se connecter',en:'Sign in'},
    'تسجيل الخروج': {fr:'Se déconnecter',en:'Sign out'},
    'إنشاء حساب': {fr:'Créer un compte',en:'Create account'},
    'البريد الإلكتروني': {fr:'Adresse e-mail',en:'Email address'},
    'كلمة المرور': {fr:'Mot de passe',en:'Password'},
    'نسيت كلمة المرور؟': {fr:'Mot de passe oublié ?',en:'Forgot password?'},
    'حفظ': {fr:'Enregistrer',en:'Save'},
    'إلغاء': {fr:'Annuler',en:'Cancel'},
    'إغلاق': {fr:'Fermer',en:'Close'},
    'رجوع': {fr:'Retour',en:'Back'},
    'عودة': {fr:'Retour',en:'Back'},
    'بحث': {fr:'Rechercher',en:'Search'},
    'بحث...': {fr:'Rechercher...',en:'Search...'},
    'تحميل': {fr:'Télécharger',en:'Download'},
    'رفع ملف': {fr:'Téléverser un fichier',en:'Upload file'},
    'إضافة': {fr:'Ajouter',en:'Add'},
    'حذف': {fr:'Supprimer',en:'Delete'},
    'تعديل': {fr:'Modifier',en:'Edit'},
    'نشر': {fr:'Publier',en:'Publish'},
    'إلغاء النشر': {fr:'Dépublier',en:'Unpublish'},
    'إرسال': {fr:'Envoyer',en:'Submit'},
    'تأكيد': {fr:'Confirmer',en:'Confirm'},
    'التالي': {fr:'Suivant',en:'Next'},
    'السابق': {fr:'Précédent',en:'Previous'},
    'الرئيسية والجدول': {fr:'Accueil et emploi du temps',en:'Home and timetable'},
    'الفروض والتقويمات': {fr:'Devoirs et évaluations',en:'Assignments and assessments'},
    'نتائجي الدراسية': {fr:'Mes résultats scolaires',en:'My academic results'},
    'الدروس والدعم': {fr:'Cours et soutien',en:'Lessons and support'},
    'مواردي التعليمية': {fr:'Mes ressources pédagogiques',en:'My learning resources'},
    'الواجبات المنزلية': {fr:'Devoirs à domicile',en:'Homework'},
    'الحصص المباشرة': {fr:'Cours en direct',en:'Live classes'},
    'لوحة القيادة والحضور': {fr:'Tableau de bord et présence',en:'Dashboard and attendance'},
    'الفروض والتقويم': {fr:'Devoirs et évaluation',en:'Assignments and assessment'},
    'لائحة التلاميذ': {fr:'Liste des élèves',en:'Student roster'},
    'الموارد الديداكتيكية': {fr:'Ressources didactiques',en:'Teaching resources'},
    'جدول الحصص': {fr:'Emploi du temps',en:'Class timetable'},
    'القسم': {fr:'Classe',en:'Class'},
    'المادة': {fr:'Matière',en:'Subject'},
    'المستوى': {fr:'Niveau',en:'Grade level'},
    'اختر': {fr:'Choisir',en:'Select'},
    'اختر القسم': {fr:'Choisir une classe',en:'Select a class'},
    'اختر المادة': {fr:'Choisir une matière',en:'Select a subject'},
    'العنوان': {fr:'Titre',en:'Title'},
    'الوصف': {fr:'Description',en:'Description'},
    'الموضوع': {fr:'Sujet',en:'Topic'},
    'الملف': {fr:'Fichier',en:'File'},
    'رابط خارجي': {fr:'Lien externe',en:'External link'},
    'الموارد': {fr:'Ressources',en:'Resources'},
    'الأنشطة': {fr:'Activités',en:'Activities'},
    'التقويم': {fr:'Évaluation',en:'Assessment'},
    'النتائج': {fr:'Résultats',en:'Results'},
    'الإعدادات': {fr:'Paramètres',en:'Settings'},
    'اللغة': {fr:'Langue',en:'Language'},
    'مرحباً بك': {fr:'Bienvenue',en:'Welcome'},
    'جاري التحميل...': {fr:'Chargement...',en:'Loading...'},
    'جارٍ التحميل...': {fr:'Chargement...',en:'Loading...'},
    'لا توجد بيانات': {fr:'Aucune donnée',en:'No data available'},
    'حدث خطأ': {fr:'Une erreur est survenue',en:'An error occurred'},
    'تم الحفظ بنجاح': {fr:'Enregistré avec succès',en:'Saved successfully'},
    'إعادة المحاولة': {fr:'Réessayer',en:'Try again'},
    'تواصل معنا': {fr:'Contactez-nous',en:'Contact us'},
    'من نحن': {fr:'À propos',en:'About us'},
    'جميع الحقوق محفوظة': {fr:'Tous droits réservés',en:'All rights reserved'}
  };

  function getLanguage() {
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (LANGS.indexOf(saved) >= 0) return saved;
    } catch (e) {}
    return 'ar';
  }
  var current = getLanguage();

  function translate(value, lang) {
    var key = String(value == null ? '' : value).trim();
    if (!key) return value;
    if (lang === 'ar') return key;
    var item = dict[key];
    return item && item[lang] ? item[lang] : value;
  }
  function applyElement(el, lang) {
    if (!el || el.nodeType !== 1) return;
    if (el.hasAttribute('data-ar')) {
      var attr = lang === 'ar' ? 'data-ar' : (lang === 'fr' ? 'data-fr' : 'data-en');
      var val = el.getAttribute(attr);
      if (val == null && lang === 'en') val = el.getAttribute('data-fr');
      if (val != null && el.children.length === 0) el.textContent = val;
    }
    ['placeholder','title','aria-label'].forEach(function (name) {
      if (el.hasAttribute(name)) {
        var original = el.getAttribute('data-gosvt-original-' + name);
        if (original == null) {
          original = el.getAttribute(name);
          el.setAttribute('data-gosvt-original-' + name, original);
        }
        el.setAttribute(name, translate(original, lang));
      }
    });
    if (el.tagName === 'OPTION') {
      var optionOriginal = el.getAttribute('data-gosvt-original-label');
      if (optionOriginal == null) {
        optionOriginal = el.textContent.trim();
        el.setAttribute('data-gosvt-original-label', optionOriginal);
      }
      el.textContent = translate(optionOriginal, lang);
    }
    Array.prototype.forEach.call(el.children || [], function (child) { applyElement(child, lang); });
  }
  function applyTextNodes(root, lang) {
    if (!root || !document.createTreeWalker) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        var p = node.parentElement;
        if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|CODE|PRE)$/i.test(p.tagName)) return NodeFilter.FILTER_REJECT;
        if (p.closest('[data-no-translate], [contenteditable="true"]')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var nodes = [], n;
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function (node) {
      if (!node.__gosvtOriginal) node.__gosvtOriginal = node.nodeValue;
      var original = node.__gosvtOriginal;
      var trimmed = original.trim();
      var translated = translate(trimmed, lang);
      if (translated !== trimmed) {
        var start = original.indexOf(trimmed);
        node.nodeValue = original.slice(0, start) + translated + original.slice(start + trimmed.length);
      } else if (lang === 'ar') {
        node.nodeValue = original;
      }
    });
  }
  function setLanguage(lang) {
    if (LANGS.indexOf(lang) < 0) return;
    current = lang;
    try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) {}
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.body && document.body.setAttribute('data-gosvt-language', lang);
    applyElement(document.body, lang);
    applyTextNodes(document.body, lang);
    var selector = document.getElementById('gosvt-language-select');
    if (selector) selector.value = lang;
    var languageLabel = document.querySelector('#gosvt-language-control .gosvt-language-label span');
    if (languageLabel) languageLabel.textContent = labels[lang];
    document.dispatchEvent(new CustomEvent('gosvt:languagechange', { detail: { language: lang } }));
  }
  function mountSelector() {
    if (!document.body || document.getElementById('gosvt-language-control')) return;
    var wrap = document.createElement('div');
    wrap.id = 'gosvt-language-control';
    wrap.setAttribute('aria-label', 'Language selector');
    wrap.innerHTML = '<label for="gosvt-language-select" class="gosvt-language-label">🌐 <span>' + labels[current] + '</span></label><select id="gosvt-language-select"><option value="ar">العربية</option><option value="fr">Français</option><option value="en">English</option></select>';
    var style = document.createElement('style');
    style.textContent = '#gosvt-language-control{position:fixed;z-index:2147483000;top:12px;inset-inline-end:12px;display:flex;align-items:center;gap:7px;padding:6px 9px;border:1px solid #b8c9bd;border-radius:12px;background:rgba(255,255,255,.96);color:#183c2b;box-shadow:0 5px 22px rgba(0,0,0,.14);font:600 12px/1.3 system-ui,sans-serif;backdrop-filter:blur(10px)}#gosvt-language-control select{max-width:118px;border:1px solid #c8d6cc;border-radius:8px;background:#fff;color:#183c2b;padding:6px 8px;font:inherit;cursor:pointer}#gosvt-language-control select:focus-visible{outline:3px solid #d5a53c;outline-offset:2px}#gosvt-language-control .gosvt-language-label{white-space:nowrap}@media(max-width:520px){#gosvt-language-control{top:7px;inset-inline-end:7px;padding:5px 7px}#gosvt-language-control .gosvt-language-label span{display:none}#gosvt-language-control select{max-width:105px}}body[data-gosvt-language="ar"]{--gosvt-language-dir:rtl}';
    document.head.appendChild(style);
    document.body.appendChild(wrap);
    var select = document.getElementById('gosvt-language-select');
    select.value = current;
    select.addEventListener('change', function () { setLanguage(select.value); });
  }

  function boot() {
    mountSelector();
    setLanguage(current);
    if (window.MutationObserver && document.body) {
      var queued = false;
      var observer = new MutationObserver(function (records) {
        if (queued) return;
        queued = true;
        Promise.resolve().then(function () {
          queued = false;
          records.forEach(function (record) {
            Array.prototype.forEach.call(record.addedNodes || [], function (node) {
              if (node.nodeType === 1) {
                applyElement(node, current);
                applyTextNodes(node, current);
              } else if (node.nodeType === 3 && node.nodeValue && node.nodeValue.trim()) {
                if (!node.__gosvtOriginal) node.__gosvtOriginal = node.nodeValue;
                var translated = translate(node.__gosvtOriginal.trim(), current);
                if (translated !== node.__gosvtOriginal.trim()) node.nodeValue = node.__gosvtOriginal.replace(node.__gosvtOriginal.trim(), translated);
              }
            });
          });
        });
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }
  window.GOSVTLanguage = { get: function () { return current; }, set: setLanguage, t: function (value) { return translate(value, current); }, languages: LANGS.slice() };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();