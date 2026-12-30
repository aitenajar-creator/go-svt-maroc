(function(){
'use strict';const c=window.supabaseClient,$=id=>document.getElementById(id);if(!c)return;
let generation=0;
async function boot(){const version=++generation;const {data:{user}}=await c.auth.getUser();if(!user||version!==generation)return;const {data:p}=await c.from('profiles').select('role').eq('id',user.id).maybeSingle();if(version!==generation||!p||p.role!=='admin')return;await load();}
document.addEventListener('gosvt:admin-session',event=>{generation++;cachedLessons=[];if($('private-lessons-list'))$('private-lessons-list').replaceChildren();if(event.detail&&event.detail.userId)boot();});
let cachedLessons=[];function renderAdminList(){const list=$('private-lessons-list');const q=($('private-admin-search')?.value||'').trim().toLocaleLowerCase();const level=$('private-admin-level')?.value||'',track=$('private-admin-track')?.value||'',state=$('private-admin-state')?.value||'all';const published=cachedLessons.filter(x=>x.is_published).length;const groups={};cachedLessons.forEach(x=>{const k=x.study_level+' · '+x.study_track;groups[k]=(groups[k]||0)+1;});const summary=$('private-lessons-summary');if(summary)summary.innerHTML='<strong>إجمالي الدروس: '+cachedLessons.length+'</strong> · المنشورة: '+published+' · المسودات: '+(cachedLessons.length-published)+'<div class="private-admin-counts">'+Object.keys(groups).sort().map(k=>'<span>'+esc(k)+': '+groups[k]+'</span>').join('')+'</div>';const rows=cachedLessons.filter(x=>(!q||(x.title+' '+x.slug).toLocaleLowerCase().includes(q))&&(!level||x.study_level===level)&&(!track||x.study_track===track)&&(state==='all'||(state==='published')===x.is_published));list.innerHTML=rows.length?rows.map(x=>'<div class="private-admin-item"><div><strong>'+esc(x.title)+'</strong><small>'+esc(x.study_level)+' · '+esc(x.study_track)+' · '+(x.is_published?'منشور للتلاميذ':'مسودة')+'</small></div><div class="private-admin-actions"><a target="_blank" rel="noopener" href="lesson-reader.html?reader=20261122-1&id='+encodeURIComponent(x.id)+'">معاينة</a><button type="button" data-edit="'+x.id+'">تعديل البيانات</button><button type="button" data-toggle="'+x.id+'" data-state="'+x.is_published+'">'+(x.is_published?'إخفاء':'نشر')+'</button></div></div>').join(''):'<p>لا توجد دروس مطابقة للتصفية.</p>';}
async function load(){const version=generation;const list=$('private-lessons-list');list.textContent='جاري تحميل الدروس…';const {data,error}=await c.from('private_student_lessons').select('id,slug,title,description,language,study_level,study_track,is_published,updated_at').order('updated_at',{ascending:false});if(version!==generation)return;if(error){list.textContent='تعذر تحميل الدروس: '+error.message;return;}cachedLessons=data||[];const select=$('private-asset-lesson');if(select)select.innerHTML=cachedLessons.map(x=>'<option value="'+x.id+'">'+esc(x.title)+'</option>').join('');if(select&&select.value)populatePlacement();renderAdminList();}
function esc(v){return String(v||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
const TRACKS_BY_LEVEL={TC:['TCS','TCL'],'1BAC':['1BACSE','1BACSM','1BACL'],'2BAC':['2BACSVT','2BACSP','2BACSM']};
function syncTrackOptions(){
 const level=$('private-lesson-level'),track=$('private-lesson-track');if(!level||!track)return;
 const allowed=TRACKS_BY_LEVEL[level.value]||[];
 const current=track.value;
 track.innerHTML=allowed.map(v=>'<option value="'+v+'">'+v+'</option>').join('');
 if(allowed.includes(current))track.value=current;
}
['private-admin-search','private-admin-level','private-admin-track','private-admin-state'].forEach(id=>{const el=$(id);if(el)el.addEventListener(id==='private-admin-search'?'input':'change',renderAdminList);});
$('private-lesson-level').addEventListener('change',syncTrackOptions);
syncTrackOptions();
$('private-lesson-form').addEventListener('submit',async e=>{
 e.preventDefault();
 const btn=$('private-lesson-save'),file=$('private-lesson-file').files[0];
 if(!file||!(/\.html?$/i.test(file.name))){$('private-lesson-msg').textContent='اختر ملف HTML صالحاً.';return;}
 btn.disabled=true;
 try{
  const html=await file.text();
  if(html.length>2000000)throw new Error('حجم الدرس أكبر من الحد المسموح (2MB).');
  if(!/<\s*(html|body|main|article|h1|h2)\b/i.test(html))throw new Error('يبدو أن الملف لا يحتوي على بنية HTML لدرس.');
  const slug=$('private-lesson-slug').value.trim().toLowerCase();
  if(!/^[a-z0-9-]{3,100}$/.test(slug))throw new Error('استعمل معرفاً لاتينياً يتكون من أحرف وأرقام وشرطات.');
  const level=$('private-lesson-level').value,track=$('private-lesson-track').value;
  if(!TRACKS_BY_LEVEL[level]||!TRACKS_BY_LEVEL[level].includes(track))throw new Error('الشعبة المختارة لا تتوافق مع المستوى الدراسي.');
  const {data:{user},error:userError}=await c.auth.getUser();if(userError||!user)throw new Error('انتهت جلسة المدير. يرجى تسجيل الدخول مجدداً.');
  const {data:existing,error:checkError}=await c.from('private_student_lessons').select('id').eq('slug',slug).maybeSingle();
  if(checkError)throw checkError;
  if(existing)throw new Error('هذا المعرّف مستخدم من قبل. اختر معرّفاً آخر حتى لا يتم استبدال درس موجود.');
  const row={
   slug,title:$('private-lesson-title').value.trim(),
   description:$('private-lesson-description')?.value.trim()||'',
   study_level:level,study_track:track,
   language:$('private-lesson-language').value,
   content_html:html,is_published:$('private-lesson-publish').checked,
   created_by:user.id
  };
  const {error}=await c.from('private_student_lessons').insert(row);
  if(error)throw error;
  $('private-lesson-msg').textContent=row.is_published?'تم حفظ الدرس ونشره للتلاميذ المسجلين بنجاح.':'تم حفظ الدرس كمسودة خاصة بالمدير.';
  $('private-lesson-form').reset();syncTrackOptions();await load();
 }catch(err){$('private-lesson-msg').textContent=err.message||'تعذر حفظ الدرس.';}
 finally{btn.disabled=false;}
});
$('private-lesson-assets-form').addEventListener('submit',async e=>{e.preventDefault();const btn=$('private-asset-upload'),files=[...$('private-asset-files').files],lessonId=$('private-asset-lesson').value,caption=$('private-asset-caption').value.trim();if(!lessonId||!files.length)return;btn.disabled=true;$('private-asset-message').textContent='جارٍ رفع الصور إلى التخزين الخاص…';const uploaded=[];try{const {data:lesson,error:readError}=await c.from('private_student_lessons').select('slug,content_html').eq('id',lessonId).single();if(readError)throw readError;const figures=[];for(let i=0;i<files.length;i++){const file=files[i];if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5242880)throw new Error('كل صورة يجب أن تكون JPG أو PNG أو WebP وألا يتجاوز حجمها 5MB.');const clean=file.name.toLowerCase().replace(/[^a-z0-9._-]+/g,'-').slice(-90)||('figure-'+i+'.webp');const path=lesson.slug+'/'+crypto.randomUUID()+'-'+clean;const {error:upError}=await c.storage.from('private-lesson-assets').upload(path,file,{contentType:file.type,upsert:false});if(upError)throw upError;uploaded.push(path);const alt=caption||file.name.replace(/\.[^.]+$/,'');figures.push('<figure class="source-figure"><img data-private-asset="'+esc(path)+'" alt="'+esc(alt)+'" loading="lazy"><figcaption>'+esc(alt)+'</figcaption></figure>');}let html=lesson.content_html;const parser=new DOMParser(),parsed=parser.parseFromString(html,'text/html'),placement=$('private-asset-placement')?.value||'end';const section=document.createElement('section');section.className='source-documents';const title=document.createElement('h2');title.textContent='Documents et photographies du support original';section.appendChild(title);const figureHolder=document.createElement('div');figureHolder.innerHTML=figures.join('');while(figureHolder.firstChild)section.appendChild(figureHolder.firstChild);if(placement!=='end'){const heading=parsed.body.querySelectorAll('h2,h3')[Number(placement)];if(heading)heading.insertAdjacentElement('afterend',section);else parsed.body.appendChild(section);}else parsed.body.appendChild(section);html='<!doctype html>'+parsed.documentElement.outerHTML;const {error:updateError}=await c.from('private_student_lessons').update({content_html:html}).eq('id',lessonId);if(updateError)throw updateError;$('private-asset-message').textContent='تم رفع الصور وإضافتها إلى الدرس داخل التخزين الخاص.';$('private-lesson-assets-form').reset();await load();}catch(err){if(uploaded.length)await c.storage.from('private-lesson-assets').remove(uploaded);$('private-asset-message').textContent=err.message||'تعذر رفع الصور.';}finally{btn.disabled=false;}});
const notify=(message,title='إدارة الدروس الخاصة')=>window.GOSVTAuditDialog?window.GOSVTAuditDialog.notice({title,message:String(message??''),confirmLabel:'حسناً'}):Promise.resolve();
function openLessonEditor(lesson){
 return new Promise(resolve=>{
  if(!document.getElementById('private-lesson-editor-styles')){
   const style=document.createElement('style');style.id='private-lesson-editor-styles';
   style.textContent='dialog.private-lesson-editor{border:0;border-radius:16px;padding:0;width:min(94vw,560px);max-height:92vh;overflow:auto;box-shadow:0 24px 70px #091c1438;color:#183b2d;background:#fff;font-family:inherit}dialog.private-lesson-editor::backdrop{background:#091c148c}.private-lesson-editor-form{display:grid;gap:12px;padding:22px}.private-lesson-editor-form h2{margin:0;font-size:1.15rem}.private-lesson-editor-field{display:grid;gap:6px;font-size:.88rem;font-weight:700}.private-lesson-editor-field input,.private-lesson-editor-field select,.private-lesson-editor-field textarea{box-sizing:border-box;width:100%;border:1px solid #b9ccc1;border-radius:10px;padding:10px;background:#fff;color:#183b2d;font:inherit}.private-lesson-editor-field textarea{min-height:84px;resize:vertical}.private-lesson-editor-error{margin:0;color:#a32c35;font-size:.88rem;font-weight:700}.private-lesson-editor-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:9px}.private-lesson-editor-actions button{border:0;border-radius:10px;padding:10px 16px;font:inherit;font-weight:700;cursor:pointer}.private-lesson-editor-cancel{background:#e9f1ec;color:#183b2d}.private-lesson-editor-save{background:#176b49;color:#fff}';
   document.head.append(style);
  }
  const dialog=document.createElement('dialog');dialog.className='private-lesson-editor';dialog.setAttribute('aria-modal','true');
  const headingId='private-lesson-editor-title';dialog.setAttribute('aria-labelledby',headingId);
  const form=document.createElement('form');form.className='private-lesson-editor-form';form.noValidate=true;
  const heading=document.createElement('h2');heading.id=headingId;heading.textContent='تعديل بيانات الدرس';
  const field=(labelText,control)=>{const label=document.createElement('label');label.className='private-lesson-editor-field';label.append(labelText,control);return label;};
  const titleInput=document.createElement('input');titleInput.type='text';titleInput.maxLength=200;titleInput.required=true;titleInput.value=lesson.title||'';
  const descriptionInput=document.createElement('textarea');descriptionInput.maxLength=1000;descriptionInput.value=lesson.description||'';
  const slugInput=document.createElement('input');slugInput.type='text';slugInput.maxLength=100;slugInput.required=true;slugInput.dir='ltr';slugInput.value=lesson.slug||'';
  const levelSelect=document.createElement('select');Object.keys(TRACKS_BY_LEVEL).forEach(v=>{const o=document.createElement('option');o.value=v;o.textContent=v;levelSelect.append(o);});levelSelect.value=lesson.study_level;
  const trackSelect=document.createElement('select');const fillTracks=()=>{trackSelect.replaceChildren();(TRACKS_BY_LEVEL[levelSelect.value]||[]).forEach(v=>{const o=document.createElement('option');o.value=v;o.textContent=v;trackSelect.append(o);});if((TRACKS_BY_LEVEL[levelSelect.value]||[]).includes(lesson.study_track))trackSelect.value=lesson.study_track;};fillTracks();levelSelect.addEventListener('change',fillTracks);
  const languageSelect=document.createElement('select');[['fr','الفرنسية'],['ar','العربية']].forEach(([v,t])=>{const o=document.createElement('option');o.value=v;o.textContent=t;languageSelect.append(o);});languageSelect.value=lesson.language==='ar'?'ar':'fr';
  const error=document.createElement('p');error.className='private-lesson-editor-error';error.setAttribute('role','alert');error.hidden=true;
  const actions=document.createElement('div');actions.className='private-lesson-editor-actions';
  const cancel=document.createElement('button');cancel.type='button';cancel.className='private-lesson-editor-cancel';cancel.textContent='إلغاء';
  const save=document.createElement('button');save.type='submit';save.className='private-lesson-editor-save';save.textContent='حفظ التعديلات';
  actions.append(cancel,save);
  form.append(heading,field('عنوان الدرس',titleInput),field('وصف الدرس',descriptionInput),field('معرّف الدرس اللاتيني',slugInput),field('المستوى',levelSelect),field('الشعبة',trackSelect),field('اللغة',languageSelect),error,actions);
  dialog.append(form);document.body.append(dialog);
  let settled=false;
  const finish=value=>{if(settled)return;settled=true;if(dialog.open)dialog.close();dialog.remove();resolve(value);};
  const showError=message=>{error.textContent=message;error.hidden=!message;};
  form.addEventListener('submit',ev=>{
   ev.preventDefault();
   const title=titleInput.value.trim(),description=descriptionInput.value.trim(),slug=slugInput.value.trim().toLowerCase(),level=levelSelect.value,track=trackSelect.value,language=languageSelect.value;
   if(!title){showError('عنوان الدرس مطلوب.');titleInput.focus();return;}
   if(!/^[a-z0-9-]{3,100}$/.test(slug)){showError('المعرّف يجب أن يتكون من 3 إلى 100 حرف لاتيني صغير أو رقم أو شرطة.');slugInput.focus();return;}
   if(!TRACKS_BY_LEVEL[level]){showError('المستوى غير صالح.');levelSelect.focus();return;}
   if(!TRACKS_BY_LEVEL[level].includes(track)){showError('الشعبة لا تتوافق مع المستوى.');trackSelect.focus();return;}
   if(!['fr','ar'].includes(language)){showError('تحقق من اللغة.');languageSelect.focus();return;}
   finish({title,description,slug,level,track,language});
  });
  cancel.addEventListener('click',()=>finish(null));
  dialog.addEventListener('cancel',ev=>{ev.preventDefault();finish(null);});
  dialog.addEventListener('close',()=>finish(null));
  if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
  titleInput.focus();
 });
}
$('private-lessons-list').addEventListener('click',async e=>{
 const edit=e.target.closest('[data-edit]');
 if(edit){
  const lesson=cachedLessons.find(x=>x.id===edit.dataset.edit);if(!lesson)return;
  const edited=await openLessonEditor(lesson);if(!edited)return;
  const {title,description,slug,level,track,language}=edited;
  edit.disabled=true;
  try{
   if(slug!==lesson.slug){const {data:duplicate,error:dupError}=await c.from('private_student_lessons').select('id').eq('slug',slug).maybeSingle();if(dupError)throw dupError;if(duplicate&&duplicate.id!==lesson.id)throw new Error('هذا المعرّف مستخدم في درس آخر.');}
   const {error}=await c.from('private_student_lessons').update({title,description,slug,study_level:level,study_track:track,language}).eq('id',lesson.id);
   if(error)throw error;
   const msg=$('private-lesson-msg');msg.textContent='تم تحديث بيانات الدرس دون تغيير محتواه أو حالة نشره.';await load();
  }catch(err){await notify(err.message||'تعذر تحديث بيانات الدرس.');}finally{edit.disabled=false;}
  return;
 }
 const toggle=e.target.closest('[data-toggle]');if(!toggle)return;toggle.disabled=true;
 const {error}=await c.from('private_student_lessons').update({is_published:toggle.dataset.state!=='true'}).eq('id',toggle.dataset.toggle);
 if(error)await notify(error.message);await load();
});
const placement=$('private-asset-placement'),lessonSelect=$('private-asset-lesson');async function populatePlacement(){if(!placement||!lessonSelect.value)return;placement.innerHTML='<option value="end">إضافة الصور في نهاية الدرس</option>';const {data}=await c.from('private_student_lessons').select('content_html').eq('id',lessonSelect.value).single();if(!data)return;const d=new DOMParser().parseFromString(data.content_html,'text/html');[...d.body.querySelectorAll('h2,h3')].forEach((h,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent='بعد: '+h.textContent.trim().slice(0,100);placement.appendChild(o);});}lessonSelect.addEventListener('change',populatePlacement);document.addEventListener('click',e=>{if(e.target.id==='private-lessons-refresh')load();});
boot();
})();