(function(){
 const labels={all:['الكل','Tout','All'],notes:['مذكرات وبلاغات','Notes et communiqués','Circulars and announcements'],jobs:['مباريات وتوظيف','Concours et recrutement','Competitions and recruitment'],exams:['امتحانات وتقويم','Examens et évaluation','Exams and assessment'],training:['تكوين مستمر','Formation continue','Continuing professional development'],school:['الحياة المدرسية','Vie scolaire','School life']};
 const savedLanguage=localStorage.getItem('gosvt-language')||localStorage.getItem('gosvt-lang')||'ar';
 let lang=['ar','fr','en'].includes(savedLanguage)?savedLanguage:'ar',category='all',items=[],officialHosts=new Set(['www.men.gov.ma','men.gov.ma','www.emploi-public.ma','emploi-public.ma']);
 const $=id=>document.getElementById(id);
 function t(ar,fr,en){return lang==='ar'?ar:lang==='fr'?fr:(en||fr)}
 function languageIndex(){return lang==='ar'?0:lang==='fr'?1:2}
 function updateLanguageUi(){
  document.documentElement.lang=lang;
  document.documentElement.dir=lang==='ar'?'rtl':'ltr';
  $('search').placeholder=t('ابحث في المستجدات...','Rechercher une actualité…','Search education updates…');
  $('search').setAttribute('aria-label',t('البحث في المستجدات','Rechercher une actualité','Search education updates'));
  $('lang-toggle').textContent=lang==='ar'?'Français':lang==='fr'?'English':'العربية';
  renderFilters();render();
 }
 function renderFilters(){ $('filters').innerHTML=Object.entries(labels).map(([key,v])=>'<button class="filter" type="button" data-category="'+key+'" aria-pressed="'+(category===key)+'">'+v[languageIndex()]+'</button>').join('');}
 function render(){
  const q=$('search').value.trim().toLocaleLowerCase();
  const allItems=items.filter(x=>{const d=new Date(x.date+'T23:59:59Z');return !Number.isNaN(d.getTime())&&d.getTime()<=Date.now()+86400000;});
  const validItems=allItems.filter(x=>$('archive-window').value==='all'||new Date(x.date+'T23:59:59Z').getTime()>=Date.now()-90*86400000);
  const shown=validItems.filter(x=>(category==='all'||x.category===category)&&(!q||[x.title_ar,x.title_fr,x.summary_ar,x.summary_fr,x.source].join(' ').toLocaleLowerCase().includes(q)));
  const sort=$('sort-order').value;
  shown.sort((a,b)=>sort==='oldest'?a.date.localeCompare(b.date):b.date.localeCompare(a.date));
  $('total-count').textContent=allItems.length;
  $('category-count').textContent=new Set(allItems.map(x=>x.category)).size;
  const latest=allItems.reduce((m,x)=>x.date>m?x.date:m,'');
  $('latest-date').textContent=latest?new Date(latest+'T00:00:00').toLocaleDateString(lang==='ar'?'ar-MA':lang==='fr'?'fr-FR':'en-GB'):'—';
  $('result-count').textContent=t(shown.length+' مستجد',shown.length+' actualité(s)',shown.length+' update(s)');
  $('feed-status').textContent=$('archive-window').value==='all'?t('يُعرض الأرشيف الكامل للإعلانات المؤرشفة.','Toutes les annonces archivées sont affichées.','The full archive of stored announcements is shown.'):t('تُعرض إعلانات آخر 90 يوماً؛ اختر الأرشيف الكامل للرجوع إلى المستجدات السابقة.','Les annonces des 90 derniers jours sont affichées ; choisissez les archives pour consulter les publications antérieures.','Showing the last 90 days; choose the full archive to view older updates.');
  const emptyTitle=validItems.length===0
   ?t('لا توجد إعلانات مدرجة حالياً. هذا لا يعني بالضرورة خلو المصادر الرسمية من المستجدات.','Aucune annonce n’est actuellement répertoriée. Cela ne signifie pas nécessairement que les sources officielles ne publient aucune actualité.','No announcements are currently listed. This does not necessarily mean that official sources have no updates.')
   :t('لا توجد نتائج تطابق البحث والتصنيف الحالي.','Aucun résultat ne correspond à la recherche et à la catégorie actuelles.','No results match the current search and category.');
  const emptyDetail=validItems.length===0
   ?t('لا توجد حالياً إعلانات اجتازت التحقق من نص الوثيقة الرسمية وتاريخها؛ راجع المصادر الرسمية أدناه إلى حين استئناف الجمع والتحقق.','La collecte automatique de certaines sources officielles est actuellement indisponible. Consultez les liens officiels ci-dessous ; les annonces seront ajoutées après vérification de leur contenu et de leur date.','Automatic collection from some official sources is currently unavailable. Please use the official links below; announcements will be added after their content and dates are verified.')
   :t('جرّب تغيير كلمات البحث أو اختيار تصنيف آخر.','Essayez d’autres mots-clés ou choisissez une autre catégorie.','Try changing your search terms or selecting another category.');
  $('feed').innerHTML=shown.length?shown.map(x=>'<article class="item"><div class="item-top"><span class="tag">'+(labels[x.category]||labels.all)[languageIndex()]+'</span><time class="date" datetime="'+x.date+'">'+new Date(x.date+'T00:00:00').toLocaleDateString(lang==='ar'?'ar-MA':lang==='fr'?'fr-FR':'en-GB',{year:'numeric',month:'long',day:'numeric'})+'</time></div><h3>'+escapeHtml(lang==='ar'?(x.title_ar||x.title_fr):lang==='fr'?(x.title_fr||x.title_ar):(x.title_en||x.title_fr||x.title_ar))+'</h3><p>'+escapeHtml(lang==='ar'?(x.summary_ar||x.summary_fr):lang==='fr'?(x.summary_fr||x.summary_ar):(x.summary_en||x.summary_fr||x.summary_ar))+'</p>'+(Array.isArray(x.official_links)&&x.official_links.length?'<details class="official-links"><summary>'+t('روابط الوثائق والصفحات الرسمية حسب الجهة','Liens officiels et documents par région','Official documents and regional links')+'</summary><div class="official-links-list">'+x.official_links.map(link=>'<a href="'+safeUrl(link.url)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(lang==='ar'?(link.label_ar||link.label_fr):lang==='fr'?(link.label_fr||link.label_ar):(link.label_en||link.label_fr||link.label_ar))+' ↗</a>').join('')+'</div></details>':'')+(x.verification_note_ar?'<p class="verification-note">'+escapeHtml(x.verification_note_ar)+'</p>':'')+'<div class="item-foot"><span class="source">'+t('المصدر: ','Source : ','Source: ')+escapeHtml(x.source)+'</span><a class="read" href="/education-update.html?url='+encodeURIComponent(x.url)+'">'+t('اقرأ التفاصيل ←','Lire les détails ←','Read details ←')+'</a></div></article>').join(''):'<div class="empty"><strong>'+emptyTitle+'</strong>'+emptyDetail+'</div>';
 }
 function escapeHtml(v){return String(v||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
 function safeUrl(v){try{const u=new URL(v);return u.protocol==='https:'&&officialHosts.has(u.hostname.toLowerCase())?u.href:'#';}catch(_){return '#';}}
 $('filters').addEventListener('click',e=>{const b=e.target.closest('[data-category]');if(b){category=b.dataset.category;renderFilters();render();}});
 $('search').addEventListener('input',render);
 $('sort-order').addEventListener('change',render);
 $('archive-window').addEventListener('change',render);
 $('lang-toggle').addEventListener('click',()=>{const next=lang==='ar'?'fr':lang==='fr'?'en':'ar';if(window.GOSVTLanguage&&typeof window.GOSVTLanguage.set==='function'){window.GOSVTLanguage.set(next);}else{lang=next;updateLanguageUi();}});
 document.addEventListener('gosvt:languagechange',event=>{const next=event.detail&&event.detail.language;if(['ar','fr','en'].includes(next)){lang=next;updateLanguageUi();}});
 updateLanguageUi();
 fetch('/education-updates-sources.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null).then(registry=>{if(registry&&Array.isArray(registry.feeds)){registry.feeds.forEach(source=>(source.allowed_hosts||[]).forEach(host=>officialHosts.add(String(host).toLowerCase())));}return fetch('/education-updates.json',{cache:'no-store'});}).then(r=>{if(!r.ok)throw Error('feed unavailable');return r.json();}).then(data=>{items=Array.isArray(data.items)?data.items.filter(x=>['official_link_verified','manual_official_review'].includes(x.verification_status)&&(x.title_ar||x.title_fr)&&(x.summary_ar||x.summary_fr)&&x.date&&x.category&&x.url):[];items.sort((a,b)=>b.date.localeCompare(a.date));render();}).catch(()=>{$('result-count').textContent=t('تعذر تحميل المستجدات','Impossible de charger les actualités','Could not load education updates');$('feed').innerHTML='<div class="empty"><strong>'+t('تعذر تحميل المستجدات حالياً','Actualités indisponibles','Education updates are currently unavailable')+'</strong>'+t('يرجى العودة لاحقاً.','Veuillez revenir plus tard.','Please check back later.')+'</div>';});
 renderFilters();
})();
