/* Shared catalog for the 21 interactive stations in laboratory.html. */
(function () {
  'use strict';
  const stations = [
    { id: 'microscope-lab', title: 'محطة المجهر الافتراضي', titleFr: 'Station de microscope virtuel', level: 'TC', topic: 'cell', query: '' },
    { id: 'cell-lab', title: 'استكشاف الخلية', titleFr: 'Explorer la cellule', level: 'TC', topic: 'cell', query: '' },
    { id: 'dna-pairing-lab', title: 'بناء السلسلة المكملة للـADN', titleFr: 'Construire le brin complémentaire de l’ADN', level: '2BAC', topic: 'genetics', query: 'وراث' },
    { id: 'transcription-lab', title: 'من الـADN إلى البروتين: محاكاة الاستنساخ', titleFr: 'De l’ADN à la protéine : simulation de la transcription', level: '2BAC', topic: 'genetics', query: 'وراث' },
    { id: 'enzyme-lab', title: 'مختبر الإنزيمات: طابق الإنزيم مع ركيزته', titleFr: 'Laboratoire des enzymes : associez chaque enzyme à son substrat', level: '2BAC', topic: 'metabolism', query: 'التفاعلات' },
    { id: 'enzyme-factors-lab', title: 'محاكاة تأثير الحرارة ودرجة الحموضة على نشاط الإنزيم', titleFr: 'Simulation de l’effet de la température et du pH sur l’activité enzymatique', level: '2BAC', topic: 'metabolism', query: 'التفاعلات' },
    { id: 'photosynthesis-lab', title: 'محاكاة التركيب الضوئي', titleFr: 'Simulation de la photosynthèse', level: '1BAC', topic: 'plant', query: 'الضوئية' },
    { id: 'genetics-lab', title: 'مختبر الوراثة ومربع بانيت', titleFr: 'Laboratoire de génétique et carré de Punnett', level: '2BAC', topic: 'genetics', query: 'وراث' },
    { id: 'geology-lab', title: 'مختبر الطبقات والبنيات الجيولوجية', titleFr: 'Laboratoire des strates et structures géologiques', level: '1BAC', topic: 'geology', query: 'الجيولوجي' },
    { id: 'relative-dating-lab', title: 'تحدي التأريخ النسبي', titleFr: 'Défi de datation relative', level: '1BAC', topic: 'geology', query: 'الجيولوجي' },
    { id: 'rock-cycle-lab', title: 'محطة الدورة الصخرية', titleFr: 'Explorer le cycle des roches', level: '1BAC', topic: 'geology', query: 'الجيولوجي' },
    { id: 'ecosystem-lab', title: 'مختبر السلسلة الغذائية', titleFr: 'Laboratoire de la chaîne alimentaire', level: 'TC', topic: 'earth', query: 'النظام البيئي' },
    { id: 'ecosystem-balance', title: 'تحدي التوازن البيئي', titleFr: 'Défi de l’équilibre écologique', level: 'TC', topic: 'earth', query: 'التوازنات' },
    { id: 'food-web-explorer', title: 'استكشف الشبكة الغذائية', titleFr: 'Explorer le réseau alimentaire', level: 'TC', topic: 'earth', query: 'النظام البيئي' },
    { id: 'biodiversity-observer', title: 'مرصد التنوع البيولوجي', titleFr: 'Observatoire de la biodiversité', level: 'TC', topic: 'earth', query: 'البيئية' },
    { id: 'pollution-lab', title: 'مختبر التلوث البيئي', titleFr: 'Laboratoire de la pollution environnementale', level: 'TC', topic: 'earth', query: 'البيئية' },
    { id: 'water-cycle-lab', title: 'رحلة قطرة ماء: دورة الماء في الطبيعة', titleFr: 'Le voyage d’une goutte : le cycle de l’eau', level: 'TC', topic: 'earth', query: 'البيئية' },
    { id: 'water-management-lab', title: 'تحدي تدبير الموارد المائية', titleFr: 'Défi : gérer durablement les ressources en eau', level: 'TC', topic: 'earth', query: 'البيئية' },
    { id: 'lab-quiz', title: 'اختبر معلوماتك في تدبير الموارد المائية', titleFr: 'Testez vos connaissances sur la gestion de l’eau', level: 'TC', topic: 'earth', query: 'البيئية' },
    { id: 'tectonic-model', title: 'استكشف الصفائح التكتونية', titleFr: 'Explorez les plaques tectoniques', level: '1BAC', topic: 'geology', query: 'الجيولوجي' },
    { id: 'digestive-journey', title: 'رحلة الغذاء في الجهاز الهضمي', titleFr: 'Le trajet des aliments dans l’appareil digestif', level: 'TC', topic: 'nutrition', query: '' }
  ];
  const byId = Object.create(null);
  stations.forEach(station => { byId[station.id] = Object.freeze(station); });
  Object.freeze(stations);
  window.GoSVTLaboratoryCatalog = Object.freeze({ stations, byId });
})();
