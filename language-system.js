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
    'جميع الحقوق محفوظة': {fr:'Tous droits réservés',en:'All rights reserved'}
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