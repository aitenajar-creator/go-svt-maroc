(()=>{'use strict';
const $=id=>document.getElementById(id),client=window.supabaseClient;
let installPrompt=null,currentUser=null,currentProfile=null,currentRoleSet=new Set(),currentCanAccessFinance=false,notificationChannel=null,chatLoadTimer=null,sessionLoadGeneration=0,latestNotifications=[],platformAnnouncementsAvailable=false,platformContactNotificationsAvailable=false;
const roles={student:'تلميذ(ة)',teacher:'أستاذ(ة)',parent:'ولي الأمر',guardian:'ولي الأمر',admin:'الإدارة',school_admin:'إدارة المؤسسة',schoolAdmin:'إدارة المؤسسة',financeManager:'المسؤول المالي'};
const tile=(icon,title,desc,url,disabled=false)=>'<a class="tile'+(disabled?' disabled':'')+'" '+(disabled?'aria-disabled="true"':'href="'+url+'"')+'><span class="ico">'+icon+'</span><strong>'+esc(title)+'</strong><small>'+esc(desc)+'</small></a>';
function esc(value){return String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));}
function message(id,value,error=true){$(id).textContent=value||'';$(id).style.color=error?'#a34436':'#28704c';}
function setChatFrameStatus(value,isError=false){
const status=$('chat-frame-status');if(!status)return;
status.textContent=value;status.style.background=isError?'#fff4e9':'#f4f8f4';status.style.color=isError?'#8b4a20':'#536b5b';
}
function ensureChatFrameLoaded(user=currentUser){
if(!user)return;
const frame=$('chat-frame');
if(!frame)return;
const src='/chat.html?embedded=1&v=20261224-chat-large-files-v2';
if(frame.dataset.userId!==user.id||!frame.getAttribute('src')){
frame.dataset.userId=user.id;
setChatFrameStatus('جارٍ تحميل المحادثات...');
if(chatLoadTimer)clearTimeout(chatLoadTimer);
frame.src=src;
chatLoadTimer=setTimeout(()=>setChatFrameStatus('استغرق تحميل نافذة المحادثات وقتاً أطول من المعتاد. يمكنك فتحها مباشرة في صفحة مستقلة.',true),15000);
}
}
const chatFrame=$('chat-frame');
if(chatFrame){
chatFrame.addEventListener('load',()=>{
if(chatLoadTimer)clearTimeout(chatLoadTimer);
setChatFrameStatus('إذا لم تظهر المحادثات داخل هذه النافذة، استخدم زر «فتح المحادثات في صفحة مستقلة» أسفلها.');
});
chatFrame.addEventListener('error',()=>{
if(chatLoadTimer)clearTimeout(chatLoadTimer);
setChatFrameStatus('تعذر تحميل نافذة المحادثات. افتحها في صفحة مستقلة عبر الزر أدناه.',true);
});
}
function setActiveView(name){
const views=['home','school','chats','notifications','account'];
for(const key of views){const pane=$(key+'-view');if(pane)pane.classList.toggle('hidden',key!==name);}
document.querySelectorAll('.app-nav [data-view]').forEach(button=>button.classList.toggle('active',button.dataset.view===name));
document.querySelectorAll('#premium-sidebar [data-premium-view]').forEach(button=>button.classList.toggle('active',button.dataset.premiumView===name));
if(name==='chats')ensureChatFrameLoaded();
if(name==='home')updateOverview(latestNotifications);
}
function setNotificationBadge(count){
const badge=$('notification-badge');if(!badge)return;
const unread=$('overview-unread');if(unread)unread.textContent=String(count);
badge.textContent=count>99?'99+':String(count);
badge.classList.toggle('hidden',!count);
const sideBadge=$('premium-notification-badge');if(sideBadge){sideBadge.textContent=count>99?'99+':String(count);sideBadge.classList.toggle('hidden',!count);}
}

