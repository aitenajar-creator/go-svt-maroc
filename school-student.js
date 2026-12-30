(() => {
'use strict';
const client=window.supabaseClient,$=id=>document.getElementById(id);
if(!client)return;
let studentBootRequest=0,classLoadRequest=0,resourceLoadRequest=0;
const state={user:null,school:null,memberships:[],classes:[],activeClass:null,years:[],assignments:[],subjects:[],timetable:[],assessments:[],scores:[],homework:[],homeworkSubmissions:[],resources:[],liveSessions:[]};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const days=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const say=(s,error=false)=>{$('ss-message').textContent=s;$('ss-message').className='ss-message'+(error?' error':'');};
const empty='<div class="ss-empty">لا توجد بيانات متاحة حالياً.</div>';
function resetAdditionalLearning(){window.GOSVTSchoolLearning?.reset();}
function loadAdditionalLearning(){if(state.user)window.GOSVTSchoolLearning?.mount(state.user,state.classes);}
function tab(name){
 document.querySelectorAll('[data-ss-tab]').forEach(b=>b.classList.toggle('active',b.dataset.ssTab===name));
 ['schedule','assessments','results','learning','homework','meetings','resources'].forEach(id=>{const panel=$('ss-'+id);if(panel)panel.hidden=id!==name;});
 if(name==='learning')loadAdditionalLearning();
 if(name==='resources')loadClassResources().catch(e=>say(e.message||'تعذر تحميل الموارد.',true));
 if(name==='meetings')loadLiveSessions().catch(e=>say(e.message||'تعذر تحميل الحصص المباشرة.',true));
}

$('ss-refresh-meetings').addEventListener('click',()=>run($('ss-refresh-meetings'),loadLiveSessions));
$('ss-refresh-resources').addEventListener('click',()=>run($('ss-refresh-resources'),loadClassResources));
$('ss-meeting-list').addEventListener('click',e=>{const button=e.target.closest('[data-join-school-meeting]');if(!button)return;run(button,async()=>{if(!window.GoSVTLive?.openScheduledSession)throw new Error('خدمة الاجتماعات لم تجهز بعد. أعد تحميل الصفحة.');await window.GoSVTLive.openScheduledSession(button.dataset.joinSchoolMeeting,'student-space');});});
async function boot(user){
 const bootRequest=++studentBootRequest;
 classLoadRequest++;resourceLoadRequest++;state.user=user;
 const isCurrentBoot=()=>studentBootRequest===bootRequest&&state.user?.id===user.id;
 try{
  const {data:memberships,error}=await client.from('school_memberships').select('school_id,role,status').eq('user_id',user.id).eq('role','student').eq('status','active');
  if(!isCurrentBoot())return;
  if(error)throw error;
  if(!memberships?.length)throw new Error('لا يوجد تسجيل مدرسي نشط مرتبط بهذا الحساب. يرجى التواصل مع إدارة المدرسة.');
  state.memberships=memberships;
  const schoolIds=memberships.map(x=>x.school_id);
  const {data:roster,error:re}=await client.from('school_class_members').select('school_id,class_id,status,enrolled_at').eq('student_id',user.id).eq('status','active').in('school_id',schoolIds);
  if(!isCurrentBoot())return;
  if(re)throw re;
  if(!roster?.length)throw new Error('حسابك مسجل بالمدرسة، لكن لم يتم إسنادك إلى قسم بعد.');
  const classIds=[...new Set(roster.map(x=>x.class_id))];
  const [{data:classes,error:ce},{data:schools,error:se},{data:profile,error:pe}]=await Promise.all([
   client.from('school_classes').select('id,school_id,name,code,study_level,study_track,academic_year_id').in('id',classIds),
   client.from('virtual_schools').select('id,name').in('id',schoolIds),
   client.from('profiles').select('display_name').eq('id',user.id).maybeSingle()
  ]);
  if(!isCurrentBoot())return;
  if(ce)throw ce;if(se)throw se;if(pe)throw pe;
  state.classes=(classes||[]).filter(c=>roster.some(r=>r.class_id===c.id&&r.school_id===c.school_id));
  state.schools=schools||[];
  state.displayName=profile?.display_name||user.email||'التلميذ';
  $('ss-student-name').textContent='مرحباً، '+state.displayName;
  $('ss-class-select').innerHTML=state.classes.map(c=>'<option value="'+c.id+'">'+esc(c.name)+' · '+esc(c.study_track||c.study_level)+'</option>').join('');
  $('ss-login').hidden=true;$('ss-dashboard').hidden=false;$('ss-signout').hidden=false;$('ss-identity').textContent=user.email||'';
  await loadClass();
 }catch(error){
  if(!isCurrentBoot())return;
  throw error;
 }
}
async function loadClass(){const requestId=++classLoadRequest,resourceRequestId=++resourceLoadRequest;const c=state.classes.find(x=>x.id===$('ss-class-select').value)||state.classes[0];if(!c)return;state.activeClass=c;const school=state.schools.find(x=>x.id===c.school_id);$('ss-school-name').textContent=school?.name||'مدرستي الافتراضية';const [{data:year,error:ye},{data:assignments,error:ae},{data:times,error:te},{data:assessments,error:xe},{data:homework,error:he},{data:resources,error:resourceError}]=await Promise.all([client.from('school_academic_years').select('name,status').eq('id',c.academic_year_id).maybeSingle(),client.from('school_teacher_assignments').select('id,subject_id,teacher_id,weekly_hours').eq('school_id',c.school_id).eq('class_id',c.id).eq('status','active'),client.from('school_timetable_entries').select('id,teacher_assignment_id,weekday,starts_at,ends_at,delivery_mode,room_label,meeting_url').eq('school_id',c.school_id).eq('class_id',c.id).eq('is_active',true).order('weekday').order('starts_at'),client.from('school_assessments').select('id,title,assessment_type,held_on,max_score,coefficient,description,teacher_assignment_id').eq('school_id',c.school_id).eq('class_id',c.id).eq('is_published',true).order('held_on',{ascending:false}),client.from('school_homework').select('id,title,instructions,due_at,max_score,allow_late,teacher_assignment_id').eq('school_id',c.school_id).eq('class_id',c.id).eq('is_published',true).order('due_at'),client.from('school_class_resources').select('id,title,lesson_topic,description,resource_type,resource_url,storage_path,file_name,created_at').eq('school_id',c.school_id).eq('class_id',c.id).eq('is_published',true).order('created_at',{ascending:false})]);if(requestId!==classLoadRequest||state.activeClass?.id!==c.id)return;if(ye)throw ye;if(ae)throw ae;if(te)throw te;if(xe)throw xe;if(he)throw he;if(resourceRequestId===resourceLoadRequest&&resourceError)throw resourceError;if(resourceRequestId===resourceLoadRequest)state.resources=resources||[];state.year=year;state.assignments=assignments||[];state.timetable=times||[];state.assessments=assessments||[];state.homework=homework||[];const subjectIds=[...new Set(state.assignments.map(x=>x.subject_id))];const {data:subjects,error:se}=await client.from('tutoring_subjects').select('id,name').in('id',subjectIds.length?subjectIds:['00000000-0000-0000-0000-000000000000']);if(requestId!==classLoadRequest||state.activeClass?.id!==c.id)return;if(se)throw se;state.subjects=subjects||[];const homeworkIds=state.homework.map(x=>x.id);if(homeworkIds.length){const {data:submissions,error:submissionError}=await client.from('school_homework_submissions').select('id,homework_id,response,status,score,feedback,submitted_at,graded_at').eq('student_id',state.user.id).in('homework_id',homeworkIds);if(requestId!==classLoadRequest||state.activeClass?.id!==c.id)return;if(submissionError)throw submissionError;state.homeworkSubmissions=submissions||[];}else state.homeworkSubmissions=[];const assessmentIds=state.assessments.map(x=>x.id);if(assessmentIds.length){const {data:scores,error:scoreError}=await client.from('school_assessment_scores').select('assessment_id,score,feedback,updated_at').eq('student_id',state.user.id).in('assessment_id',assessmentIds);if(requestId!==classLoadRequest||state.activeClass?.id!==c.id)return;if(scoreError)throw scoreError;state.scores=scores||[];}else state.scores=[];$('ss-academic-year').textContent=year?.name||'السنة الدراسية';$('ss-stat-schedule').textContent=state.timetable.length;$('ss-stat-assessments').textContent=state.assessments.length;$('ss-stat-scores').textContent=state.scores.length;$('ss-stat-subjects').textContent=new Set(state.assignments.map(x=>x.subject_id)).size;renderSchedule();renderAssessments();renderResults();renderHomework();renderClassResources();await loadLiveSessions();say('تم تحديث بياناتك المدرسية.');}
async function loadLiveSessions(){
 const box=$('ss-meeting-list');if(!box||!state.user)return;
 box.innerHTML='<div class="ss-empty">جارٍ تحميل الحصص القادمة...</div>';
 const {data,error}=await client.functions.invoke('livekit-token',{body:{action:'list-upcoming',area:'student-space'}});
 if(error){state.liveSessions=[];box.innerHTML='<div class="ss-empty">تعذر تحديث قائمة الحصص الآن. يمكنك المحاولة مجدداً من زر التحديث.</div>';return;}
 state.liveSessions=data?.sessions||[];renderLiveSessions();
}
function renderLiveSessions(){
 const box=$('ss-meeting-list');if(!box)return;
 box.innerHTML=state.liveSessions.length?state.liveSessions.map(s=>{
  const starts=new Date(s.starts_at),canJoin=s.status==='live'||(s.status==='scheduled'&&starts.getTime()<=Date.now()+15*60*1000);
  const status=s.status==='live'?'مباشرة الآن':s.status==='scheduled'?'موعد قادم':'';
  return '<article class="ss-live-session"><div><strong>'+esc(s.title)+'</strong><small>'+esc(starts.toLocaleString('ar-MA',{dateStyle:'full',timeStyle:'short'}))+' · '+Number(s.duration_minutes||60)+' دقيقة</small><span class="ss-live-status '+(s.status==='live'?'is-live':'')+'">'+status+'</span></div><button type="button" class="ss-primary" data-join-school-meeting="'+s.id+'" '+(!canJoin?'disabled title="يمكنك الالتحاق قبل البداية بـ15 دقيقة"':'')+'>الالتحاق بالحصة</button></article>';
 }).join(''):'<div class="ss-empty">لا توجد حصص مباشرة مدعوك إليها حالياً. ستظهر هنا دعوات أساتذتك عند جدولة الحصص.</div>';
}
function subjectName(aid){const a=state.assignments.find(x=>x.id===aid);return state.subjects.find(x=>x.id===a?.subject_id)?.name||'حصة دراسية';}


const RESOURCE_BUCKET='school-class-resources';
const resourceLabels={document:'وثيقة / ملف',video:'فيديو تعليمي',simulation:'محاكاة / مختبر افتراضي',article:'مقال علمي',link:'رابط تعليمي'};
function renderClassResources(){
 const box=$('ss-resource-list');if(!box)return;
 box.innerHTML=state.resources.length?state.resources.map(r=>'<article class="ss-row"><div><strong>'+esc(r.title)+'</strong><small>'+esc(r.lesson_topic||'مورد عام')+' · '+resourceLabels[r.resource_type]+'</small><p>'+esc(r.description||'')+'</p>'+(r.file_name?'<small>📎 '+esc(r.file_name)+'</small>':'')+'</div>'+(r.resource_url?'<a href="'+esc(r.resource_url)+'" target="_blank" rel="noopener noreferrer">فتح الرابط ↗</a>':r.storage_path?'<button type="button" class="resource-open-link" data-open-resource="'+r.id+'">فتح الملف ↗</button>':'<span class="ss-status">الملف غير متاح حالياً</span>')+'</article>').join(''):'<div class="ss-empty">لا توجد موارد منشورة لهذا القسم حالياً. ستظهر هنا الموارد التي يشاركها أستاذك.</div>';
}
function openResourceTab(){const tab=window.open('about:blank','_blank');if(tab){try{tab.opener=null;}catch(_){}try{tab.document.title='جارٍ تجهيز الملف...';}catch(_){}}return tab;}
async function openResourceFile(id){
 const activeClass=state.activeClass,userId=state.user?.id,r=state.resources.find(x=>x.id===id&&x.storage_path);
 if(!activeClass||!userId||!r)throw new Error('تعذر العثور على الملف المطلوب.');
 const classId=activeClass.id,schoolId=activeClass.school_id,tab=openResourceTab();
 if(!tab)throw new Error('تعذر فتح نافذة جديدة. اسمح بالنوافذ المنبثقة لهذا الموقع ثم أعد المحاولة.');
 try{
  const {data:signed,error}=await client.storage.from(RESOURCE_BUCKET).createSignedUrl(r.storage_path,600);
  if(error)throw error;
  if(!signed?.signedUrl)throw new Error('تعذر إنشاء رابط مؤقت للملف.');
  const current=state.resources.find(x=>x.id===r.id);
  if(state.user?.id!==userId||state.activeClass?.id!==classId||state.activeClass?.school_id!==schoolId||current?.storage_path!==r.storage_path)throw new Error('تغير الحساب أو القسم قبل تجهيز الملف؛ أعد المحاولة.');
  tab.location.replace(signed.signedUrl);
 }catch(err){if(tab&&!tab.closed){try{tab.close();}catch(_){}}throw err;}
}
async function loadClassResources(){
 const activeClass=state.activeClass;
 if(!activeClass||!state.user)return;
 const classId=activeClass.id,schoolId=activeClass.school_id,userId=state.user.id,resourceRequestId=++resourceLoadRequest;
 const {data,error}=await client.from('school_class_resources').select('id,title,lesson_topic,description,resource_type,resource_url,storage_path,file_name,created_at').eq('school_id',schoolId).eq('class_id',classId).eq('is_published',true).order('created_at',{ascending:false});
 if(state.user?.id!==userId||state.activeClass?.id!==classId||state.activeClass?.school_id!==schoolId||resourceRequestId!==resourceLoadRequest)return;
 if(error)throw error;
 state.resources=data||[];
 renderClassResources();say('تم تحديث الموارد التعليمية للقسم.');
}

function renderSchedule(){const grouped=new Map();state.timetable.forEach(x=>{if(!grouped.has(x.weekday))grouped.set(x.weekday,[]);grouped.get(x.weekday).push(x);});$('ss-schedule-list').innerHTML=grouped.size?[...grouped.entries()].sort((a,b)=>a[0]-b[0]).map(([day,items])=>'<div class="ss-day"><h3>'+days[day]+'</h3>'+items.map(x=>'<div class="ss-slot"><time>'+esc(String(x.starts_at).slice(0,5))+' – '+esc(String(x.ends_at).slice(0,5))+'</time><div><strong>'+esc(subjectName(x.teacher_assignment_id))+'</strong><small>'+esc(state.activeClass.name)+'</small></div><div>'+esc(x.room_label||'')+'<small>'+esc(x.delivery_mode||'')+'</small></div>'+(x.meeting_url?'<a href="'+esc(x.meeting_url)+'" target="_blank" rel="noopener">رابط الحصة</a>':'<span></span>')+'</div>').join('')+'</div>').join(''):empty;}
function renderAssessments(){$('ss-assessment-list').innerHTML=state.assessments.length?state.assessments.map(x=>'<div class="ss-row"><div><strong>'+esc(x.title)+'</strong><small>'+esc(x.held_on)+' · '+esc(x.assessment_type)+'</small></div><div><span>المادة: '+esc(subjectName(x.teacher_assignment_id))+'</span><small>السقف: '+x.max_score+' · المعامل: '+x.coefficient+'</small></div><span class="ss-status">منشور</span></div>').join(''):empty;}
function renderHomework(){$('ss-homework-list').innerHTML=state.homework.length?state.homework.map(h=>{const sub=state.homeworkSubmissions.find(x=>x.homework_id===h.id);const expired=h.due_at&&new Date(h.due_at).getTime()<Date.now()&&!h.allow_late;const canAnswer=!expired&&(!sub||sub.status==='returned');const status=sub?(sub.status==='graded'?'تم التصحيح':sub.status==='returned'?'أعيد إليك للمراجعة':'تم التسليم'):'واجب جديد';return '<article class="ss-homework-card"><div class="ss-homework-head"><strong>'+esc(h.title)+'</strong><span class="ss-status">'+status+'</span></div><p>'+esc(h.instructions||'لا توجد تعليمات إضافية.')+'</p><small>'+(h.due_at?'آخر أجل: '+esc(h.due_at.replace('T',' ').slice(0,16)):'دون أجل محدد')+' · النقطة القصوى '+h.max_score+'</small>'+(sub?'<div class="ss-homework-submitted"><strong>إجابتك السابقة</strong><p>'+esc(sub.response)+'</p>'+(sub.score!==null?'<b class="ss-score">'+sub.score+' / '+h.max_score+'</b>':'')+(sub.feedback?'<p class="ss-feedback">'+esc(sub.feedback)+'</p>':'')+'</div>':'')+(canAnswer?'<form class="ss-homework-form" data-homework-form="'+h.id+'" data-submission-id="'+(sub?.id||'')+'"><label>'+(sub?'عدّل إجابتك ثم أعد إرسالها':'إجابتك')+'</label><textarea name="response" rows="4" maxlength="20000" required placeholder="اكتب إجابتك هنا...">'+esc(sub?.response||'')+'</textarea><button class="ss-primary" type="submit">'+(sub?'إعادة إرسال الواجب':'إرسال الواجب')+'</button></form>':!sub&&expired?'<div class="ss-empty">انتهى أجل التسليم لهذا الواجب.</div>':'')+'</article>';}).join(''):'<div class="ss-empty">لا توجد واجبات منشورة لقسمك حالياً.</div>';}

function renderResults(){$('ss-results-list').innerHTML=state.scores.length?state.scores.map(s=>{const a=state.assessments.find(x=>x.id===s.assessment_id);return '<div class="ss-row"><div><strong>'+esc(a?.title||'تقويم')+'</strong><small>'+esc(a?.held_on||'')+' · '+esc(subjectName(a?.teacher_assignment_id))+'</small></div><div class="ss-score">'+s.score+' / '+(a?.max_score??'—')+'</div><div><span>'+esc(s.feedback||'لا توجد ملاحظة من الأستاذ')+'</span><small>'+esc(s.updated_at?.slice(0,10)||'')+'</small></div></div>';}).join(''):empty;}
async function run(btn,fn){if(btn)btn.disabled=true;try{await fn();}catch(e){say(e.message||'تعذر تحميل البيانات أو تنفيذ العملية.',true);}finally{if(btn)btn.disabled=false;}}
if(window.GOSVTAuthRecovery)window.GOSVTAuthRecovery.attach({client,formId:'ss-login-form',emailId:'ss-email',messageId:'ss-login-message',forgotId:'ss-forgot-password'});
$('ss-login-form').addEventListener('submit',e=>{e.preventDefault();run(e.submitter,async()=>{const {data,error}=await client.auth.signInWithPassword({email:$('ss-email').value.trim(),password:$('ss-password').value});if(error)throw error;await boot(data.user);});});
$('ss-signout').addEventListener('click',()=>run($('ss-signout'),async()=>{await client.auth.signOut();studentBootRequest++;classLoadRequest++;resourceLoadRequest++;resetAdditionalLearning();state.user=null;state.activeClass=null;state.classes=[];state.memberships=[];state.resources=[];$('ss-dashboard').hidden=true;$('ss-login').hidden=false;$('ss-signout').hidden=true;$('ss-password').value='';}));
$('ss-resource-list').addEventListener('click',e=>{const open=e.target.closest('[data-open-resource]');if(open)run(open,()=>openResourceFile(open.dataset.openResource));});
$('ss-homework-list').addEventListener('submit',e=>{const form=e.target.closest('[data-homework-form]');if(!form)return;e.preventDefault();run(form.querySelector('button'),async()=>{const h=state.homework.find(x=>x.id===form.dataset.homeworkForm);if(!h)throw new Error('تعذر العثور على الواجب.');const response=form.querySelector('[name="response"]').value.trim();if(!response)throw new Error('اكتب إجابتك قبل الإرسال.');const payload={response,status:'submitted',submitted_at:new Date().toISOString(),updated_at:new Date().toISOString()};const submissionId=form.dataset.submissionId;const result=submissionId?await client.from('school_homework_submissions').update(payload).eq('id',submissionId).eq('school_id',state.activeClass.school_id).eq('class_id',state.activeClass.id).eq('homework_id',h.id).eq('student_id',state.user.id):await client.from('school_homework_submissions').insert({school_id:state.activeClass.school_id,class_id:state.activeClass.id,homework_id:h.id,student_id:state.user.id,...payload});if(result.error)throw result.error;await loadClass();say('تم إرسال إجابتك بنجاح.');});});
$('ss-class-select').addEventListener('change',()=>run($('ss-class-select'),async()=>{const learningActive=document.querySelector('[data-ss-tab].active')?.dataset.ssTab==='learning';resetAdditionalLearning();await loadClass();if(learningActive)loadAdditionalLearning();}));document.querySelectorAll('[data-ss-tab]').forEach(b=>b.addEventListener('click',()=>tab(b.dataset.ssTab)));
client.auth.getUser().then(({data,error})=>{if(error)throw error;if(data.user)boot(data.user).catch(e=>{$('ss-login-message').textContent=e.message;$('ss-login-message').classList.add('error');});}).catch(e=>{$('ss-login-message').textContent=e.message;});
client.auth.onAuthStateChange((event,session)=>{const nextId=session?.user?.id||null;if(event==='SIGNED_OUT'||(state.user?.id&&nextId&&nextId!==state.user.id)){studentBootRequest++;classLoadRequest++;resourceLoadRequest++;resetAdditionalLearning();state.user=null;state.activeClass=null;state.classes=[];state.memberships=[];state.resources=[];$('ss-dashboard').hidden=true;$('ss-login').hidden=false;$('ss-signout').hidden=true;}});
})();
