(() => {
'use strict';
const client=window.supabaseClient;
const $=id=>document.getElementById(id);
const panel=$('tutoring-admin-panel');
if(!client||!panel)return;
let generation=0, subjects=[], teachers=[], courses=[], enrollments=[], payments=[], settlements=[];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function say(id,message,error=false){const el=$(id);if(el){el.textContent=message;el.className='message '+(error?'error':'muted');}}
async function isAdmin(userId){const {data:{user},error}=await client.auth.getUser();if(error||!user||user.id!==userId)return false;const {data,error:e}=await client.from('profiles').select('role').eq('id',user.id).maybeSingle();return !e&&data?.role==='admin';}
function reset(){subjects=[];teachers=[];courses=[];enrollments=[];payments=[];settlements=[];['tutoring-subjects-list','tutoring-courses-list','tutoring-enrollments-list','tutoring-payments-list','tutoring-settlements-list'].forEach(id=>{if($(id))$(id).textContent='سجّل الدخول بحساب المدير لعرض البيانات.';});}
function renderSubjects(){
 const select=$('tutoring-course-subject');
 select.innerHTML='<option value="">اختر المادة</option>'+subjects.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join('');
 $('tutoring-subjects-list').innerHTML=subjects.map(x=>'<article class="tutoring-admin-item"><strong>'+esc(x.name)+'</strong><small>'+esc(x.slug)+' · '+(x.is_active?'نشطة':'موقوفة')+'</small><button type="button" data-subject-toggle="'+x.id+'" data-active="'+x.is_active+'">'+(x.is_active?'إيقاف':'تفعيل')+'</button></article>').join('')||'<p>لم تتم إضافة مواد بعد.</p>';
}
function renderTeachers(){
 $('tutoring-course-teacher').innerHTML='<option value="">اختر الأستاذ</option>'+teachers.map(x=>'<option value="'+x.id+'">'+esc(x.display_name||x.id)+'</option>').join('');
 $('tutoring-teachers-list').innerHTML=teachers.map(x=>'<article class="tutoring-admin-item"><strong>'+esc(x.display_name||'أستاذ')+'</strong><small>'+esc(x.id)+'</small></article>').join('')||'<p>لم تتم إضافة أساتذة بعد.</p>';
 const settlementTeacher=$('tutoring-settlement-teacher');
 if(settlementTeacher){const previous=settlementTeacher.value;settlementTeacher.innerHTML='<option value="">اختر الأستاذ</option>'+teachers.map(x=>'<option value="'+x.id+'">'+esc(x.display_name||x.id)+'</option>').join('');if(teachers.some(x=>x.id===previous))settlementTeacher.value=previous;}
}
function renderCourses(){
 $('tutoring-courses-list').innerHTML=courses.map(x=>{const subject=subjects.find(s=>s.id===x.subject_id)?.name||'مادة';const teacher=x.teacher_label||teachers.find(t=>t.id===x.teacher_id)?.display_name||'أستاذ معتمد';return '<article class="tutoring-admin-item"><div><strong>'+esc(x.title)+'</strong><small>'+esc(subject)+' · '+esc(x.study_level)+(x.study_track?' · '+esc(x.study_track):'')+' · '+esc(teacher)+' · '+Number(x.price_amount).toFixed(2)+' DH · '+esc(x.status)+'</small></div><button type="button" data-course-toggle="'+x.id+'" data-status="'+x.status+'">'+(x.status==='published'?'إيقاف النشر':'نشر العرض')+'</button></article>';}).join('')||'<p>لا توجد عروض بعد.</p>';
 const teacherId=$('tutoring-settlement-teacher')?.value||'';
 const settlementCourse=$('tutoring-settlement-course');
 if(settlementCourse){const previous=settlementCourse.value;const options=courses.filter(x=>!teacherId||x.teacher_id===teacherId);settlementCourse.innerHTML='<option value="">مستحقات عامة للأستاذ</option>'+options.map(x=>'<option value="'+x.id+'">'+esc(x.title)+'</option>').join('');if(options.some(x=>x.id===previous))settlementCourse.value=previous;}
}
function renderEnrollments(){
 $('tutoring-enrollments-list').innerHTML=enrollments.map(x=>{const c=courses.find(z=>z.id===x.course_id);return '<article class="tutoring-admin-item"><div><strong>'+esc(c?.title||'عرض تعليمي')+'</strong><small>التلميذ: '+esc(x.student_name||x.student_id)+' · '+new Date(x.created_at).toLocaleString('ar-MA')+' · '+esc(x.status)+'</small></div>'+(x.status==='pending_review'?'<div class="tutoring-actions"><button type="button" data-enroll-approve="'+x.id+'">موافقة وإتاحة الأداء</button><button type="button" data-enroll-reject="'+x.id+'">رفض</button></div>':'')+'</article>';}).join('')||'<p>لا توجد طلبات تسجيل معلقة.</p>';
}
function renderPayments(){
 $('tutoring-payments-list').innerHTML=payments.map(x=>'<article class="tutoring-admin-item"><div><strong>'+esc(x.course_title||'تسجيل تعليمي')+' · '+Number(x.amount).toFixed(2)+' DH</strong><small>'+esc(x.student_name||x.student_id)+' · '+(x.payment_method==='manual'?'أداء يدوي':'أداء إلكتروني')+' · '+esc(x.payment_reference||'بدون مرجع')+' · '+new Date(x.created_at).toLocaleString('ar-MA')+'</small></div><div class="tutoring-actions">'+(x.proof_path?'<button type="button" data-proof-open="'+esc(x.proof_path)+'">فتح الإثبات</button>':'')+'<button type="button" data-payment-confirm="'+x.id+'">تأكيد الأداء</button><button type="button" data-payment-reject="'+x.id+'">رفض</button></div></article>').join('')||'<p>لا توجد أداءات قيد المراجعة.</p>';
}
function renderSettlements(){
 const host=$('tutoring-settlements-list');if(!host)return;
 host.innerHTML=settlements.map(x=>{
  const teacher=teachers.find(t=>t.id===x.teacher_id)?.display_name||x.teacher_id;
  const course=courses.find(c=>c.id===x.course_id)?.title||'مستحقات عامة';
  const remaining=Math.max(0,Number(x.amount_due)-Number(x.amount_paid));
  const status=x.status==='paid'?'مصروفة بالكامل':x.status==='partially_paid'?'مصروف جزء منها':'بانتظار الصرف';
  return '<article class="tutoring-admin-item"><div><strong>'+esc(teacher)+' · '+esc(course)+'</strong><small>'+esc(x.period_start)+' → '+esc(x.period_end)+' · المستحق: '+Number(x.amount_due).toFixed(2)+' DH · المصروف: '+Number(x.amount_paid).toFixed(2)+' DH · المتبقي: '+remaining.toFixed(2)+' DH · '+status+(x.payment_reference?' · المرجع: '+esc(x.payment_reference):'')+'</small></div>'+(x.status!=='paid'?'<button type="button" data-settlement-pay="'+x.id+'">تأكيد صرف المتبقي</button>':'')+'</article>';
 }).join('')||'<p>لا توجد بيانات مستحقات مسجلة بعد.</p>';
}
async function load(version=generation){
 say('tutoring-admin-status','جارٍ تحميل بيانات منصة الدروس الخصوصية…');
 const [s,t,c,e,p,z]=await Promise.all([
  client.from('tutoring_subjects').select('id,name,slug,is_active').order('sort_order').order('name'),
  client.from('profiles').select('id,display_name').eq('role','teacher').order('display_name').limit(500),
  client.from('tutoring_courses').select('id,subject_id,teacher_id,teacher_label,title,study_level,study_track,price_amount,status,capacity').order('created_at',{ascending:false}).limit(300),
  client.from('tutoring_enrollments').select('id,course_id,student_id,status,created_at').eq('status','pending_review').order('created_at').limit(300),
  client.from('tutoring_payments').select('id,enrollment_id,student_id,payment_method,amount,payment_reference,proof_path,status,created_at').eq('status','pending_review').order('created_at').limit(300),
  client.from('tutoring_teacher_settlements').select('id,teacher_id,course_id,period_start,period_end,amount_due,amount_paid,currency,status,payment_method,payment_reference,paid_at,notes,created_at').order('created_at',{ascending:false}).limit(500)
 ]);
 if(version!==generation)return;
 for(const r of [s,t,c,e,p,z])if(r.error)throw r.error;
 subjects=s.data||[];teachers=t.data||[];courses=c.data||[];enrollments=e.data||[];payments=p.data||[];settlements=z.data||[];
 const studentIds=[...new Set([...enrollments.map(x=>x.student_id),...payments.map(x=>x.student_id)])];
 const enrollIds=[...new Set(payments.map(x=>x.enrollment_id))];
 const [profiles,linkedEnrollments]=await Promise.all([
  studentIds.length?client.from('profiles').select('id,display_name').in('id',studentIds):Promise.resolve({data:[],error:null}),
  enrollIds.length?client.from('tutoring_enrollments').select('id,course_id').in('id',enrollIds):Promise.resolve({data:[],error:null})
 ]);
 if(profiles.error)throw profiles.error;if(linkedEnrollments.error)throw linkedEnrollments.error;
 const profileMap=new Map((profiles.data||[]).map(x=>[x.id,x.display_name]));
 const enrollmentMap=new Map((linkedEnrollments.data||[]).map(x=>[x.id,x.course_id]));
 const courseMap=new Map(courses.map(x=>[x.id,x.title]));
 enrollments=enrollments.map(x=>({...x,student_name:profileMap.get(x.student_id)||x.student_id}));
 payments=payments.map(x=>({...x,student_name:profileMap.get(x.student_id)||x.student_id,course_title:courseMap.get(enrollmentMap.get(x.enrollment_id))||'عرض تعليمي'}));
 renderSubjects();renderTeachers();renderCourses();renderEnrollments();renderPayments();renderSettlements();
 say('tutoring-admin-status','تم تحميل البيانات. المواد: '+subjects.length+' · الأساتذة: '+teachers.length+' · العروض: '+courses.length+' · طلبات التسجيل المعلقة: '+enrollments.length+' · الأداءات المعلقة: '+payments.length+'.');
}
async function boot(userId){const version=++generation;panel.hidden=true;reset();if(!userId)return;try{if(!await isAdmin(userId)||version!==generation)return;panel.hidden=false;await load(version);}catch(e){if(version===generation)say('tutoring-admin-status','تعذر تحميل المنصة: '+e.message,true);}}
$('tutoring-teacher-form').addEventListener('submit',async e=>{e.preventDefault();const btn=$('tutoring-teacher-invite');btn.disabled=true;try{const {data,error}=await client.functions.invoke('admin-invite-tutoring-teacher',{body:{displayName:$('tutoring-teacher-name').value.trim(),email:$('tutoring-teacher-email').value.trim()}});if(error)throw error;if(data?.error)throw new Error(data.error);$('tutoring-teacher-form').reset();await load();say('tutoring-admin-status',data?.status==='already_teacher'?'هذا الحساب أستاذ معتمد بالفعل.':'تم إرسال دعوة الأستاذ وتفعيل صلاحية الأستاذ.');}catch(err){say('tutoring-admin-status',err.message||'تعذر إرسال دعوة الأستاذ.',true);}finally{btn.disabled=false;}});
$('tutoring-subject-form').addEventListener('submit',async e=>{e.preventDefault();const btn=$('tutoring-subject-save');btn.disabled=true;try{const name=$('tutoring-subject-name').value.trim(),slug=$('tutoring-subject-slug').value.trim().toLowerCase();const {error}=await client.from('tutoring_subjects').insert({name,slug});if(error)throw error;$('tutoring-subject-form').reset();await load();say('tutoring-admin-status','تمت إضافة المادة.');}catch(err){say('tutoring-admin-status',err.message,true);}finally{btn.disabled=false;}});
$('tutoring-course-form').addEventListener('submit',async e=>{e.preventDefault();const btn=$('tutoring-course-save');btn.disabled=true;try{
 const {data:{user},error:userError}=await client.auth.getUser();if(userError||!user)throw new Error('انتهت جلسة المدير.');
 const mode=$('tutoring-compensation-type').value,value=Number($('tutoring-compensation-value').value);
 const row={subject_id:$('tutoring-course-subject').value,teacher_id:$('tutoring-course-teacher').value,teacher_label:$('tutoring-course-teacher').selectedOptions[0]?.textContent||'أستاذ معتمد',title:$('tutoring-course-title').value.trim(),description:$('tutoring-course-description').value.trim(),study_level:$('tutoring-course-level').value.trim(),study_track:$('tutoring-course-track').value.trim()||null,delivery_mode:$('tutoring-course-mode').value,starts_at:$('tutoring-course-start').value?new Date($('tutoring-course-start').value).toISOString():null,session_count:Number($('tutoring-course-count').value),session_duration_minutes:Number($('tutoring-course-duration').value),capacity:Number($('tutoring-course-capacity').value),price_amount:Number($('tutoring-course-price').value),status:$('tutoring-course-status').value,created_by:user.id};
 if(!row.subject_id||!row.teacher_id)throw new Error('اختر المادة والأستاذ.');
 const {data:course,error}=await client.from('tutoring_courses').insert(row).select('id').single();if(error)throw error;
 const rule={teacher_id:row.teacher_id,course_id:$('tutoring-compensation-scope').value==='teacher'?null:course.id,compensation_type:mode,amount:null,percentage:null,notes:'',created_by:user.id};
 if(mode==='percentage')rule.percentage=value;else if(mode==='custom')rule.notes=$('tutoring-compensation-notes').value.trim();else rule.amount=value;
 let ruleError=null;
 if(rule.course_id===null){
  const {data:existingRule,error:readRuleError}=await client.from('tutoring_compensation_rules').select('id').eq('teacher_id',row.teacher_id).is('course_id',null).eq('is_active',true).maybeSingle();
  if(readRuleError)ruleError=readRuleError;
  else if(existingRule){const {error}=await client.from('tutoring_compensation_rules').update(rule).eq('id',existingRule.id);ruleError=error;}
  else {const {error}=await client.from('tutoring_compensation_rules').insert(rule);ruleError=error;}
 }else{const {error}=await client.from('tutoring_compensation_rules').insert(rule);ruleError=error;}
 if(ruleError)throw new Error('تم حفظ العرض، لكن تعذر حفظ قاعدة مستحقات الأستاذ: '+ruleError.message);
 $('tutoring-course-form').reset();$('tutoring-course-count').value='4';$('tutoring-course-duration').value='60';$('tutoring-course-capacity').value='15';await load();say('tutoring-admin-status','تم إنشاء العرض وحفظ قاعدة مستحقات الأستاذ.');
 }catch(err){say('tutoring-admin-status',err.message,true);}finally{btn.disabled=false;}});
$('tutoring-compensation-type').addEventListener('change',()=>{const custom=$('tutoring-compensation-type').value==='custom';$('tutoring-compensation-value').disabled=custom;$('tutoring-compensation-value').required=!custom;$('tutoring-compensation-notes').hidden=!custom;$('tutoring-compensation-notes').required=custom;});
$('tutoring-settlement-form').addEventListener('submit',async e=>{
 e.preventDefault();const button=$('tutoring-settlement-save');button.disabled=true;
 try{
  const {data:{user},error:userError}=await client.auth.getUser();if(userError||!user)throw new Error('انتهت جلسة المدير.');
  const teacherId=$('tutoring-settlement-teacher').value;
  const courseId=$('tutoring-settlement-course').value||null;
  const periodStart=$('tutoring-settlement-start').value,periodEnd=$('tutoring-settlement-end').value;
  const due=Number($('tutoring-settlement-due').value),paid=Number($('tutoring-settlement-paid').value);
  const method=$('tutoring-settlement-method').value||null;
  if(!teacherId||!periodStart||!periodEnd||periodEnd<periodStart||!Number.isFinite(due)||due<=0||!Number.isFinite(paid)||paid<0||paid>due)throw new Error('تحقق من الأستاذ والفترة والمبالغ المدخلة.');
  const status=paid===0?'pending':paid===due?'paid':'partially_paid';
  if(paid>0&&!method)throw new Error('اختر طريقة صرف المبلغ المدفوع.');
  const {error}=await client.from('tutoring_teacher_settlements').insert({
   teacher_id:teacherId,course_id:courseId,period_start:periodStart,period_end:periodEnd,
   amount_due:due,amount_paid:paid,currency:'MAD',status,payment_method:paid>0?method:null,
   payment_reference:$('tutoring-settlement-reference').value.trim()||null,
   paid_at:paid===due?new Date().toISOString():null,notes:$('tutoring-settlement-notes').value.trim(),created_by:user.id
  });
  if(error)throw error;
  $('tutoring-settlement-form').reset();$('tutoring-settlement-paid').value='0';await load();say('tutoring-admin-status','تم حفظ بيان مستحقات الأستاذ.');
 }catch(err){say('tutoring-admin-status',err.message||'تعذر حفظ التسوية.',true);}
 finally{button.disabled=false;}
});
$('tutoring-settlement-teacher').addEventListener('change',renderCourses);
$('tutoring-admin-refresh').addEventListener('click',()=>load().catch(e=>say('tutoring-admin-status',e.message,true)));
$('tutoring-admin-panel').addEventListener('click',async e=>{
 const proof=e.target.closest('[data-proof-open]');const subject=e.target.closest('[data-subject-toggle]');const course=e.target.closest('[data-course-toggle]');const approve=e.target.closest('[data-enroll-approve]');const reject=e.target.closest('[data-enroll-reject]');const confirm=e.target.closest('[data-payment-confirm]');const paymentReject=e.target.closest('[data-payment-reject]');const settlementPay=e.target.closest('[data-settlement-pay]');
 try{
  if(proof){const {data,error}=await client.storage.from('tutoring-payment-proofs').createSignedUrl(proof.dataset.proofOpen,300);if(error)throw error;window.open(data.signedUrl,'_blank','noopener');return;}
  if(subject){const x=subjects.find(z=>z.id===subject.dataset.subjectToggle);const {error}=await client.from('tutoring_subjects').update({is_active:!x.is_active}).eq('id',x.id);if(error)throw error;}
  else if(course){const status=course.dataset.status==='published'?'archived':'published';const {error}=await client.from('tutoring_courses').update({status}).eq('id',course.dataset.courseToggle);if(error)throw error;}
  else if(approve){const x=enrollments.find(z=>z.id===approve.dataset.enrollApprove);const courseRow=courses.find(z=>z.id===x.course_id);const {count,error:countError}=await client.from('tutoring_enrollments').select('id',{count:'exact',head:true}).eq('course_id',x.course_id).in('status',['awaiting_payment','active']);if(countError)throw countError;if(count>=courseRow.capacity)throw new Error('اكتمل عدد المقاعد في هذا العرض.');const {data:{user}}=await client.auth.getUser();const {error}=await client.from('tutoring_enrollments').update({status:'awaiting_payment',reviewed_by:user.id,reviewed_at:new Date().toISOString()}).eq('id',x.id).eq('status','pending_review');if(error)throw error;}
  else if(reject){const {data:{user}}=await client.auth.getUser();const {error}=await client.from('tutoring_enrollments').update({status:'rejected',reviewed_by:user.id,reviewed_at:new Date().toISOString()}).eq('id',reject.dataset.enrollReject);if(error)throw error;}
  else if(confirm){const {data:{user}}=await client.auth.getUser();const {error}=await client.from('tutoring_payments').update({status:'paid',verified_by:user.id,verified_at:new Date().toISOString()}).eq('id',confirm.dataset.paymentConfirm).eq('status','pending_review');if(error)throw error;}
  else if(paymentReject){const {data:{user}}=await client.auth.getUser();const {error}=await client.from('tutoring_payments').update({status:'rejected',verified_by:user.id,verified_at:new Date().toISOString()}).eq('id',paymentReject.dataset.paymentReject).eq('status','pending_review');if(error)throw error;}
  else if(settlementPay){const x=settlements.find(z=>z.id===settlementPay.dataset.settlementPay);if(!x)throw new Error('بيان المستحقات غير موجود.');const {error}=await client.from('tutoring_teacher_settlements').update({amount_paid:x.amount_due,status:'paid',payment_method:x.payment_method||'cash',paid_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',x.id).neq('status','paid');if(error)throw error;}
  else return;
  await load();
 }catch(err){say('tutoring-admin-status',err.message,true);}
});
document.addEventListener('gosvt:admin-session',e=>boot(e.detail?.userId||null));
document.addEventListener('DOMContentLoaded',async()=>{const {data:{user}}=await client.auth.getUser();if(user)boot(user.id);if(window.location.hash==='#tutoring-admin-panel'){document.querySelector('[data-admin-tab="tutoring-admin-panel"]')?.click();}},{once:true});
})();
