(()=>{'use strict';
const $=id=>document.getElementById(id),db=window.supabaseClient;
const ROLES=['school_owner','school_admin','finance_manager'];
let user=null,schools=[],schoolId=null,role=null,entries=[],summaryData=null,offset=0,hasMore=false,busy=false,requestVersion=0;
const lang=()=>window.GOSVTLanguage?.get?.()||document.documentElement.lang||'ar';
const tr=(ar,fr,en)=>lang()==='fr'?fr:lang()==='en'?en:ar;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const say=(message,success=false)=>{$('finance-message').textContent=message||'';$('finance-message').classList.toggle('success',success);};
const money=v=>new Intl.NumberFormat(lang()==='fr'?'fr-FR':lang()==='en'?'en-US':'ar-MA',{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(v||0));
const localDate=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);};
const roleName=r=>({school_owner:tr('مالك المؤسسة','Propriétaire','School owner'),school_admin:tr('مدير المؤسسة','Administrateur','School administrator'),finance_manager:tr('المسؤول المالي','Responsable financier','Finance manager')})[r]||r;
const typeName=t=>t==='income'?tr('مداخيل','Recette','Income'):tr('مصاريف','Dépense','Expense');
const paymentName=p=>({cash:tr('نقداً','Espèces','Cash'),bank_transfer:tr('تحويل بنكي','Virement','Bank transfer'),card:tr('بطاقة','Carte','Card'),cheque:tr('شيك','Chèque','Cheque'),other:tr('أخرى','Autre','Other')})[p]||p;
function setBusy(value){busy=value;$('save-entry').disabled=value;$('apply-filters').disabled=value;$('school-select').disabled=value;}
function selectedSchool(){return schools.find(s=>s.id===schoolId);}
async function loadSchools(){
 const {data,error}=await db.from('school_memberships').select('school_id,role,status').eq('user_id',user.id).eq('status','active').in('role',ROLES);
 if(error)throw error;
 const memberships=data||[],ids=[...new Set(memberships.map(m=>m.school_id))];
 if(!ids.length)return [];
 const {data:rows,error:schoolError}=await db.from('virtual_schools').select('id,name,status').in('id',ids).eq('status','active').order('name');
 if(schoolError)throw schoolError;
 const roleBySchool=new Map(memberships.map(m=>[m.school_id,m.role]));
 return (rows||[]).map(s=>({...s,membershipRole:roleBySchool.get(s.id)}));
}
function renderSchools(){
 $('school-select').innerHTML=schools.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join('');
 $('school-select').value=schoolId||'';
 const s=selectedSchool();role=s?.membershipRole||null;
 $('finance-role').textContent=roleName(role);
}
function filters(){
 const from=$('filter-from').value||null,to=$('filter-to').value||null;
 if(from&&to&&from>to)throw new Error(tr('تاريخ البداية يجب ألا يتجاوز تاريخ النهاية.','La date de début doit précéder la date de fin.','The start date must not be after the end date.'));
 return {p_school_id:schoolId,p_from:from,p_to:to};
}
function renderSummary(){
 $('total-income').textContent=money(summaryData?.income);
 $('total-expenses').textContent=money(summaryData?.expenses);
 $('total-balance').textContent=money(summaryData?.balance);
 $('entry-count').textContent=String(summaryData?.entries_count??0);
}
async function loadSummary(token){
 const f=filters();
 const {data,error}=await db.rpc('gosvt_school_finance_summary',f);
 if(error)throw error;if(token!==requestVersion)return;
 summaryData=data||{};
 renderSummary();
}
function renderEntries(){
 if(!entries.length){$('entry-list').innerHTML='<div class="empty">'+tr('لا توجد عمليات مطابقة للفترة المحددة.','Aucune opération pour la période choisie.','No transactions match this period.')+'</div>';return;}
 $('entry-list').innerHTML=entries.map(e=>{
  const date=e.entry_date?new Date(e.entry_date+'T12:00:00').toLocaleDateString(lang()==='fr'?'fr-FR':lang()==='en'?'en-GB':'ar-MA'):'';
  const status=e.status==='voided'?'<span class="voided">'+tr('ملغاة','Annulée','Voided')+'</span>':'';
  const canVoid=['school_owner','school_admin'].includes(role)&&e.status==='recorded';
  return '<article class="entry"><div class="entry-main"><strong>'+esc(e.category)+' · '+esc(typeName(e.entry_type))+'</strong><small>'+esc(date)+' · '+esc(paymentName(e.payment_method))+(e.reference?' · '+esc(e.reference):'')+'</small>'+(e.description?'<small>'+esc(e.description)+'</small>':'')+'</div><div class="entry-side"><span class="amount '+(e.entry_type==='expense'?'expense':'')+'">'+(e.entry_type==='expense'?'−':'+')+money(e.amount)+' MAD</span>'+status+'</div>'+(canVoid?'<div class="entry-actions"><button type="button" class="void-action" data-void-id="'+esc(e.id)+'">'+tr('إلغاء القيد','Annuler l’écriture','Void entry')+'</button></div>':'')+'</article>';
 }).join('');
}
async function loadEntries(token,append=false){
 const f=filters(),nextOffset=append?offset:0;
 const {data,error}=await db.rpc('gosvt_school_finance_list_entries',{...f,p_type:$('filter-type').value||null,p_limit:50,p_offset:nextOffset});
 if(error)throw error;if(token!==requestVersion)return;
 const rows=Array.isArray(data)?data:[];
 entries=append?entries.concat(rows):rows;offset=entries.length;hasMore=rows.length===50;
 renderEntries();$('load-more').classList.toggle('hidden',!hasMore);
 $('list-status').textContent=tr('تم عرض '+entries.length+' عملية','Opérations affichées : '+entries.length,'Showing '+entries.length+' entries');
}
async function refresh(append=false){
 if(!schoolId)return;
 const token=++requestVersion;
 try{setBusy(true);if(!append)entries=[];await loadSummary(token);await loadEntries(token,append);say('',true);}
 catch(error){if(token===requestVersion)say(error.message||tr('تعذر تحميل السجل المالي.','Impossible de charger le registre financier.','Could not load the finance ledger.'));}
 finally{if(token===requestVersion)setBusy(false);}
}
async function createEntry(event){
 event.preventDefault();if(busy)return;
 const amount=Number($('entry-amount').value);
 if(!Number.isFinite(amount)||amount<=0){say(tr('يرجى إدخال مبلغ صحيح.','Saisissez un montant valide.','Enter a valid amount.'));return;}
 const args={p_school_id:schoolId,p_type:$('entry-type').value,p_category:$('entry-category').value.trim(),p_amount:amount,p_payment_method:$('entry-payment').value,p_entry_date:$('entry-date').value,p_description:$('entry-description').value.trim(),p_reference:$('entry-reference').value.trim()||null};
 try{
  setBusy(true);$('save-entry').textContent=tr('جارٍ الحفظ...','Enregistrement...','Saving...');
  const {error}=await db.rpc('gosvt_school_finance_create_entry',args);if(error)throw error;
  $('entry-form').reset();$('entry-date').value=localDate();
  say(tr('تم تسجيل العملية بنجاح.','Opération enregistrée.','Transaction recorded successfully.'),true);
  await refresh();
 }catch(error){say(error.message||tr('تعذر تسجيل العملية.','Impossible d’enregistrer l’opération.','Could not save the transaction.'));}
 finally{$('save-entry').textContent=tr('حفظ العملية','Enregistrer','Save transaction');setBusy(false);}
}
async function voidEntry(id){
 if(!['school_owner','school_admin'].includes(role))return;
 const reason=await window.GOSVTAuditDialog.open({
  title:tr('إلغاء القيد المالي','Annuler l’écriture financière','Void financial entry'),
  message:tr('سيُلغى القيد مع الاحتفاظ بسجله التدقيقي. متابعة؟','L’écriture sera annulée et conservée dans l’audit. Continuer ?','This entry will be voided and retained in the audit trail. Continue?'),
  label:tr('اذكر سبب إلغاء هذا القيد (8 أحرف على الأقل):','Indiquez le motif (8 caractères minimum) :','Enter a reason for voiding this entry (at least 8 characters):'),
  confirmLabel:tr('إلغاء القيد','Annuler l’écriture','Void entry'),
  cancelLabel:tr('رجوع','Retour','Go back'),
  minLength:8,
  maxLength:500,
  errorMessage:tr('سبب الإلغاء قصير جداً.','Le motif est trop court.','The reason is too short.')
 });
 if(reason===null)return;
 const cleanReason=reason.trim();
 if(cleanReason.length<8||cleanReason.length>500){say(tr('سبب الإلغاء قصير جداً.','Le motif est trop court.','The reason is too short.'));return;}
 try{setBusy(true);const {error}=await db.rpc('gosvt_school_finance_void_entry',{p_school_id:schoolId,p_entry_id:id,p_reason:cleanReason});if(error)throw error;say(tr('تم إلغاء القيد مع حفظ أثره التدقيقي.','Écriture annulée et audit conservé.','Entry voided; audit trail retained.'),true);await refresh();}
 catch(error){say(error.message||tr('تعذر إلغاء القيد.','Impossible d’annuler cette écriture.','Could not void this entry.'));}
 finally{setBusy(false);}
}
function csvCell(value){let s=String(value??'');if(/^[\s\uFEFF]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
async function exportCsv(){
 if(!schoolId||busy)return;
 const token=requestVersion,button=$('export-csv');
 try{
  button.disabled=true;button.textContent=tr('جارٍ تجهيز الملف...','Préparation du fichier...','Preparing export...');
  const f=filters(),all=[];let page=0,rows=[];
  do{
   const {data,error}=await db.rpc('gosvt_school_finance_list_entries',{...f,p_type:$('filter-type').value||null,p_limit:100,p_offset:page*100});
   if(error)throw error;
   if(token!==requestVersion)throw new Error(tr('تغير الحساب أو المؤسسة أثناء التصدير.','Le compte ou l’établissement a changé pendant l’export.','The account or school changed during export.'));
   rows=Array.isArray(data)?data:[];all.push(...rows);page++;
  }while(rows.length===100);
  if(!all.length){say(tr('لا توجد بيانات لتصديرها.','Aucune donnée à exporter.','There is no data to export.'));return;}
  const header=['Date','Type','Category','Amount_MAD','Payment_method','Reference','Description','Status'];
  const dataRows=all.map(e=>[e.entry_date,e.entry_type,e.category,e.amount,e.payment_method,e.reference,e.description,e.status]);
  const csv='\uFEFF'+[header,...dataRows].map(row=>row.map(csvCell).join(',')).join('\r\n');
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='school-finance-'+(schoolId||'ledger')+'.csv';document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
  say(tr('تم تصدير '+all.length+' عملية.','Export de '+all.length+' opérations.','Exported '+all.length+' transactions.'),true);
 }catch(error){say(error.message||tr('تعذر تصدير السجل المالي.','Impossible d’exporter le registre.','Could not export the ledger.'));}
 finally{button.disabled=false;button.textContent=tr('تصدير CSV','Exporter CSV','Export CSV');}
}
async function boot(){
 if(!db?.auth){say(tr('خدمة الدخول غير متاحة حالياً.','Service d’authentification indisponible.','Authentication service is unavailable.'));return;}
 const {data,error}=await db.auth.getUser();if(error||!data?.user){say(tr('يرجى تسجيل الدخول من التطبيق أولاً.','Connectez-vous d’abord à l’application.','Please sign in through the app first.'));$('finance-denied').classList.remove('hidden');return;}
 user=data.user;$('finance-user').textContent=user.email||tr('حساب المؤسسة','Compte établissement','School account');
 try{
  schools=await loadSchools();
  if(!schools.length){$('finance-denied').classList.remove('hidden');say(tr('لا يوجد حساب بدور مالي نشط في أي مؤسسة.','Aucun rôle financier actif dans un établissement.','No active finance role was found for this account.'));return;}
  schoolId=schools[0].id;renderSchools();$('finance-workspace').classList.remove('hidden');await refresh();
 }catch(error){say(error.message||tr('تعذر التحقق من صلاحيات المؤسسة.','Impossible de vérifier les autorisations.','Could not verify school permissions.'));}
}
document.addEventListener('gosvt:languagechange',()=>{
 renderSchools();
 renderSummary();
 renderEntries();
 if(schools.length)$('list-status').textContent=tr('تم عرض '+entries.length+' عملية','Opérations affichées : '+entries.length,'Showing '+entries.length+' entries');
});
$('entry-date').value=localDate();
$('entry-form').addEventListener('submit',createEntry);
$('apply-filters').addEventListener('click',()=>refresh());
$('school-select').addEventListener('change',async e=>{schoolId=e.target.value;renderSchools();await refresh();});
$('load-more').addEventListener('click',()=>refresh(true));
$('entry-list').addEventListener('click',e=>{const button=e.target.closest('[data-void-id]');if(button)voidEntry(button.dataset.voidId);});
$('export-csv').addEventListener('click',exportCsv);
$('finance-signout').addEventListener('click',async()=>{await db.auth.signOut();window.location.href='/mobile-app.html';});
db.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||(session?.user?.id&&user&&session.user.id!==user.id)){requestVersion++;window.location.href='/mobile-app.html';}});
boot();
})();