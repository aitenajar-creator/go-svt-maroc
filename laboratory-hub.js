(()=>{'use strict';
const root=document.getElementById('laboratory-hub');
if(!root||root.dataset.initialized==='true')return;
root.dataset.initialized='true';
const $=id=>document.getElementById(id);
const grid=$('lab-hub-grid'),search=$('lab-hub-search'),topic=$('lab-hub-topic'),kind=$('lab-hub-kind');
const visited=new Set();
let activeTopic='all';
const meta={
 'microscope-lab':['cell','investigation','microscope'],
 'cell-lab':['cell','investigation','cell'],
 'membrane-transport-lab':['cell','simulation','cell'],
 'dna-pairing-lab':['molecular','simulation','dna'],
 'transcription-lab':['molecular','simulation','dna'],
 'enzyme-lab':['molecular','investigation','enzyme'],
 'enzyme-factors-lab':['molecular','simulation','enzyme'],
 'photosynthesis-lab':['molecular','simulation','photosynthesis'],
 'genetics-lab':['molecular','simulation','genetics'],
 'geology-lab':['geology','investigation','geology'],
 'relative-dating-lab':['geology','assessment','geology'],
 'rock-cycle-lab':['geology','simulation','geology'],
 'ecosystem-lab':['ecology','simulation','ecology'],
 'ecosystem-balance':['ecology','assessment','ecology'],
 'food-web-explorer':['ecology','investigation','ecology'],
 'biodiversity-observer':['ecology','investigation','ecology'],
 'pollution-lab':['ecology','simulation','ecology'],
 'water-cycle-lab':['ecology','simulation','ecology'],
 'water-management-lab':['ecology','assessment','ecology'],
 'lab-quiz':['ecology','assessment','assessment'],
 'tectonic-model':['geology','simulation','geology'],
 'digestive-journey':['physiology','investigation','physiology'],
 'immune-response-lab':['physiology','simulation','physiology'],
 'scientific-data-lab':['data','investigation','assessment'],
 'innovation-studio':['innovation','investigation','assessment'],
 'science-challenges':['challenges','assessment','assessment']
};
const words={
 ar:{topics:{cell:'الخلية',molecular:'الوراثة والجزيئات',physiology:'وظائف الأعضاء',geology:'علوم الأرض',ecology:'البيئة',data:'تحليل البيانات',innovation:'الابتكار العلمي',challenges:'التحديات العلمية'},kinds:{simulation:'محاكاة ونموذج',investigation:'استكشاف علمي',assessment:'تقويم وتحدٍّ'},open:'فتح النشاط',visited:'تم فتحه في هذه الجلسة',items:'نشاطاً',none:'لا توجد أنشطة مطابقة',placeholder:'ابحث باسم التجربة أو المفهوم...',results:n=>'عرض '+n+' نشاطاً من أصل ',tag:'مختبر رقمي'},
 fr:{topics:{cell:'Cellule',molecular:'Génétique et molécules',physiology:'Physiologie',geology:'Sciences de la Terre',ecology:'Environnement',data:'Analyse des données',innovation:'Innovation scientifique',challenges:'Défis scientifiques'},kinds:{simulation:'Simulation et modèle',investigation:'Exploration scientifique',assessment:'Évaluation et défi'},open:'Ouvrir l’activité',visited:'Ouvert pendant cette session',items:'activités',none:'Aucune activité correspondante',placeholder:'Rechercher une expérience ou une notion...',results:n=>'Affichage de '+n+' activités sur ',tag:'Laboratoire numérique'},
 en:{topics:{cell:'Cell biology',molecular:'Genetics and molecules',physiology:'Physiology',geology:'Earth sciences',ecology:'Environment',data:'Data analysis',innovation:'Scientific innovation',challenges:'Science challenges'},kinds:{simulation:'Simulation and model',investigation:'Scientific exploration',assessment:'Assessment and challenge'},open:'Open activity',visited:'Opened in this session',items:'activities',none:'No matching activities',placeholder:'Search an experiment or concept...',results:n=>'Showing '+n+' of ',tag:'Digital laboratory'}
};
const locale=()=>words[(document.documentElement.lang||'ar').toLowerCase().slice(0,2)]||words.ar;
const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase();
const catalog=Object.keys(meta).map(id=>{
 const section=document.getElementById(id);
 if(!section)return null;
 const heading=section.querySelector(':scope > .gs-lab-section-heading h2, :scope > .gs-lab-section-heading h3, :scope > h2');
 const description=section.querySelector(':scope > .gs-lab-section-heading p');
 if(!heading)return null;
 const [domain,type,icon]=meta[id];
 return {id,section,title:heading.textContent.trim(),description:description?description.textContent.trim():'',domain,type,icon};
}).filter(Boolean);
const symbols={cell:'◉',molecular:'⌬',physiology:'♧',geology:'◈',ecology:'♧',data:'∑',innovation:'✦',challenges:'◇',assessment:'✓',microscope:'⌕',dna:'⌁',enzyme:'◇',photosynthesis:'☼'};
function make(tag,className,textValue){const el=document.createElement(tag);if(className)el.className=className;if(textValue!==undefined)el.textContent=textValue;return el;}
function render(){
 const t=locale(),term=normalize(search.value);
 const filtered=catalog.filter(item=>(activeTopic==='all'||item.domain===activeTopic)&&(kind.value==='all'||item.type===kind.value)&&(!term||normalize(item.title+' '+item.description+' '+t.topics[item.domain]+' '+t.kinds[item.type]).includes(term)));
 grid.replaceChildren();
 filtered.forEach(item=>{
  const card=make('article','gs-lab-catalog-card'+(visited.has(item.id)?' is-visited':''));
  const top=make('div','gs-lab-card-top');
  top.append(make('span','gs-lab-card-symbol',symbols[item.icon]||'◉'));
  const status=make('span','gs-lab-card-status',visited.has(item.id)?t.visited:t.tag);top.append(status);
  const title=make('h4','',item.title);
  const desc=make('p','gs-lab-card-description',item.description);
  const tags=make('div','gs-lab-card-tags');
  tags.append(make('span','gs-lab-card-tag',t.topics[item.domain]),make('span','gs-lab-card-tag is-type',t.kinds[item.type]));
  const link=make('a','gs-lab-card-link',t.open+' ↗');link.href='#'+item.id;link.setAttribute('aria-label',t.open+': '+item.title);
  card.append(top,title,desc,tags,link);grid.append(card);
 });
 $('lab-hub-total').textContent=String(catalog.length);
 $('lab-hub-results').textContent=t.results(filtered.length)+catalog.length;
 $('lab-hub-empty').hidden=filtered.length!==0;
 search.placeholder=t.placeholder;
 root.dataset.activityCount=String(catalog.length);
}
root.addEventListener('click',event=>{
 const link=event.target.closest('.gs-lab-card-link');
 if(!link)return;
 const id=link.getAttribute('href').slice(1);
 if(!meta[id])return;
 visited.add(id);
 const section=document.getElementById(id);
 if(section)section.dataset.labVisited='true';
 render();
});
root.querySelectorAll('[data-hub-topic]').forEach(button=>button.addEventListener('click',()=>{
 activeTopic=button.dataset.hubTopic;
 root.querySelectorAll('[data-hub-topic]').forEach(item=>{const selected=item===button;item.classList.toggle('is-active',selected);item.setAttribute('aria-pressed',String(selected));});
 topic.value=activeTopic;render();
}));
topic.addEventListener('change',()=>{activeTopic=topic.value;root.querySelectorAll('[data-hub-topic]').forEach(item=>{const selected=item.dataset.hubTopic===activeTopic;item.classList.toggle('is-active',selected);item.setAttribute('aria-pressed',String(selected));});render();});
kind.addEventListener('change',render);
search.addEventListener('input',render);
$('lab-hub-clear').addEventListener('click',()=>{search.value='';topic.value='all';kind.value='all';activeTopic='all';root.querySelectorAll('[data-hub-topic]').forEach(item=>{const selected=item.dataset.hubTopic==='all';item.classList.toggle('is-active',selected);item.setAttribute('aria-pressed',String(selected));});render();search.focus();});
const observer=new MutationObserver(records=>{if(records.some(record=>record.attributeName==='lang'))render();});
observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
render();
})();