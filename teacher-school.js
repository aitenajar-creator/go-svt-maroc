(() => {
'use strict';
const client=window.supabaseClient,$=id=>document.getElementById(id);
if(!client)return;
const state={user:null,assignments:[],assignment:null,students:[],assessments:[],scores:[],attendance:[],activeAssessment:null,homework:[],activeHomework:null,homeworkSubmissions:[],lessonPlans:[],resources:[],meetingSessions:[]};
let assignmentLoadRequest=0,resourceLoadRequest=0,homeworkDetailRequest=0,scoreDetailRequest=0,teacherBootRequest=0;
let editingLessonPlanId=null,editingHomeworkId=null,editingAssessmentId=null,editingResourceId=null;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const msg=(s,error=false)=>{const loginVisible=!$('ts-login').hidden,el=$(loginVisible?'ts-login-message':'ts-message');if(!el)return;el.textContent=s;el.className='ts-message'+(error?' error':'');};
function confirmDialog(message,title='تأكيد الإجراء',confirmLabel='تأكيد'){
  if(!window.GOSVTAuditDialog||typeof window.GOSVTAuditDialog.confirm!=='function')return Promise.resolve(false);
  return window.GOSVTAuditDialog.confirm({title,message,cancelLabel:'إلغاء',confirmLabel});
}
const today=()=>new Date().toLocaleDateString('en-CA');
function isCurrentAssignment(a,requestId){return requestId===assignmentLoadRequest&&state.assignment?.id===a?.id;}
const statusNames={present:'حاضر',late:'متأخر',absent:'غائب',excused:'مبرر'};
const tsTabNames=['attendance','assessments','roster','homework','planning','meetings','resources'];
function activeTab(name,focus=false){const current=tsTabNames.includes(name)?name:'attendance';document.querySelectorAll('[data-ts-tab]').forEach(b=>{const on=b.dataset.tsTab===current;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;});tsTabNames.forEach(x=>{const panel=$('ts-'+x);if(panel)panel.hidden=x!==current;});if(focus&&typeof document.querySelector==='function'){const selected=document.querySelector('[data-ts-tab="'+current+'"]');if(selected&&typeof selected.focus==='function')selected.focus();}}
async function verifyTeacher(user){const {data,error}=await client.from('school_memberships').select('school_id').eq('user_id',user.id).eq('role','teacher').eq('status','active');if(error)throw error;if(!data?.length)throw new Error('هذا الحساب غير مسجل كأستاذ نشط في المدرسة الافتراضية.');return data.map(x=>x.school_id);}
async function boot(user){const bootRequest=++teacherBootRequest;state.user=user;const isCurrentBoot=()=>teacherBootRequest===bootRequest&&state.user?.id===user.id;const schoolIds=await verifyTeacher(user);if(!isCurrentBoot())return;const {data,error}=await client.from('school_teacher_assignments').select('id,school_id,class_id,teacher_id,subject_id,weekly_hours,status').eq('teacher_id',user.id).eq('status','active').in('school_id',schoolIds).order('created_at');if(!isCurrentBoot())return;if(error)throw error;state.assignments=data||[];if(!state.assignments.length)throw new Error('لا توجد أقسام أو مواد مسندة إلى حسابك بعد. يرجى التواصل مع إدارة المدرسة.');const classIds=[...new Set(state.assignments.map(x=>x.class_id))];const [{data:classes,error:ce},{data:subjects,error:se}]=await Promise.all([client.from('school_classes').select('id,name,code,study_level,study_track').in('id',classIds),client.from('tutoring_subjects').select('id,name').in('id',[...new Set(state.assignments.map(x=>x.subject_id))])]);if(!isCurrentBoot())return;if(ce)throw ce;if(se)throw se;state.assignments=state.assignments.map(a=>({...a,classInfo:classes.find(c=>c.id===a.class_id),subjectInfo:subjects.find(s=>s.id===a.subject_id)}));$('ts-assignment').innerHTML=state.assignments.map(a=>'<option value="'+a.id+'">'+esc(a.classInfo?.name||a.class_id)+' · '+esc(a.subjectInfo?.name||'المادة')+'</option>').join('');$('ts-date').value=today();$('ts-assessment-date').value=today();$('ts-login').hidden=true;$('ts-dashboard').hidden=false;$('ts-signout').hidden=false;$('ts-login-message').textContent='';$('ts-login-message').classList.remove('error');$('ts-identity').textContent=user.email||'';await loadAssignment();}
async function loadAssignment(){const requestId=++assignmentLoadRequest;resourceLoadRequest++;homeworkDetailRequest++;scoreDetailRequest++;const a=state.assignments.find(x=>x.id===$('ts-assignment').value)||state.assignments[0];if(!a)return;state.assignment=a;window.GOSVTLiveAssignmentId=a.id;$('ts-assignment').value=a.id;state.students=[];state.attendance=[];state.assessments=[];state.scores=[];state.activeAssessment=null;state.homework=[];state.activeHomework=null;state.homeworkSubmissions=[];state.lessonPlans=[];state.resources=[];state.meetingSessions=[];resetEditingForms();$('ts-student-count').textContent='0';$('ts-present-count').textContent='0';$('ts-assessment-count').textContent='0';$('ts-homework-submissions').hidden=true;$('ts-score-editor').hidden=true;msg('جارٍ تحميل بيانات القسم...');const {data:roster,error}=await client.from('school_class_members').select('student_id,status,enrolled_at').eq('school_id',a.school_id).eq('class_id',a.class_id).eq('status','active').order('enrolled_at');if(!isCurrentAssignment(a,requestId))return;if(error)throw error;const ids=(roster||[]).map(x=>x.student_id);let profiles=[];if(ids.length){const r=await client.from('profiles').select('id,display_name').in('id',ids);if(!isCurrentAssignment(a,requestId))return;if(r.error)throw r.error;profiles=r.data||[];}if(!isCurrentAssignment(a,requestId))return;state.students=(roster||[]).map(x=>({...x,profile:profiles.find(p=>p.id===x.student_id)}));await Promise.all([loadAttendance(requestId),loadAssessments(requestId),loadHomework(requestId),loadLessonPlans(requestId),loadClassMeetings(requestId),loadResources(requestId)]);if(!isCurrentAssignment(a,requestId))return;renderRoster();$('ts-student-count').textContent=state.students.length;msg('تم تحميل القسم والتكليفات بنجاح.');}
async function loadAttendance(requestId=assignmentLoadRequest){const a=state.assignment,date=$('ts-date').value;if(!a)return;const {data,error}=await client.from('school_attendance_records').select('id,student_id,attendance_status,note').eq('teacher_assignment_id',a.id).eq('session_date',date);if(!isCurrentAssignment(a,requestId))return;if(error)throw error;state.attendance=data||[];const present=state.attendance.filter(x=>x.attendance_status==='present').length;$('ts-present-count').textContent=present;$('ts-attendance-list').innerHTML=state.students.length?state.students.map(s=>{const r=state.attendance.find(x=>x.student_id===s.student_id);return '<div class="ts-att-row" data-student="'+s.student_id+'"><div><strong>'+esc(s.profile?.display_name||'تلميذ')+'</strong><small>'+esc(s.student_id)+'</small></div><select class="ts-att-status" aria-label="حالة حضور '+esc(s.profile?.display_name||'تلميذ')+'"><option value="" '+(!r?'selected':'')+'>غير مسجل</option>'+Object.entries(statusNames).map(([k,v])=>'<option value="'+k+'" '+((r?.attendance_status||'')===k?'selected':'')+'>'+v+'</option>').join('')+'</select><input class="ts-att-note" maxlength="1000" placeholder="ملاحظة داخلية للأستاذ" value="'+esc(r?.note||'')+'"></div>';}).join(''):'<div class="ts-empty">لا يوجد تلاميذ مسجلون في هذا القسم بعد.</div>';}
async function saveAttendance(){const a=state.assignment,date=$('ts-date').value,requestId=assignmentLoadRequest;if(!a)throw new Error('اختر القسم أولاً.');if(!date)throw new Error('حدد تاريخ الحصة.');const rows=[...$('ts-attendance-list').querySelectorAll('[data-student]')];let saved=0,cleared=0;const failures=[];for(const el of rows){const studentId=el.dataset.student;const status=el.querySelector('.ts-att-status').value;try{if(!status){const existing=state.attendance.find(x=>x.student_id===studentId);if(existing){const {error:deleteError}=await client.from('school_attendance_records').delete().eq('id',existing.id).eq('teacher_assignment_id',a.id);if(deleteError)throw deleteError;cleared++;}continue;}const row={school_id:a.school_id,class_id:a.class_id,teacher_assignment_id:a.id,student_id:studentId,session_date:date,attendance_status:status,note:el.querySelector('.ts-att-note').value.trim(),recorded_by:state.user.id,updated_at:new Date().toISOString()};const {error}=await client.from('school_attendance_records').upsert(row,{onConflict:'teacher_assignment_id,student_id,session_date'});if(error)throw error;saved++;}catch(err){failures.push({studentId,studentLabel:(el.querySelector('strong')?.textContent||studentId),message:err?.message||'تعذر الحفظ'});}}if(!isCurrentAssignment(a,requestId))return;if(saved||cleared)await loadAttendance();const list=$('ts-attendance-list');if(list&&failures.length){const currentRows=[...list.querySelectorAll('[data-student]')];failures.forEach(failure=>{const rowEl=currentRows.find(x=>x.dataset.student===failure.studentId);if(!rowEl)return;rowEl.classList.add('has-error');rowEl.setAttribute('data-att-error',failure.message);const note=document.createElement('small');note.className='ts-att-error';note.textContent='تعذر حفظ حالة '+failure.studentLabel+': '+failure.message;rowEl.appendChild(note);});}if(failures.length){msg('تم حفظ '+saved+' حالة'+(cleared?' وحذف '+cleared+' حالة':'')+'، وتعذر حفظ '+failures.length+' حالة. الحالات التي لم تُحفظ معلَّمة أدناه؛ أعد المحاولة بعد معالجة الخطأ.',true);return;}msg('تم حفظ سجل الحضور: '+saved+' حالة مسجلة'+(cleared?' وحذف '+cleared+' حالة غير مسجلة.':'.'));}
async function loadAssessments(requestId=assignmentLoadRequest){const a=state.assignment;if(!a)return;const {data,error}=await client.from('school_assessments').select('id,school_id,class_id,teacher_assignment_id,title,assessment_type,held_on,max_score,coefficient,description,is_published').eq('teacher_assignment_id',a.id).order('held_on',{ascending:false});if(!isCurrentAssignment(a,requestId))return;if(error)throw error;state.assessments=data||[];$('ts-assessment-count').textContent=state.assessments.length;$('ts-assessment-list').innerHTML=state.assessments.length?state.assessments.map(x=>'<div class="ts-row"><div><strong>'+esc(x.title)+'</strong><small>'+esc(x.held_on)+' · سقف '+x.max_score+' · معامل '+x.coefficient+'</small></div><div><span class="ts-status">'+(x.is_published?'منشور للتلاميذ':'مسودة')+'</span><small>'+esc(x.assessment_type)+'</small></div><div><div class="ts-row-actions"><button class="ts-secondary" type="button" data-edit-scores="'+x.id+'">إدخال النقط</button><button class="ts-secondary" type="button" data-publish="'+x.id+'">'+(x.is_published?'إلغاء النشر':'نشر النتائج')+'</button><button class="ts-secondary" type="button" data-assessment-edit="'+x.id+'">تعديل</button><button class="ts-danger-link" type="button" data-assessment-delete="'+x.id+'">حذف</button></div></div></div>').join(''):'<div class="ts-empty">لم تنشئ أي تقويم لهذا الإسناد بعد.</div>';const assessmentIds=state.assessments.map(x=>x.id);if(!assessmentIds.length){$('ts-score-count').textContent='0';return;}const {count,error:countError}=await client.from('school_assessment_scores').select('id',{count:'exact',head:true}).eq('school_id',a.school_id).in('assessment_id',assessmentIds);if(!isCurrentAssignment(a,requestId))return;if(countError)throw countError;$('ts-score-count').textContent=count||0;}
async function loadHomework(requestId=assignmentLoadRequest){const a=state.assignment;if(!a)return;const {data,error}=await client.from('school_homework').select('id,school_id,class_id,title,instructions,due_at,max_score,allow_late,is_published,created_at,teacher_assignment_id').eq('teacher_assignment_id',a.id).order('created_at',{ascending:false});if(!isCurrentAssignment(a,requestId))return;if(error)throw error;state.homework=data||[];$('ts-homework-list').innerHTML=state.homework.length?state.homework.map(x=>'<div class="ts-row"><div><strong>'+esc(x.title)+'</strong><small>'+(x.due_at?'آخر أجل: '+esc(x.due_at.replace('T',' ').slice(0,16)):'دون أجل محدد')+' · السقف '+x.max_score+'</small></div><div><span class="ts-status">'+(x.is_published?'منشور':'مسودة')+'</span><small>'+(x.allow_late?'يسمح بالتأخير':'لا يسمح بالتأخير')+'</small></div><div><div class="ts-row-actions"><button class="ts-secondary" type="button" data-homework-submissions="'+x.id+'">التسليمات</button><button class="ts-secondary" type="button" data-homework-publish="'+x.id+'">'+(x.is_published?'إلغاء النشر':'نشر')+'</button><button class="ts-secondary" type="button" data-homework-edit="'+x.id+'">تعديل</button><button class="ts-danger-link" type="button" data-homework-delete="'+x.id+'">حذف</button></div></div></div>').join(''):'<div class="ts-empty">لم تنشئ واجبات منزلية لهذا الإسناد بعد.</div>';$('ts-homework-submissions').hidden=true;}


const RESOURCE_BUCKET='school-class-resources';
const RESOURCE_MAX_BYTES=50*1024*1024;
const RESOURCE_MIME_TYPES=new Set(['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/plain','image/jpeg','image/png','image/webp','video/mp4','video/webm','audio/mpeg','audio/mp4']);
function resourceFileType(file){if(file.type&&RESOURCE_MIME_TYPES.has(file.type))return file.type;const ext=file.name.split('.').pop().toLowerCase();return ({pdf:'application/pdf',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',txt:'text/plain',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',mp4:'video/mp4',webm:'video/webm',mp3:'audio/mpeg',m4a:'audio/mp4'})[ext]||'';}
async function loadResources(requestId=assignmentLoadRequest){
 const a=state.assignment,resourceRequestId=++resourceLoadRequest;if(!a)return;
 const {data,error}=await client.from('school_class_resources').select('id,title,lesson_topic,description,resource_type,resource_url,storage_path,file_name,file_size,mime_type,is_published,created_at').eq('teacher_assignment_id',a.id).order('created_at',{ascending:false});
 if(!isCurrentAssignment(a,requestId)||resourceRequestId!==resourceLoadRequest)return;if(error)throw error;const resources=data||[];if(!isCurrentAssignment(a,requestId)||resourceRequestId!==resourceLoadRequest)return;state.resources=resources;
 const labels={document:'وثيقة / ملف',video:'فيديو',simulation:'محاكاة',article:'مقال علمي',link:'رابط تعليمي'};
 $('ts-resource-list').innerHTML=state.resources.length?state.resources.map(r=>'<article class="ts-row"><div><strong>'+esc(r.title)+'</strong><small>'+esc(r.lesson_topic||'مورد عام')+' · '+labels[r.resource_type]+'</small><small>'+esc(r.description||'')+'</small>'+(r.file_name?'<small>📎 '+esc(r.file_name)+' · '+(Math.max(1,Math.round((r.file_size||0)/1024)))+' كيلوبايت</small>':'')+(r.resource_url?'<a href="'+esc(r.resource_url)+'" target="_blank" rel="noopener noreferrer">فتح الرابط ↗</a>':'')+(r.storage_path?'<button type="button" class="resource-open-link" data-open-resource="'+r.id+'">فتح الملف ↗</button>':'')+'</div><div><span class="ts-status">'+(r.is_published?'منشور للتلاميذ':'مسودة')+'</span><button type="button" class="ts-secondary" data-resource-publish="'+r.id+'">'+(r.is_published?'إيقاف النشر':'نشر')+'</button> <button type="button" class="ts-secondary" data-resource-edit="'+r.id+'">تعديل</button> <button type="button" class="ts-danger-link" data-resource-delete="'+r.id+'">حذف</button></div></article>').join(''):'<div class="ts-empty">لم تضف موارد لهذا القسم بعد.</div>';
}
function openResourceTab(){const tab=window.open('about:blank','_blank');if(tab){try{tab.opener=null;}catch(_){}try{tab.document.title='جارٍ تجهيز الملف...';}catch(_){}}return tab;}
async function openResourceFile(id){
 const a=state.assignment,teacherId=state.user?.id,requestId=assignmentLoadRequest,r=state.resources.find(x=>x.id===id&&x.storage_path);
 if(!a||!teacherId||!r)throw new Error('تعذر العثور على الملف المطلوب.');
 const tab=openResourceTab();
 if(!tab)throw new Error('تعذر فتح نافذة جديدة. اسمح بالنوافذ المنبثقة لهذا الموقع ثم أعد المحاولة.');
 try{
  const {data:signed,error}=await client.storage.from(RESOURCE_BUCKET).createSignedUrl(r.storage_path,600);
  if(error)throw error;
  if(!signed?.signedUrl)throw new Error('تعذر إنشاء رابط مؤقت للملف.');
  const current=state.resources.find(x=>x.id===r.id);
  if(state.user?.id!==teacherId||!isCurrentAssignment(a,requestId)||current?.storage_path!==r.storage_path)throw new Error('تغير الحساب أو القسم قبل تجهيز الملف؛ أعد المحاولة.');
  tab.location.replace(signed.signedUrl);
 }catch(err){if(tab&&!tab.closed){try{tab.close();}catch(_){}}throw err;}
}
function editResource(id){
 const r=state.resources.find(x=>x.id===id);if(!r)return;
 editingResourceId=id;
 $('ts-resource-title').value=r.title||'';
 $('ts-resource-topic').value=r.lesson_topic||'';
 $('ts-resource-type').value=r.resource_type||'link';
 $('ts-resource-description').value=r.description||'';
 const isFile=Boolean(r.storage_path);
 $('ts-resource-url').value=isFile?'':(r.resource_url||'');
 $('ts-resource-url').required=!isFile;
 $('ts-resource-url-wrap').hidden=isFile;
 $('ts-resource-file-wrap').hidden=!isFile;
 $('ts-resource-file').disabled=!isFile;
 $('ts-resource-file').value='';
 $('ts-resource-edit-hint').hidden=!isFile;
 $('ts-resource-submit').textContent='تحديث المورد';
 $('ts-resource-cancel').hidden=false;
 $('ts-resource-form').scrollIntoView({behavior:'smooth',block:'start'});
}
function cancelResourceEdit(){
 editingResourceId=null;
 $('ts-resource-form').reset();
 $('ts-resource-url').required=false;
 $('ts-resource-url-wrap').hidden=false;
 $('ts-resource-file-wrap').hidden=false;
 $('ts-resource-file').disabled=false;
 $('ts-resource-edit-hint').hidden=true;
 $('ts-resource-submit').textContent='إضافة المورد';
 $('ts-resource-cancel').hidden=true;
}
async function createResource(e){
 e.preventDefault();const a=state.assignment,requestId=assignmentLoadRequest,teacherId=state.user?.id,url=$('ts-resource-url').value.trim(),editing=editingResourceId,file=editing?null:($('ts-resource-file').files[0]||null);
 if(!a||!teacherId)throw new Error('انتهت جلسة الأستاذ أو لم يتم اختيار قسم نشط. أعد تسجيل الدخول والمحاولة.');
 const operationIsCurrent=()=>isCurrentAssignment(a,requestId)&&state.user?.id===teacherId;
 const cleanupUploadedFile=async()=>{if(!storagePath)return null;const result=await client.storage.from(RESOURCE_BUCKET).remove([storagePath]);return result.error||null;};
 const cleanupPath=async path=>{if(!path)return null;const result=await client.storage.from(RESOURCE_BUCKET).remove([path]);return result.error||null;};
 if(editing){
  const r=state.resources.find(x=>x.id===editing);
  if(!r||r.teacher_assignment_id&&r.teacher_assignment_id!==a.id)throw new Error('المورد لا ينتمي إلى الإسناد النشط.');
  const title=$('ts-resource-title').value.trim(),lessonTopic=$('ts-resource-topic').value.trim(),resourceType=$('ts-resource-type').value,description=$('ts-resource-description').value.trim(),replacement=r.storage_path?($('ts-resource-file').files?.[0]||null):null;
  if(title.length<3||title.length>180)throw new Error('أدخل عنواناً صالحاً بين 3 و180 حرفاً.');
  if(lessonTopic.length>180)throw new Error('عنوان الدرس أو المحور يتجاوز 180 حرفاً.');
  if(description.length>3000)throw new Error('تقديم المورد يتجاوز 3000 حرف.');
  if(!['document','video','simulation','article','link'].includes(resourceType))throw new Error('نوع المورد غير صالح.');
  let replacementMime='';
  if(replacement){
   if(replacement.size<1)throw new Error('الملف الجديد فارغ. اختر ملفاً يحتوي على بيانات.');
   if(replacement.size>RESOURCE_MAX_BYTES)throw new Error('حجم الملف الجديد يتجاوز الحد المسموح (50 ميغابايت).');
   replacementMime=resourceFileType(replacement);if(!replacementMime)throw new Error('نوع الملف الجديد غير مدعوم. اختر PDF أو Office أو صورة أو فيديو أو ملفاً صوتياً.');
  }
  const fields={title,lesson_topic:lessonTopic,resource_type:resourceType,description,updated_at:new Date().toISOString()};
  if(!r.storage_path){if(!url||!/^https:\/\//i.test(url))throw new Error('يجب إدخال رابط خارجي يبدأ بـ HTTPS للمورد الرابط.');fields.resource_url=url;}
  let replacementPath=null;
  if(replacement){
   const safeName=replacement.name.normalize('NFKC').replace(/[^\p{L}\p{N}._-]+/gu,'_').slice(-120)||'resource';
   replacementPath=a.school_id+'/'+a.id+'/'+r.id+'/'+crypto.randomUUID()+'-'+safeName;
   if(!operationIsCurrent())throw new Error('تغير الحساب أو القسم قبل رفع الملف الجديد؛ لم يتم تحديث المورد.');
   msg('جارٍ رفع الملف الجديد بأمان إلى مكتبة القسم...');
   const {error:uploadError}=await client.storage.from(RESOURCE_BUCKET).upload(replacementPath,replacement,{contentType:replacementMime,cacheControl:'3600',upsert:false});
   if(uploadError)throw uploadError;
   if(!operationIsCurrent()){
    const cleanupError=await cleanupPath(replacementPath);
    throw new Error(cleanupError?'تغير الحساب أو القسم أثناء رفع الملف الجديد، وتعذر تنظيف الملف المؤقت: '+cleanupError.message:'تغير الحساب أو القسم أثناء رفع الملف الجديد؛ لم يتم تحديث المورد.');
   }
   Object.assign(fields,{storage_path:replacementPath,file_name:replacement.name.slice(0,180),file_size:replacement.size,mime_type:replacementMime});
  }
  if(!operationIsCurrent())throw new Error('تغير الحساب أو القسم قبل حفظ التعديل؛ لم يتم تحديث المورد.');
  const {error}=await client.from('school_class_resources').update(fields).eq('id',editing).eq('teacher_assignment_id',a.id);
  if(error){
   if(replacementPath){
    const cleanupError=await cleanupPath(replacementPath);
    if(cleanupError)throw new Error(error.message+' · وتعذر حذف الملف الجديد: '+cleanupError.message);
   }
   throw error;
  }
  const oldFileError=replacementPath?await cleanupPath(r.storage_path):null;
  if(!operationIsCurrent())return;
  cancelResourceEdit();await loadResources(requestId);
  if(operationIsCurrent())msg(replacementPath?(oldFileError?'تم استبدال ملف المورد وتحديث بياناته، لكن تعذر حذف الملف القديم من التخزين: '+oldFileError.message:'تم استبدال ملف المورد وتحديث بياناته.'):'تم تحديث بيانات المورد.',Boolean(oldFileError));
  return;
 }
 if(Boolean(url)===Boolean(file))throw new Error('أدخل رابطاً خارجياً أو اختر ملفاً واحداً للرفع.');
 if(url&&!/^https:\/\//i.test(url))throw new Error('يجب أن يبدأ الرابط الخارجي بـ HTTPS.');
 if(file&&file.size<1)throw new Error('الملف فارغ. اختر ملفاً يحتوي على بيانات.');
 if(file&&file.size>RESOURCE_MAX_BYTES)throw new Error('حجم الملف يتجاوز الحد المسموح (50 ميغابايت).');
 const id=crypto.randomUUID();let storagePath=null;
 if(file){
  msg('جارٍ رفع الملف بأمان إلى مكتبة القسم...');
  const mime=resourceFileType(file);if(!mime)throw new Error('نوع الملف غير مدعوم. اختر PDF أو Office أو صورة أو فيديو أو ملفاً صوتياً.');
  const safeName=file.name.normalize('NFKC').replace(/[^\p{L}\p{N}._-]+/gu,'_').slice(-120)||'resource';
  storagePath=a.school_id+'/'+a.id+'/'+id+'/'+crypto.randomUUID()+'-'+safeName;
  const {error:uploadError}=await client.storage.from(RESOURCE_BUCKET).upload(storagePath,file,{contentType:mime,cacheControl:'3600',upsert:false});
  if(uploadError)throw uploadError;
  if(!operationIsCurrent()){
   const cleanupError=await cleanupUploadedFile();
   throw new Error(cleanupError?'تغير الحساب أو القسم أثناء الرفع، وتعذر تنظيف الملف المؤقت: '+cleanupError.message:'تغير الحساب أو القسم أثناء الرفع؛ أوقفنا إنشاء المورد ولم نربطه بالقسم الجديد.');
  }
 }
 const row={id,school_id:a.school_id,class_id:a.class_id,teacher_assignment_id:a.id,title:$('ts-resource-title').value.trim(),lesson_topic:$('ts-resource-topic').value.trim(),resource_type:$('ts-resource-type').value,resource_url:url||null,storage_path:storagePath,file_name:file?.name||null,file_size:file?.size||null,mime_type:file?resourceFileType(file):null,description:$('ts-resource-description').value.trim(),created_by:teacherId};
 if(!operationIsCurrent()){
  const cleanupError=await cleanupUploadedFile();
  throw new Error(cleanupError?'تغير الحساب أو القسم قبل حفظ المورد وتعذر تنظيف الملف: '+cleanupError.message:'تغير الحساب أو القسم قبل حفظ المورد؛ لم يتم إنشاء سجل جديد.');
 }
 const {error}=await client.from('school_class_resources').insert(row);
 if(error){
  const cleanupError=await cleanupUploadedFile();
  if(cleanupError)throw new Error(error.message+' · وتعذر حذف الملف المؤقت: '+cleanupError.message);
  throw error;
 }
 if(!operationIsCurrent())return;
 $('ts-resource-form').reset();await loadResources(requestId);msg(file?'تم رفع الملف وإضافته كمسودة. انشره ليصبح متاحاً لتلاميذ القسم.':'تمت إضافة الرابط كمسودة. انشره ليظهر لتلاميذ القسم.');
}
async function toggleResource(id){
 const a=state.assignment,requestId=assignmentLoadRequest,teacherId=state.user?.id,r=state.resources.find(x=>x.id===id);
 if(!a||!teacherId||!r||!isCurrentAssignment(a,requestId))return;
 const {error}=await client.from('school_class_resources').update({is_published:!r.is_published,updated_at:new Date().toISOString()}).eq('id',id).eq('teacher_assignment_id',a.id);
 if(error)throw error;
 if(!isCurrentAssignment(a,requestId)||state.user?.id!==teacherId)return;
 await loadResources(requestId);
 if(isCurrentAssignment(a,requestId)&&state.user?.id===teacherId)msg(r.is_published?'تم إيقاف نشر المورد.':'تم نشر المورد لتلاميذ القسم النشطين.');
}
async function deleteResource(id){
 const a=state.assignment,requestId=assignmentLoadRequest,teacherId=state.user?.id,r=state.resources.find(x=>x.id===id);
 if(!a||!teacherId||!r||!isCurrentAssignment(a,requestId))return;
 if(!await confirmDialog('هل تريد حذف هذا المورد؟','تأكيد الحذف','حذف'))return;
 if(!isCurrentAssignment(a,requestId)||state.user?.id!==teacherId)return;
 const {error}=await client.from('school_class_resources').delete().eq('id',id).eq('teacher_assignment_id',a.id);
 if(error)throw error;
 let storageError=null;
 if(r.storage_path){const result=await client.storage.from(RESOURCE_BUCKET).remove([r.storage_path]);storageError=result.error;}
 if(!isCurrentAssignment(a,requestId)||state.user?.id!==teacherId)return;
 await loadResources(requestId);
 if(!isCurrentAssignment(a,requestId)||state.user?.id!==teacherId)return;
 msg(storageError?'حُذف سجل المورد، لكن تعذر حذف الملف من التخزين: '+storageError.message:'تم حذف المورد'+(r.storage_path?' وملفه من التخزين.':'.'),Boolean(storageError));
}

async function loadLessonPlans(requestId=assignmentLoadRequest){const a=state.assignment;if(!a)return;const {data,error}=await client.from('school_teacher_lesson_plans').select('id,teacher_assignment_id,title,lesson_topic,learning_objectives,prerequisites,learning_situation,lesson_steps,didactic_materials,assessment_method,updated_at').eq('teacher_assignment_id',a.id).order('updated_at',{ascending:false});if(!isCurrentAssignment(a,requestId))return;if(error)throw error;state.lessonPlans=data||[];$('ts-plan-list').innerHTML=state.lessonPlans.length?state.lessonPlans.map(p=>'<article class="ts-plan-card"><div class="ts-plan-card-head"><div><strong>'+esc(p.title)+'</strong><small>'+esc(p.lesson_topic||'جذاذة تربوية')+' · آخر تحديث '+esc((p.updated_at||'').slice(0,10))+'</small></div><div class="ts-plan-actions"><button type="button" class="ts-secondary" data-plan-open="'+p.id+'">عرض الجذاذة</button><button type="button" class="ts-secondary" data-plan-edit="'+p.id+'">تعديل الجذاذة</button></div></div><div class="ts-plan-preview">'+esc(p.learning_objectives||'لم تُحدد الأهداف بعد.')+'</div><button type="button" class="ts-danger-link" data-plan-delete="'+p.id+'">حذف الجذاذة</button></article>').join(''):'<div class="ts-empty">لا توجد جذاذات محفوظة لهذا الإسناد بعد. ابدأ بإنشاء جذاذة جديدة.</div>';}
function localDateTimeValue(date){const d=new Date(date.getTime()-date.getTimezoneOffset()*60000);return d.toISOString().slice(0,16);}
async function loadClassMeetings(requestId=assignmentLoadRequest){
 const a=state.assignment,box=$('ts-meeting-sessions');if(!a||!box)return;
 const {data,error}=await client.functions.invoke('livekit-token',{body:{action:'list-school-class-sessions',teacherAssignmentId:a.id}});
 if(!isCurrentAssignment(a,requestId))return;
 if(error){state.meetingSessions=[];box.innerHTML='<div class="ts-empty">تعذر تحديث قائمة الحصص الآن. يمكنك المحاولة مجدداً من زر التحديث.</div>';return;}
 state.meetingSessions=data?.sessions||[];
 box.innerHTML=state.meetingSessions.length?state.meetingSessions.map(s=>{
  const starts=new Date(s.starts_at),canStart=s.status==='live'||(s.status==='scheduled'&&starts.getTime()<=Date.now()+15*60*1000);
  const status=s.status==='scheduled'?'مجدولة':s.status==='live'?'مباشرة':s.status==='ended'?'منتهية':'ملغاة';
  return '<article class="ts-meeting-session"><div class="ts-meeting-session-main"><strong>'+esc(s.title)+'</strong><small>'+esc(starts.toLocaleString('ar-MA',{dateStyle:'medium',timeStyle:'short'}))+' · '+Number(s.duration_minutes||60)+' دقيقة</small><span class="ts-meeting-status '+(s.status==='live'?'is-live':'')+'">'+status+'</span></div><div class="ts-meeting-session-actions">'+(s.status==='scheduled'||s.status==='live'?'<button type="button" class="ts-primary" data-meeting-start="'+s.id+'" '+(!canStart?'disabled title="يتاح الالتحاق قبل البداية بـ15 دقيقة"':'')+'>'+(s.status==='live'?'الالتحاق بالاجتماع':'بدء الحصة')+'</button>':'')+(s.status==='scheduled'?'<button type="button" class="ts-secondary" data-meeting-cancel="'+s.id+'">إلغاء الحصة</button>':'')+'</div></article>';
 }).join(''):'<div class="ts-empty">لا توجد حصص مباشرة مجدولة لهذا القسم بعد. يمكنك إنشاء أول حصة من النموذج أعلاه.</div>';
}
async function scheduleClassMeeting(e){
 e.preventDefault();const startValue=$('ts-meeting-start').value,startsAt=new Date(startValue);
 if(!Number.isFinite(startsAt.getTime()))throw new Error('حدد تاريخ ووقتاً صالحين للحصة.');
 const payload={action:'schedule-school-class',teacherAssignmentId:state.assignment.id,title:$('ts-meeting-title').value.trim(),description:$('ts-meeting-description').value.trim(),startsAt:startsAt.toISOString(),durationMinutes:Number($('ts-meeting-duration').value)};
 const submit=e.submitter;submit.disabled=true;msg('جارٍ جدولة الحصة وإرسال الدعوات إلى تلاميذ القسم...');
 try{
  const {data,error}=await client.functions.invoke('livekit-token',{body:payload});if(error)throw error;
  const inviteText='دعوة حصة مباشرة — GO SVT Maroc\nالعنوان: '+data.title+'\nالقسم: '+(state.assignment.classInfo?.name||'القسم المسند')+'\nموعد الحصة: '+new Date(data.startsAt).toLocaleString('ar-MA')+'\nمعرّف الاجتماع: '+data.sessionId+'\nرمز الدعوة: '+data.joinCode+'\nيمكنك أيضاً العثور على الحصة ضمن الاجتماعات القادمة في فضاء التلميذ.';
  $('ts-meeting-invite').hidden=false;
  $('ts-meeting-invite').innerHTML='<div><strong>تمت جدولة الحصة بنجاح</strong><p>أُرسلت الدعوة تلقائياً إلى '+Number(data.invitedStudents||0)+' تلميذاً نشطاً في القسم. ستظهر الحصة في قائمة اجتماعاتهم القادمة.</p><small>رمز الدعوة: <b dir="ltr">'+esc(data.joinCode)+'</b></small><small>معرّف الاجتماع: <b dir="ltr">'+esc(data.sessionId)+'</b></small></div><button type="button" class="ts-primary" data-copy-class-invite>نسخ الدعوة ومشاركتها</button>';
  $('ts-meeting-invite').dataset.inviteText=inviteText;
  $('ts-meeting-schedule-form').reset();$('ts-meeting-duration').value='60';$('ts-meeting-start').value=localDateTimeValue(new Date(Date.now()+30*60000));
  await loadClassMeetings();msg('تمت جدولة الحصة وإضافة التلاميذ النشطين إلى قائمة المدعوين.');
 }finally{submit.disabled=false;}
}
async function cancelClassMeeting(id){
 const {error}=await client.functions.invoke('livekit-token',{body:{action:'cancel-school-class-session',sessionId:id}});
 if(error)throw error;await loadClassMeetings();msg('تم إلغاء الحصة المجدولة.');
}
async function startClassMeeting(id){
 if(!window.GoSVTLive?.openScheduledSession)throw new Error('قاعة الاجتماعات لم تجهز بعد. أعد تحميل الصفحة.');
 await window.GoSVTLive.openScheduledSession(id,'student-space');
}
async function saveLessonPlan(e){e.preventDefault();const a=state.assignment,fields={title:$('ts-plan-title').value.trim(),lesson_topic:$('ts-plan-topic').value.trim(),didactic_materials:$('ts-plan-materials').value.trim(),learning_objectives:$('ts-plan-objectives').value.trim(),prerequisites:$('ts-plan-prerequisites').value.trim(),learning_situation:$('ts-plan-situation').value.trim(),lesson_steps:$('ts-plan-steps').value.trim(),assessment_method:$('ts-plan-assessment').value.trim(),updated_at:new Date().toISOString()};if(fields.title.length<3)throw new Error('أدخل عنواناً واضحاً للجذاذة.');if(editingLessonPlanId){const plan=state.lessonPlans.find(x=>x.id===editingLessonPlanId);if(!plan||plan.teacher_assignment_id!==undefined&&plan.teacher_assignment_id!==a.id)throw new Error('الجذاذة لا تنتمي إلى الإسناد النشط.');const {error}=await client.from('school_teacher_lesson_plans').update(fields).eq('id',plan.id).eq('school_id',a.school_id).eq('class_id',a.class_id).eq('teacher_assignment_id',a.id);if(error)throw error;cancelLessonPlanEdit();await loadLessonPlans();msg('تم تحديث الجذاذة.');return;}const row={school_id:a.school_id,class_id:a.class_id,teacher_assignment_id:a.id,...fields,created_by:state.user.id};const {error}=await client.from('school_teacher_lesson_plans').insert(row);if(error)throw error;cancelLessonPlanEdit();await loadLessonPlans();msg('تم حفظ الجذاذة وربطها بالقسم والمادة المحددين.');}
function cancelLessonPlanEdit(){editingLessonPlanId=null;$('ts-plan-form').reset();if($('ts-plan-submit'))$('ts-plan-submit').textContent='حفظ الجذاذة';if($('ts-plan-cancel'))$('ts-plan-cancel').hidden=true;}
function editLessonPlan(id){const p=state.lessonPlans.find(x=>x.id===id);if(!p)return;editingLessonPlanId=id;$('ts-plan-title').value=p.title||'';$('ts-plan-topic').value=p.lesson_topic||'';$('ts-plan-materials').value=p.didactic_materials||'';$('ts-plan-objectives').value=p.learning_objectives||'';$('ts-plan-prerequisites').value=p.prerequisites||'';$('ts-plan-situation').value=p.learning_situation||'';$('ts-plan-steps').value=p.lesson_steps||'';$('ts-plan-assessment').value=p.assessment_method||'';$('ts-plan-submit').textContent='تحديث الجذاذة';$('ts-plan-cancel').hidden=false;$('ts-plan-form').scrollIntoView({behavior:'smooth',block:'start'});}
function showLessonPlan(id){const p=state.lessonPlans.find(x=>x.id===id);if(!p)return;const sections=[['الأهداف التعلمية والكفايات',p.learning_objectives],['المكتسبات القبلية والتمثلات',p.prerequisites],['الوضعية المشكلة',p.learning_situation],['مراحل بناء التعلمات',p.lesson_steps],['الوسائل والموارد',p.didactic_materials],['التقويم والدعم والتمايز',p.assessment_method]];$('ts-plan-list').innerHTML='<article class="ts-plan-card"><div class="ts-plan-card-head"><div><strong>'+esc(p.title)+'</strong><small>'+esc(p.lesson_topic||'')+'</small></div><div class="ts-plan-actions"><button type="button" class="ts-secondary" data-plan-edit="'+p.id+'">تعديل الجذاذة</button><button type="button" class="ts-secondary" data-plan-back>العودة إلى الجذاذات</button></div></div>'+sections.map(([label,value])=>'<section class="ts-plan-detail"><h3>'+label+'</h3><p>'+esc(value||'—')+'</p></section>').join('')+'</article>';}
async function deleteLessonPlan(id){const plan=state.lessonPlans.find(x=>x.id===id);if(!plan)return;if(!await confirmDialog('هل تريد حذف هذه الجذاذة؟','تأكيد الحذف','حذف'))return;if(!state.user||state.assignment?.id!==plan.teacher_assignment_id)return;const {error}=await client.from('school_teacher_lesson_plans').delete().eq('id',id).eq('school_id',state.assignment.school_id).eq('class_id',state.assignment.class_id).eq('teacher_assignment_id',state.assignment.id);if(error)throw error;await loadLessonPlans();msg('تم حذف الجذاذة.');}
async function createHomework(e){e.preventDefault();const a=state.assignment,due=$('ts-homework-due').value;const fields={title:$('ts-homework-title').value.trim(),instructions:$('ts-homework-instructions').value.trim(),due_at:due?new Date(due).toISOString():null,max_score:Number($('ts-homework-max').value),allow_late:$('ts-homework-late').checked,is_published:$('ts-homework-publish').checked};if(!fields.title||!Number.isFinite(fields.max_score)||fields.max_score<=0)throw new Error('تحقق من عنوان الواجب والنقطة القصوى.');if(editingHomeworkId){const item=state.homework.find(x=>x.id===editingHomeworkId);if(!item||item.teacher_assignment_id!==undefined&&item.teacher_assignment_id!==a.id)throw new Error('الواجب لا ينتمي إلى الإسناد النشط.');const {error}=await client.from('school_homework').update({...fields,updated_at:new Date().toISOString()}).eq('id',item.id).eq('school_id',a.school_id).eq('class_id',a.class_id).eq('teacher_assignment_id',a.id);if(error)throw error;cancelHomeworkEdit();await loadHomework();msg('تم تحديث الواجب.');return;}const row={school_id:a.school_id,class_id:a.class_id,teacher_assignment_id:a.id,...fields,created_by:state.user.id};const {error}=await client.from('school_homework').insert(row);if(error)throw error;cancelHomeworkEdit();await loadHomework();msg('تم إنشاء الواجب بنجاح.');}
function cancelHomeworkEdit(){editingHomeworkId=null;$('ts-homework-form').reset();$('ts-homework-max').value=20;if($('ts-homework-submit'))$('ts-homework-submit').textContent='إنشاء الواجب';if($('ts-homework-cancel'))$('ts-homework-cancel').hidden=true;}
function editHomework(id){const item=state.homework.find(x=>x.id===id);if(!item)return;editingHomeworkId=id;$('ts-homework-title').value=item.title||'';$('ts-homework-instructions').value=item.instructions||'';$('ts-homework-due').value=item.due_at?localDateTimeValue(new Date(item.due_at)):'';$('ts-homework-max').value=item.max_score??20;$('ts-homework-late').checked=!!item.allow_late;$('ts-homework-publish').checked=!!item.is_published;$('ts-homework-submit').textContent='تحديث الواجب';$('ts-homework-cancel').hidden=false;$('ts-homework-form').scrollIntoView({behavior:'smooth',block:'start'});}
async function deleteHomework(id){const item=state.homework.find(x=>x.id===id),a=state.assignment;if(!item||!a||item.teacher_assignment_id!==a.id)return;if(!await confirmDialog('هل تريد حذف هذا الواجب؟ سيتم حذف تسليمات التلاميذ المرتبطة به نهائياً.','تأكيد الحذف','حذف'))return;const {error}=await client.from('school_homework').delete().eq('id',id).eq('school_id',a.school_id).eq('class_id',a.class_id).eq('teacher_assignment_id',a.id);if(error)throw error;if(editingHomeworkId===id)cancelHomeworkEdit();if(state.activeHomework?.id===id){state.activeHomework=null;state.homeworkSubmissions=[];$('ts-homework-submissions').hidden=true;}await loadHomework();msg('تم حذف الواجب وتسليماته.');}
async function publishHomework(id){const item=state.homework.find(x=>x.id===id);if(!item)return;const {error}=await client.from('school_homework').update({is_published:!item.is_published,updated_at:new Date().toISOString()}).eq('id',id).eq('school_id',item.school_id).eq('class_id',item.class_id);if(error)throw error;await loadHomework();msg(item.is_published?'تم إيقاف نشر الواجب.':'تم نشر الواجب وأصبح متاحاً للتلاميذ المعنيين.');}
async function openHomeworkSubmissions(id){const item=state.homework.find(x=>x.id===id),a=state.assignment,requestId=assignmentLoadRequest,detailId=++homeworkDetailRequest;if(!item||!a)return;const {data,error}=await client.from('school_homework_submissions').select('id,student_id,response,status,score,feedback,submitted_at,graded_at').eq('homework_id',id).eq('school_id',item.school_id).eq('class_id',item.class_id).order('submitted_at');if(!isCurrentAssignment(a,requestId)||detailId!==homeworkDetailRequest||!state.homework.some(x=>x.id===id))return;if(error)throw error;state.activeHomework=item;state.homeworkSubmissions=data||[];const profiles=state.students;$('ts-homework-submissions-title').textContent='التسليمات: '+item.title;$('ts-homework-submissions').hidden=false;$('ts-homework-submission-list').innerHTML=state.homeworkSubmissions.length?state.homeworkSubmissions.map(x=>'<div class="ts-homework-submission" data-homework-submission="'+x.id+'"><div class="ts-homework-student"><strong>'+esc(profiles.find(p=>p.student_id===x.student_id)?.profile?.display_name||'تلميذ')+'</strong><small>'+esc(x.submitted_at?.replace('T',' ').slice(0,16)||'')+' · '+esc(x.student_id)+'</small></div><p class="ts-homework-response">'+esc(x.response)+'</p><div class="ts-homework-grade"><label>النقطة<input class="ts-homework-score" type="number" min="0" max="'+item.max_score+'" step=".01" value="'+(x.score??'')+'" placeholder="—"></label><label>التغذية الراجعة<textarea class="ts-homework-feedback" rows="2" maxlength="5000">'+esc(x.feedback||'')+'</textarea></label><button class="ts-primary" type="button" data-save-homework-grade>حفظ التصحيح</button><span class="ts-status">'+(x.status==='graded'?'تم التصحيح':x.status==='returned'?'أعيد للتلميذ':'في انتظار التصحيح')+'</span></div></div>').join(''):'<div class="ts-empty">لم يرسل التلاميذ إجاباتهم بعد.</div>';$('ts-homework-submissions').scrollIntoView({behavior:'smooth',block:'start'});}
async function saveHomeworkGrade(button){const box=button.closest('[data-homework-submission]'),item=state.activeHomework;if(!box||!item)return;const scoreRaw=box.querySelector('.ts-homework-score').value,score=scoreRaw===''?null:Number(scoreRaw);if(score!==null&&(!Number.isFinite(score)||score<0||score>item.max_score))throw new Error('النقطة يجب أن تكون بين صفر و'+item.max_score+'.');const gradedAt=new Date().toISOString();const row={score,feedback:box.querySelector('.ts-homework-feedback').value.trim(),status:score===null?'returned':'graded',graded_by:state.user.id,graded_at:gradedAt,updated_at:gradedAt};const {error}=await client.from('school_homework_submissions').update(row).eq('id',box.dataset.homeworkSubmission).eq('school_id',item.school_id).eq('class_id',item.class_id);if(error)throw error;await openHomeworkSubmissions(item.id);msg(score===null?'تم إرجاع الواجب مع الملاحظات.':'تم حفظ التصحيح والنقطة.');}
async function createAssessment(e){e.preventDefault();const a=state.assignment,fields={title:$('ts-assessment-title').value.trim(),assessment_type:$('ts-assessment-type').value,held_on:$('ts-assessment-date').value,max_score:Number($('ts-assessment-max').value),coefficient:Number($('ts-assessment-coef').value),description:$('ts-assessment-desc').value.trim()};if(editingAssessmentId){const item=state.assessments.find(x=>x.id===editingAssessmentId);if(!item||item.teacher_assignment_id!==a.id)throw new Error('التقويم لا ينتمي إلى الإسناد النشط.');const {error}=await client.from('school_assessments').update({...fields,updated_at:new Date().toISOString()}).eq('id',item.id).eq('school_id',a.school_id).eq('class_id',a.class_id).eq('teacher_assignment_id',a.id);if(error)throw error;if(state.activeAssessment?.id===item.id){state.activeAssessment=null;$('ts-score-editor').hidden=true;}cancelAssessmentEdit();await loadAssessments();msg('تم تحديث التقويم.');return;}const row={school_id:a.school_id,class_id:a.class_id,teacher_assignment_id:a.id,...fields,created_by:state.user.id};const {error}=await client.from('school_assessments').insert(row);if(error)throw error;cancelAssessmentEdit();await loadAssessments();msg('تم إنشاء التقويم. أدخل النقط ثم انشر النتائج عند اكتمالها.');}
function cancelAssessmentEdit(){editingAssessmentId=null;$('ts-assessment-form').reset();$('ts-assessment-date').value=today();$('ts-assessment-max').value=20;$('ts-assessment-coef').value=1;if($('ts-assessment-submit'))$('ts-assessment-submit').textContent='إنشاء التقويم';if($('ts-assessment-cancel'))$('ts-assessment-cancel').hidden=true;}
function editAssessment(id){const item=state.assessments.find(x=>x.id===id);if(!item)return;editingAssessmentId=id;$('ts-assessment-title').value=item.title||'';$('ts-assessment-type').value=item.assessment_type||'exam';$('ts-assessment-date').value=item.held_on||today();$('ts-assessment-max').value=item.max_score??20;$('ts-assessment-coef').value=item.coefficient??1;$('ts-assessment-desc').value=item.description||'';$('ts-assessment-submit').textContent='تحديث التقويم';$('ts-assessment-cancel').hidden=false;$('ts-assessment-form').scrollIntoView({behavior:'smooth',block:'start'});}
async function deleteAssessment(id){const item=state.assessments.find(x=>x.id===id),a=state.assignment;if(!item||!a||item.teacher_assignment_id!==a.id)return;if(!await confirmDialog('هل تريد حذف هذا التقويم؟ سيتم حذف جميع النقط والتغذية الراجعة المرتبطة به نهائياً.','تأكيد الحذف','حذف'))return;const {error}=await client.from('school_assessments').delete().eq('id',id).eq('school_id',a.school_id).eq('class_id',a.class_id).eq('teacher_assignment_id',a.id);if(error)throw error;if(editingAssessmentId===id)cancelAssessmentEdit();if(state.activeAssessment?.id===id){state.activeAssessment=null;state.scores=[];$('ts-score-editor').hidden=true;}await loadAssessments();msg('تم حذف التقويم ونقطه.');}
function resetEditingForms(){cancelLessonPlanEdit();cancelHomeworkEdit();cancelAssessmentEdit();cancelResourceEdit();}
async function openScores(id){const assessment=state.assessments.find(x=>x.id===id),a=state.assignment,requestId=assignmentLoadRequest,detailId=++scoreDetailRequest;if(!assessment||!a||assessment.teacher_assignment_id!==a.id)return;const {data,error}=await client.from('school_assessment_scores').select('student_id,score,feedback').eq('assessment_id',id).eq('school_id',assessment.school_id).eq('class_id',assessment.class_id);if(!isCurrentAssignment(a,requestId)||detailId!==scoreDetailRequest||!state.assessments.some(x=>x.id===id))return;if(error)throw error;state.activeAssessment=assessment;state.scores=data||[];$('ts-score-editor').hidden=false;$('ts-score-title').textContent='النقط: '+assessment.title;$('ts-score-subtitle').textContent='السقف الأعلى: '+assessment.max_score+' · اترك الخانة فارغة إذا لم يصحح العمل بعد.';$('ts-score-rows').innerHTML=state.students.map(s=>{const score=state.scores.find(x=>x.student_id===s.student_id);return '<div class="ts-score-row" data-student="'+s.student_id+'"><div><strong>'+esc(s.profile?.display_name||'تلميذ')+'</strong><small>'+esc(s.student_id)+'</small></div><input class="ts-score-value" type="number" min="0" max="'+assessment.max_score+'" step=".01" placeholder="—" value="'+(score?esc(score.score):'')+'"><input class="ts-score-feedback" maxlength="1500" placeholder="تغذية راجعة (اختياري)" value="'+esc(score?.feedback||'')+'"></div>';}).join('');$('ts-score-editor').scrollIntoView({behavior:'smooth',block:'start'});}
async function saveScores(){
  const a=state.assignment,assessment=state.activeAssessment,requestId=assignmentLoadRequest;
  if(!assessment)throw new Error('اختر تقويماً أولاً.');
  if(!a||assessment.teacher_assignment_id!==a.id)throw new Error('التقويم لا ينتمي إلى الإسناد النشط. أعد اختياره قبل حفظ النقط.');
  const rows=[...$('ts-score-rows').querySelectorAll('[data-student]')];
  const entries=[];
  for(const el of rows){
    const raw=el.querySelector('.ts-score-value').value;
    if(raw==='')continue;
    const score=Number(raw);
    if(!Number.isFinite(score)||score<0||score>assessment.max_score)throw new Error('تأكد من أن كل نقطة بين صفر وسقف التقويم ('+assessment.max_score+').');
    entries.push({studentId:el.dataset.student,label:(el.querySelector('strong')?.textContent||el.dataset.student),score,feedback:el.querySelector('.ts-score-feedback').value.trim()});
  }
  let saved=0;const failures=[];
  for(const entry of entries){
    const row={school_id:a.school_id,class_id:a.class_id,assessment_id:assessment.id,student_id:entry.studentId,score:entry.score,feedback:entry.feedback,entered_by:state.user.id,updated_at:new Date().toISOString()};
    try{const {error}=await client.from('school_assessment_scores').upsert(row,{onConflict:'assessment_id,student_id'});if(error)throw error;saved++;}
    catch(err){failures.push({...entry,message:err?.message||'تعذر الحفظ'});}
    if(!isCurrentAssignment(a,requestId)||state.activeAssessment?.id!==assessment.id)return;
  }
  if(!isCurrentAssignment(a,requestId)||state.activeAssessment?.id!==assessment.id)return;
  if(saved){
    await loadAssessments(requestId);
    if(!isCurrentAssignment(a,requestId))return;
    await openScores(assessment.id);
    if(!isCurrentAssignment(a,requestId))return;
  }
  if(failures.length){
    const editorRows=$('ts-score-rows')?[...$('ts-score-rows').querySelectorAll('[data-student]')]:[];
    failures.forEach(failure=>{
      const rowEl=editorRows.find(x=>x.dataset.student===failure.studentId);if(!rowEl)return;
      const scoreInput=rowEl.querySelector('.ts-score-value'),feedbackInput=rowEl.querySelector('.ts-score-feedback');
      if(scoreInput)scoreInput.value=String(failure.score);
      if(feedbackInput)feedbackInput.value=failure.feedback;
      rowEl.classList.add('has-error');rowEl.setAttribute('data-score-error',failure.message);
      const note=document.createElement('small');note.className='ts-score-error';note.textContent='تعذر حفظ نقطة '+failure.label+': '+failure.message;
      rowEl.appendChild(note);
    });
    msg('تم حفظ '+saved+' نقطة، وتعذر حفظ '+failures.length+' نقطة. الصفوف التي لم تُحفظ معلَّمة أدناه؛ أعد المحاولة بعد معالجة الخطأ.',true);return;
  }
  msg('تم حفظ النقط المدخلة بنجاح.');
}
async function publish(id){const item=state.assessments.find(x=>x.id===id);if(!item)return;const {error}=await client.from('school_assessments').update({is_published:!item.is_published,updated_at:new Date().toISOString()}).eq('id',id).eq('school_id',item.school_id).eq('class_id',item.class_id);if(error)throw error;await loadAssessments();msg(item.is_published?'تم إيقاف نشر النتائج.':'أصبحت النتائج منشورة ومتاحة للتلاميذ المعنيين.');}
function renderRoster(){$('ts-roster-list').innerHTML=state.students.length?state.students.map((s,i)=>'<div class="ts-row"><div><strong>'+esc(s.profile?.display_name||'تلميذ')+'</strong><small>رقم '+(i+1)+'</small></div><span class="ts-status">'+esc(s.student_id)+'</span><span class="ts-status">مسجل بالقسم</span></div>').join(''):'<div class="ts-empty">لا يوجد تلاميذ مسجلون في القسم.</div>';}
async function action(btn,fn){btn.disabled=true;try{await fn();}catch(e){msg(e.message||'تعذر تنفيذ العملية.',true);}finally{btn.disabled=false;}}
if(window.GOSVTAuthRecovery)window.GOSVTAuthRecovery.attach({client,formId:'ts-login-form',emailId:'ts-email',messageId:'ts-login-message',forgotId:'ts-forgot-password'});
$('ts-login-form').addEventListener('submit',e=>{e.preventDefault();action(e.submitter,async()=>{const {data,error}=await client.auth.signInWithPassword({email:$('ts-email').value.trim(),password:$('ts-password').value});if(error)throw error;await boot(data.user).catch(error=>{if(state.user?.id===data.user.id)throw error;});});});
$('ts-signout').addEventListener('click',()=>action($('ts-signout'),async()=>{await client.auth.signOut();state.user=null;state.assignments=[];resetEditingForms();$('ts-dashboard').hidden=true;$('ts-login').hidden=false;$('ts-signout').hidden=true;$('ts-identity').textContent='';$('ts-password').value='';}));
$('ts-assignment').addEventListener('change',()=>action($('ts-assignment'),loadAssignment));$('ts-date').addEventListener('change',()=>action($('ts-date'),loadAttendance));
$('ts-save-attendance').addEventListener('click',()=>action($('ts-save-attendance'),saveAttendance));$('ts-assessment-form').addEventListener('submit',e=>action(e.submitter,()=>createAssessment(e)));
$('ts-save-scores').addEventListener('click',()=>action($('ts-save-scores'),saveScores));
const tsTabs=[...document.querySelectorAll('[data-ts-tab]')];
tsTabs.forEach((tab,index)=>{
 tab.addEventListener('click',()=>activeTab(tab.dataset.tsTab));
 tab.addEventListener('keydown',event=>{
  if(!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  event.preventDefault();
  let next=index;
  if(event.key==='ArrowDown'||event.key==='ArrowRight')next=(index+1)%tsTabs.length;
  else if(event.key==='ArrowUp'||event.key==='ArrowLeft')next=(index-1+tsTabs.length)%tsTabs.length;
  else if(event.key==='Home')next=0;
  else if(event.key==='End')next=tsTabs.length-1;
  activeTab(tsTabs[next].dataset.tsTab,true);
 });
});
activeTab('attendance');
$('ts-homework-form').addEventListener('submit',e=>action(e.submitter,()=>createHomework(e)));
$('ts-plan-form').addEventListener('submit',e=>action(e.submitter,()=>saveLessonPlan(e)));
$('ts-resource-form').addEventListener('submit',e=>action(e.submitter,()=>createResource(e)));
$('ts-resource-cancel').addEventListener('click',cancelResourceEdit);
$('ts-resource-list').addEventListener('click',e=>{const open=e.target.closest('[data-open-resource]'),pub=e.target.closest('[data-resource-publish]'),edit=e.target.closest('[data-resource-edit]'),del=e.target.closest('[data-resource-delete]');if(open)action(open,()=>openResourceFile(open.dataset.openResource));if(pub)action(pub,()=>toggleResource(pub.dataset.resourcePublish));if(edit)editResource(edit.dataset.resourceEdit);if(del)action(del,()=>deleteResource(del.dataset.resourceDelete));});
$('ts-plan-list').addEventListener('click',e=>{const open=e.target.closest('[data-plan-open]'),del=e.target.closest('[data-plan-delete]'),back=e.target.closest('[data-plan-back]'),edit=e.target.closest('[data-plan-edit]');if(open)showLessonPlan(open.dataset.planOpen);if(edit)editLessonPlan(edit.dataset.planEdit);if(del)action(del,()=>deleteLessonPlan(del.dataset.planDelete));if(back)loadLessonPlans();});
$('ts-plan-cancel').addEventListener('click',cancelLessonPlanEdit);
$('ts-homework-cancel').addEventListener('click',cancelHomeworkEdit);
$('ts-assessment-cancel').addEventListener('click',cancelAssessmentEdit);
$('ts-open-meeting').addEventListener('click',()=>{const launcher=document.querySelector('.gsl-launcher');if(launcher)launcher.click();else msg('خدمة الاجتماعات لم تجهز بعد. أعد تحميل الصفحة بعد تسجيل الدخول.',true);});
$('ts-meeting-schedule-form').addEventListener('submit',e=>action(e.submitter,()=>scheduleClassMeeting(e)));
$('ts-refresh-meetings').addEventListener('click',()=>action($('ts-refresh-meetings'),loadClassMeetings));
$('ts-meeting-sessions').addEventListener('click',e=>{const start=e.target.closest('[data-meeting-start]'),cancel=e.target.closest('[data-meeting-cancel]');if(start)action(start,()=>startClassMeeting(start.dataset.meetingStart));if(cancel)action(cancel,()=>cancelClassMeeting(cancel.dataset.meetingCancel));});
$('ts-meeting-invite').addEventListener('click',async e=>{const button=e.target.closest('[data-copy-class-invite]');if(!button)return;try{await navigator.clipboard.writeText($('ts-meeting-invite').dataset.inviteText||'');button.textContent='تم نسخ الدعوة ✓';}catch(_){msg('تعذر النسخ التلقائي. يمكنك تحديد نص الدعوة من رسالة التأكيد ومشاركته يدوياً.',true);}});
$('ts-meeting-start').value=localDateTimeValue(new Date(Date.now()+30*60000));
$('ts-homework-list').addEventListener('click',e=>{const open=e.target.closest('[data-homework-submissions]'),pub=e.target.closest('[data-homework-publish]'),edit=e.target.closest('[data-homework-edit]'),del=e.target.closest('[data-homework-delete]');if(open)action(open,()=>openHomeworkSubmissions(open.dataset.homeworkSubmissions));if(pub)action(pub,()=>publishHomework(pub.dataset.homeworkPublish));if(edit)editHomework(edit.dataset.homeworkEdit);if(del)action(del,()=>deleteHomework(del.dataset.homeworkDelete));});
$('ts-homework-submission-list').addEventListener('click',e=>{const save=e.target.closest('[data-save-homework-grade]');if(save)action(save,()=>saveHomeworkGrade(save));});
$('ts-assessment-list').addEventListener('click',e=>{const edit=e.target.closest('[data-edit-scores]'),pub=e.target.closest('[data-publish]'),editItem=e.target.closest('[data-assessment-edit]'),del=e.target.closest('[data-assessment-delete]');if(edit)action(edit,()=>openScores(edit.dataset.editScores));if(pub)action(pub,()=>publish(pub.dataset.publish));if(editItem)editAssessment(editItem.dataset.assessmentEdit);if(del)action(del,()=>deleteAssessment(del.dataset.assessmentDelete));});
client.auth.getUser().then(({data,error})=>{if(error)throw error;if(data.user)boot(data.user).catch(e=>{if(state.user?.id!==data.user.id)return;$('ts-login-message').textContent=e.message;$('ts-login-message').classList.add('error');});}).catch(e=>{$('ts-login-message').textContent=e.message;});
client.auth.onAuthStateChange((event,session)=>{const nextId=session?.user?.id||null;if(event==='SIGNED_OUT'||(state.user?.id&&nextId&&nextId!==state.user.id)){teacherBootRequest++;assignmentLoadRequest++;resourceLoadRequest++;state.user=null;state.assignment=null;state.assignments=[];state.resources=[];$('ts-dashboard').hidden=true;$('ts-login').hidden=false;$('ts-signout').hidden=true;}});
})();