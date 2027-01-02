(() => {
  'use strict';
  const categories = [
    {key:'biology',icon:'🧬',ar:'مختبرات علوم الحياة',fr:'Laboratoires de biologie',descAr:'الخلية، التركيب الضوئي، جسم الإنسان، والتجارب',descFr:'Cellule, photosynthèse, corps humain et expériences'},
    {key:'learning',icon:'🧠',ar:'أدوات التعلم',fr:'Outils d’apprentissage',descAr:'مسارات التعلم، بطاقات الذاكرة، قاموس SVT، والتحديات',descFr:'Parcours, cartes mémoire, glossaire SVT et défis'},
    {key:'media',icon:'🖼️',ar:'المكتبة العلمية',fr:'Médiathèque scientifique',descAr:'الصور العلمية والموارد البصرية',descFr:'Images scientifiques et ressources visuelles'},
    {key:'tracking',icon:'📊',ar:'تتبعي وإنجازاتي',fr:'Suivi et progrès',descAr:'التقدم الدراسي، سجل النشاط، النتائج والأهداف',descFr:'Progression, activité, résultats et objectifs'}
  ];
  const tasks = {
    biology:[
      ['cell','استكشف الخلية','Explorer la cellule'],
      ['photosynthesis','مختبر التركيب الضوئي','Laboratoire de photosynthèse'],
      ['quiz','اختبر فهمك للخلية والتركيب الضوئي','Tester vos connaissances : cellule et photosynthèse'],
      ['human','أطلس أجهزة جسم الإنسان','Atlas des systèmes du corps humain'],
      ['microscope','المختبر المجهري','Laboratoire microscopique'],
      ['photo-experiment','تجربة التركيب الضوئي','Expérience de photosynthèse']
    ],
    learning:[
      ['paths','مسارات التعلم حسب المستوى','Parcours selon le niveau'],
      ['memory','بطاقات الذاكرة العلمية','Cartes mémoire scientifiques'],
      ['glossary','قاموس مصطلحات علوم الحياة والأرض','Glossaire des SVT'],
      ['personal-path','مساري الدراسي','Mon parcours d’apprentissage'],
      ['daily','تحدي اليوم','Défi du jour'],
      ['recommendations','توصيات التعلم','Recommandations d’apprentissage'],
      ['quick-access','الوصول السريع إلى الموارد','Accès rapide aux ressources']
    ],
    media:[['scientific-media','مكتبة الصور العلمية','Médiathèque scientifique']],
    tracking:[['activity','ملخص نشاطك الدراسي','Résumé de votre activité']]
  };
  const params = new URLSearchParams(location.search);
  const chosen = params.get('category');
  const grid = document.getElementById('category-grid');
  const title = document.getElementById('page-title');
  const intro = document.getElementById('page-intro');
  const back = document.getElementById('back-link');
  let language = params.get('lang') === 'fr' ? 'fr' : 'ar';

  function makeCard({icon='🔬',label,description,href,action}) {
    const link = document.createElement('a');
    link.className = 'gs-cat-card';
    link.href = href;
    const symbol = document.createElement('span');
    symbol.className = 'gs-cat-icon';
    symbol.setAttribute('aria-hidden','true');
    symbol.textContent = icon;
    const heading = document.createElement('h2');
    heading.textContent = label;
    link.append(symbol,heading);
    if (description) {
      const paragraph = document.createElement('p');
      paragraph.textContent = description;
      link.append(paragraph);
    }
    const badge = document.createElement('span');
    badge.className = 'gs-cat-task';
    badge.textContent = action;
    link.append(badge);
    return link;
  }

  function render() {
    const fr = language === 'fr';
    document.documentElement.lang = language;
    document.documentElement.dir = fr ? 'ltr' : 'rtl';
    title.textContent = chosen && tasks[chosen]
      ? (fr ? 'Activités et outils' : 'المهام والأنشطة')
      : (fr ? 'Catégories des activités' : 'تصنيفات مهام التلميذ');
    intro.textContent = chosen && tasks[chosen]
      ? (fr ? 'Choisissez une activité pour l’ouvrir dans votre espace élève.' : 'اختر مهمة لفتحها داخل مساحتي.')
      : (fr ? 'Choisissez une catégorie pour découvrir les activités disponibles dans votre espace élève.' : 'اختر صنفاً لاكتشاف المهام المرتبطة به، ثم افتح المهمة داخل مساحتي.');
    back.textContent = fr ? 'Retour à mon espace' : 'العودة إلى مساحتي';
    back.href = 'index.html?lang=' + language + '#student-space';
    grid.replaceChildren();
    if (chosen && tasks[chosen]) {
      tasks[chosen].forEach(task => {
        grid.append(makeCard({
          label:task[fr?2:1],
          href:'index.html?studentCategory='+encodeURIComponent(chosen)+'&studentTask='+encodeURIComponent(task[0])+'&lang='+language+'#student-space',
          action:fr?'Ouvrir l’activité →':'فتح المهمة ←'
        }));
      });
    } else {
      categories.forEach(category => {
        grid.append(makeCard({
          icon:category.icon,
          label:category[fr?'fr':'ar'],
          description:category[fr?'descFr':'descAr'],
          href:'student-task-categories.html?category='+encodeURIComponent(category.key)+'&lang='+language,
          action:fr?'Voir les activités →':'فتح التصنيف ←'
        }));
      });
    }
    document.querySelectorAll('.gs-cat-lang').forEach(button => {
      button.setAttribute('aria-pressed',String(button.dataset.lang===language));
    });
  }

  document.querySelectorAll('.gs-cat-lang').forEach(button => {
    button.addEventListener('click',() => {
      language = button.dataset.lang === 'fr' ? 'fr' : 'ar';
      render();
    });
  });
  render();
})();
