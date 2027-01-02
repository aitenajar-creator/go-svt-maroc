(()=>{'use strict';const $=id=>document.getElementById(id),db=window.supabaseClient;let user=null,sessionEpoch=0,sendingMessage=false,active=null,activeGroup=null,channel=null,channelSubscribed=false,threadLoadToken=0,conversations=[],groups=[],searchTerm='',typingStopTimer=null,remoteTypingTimer=null,lastTypingAt=0,remoteTyping=false,currentMessageRows=[],messageSearch='',contactsMode=false,availableContacts=[],hasOlderMessages=false,loadingOlderMessages=false,currentReadIds=new Set();
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const status=s=>$('status').textContent=s||'';
function peerId(c){return c.participant_one===user.id?c.participant_two:c.participant_one;}
function label(c){return c.peer_name||('عضو مدرسي · '+peerId(c).slice(0,8));}
function initials(value){const parts=String(value||'عضو').trim().split(/\s+/).filter(Boolean);return (parts.slice(0,2).map(x=>x[0]).join('')||'؟').slice(0,2);}
function showMobileThread(open){$('messaging').classList.toggle('mobile-thread-open',!!open);}
function renderContacts(){const el=$('conversation-list');const filtered=availableContacts.filter(x=>(x.name+' '+x.kind).toLocaleLowerCase().includes(searchTerm));if(!filtered.length){el.innerHTML='<div class="empty">لا توجد جهات اتصال تطابق البحث ضمن صلاحياتك المدرسية.</div>';return;}el.innerHTML=filtered.map(x=>'<button class="conv" data-contact="'+esc(x.id)+'" data-school="'+esc(x.school)+'"><span class="avatar">'+esc(initials(x.name))+'</span><span class="conv-content"><strong>'+esc(x.name)+'</strong><small>'+esc(x.kind)+' · بدء محادثة</small></span></button>').join('');}
function renderList(){
const language=window.GOSVTLanguage?.get?.()||'ar',locale=language==='fr'?'fr-FR':language==='en'?'en-GB':'ar-MA';
$('back-to-conversations').classList.toggle('hidden',!contactsMode);$('new-chat').classList.toggle('hidden',contactsMode);$('group-list').classList.toggle('hidden',contactsMode);$('conversation-search').placeholder=contactsMode?'ابحث عن أستاذ أو تلميذ...':'ابحث في المحادثات...';
if(contactsMode){renderContacts();return;}
const el=$('conversation-list');
const direct=conversations.filter(c=>(label(c)+' '+(c.last_message||'')).toLowerCase().includes(searchTerm));
const groupRows=groups.filter(g=>((g.name||'مجموعة القسم')+' '+(g.last_message||'')).toLowerCase().includes(searchTerm));
if(!direct.length&&!groupRows.length){el.innerHTML='<div class="empty">لا توجد محادثات أو مجموعات متاحة حالياً.<br>يمكنك بدء محادثة مباشرة أو فتح مجموعات الأقسام المسموح بها.</div>';return;}
const directHtml=direct.map(c=>{
const stamp=c.last_at?new Date(c.last_at).toLocaleTimeString(locale,{hour:'2-digit',minute:'2-digit'}):'';const unread=c.unread_count?'<span class="unread-count">'+(c.unread_count>99?'99+':c.unread_count)+'</span>':'';
return '<button class="conv '+(active?.id===c.id?'active':'')+'" data-id="'+c.id+'"><span class="avatar">'+esc(initials(label(c)))+'</span><span class="conv-content"><strong>'+esc(label(c))+'</strong><small>'+esc(c.last_message||'ابدأ المحادثة')+'</small></span><span class="conv-meta">'+esc(stamp)+unread+'</span></button>';
}).join('');
const groupHtml=groupRows.map(g=>{
const stamp=g.last_at?new Date(g.last_at).toLocaleTimeString('ar-MA',{hour:'2-digit',minute:'2-digit'}):'';const unread=g.unread_count?'<span class="unread-count">'+(g.unread_count>99?'99+':g.unread_count)+'</span>':'';
return '<button class="conv '+(activeGroup?.id===g.id?'active':'')+'" data-group-id="'+g.id+'"><span class="avatar">👥</span><span class="conv-content"><strong>'+esc(g.name)+'</strong><small>'+esc(g.last_message||'مجموعة القسم · ابدأ النقاش')+'</small></span><span class="conv-meta">'+esc(stamp)+unread+'</span></button>';
}).join('');
el.innerHTML=(directHtml?'<div class="head" style="padding:8px 13px"><strong style="font-size:10px">المحادثات المباشرة</strong></div>'+directHtml:'')+(groupHtml?'<div class="head" style="padding:8px 13px"><strong style="font-size:10px">مجموعات الأقسام</strong></div>'+groupHtml:'');
}
async function getPeerNames(){const ids=[...new Set(conversations.map(peerId))];if(!ids.length)return;const {data}=await db.from('profiles').select('id,display_name').in('id',ids);for(const c of conversations){const p=(data||[]).find(x=>x.id===peerId(c));c.peer_name=p?.display_name||null;}}
async function loadContacts(){
const epoch=sessionEpoch,ownerId=user?.id;if(!ownerId)return;
const el=$('conversation-list');el.innerHTML='<div class="empty">جارٍ تحميل جهات التواصل المسموح بها...</div>';
const {data:members,error:me}=await db.from('school_memberships').select('school_id,role').eq('user_id',user.id).eq('status','active');if(me)throw me;if(epoch!==sessionEpoch||user?.id!==ownerId)return;
const contacts=[];
for(const membership of members||[]){
const role=membership.role,school=membership.school_id;
if(role==='teacher'){
const {data:assign,error}=await db.from('school_teacher_assignments').select('class_id').eq('school_id',school).eq('teacher_id',user.id).eq('status','active');if(error)throw error;
const ids=[...new Set((assign||[]).map(x=>x.class_id))];if(!ids.length)continue;
const {data:students,error:se}=await db.from('school_class_members').select('student_id').eq('school_id',school).eq('status','active').in('class_id',ids);if(se)throw se;
for(const x of students||[])if(x.student_id!==user.id)contacts.push({id:x.student_id,school,kind:'تلميذ'});
}else if(role==='student'){
const {data:classes,error:ce}=await db.from('school_class_members').select('class_id').eq('school_id',school).eq('student_id',user.id).eq('status','active');if(ce)throw ce;
const ids=[...new Set((classes||[]).map(x=>x.class_id))];if(!ids.length)continue;
const {data:teachers,error:te}=await db.from('school_teacher_assignments').select('teacher_id').eq('school_id',school).eq('status','active').in('class_id',ids);if(te)throw te;
for(const x of teachers||[])if(x.teacher_id!==user.id)contacts.push({id:x.teacher_id,school,kind:'أستاذ'});
}else if(role==='guardian'){
const {data:links,error:le}=await db.from('school_guardian_students').select('student_id').eq('school_id',school).eq('guardian_id',user.id).eq('status','active').not('verified_at','is',null);if(le)throw le;
const childIds=[...new Set((links||[]).map(x=>x.student_id))];if(!childIds.length)continue;
const {data:classes,error:ce}=await db.from('school_class_members').select('class_id').eq('school_id',school).eq('status','active').in('student_id',childIds);if(ce)throw ce;
const ids=[...new Set((classes||[]).map(x=>x.class_id))];if(!ids.length)continue;
const {data:teachers,error:te}=await db.from('school_teacher_assignments').select('teacher_id').eq('school_id',school).eq('status','active').in('class_id',ids);if(te)throw te;
for(const x of teachers||[])if(x.teacher_id!==user.id)contacts.push({id:x.teacher_id,school,kind:'أستاذ الأبناء'});
}
}
if(epoch!==sessionEpoch||user?.id!==ownerId)return;
const unique=[...new Map(contacts.map(x=>[x.school+':'+x.id,x])).values()];
if(!unique.length){el.innerHTML='<div class="empty">لا توجد جهات تواصل متاحة لهذا الحساب حالياً.<br>تظهر هنا فقط الجهات المرتبطة بقسمك أو أبنائك وفق صلاحيات المؤسسة.</div>';return;}
const {data:profiles}=await db.from('profiles').select('id,display_name').in('id',[...new Set(unique.map(x=>x.id))]);
if(epoch!==sessionEpoch||user?.id!==ownerId)return;
availableContacts=unique.map(x=>({...x,name:(profiles||[]).find(p=>p.id===x.id)?.display_name||x.kind}));contactsMode=true;renderList();
}
async function startConversation(other,school){
if(!other||!school||other===user.id)return;contactsMode=false;
const one=[user.id,other].sort()[0],two=[user.id,other].sort()[1];
let found=conversations.find(x=>x.school_id===school&&x.participant_one===one&&x.participant_two===two);
if(!found){const {data,error}=await db.from('chat_conversations').insert({school_id:school,participant_one:one,participant_two:two,created_by:user.id}).select('id,school_id,participant_one,participant_two,created_at,updated_at').single();if(error&&error.code!=='23505')throw error;if(data)found=data;await loadConversations();found=conversations.find(x=>x.school_id===school&&x.participant_one===one&&x.participant_two===two);}
if(found)await openConversation(found.id);else throw new Error('تعذر فتح المحادثة. تحقق من عضوية الطرفين وصلاحيات التواصل.');
}
async function loadConversations(epoch=sessionEpoch){
const ownerId=user?.id;if(!ownerId)return;
const {data,error}=await db.from('chat_conversations').select('id,school_id,participant_one,participant_two,created_at,updated_at').or('participant_one.eq.'+user.id+',participant_two.eq.'+user.id).order('updated_at',{ascending:false});
if(error)throw error;if(epoch!==sessionEpoch||user?.id!==ownerId)return;conversations=data||[];
if(conversations.length){
const ids=conversations.map(c=>c.id);
const {data:recent,error:recentError}=await db.from('chat_messages').select('id,conversation_id,body,created_at,sender_id').in('conversation_id',ids).order('created_at',{ascending:false}).limit(500);
if(recentError)throw recentError;if(epoch!==sessionEpoch||user?.id!==ownerId)return;
const messageIds=(recent||[]).map(m=>m.id);let seenIds=new Set();
if(messageIds.length){const {data:reads,error:readsError}=await db.from('chat_message_reads').select('message_id').eq('user_id',ownerId).in('message_id',messageIds);if(readsError)throw readsError;if(epoch!==sessionEpoch||user?.id!==ownerId)return;seenIds=new Set((reads||[]).map(x=>x.message_id));}
for(const c of conversations)c.unread_count=0;
for(const m of recent||[]){const row=conversations.find(c=>c.id===m.conversation_id);if(row){if(!row.last_at){row.last_at=m.created_at;row.last_message=m.body||'مرفق';}if(m.sender_id!==user.id&&!seenIds.has(m.id))row.unread_count++;}}
}
await getPeerNames();if(epoch!==sessionEpoch||user?.id!==ownerId)return;renderList();
}
async function loadGroups(ensure=false,epoch=sessionEpoch){
const ownerId=user?.id;if(!ownerId)return;
if(ensure){
 const {data:members,error:me}=await db.from('school_memberships').select('school_id,role').eq('user_id',user.id).eq('status','active');
 if(me)throw me;if(epoch!==sessionEpoch||user?.id!==ownerId)return;
 for(const m of members||[]){
  let classIds=[];
  if(m.role==='teacher'){
   const {data:a,error}=await db.from('school_teacher_assignments').select('class_id').eq('school_id',m.school_id).eq('teacher_id',user.id).eq('status','active');
   if(error)throw error;classIds=[...new Set((a||[]).map(x=>x.class_id))];
  }else if(['school_owner','school_admin','academic_director','coordinator'].includes(m.role)){
   // Paginate instead of silently ignoring classes after the first 100.
   const pageSize=200;let from=0;
   while(true){
    const {data:c,error}=await db.from('school_classes').select('id').eq('school_id',m.school_id).eq('status','active').order('id',{ascending:true}).range(from,from+pageSize-1);
    if(error)throw error;
    const page=c||[];classIds.push(...page.map(x=>x.id));
    if(page.length<pageSize)break;
    from+=pageSize;
   }
  }
  for(const classId of classIds){
   if(epoch!==sessionEpoch||user?.id!==ownerId)return;
   const {error}=await db.rpc('create_class_chat_group',{p_class_id:classId,p_name:null});
   if(error)throw error;
  }
 }
}
const {data,error}=await db.from('chat_group_conversations').select('id,school_id,class_id,name,created_at,updated_at').order('updated_at',{ascending:false});
if(error)throw error;if(epoch!==sessionEpoch||user?.id!==ownerId)return;groups=data||[];
if(groups.length){
 const ids=groups.map(g=>g.id);
 const {data:recent,error:re}=await db.from('chat_group_messages').select('id,group_id,body,created_at,sender_id').in('group_id',ids).order('created_at',{ascending:false}).limit(500);
 if(re)throw re;if(epoch!==sessionEpoch||user?.id!==ownerId)return;
 const mids=(recent||[]).map(x=>x.id);let seen=new Set();
 if(mids.length){const {data:reads,error:rr}=await db.from('chat_group_message_reads').select('message_id').eq('user_id',ownerId).in('message_id',mids);if(rr)throw rr;if(epoch!==sessionEpoch||user?.id!==ownerId)return;seen=new Set((reads||[]).map(x=>x.message_id));}
 for(const g of groups)g.unread_count=0;
 for(const m of recent||[]){const g=groups.find(x=>x.id===m.group_id);if(g){if(!g.last_at){g.last_at=m.created_at;g.last_message=m.body;}if(m.sender_id!==user.id&&!seen.has(m.id))g.unread_count++;}}
}
if(epoch!==sessionEpoch||user?.id!==ownerId)return;renderList();
}
async function renderMessages(rows,readIds=currentReadIds,token=threadLoadToken,preserveScroll=false){if(token!==threadLoadToken)return;const lang=window.GOSVTLanguage?.get?.()||'ar',locale=lang==='fr'?'fr-FR':lang==='en'?'en-GB':'ar-MA';currentReadIds=readIds||new Set();readIds=currentReadIds;const el=$('messages'),oldHeight=el.scrollHeight,oldTop=el.scrollTop;currentMessageRows=rows||[];const term=messageSearch.trim().toLocaleLowerCase();const visible=term?currentMessageRows.filter(m=>String(m.body||'').toLocaleLowerCase().includes(term)):currentMessageRows;if(!currentMessageRows.length){el.innerHTML='<div class="empty">لا توجد رسائل بعد. ابدأ بكتابة رسالة.</div>';return;}if(!visible.length){el.innerHTML='<div class="empty">لا توجد رسائل تطابق عبارة البحث.</div>';return;}const cards=await Promise.all(visible.map(async m=>{let a='';if(m.attachment_path){const r=await db.storage.from('chat-attachments').createSignedUrl(m.attachment_path,3600);if(!r.error&&r.data?.signedUrl){const u=esc(r.data.signedUrl);a=m.attachment_mime&&m.attachment_mime.startsWith('image/')?'<a href="'+u+'" target="_blank" rel="noopener noreferrer"><img src="'+u+'" alt="مرفق" style="display:block;max-width:210px;max-height:180px;border-radius:9px;margin:5px 0"></a>':'<a href="'+u+'" target="_blank" rel="noopener noreferrer">📎 '+'<span data-no-translate>'+esc(m.attachment_name||'ملف PDF')+'</span></a>';}else a='<small>تعذر إتاحة المرفق حالياً</small>';}const receipt=m.sender_id===user.id?'<span class="receipt">'+(readIds.has(m.id)?'✓✓':'✓')+'</span>':'';const author=m.group_author?'<small data-no-translate style="display:block;font-size:9px;font-weight:800;color:#557a61;margin-bottom:3px">'+esc(m.sender_name||'عضو')+'</small>':'';return '<article class="bubble '+(m.sender_id===user.id?'mine':'')+'">'+author+'<span data-no-translate>'+esc(m.body||'')+'</span>'+a+'<time>'+esc(new Date(m.created_at).toLocaleString(locale,{dateStyle:'short',timeStyle:'short'}))+receipt+'</time></article>';}));if(token!==threadLoadToken)return;el.innerHTML=(hasOlderMessages?'<div style="text-align:center;padding:5px"><button id="load-older-messages" class="btn" type="button" '+(loadingOlderMessages?'disabled':'')+'>'+(loadingOlderMessages?'جارٍ تحميل الرسائل...':'تحميل الرسائل الأقدم')+'</button></div>':'')+cards.join('');if(preserveScroll)el.scrollTop=el.scrollHeight-oldHeight+oldTop;else el.scrollTop=el.scrollHeight;}
async function loadMessages(token=threadLoadToken){
if(!active)return;const conversationId=active.id;if(token!==threadLoadToken)return;
const {data,error}=await db.from('chat_messages').select('id,conversation_id,sender_id,body,created_at,attachment_path,attachment_name,attachment_mime,attachment_size').eq('conversation_id',active.id).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(100);
if(error)throw error;if(token!==threadLoadToken||active?.id!==conversationId)return;hasOlderMessages=(data||[]).length===100;const rows=(data||[]).reverse();
const incoming=rows.filter(m=>m.sender_id!==user.id).map(m=>({message_id:m.id,user_id:user.id}));
if(incoming.length){const {error:readError}=await db.from('chat_message_reads').upsert(incoming,{onConflict:'message_id,user_id',ignoreDuplicates:true});if(readError)status('تم عرض الرسائل، لكن تعذر تحديث حالة القراءة.');}
const sentIds=rows.filter(m=>m.sender_id===user.id).map(m=>m.id);let readIds=new Set();
if(sentIds.length){const {data:reads,error:readError}=await db.from('chat_message_reads').select('message_id').in('message_id',sentIds).neq('user_id',user.id);if(!readError)readIds=new Set((reads||[]).map(x=>x.message_id));}
if(token!==threadLoadToken||active?.id!==conversationId)return;await renderMessages(rows,readIds,token);
}
function baseThreadSubtitle(){return activeGroup?'مجموعة القسم · الأعضاء الحاليون بالقسم فقط':active?'محادثة مباشرة':'الرسائل محمية بصلاحيات المؤسسة';}
function showTyping(payload){const data=payload?.payload||{};if(!user||data.user_id===user.id)return;if(remoteTypingTimer)clearTimeout(remoteTypingTimer);remoteTyping=!!data.typing;$('thread-subtitle').textContent=remoteTyping?'يكتب الآن…':baseThreadSubtitle();if(remoteTyping)remoteTypingTimer=setTimeout(()=>{remoteTyping=false;$('thread-subtitle').textContent=baseThreadSubtitle();remoteTypingTimer=null;},4500);}
function sendTypingState(typing){if(!channel||!channelSubscribed||!user)return;channel.send({type:'broadcast',event:'typing',payload:{user_id:user.id,typing:!!typing}});}
function syncComposerState(){const threadOpen=!!(active||activeGroup),body=$('message-body'),file=$('attachment').files?.[0],preview=$('attachment-preview'),form=$('message-form');form.hidden=!threadOpen;body.disabled=!threadOpen||sendingMessage;$('attach').disabled=!threadOpen||sendingMessage;$('send').disabled=!threadOpen||(!body.value.trim()&&!file)||sendingMessage;body.placeholder=threadOpen?'اكتب رسالة مدرسية...':'اختر محادثة لبدء المراسلة...';$('attach').title=threadOpen?'إرفاق صورة أو مستند أو ملف':'افتح محادثة أولاً لإرفاق ملف';if(file&&threadOpen){preview.hidden=false;preview.innerHTML='<span>📎 '+esc(file.name)+' · '+Math.ceil(file.size/1024)+' KB</span><button id="remove-attachment" type="button" aria-label="إزالة المرفق" title="إزالة المرفق">×</button>';}else{preview.hidden=true;preview.textContent='';}}
function handleComposerTyping(){if(!channel||!user)return;const hasText=!!$('message-body').value.trim();if(!hasText){if(typingStopTimer)clearTimeout(typingStopTimer);typingStopTimer=null;sendTypingState(false);return;}const now=Date.now();if(now-lastTypingAt>1000){lastTypingAt=now;sendTypingState(true);}if(typingStopTimer)clearTimeout(typingStopTimer);typingStopTimer=setTimeout(()=>{sendTypingState(false);typingStopTimer=null;},1700);}
async function stopChannel(){if(typingStopTimer)clearTimeout(typingStopTimer);if(remoteTypingTimer)clearTimeout(remoteTypingTimer);typingStopTimer=null;remoteTypingTimer=null;remoteTyping=false;channelSubscribed=false;if(channel&&db){const old=channel;channel=null;await db.removeChannel(old);}}
async function openConversation(id){const c=conversations.find(x=>x.id===id);if(!c)return;const token=++threadLoadToken;await stopChannel();hasOlderMessages=false;loadingOlderMessages=false;currentReadIds=new Set();messageSearch='';$('message-search-input').value='';$('message-search').classList.remove('open');active=c;activeGroup=null;$('message-body').value='';$('attachment').value='';renderList();$('thread-title').textContent=label(c);$('thread-avatar').textContent=initials(label(c));$('thread-subtitle').textContent='محادثة مباشرة';showMobileThread(true);syncComposerState();await loadMessages(token);if(token!==threadLoadToken||active?.id!==c.id)return;await loadConversations();await db.realtime.setAuth();channel=db.channel('chat:'+c.id,{config:{private:true}}).on('broadcast',{event:'chat_message'},async payload=>{if(payload?.payload?.message?.conversation_id===active?.id)await loadMessages();await loadConversations();}).on('broadcast',{event:'typing'},showTyping).subscribe(s=>{channelSubscribed=s==='SUBSCRIBED';$('live-state').textContent=channelSubscribed?'متصل الآن':s==='CHANNEL_ERROR'?'تعذر الاتصال':s==='TIMED_OUT'?'انتهت مهلة الاتصال':'جارٍ الاتصال';});}
async function loadOlderMessages(){if(loadingOlderMessages||!hasOlderMessages||!currentMessageRows.length||(!active&&!activeGroup))return;const token=threadLoadToken,conversationId=active?.id,groupId=activeGroup?.id,oldest=currentMessageRows[0];loadingOlderMessages=true;try{await renderMessages(currentMessageRows,currentReadIds,token,true);let query=activeGroup?db.from('chat_group_messages').select('id,group_id,sender_id,body,created_at,attachment_path,attachment_name,attachment_mime,attachment_size').eq('group_id',groupId):db.from('chat_messages').select('id,conversation_id,sender_id,body,created_at,attachment_path,attachment_name,attachment_mime,attachment_size').eq('conversation_id',conversationId);const {data,error}=await query.or('created_at.lt.'+oldest.created_at+',and(created_at.eq.'+oldest.created_at+',id.lt.'+oldest.id+')').order('created_at',{ascending:false}).order('id',{ascending:false}).limit(100);if(error)throw error;if(token!==threadLoadToken||active?.id!==conversationId||activeGroup?.id!==groupId)return;const older=(data||[]).reverse();hasOlderMessages=(data||[]).length===100;if(!older.length){hasOlderMessages=false;await renderMessages(currentMessageRows,currentReadIds,token,true);return;}const incoming=older.filter(m=>m.sender_id!==user.id).map(m=>({message_id:m.id,user_id:user.id}));const table=activeGroup?'chat_group_message_reads':'chat_message_reads';if(incoming.length){const {error:readError}=await db.from(table).upsert(incoming,{onConflict:'message_id,user_id',ignoreDuplicates:true});if(readError)status('تعذر تحديث حالة قراءة الرسائل الأقدم.');}const sent=older.filter(m=>m.sender_id===user.id).map(m=>m.id);let readIds=new Set();if(sent.length){const {data:reads,error:readError}=await db.from(table).select('message_id').in('message_id',sent).neq('user_id',user.id);if(!readError)readIds=new Set((reads||[]).map(x=>x.message_id));}if(activeGroup){const ids=[...new Set(older.map(x=>x.sender_id))];let profiles=[];if(ids.length){const {data}=await db.from('profiles').select('id,display_name').in('id',ids);profiles=data||[];}for(const m of older){m.group_author=true;m.sender_name=m.sender_id===user.id?'أنت':(profiles.find(p=>p.id===m.sender_id)?.display_name||'عضو');}}if(token!==threadLoadToken)return;const combined=[...older,...currentMessageRows];const unique=[...new Map(combined.map(m=>[m.id,m])).values()];const mergedReadIds=new Set([...currentReadIds,...readIds]);await renderMessages(unique,mergedReadIds,token,true);}catch(e){status(e.message||'تعذر تحميل الرسائل الأقدم.');}finally{if(token===threadLoadToken){loadingOlderMessages=false;await renderMessages(currentMessageRows,currentReadIds,token,true);}}}
async function loadGroupMessages(token=threadLoadToken){
 if(!activeGroup)return;const groupId=activeGroup.id;if(token!==threadLoadToken)return;
 const {data,error}=await db.from('chat_group_messages').select('id,group_id,sender_id,body,created_at,attachment_path,attachment_name,attachment_mime,attachment_size').eq('group_id',activeGroup.id).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(100);
 if(error)throw error;if(token!==threadLoadToken||activeGroup?.id!==groupId)return;hasOlderMessages=(data||[]).length===100;const rows=(data||[]).reverse();
 const incoming=rows.filter(m=>m.sender_id!==user.id).map(m=>({message_id:m.id,user_id:user.id}));
 if(incoming.length){const {error:re}=await db.from('chat_group_message_reads').upsert(incoming,{onConflict:'message_id,user_id',ignoreDuplicates:true});if(re)status('تعذر تحديث حالة قراءة بعض رسائل المجموعة.');}
 const sent=rows.filter(m=>m.sender_id===user.id).map(m=>m.id);let readIds=new Set();
 if(sent.length){const {data:reads,error:rr}=await db.from('chat_group_message_reads').select('message_id').in('message_id',sent).neq('user_id',user.id);if(!rr)readIds=new Set((reads||[]).map(x=>x.message_id));}
 const ids=[...new Set(rows.map(x=>x.sender_id))];let profiles=[];
 if(ids.length){const {data:p}=await db.from('profiles').select('id,display_name').in('id',ids);profiles=p||[];}
 for(const m of rows){m.group_author=true;m.sender_name=m.sender_id===user.id?'أنت':(profiles.find(p=>p.id===m.sender_id)?.display_name||'عضو');}
 if(token!==threadLoadToken||activeGroup?.id!==groupId)return;await renderMessages(rows,readIds,token);
}
async function openGroup(id){
 const g=groups.find(x=>x.id===id);if(!g)return;const token=++threadLoadToken;await stopChannel();hasOlderMessages=false;loadingOlderMessages=false;currentReadIds=new Set();messageSearch='';$('message-search-input').value='';$('message-search').classList.remove('open');active=null;activeGroup=g;$('message-body').value='';$('attachment').value='';renderList();
 $('thread-title').textContent=g.name;$('thread-avatar').textContent='👥';$('thread-subtitle').textContent='مجموعة القسم · الأعضاء الحاليون بالقسم فقط';showMobileThread(true);
 syncComposerState();$('attachment').value='';syncComposerState();
 await loadGroupMessages(token);if(token!==threadLoadToken||activeGroup?.id!==g.id)return;await db.realtime.setAuth();
 channel=db.channel('school-group:'+g.id).on('postgres_changes',{event:'INSERT',schema:'public',table:'chat_group_messages',filter:'group_id=eq.'+g.id},async payload=>{if(payload?.new?.group_id===activeGroup?.id)await loadGroupMessages();await loadGroups(false);}).on('broadcast',{event:'typing'},showTyping).subscribe(s=>{channelSubscribed=s==='SUBSCRIBED';$('live-state').textContent=channelSubscribed?'متصل الآن':s==='CHANNEL_ERROR'?'تعذر الاتصال':s==='TIMED_OUT'?'انتهت مهلة الاتصال':'جارٍ الاتصال';});
}
async function sendMessage(){
 const conversationId=active?.id||null,groupId=activeGroup?.id||null,senderId=user?.id,sendEpoch=sessionEpoch;
 if(!senderId||(!conversationId&&!groupId)||sendingMessage)return;
 const body=$('message-body').value.trim(),file=$('attachment').files[0];
 if(!body&&!file)return;
 const button=$('send');
 sendingMessage=true;syncComposerState();status('');
 let uploadedPath=null;
 const sameSession=()=>sessionEpoch===sendEpoch&&user?.id===senderId;
 const sameThread=()=>sameSession()&&(active?.id??null)===conversationId&&(activeGroup?.id??null)===groupId;
 try{
  let meta={};
  if(file){
   const extension=(file.name||'').split('.').pop().toLowerCase();
   const fileTypes={
    jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',
    pdf:'application/pdf',
    doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    odt:'application/vnd.oasis.opendocument.text',ods:'application/vnd.oasis.opendocument.spreadsheet',odp:'application/vnd.oasis.opendocument.presentation',
    txt:'text/plain',csv:'text/csv',rtf:'application/rtf',zip:'application/zip'
   };
   const expectedMime=fileTypes[extension];
   if(!expectedMime)throw new Error('نوع الملف غير مدعوم. الأنواع المتاحة: الصور وPDF وWord وExcel وPowerPoint وOpenDocument وTXT وCSV وRTF وZIP.');
   if(file.type&&file.type!=='application/octet-stream'&&file.type!==expectedMime&&!(extension==='csv'&&file.type==='application/vnd.ms-excel'))throw new Error('امتداد الملف ونوعه لا يتطابقان. اختر الملف الأصلي دون تغيير امتداده.');
   if(file.size<1||file.size>52428800)throw new Error('الحد الأقصى لحجم المرفق 50 ميغابايت (الخطة المجانية).');
   const clean=(file.name||'attachment').replace(/[\\/:*?"<>|]/g,'_').slice(0,100)||'attachment';
   const uploadMime=expectedMime;
   const ext=extension;
   uploadedPath=(groupId?'groups/'+groupId:conversationId)+'/'+senderId+'/'+crypto.randomUUID()+'.'+ext;
   if(!window.tus?.Upload)throw new Error('تعذر تحميل مكوّن الرفع المجزأ. حدّث الصفحة وحاول مجددًا.');
   const {data:sessionData,error:sessionError}=await db.auth.getSession();
   if(sessionError)throw sessionError;
   const accessToken=sessionData?.session?.access_token;
   if(!accessToken)throw new Error('انتهت جلسة الدخول. سجّل الدخول مجددًا قبل رفع الملف.');
   const projectRef=new URL(db.supabaseUrl).hostname.split('.')[0];
   await new Promise((resolve,reject)=>{
    const upload=new window.tus.Upload(file,{
     endpoint:'https://'+projectRef+'.storage.supabase.co/storage/v1/upload/resumable',
     retryDelays:[0,3000,5000,10000,20000],
     headers:{authorization:'Bearer '+accessToken,apikey:db.supabaseKey},
     uploadDataDuringCreation:true,
     removeFingerprintOnSuccess:true,
     chunkSize:6*1024*1024,
     metadata:{bucketName:'chat-attachments',objectName:uploadedPath,contentType:uploadMime,cacheControl:'3600'},
     onError:error=>reject(error),
     onProgress:(uploaded,total)=>status('جار رفع المرفق: '+Math.floor(uploaded/total*100)+'% ('+Math.ceil(uploaded/1048576)+' / '+Math.ceil(total/1048576)+' ميغابايت)'),
     onSuccess:()=>resolve()
    });
    upload.findPreviousUploads().then(previous=>{
     const expectedPrefix=(groupId?'groups/'+groupId:conversationId)+'/'+senderId+'/';
     const expectedSegments=groupId?4:3;
     const resumable=previous.find(item=>{
      const oldPath=item.metadata?.objectName;
      return item.metadata?.bucketName==='chat-attachments'
       &&typeof oldPath==='string'
       &&oldPath.startsWith(expectedPrefix)
       &&oldPath.split('/').length===expectedSegments;
     });
     if(resumable){
      uploadedPath=resumable.metadata.objectName;
      upload.resumeFromPreviousUpload(resumable);
     }
     upload.start();
    }).catch(reject);
   });
   meta={attachment_path:uploadedPath,attachment_name:clean,attachment_mime:uploadMime,attachment_size:file.size};
  }
  if(!sameSession())throw new Error('تغير الحساب قبل اكتمال الإرسال. لم تُرسل الرسالة؛ أعد المحاولة من الحساب الحالي.');
  if(!sameThread())throw new Error('تغيرت المحادثة قبل اكتمال الإرسال. أعد كتابة الرسالة داخل المحادثة الحالية.');
  const payload=groupId
   ?{group_id:groupId,sender_id:senderId,body:body||(file?'مرفق':''),...meta}
   :{conversation_id:conversationId,sender_id:senderId,body:body||(file?'مرفق':''),...meta};
  const result=groupId
   ?await db.from('chat_group_messages').insert(payload).select('id').single()
   :await db.from('chat_messages').insert(payload).select('id,conversation_id,sender_id,body,created_at,attachment_path,attachment_name,attachment_mime,attachment_size').single();
  if(result.error)throw result.error;
  uploadedPath=null;
  if(!sameSession())return;
  if(sameThread()){
   $('message-body').value='';$('attachment').value='';syncComposerState();handleComposerTyping();
   if(groupId)await loadGroupMessages();
   else{
    await loadMessages();
    if(channel&&active?.id===conversationId){
     const sent=await channel.send({type:'broadcast',event:'chat_message',payload:{message:result.data}});
     if(sent!=='ok')status('حُفظت الرسالة، لكن تعذر تحديث الطرف الآخر لحظياً.');
    }
   }
  }
  await loadConversations(sendEpoch);
  if(groupId)await loadGroups(false,sendEpoch);
 }catch(error){
  if(uploadedPath)await db.storage.from('chat-attachments').remove([uploadedPath]);
  if(sameSession())status(error.message||'تعذر إرسال الرسالة.');
 }finally{
  sendingMessage=false;
  if(sameSession())syncComposerState();
 }
}async function handleSession(u){const epoch=++sessionEpoch;user=u||null;threadLoadToken++;await stopChannel();if(epoch!==sessionEpoch)return;active=null;activeGroup=null;conversations=[];groups=[];currentMessageRows=[];availableContacts=[];contactsMode=false;hasOlderMessages=false;loadingOlderMessages=false;currentReadIds=new Set();messageSearch='';remoteTyping=false;$('message-body').value='';$('attachment').value='';syncComposerState();$('messages').innerHTML='<div class="empty">اختر محادثة من القائمة لعرض الرسائل.</div>';$('thread-title').textContent='اختر محادثة';$('thread-avatar').textContent='💬';$('thread-subtitle').textContent='الرسائل محمية بصلاحيات المؤسسة';$('live-state').textContent='غير متصل';showMobileThread(false);if(!u){$('login').classList.remove('hidden');$('messaging').classList.add('hidden');renderList();return;}$('login').classList.add('hidden');$('messaging').classList.remove('hidden');await loadConversations(epoch);if(epoch!==sessionEpoch||user?.id!==u.id)return;await loadGroups(false,epoch);if(epoch!==sessionEpoch||user?.id!==u.id)return;const params=new URLSearchParams(location.search),other=params.get('with'),school=params.get('school');if(other&&school&&other!==u.id){const one=[u.id,other].sort()[0],two=[u.id,other].sort()[1];const found=conversations.find(c=>c.school_id===school&&c.participant_one===one&&c.participant_two===two);if(found)await openConversation(found.id);else{const {data,error}=await db.from('chat_conversations').insert({school_id:school,participant_one:one,participant_two:two,created_by:u.id}).select('id').single();if(error)throw error;if(epoch!==sessionEpoch||user?.id!==u.id)return;await loadConversations(epoch);if(epoch!==sessionEpoch||user?.id!==u.id)return;if(data?.id)await openConversation(data.id);}}}
$('login-form').addEventListener('submit',async e=>{e.preventDefault();if(!db){$('login-status').textContent='خدمة تسجيل الدخول غير متاحة؛ تحقق من الاتصال ثم أعد تحميل الصفحة.';return;}const {data,error}=await db.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});if(error){$('login-status').textContent=error.message;return;}});
$('back-to-chats').addEventListener('click',()=>showMobileThread(false));
$('thread-search-toggle').addEventListener('click',()=>{const panel=$('message-search');panel.classList.toggle('open');if(panel.classList.contains('open'))$('message-search-input').focus();else{messageSearch='';$('message-search-input').value='';renderMessages(currentMessageRows);}});
$('message-search-input').addEventListener('input',e=>{messageSearch=String(e.target.value||'');renderMessages(currentMessageRows);});
$('new-chat').addEventListener('click',()=>loadContacts().catch(e=>status(e.message)));
$('back-to-conversations').addEventListener('click',()=>{contactsMode=false;searchTerm='';$('conversation-search').value='';renderList();});
$('sign-out').addEventListener('click',async()=>{if(!db)return;const button=$('sign-out');button.disabled=true;status('جارٍ إنهاء الجلسة بأمان...');try{const {error}=await db.auth.signOut();if(error)throw error;status('تم تسجيل الخروج.');}catch(e){status(e.message||'تعذر تسجيل الخروج.');}finally{button.disabled=false;}});
$('group-list').addEventListener('click',()=>loadGroups(true).then(()=>status(groups.length?'تم تحميل مجموعات الأقسام المتاحة.':'لا توجد مجموعات متاحة لهذا الحساب بعد.')).catch(e=>status(e.message)));
$('conversation-search').addEventListener('input',e=>{searchTerm=String(e.target.value||'').trim().toLowerCase();renderList();});
$('conversation-list').addEventListener('click',e=>{const contact=e.target.closest('[data-contact]');if(contact){startConversation(contact.dataset.contact,contact.dataset.school).catch(err=>status(err.message));return;}const group=e.target.closest('[data-group-id]');if(group){openGroup(group.dataset.groupId).catch(err=>status(err.message));return;}const b=e.target.closest('[data-id]');if(b)openConversation(b.dataset.id).catch(err=>status(err.message));});
$('message-form').addEventListener('submit',e=>{e.preventDefault();sendMessage();});$('attach').addEventListener('click',()=>$('attachment').click());$('attachment').addEventListener('change',()=>{const f=$('attachment').files[0];if(f)status('المرفق المحدد: '+f.name+' · '+Math.ceil(f.size/1024)+' KB');syncComposerState();});$('attachment-preview').addEventListener('click',e=>{if(e.target.closest('#remove-attachment')){$('attachment').value='';syncComposerState();status('تمت إزالة المرفق.');}});$('message-body').addEventListener('input',()=>{handleComposerTyping();syncComposerState();});
$('messages').addEventListener('click',e=>{if(e.target.closest('#load-older-messages'))loadOlderMessages();});
$('message-body').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('message-form').requestSubmit($('send'));}});
window.addEventListener('beforeunload',()=>{if(channel)db.removeChannel(channel);});
if(new URLSearchParams(location.search).has('embedded'))document.body.classList.add('embedded');
if(db)db.auth.onAuthStateChange((event,session)=>{if(event==='INITIAL_SESSION'||event==='SIGNED_IN'||event==='SIGNED_OUT'){Promise.resolve().then(()=>handleSession(session?.user||null)).catch(e=>{$('messaging').classList.add('hidden');$('login').classList.remove('hidden');$('login-status').textContent='تعذر استعادة الجلسة: '+(e.message||'خطأ غير معروف');});}});else{$('login').classList.remove('hidden');$('login-status').textContent='تعذر الاتصال بقاعدة البيانات.';}
})();
