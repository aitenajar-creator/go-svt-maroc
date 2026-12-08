(() => {
'use strict';
const client=window.supabaseClient;
if(!client)return;
let mountedPanel=null, loading=false, mountVersion=0;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const statusLabel={pending_review:'طلبك بانتظار موافقة المدير',awaiting_payment:'تمت الموافقة على طلبك. أكمل الأداء لتفعيل التسجيل.',active:'اشتراكك مفعل',rejected:'لم تتم الموافقة على الطلب',cancelled:'تم إلغاء التسجيل',completed:'اكتمل البرنامج'};
function message(root,text,error=false){const el=root.querySelector('[data-tutoring-message]');if(el){el.textContent=text;el.classList.toggle('is-error',!!error);}}
async function getAcademic(userId){const {data,error}=await client.from('student_academic_profiles').select('study_level,study_track').eq('student_id',userId).maybeSingle();if(error)throw error;return data;}
async function mount(panel){
 if(!panel||loading||panel===mountedPanel)return;
 const root=panel.querySelector('#gs-tutoring-student-root');if(!root)return;
 const version=mountVersion;loading=true;mountedPanel=panel;
 root.innerHTML='<p class="gs-tutoring-status">جارٍ تحميل عروض الدروس الخصوصية…</p>';
 try{
  const {data:{user},error:userError}=await client.auth.getUser();if(userError||!user)throw new Error('يرجى تسجيل الدخول إلى حساب التلميذ.');
  const [academic,subjectResult,courseResult,enrollmentResult,paymentResult]=await Promise.all([
   getAcademic(user.id),
   client.from('tutoring_subjects').select('id,name').eq('is_active',true).order('sort_order').order('name'),
   client.from('tutoring_courses').select('id,subject_id,teacher_label,title,description,study_level,study_track,delivery_mode,starts_at,session_count,session_duration_minutes,capacity,price_amount,currency').eq('status','published').order('starts_at',{ascending:true}),
   client.from('tutoring_enrollments').select('id,course_id,status,created_at').eq('student_id',user.id).order('created_at',{ascending:false}),
   client.from('tutoring_payments').select('id,enrollment_id,status,payment_method,payment_reference,created_at').eq('student_id',user.id).order('created_at',{ascending:false})
  ]);
  if(version!==mountVersion)return;
  for(const r of [subjectResult,courseResult,enrollmentResult,paymentResult])if(r.error)throw r.error;
  const subjects=new Map((subjectResult.data||[]).map(x=>[x.id,x.name]));
  let courses=courseResult.data||[];
  if(academic?.study_level)courses=courses.filter(c=>c.study_level===academic.study_level&&(!c.study_track||!academic.study_track||c.study_track===academic.study_track));
  const enrollments=enrollmentResult.data||[],payments=paymentResult.data||[];
  const wrap=document.createElement('div');wrap.className='gs-tutoring';
  const intro=document.createElement('div');intro.className='gs-tutoring-intro';
  const h=document.createElement('h3');h.textContent='الدروس الخصوصية والدعم التربوي';
  const p=document.createElement('p');p.textContent=academic?.study_level?'عروض مناسبة لمستواك الدراسي، مع تسجيل يخضع لموافقة الإدارة قبل الأداء.':'تصفح العروض المنشورة. حدّث مستواك الدراسي في ملفك حتى نتمكن من عرض العروض المطابقة بدقة.';
  intro.append(h,p);
  const status=document.createElement('p');status.className='gs-tutoring-status';status.dataset.tutoringMessage='';status.setAttribute('role','status');
  const cards=document.createElement('div');cards.className='gs-tutoring-grid';
  courses.forEach(course=>{
   const subject=subjects.get(course.subject_id)||'مادة دراسية';
   const enrollment=enrollments.find(x=>x.course_id===course.id&&['pending_review','awaiting_payment','active'].includes(x.status));
   const card=document.createElement('article');card.className='gs-tutoring-card';
   const title=document.createElement('h4');title.textContent=course.title;
   const meta=document.createElement('p');meta.className='gs-tutoring-meta';meta.textContent=subject+' · '+course.study_level+(course.study_track?' · '+course.study_track:'')+' · '+(course.delivery_mode==='group'?'دروس جماعية':course.delivery_mode==='individual'?'دروس فردية':'دورة مكثفة');
   const teacher=document.createElement('p');teacher.textContent='الأستاذ: '+(course.teacher_label||'أستاذ معتمد');
   const description=document.createElement('p');description.textContent=course.description||'برنامج دعم تربوي منظم.';
   const details=document.createElement('p');details.className='gs-tutoring-meta';details.textContent=course.session_count+' حصص · '+course.session_duration_minutes+' دقيقة للحصة · '+course.capacity+' مقعداً كحد أقصى';
   const price=document.createElement('strong');price.className='gs-tutoring-price';price.textContent=Number(course.price_amount).toFixed(2)+' '+course.currency;
   card.append(title,meta,teacher,description,details,price);
   if(enrollment){
    const state=document.createElement('p');state.className='gs-tutoring-enrollment-state';state.textContent=statusLabel[enrollment.status]||enrollment.status;card.append(state);
    const payment=payments.find(x=>x.enrollment_id===enrollment.id&&['pending_review','paid'].includes(x.status));
    if(enrollment.status==='awaiting_payment'&&!payment)card.append(makePaymentForm(course,enrollment,user.id,root));
    else if(payment?.status==='pending_review'){const pending=document.createElement('p');pending.className='gs-tutoring-hint';pending.textContent='توصلنا بطلب إثبات الأداء. سيتم تفعيل التسجيل بعد التحقق.';card.append(pending);}
    else if(enrollment.status==='active'){const active=document.createElement('p');active.className='gs-tutoring-hint';active.textContent='تم تفعيل اشتراكك. ستظهر معلومات الحصص في قسم حصصي عند برمجتها.';card.append(active);}
   }else{
    const button=document.createElement('button');button.type='button';button.className='gs-tutoring-button';button.textContent='طلب التسجيل';
    button.addEventListener('click',async()=>{button.disabled=true;try{const {error}=await client.from('tutoring_enrollments').insert({course_id:course.id,student_id:user.id,status:'pending_review'});if(error)throw error;message(root,'تم إرسال طلب التسجيل. ينتظر الآن موافقة المدير.');mountedPanel=null;await mount(panel);}catch(e){message(root,e.message||'تعذر إرسال طلب التسجيل.',true);button.disabled=false;}});
    card.append(button);
   }
   cards.append(card);
  });
  if(!courses.length){const empty=document.createElement('p');empty.className='gs-tutoring-empty';empty.textContent='لا توجد عروض منشورة مطابقة حالياً. تحقق لاحقاً من العروض الجديدة.';cards.append(empty);}
  const mySessions=document.createElement('section');mySessions.className='gs-tutoring-my-sessions';
  const mySessionsTitle=document.createElement('h3');mySessionsTitle.textContent='حصصي الخصوصية';
  const mySessionsIntro=document.createElement('p');mySessionsIntro.className='gs-tutoring-meta';mySessionsIntro.textContent='الحصص المبرمجة للعروض التي اكتمل تسجيلك وأداؤك فيها.';
  const mySessionsList=document.createElement('div');mySessionsList.className='gs-tutoring-session-list';
  mySessions.append(mySessionsTitle,mySessionsIntro,mySessionsList);
  try{
   const {data:mine,error:mineError}=await client.functions.invoke('livekit-token',{body:{action:'list-my-tutoring-sessions'}});
   if(version!==mountVersion)return;
   if(mineError)throw mineError;
   if(mine?.error)throw new Error(mine.error);
   const courseMap=new Map((mine?.courses||[]).map(x=>[x.id,x]));
   const sessions=mine?.sessions||[];
   if(!sessions.length){const empty=document.createElement('p');empty.className='gs-tutoring-empty';empty.textContent='لا توجد حصص مبرمجة لعروضك المفعّلة حالياً. ستظهر هنا تلقائياً عند برمجة الأستاذ للحصص.';mySessionsList.append(empty);}
   sessions.forEach(session=>{
    const course=courseMap.get(session.tutoring_course_id)||{};
    const item=document.createElement('article');item.className='gs-tutoring-session';
    const heading=document.createElement('strong');heading.textContent=session.title||course.title||'حصة خصوصية';
    const courseLine=document.createElement('p');courseLine.className='gs-tutoring-meta';courseLine.textContent=(course.title||'عرض تعليمي')+(course.teacher_label?' · الأستاذ '+course.teacher_label:'');
    const date=document.createElement('p');date.className='gs-tutoring-meta';date.textContent=new Date(session.starts_at).toLocaleString('ar-MA',{dateStyle:'full',timeStyle:'short'})+' · '+Number(session.duration_minutes||60)+' دقيقة · '+({scheduled:'مبرمجة',live:'مباشرة',ended:'منتهية',cancelled:'ملغاة'}[session.status]||session.status);
    const description=document.createElement('p');description.textContent=session.description||'';
    item.append(heading,courseLine,date,description);
    if(session.attendance){
      const attendance=document.createElement('p');attendance.className='gs-tutoring-hint';
      attendance.textContent='حالة حضورك: '+({present:'حاضر',absent:'غائب',excused:'غياب مبرر'}[session.attendance]||session.attendance);
      item.append(attendance);
    }
    if(session.status==='scheduled'||session.status==='live'){
      const join=document.createElement('button');join.type='button';join.className='gs-tutoring-button';join.textContent=session.status==='live'?'الالتحاق بالحصة المباشرة':'دخول قاعة الحصة';
      join.addEventListener('click',async()=>{join.disabled=true;try{if(!window.GoSVTLive?.openScheduledSession)throw new Error('خدمة الاجتماعات غير جاهزة حالياً.');await window.GoSVTLive.openScheduledSession(session.id,'student-space');}catch(err){message(root,err.message||'تعذر الالتحاق بالحصة.',true);}finally{join.disabled=false;}});
      item.append(join);
    }else if(session.status==='ended'){
      if(session.review){
       const reviewed=document.createElement('p');reviewed.className='gs-tutoring-hint';reviewed.textContent='شكراً! تم تسجيل تقييمك لهذه الحصة ('+session.review.rating+'/5).';item.append(reviewed);
      }else{
       const reviewForm=document.createElement('form');reviewForm.className='gs-tutoring-review';
       const ratingLabel=document.createElement('label');ratingLabel.textContent='تقييم الحصة';
       const rating=document.createElement('select');rating.required=true;
       [{v:'',t:'اختر التقييم'},{v:'5',t:'ممتازة جداً — 5/5'},{v:'4',t:'جيدة جداً — 4/5'},{v:'3',t:'جيدة — 3/5'},{v:'2',t:'تحتاج إلى تحسين — 2/5'},{v:'1',t:'ضعيفة — 1/5'}].forEach(x=>{const o=document.createElement('option');o.value=x.v;o.textContent=x.t;rating.append(o);});ratingLabel.append(rating);
       const commentLabel=document.createElement('label');commentLabel.textContent='ملاحظتك حول الحصة (اختياري)';
       const comment=document.createElement('textarea');comment.maxLength=1000;comment.rows=2;comment.placeholder='ما الذي استفدت منه؟ وما الذي تقترح تحسينه؟';commentLabel.append(comment);
       const submit=document.createElement('button');submit.type='submit';submit.className='gs-tutoring-button';submit.textContent='إرسال التقييم';
       const feedback=document.createElement('small');feedback.setAttribute('role','status');
       reviewForm.append(ratingLabel,commentLabel,submit,feedback);
       reviewForm.addEventListener('submit',async event=>{event.preventDefault();if(!rating.value)return;submit.disabled=true;try{const {error}=await client.from('tutoring_session_reviews').insert({session_id:session.id,course_id:session.tutoring_course_id,student_id:user.id,rating:Number(rating.value),comment:comment.value.trim()});if(error)throw error;feedback.textContent='تم تسجيل تقييمك بنجاح. شكراً لمساهمتك.';reviewForm.replaceChildren(feedback);}catch(err){feedback.textContent=err.message||'تعذر تسجيل التقييم.';feedback.style.color='#b42318';submit.disabled=false;}});
       item.append(reviewForm);
      }
    }
    mySessionsList.append(item);
   });
  }catch(err){const warning=document.createElement('p');warning.className='gs-tutoring-status is-error';warning.textContent='تعذر تحميل حصصك حالياً: '+(err.message||'خطأ غير معروف');mySessionsList.append(warning);}
  const paymentInfo=document.createElement('p');paymentInfo.className='gs-tutoring-footer';paymentInfo.textContent='تتوفر حالياً آلية طلب الأداء اليدوي وإرسال إثباته. سيتم تفعيل الأداء الإلكتروني بعد ربط بوابة الأداء المعتمدة للمنصة.';
  wrap.append(intro,mySessions,status,cards,paymentInfo);root.replaceChildren(wrap);
  const style=document.createElement('style');style.textContent=`
   .gs-tutoring{display:grid;gap:14px}.gs-tutoring-intro{padding:16px;border-radius:13px;background:#f0f6ef;border:1px solid #dce9dc}.gs-tutoring-intro h3{margin:0 0 6px;color:#204d35}.gs-tutoring-intro p,.gs-tutoring-card p{margin:5px 0}.gs-tutoring-my-sessions{display:grid;gap:10px;padding:15px;border:1px solid #dce9dc;border-radius:13px;background:#f8fbf8}.gs-tutoring-my-sessions h3{margin:0;color:#204d35}.gs-tutoring-session-list{display:grid;gap:9px}.gs-tutoring-session{display:grid;gap:7px;padding:13px;border:1px solid #dfe9e1;border-radius:11px;background:#fff}.gs-tutoring-session p{margin:0}.gs-tutoring-review{display:grid;gap:8px;padding-top:8px;border-top:1px solid #e5eee6}.gs-tutoring-review label{display:grid;gap:5px;font-size:.9rem}.gs-tutoring-review select,.gs-tutoring-review textarea{width:100%;padding:9px;border:1px solid #ccd9ce;border-radius:8px;font:inherit}.gs-tutoring-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(245px,1fr));gap:13px}.gs-tutoring-card{border:1px solid #dfe9e1;border-radius:14px;padding:15px;background:#fff;display:flex;flex-direction:column;gap:7px;min-width:0}.gs-tutoring-card h4{margin:0;color:#1f4d36;font-size:1.05rem}.gs-tutoring-meta,.gs-tutoring-footer{font-size:.88rem;color:#66786b}.gs-tutoring-price{font-size:1.2rem;color:#17643d;margin-top:4px}.gs-tutoring-button,.gs-tutoring-payment button{border:0;border-radius:9px;padding:10px 14px;background:#216b47;color:#fff;font-weight:700;cursor:pointer;margin-top:auto}.gs-tutoring-button:disabled,.gs-tutoring-payment button:disabled{opacity:.6;cursor:wait}.gs-tutoring-enrollment-state{font-weight:700;color:#245c3d;background:#edf6ef;padding:8px;border-radius:8px}.gs-tutoring-hint{font-size:.88rem;color:#5e6d62}.gs-tutoring-payment{display:grid;gap:8px;padding-top:9px;border-top:1px solid #e6eee7}.gs-tutoring-payment label{display:grid;gap:4px;font-size:.88rem}.gs-tutoring-payment input{max-width:100%;padding:9px;border:1px solid #ccd9ce;border-radius:8px}.gs-tutoring-status{color:#365b42}.gs-tutoring-status.is-error{color:#b42318}.gs-tutoring-empty{padding:20px;border:1px dashed #b9cbbb;border-radius:12px}.gs-tutoring-footer{line-height:1.7}html.gs-dark .gs-tutoring-intro,html.gs-dark .gs-tutoring-card,html.gs-dark .gs-tutoring-my-sessions,html.gs-dark .gs-tutoring-session{background:#25372c;border-color:#405846;color:#e5f1e8}html.gs-dark .gs-tutoring-intro h3,html.gs-dark .gs-tutoring-card h4{color:#e5f1e8}html.gs-dark .gs-tutoring-enrollment-state{background:#294536;color:#d8f0df}@media(max-width:560px){.gs-tutoring-grid{grid-template-columns:1fr}}`;
  if(!document.getElementById('gs-tutoring-style')){style.id='gs-tutoring-style';document.head.append(style);}
 }catch(e){if(version===mountVersion)root.innerHTML='<p class="gs-tutoring-status is-error">'+esc(e.message||'تعذر تحميل عروض الدروس.')+'</p>';}
 finally{if(version===mountVersion)loading=false;}
}
function makePaymentForm(course,enrollment,userId,root){
 const form=document.createElement('form');form.className='gs-tutoring-payment';
 const title=document.createElement('strong');title.textContent='إرسال إثبات الأداء اليدوي';
 const refLabel=document.createElement('label');refLabel.textContent='مرجع التحويل أو الإيداع';
 const ref=document.createElement('input');ref.required=true;ref.maxLength=180;ref.placeholder='رقم العملية أو مرجع التحويل';refLabel.append(ref);
 const fileLabel=document.createElement('label');fileLabel.textContent='إرفاق وصل الأداء (PDF أو صورة، حتى 5MB)';
 const file=document.createElement('input');file.type='file';file.required=true;file.accept='image/jpeg,image/png,application/pdf';fileLabel.append(file);
 const submit=document.createElement('button');submit.type='submit';submit.textContent='إرسال إثبات الأداء';
 const note=document.createElement('small');note.textContent='سيظل التسجيل غير مفعل إلى أن تتحقق الإدارة من الأداء.';
 form.append(title,refLabel,fileLabel,note,submit);
 form.addEventListener('submit',async e=>{
  e.preventDefault();const f=file.files?.[0];if(!f)return;
  if(!['image/jpeg','image/png','application/pdf'].includes(f.type)||f.size>5242880){message(root,'نوع الملف غير مسموح أو حجمه يتجاوز 5MB.',true);return;}
  submit.disabled=true;
  try{
   const safeName=f.name.toLowerCase().replace(/[^a-z0-9._-]+/g,'-').slice(-70)||'payment-proof';
   const path=userId+'/'+enrollment.id+'/'+crypto.randomUUID()+'-'+safeName;
   const {error:uploadError}=await client.storage.from('tutoring-payment-proofs').upload(path,f,{contentType:f.type,upsert:false});if(uploadError)throw uploadError;
   const {error}=await client.from('tutoring_payments').insert({enrollment_id:enrollment.id,student_id:userId,payment_method:'manual',amount:course.price_amount,currency:course.currency,status:'pending_review',payment_reference:ref.value.trim(),proof_path:path});if(error)throw error;
   message(root,'تم إرسال إثبات الأداء بنجاح. ينتظر الآن التحقق الإداري.');mountedPanel=null;await mount(mountedPanel||document.querySelector('#panel-tutoring'));
  }catch(err){message(root,err.message||'تعذر إرسال إثبات الأداء.',true);submit.disabled=false;}
 });
 return form;
}
function reset(){mountVersion++;mountedPanel=null;loading=false;const root=document.querySelector('#gs-tutoring-student-root');if(root)root.replaceChildren();}
window.GOSVTTutoringStudent={mount,reset};
})();
