(function(){
 'use strict';
 document.body.classList.add('pexam-auth-pending');
 const gate=document.getElementById('pexam-auth-gate');
 const skipLink=document.querySelector('.a11y-skip-link');
 const form=document.getElementById('pexam-auth-form');
 const nameWrap=document.getElementById('pexam-name-wrap');
 const confirmWrap=document.getElementById('pexam-confirm-wrap');
 const nameInput=document.getElementById('pexam-name');
 const emailInput=document.getElementById('pexam-email');
 const passwordInput=document.getElementById('pexam-password');
 const confirmInput=document.getElementById('pexam-confirm');
 const submit=document.getElementById('pexam-auth-submit');
 const message=document.getElementById('pexam-auth-message');
 const client=window.supabaseClient;
 let view='login';
 function say(text,error){message.textContent=text||'';message.classList.toggle('error',!!error)}
 function setView(next){
  view=next;
  const registering=view==='register';
  nameWrap.hidden=!registering;confirmWrap.hidden=!registering;
  nameInput.required=registering;confirmInput.required=registering;
  if(!registering){nameInput.value='';confirmInput.value='';}
  passwordInput.autocomplete=registering?'new-password':'current-password';
  document.querySelectorAll('[data-pexam-view]').forEach(button=>{
   const active=button.dataset.pexamView===view;
   button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));
  });
  submit.textContent=view==='register'?'إنشاء الحساب والدخول':'دخول إلى الفضاء';
  say('');
 }
 function showGate(){
  if(skipLink)skipLink.setAttribute('href','#pexam-auth-title');
  document.body.classList.add('pexam-auth-pending');
  gate.hidden=false;
  // Every return to the gate starts from a clean sign-in form.
  setView('login');
  passwordInput.value='';
  confirmInput.value='';
  nameInput.value='';
}
 function enter(session){
  if(!session||!session.user){showGate();return}
  const requestedNext=new URLSearchParams(window.location.search).get('next');
  if(requestedNext){try{const destination=new URL(requestedNext,window.location.origin);if(destination.origin===window.location.origin&&destination.pathname.startsWith('/training/')){window.location.replace(destination.href);return}}catch(_){}}
  gate.hidden=true;document.body.classList.remove('pexam-auth-pending');
  if(skipLink)skipLink.setAttribute('href','#overview');
  const topbar=document.querySelector('.pexam-topbar');
  if(topbar&&!topbar.querySelector('.pexam-logout')){
   const logout=document.createElement('button');logout.type='button';logout.className='pexam-logout';logout.textContent='تسجيل الخروج';
   logout.addEventListener('click',async()=>{logout.disabled=true;const result=await client.auth.signOut();if(result.error){logout.disabled=false;alert('تعذر تسجيل الخروج. حاول مرة أخرى.');}});
   topbar.appendChild(logout);
  }
 }
 document.querySelectorAll('[data-pexam-view]').forEach(button=>button.addEventListener('click',()=>setView(button.dataset.pexamView)));
 form.addEventListener('submit',async event=>{
  event.preventDefault();say('');
  if(!client){say('تعذر الاتصال بخدمة التسجيل. يرجى إعادة تحميل الصفحة أو المحاولة لاحقاً.',true);return}
  if(!form.reportValidity())return;
  submit.disabled=true;
  try{
   const email=emailInput.value.trim().toLowerCase(),password=passwordInput.value;
   if(view==='register'){
    const name=nameInput.value.trim();
    if(name.length<2||name.length>80)throw new Error('يرجى إدخال الاسم الكامل (من حرفين إلى 80 حرفاً).');
    if(password.length<8)throw new Error('كلمة المرور يجب أن تتكون من 8 أحرف على الأقل.');
    if(password!==confirmInput.value)throw new Error('كلمتا المرور غير متطابقتين.');
    const {data,error}=await client.auth.signUp({email,password,options:{data:{display_name:name,account_area:'professional_exam',account_type:'teacher'},emailRedirectTo:window.location.origin+window.location.pathname}});
    if(error)throw error;
    if(data.session){enter(data.session);say('تم إنشاء الحساب بنجاح.');}
    else{say('تم إنشاء الحساب. تحقق من بريدك الإلكتروني واضغط رابط التأكيد، ثم عد إلى هنا وسجّل الدخول.');setView('login');}
   }else{
    const {data,error}=await client.auth.signInWithPassword({email,password});
    if(error)throw error;enter(data.session);say('تم تسجيل الدخول بنجاح.');
   }
  }catch(error){
   const raw=String(error&&error.message||'');
   const friendly=/already registered|already exists/i.test(raw)?'هذا البريد الإلكتروني مسجل من قبل. سجّل الدخول بدلاً من إنشاء حساب جديد.':/invalid login credentials/i.test(raw)?'البريد الإلكتروني أو كلمة المرور غير صحيحة.':/email not confirmed/i.test(raw)?'يرجى تأكيد بريدك الإلكتروني أولاً.':raw||'حدث خطأ. تحقق من البيانات وحاول مجدداً.';
   say(friendly,true);
  }finally{submit.disabled=false}
 });
 if(client&&client.auth){
  client.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||!session)showGate();else enter(session)});
  client.auth.getSession().then(({data,error})=>{if(error)throw error;enter(data&&data.session)}).catch(error=>{console.warn('[Professional exam auth]',error);showGate();say('تعذر التحقق من الجلسة. يمكنك تسجيل الدخول من جديد.',true)});
 }else{showGate();say('خدمة التسجيل غير متاحة حالياً. يرجى إعادة تحميل الصفحة.',true)}
})();
