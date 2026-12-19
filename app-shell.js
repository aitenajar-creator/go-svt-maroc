(function(){
'use strict';
const client=window.supabaseClient;
const $=id=>document.getElementById(id);
const auth=$('app-auth'),home=$('app-home'),form=$('app-login-form'),message=$('app-auth-message');
let installPrompt=null,renderToken=0;
function say(text,bad){message.textContent=text||'';message.style.color=bad?'#a13f37':'#26724d';}
function showSignedOut(){auth.hidden=false;home.hidden=true;}
function roleCard(title,detail,icon,url,disabled){return '<a class="app-role'+(disabled?' disabled':'')+'" '+(disabled?'href="#" aria-disabled="true"':'href="'+url+'"')+'><span class="app-role-icon">'+icon+'</span><strong>'+title+'</strong><small>'+detail+'</small></a>';}
async function resolveAccount(user){
 const token=++renderToken;
 const [profileResult,membershipResult,guardianResult]=await Promise.all([
  client.from('profiles').select('id,display_name,role').eq('id',user.id).maybeSingle(),
  client.from('school_memberships').select('role,status,school_id').eq('user_id',user.id).eq('status','active'),
  client.from('school_guardian_students').select('id,status,school_id').eq('guardian_id',user.id).eq('status','active')
 ]);
 if(token!==renderToken)return;
 if(profileResult.error)throw profileResult.error;
 const profile=profileResult.data||{display_name:user.email||'مستخدم GO SVT',role:'student'};
 const memberships=membershipResult.error?[]:(membershipResult.data||[]);
 const guardians=guardianResult.error?[]:(guardianResult.data||[]);
 const roles=new Set([profile.role]);
 memberships.forEach(x=>roles.add(x.role));
 if(guardians.length)roles.add('guardian');
 $('app-name').textContent=profile.display_name||'حساب GO SVT';
 $('app-email-label').textContent=user.email||'';
 $('app-avatar').textContent=(profile.display_name||'GS').trim().slice(0,2);
 const cards=[];
 if(roles.has('student'))cards.push(roleCard('فضاء التلميذ','الدروس، الواجبات، النتائج والاجتماعات','⌂','/school-student.html',false));
 if(roles.has('teacher'))cards.push(roleCard('فضاء الأستاذ','الأقسام، الحضور، التقويم والسبورة','✎','/teacher-school.html',false));
 if(roles.has('admin')||roles.has('school_owner')||roles.has('school_admin'))cards.push(roleCard('الإدارة','إدارة المدرسة والحسابات','⚙','/admin.htm',false));
 if(roles.has('guardian'))cards.push(roleCard('فضاء ولي الأمر','متابعة الأبناء والنتائج والحضور','♡','/guardian-portal.html',true));
 if(!cards.length)cards.push(roleCard('بوابة المنصة','استكشف فضاء التعلم العام','⌂','/#student-space',false));
 $('app-role-list').innerHTML=cards.join('');
 const pending=memberships.some(x=>x.status==='invited');
 $('app-account-note').textContent=pending?'توجد دعوة عضوية قيد الانتظار. ستظهر المساحة بعد تفعيلها من إدارة المدرسة.':'تُحدد المساحات الظاهرة حسب الدور والعضويات المعتمدة في المدرسة. لا يمكن تغيير الدور من هذه الشاشة.';
 auth.hidden=true;home.hidden=false;
}
async function applySession(session){
 if(!session){renderToken++;showSignedOut();return;}
 auth.hidden=true;home.hidden=false;$('app-name').textContent='جارٍ تحميل حسابك…';
 try{await resolveAccount(session.user);}catch(error){if(renderToken) {showSignedOut();say('تعذر تحميل صلاحيات الحساب. '+(error.message||''),true);}}
}
form.addEventListener('submit',async event=>{
 event.preventDefault();const button=form.querySelector('button[type="submit"]');button.disabled=true;say('جارٍ التحقق من بيانات الدخول…');
 try{const {data,error}=await client.auth.signInWithPassword({email:$('app-email').value.trim(),password:$('app-password').value});if(error)throw error;await applySession(data.session);}
 catch(error){say(/invalid login credentials/i.test(error.message||'')?'البريد الإلكتروني أو كلمة المرور غير صحيحة.':(error.message||'تعذر تسجيل الدخول.'),true);}
 finally{button.disabled=false;}
});
$('app-signout').addEventListener('click',async()=>{await client.auth.signOut();showSignedOut();form.reset();say('تم تسجيل الخروج.');});
if(client){client.auth.getSession().then(({data,error})=>{if(error)throw error;return applySession(data.session);}).catch(error=>say(error.message||'تعذر استعادة الجلسة.',true));client.auth.onAuthStateChange((_event,session)=>{applySession(session);});}
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;$('app-install').hidden=false;});
$('app-install').addEventListener('click',async()=>{if(!installPrompt)return;installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$('app-install').hidden=true;});
window.addEventListener('appinstalled',()=>{$('app-install').hidden=true;});
if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(error=>console.warn('[GO SVT] PWA registration:',error)));}
})();