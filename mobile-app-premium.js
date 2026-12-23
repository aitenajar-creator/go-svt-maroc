(()=>{'use strict';
const dict={
fr:{
'ابحث عن خدمة أو فضاء...':'Rechercher un service ou un espace...','Apprendre · Partager · Réussir':'Apprendre · Partager · Réussir','معاً من أجل مدرسة متصلة وناجحة':'Ensemble pour une école connectée et performante','منصة تربوية':'Plateforme éducative',
'التطبيق المدرسي الموحد':'Plateforme scolaire intégrée','مدرستك الافتراضية،':'Votre école virtuelle,','في متناول يدك.':'à portée de main.','فضاء واحد للتعلم والتدريس والتواصل المدرسي، بواجهة تتكيف مع صلاحيات حسابك.':'Un espace unique pour apprendre, enseigner et communiquer, adapté à votre profil.',
'تسجيل الدخول':'Connexion','استعمل حسابك الحالي في GO SVT Maroc.':'Utilisez votre compte GO SVT Maroc.','البريد الإلكتروني':'Adresse e-mail','كلمة المرور':'Mot de passe','الدخول إلى التطبيق':'Accéder à la plateforme','مرحباً بك':'Bienvenue','المحادثات':'Messages','المدرسة':'École','التنبيهات':'Notifications','حسابي':'Mon compte','مراسلاتك المدرسية في واجهة واحدة. تظهر المحادثات المسموح بها وفق عضويتك في المؤسسة.':'Vos échanges scolaires dans un espace unique, selon vos autorisations.',
'خدمات المدرسة الافتراضية المتاحة حسب صفتك وعضويتك.':'Services disponibles selon votre rôle et votre établissement.','تنبيهات المدرسة':'Notifications scolaires','تحديث':'Actualiser','جارٍ تحميل التنبيهات...':'Chargement des notifications...','لا توجد تنبيهات جديدة.':'Aucune nouvelle notification.','حساب GO SVT Maroc':'Compte GO SVT Maroc','حسابك المدرسي مرتبط بخدمات المؤسسة.':'Votre compte est lié aux services de votre établissement.','إشعارات هذا الجهاز':'Notifications sur cet appareil','يمكنك تفعيل الإشعارات لتصلك التنبيهات حتى عندما لا يكون التطبيق مفتوحاً.':'Activez les notifications pour recevoir des alertes même lorsque la plateforme est fermée.','تفعيل إشعارات هذا الجهاز':'Activer les notifications','تحديث الحساب':'Actualiser le compte','تسجيل الخروج':'Déconnexion','فضاء التلميذ':'Espace élève','الدروس والواجبات والنتائج والحصص':'Cours, devoirs, résultats et séances','مكتبة علوم الحياة والأرض':'Bibliothèque SVT','الدروس والموارد والامتحانات':'Cours, ressources et examens','فضاء الأستاذ':'Espace enseignant','الأقسام والحضور والتقويمات':'Classes, présence et évaluations','مجتمع الأساتذة':'Communauté enseignante','الموارد والتبادل المهني':'Ressources et échanges professionnels','فضاء ولي الأمر':'Espace parents','متابعة الأبناء والحضور والنتائج المنشورة':'Suivi des enfants, présence et résultats','إدارة المدرسة':'Administration scolaire','تدبير المؤسسة والأقسام':'Gestion de l’établissement et des classes','المراسلات المدرسية':'Messagerie scolaire','المحادثات المباشرة مع أعضاء المؤسسة':'Échanges directs avec les membres de l’établissement','الموقع الرئيسي':'Site principal','الدروس والموارد التعليمية':'Cours et ressources pédagogiques','تلميذ(ة)':'Élève','أستاذ(ة)':'Enseignant(e)','ولي الأمر':'Parent','الإدارة':'Administration','إدارة المؤسسة':'Direction de l’établissement','جارٍ التحقق...':'Vérification...','تعذر تحميل التطبيق.':'Impossible de charger la plateforme.'
},
en:{
'ابحث عن خدمة أو فضاء...':'Search services and spaces...','Apprendre · Partager · Réussir':'Learn · Share · Succeed','معاً من أجل مدرسة متصلة وناجحة':'Together for a connected, successful school','منصة تربوية':'Education platform',
'التطبيق المدرسي الموحد':'Unified School Platform','مدرستك الافتراضية،':'Your virtual school,','في متناول يدك.':'within reach.','فضاء واحد للتعلم والتدريس والتواصل المدرسي، بواجهة تتكيف مع صلاحيات حسابك.':'One place to learn, teach and communicate, adapted to your account.',
'تسجيل الدخول':'Sign in','استعمل حسابك الحالي في GO SVT Maroc.':'Use your existing GO SVT Maroc account.','البريد الإلكتروني':'Email address','كلمة المرور':'Password','الدخول إلى التطبيق':'Open platform','مرحباً بك':'Welcome','المحادثات':'Messages','المدرسة':'School','التنبيهات':'Notifications','حسابي':'My account','مراسلاتك المدرسية في واجهة واحدة. تظهر المحادثات المسموح بها وفق عضويتك في المؤسسة.':'Your school conversations in one place, based on your membership.',
'خدمات المدرسة الافتراضية المتاحة حسب صفتك وعضويتك.':'Services available according to your role and school membership.','تنبيهات المدرسة':'School notifications','تحديث':'Refresh','جارٍ تحميل التنبيهات...':'Loading notifications...','لا توجد تنبيهات جديدة.':'No new notifications.','حساب GO SVT Maroc':'GO SVT Maroc account','حسابك المدرسي مرتبط بخدمات المؤسسة.':'Your school account is connected to your institution services.','إشعارات هذا الجهاز':'Device notifications','يمكنك تفعيل الإشعارات لتصلك التنبيهات حتى عندما لا يكون التطبيق مفتوحاً.':'Enable notifications to receive alerts while the app is closed.','تفعيل إشعارات هذا الجهاز':'Enable notifications','تحديث الحساب':'Refresh account','تسجيل الخروج':'Sign out','فضاء التلميذ':'Student space','الدروس والواجبات والنتائج والحصص':'Lessons, assignments, results and classes','مكتبة علوم الحياة والأرض':'Life and Earth Sciences library','الدروس والموارد والامتحانات':'Lessons, resources and exams','فضاء الأستاذ':'Teacher space','الأقسام والحضور والتقويمات':'Classes, attendance and assessments','مجتمع الأساتذة':'Teacher community','الموارد والتبادل المهني':'Resources and professional exchange','فضاء ولي الأمر':'Parent space','متابعة الأبناء والحضور والنتائج المنشورة':'Children, attendance and published results','إدارة المدرسة':'School administration','تدبير المؤسسة والأقسام':'Manage school and classes','المراسلات المدرسية':'School messaging','المحادثات المباشرة مع أعضاء المؤسسة':'Direct conversations with school members','الموقع الرئيسي':'Main website','الدروس والموارد التعليمية':'Lessons and learning resources','تلميذ(ة)':'Student','أستاذ(ة)':'Teacher','ولي الأمر':'Parent','الإدارة':'Administration','إدارة المؤسسة':'School management','جارٍ التحقق...':'Signing in...','تعذر تحميل التطبيق.':'Unable to load the platform.'
}};
let language='ar';
const originals=new WeakMap(),attributeOriginals=new WeakMap();
const translateText=root=>{
const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
for(const node of nodes){
 if(!originals.has(node))originals.set(node,node.nodeValue);
 const source=originals.get(node),trimmed=source.trim();
 if(!trimmed)continue;
 const translated=language==='ar'?source:(dict[language]?.[trimmed]!==undefined?source.replace(trimmed,dict[language][trimmed]):source);
 node.nodeValue=translated;
}
root.querySelectorAll('[placeholder],[aria-label],[title]').forEach(el=>['placeholder','aria-label','title'].forEach(attr=>{
 const key=attr,store=attributeOriginals.get(el)||{};
 if(!(key in store))store[key]=el.getAttribute(key);
 attributeOriginals.set(el,store);
 const source=store[key];if(source!==null)el.setAttribute(key,language==='ar'?source:(dict[language]?.[source]||source));
}));
};
function applyLanguage(value){
language=value;document.documentElement.lang=value;document.documentElement.dir=value==='ar'?'rtl':'ltr';
document.querySelectorAll('[data-i18n-original]').forEach(el=>{el.textContent=el.dataset.i18nOriginal;});
translateText(document.body);
}
function setup(){
const main=document.querySelector('main.app');if(!main)return;
const side=document.createElement('aside');side.id='premium-sidebar';
side.innerHTML='<div class="side-brand"><span class="side-mark">⚗</span><span class="side-name">GO SVT Maroc<small>SCIENCE · LEARNING · PROGRESS</small></span></div><nav aria-label="Main navigation"><button class="active" data-premium-view="home"><span class="side-icon">⌂</span><span>الرئيسية</span></button><button data-premium-view="school"><span class="side-icon">▣</span><span>المدرسة</span></button><button data-premium-view="chats"><span class="side-icon">⌂</span><span>المحادثات</span></button><button data-premium-view="notifications"><span class="side-icon">♧</span><span>التنبيهات</span><span id="premium-notification-badge" class="side-badge hidden">0</span></button><button data-premium-view="account"><span class="side-icon">◉</span><span>حسابي</span></button></nav><div class="side-foot">معاً من أجل مدرسة متصلة وناجحة<br>GO SVT Maroc · منصة تربوية</div>';
document.body.insertBefore(side,main);
const toolbar=document.createElement('div');toolbar.id='premium-toolbar';toolbar.innerHTML='<div class="search-wrap"><span class="search-icon">⌕</span><input id="workspace-search" type="search" placeholder="ابحث عن خدمة أو فضاء..." aria-label="بحث"></div><select id="workspace-language" aria-label="Language"><option value="ar">العربية</option><option value="fr">Français</option><option value="en">English</option></select>';
const top=main.querySelector('.top');top.appendChild(toolbar);
const user=document.createElement('span');user.className='tool-user';user.textContent='GO SVT Maroc';user.setAttribute('aria-label','الحساب');toolbar.appendChild(user);
const nav=side.querySelector('nav');
nav.addEventListener('click',e=>{const b=e.target.closest('[data-premium-view]');if(!b)return;document.querySelector('.app-nav [data-view="'+b.dataset.premiumView+'"]')?.click();nav.querySelectorAll('button').forEach(x=>x.classList.toggle('active',x===b));});
document.querySelector('.app-nav')?.addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(!b)return;nav.querySelectorAll('button').forEach(x=>x.classList.toggle('active',x.dataset.premiumView===b.dataset.view));});
document.getElementById('workspace-language').addEventListener('change',e=>applyLanguage(e.target.value));
const search=document.getElementById('workspace-search');
const searchStatus=document.createElement('p');searchStatus.id='workspace-search-status';searchStatus.className='search-status';searchStatus.setAttribute('role','status');searchStatus.setAttribute('aria-live','polite');searchStatus.hidden=true;
document.getElementById('school-view')?.insertBefore(searchStatus,document.getElementById('tiles'));
const runSearch=()=>{const q=search.value.trim().toLocaleLowerCase();const tiles=[...document.querySelectorAll('#tiles .tile')];let count=0;tiles.forEach(tile=>{const match=!q||tile.textContent.toLocaleLowerCase().includes(q);tile.hidden=!match;if(match)count++;});searchStatus.hidden=!q;searchStatus.textContent=q?(count?`عدد الخدمات المطابقة: ${count}`:'لا توجد خدمة مطابقة. جرّب كلمة أخرى أو امسح البحث.') :'';if(q)document.querySelector('.app-nav [data-view="school"]')?.click();};
search.addEventListener('input',runSearch);
search.addEventListener('keydown',e=>{if(e.key==='Escape'){search.value='';runSearch();search.blur();}});
const observer=new MutationObserver(records=>{if(language==='ar')return;for(const r of records){if(r.type==='childList')r.addedNodes.forEach(n=>{if(n.nodeType===Node.ELEMENT_NODE)translateText(n);else if(n.nodeType===Node.TEXT_NODE){if(!originals.has(n))originals.set(n,n.nodeValue);const source=originals.get(n),t=source.trim(),v=dict[language]?.[t];n.nodeValue=v!==undefined?source.replace(t,v):source;}});}});
observer.observe(document.body,{subtree:true,childList:true,characterData:false});
const initial=localStorage.getItem('gosvt-app-language');if(['ar','fr','en'].includes(initial)){document.getElementById('workspace-language').value=initial;applyLanguage(initial);}
document.getElementById('workspace-language').addEventListener('change',e=>localStorage.setItem('gosvt-app-language',e.target.value));
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});else setup();
})();