(() => {
'use strict';
const client=window.supabaseClient;
const $=id=>document.getElementById(id);
const allowedRoles=['school_owner','school_admin','academic_director','coordinator'];
let activeUser=null;
function denied(message){$('direction-dashboard').hidden=true;$('direction-login-form').hidden=false;$('direction-signout').hidden=true;$('direction-login-error').textContent=message||'هذا الحساب لا يملك صلاحية إدارة المؤسسة.';document.dispatchEvent(new CustomEvent('gosvt:admin-session',{detail:{userId:null}}));}
async function enter(user){
 if(!user){denied('يرجى تسجيل الدخول بحساب المؤسسة.');return;}
 const {data:profile,error:profileError}=await client.from('profiles').select('role,display_name').eq('id',user.id).maybeSingle();
 if(profileError)throw profileError;
 const platformAdmin=profile?.role==='admin';
 let roles=[];
 if(!platformAdmin){
  const {data,error}=await client.from('school_memberships').select('role').eq('user_id',user.id).eq('status','active').in('role',allowedRoles);
  if(error)throw error;
  roles=[...new Set((data||[]).map(x=>x.role))];
  if(!roles.length){denied('هذا الحساب غير مخوّل لإدارة أي مؤسسة.');return;}
 }
 activeUser=user;
 $('direction-login-form').hidden=true;
 $('direction-dashboard').hidden=false;
 $('direction-signout').hidden=false;
 $('direction-identity').textContent=profile?.display_name||user.email||'';
 $('direction-login-error').textContent='';
 document.dispatchEvent(new CustomEvent('gosvt:admin-session',{detail:{userId:user.id,platformAdmin,schoolRoles:roles}}));
}
if(!client){denied(window.GoSVTAuthConfigError||'تعذر تحميل خدمة تسجيل الدخول.');return;}
if(window.GOSVTAuthRecovery)window.GOSVTAuthRecovery.attach({client,formId:'direction-login-form',emailId:'direction-email',messageId:'direction-login-error',forgotId:'direction-forgot-password'});
$('direction-login-form').addEventListener('submit',async e=>{
 e.preventDefault();const button=e.submitter;button.disabled=true;$('direction-login-error').textContent='';
 try{const {data,error}=await client.auth.signInWithPassword({email:$('direction-email').value.trim(),password:$('direction-password').value});if(error)throw error;await enter(data.user);}
 catch(error){$('direction-login-error').textContent=error.message||'تعذر تسجيل الدخول.';}
 finally{button.disabled=false;}
});
$('direction-signout').addEventListener('click',async()=>{await client.auth.signOut();activeUser=null;denied('تم تسجيل الخروج.');});
client.auth.onAuthStateChange(event=>{
 if(event==='SIGNED_OUT'){activeUser=null;denied('تم تسجيل الخروج.');}
});
client.auth.getSession().then(({data,error})=>{if(error)throw error;if(data.session?.user)return enter(data.session.user);}).catch(e=>denied(e.message));
})();