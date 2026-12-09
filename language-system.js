/* GO SVT Maroc — site-wide Arabic / French / English interface */
(function () {
  'use strict';
  if (window.__GOSVT_LANGUAGE_SYSTEM__) return;
  window.__GOSVT_LANGUAGE_SYSTEM__ = true;

  var STORAGE_KEY = 'gosvt-language';
  var LANGS = ['ar', 'fr', 'en'];
  var labels = { ar: 'اللغة', fr: 'Langue', en: 'Language' };
  var dict = {
    'مختبر علوم الحياة والأرض': {fr:'Laboratoire des Sciences de la Vie et de la Terre',en:'Life and Earth Sciences Laboratory'},
    'الاختبارات': {fr:'Quiz',en:'Quizzes'},
    'اتصل بنا': {fr:'Contact',en:'Contact us'},
    'معلومات الاتصال': {fr:'Informations de contact',en:'Contact information'},
    'أرسل لنا رسالة': {fr:'Envoyez-nous un message',en:'Send us a message'},
    'الرسالة': {fr:'Message',en:'Message'},
    'روابط سريعة': {fr:'Liens rapides',en:'Quick links'},
    'المغرب': {fr:'Maroc',en:'Morocco'},
    'منصة تعليمية متكاملة لعلوم الحياة والأرض': {fr:'Plateforme éducative complète en SVT',en:'Complete Life and Earth Sciences learning platform'},
    '✨ مجاني بالكامل · عربي وفرنسي': {fr:'✨ 100 % gratuit · arabe et français',en:'✨ Completely free · Arabic and French'},
    'دروس، تمارين، امتحانات وطنية واختبارات تفاعلية في مكان واحد، لتنجح في الباكالوريا بثقة.': {fr:'Cours, exercices, examens nationaux et quiz interactifs au même endroit, pour réussir le Bac avec confiance.',en:'Lessons, exercises, national exams and interactive quizzes in one place to help you succeed in the baccalaureate with confidence.'},
    'تصفح الدروس': {fr:'Voir les cours',en:'Browse lessons'},
    'جرّب اختباراً': {fr:'Tester un quiz',en:'Try a quiz'},
    'الامتحانات الوطنية': {fr:'Examens nationaux',en:'National exams'},
    '✨ شارك الموقع مع أصدقائك': {fr:'✨ Partager le site avec vos amis',en:'✨ Share the site with your friends'},


    'الوثائق': {fr:'Documents',en:'Documents'},
    'جذاذة': {fr:'Fiche pédagogique',en:'Lesson plan'},
    'العروض': {fr:'Offres',en:'Offers'},
    'التخطيط': {fr:'Planification',en:'Planning'},
    'جميع المواد': {fr:'Toutes les matières',en:'All subjects'},
    'جميع الأقسام': {fr:'Toutes les classes',en:'All classes'},
    'كل أنواع الموارد': {fr:'Tous les types de ressources',en:'All resource types'},
    'كل أنواع المحتوى': {fr:'Tous les types de contenu',en:'All content types'},
    'كل أنواع الأنشطة': {fr:'Tous les types d’activités',en:'All activity types'},
    'كل الفئات': {fr:'Toutes les catégories',en:'All categories'},
    'جميع الفئات': {fr:'Toutes les catégories',en:'All categories'},
    'كل المستخدمين': {fr:'Tous les utilisateurs',en:'All users'},
    'جميع المستخدمين': {fr:'Tous les utilisateurs',en:'All users'},
    'كل الأساتذة': {fr:'Tous les enseignants',en:'All teachers'},
    'كل التلاميذ': {fr:'Tous les élèves',en:'All students'},
    'كل الأولياء': {fr:'Tous les parents',en:'All parents'},
    'اختر المستوى': {fr:'Choisir le niveau',en:'Choose grade level'},
    'اختر الشعبة': {fr:'Choisir la filière',en:'Choose stream'},
    'اختر المادة': {fr:'Choisir la matière',en:'Choose subject'},
    'اختر القسم': {fr:'Choisir la classe',en:'Choose class'},
    'اختر اللغة': {fr:'Choisir la langue',en:'Choose language'},
    'اختر التصنيف': {fr:'Choisir la catégorie',en:'Choose category'},
    'اختر الحالة': {fr:'Choisir le statut',en:'Choose status'},
    'اختر النوع': {fr:'Choisir le type',en:'Choose type'},
    'اختر التاريخ': {fr:'Choisir la date',en:'Choose date'},
    'اختر الملف': {fr:'Choisir le fichier',en:'Choose file'},
    'كل الفترات': {fr:'Toutes les périodes',en:'All periods'},
    'هذا الأسبوع': {fr:'Cette semaine',en:'This week'},
    'هذا الشهر': {fr:'Ce mois',en:'This month'},
    'هذا العام': {fr:'Cette année',en:'This year'},
    'اليوم': {fr:'Aujourd’hui',en:'Today'},
    'أمس': {fr:'Hier',en:'Yesterday'},
    'غداً': {fr:'Demain',en:'Tomorrow'},
    'قيد الإنجاز': {fr:'En cours',en:'In progress'},
    'مؤجل': {fr:'Reporté',en:'Postponed'},
    'ملغى': {fr:'Annulé',en:'Cancelled'},
    'مفعل': {fr:'Activé',en:'Enabled'},
    'معطل': {fr:'Désactivé',en:'Disabled'},
    'متصل': {fr:'En ligne',en:'Online'},
    'غير متصل': {fr:'Hors ligne',en:'Offline'},
    'خاص': {fr:'Privé',en:'Private'},
    'عام': {fr:'Public',en:'Public'},
    'مجاني': {fr:'Gratuit',en:'Free'},
    'مدفوع': {fr:'Payant',en:'Paid'},
    'مفتوح': {fr:'Ouvert',en:'Open'},
    'مغلق': {fr:'Fermé',en:'Closed'},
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

    'فرض محروس': {fr:'Devoir surveillé',en:'Class test'},
    'اختبار قصير': {fr:'Quiz',en:'Short quiz'},
    'واجب منزلي': {fr:'Devoir à domicile',en:'Homework'},
    'شفوي': {fr:'Oral',en:'Oral'},
    'تطبيقي': {fr:'Pratique',en:'Practical'},
    'مشروع': {fr:'Projet',en:'Project'},
    'وثيقة / ملف': {fr:'Document / fichier',en:'Document / file'},
    'فيديو تعليمي': {fr:'Vidéo pédagogique',en:'Educational video'},
    'محاكاة / مختبر افتراضي': {fr:'Simulation / laboratoire virtuel',en:'Simulation / virtual lab'},
    'مقال علمي': {fr:'Article scientifique',en:'Scientific article'},
    'رابط تعليمي': {fr:'Lien pédagogique',en:'Learning link'},
    '30 دقيقة': {fr:'30 minutes',en:'30 minutes'},
    '45 دقيقة': {fr:'45 minutes',en:'45 minutes'},
    '60 دقيقة': {fr:'60 minutes',en:'60 minutes'},
    '90 دقيقة': {fr:'90 minutes',en:'90 minutes'},
    'ساعتان': {fr:'2 heures',en:'2 hours'},
    '3 ساعات': {fr:'3 heures',en:'3 hours'},
    '4 ساعات': {fr:'4 heures',en:'4 hours'},
    'آخر 7 أيام مقابل 7 أيام سابقة': {fr:'7 derniers jours vs les 7 jours précédents',en:'Last 7 days vs previous 7 days'},
    'آخر 30 يوماً مقابل 30 يوماً سابقة': {fr:'30 derniers jours vs les 30 jours précédents',en:'Last 30 days vs previous 30 days'},
    'آخر 90 يوماً مقابل 90 يوماً سابقة': {fr:'90 derniers jours vs les 90 jours précédents',en:'Last 90 days vs previous 90 days'},
    'كل الأنشطة': {fr:'Toutes les activités',en:'All activities'},
    'موارد المكتبة': {fr:'Ressources de la bibliothèque',en:'Library resources'},
    'دروس التلاميذ': {fr:'Cours des élèves',en:'Student lessons'},
    'الحسابات': {fr:'Comptes',en:'Accounts'},
    'الأقسام والتمارين': {fr:'Classes et exercices',en:'Classes and exercises'},
    'طلبات تغيير الأدوار': {fr:'Demandes de changement de rôle',en:'Role change requests'},
    'جميع الأدوار': {fr:'Tous les rôles',en:'All roles'},
    'مدير المنصة': {fr:'Administrateur de la plateforme',en:'Platform administrator'},
    'تلميذ': {fr:'Élève',en:'Student'},
    'دور غير معروف أو غير محدد': {fr:'Rôle inconnu ou non défini',en:'Unknown or unspecified role'},
    'جميع الحالات': {fr:'Tous les statuts',en:'All statuses'},
    'قيد المراجعة': {fr:'En cours de révision',en:'Under review'},
    'مقبول': {fr:'Accepté',en:'Approved'},
    'مرفوض': {fr:'Refusé',en:'Rejected'},
    'حالة أخرى أو غير محددة': {fr:'Autre statut ou non défini',en:'Other or unspecified status'},
    'الجذاذات': {fr:'Fiches pédagogiques',en:'Lesson plans'},
    'الملخصات': {fr:'Résumés',en:'Summaries'},
    'متفرقات': {fr:'Divers',en:'Miscellaneous'},
    'غير محدد': {fr:'Non défini',en:'Unspecified'},
    'غير محددة': {fr:'Non définie',en:'Unspecified'},
    'جميع الموارد': {fr:'Toutes les ressources',en:'All resources'},
    'نشط ومنشور': {fr:'Actif et publié',en:'Active and published'},
    'مخفي / حذف غير مكتمل': {fr:'Masqué / suppression incomplète',en:'Hidden / deletion incomplete'},
    'جميع التصنيفات': {fr:'Toutes les catégories',en:'All categories'},
    'جميع الشعب والمسالك': {fr:'Toutes les filières',en:'All streams'},
    'جميع اللغات': {fr:'Toutes les langues',en:'All languages'},
    'كل الشعب': {fr:'Toutes les filières',en:'All streams'},
    'في نهاية الدرس': {fr:'À la fin de la leçon',en:'At the end of the lesson'},
    'مالك المؤسسة': {fr:'Propriétaire de l’établissement',en:'Institution owner'},
    'مدير المؤسسة': {fr:'Directeur de l’établissement',en:'Institution director'},
    'مدير تربوي': {fr:'Directeur pédagogique',en:'Academic director'},
    'مسؤول مالي': {fr:'Responsable financier',en:'Financial officer'},
    'منسق': {fr:'Coordinateur',en:'Coordinator'},
    'ولي أمر': {fr:'Parent / tuteur',en:'Parent / guardian'},
    'دعوة': {fr:'Invitation',en:'Invitation'},
    'الاثنين': {fr:'Lundi',en:'Monday'},
    'الثلاثاء': {fr:'Mardi',en:'Tuesday'},
    'الأربعاء': {fr:'Mercredi',en:'Wednesday'},
    'الخميس': {fr:'Jeudi',en:'Thursday'},
    'الجمعة': {fr:'Vendredi',en:'Friday'},
    'السبت': {fr:'Samedi',en:'Saturday'},
    'الأحد': {fr:'Dimanche',en:'Sunday'},
    'عن بعد': {fr:'À distance',en:'Remote'},
    'حضوري': {fr:'En présentiel',en:'In person'},
    'مختلط': {fr:'Hybride',en:'Hybrid'},
    'الأب': {fr:'Père',en:'Father'},
    'الأم': {fr:'Mère',en:'Mother'},
    'الوصي القانوني': {fr:'Tuteur légal',en:'Legal guardian'},
    'قريب مفوض': {fr:'Proche autorisé',en:'Authorized relative'},
    'أضف مادة أولاً': {fr:'Ajoutez d’abord une matière',en:'Add a subject first'},
    'لا يوجد أساتذة معتمدون': {fr:'Aucun enseignant approuvé',en:'No approved teachers'},
    'جميع الشعب': {fr:'Toutes les filières',en:'All streams'},
    'دروس جماعية': {fr:'Cours collectifs',en:'Group lessons'},
    'دروس فردية': {fr:'Cours individuels',en:'One-to-one lessons'},
    'دورة مكثفة': {fr:'Stage intensif',en:'Intensive course'},
    'منشور للتسجيل': {fr:'Publié pour inscription',en:'Open for registration'},
    'خاصة بهذا العرض': {fr:'Spécifique à cette offre',en:'Specific to this offer'},
    'قاعدة افتراضية للأستاذ': {fr:'Règle par défaut de l’enseignant',en:'Teacher default rule'},
    'مبلغ لكل حصة': {fr:'Montant par séance',en:'Amount per session'},
    'نسبة من المداخيل': {fr:'Pourcentage des revenus',en:'Revenue share'},
    'مبلغ ثابت للبرنامج': {fr:'Montant fixe pour le programme',en:'Fixed program fee'},
    'مبلغ شهري': {fr:'Montant mensuel',en:'Monthly amount'},
    'اتفاق خاص': {fr:'Accord spécial',en:'Special agreement'},
    'اختر الأستاذ': {fr:'Choisir un enseignant',en:'Choose a teacher'},
    'مستحقات عامة للأستاذ': {fr:'Rémunération générale de l’enseignant',en:'General teacher compensation'},
    'لم يتم الصرف بعد': {fr:'Pas encore payé',en:'Not paid yet'},
    'نقداً': {fr:'En espèces',en:'Cash'},
    'تحويل بنكي': {fr:'Virement bancaire',en:'Bank transfer'},
    'محفظة إلكترونية': {fr:'Portefeuille électronique',en:'E-wallet'},
    'حصة مراجعة عامة': {fr:'Séance de révision générale',en:'General revision session'},
    'درس خصوصي لتلاميذ محددين': {fr:'Cours particulier pour élèves ciblés',en:'Private lesson for selected students'},
    'مساحة التلميذ': {fr:'Espace élève',en:'Student area'},
    'التحضير للامتحان المهني': {fr:'Préparation à l’examen professionnel',en:'Professional exam preparation'},
    'درس': {fr:'Cours',en:'Lesson'},
    'تمارين': {fr:'Exercices',en:'Exercises'},
    'ملخص': {fr:'Résumé',en:'Summary'},
    'امتحان': {fr:'Examen',en:'Exam'},
    'اختر ملف حزمة أولاً': {fr:'Choisissez d’abord un fichier de paquet',en:'Choose a package file first'},
    'كل المسالك': {fr:'Toutes les filières',en:'All streams'},
    'العلوم التجريبية': {fr:'Sciences expérimentales',en:'Experimental sciences'},
    'العلوم الفيزيائية': {fr:'Sciences physiques',en:'Physical sciences'},
    'العلوم الرياضية': {fr:'Sciences mathématiques',en:'Mathematical sciences'},
    'مسالك أخرى': {fr:'Autres filières',en:'Other streams'},
    'كل اللغات': {fr:'Toutes les langues',en:'All languages'},
    'الفرنسية': {fr:'Français',en:'French'},
    'كل التصنيفات': {fr:'Toutes les catégories',en:'All categories'},
    'المناهج والتوجيهات': {fr:'Programmes et orientations',en:'Curricula and guidelines'},
    'العروض التقديمية': {fr:'Présentations',en:'Presentations'},
    'الفروض والتقويم': {fr:'Devoirs et évaluation',en:'Assignments and assessment'},
    'التصحيح': {fr:'Correction',en:'Answer key'},
    'التخطيط السنوي': {fr:'Planification annuelle',en:'Annual planning'},
    'وثائق مهنية': {fr:'Documents professionnels',en:'Professional documents'},
    'موارد أخرى': {fr:'Autres ressources',en:'Other resources'},
    'كل أنواع الملفات': {fr:'Tous les types de fichiers',en:'All file types'},
    'الصور': {fr:'Images',en:'Images'},
    'TXT و ZIP': {fr:'TXT et ZIP',en:'TXT and ZIP'},
    'الأحدث أولاً': {fr:'Plus récents d’abord',en:'Newest first'},
    'الأقدم أولاً': {fr:'Plus anciens d’abord',en:'Oldest first'},
    'حسب العنوان': {fr:'Par titre',en:'By title'},
    'جميع ملفاتي': {fr:'Tous mes fichiers',en:'All my files'},
    'الموارد المشتركة': {fr:'Ressources partagées',en:'Shared resources'},
    'الملفات الخاصة': {fr:'Fichiers privés',en:'Private files'},
    'الملفات المخفية': {fr:'Fichiers masqués',en:'Hidden files'},
    'الموارد المخفية': {fr:'Ressources masquées',en:'Hidden resources'},
    'جميع العمليات': {fr:'Toutes les opérations',en:'All operations'},
    'رفع مورد': {fr:'Téléverser une ressource',en:'Upload resource'},
    'تعديل البيانات': {fr:'Modifier les données',en:'Edit information'},
    'إخفاء مورد': {fr:'Masquer une ressource',en:'Hide resource'},
    'إعادة نشر': {fr:'Republier',en:'Republish'},
    'مشاركة': {fr:'Partager',en:'Share'},
    'إلغاء المشاركة': {fr:'Annuler le partage',en:'Unshare'},
    'حذف مورد': {fr:'Supprimer une ressource',en:'Delete resource'},
    'كل أنواع الملفات': {fr:'Tous les types de fichiers',en:'All file types'},
    'عرض': {fr:'Affichage',en:'View'},
    'كل التصنيفات': {fr:'Toutes les catégories',en:'All categories'},
    'كل المستويات': {fr:'Tous les niveaux',en:'All grade levels'},
    'العربية': {fr:'Arabe',en:'Arabic'},
    'Aa — متغاير الزيجوت': {fr:'Aa — hétérozygote',en:'Aa — heterozygous'},
    'AA — متماثل سائد': {fr:'AA — homozygote dominant',en:'AA — homozygous dominant'},
    'aa — متماثل متنحٍ': {fr:'aa — homozygote récessif',en:'aa — homozygous recessive'},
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
    'جميع الحقوق محفوظة': {fr:'Tous droits réservés',en:'All rights reserved'},
    "منصة GO SVT Maroc": {fr:"Plateforme GO SVT Maroc",en:"GO SVT Maroc Platform"},
    "التحضير لامتحان الكفاءة المهنية": {fr:"Préparation à l’examen professionnel",en:"Professional Competency Exam Preparation"},
    "مكتبة الأساتذة المفتوحة": {fr:"Bibliothèque publique des enseignants",en:"Open Teachers' Library"},
    "المزيد ▾": {fr:"Plus ▾",en:"More ▾"},
    "الدروس والامتحانات PDF": {fr:"Cours et examens PDF",en:"PDF Lessons and Exams"},
    "مراجعتي": {fr:"Ma révision",en:"My Revision"},
    "مستجدات التربية والتعليم": {fr:"Actualités de l’éducation",en:"Education News"},
    "بطريقة أذكى": {fr:"autrement",en:"the smarter way"},
    "اكتشف العلم بالتجربة والصورة": {fr:"Explorer les sciences par l’image et l’expérience",en:"Explore science through experiments and visuals"},
    "تعلّم بذكاء": {fr:"Apprendre mieux",en:"Learn Smarter"},
    "خطوة بخطوة نحو التقدم": {fr:"Progresser étape par étape",en:"Step by step towards progress"},
    "اختر مستواك وابدأ": {fr:"Choisis ton niveau",en:"Choose your level and get started"},
    "أساسيات الخلية والجيولوجيا والبيئة": {fr:"Cellule, géologie et environnement",en:"Cell biology, geology and environmental basics"},
    "الطاقة، الوراثة، الجيولوجيا الكبرى": {fr:"Énergie, génétique, grandes structures",en:"Energy, genetics and major geology topics"},
    "استعد للوطني بالامتحانات والتصحيحات": {fr:"Prépare le national : examens et corrigés",en:"Prepare for national exams with past papers and solutions"},
    "درس وملف تعليمي": {fr:"Cours et ressources",en:"Lessons and learning resources"},
    "تمرين للتدرب": {fr:"Exercices pour s’entraîner",en:"Practice exercises"},
    "امتحان وطني وجهوي": {fr:"Examens nationaux et régionaux",en:"National and regional exams"},
    "اختبار تفاعلي": {fr:"Quiz interactifs",en:"Interactive quizzes"},
    "دروس شاملة": {fr:"Cours complets",en:"Comprehensive lessons"},
    "محتوى تعليمي منظم لجميع المستويات": {fr:"Contenu éducatif organisé pour tous les niveaux",en:"Organized learning content for all grade levels"},
    "تمارين متنوعة": {fr:"Exercices variés",en:"A variety of exercises"},
    "تمارين محلولة لمساعدتك على الفهم": {fr:"Exercices corrigés pour vous aider à comprendre",en:"Solved exercises to help you understand"},
    "امتحانات وطنية": {fr:"Examens nationaux",en:"National exams"},
    "امتحانات السنوات السابقة مرتبة حسب السنة": {fr:"Sujets des années précédentes classés par année",en:"Past exams organized by year"},
    "ثنائية اللغة": {fr:"Bilingue",en:"Bilingual"},
    "محتوى بالعربية والفرنسية": {fr:"Contenu en arabe et en français",en:"Content in Arabic and French"},
    "🆕 آخر الإضافات": {fr:"🆕 Derniers ajouts",en:"🆕 Latest additions"},
    "رسالة تربوية ورؤية رقمية": {fr:"Engagement pédagogique et vision numérique",en:"An educational mission and a digital vision"},
    "عن صاحب الموقع": {fr:"À propos du fondateur",en:"About the Founder"},
    "الأستاذ عبد الحق أيت النجار": {fr:"M. Abdelhaq Ait Enajar",en:"Mr. Abdelhaq Ait Enajar"},
    "أستاذ التعليم الثانوي التأهيلي": {fr:"Professeur de l’enseignement secondaire qualifiant",en:"Upper-secondary school teacher"},
    "مؤسس منصة GO SVT Maroc، وهي مبادرة تربوية رقمية تهدف إلى تطوير تعلم وتعليم علوم الحياة والأرض بالمغرب، من خلال توفير موارد تعليمية منظمة ومتاحة للتلاميذ والأساتذة.": {fr:"Fondateur de GO SVT Maroc, une initiative éducative numérique qui vise à enrichir l’apprentissage et l’enseignement des Sciences de la Vie et de la Terre au Maroc, en mettant à disposition des ressources pédagogiques structurées pour les élèves et les enseignants.",en:"Founder of GO SVT Maroc, a digital education initiative that supports the teaching and learning of Life and Earth Sciences in Morocco by providing organized learning resources for students and teachers."},
    "جاءت فكرة المنصة انطلاقاً من الرغبة في توظيف التكنولوجيا لخدمة المدرسة، وجمع الدروس والتمارين والامتحانات والموارد التربوية في فضاء واحد يساعد على التعلم الذاتي وتبادل الخبرات.": {fr:"La plateforme est née de la volonté de mettre le numérique au service de l’école, en réunissant cours, exercices, examens et ressources pédagogiques dans un espace qui encourage l’autonomie et le partage des pratiques.",en:"The platform grew from a desire to use technology in support of education by bringing lessons, exercises, exams and teaching resources together in one place to encourage independent learning and the exchange of experience."},
    "رؤيتنا": {fr:"Notre vision",en:"Our Vision"},
    "تعليم رقمي حديث، متاح للجميع، يجعل تعلم علوم الحياة والأرض أكثر تفاعلاً وفعالية.": {fr:"Un enseignement numérique moderne et accessible à tous, pour rendre l’apprentissage des SVT plus interactif et plus efficace.",en:"Modern digital education, accessible to everyone, making Life and Earth Sciences more interactive and effective to learn."},
    "📚 الدروس": {fr:"📚 Cours",en:"📚 Lessons"},
    "✏️ التمارين": {fr:"✏️ Exercices",en:"✏️ Exercises"},
    "📝 الامتحانات": {fr:"📝 Examens",en:"📝 Exams"},
    "الامتحانات الوطنية والجهوية مرتبة حسب السنة والدورة": {fr:"Examens nationaux et régionaux classés par année et par session",en:"National and regional exams organized by year and session"},
    "❓ اختبارات تفاعلية": {fr:"❓ Quiz interactifs",en:"❓ Interactive quizzes"},
    "اختبر معلوماتك واحصل على تصحيح فوري": {fr:"Testez vos connaissances avec une correction immédiate",en:"Test your knowledge and get instant feedback"},
    "📋 الجذاذات": {fr:"📋 Fiches pédagogiques",en:"📋 Lesson plans"},
    "📝 الملخصات": {fr:"📝 Résumés",en:"📝 Summaries"},
    "ملخصات واضحة ومركزة للمراجعة": {fr:"Résumés clairs et concis pour réviser",en:"Clear, concise revision summaries"},
    "📄 الوثائق التربوية": {fr:"📄 Documents pédagogiques",en:"📄 Educational documents"},
    "البرامج الرسمية، التوجيهات التربوية، الأطر المرجعية...": {fr:"Programmes officiels, orientations pédagogiques, cadres de référence...",en:"Official curricula, educational guidelines and reference frameworks..."},
    "🌐 الموارد المدرسية": {fr:"🌐 Ressources scolaires",en:"🌐 School resources"},
    "كتب، مراجع، وموارد رقمية": {fr:"Manuels, références et ressources numériques",en:"Books, references and digital resources"},
    "⭐ متفرقات": {fr:"⭐ Divers",en:"⭐ Miscellaneous"},
    "نصائح دراسية، توجيه، مسابقات...": {fr:"Conseils d'étude, orientation, concours...",en:"Study tips, guidance and competitions..."},
    "⭐ مراجعتي": {fr:"⭐ Ma révision",en:"⭐ My Revision"},
    "المفضلة، الملفات المحفوظة بدون إنترنت، وملاحظاتك الشخصية. تُحفظ في هذا الجهاز فقط.": {fr:"Vos favoris, fichiers hors ligne et notes personnelles. Enregistrés uniquement sur cet appareil.",en:"Your favorites, offline files and personal notes. These are saved on this device only."},
    "👤 مساحتي": {fr:"👤 Mon espace",en:"👤 My Space"},
    "🧬 مختبر التطور التفاعلي": {fr:"🧬 Laboratoire interactif de l’évolution",en:"🧬 Interactive Evolution Lab"},
    "أنجز محاكاة الانتقاء الطبيعي والانحراف الوراثي، واضبط البيئة وحجم الجماعة وتابع تغير تواتر الصفات عبر الأجيال.": {fr:"Simulez la sélection naturelle et la dérive génétique. Modifiez l’environnement et la taille de la population, puis suivez les fréquences au fil des générations.",en:"Simulate natural selection and genetic drift. Adjust the environment and population size, then track how trait frequencies change across generations."},
    "🧬 افتح مختبر التطور": {fr:"🧬 Ouvrir le laboratoire",en:"🧬 Open the Evolution Lab"},
    "📞 اتصل بنا": {fr:"📞 Contact",en:"📞 Contact Us"},
    "المستويات": {fr:"Niveaux",en:"Grade Levels"},
    "📤 شارك الموقع مع أصدقائك": {fr:"📤 Partager le site avec vos amis",en:"📤 Share the site with your friends"},
    "جميع الحقوق محفوظة.": {fr:"Tous droits réservés.",en:"All rights reserved."},
    "العادية": {fr:"Normale",en:"Regular"},
    "الاستدراكية": {fr:"Rattrapage",en:"Resit"},
    "بحث داخل الامتحانات": {fr:"Rechercher dans les examens",en:"Search exams"},
    "عنوان الملف أو السنة أو كلمة مفتاحية...": {fr:"Titre, année ou mot-clé...",en:"File title, year or keyword..."},
    "السنة": {fr:"Année",en:"Year"},
    "الدورة": {fr:"Session",en:"Session"},
    "نوع الملف": {fr:"Type",en:"File type"},
    "إعادة ضبط": {fr:"Réinitialiser",en:"Reset filters"},
    "لا توجد ملفات مطابقة.": {fr:"Aucun fichier correspondant.",en:"No matching files found."},
    "جديد": {fr:"Nouveau",en:"New"},
    "معلومات الامتحان": {fr:"Informations sur l’examen",en:"Exam information"},
    "معاينة": {fr:"Aperçu",en:"Preview"},
    "معاينة الصفحة الأولى": {fr:"Aperçu de la première page",en:"First-page preview"},
    "جاري إعداد المعاينة...": {fr:"Préparation de l’aperçu...",en:"Preparing preview..."},
    "فتح معاينة الصورة": {fr:"Ouvrir l’aperçu de l’image",en:"Open image preview"},
    "معاينة الملف المصور": {fr:"Aperçu du fichier image",en:"Image file preview"},
    "اضغط لمعاينة الصورة": {fr:"Cliquer pour agrandir",en:"Click to preview the image"},
    "تعذرت معاينة هذا الملف حالياً.": {fr:"Aperçu temporairement indisponible.",en:"This file cannot be previewed right now."},
    "لا توجد ملفات حالياً": {fr:"Aucun fichier disponible pour le moment",en:"No files available at the moment"},
    "ملفات مشتركة بين الشعب": {fr:"Ressources communes",en:"Resources shared across streams"},
    "حدث خطأ أثناء تحميل المحتوى. حاول لاحقاً.": {fr:"Erreur lors du chargement du contenu. Veuillez réessayer plus tard.",en:"An error occurred while loading the content. Please try again later."},
    "اكتب اسم درس أو اختر نوع المورد أو المستوى أو اللغة...": {fr:"Saisissez un titre ou choisissez un type, un niveau ou une langue...",en:"Enter a lesson title or choose a resource type, grade level or language..."},
    "لا توجد نتائج مطابقة لهذه الاختيارات": {fr:"Aucun résultat pour ces critères",en:"No results match these selections"},
    "توجد نتائج إضافية؛ دقّق البحث لتضييق النتائج": {fr:"Il existe d’autres résultats ; affinez les critères",en:"More results are available; refine your search to narrow them down"},
    "عدد النتائج:": {fr:"Résultats :",en:"Number of results:"},
    "تعذر البحث حالياً": {fr:"Recherche indisponible",en:"Search is currently unavailable"},
    "تعذر تحميل الصورة. تحقق من توفر الملف ثم أعد المحاولة.": {fr:"Impossible de charger cette image. Vérifiez que le fichier est disponible puis réessayez.",en:"The image could not be loaded. Check that the file is available and try again."},
    "كل الموارد": {fr:"Tous les types",en:"All resources"},
    "لتثبيت Go SVT Maroc على جهازك: اضغط زر المشاركة في Safari، ثم اختر «إضافة إلى الشاشة الرئيسية»، وبعدها اضغط «إضافة».": {fr:"Pour installer Go SVT Maroc : touchez Partager dans Safari, choisissez « Sur l’écran d’accueil », puis touchez « Ajouter ».",en:"To install Go SVT Maroc: tap Share in Safari, choose “Add to Home Screen”, then tap “Add”."},
    "لتثبيت التطبيق على iPhone أو iPad: افتح الموقع في Safari، اضغط زر المشاركة، ثم اختر «إضافة إلى الشاشة الرئيسية».": {fr:"Pour installer l’application sur iPhone ou iPad : ouvrez le site dans Safari, touchez Partager, puis « Sur l’écran d’accueil ».",en:"To install the app on iPhone or iPad: open the site in Safari, tap Share, then choose “Add to Home Screen”."},
    "لتثبيت التطبيق: افتح قائمة المتصفح (⋮ أو …) وابحث عن «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». يمكنك أيضاً استخدام رمز التثبيت بجانب شريط العنوان إذا ظهر.": {fr:"Pour installer l’application : ouvrez le menu du navigateur (⋮ ou …) et choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ». Une icône d’installation peut aussi apparaître près de la barre d’adresse.",en:"To install the app: open your browser menu (⋮ or …) and look for “Install app” or “Add to Home Screen”. You can also use the install icon next to the address bar if it appears."},
    "الوضع الليلي": {fr:"Mode sombre",en:"Dark mode"},
    "تثبيت التطبيق": {fr:"Installer l’application",en:"Install app"},
    "ابحث عن درس، تمرين، امتحان...": {fr:"Rechercher un cours, exercice, examen...",en:"Search for a lesson, exercise or exam..."},
    "فتح في نافذة جديدة ↗": {fr:"Ouvrir dans un nouvel onglet ↗",en:"Open in a new tab ↗"},
    "شكراً لك! تم إرسال رسالتك بنجاح.": {fr:"Merci ! Votre message a été envoyé avec succès.",en:"Thank you! Your message was sent successfully."},
    "تعذر تحميل معاينة الصورة": {fr:"Aperçu de l’image indisponible",en:"The image preview could not be loaded"},
    "جاري إعادة إعداد المعاينة...": {fr:"Nouvelle tentative de préparation...",en:"Retrying preview preparation..."},
    'متنوعات': {fr:'Divers',en:'Miscellaneous'},
    "فضاؤك العلمي،": {fr:"Votre espace scientifique,",en:"Your scientific space,"},
    "آفاق بلا حدود.": {fr:"Des horizons sans limites.",en:"Limitless horizons."},
    "منصة متكاملة تجمع التعلم الذكي، الموارد العلمية، التجارب الرقمية، والتواصل المهني. اكتشف فضاءك، تعلّم بإيقاعك، وتقدّم بثقة — من أول درس إلى التميز.": {fr:"Une plateforme intégrée réunissant apprentissage intelligent, ressources scientifiques, expériences numériques et communication professionnelle. Découvrez votre espace, apprenez à votre rythme et progressez en confiance.",en:"An integrated platform combining smart learning, scientific resources, digital experiments, and professional communication. Explore your space, learn at your own pace, and progress with confidence—from your first lesson to excellence."},
    "اكتشف فضاءات المنصة": {fr:"Découvrez les espaces de la plateforme",en:"Explore the platform"},
    "تصفح الموارد العلمية": {fr:"Parcourir les ressources scientifiques",en:"Browse scientific resources"},
    "رحلة تعلم متكاملة": {fr:"Un parcours d’apprentissage complet",en:"A complete learning journey"},
    "موارد · ممارسة · تتبع التقدم": {fr:"Ressources · Pratique · Suivi des progrès",en:"Resources · Practice · Progress tracking"},
    "العلم يبدأ بالفضول": {fr:"La science commence par la curiosité",en:"Science begins with curiosity"},
    "استكشف المعرفة بالتجربة والاكتشاف": {fr:"Explorez les connaissances par l’expérience et la découverte",en:"Explore knowledge through experimentation and discovery"},
    "محتوى منظم": {fr:"Contenu organisé",en:"Organized content"},
    "حسب المستوى والمسلك": {fr:"Par niveau et filière",en:"By grade level and track"},
    "تعلم نشط": {fr:"Apprentissage actif",en:"Active learning"},
    "تدرب وقيّم تقدمك": {fr:"Entraînez-vous et évaluez vos progrès",en:"Practice and assess your progress"},
    "علوم حية": {fr:"Sciences de la vie",en:"Life sciences"},
    "مختبرات وصور علمية": {fr:"Laboratoires et images scientifiques",en:"Laboratories and scientific images"},
    "تقدم مستمر": {fr:"Progression continue",en:"Continuous progress"},
    "مسارات للتطور والنجاح": {fr:"Des parcours vers le progrès et la réussite",en:"Paths to growth and success"},
    "اكتشف عوالم GO SVT": {fr:"Explorez GO SVT",en:"Explore GO SVT"},
    "المكتبة العلمية والموقع العام": {fr:"Bibliothèque scientifique et site principal",en:"Scientific library and main website"},
    "دروس وملخصات وتمارين مصححة وامتحانات وطنية وجهوية، مرتبة لتصل إلى المعلومة التي تحتاجها بسرعة.": {fr:"Cours, résumés, exercices corrigés et examens nationaux et régionaux, organisés pour trouver rapidement l’information recherchée.",en:"Lessons, summaries, corrected exercises, and national and regional exams, organized so you can quickly find what you need."},
    "اكتشف آلاف فرص التعلم": {fr:"Découvrez des milliers d’occasions d’apprendre",en:"Discover thousands of learning opportunities"},
    "بيئة مدرسية رقمية للتلميذ والأستاذ وولي الأمر: تتبع، تواصل، تعلم ودعم.": {fr:"Un environnement scolaire numérique pour les élèves, les enseignants et les parents : suivi, communication, apprentissage et accompagnement.",en:"A digital school environment for students, teachers, and parents: tracking, communication, learning, and support."},
    "افتح فضاء المدرسة": {fr:"Accéder à l’espace scolaire",en:"Open the school space"},
    "مساحة مهنية لتبادل الخبرات والموارد التربوية والتواصل بين المدرسين.": {fr:"Un espace professionnel pour partager les expériences et les ressources pédagogiques et échanger entre enseignants.",en:"A professional space for sharing experience and educational resources and connecting teachers."},
    "تواصل وشارك المعرفة": {fr:"Échangez et partagez les connaissances",en:"Connect and share knowledge"},
    "مركز إدارة المنصة": {fr:"Centre d’administration de la plateforme",en:"Platform administration center"},
    "إدارة المحتوى والخدمات والحسابات وطلبات العضوية من فضاء مخصص للمسؤولين المعتمدين.": {fr:"Gérez les contenus, les services, les comptes et les demandes d’adhésion dans un espace réservé aux administrateurs autorisés.",en:"Manage content, services, accounts, and membership requests in a space reserved for authorized administrators."},
    "دخول مخصص للإدارة": {fr:"Accès réservé à l’administration",en:"Administrator access"},
    "مسارات إضافية": {fr:"Autres parcours",en:"More pathways"},
    "لتوسيع تجربتك": {fr:"Pour enrichir votre expérience",en:"Expand your experience"},
    "أدوات وموارد متخصصة تدعم التعلم والتطوير المهني والبحث العلمي.": {fr:"Des outils et ressources spécialisés pour soutenir l’apprentissage, le développement professionnel et la recherche scientifique.",en:"Specialized tools and resources supporting learning, professional development, and scientific research."},
    "خصوصيتك وأمانك أولاً.": {fr:"Votre confidentialité et votre sécurité avant tout.",en:"Your privacy and security come first."},
    "الوصول إلى الفضاءات الإدارية والمدرسية والمهنية يخضع للتحقق من الهوية والصلاحيات داخل كل خدمة. ظهور رابط لا يعني منح صلاحية الدخول.": {fr:"L’accès aux espaces administratifs, scolaires et professionnels nécessite une vérification de l’identité et des autorisations dans chaque service. La présence d’un lien ne donne pas automatiquement accès.",en:"Access to administrative, school, and professional areas requires identity and permission checks within each service. Seeing a link does not grant access."},
    "منصة للمعرفة العلمية والتعلم المستمر · ©": {fr:"Une plateforme de connaissances scientifiques et d’apprentissage continu · ©",en:"A platform for scientific knowledge and lifelong learning · ©"},
    "العودة إلى الموقع العام ↑": {fr:"Retour au site principal ↑",en:"Back to the main website ↑"},
    "تجاوز إلى المحتوى": {fr:"Passer au contenu",en:"Skip to content"},
    "الموقع العام": {fr:"Site principal",en:"Main website"},
    "ابدأ التعلم الآن": {fr:"Commencez à apprendre maintenant",en:"Start learning now"},
    "مختبر الخلية والوراثة": {fr:"Laboratoire de la cellule et de la génétique",en:"Cell and Genetics Lab"},
    "استكشف البنية العلمية من زوايا مختلفة": {fr:"Explorez les structures scientifiques sous différents angles",en:"Explore scientific structures from different angles"},
    "مختبر الخلية والوراثة ثلاثي الأبعاد": {fr:"Laboratoire 3D de la cellule et de la génétique",en:"3D Cell and Genetics Lab"},
    "دوّر النموذج، اختر البنية، واقرأ دورها. النماذج تمثيلات تعليمية مبسطة وليست صوراً مجهرية.": {fr:"Faites pivoter le modèle, sélectionnez une structure et découvrez son rôle. Il s’agit de représentations pédagogiques simplifiées, et non d’images microscopiques.",en:"Rotate the model, select a structure, and read about its function. These are simplified educational models, not microscope images."},
    "🌿 الخلية النباتية": {fr:"🌿 Cellule végétale",en:"🌿 Plant cell"},
    "🔬 الخلية الحيوانية": {fr:"🔬 Cellule animale",en:"🔬 Animal cell"},
    "جارٍ إعداد النموذج ثلاثي الأبعاد…": {fr:"Préparation du modèle 3D…",en:"Preparing the 3D model…"},
    "اسحب للتدوير · عجلة الفأرة للتقريب": {fr:"Faites glisser pour tourner · Molette pour zoomer",en:"Drag to rotate · Scroll to zoom"},
    "خلية حقيقية النواة تتميز بجدار خلوي وفجوة عصارية كبيرة وبلاستيدات خضراء.": {fr:"Une cellule eucaryote caractérisée par une paroi cellulaire, une grande vacuole et des chloroplastes.",en:"A eukaryotic cell characterized by a cell wall, a large vacuole, and chloroplasts."},
    "اختر أحد المكونات للتعرف على دوره.": {fr:"Sélectionnez un composant pour découvrir son rôle.",en:"Select a component to learn about its function."},
    "من المجهر إلى النموذج": {fr:"Du microscope au modèle",en:"From microscope to model"},
    "صور علمية حقيقية موثّقة": {fr:"Images scientifiques réelles et vérifiées",en:"Verified real scientific images"},
    "تعرض الصور عند توفر مصدر وترخيص ومؤلف موثقين.": {fr:"Les images sont affichées lorsque leur source, leur licence et leur auteur peuvent être vérifiés.",en:"Images are displayed when their source, license, and author can be verified."},
    "جارٍ تحميل فهرس الصور…": {fr:"Chargement du catalogue d’images…",en:"Loading the image catalogue…"},
    "العودة إلى مساحة التلميذ": {fr:"Retour à l’espace élève",en:"Back to the student space"},
    "حجم عادي": {fr:"Taille normale",en:"Normal size"},
    "تباين مريح": {fr:"Contraste confortable",en:"Comfort contrast"},
    "متابعة القراءة": {fr:"Continuer la lecture",en:"Continue reading"},
    "جارٍ تجهيز عارض الدرس…": {fr:"Préparation du lecteur de cours…",en:"Preparing the lesson viewer…"},
    "فضاء المراجعة المهنية": {fr:"Espace de préparation à l’examen professionnel",en:"Professional exam preparation space"},
    "فضاء المراجعة المهنية — يلزم تسجيل الدخول.": {fr:"Espace de révision professionnelle — connexion requise.",en:"Professional revision space — sign-in required."},
    "تصنيفات المكتبة": {fr:"Catégories de la bibliothèque",en:"Library categories"},
    "مشاركة مورد": {fr:"Partager une ressource",en:"Share a resource"},
    "دخول الأساتذة": {fr:"Connexion des enseignants",en:"Teacher sign-in"},
    "انضم إلى مجتمع الأساتذة": {fr:"Rejoindre la communauté des enseignants",en:"Join the Teachers’ Community"},
    "اكتشف المكتبة": {fr:"Découvrir la bibliothèque",en:"Explore the library"},
    "مكتبة تربوية مشتركة": {fr:"Bibliothèque pédagogique partagée",en:"Shared educational library"},
    "موارد يشاركها مدير المنصة والأساتذة.": {fr:"Ressources partagées par l’administrateur de la plateforme et les enseignants.",en:"Resources shared by the platform administrator and teachers."},
    "مساهماتك المهنية": {fr:"Vos contributions professionnelles",en:"Your professional contributions"},
    "ارفع ملفاتك ونظمها وشاركها.": {fr:"Téléversez, organisez et partagez vos fichiers.",en:"Upload, organize, and share your files."},
    "مجتمع محمي": {fr:"Une communauté protégée",en:"A protected community"},
    "الدخول والتحميل للأعضاء المقبولين فقط.": {fr:"L’accès et les téléchargements sont réservés aux membres approuvés.",en:"Access and downloads are restricted to approved members."},
    "تصفح المكتبة حسب التصنيف": {fr:"Parcourir la bibliothèque par catégorie",en:"Browse the library by category"},
    "اختر مجالاً لفتح صفحة الموارد المرتبطة به مباشرة.": {fr:"Choisissez un domaine pour accéder directement aux ressources associées.",en:"Choose a field to open its related resources directly."},
    "الأطر المرجعية والوثائق الرسمية": {fr:"Cadres de référence et documents officiels",en:"Reference frameworks and official documents"},
    "الدروس والموارد العلمية والأنشطة التعليمية": {fr:"Cours, ressources scientifiques et activités pédagogiques",en:"Lessons, scientific resources, and learning activities"},
    "الجذاذات التربوية والتخطيط للحصص": {fr:"Fiches pédagogiques et planification des séances",en:"Lesson plans and session planning"},
    "عروض PowerPoint والوسائط": {fr:"Présentations PowerPoint et médias",en:"PowerPoint presentations and media"},
    "التصحيحات وسلم التنقيط": {fr:"Corrigés et barèmes de notation",en:"Answer keys and grading rubrics"},
    "التخطيط والتوزيع السنوي": {fr:"Planification et répartition annuelles",en:"Annual planning and distribution"},
    "وثائق الأستاذ المهنية": {fr:"Documents professionnels de l’enseignant",en:"Professional teacher documents"},
    "التكوين والتطوير المهني": {fr:"Formation et développement professionnels",en:"Professional training and development"},
    "الموارد التي لا تنتمي إلى تصنيف آخر": {fr:"Ressources n’appartenant à aucune autre catégorie",en:"Resources that do not fit another category"},
    "المكتبة التربوية المشتركة": {fr:"Bibliothèque pédagogique partagée",en:"Shared educational library"},
    "تصفح الموارد التي نشرها المدير والأساتذة الأعضاء.": {fr:"Parcourez les ressources publiées par l’administrateur et les enseignants membres.",en:"Browse resources published by the administrator and teacher members."},
    "طريقة التصفح": {fr:"Mode de navigation",en:"Browse mode"},
    "كل الموارد": {fr:"Toutes les ressources",en:"All resources"},
    "موارد عامة": {fr:"Ressources générales",en:"General resources"},
    "غير محددة المستوى": {fr:"Niveau non spécifié",en:"Unspecified level"},
    "مسح البحث": {fr:"Effacer la recherche",en:"Clear search"},
    "إعادة ضبط الفلاتر": {fr:"Réinitialiser les filtres",en:"Reset filters"},
    "سجّل الدخول إلى مجتمع الأساتذة للاطلاع على الموارد المشتركة.": {fr:"Connectez-vous à la communauté des enseignants pour consulter les ressources partagées.",en:"Sign in to the Teachers’ Community to view shared resources."},
    "تحميل المزيد من الموارد": {fr:"Charger plus de ressources",en:"Load more resources"},
    "موردك قد يفيد زميلاً آخر": {fr:"Votre ressource peut aider un autre collègue",en:"Your resource may help another colleague"},
    "شارك عرضاً أو جذاذة أو فرضاً أو مرجعاً علمياً، وساهم في إثراء المكتبة المهنية المشتركة.": {fr:"Partagez une présentation, une fiche pédagogique, un devoir ou une référence scientifique et contribuez à enrichir la bibliothèque professionnelle commune.",en:"Share a presentation, lesson plan, test, or scientific reference and help enrich the shared professional library."},
    "مساحتي المهنية": {fr:"Mon espace professionnel",en:"My professional space"},
    "ملفاتي": {fr:"Mes fichiers",en:"My files"},
    "مواردي المفضلة": {fr:"Mes favoris",en:"My favorites"},
    "دليل الأساتذة": {fr:"Annuaire des enseignants",en:"Teacher directory"},
    "ملفي المهني": {fr:"Mon profil professionnel",en:"My professional profile"},
    "حالة العضوية": {fr:"Statut d’adhésion",en:"Membership status"},
    "إدارة المجتمع": {fr:"Gestion de la communauté",en:"Community management"},
    "إجمالي ملفاتي": {fr:"Nombre total de fichiers",en:"Total files"},
    "موارد مشتركة": {fr:"Ressources partagées",en:"Shared resources"},
    "ملفات خاصة": {fr:"Fichiers privés",en:"Private files"},
    "ملفات مخفية": {fr:"Fichiers masqués",en:"Hidden files"},
    "موارد في المفضلة": {fr:"Ressources favorites",en:"Favorite resources"},
    "البحث في ملفاتي": {fr:"Rechercher dans mes fichiers",en:"Search my files"},
    "عرض ملفاتي": {fr:"Afficher mes fichiers",en:"View my files"},
    "ترتيب ملفاتي": {fr:"Trier mes fichiers",en:"Sort my files"},
    "تحميل المزيد من ملفاتي": {fr:"Charger plus de mes fichiers",en:"Load more of my files"},
    "موارد مشتركة حفظتها للعودة إليها لاحقاً.": {fr:"Ressources partagées enregistrées pour les consulter ultérieurement.",en:"Shared resources you saved to revisit later."},
    "سجّل الدخول لعرض مواردك المحفوظة.": {fr:"Connectez-vous pour afficher vos ressources enregistrées.",en:"Sign in to view your saved resources."},
    "تحميل المزيد من المفضلة": {fr:"Charger plus de favoris",en:"Load more favorites"},
    "أكمل ملفك المهني ودوّن خبراتك": {fr:"Complétez votre profil professionnel et renseignez vos expériences",en:"Complete your professional profile and record your experience"},
    "إظهار ملفي في دليل الأساتذة": {fr:"Afficher mon profil dans l’annuaire des enseignants",en:"Show my profile in the teacher directory"},
    "الاسم المعروض": {fr:"Nom affiché",en:"Display name"},
    "الصفة المهنية": {fr:"Fonction professionnelle",en:"Professional title"},
    "المؤسسة": {fr:"Établissement",en:"Institution"},
    "المدينة": {fr:"Ville",en:"City"},
    "الجهة": {fr:"Région",en:"Region"},
    "نبذة مهنية": {fr:"Présentation professionnelle",en:"Professional bio"},
    "المستويات التي تدرّسها": {fr:"Niveaux enseignés",en:"Levels you teach"},
    "المسالك": {fr:"Filières",en:"Tracks"},
    "اهتماماتك التربوية": {fr:"Vos centres d’intérêt pédagogiques",en:"Your educational interests"},
    "مهاراتك": {fr:"Vos compétences",en:"Your skills"},
    "حفظ الملف المهني": {fr:"Enregistrer le profil professionnel",en:"Save professional profile"},
    "تعرّف على اهتمامات وخبرات زملائك في مجتمع الأساتذة.": {fr:"Découvrez les centres d’intérêt et l’expérience de vos collègues dans la communauté des enseignants.",en:"Discover your colleagues’ interests and experience in the Teachers’ Community."},
    "طلبات النشر في الموقع العام": {fr:"Demandes de publication sur le site principal",en:"Publication requests for the main website"},
    "راجع طلبات الأساتذة الذين وافقوا صراحةً على نشر مواردهم.": {fr:"Examinez les demandes des enseignants ayant expressément accepté la publication de leurs ressources.",en:"Review requests from teachers who have explicitly agreed to publish their resources."},
    "إدارة الموارد": {fr:"Gestion des ressources",en:"Resource management"},
    "البحث في جميع الموارد": {fr:"Rechercher dans toutes les ressources",en:"Search all resources"},
    "حالة المورد": {fr:"Statut de la ressource",en:"Resource status"},
    "تصنيف المورد": {fr:"Catégorie de ressource",en:"Resource category"},
    "إعادة ضبط": {fr:"Réinitialiser",en:"Reset"},
    "سجل نشاط الإدارة": {fr:"Journal d’activité de l’administration",en:"Administration activity log"},
    "تتبّع عمليات الموارد مع اسم المنفذ ووقت العملية والتغييرات المسجلة.": {fr:"Suivez les opérations sur les ressources, avec le nom de l’auteur, l’heure et les modifications enregistrées.",en:"Track resource operations, including the actor, time, and recorded changes."},
    "تحديث السجل": {fr:"Actualiser le journal",en:"Refresh log"},
    "البحث في سجل النشاط": {fr:"Rechercher dans le journal d’activité",en:"Search activity log"},
    "البحث باسم منفذ العملية": {fr:"Rechercher par nom d’opérateur",en:"Search by operator name"},
    "من تاريخ": {fr:"À partir du",en:"From date"},
    "إلى تاريخ": {fr:"Jusqu’au",en:"To date"},
    "تصفية حسب نوع العملية": {fr:"Filtrer par type d’opération",en:"Filter by operation type"},
    "مجتمع مهني للتعاون وتبادل موارد علوم الحياة والأرض.": {fr:"Une communauté professionnelle dédiée à la collaboration et au partage de ressources en sciences de la vie et de la Terre.",en:"A professional community for collaboration and sharing Life and Earth Sciences resources."},
    "العودة إلى الموقع الرئيسي": {fr:"Retour au site principal",en:"Back to the main website"},
    "الانضمام إلى مجتمع الأساتذة": {fr:"Rejoindre la communauté des enseignants",en:"Join the Teachers’ Community"},
    "تسجيل جديد": {fr:"Créer un compte",en:"Register"},
    "مشاركة مورد تربوي": {fr:"Partager une ressource pédagogique",en:"Share an educational resource"},
    "عنوان الوثيقة": {fr:"Titre du document",en:"Document title"},
    "وصف مختصر": {fr:"Brève description",en:"Short description"},
    "التصنيف": {fr:"Catégorie",en:"Category"},
    "لغة المورد": {fr:"Langue de la ressource",en:"Resource language"},
    "السنة الدراسية": {fr:"Année scolaire",en:"Academic year"},
    "الفصل أو الدرس": {fr:"Unité ou leçon",en:"Unit or lesson"},
    "المحور": {fr:"Axe",en:"Topic"},
    "اختر ملفاً": {fr:"Choisir un fichier",en:"Choose a file"},
    "رفع وحفظ الوثيقة": {fr:"Téléverser et enregistrer le document",en:"Upload and save document"},
    "تعديل بيانات الوثيقة": {fr:"Modifier les informations du document",en:"Edit document details"},
    "حفظ التعديلات": {fr:"Enregistrer les modifications",en:"Save changes"},
    "الخلية النباتية": {fr:"Cellule végétale",en:"Plant cell"},
    "الخلية الحيوانية": {fr:"Cellule animale",en:"Animal cell"}
  };

  function getLanguage() {
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (LANGS.indexOf(saved) >= 0) return saved;
      // Migrate the former homepage language preference without losing it.
      var legacy = localStorage.getItem('gosvt-lang');
      if (LANGS.indexOf(legacy) >= 0) return legacy;
    } catch (e) {}
    return 'ar';
  }
  var current = getLanguage();

  function translate(value, lang) {
    var source = String(value == null ? '' : value);
    var key = source.trim();
    if (!key) return value;
    if (lang === 'ar') return source;
    var item = dict[key];
    if (item && item[lang]) return source.replace(key, item[lang]);

    // Preserve leading/trailing symbols (including emoji icons) around a
    // translatable label, e.g. "📚 الدروس" or "✓ تم الحفظ بنجاح".
    var match = key.match(/^([^\\p{L}\\p{N}]*)([\\p{L}\\p{N}][\\s\\S]*?[\\p{L}\\p{N}])([^\\p{L}\\p{N}]*)$/u);
    if (match) {
      var wrapped = dict[match[2].trim()];
      if (wrapped && wrapped[lang]) return source.replace(key, match[1] + wrapped[lang] + match[3]);
    }
    return value;
  }
  function applyElement(el, lang) {
    if (!el || el.nodeType !== 1) return;
    // Support both the legacy data-ar/data-fr attributes and the homepage's
    // data-lang-ar/data-lang-fr attributes. The latter were previously ignored,
    // leaving many homepage headings in Arabic after switching to French.
    if (el.hasAttribute('data-ar') || el.hasAttribute('data-lang-ar')) {
      var prefix = el.hasAttribute('data-lang-ar') ? 'data-lang-' : 'data-';
      var arabicSource = el.getAttribute('data-lang-ar') || el.getAttribute('data-ar');
      var val = el.getAttribute(prefix + lang);
      // Never silently show French when English is selected. If a page element
      // has only Arabic/French attributes, use its Arabic source with the
      // shared dictionary for English; keep Arabic only when no translation
      // is available yet.
      if (val == null && lang === 'en' && arabicSource != null) {
        var englishValue = translate(arabicSource, 'en');
        val = englishValue !== arabicSource ? englishValue : arabicSource;
      }
      if (val == null && lang === 'ar') val = arabicSource;
      if (val != null) {
        if (el.children.length === 0) el.textContent = val;
        else {
          var directText = Array.prototype.filter.call(el.childNodes, function (node) { return node.nodeType === 3; });
          if (directText.length) { directText[0].nodeValue = val; directText.slice(1).forEach(function (node) { node.nodeValue = ''; }); }
          else el.insertBefore(document.createTextNode(val), el.firstChild);
        }
      }
    }
    if (el.tagName === 'INPUT' && /^(button|submit|reset)$/i.test(el.type)) {
      var inputOriginal = el.getAttribute('data-gosvt-original-value');
      if (inputOriginal == null) {
        inputOriginal = el.value;
        el.setAttribute('data-gosvt-original-value', inputOriginal);
      }
      el.value = translate(inputOriginal, lang);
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
      // If application code changed an existing text node since our last pass,
      // treat the new value as its fresh source text.
      if (!Object.prototype.hasOwnProperty.call(node, '__gosvtOriginal') ||
          (node.__gosvtLastApplied != null && node.nodeValue !== node.__gosvtLastApplied)) {
        node.__gosvtOriginal = node.nodeValue;
      }
      var original = node.__gosvtOriginal;
      var trimmed = original.trim();
      var translated = translate(trimmed, lang);
      var start = original.indexOf(trimmed);
      var nextValue = translated !== trimmed
        ? original.slice(0, start) + translated + original.slice(start + trimmed.length)
        : original;
      if (node.nodeValue !== nextValue) node.nodeValue = nextValue;
      node.__gosvtLastApplied = nextValue;
    });
  }
  function setLanguage(lang) {
    if (LANGS.indexOf(lang) < 0) return;
    current = lang;
    try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) {}
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    var languageControl = document.getElementById('gosvt-language-control');
    if (languageControl) languageControl.setAttribute('aria-label', lang === 'ar' ? 'اختيار اللغة' : (lang === 'fr' ? 'Sélecteur de langue' : 'Language selector'));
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
    // Replace the former two-language homepage button to avoid showing
    // two competing language controls in the same header.
    var legacyButton = document.querySelector('.lang-switcher');
    if (legacyButton) legacyButton.remove();
    var wrap = document.createElement('div');
    wrap.id = 'gosvt-language-control';
    wrap.setAttribute('aria-label', current === 'ar' ? 'اختيار اللغة' : (current === 'fr' ? 'Sélecteur de langue' : 'Language selector'));
    wrap.innerHTML = '<label for="gosvt-language-select" class="gosvt-language-label">🌐 <span>' + labels[current] + '</span></label><select id="gosvt-language-select"><option value="ar">العربية</option><option value="fr">Français</option><option value="en">English</option></select>';
    var style = document.createElement('style');
    style.textContent = '#gosvt-language-control{position:relative;inset:auto;z-index:2;display:inline-flex;align-items:center;justify-content:center;gap:6px;flex:0 0 auto;max-width:100%;margin-inline-start:10px;padding:6px 10px;border:1px solid rgba(24,60,43,.18);border-radius:8px;background:#ffc107;color:#183c2b;box-shadow:0 2px 7px rgba(24,60,43,.12);font:700 13px/1.25 system-ui,sans-serif;vertical-align:middle;transition:background-color .2s,box-shadow .2s}#gosvt-language-control:hover{background:#ffb300;box-shadow:0 3px 9px rgba(24,60,43,.16)}#gosvt-language-control select{width:auto;max-width:112px;min-width:0;border:0;border-radius:5px;background:transparent;color:#183c2b;padding:3px 2px;font:inherit;font-weight:700;cursor:pointer}#gosvt-language-control select option{background:#fff;color:#183c2b}#gosvt-language-control select:focus-visible{outline:2px solid #183c2b;outline-offset:2px}#gosvt-language-control .gosvt-language-label{white-space:nowrap}@media(max-width:520px){#gosvt-language-control{gap:3px;margin-inline-start:5px;padding:5px 7px;font-size:12px}#gosvt-language-control .gosvt-language-label span{display:none}#gosvt-language-control select{max-width:92px}}body[data-gosvt-language="ar"]{--gosvt-language-dir:rtl}';
    document.head.appendChild(style);
    // Prefer the real header action area so the language picker participates
    // in layout instead of floating above and obscuring page content.
    var host = document.querySelector('.header-actions, .topbar-actions, .navbar-actions');
    if (!host) {
      var header = document.querySelector('header .container, .header .container, header');
      host = header || document.body;
    }
    wrap.classList.add('gosvt-language-integrated');
    host.appendChild(wrap);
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
            // Re-translate text updated in place by app scripts/frameworks.
            if (record.type === 'characterData' && record.target && record.target.parentElement) {
              var changed = record.target;
              if (!Object.prototype.hasOwnProperty.call(changed, '__gosvtOriginal') ||
                  (changed.__gosvtLastApplied != null && changed.nodeValue !== changed.__gosvtLastApplied)) {
                changed.__gosvtOriginal = changed.nodeValue;
              }
              var original = changed.__gosvtOriginal || changed.nodeValue;
              var trimmed = original.trim();
              var translated = translate(trimmed, current);
              var start = original.indexOf(trimmed);
              var nextValue = translated !== trimmed
                ? original.slice(0, start) + translated + original.slice(start + trimmed.length)
                : original;
              if (changed.nodeValue !== nextValue) changed.nodeValue = nextValue;
              changed.__gosvtLastApplied = nextValue;
              return;
            }
            Array.prototype.forEach.call(record.addedNodes || [], function (node) {
              if (node.nodeType === 1) {
                applyElement(node, current);
                applyTextNodes(node, current);
              } else if (node.nodeType === 3 && node.nodeValue && node.nodeValue.trim()) {
                node.__gosvtOriginal = node.nodeValue;
                var translated = translate(node.__gosvtOriginal.trim(), current);
                var trimmedOriginal = node.__gosvtOriginal.trim();
                var start = node.__gosvtOriginal.indexOf(trimmedOriginal);
                var nextValue = translated !== trimmedOriginal
                  ? node.__gosvtOriginal.slice(0, start) + translated + node.__gosvtOriginal.slice(start + trimmedOriginal.length)
                  : node.__gosvtOriginal;
                node.nodeValue = nextValue;
                node.__gosvtLastApplied = nextValue;
              }
            });
          });
        });
      });
      observer.observe(document.body, { childList: true, characterData: true, subtree: true });
    }
  }
  window.GOSVTLanguage = { get: function () { return current; }, set: setLanguage, t: function (value) { return translate(value, current); }, languages: LANGS.slice() };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();