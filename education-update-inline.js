(function(){
 const root=document.getElementById('detail');
 const labels={notes:'مذكرات وبلاغات',jobs:'مباريات وتوظيف',exams:'امتحانات وتقويم',training:'تكوين مستمر',school:'الحياة المدرسية'};
 const params=new URLSearchParams(location.search),wanted=params.get('url');
 const esc=v=>String(v||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function safe(v,hosts){try{const u=new URL(v);return u.protocol==='https:'&&hosts.has(u.hostname.toLowerCase())?u.href:'#'}catch(_){return '#'}}
 if(!wanted){root.innerHTML='<div class="error">لم يتم تحديد الإعلان المطلوب. <a href="/education-updates.html">العودة إلى المستجدات</a></div>';return}
 Promise.all([fetch('/education-updates-sources.json',{cache:'no-store'}).then(r=>r.ok?r.json():{}),fetch('/education-updates.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()})]).then(([registry,data])=>{
  const hosts=new Set();(registry.feeds||[]).forEach(x=>(x.allowed_hosts||[]).forEach(h=>hosts.add(String(h).toLowerCase())));
  (registry.categories?Object.values(registry.categories):[]).forEach(c=>(c.sources||[]).forEach(x=>{try{hosts.add(new URL(x.url).hostname.toLowerCase())}catch(_){}}));
  const item=(data.items||[]).find(x=>x.url===wanted);
  if(!item||!['official_link_verified','manual_official_review'].includes(item.verification_status)){root.innerHTML='<div class="error">تعذر العثور على إعلان موثق بهذا الرابط. <a href="/education-updates.html">العودة إلى المستجدات</a></div>';return}
  const official=safe(item.url,hosts);
  if(official==='#'){root.innerHTML='<div class="error">تعذر التحقق من نطاق المصدر الرسمي لهذا الإعلان.</div>';return}
  const date=new Date(item.date+'T00:00:00');
  const title=item.title_ar||item.title_fr||'مستجد تربوي';
  const rawSummary=item.summary_ar||item.summary_fr||'';
  const hasUsefulSummary=rawSummary.trim()&&rawSummary.trim()!==title.trim()&&!item.archive_legacy;
  const isPdf=/\.pdf(?:$|[?#])/i.test(official);
  const rawDocumentText=item.document_text_ar||item.document_text_fr||'';
  const summaryHtml=rawDocumentText?'<div class="summary">تم استخراج النص من الوثيقة الرسمية. يظهر النص الكامل أدناه، مع إمكانية الرجوع إلى ملف PDF الأصلي.</div>':(hasUsefulSummary?'<div class="summary">'+esc(rawSummary)+'</div>':(isPdf?'<div class="summary">الوثيقة الرسمية الكاملة متاحة للقراءة في المعاينة أدناه. يمكنك تكبيرها أو فتحها في نافذة مستقلة.</div>':'<div class="summary">لا تتوفر حالياً تفاصيل نصية إضافية موثقة لهذا المستجد.</div>'));
  const ocrNote=item.content_extraction_method==='tesseract_ocr'?'<div class="ocr-note">تنبيه: النص أدناه مستخرج آلياً بتقنية التعرّف الضوئي على الحروف (OCR)، وقد تتضمن بعض الكلمات أو الأرقام أخطاء في التعرّف. يُرجى اعتماد ملف PDF الأصلي للتحقق النهائي.</div>':'';
  const documentTextHtml=rawDocumentText?'<section class="document-text"><h2>النص المستخرج من الوثيقة الرسمية</h2>'+ocrNote+'<div class="summary">'+esc(rawDocumentText)+'</div></section>':'';
  const previewHtml=isPdf?'<section class="document-preview"><h2>معاينة الوثيقة الرسمية</h2><iframe title="'+esc(title)+'" src="'+official+'#view=FitH" loading="lazy"></iframe><div class="preview-fallback">إذا لم تظهر المعاينة في متصفحك، استخدم زر فتح الوثيقة الأصلية أعلاه.</div></section>':'';
  root.innerHTML='<div class="meta"><span class="tag">'+esc(labels[item.category]||'مستجد تربوي')+'</span><time datetime="'+esc(item.date)+'">'+esc(date.toLocaleDateString('ar-MA',{year:'numeric',month:'long',day:'numeric'}))+'</time></div><h1>'+esc(title)+'</h1>'+summaryHtml+'<div class="source">المصدر: '+esc(item.source)+'</div>'+(item.verification_note_ar&&!item.archive_legacy?'<div class="notice">'+esc(item.verification_note_ar)+'</div>':'')+'<div class="actions"><a class="btn primary" href="'+official+'" target="_blank" rel="noopener noreferrer">فتح الإعلان الأصلي لدى المصدر الرسمي ↗</a><a class="btn secondary" href="/education-updates.html">العودة إلى قائمة المستجدات</a></div>'+documentTextHtml+previewHtml+(Array.isArray(item.official_links)&&item.official_links.length?(()=>{const validLinks=item.official_links.map(x=>({item:x,url:safe(x.url,hosts)})).filter(x=>x.url!=='#');return validLinks.length?'<section class="links"><h2>وثائق وروابط رسمية إضافية</h2>'+validLinks.map(x=>'<a href="'+x.url+'" target="_blank" rel="noopener noreferrer">'+esc(x.item.label_ar||x.item.label_fr||'وثيقة رسمية')+' ↗</a>').join('')+'</section>':''})():'');
 }).catch(()=>{root.innerHTML='<div class="error">تعذر تحميل تفاصيل الإعلان حالياً. يرجى المحاولة لاحقاً أو العودة إلى <a href="/education-updates.html">قائمة المستجدات</a>.</div>'});
})();
