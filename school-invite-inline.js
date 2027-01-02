(()=>{'use strict';
const $=id=>document.getElementById(id),db=window.supabaseClient,token=new URLSearchParams(location.search).get('token')||'';
const tr=(ar,fr,en)=>((window.GOSVTLanguage?.get?.()||document.documentElement.lang)==='fr'?fr:(window.GOSVTLanguage?.get?.()||document.documentElement.lang)==='en'?en:ar);
const say=(message,error=false)=>{$('invite-message').textContent=message;$('invite-message').classList.toggle('error',error);};
async function boot(){
 if(!/^[0-9a-f]{64}$/.test(token)){say(tr('رابط الدعوة غير صالح أو ناقص. اطلب رابطاً جديداً من إدارة المؤسسة.','Le lien d’invitation est invalide ou incomplet. Demandez un nouveau lien à l’administration.','This invitation link is invalid or incomplete. Ask the school administrator for a new link.'),true);return;}
 if(!db){say(tr('تعذر الاتصال بخدمة الحسابات.','Service de compte indisponible.','Account service is unavailable.'),true);return;}
 const {data,error}=await db.auth.getSession();if(error)throw error;
 const user=data.session?.user;
 if(!user){$('invite-account').textContent=tr('لم يتم تسجيل الدخول بعد. سجل الدخول ثم أعد فتح رابط الدعوة.','Vous n’êtes pas connecté. Connectez-vous puis rouvrez le lien d’invitation.','You are not signed in. Sign in, then reopen the invitation link.');say(tr('الدعوة محفوظة في الرابط. بعد تسجيل الدخول، افتح الرابط نفسه مجدداً.','Le lien conserve votre invitation. Après connexion, rouvrez ce même lien.','Your invitation remains in this link. After signing in, reopen this same link.'));return;}
 $('invite-account').textContent=tr('الحساب الحالي: ','Compte actuel : ','Current account: ')+(user.email||'');
 $('accept-invite').disabled=false;
}
$('accept-invite').addEventListener('click',async()=>{
 const button=$('accept-invite');if(button.disabled)return;button.disabled=true;
 try{
  const {data,error}=await db.rpc('gosvt_school_accept_invitation',{p_token:token});
  if(error)throw error;
  say(tr('تم قبول الدعوة والانضمام إلى المؤسسة: ','Invitation acceptée. Vous avez rejoint : ','Invitation accepted. You joined: ')+(data.school_name||'')+'.');
  button.textContent=tr('تم القبول','Acceptée','Accepted');
  setTimeout(()=>location.replace('/mobile-app.html'),1300);
 }catch(error){say(error.message||tr('تعذر قبول الدعوة.','Impossible d’accepter l’invitation.','Could not accept invitation.'),true);button.disabled=false;}
});
boot().catch(error=>say(error.message||tr('تعذر التحقق من الدعوة.','Impossible de vérifier l’invitation.','Could not verify invitation.'),true));
})();