function updateOverview(notifications=latestNotifications){
const quick=$('home-quick-links'),recent=$('home-recent-notifications');
const tiles=[...document.querySelectorAll('#tiles .tile:not([hidden])')];
const serviceCount=$('overview-services');if(serviceCount)serviceCount.textContent=String(tiles.length);
const role=$('overview-role');if(role)role.textContent=$('role-label')?.textContent||'—';
if(quick){
 if(!tiles.length)quick.innerHTML='<p class="muted">لا توجد خدمات مرتبطة بهذا الحساب حالياً.</p>';
 else quick.replaceChildren(...tiles.slice(0,4).map(tile=>{const copy=tile.cloneNode(true);copy.classList.add('home-quick-tile');return copy;}));
}
const lang=window.GOSVTLanguage?.get?.()||'ar',locale=lang==='fr'?'fr-FR':lang==='en'?'en-GB':'ar-MA';
const unreadCount=(notifications||[]).filter(item=>!item.read_at).length;
const unread=$('overview-unread');if(unread)unread.textContent=String(unreadCount);
if(recent){
 const items=(notifications||[]).slice(0,3);
 recent.innerHTML=items.length?items.map(item=>{
 const title=esc(item.title||'تنبيه مدرسي'),body=esc(item.message||''),date=esc(new Date(item.created_at).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short'}));
 return '<article class="home-notice"><span class="home-notice-dot '+(!item.read_at?'unread':'')+'"></span><div><strong>'+title+'</strong><p>'+body+'</p><small>'+date+'</small></div></article>';
 }).join(''):'<p class="muted">لا توجد مستجدات حالياً. ستظهر هنا التنبيهات الجديدة.</p>';
}
}
const t3=(ar,fr,en)=>{const lang=window.GOSVTLanguage?.get?.()||'ar';return lang==='fr'?fr:lang==='en'?en:ar;};
function roleTiles(roleSet,canAccessFinance=false){
 const out=[];
 if(roleSet.has('student'))out.push(
  tile('📚',t3('فضاء التلميذ','Espace élève','Student space'),t3('الدروس والواجبات والنتائج والحصص','Cours, devoirs, résultats et séances','Lessons, assignments, results and sessions'),'/school-student.html'),
  tile('🧪',t3('مكتبة علوم الحياة والأرض','Bibliothèque SVT','Life & Earth Sciences library'),t3('الدروس والموارد والامتحانات','Cours, ressources et examens','Lessons, resources and exams'),'/#student-space')
 );
 if(roleSet.has('teacher'))out.push(
  tile('🧑‍🏫',t3('فضاء الأستاذ','Espace enseignant','Teacher space'),t3('الأقسام والحضور والتقويمات','Classes, présence et évaluations','Classes, attendance and assessments'),'/teacher-school.html'),
  tile('👥',t3('مجتمع الأساتذة','Communauté enseignante','Teacher community'),t3('الموارد والتبادل المهني','Ressources et échanges professionnels','Resources and professional exchange'),'/teacher-community.html')
 );
 if(roleSet.has('guardian'))out.push(tile('👨‍👩‍👧',t3('فضاء ولي الأمر','Espace parent','Parent space'),t3('متابعة الأبناء والجدول والحضور والنتائج','Suivi des enfants, horaires, présence et résultats','Children, timetable, attendance and results'),'/school-guardian.html'));
 if(roleSet.has('schoolAdmin'))out.push(
  tile('🏫',t3('إدارة المؤسسة','Administration scolaire','School administration'),t3('المؤسسة والأقسام والخدمات المدرسية','Établissement, classes et services scolaires','School, classes and school services'),'/school-direction.html'),
  tile('🧭',t3('إدارة الأقسام والتسجيلات','Gestion des classes et inscriptions','Classes and enrollment management'),t3('الأعضاء والدعوات والتسجيلات والتكليفات','Membres, invitations, inscriptions et affectations','Members, invitations, enrollment and assignments'),'/school-admin.html')
 );
 if(canAccessFinance)out.push(tile('📊',t3('الإدارة المالية','Gestion financière','Finance management'),t3('تسجيل المداخيل والمصاريف وتتبع الرصيد وسجل العمليات','Enregistrer les recettes et dépenses, suivre le solde et le journal','Record income and expenses, track balances and review the ledger'),'/school-finance.html'));
 out.push(tile('💬',t3('المراسلات المدرسية','Messagerie scolaire','School messaging'),t3('المحادثات المباشرة مع أعضاء المؤسسة','Échanges directs avec les membres de l’établissement','Direct conversations with school members'),'/chat.html?v=20261224-chat-large-files-v2'));
 return out.length?out.join(''):tile('🌐',t3('الموقع الرئيسي','Site principal','Main website'),t3('الدروس والموارد التعليمية','Cours et ressources pédagogiques','Lessons and learning resources'),'/');
}
async function loadPlatformManagementEntry(user){
 const grid=$('tiles');if(!grid||!user)return;
 try{
  const result=await client.rpc('gosvt_platform_my_permissions');
  const permissions=!result.error&&Array.isArray(result.data)?result.data:[];
  const ownerAccess=String(currentProfile?.role||'').toLowerCase()==='admin'&&permissions.length>0;
  const allowed=permissions.length>0;
  if(!allowed||currentUser?.id!==user.id)return;
  if(!document.getElementById('platform-management-entry')){
   const link=document.createElement('a');link.id='platform-management-entry';link.className='tile';link.href='/platform-management.html';
   const icon=document.createElement('span');icon.className='ico';icon.textContent='🛡️';
   const title=document.createElement('strong');title.textContent=t3('مركز قيادة المنصة','Centre de pilotage de la plateforme','Platform command centre');
   const desc=document.createElement('small');desc.textContent=t3('إدارة مفوضة وإشراف موثق','Gestion déléguée et supervision auditée','Delegated management and audited oversight');
   link.append(icon,title,desc);grid.append(link);
  }
  if((ownerAccess||permissions.includes('communications.send'))&&!document.getElementById('platform-messages-entry')){
   const link=document.createElement('a');link.id='platform-messages-entry';link.className='tile';link.href='/platform-messages.html';
   const icon=document.createElement('span');icon.className='ico';icon.textContent='✉️';
   const title=document.createElement('strong');title.textContent=t3('مراسلات إدارة المنصة','Messagerie de la direction','Platform management messages');
   const desc=document.createElement('small');desc.textContent=t3('تواصل خاص وآمن مع أعضاء المنصة','Échanges privés et sécurisés avec les membres','Private, secure communication with platform members');
   link.append(icon,title,desc);grid.append(link);
  }
  if((ownerAccess||permissions.includes('schools.manage'))&&!document.getElementById('platform-school-classes-entry')){
   const link=document.createElement('a');link.id='platform-school-classes-entry';link.className='tile';link.href='/school-admin.html';
   const icon=document.createElement('span');icon.className='ico';icon.textContent='🏫';
   const title=document.createElement('strong');title.textContent=t3('إدارة الأقسام والتسجيلات','Gestion des classes et inscriptions','Classes and enrollment management');
   const desc=document.createElement('small');desc.textContent=t3('إدارة الأقسام والتلاميذ وإسناد الأساتذة بتفويض موثق','Gérer les classes, élèves et affectations avec délégation auditée','Manage classes, students and teacher assignments with audited delegation');
   link.append(icon,title,desc);grid.append(link);
  }
 }catch(error){console.warn('[GO SVT] platform management entry unavailable:',error);}
}
async function loadNotifications(uid,requestId=sessionLoadGeneration){
 const box=$('notification-list');if(!box||!uid)return;
 box.innerHTML='<p class="muted">جارٍ تحميل التنبيهات...</p>';
 const [notificationResult,announcementResult,contactResult]=await Promise.all([
  client.from('user_notifications').select('id,notification_type,title,message,action_url,created_at,read_at').eq('user_id',uid).order('created_at',{ascending:false}).limit(15),
  client.rpc('gosvt_platform_list_my_announcements',{p_limit:15}),
  client.from('platform_contact_notifications').select('id,thread_id,title_ar,title_fr,title_en,message_ar,message_fr,message_en,action_url,created_at,read_at').eq('user_id',uid).order('created_at',{ascending:false}).limit(15)
 ]);
 if(requestId!==sessionLoadGeneration||currentUser?.id!==uid)return;
 if(notificationResult.error)throw notificationResult.error;
 const contactError=contactResult?.error||null;
 const missingContact=contactError&&(contactError.code==='42P01'||contactError.code==='PGRST205'||/platform_contact_notifications.*(not found|schema cache)|relation .* does not exist/i.test(contactError.message||''));
 if(contactError&&!missingContact)throw contactError;
 platformContactNotificationsAvailable=!contactError;
 const announcementError=announcementResult?.error||null;
 const missingAnnouncement=announcementError&&(announcementError.code==='PGRST202'||/gosvt_platform_list_my_announcements.*(not found|schema cache)|function .* does not exist/i.test(announcementError.message||''));
 if(announcementError&&!missingAnnouncement)throw announcementError;
 platformAnnouncementsAvailable=!announcementError;
 const lang=window.GOSVTLanguage?.get?.()||'ar',locale=lang==='fr'?'fr-FR':lang==='en'?'en-GB':'ar-MA';
 const platformRows=platformAnnouncementsAvailable?(announcementResult.data||[]).map(n=>({
  id:n.delivery_id,notification_type:'platform_announcement',title:n['title_'+lang]||n.title_ar||'',
  message:n['body_'+lang]||n.body_ar||'',action_url:null,created_at:n.created_at,read_at:n.read_at,
  announcement_delivery_id:n.delivery_id
 })):[];
 const contactRows=platformContactNotificationsAvailable?(contactResult.data||[]).map(n=>({
  id:n.id,thread_id:n.thread_id,notification_type:'platform_contact_message',
  title:n['title_'+lang]||n.title_ar||'',message:n['message_'+lang]||n.message_ar||'',
  action_url:n.action_url,created_at:n.created_at,read_at:n.read_at
 })):[];
 const rows=[...(notificationResult.data||[]),...platformRows,...contactRows]
  .sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime()).slice(0,15);
 latestNotifications=rows;setNotificationBadge(rows.filter(n=>!n.read_at).length);updateOverview(rows);
 if(!rows.length){box.innerHTML='<p class="muted">'+esc(window.GOSVTLanguage?.t?.('لا توجد تنبيهات جديدة.')||'لا توجد تنبيهات جديدة.')+'</p>';return;}
 const readLabel=esc(window.GOSVTLanguage?.t?.('تحديد كمقروء')||'تحديد كمقروء');
 box.innerHTML=rows.map(n=>{
  const safeUrl=typeof n.action_url==='string'&&(n.action_url.startsWith('/')||n.action_url.startsWith('https://gosvtmaroc.com'))?n.action_url:null;
  const title=esc(n.title||'تنبيه مدرسي'),body=esc(n.message||''),date=esc(new Date(n.created_at).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short'}));
  const readButton=!n.read_at?(n.notification_type==='platform_announcement'
   ?'<p><button class="secondary" type="button" data-read-announcement="'+esc(n.announcement_delivery_id)+'">'+readLabel+'</button></p>'
   :n.notification_type==='platform_contact_message'
    ?'<p><button class="secondary" type="button" data-read-contact="'+esc(n.thread_id)+'">'+readLabel+'</button></p>'
    :'<p><button class="secondary" type="button" data-read-notification="'+esc(n.id)+'">'+readLabel+'</button></p>'):'';
  return '<article class="notification '+(!n.read_at?'unread':'')+'"><strong>'+title+'</strong><p>'+body+'</p><small>'+date+'</small>'+(safeUrl?'<p><a href="'+esc(safeUrl)+'">'+esc(window.GOSVTLanguage?.t?.('فتح التفاصيل')||'فتح التفاصيل')+'</a></p>':'')+readButton+'</article>';
 }).join('');
}
async function bindNotificationRealtime(uid,requestId=sessionLoadGeneration){
 if(notificationChannel){await client.removeChannel(notificationChannel);notificationChannel=null;}
 if(!uid||requestId!==sessionLoadGeneration||currentUser?.id!==uid)return;
 let channel=client.channel('user-notifications:'+uid)
  .on('postgres_changes',{event:'*',schema:'public',table:'user_notifications',filter:'user_id=eq.'+uid},()=>{if(currentUser?.id===uid&&requestId===sessionLoadGeneration)loadNotifications(uid,requestId).catch(e=>{if(requestId===sessionLoadGeneration)message('dashboard-status',e.message);});});
 if(platformAnnouncementsAvailable)channel=channel.on('postgres_changes',{event:'*',schema:'public',table:'platform_announcement_deliveries',filter:'user_id=eq.'+uid},()=>{if(currentUser?.id===uid&&requestId===sessionLoadGeneration)loadNotifications(uid,requestId).catch(e=>{if(requestId===sessionLoadGeneration)message('dashboard-status',e.message);});});
 if(platformContactNotificationsAvailable)channel=channel.on('postgres_changes',{event:'*',schema:'public',table:'platform_contact_notifications',filter:'user_id=eq.'+uid},()=>{if(currentUser?.id===uid&&requestId===sessionLoadGeneration)loadNotifications(uid,requestId).catch(e=>{if(requestId===sessionLoadGeneration)message('dashboard-status',e.message);});});
 notificationChannel=channel.subscribe(state=>{if(state==='CHANNEL_ERROR'||state==='TIMED_OUT')message('dashboard-status','تعذر الاتصال الفوري بالتنبيهات؛ يمكنك تحديثها يدوياً.');});
}
async function showSession(user){
const requestId=++sessionLoadGeneration;
if(!user){
if(notificationChannel){await client.removeChannel(notificationChannel);notificationChannel=null;}
if(chatLoadTimer){clearTimeout(chatLoadTimer);chatLoadTimer=null;}
const frame=$('chat-frame');if(frame){frame.removeAttribute('src');frame.dataset.userId='';}
currentUser=null;currentProfile=null;currentRoleSet=new Set();currentCanAccessFinance=false;platformAnnouncementsAvailable=false;platformContactNotificationsAvailable=false;
document.body.classList.remove('is-authenticated');
$('login').classList.remove('hidden');$('dashboard').classList.add('hidden');
const search=$('workspace-search');if(search)search.value='';
document.querySelectorAll('#tiles .tile').forEach(tile=>tile.hidden=false);
$('tiles').innerHTML='';$('role-notice').innerHTML='';latestNotifications=[];updateOverview([]);
return;
}
currentUser=user;
latestNotifications=[];
setNotificationBadge(0);
document.body.classList.add('is-authenticated');
$('login').classList.add('hidden');$('dashboard').classList.remove('hidden');
$('hello').textContent='مرحباً بك';$('identity').textContent=user.email||'حساب GO SVT Maroc';
$('tiles').innerHTML='<div class="muted">جارٍ تحديد نوع الحساب...</div>';
const [{data:profile,error},{data:memberships,error:membershipError}]=await Promise.all([
client.from('profiles').select('display_name,role').eq('id',user.id).maybeSingle(),
client.from('school_memberships').select('role,status').eq('user_id',user.id).eq('status','active')
]);
if(requestId!==sessionLoadGeneration||currentUser?.id!==user.id)return;
if(error)throw error;if(membershipError)throw membershipError;
const membershipRoles=(memberships||[]).map(x=>String(x.role||'').toLowerCase());
const roleSet=new Set();
 const canAccessFinance=membershipRoles.some(x=>['school_owner','school_admin','finance_manager'].includes(x));
if(membershipRoles.includes('guardian'))roleSet.add('guardian');
if(membershipRoles.includes('teacher'))roleSet.add('teacher');
if(membershipRoles.includes('student'))roleSet.add('student');
if(membershipRoles.some(x=>['school_owner','school_admin','academic_director','coordinator'].includes(x)))roleSet.add('schoolAdmin');
if(membershipRoles.includes('finance_manager'))roleSet.add('financeManager');
if(!membershipRoles.length&&!roleSet.has('guardian')&&!roleSet.has('teacher')&&!roleSet.has('student')){
const profileRole=String(profile?.role||user.user_metadata?.role||'student').toLowerCase();
const normalizedProfileRole=({school_owner:'schoolAdmin',school_admin:'schoolAdmin',academic_director:'schoolAdmin',coordinator:'schoolAdmin',finance_manager:'financeManager',guardian:'guardian',parent:'guardian'})[profileRole]||profileRole;
roleSet.add(normalizedProfileRole==='admin'?'admin':normalizedProfileRole);
}
$('hello').textContent='مرحباً، '+(profile?.display_name||user.user_metadata?.display_name||'بك');
currentProfile=profile||null;
$('role-label').textContent=[...roleSet].map(x=>roles[x]||x).join(' / ')||'مستخدم';
if(requestId!==sessionLoadGeneration||currentUser?.id!==user.id)return;
currentRoleSet=new Set(roleSet);
currentCanAccessFinance=canAccessFinance;
$('tiles').innerHTML=roleTiles(roleSet,canAccessFinance);
loadPlatformManagementEntry(user);
$('role-notice').innerHTML='';
updateOverview([]);
$('home-title').textContent='مساحتك المدرسية، في مكان واحد';
$('home-subtitle').textContent='تابع آخر المستجدات والخدمات المرتبطة بحسابك.';
$('account-identity').textContent=user.email||'حساب GO SVT Maroc';
const userChip=document.querySelector('#premium-toolbar .tool-user');if(userChip){userChip.textContent=profile?.display_name||user.email||'حسابي';userChip.title=user.email||'';userChip.setAttribute('aria-label','الحساب: '+(user.email||''));}
setActiveView('home');
await loadNotifications(user.id,requestId);
if(requestId!==sessionLoadGeneration||currentUser?.id!==user.id)return;
await bindNotificationRealtime(user.id,requestId);
if(requestId!==sessionLoadGeneration||currentUser?.id!==user.id)return;
refreshPushControl().catch(error=>pushStatus('تعذر فحص إعدادات الإشعارات: '+error.message,true));
}
document.addEventListener('gosvt:languagechange',()=>{if(!currentUser||!currentRoleSet.size)return;$('tiles').innerHTML=roleTiles(currentRoleSet,currentCanAccessFinance);loadPlatformManagementEntry(currentUser);loadNotifications(currentUser.id).catch(error=>message('dashboard-status',error.message));});
function base64UrlToUint8Array(value){
const padding='='.repeat((4-value.length%4)%4),base64=(value+padding).replace(/-/g,'+').replace(/_/g,'/'),raw=atob(base64),output=new Uint8Array(raw.length);
for(let i=0;i<raw.length;i++)output[i]=raw.charCodeAt(i);
return output;
}
function pushStatus(value,error=false){const el=$('push-status');if(el){el.textContent=value;el.style.color=error?'#a34436':'#74867b';}}
async function currentPushSubscription(){
if(!('serviceWorker'in navigator)||!('PushManager'in window))return null;
const registration=await navigator.serviceWorker.ready;
return registration.pushManager.getSubscription();
}
async function refreshPushControl(){
const button=$('push-toggle');if(!button)return;
if(!('serviceWorker'in navigator)||!('PushManager'in window)||!('Notification'in window)){
button.disabled=true;button.textContent='هذا المتصفح لا يدعم إشعارات الويب';pushStatus('يمكنك متابعة التنبيهات داخل التطبيق.',true);return;
}
try{
const subscription=await currentPushSubscription();
button.disabled=false;button.textContent=subscription?'إيقاف إشعارات هذا الجهاز':'تفعيل إشعارات هذا الجهاز';
if(Notification.permission==='denied')pushStatus('الإشعارات محظورة من إعدادات المتصفح. غيّر الإذن من إعدادات الموقع إذا رغبت في تفعيلها.',true);
else if(subscription)pushStatus('الإشعارات مفعّلة على هذا الجهاز.');
}catch(error){button.disabled=true;pushStatus('تعذر فحص إعدادات الإشعارات: '+error.message,true);}
}
async function removePushSubscription(uid){
try{
const subscription=await currentPushSubscription();
if(!subscription)return;
const endpoint=subscription.endpoint;
if(client&&uid)await client.from('push_subscriptions').delete().eq('user_id',uid).eq('endpoint',endpoint);
await subscription.unsubscribe();
}catch(error){console.warn('[GO SVT] push unsubscribe:',error);}
}
async function togglePushNotifications(){
const button=$('push-toggle');
if(!currentUser){pushStatus('سجّل الدخول أولاً.',true);return;}
button.disabled=true;
try{
const existing=await currentPushSubscription();
if(existing){
await removePushSubscription(currentUser.id);
pushStatus('تم إيقاف إشعارات هذا الجهاز.');
await refreshPushControl();
return;
}
if(Notification.permission==='denied'){pushStatus('الإذن مرفوض. افتح إعدادات الموقع في المتصفح واسمح بالإشعارات أولاً.',true);return;}
const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
if(permission!=='granted'){pushStatus('لم يتم منح إذن الإشعارات.',true);return;}
const {data:config,error:configError}=await client.functions.invoke('push-public-key');
if(configError)throw configError;
if(!config?.publicKey)throw new Error('لم يتم استلام مفتاح VAPID العام.');
const registration=await navigator.serviceWorker.ready;
let subscription=await registration.pushManager.getSubscription();
if(!subscription){
subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:base64UrlToUint8Array(config.publicKey)});
}
const json=subscription.toJSON();
if(!json.keys?.p256dh||!json.keys?.auth)throw new Error('تعذر قراءة مفاتيح اشتراك هذا الجهاز.');
const {error:saveError}=await client.from('push_subscriptions').upsert({
user_id:currentUser.id,endpoint:subscription.endpoint,p256dh:json.keys.p256dh,auth:json.keys.auth,
expiration_time:subscription.expirationTime?new Date(subscription.expirationTime).toISOString():null,
user_agent:navigator.userAgent.slice(0,500),updated_at:new Date().toISOString()
},{onConflict:'endpoint'});
if(saveError)throw saveError;
pushStatus('تم تفعيل الإشعارات وربط هذا الجهاز بحسابك.');
await refreshPushControl();
}catch(error){pushStatus('تعذر تفعيل الإشعارات: '+(error.message||'خطأ غير معروف'),true);}
finally{button.disabled=false;}
}
async function boot(){if(!client){$('login').classList.remove('hidden');message('login-status','تعذر الاتصال بخدمة تسجيل الدخول.');return;}const {data,error}=await client.auth.getSession();if(error)throw error;await showSession(data.session?.user||null);client.auth.onAuthStateChange((_event,session)=>{showSession(session?.user||null).catch(e=>message('dashboard-status',e.message));});}
$('login-form').addEventListener('submit',async e=>{e.preventDefault();if(!client)return;const button=$('login-button');button.disabled=true;button.textContent='جارٍ التحقق...';message('login-status','',false);try{const {data,error}=await client.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});if(error)throw error;await showSession(data.user);}catch(err){message('login-status',err.message||'تعذر تسجيل الدخول.');}finally{button.disabled=false;button.textContent='الدخول إلى التطبيق';}});
$('logout').addEventListener('click',async()=>{if(!client)return;if(currentUser)await removePushSubscription(currentUser.id);const {error}=await client.auth.signOut();if(error)message('dashboard-status',error.message);else{const frame=$('chat-frame');frame.removeAttribute('src');frame.dataset.userId='';await showSession(null);}});
$('push-toggle').addEventListener('click',togglePushNotifications);
document.querySelector('.app-nav').addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(b)setActiveView(b.dataset.view);});
document.addEventListener('click',e=>{const b=e.target.closest('[data-open-view]');if(b)setActiveView(b.dataset.openView);});
$('refresh').addEventListener('click',()=>currentUser&&showSession(currentUser).catch(e=>message('dashboard-status',e.message)));
$('refresh-notifications').addEventListener('click',()=>currentUser&&loadNotifications(currentUser.id).catch(e=>message('dashboard-status',e.message)));
$('notification-list').addEventListener('click',async e=>{
 const b=e.target.closest('[data-read-notification],[data-read-announcement],[data-read-contact]');if(!b||!currentUser)return;b.disabled=true;
 let result;
 if(b.dataset.readAnnouncement)result=await client.rpc('gosvt_platform_mark_announcement_read',{p_delivery_id:b.dataset.readAnnouncement});
 else if(b.dataset.readContact)result=await client.rpc('gosvt_platform_contact_mark_read',{p_thread_id:b.dataset.readContact});
 else result=await client.from('user_notifications').update({read_at:new Date().toISOString()}).eq('id',b.dataset.readNotification).eq('user_id',currentUser.id);
 if(result?.error){message('dashboard-status',result.error.message);b.disabled=false;return;}
 await loadNotifications(currentUser.id);
});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;$('install').hidden=false;});
$('install').addEventListener('click',async()=>{if(!installPrompt)return;installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$('install').hidden=true;});
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(e=>console.warn('[GO SVT] service worker:',e)));
boot().catch(e=>{$('login').classList.remove('hidden');$('dashboard').classList.add('hidden');message('login-status',e.message||'تعذر تحميل التطبيق.');});
})();
