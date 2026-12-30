(()=>{'use strict';
const $=id=>document.getElementById(id),db=window.supabaseClient;
const ADMIN_ROLES=['school_owner','school_admin','academic_director','coordinator','finance_manager'];
let user=null,schools=[],selectedSchool=null,directoryOffset=0,platformManagerMode=false,platformWorkspace=null,classOpsAllStudents=[];
const lang=()=>window.GOSVTLanguage?.get?.()||document.documentElement.lang||'ar';
const tr=(ar,fr,en)=>lang()==='fr'?fr:lang()==='en'?en:ar;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const say=(m,error=true)=>{$('page-message').textContent=m||'';$('page-message').style.color=error?'#9b3440':'#24714d';};
function show(id){$(id).classList.remove('hidden');}
function hide(id){$(id).classList.add('hidden');}
async function loadMemberships(){
 platformManagerMode=false;platformWorkspace=null;
 const permissionResult=await db.rpc('gosvt_platform_my_permissions');
 if(!permissionResult.error&&Array.isArray(permissionResult.data)&&permissionResult.data.includes('schools.manage')){
  platformManagerMode=true;
  const {data:rows,error}=await db.rpc('gosvt_platform_list_schools',{p_search:null,p_limit:100,p_offset:0});
  if(error)throw error;
  return (rows||[]).map(x=>({
   id:x.school_id,name:x.school_name,slug:x.school_slug,status:x.school_status,
   timezone:'Africa/Casablanca',membershipRole:'platform_manager'
  }));
 }
 const {data,error}=await db.from('school_memberships').select('school_id,role,status').eq('user_id',user.id).eq('status','active').in('role',ADMIN_ROLES);
 if(error)throw error;
 const memberships=data||[];
 const ids=[...new Set(memberships.map(x=>x.school_id))];
 if(!ids.length)return [];
 const {data:rows,error:schoolError}=await db.from('virtual_schools').select('id,name,slug,status,timezone').in('id',ids).order('name');
 if(schoolError)throw schoolError;
 const roleMap=new Map(memberships.map(x=>[x.school_id,x.role]));
 return (rows||[]).map(x=>({...x,membershipRole:roleMap.get(x.id)}));
}
function renderSchoolOptions(){
 $('school-select').innerHTML=schools.map(s=>{
  const role=s.membershipRole==='platform_manager'?tr('مدير المنصة المفوض','Gestionnaire délégué de la plateforme','Delegated platform manager'):s.membershipRole;
  return '<option value="'+esc(s.id)+'">'+esc(s.name)+' · '+esc(role)+'</option>';
 }).join('');
 if(selectedSchool)$('school-select').value=selectedSchool;
}
async function loadPlatformWorkspace(){
 const {data,error}=await db.rpc('gosvt_platform_school_class_workspace',{p_school_id:selectedSchool});
 if(error)throw error;
 if(!data||!data.school)throw new Error(tr('تعذر تحميل بيانات المؤسسة المحددة.','Impossible de charger les données de l’établissement.','Could not load the selected institution workspace.'));
 platformWorkspace=data;
 schools=schools.map(x=>x.id===selectedSchool?{...x,...data.school,membershipRole:'platform_manager'}:x);
 return data;
}
async function count(table,schoolId,extra={}){
 let q=db.from(table).select('id',{count:'exact',head:true}).eq('school_id',schoolId);
 for(const [key,value] of Object.entries(extra))q=q.eq(key,value);
 const {count,error}=await q;if(error)throw error;return count||0;
}
async function loadOverview(){
 const school=schools.find(x=>x.id===selectedSchool);if(!school)throw new Error(tr('لم يتم العثور على المؤسسة المحددة.','Établissement sélectionné introuvable.','Selected school was not found.'));
 if(platformManagerMode){
  const workspace=await loadPlatformWorkspace(),s=workspace.school||{},counts=workspace.counts||{},y=workspace.current_year;
  $('school-name').textContent=s.name||school.name;
  $('school-meta').textContent=(s.slug||school.slug)+' · '+(s.timezone||school.timezone)+' · '+tr('دورك: مدير المنصة المفوض','Rôle : gestionnaire délégué','Role: delegated platform manager');
  $('school-status').textContent=s.status||school.status;
  $('school-status').style.background=(s.status||school.status)==='active'?'#e6f8ef':'#fff1df';
  $('school-status').style.color=(s.status||school.status)==='active'?'#08794f':'#9a5b12';
  $('stat-members').textContent=counts.members||0;$('stat-students').textContent=counts.students||0;$('stat-teachers').textContent=counts.teachers||0;$('stat-classes').textContent=counts.classes||0;
  $('year-content').innerHTML=y?'<strong>'+esc(y.name)+'</strong><div>'+esc(y.starts_on)+' — '+esc(y.ends_on)+'</div>':'<span class="muted">'+tr('لا توجد سنة دراسية معتمدة حالياً.','Aucune année scolaire en cours.','No current academic year is set.')+'</span>';
  const departments=workspace.departments||[],classes=workspace.classes||[];
  $('structure-content').innerHTML=departments.length?departments.map(d=>'<div class="list-item"><strong>'+esc(d.name)+'</strong><small>'+esc(d.slug||'')+'</small></div>').join(''):'<span class="muted">'+tr('لم تُسجل بنيات تربوية بعد.','Aucune structure pédagogique enregistrée.','No academic structures registered yet.')+'</span>';
  $('classes-list').innerHTML=classes.length?classes.slice(0,30).map(c=>'<div class="list-item"><div><strong>'+esc(c.name)+'</strong><small>'+esc(c.code)+' · '+esc(c.study_level)+(c.study_track?' · '+esc(c.study_track):'')+'</small></div><small>'+esc(c.status)+'</small></div>').join(''):'<p class="muted">'+tr('لا توجد أقسام مسجلة بعد.','Aucune classe enregistrée.','No classes registered yet.')+'</p>';
  return;
 }
 $('school-name').textContent=school.name;$('school-meta').textContent=school.slug+' · '+school.timezone+' · '+tr('دورك: ','Votre rôle : ','Your role: ')+school.membershipRole;
 $('school-status').textContent=school.status;$('school-status').style.background=school.status==='active'?'#e6f8ef':'#fff1df';$('school-status').style.color=school.status==='active'?'#08794f':'#9a5b12';
 const [members,students,teachers,classes,years,departments,currentYear,classRows]=await Promise.all([
 count('school_memberships',school.id,{status:'active'}),count('school_memberships',school.id,{status:'active',role:'student'}),count('school_memberships',school.id,{status:'active',role:'teacher'}),count('school_classes',school.id,{status:'active'}),db.from('school_academic_years').select('id,name,starts_on,ends_on,status').eq('school_id',school.id).order('starts_on',{ascending:false}),db.from('school_departments').select('id,name,slug').eq('school_id',school.id).order('name'),db.from('school_academic_years').select('name,starts_on,ends_on').eq('school_id',school.id).eq('status','current').maybeSingle(),db.from('school_classes').select('id,name,code,study_level,study_track,status').eq('school_id',school.id).order('name').limit(30)
 ]);
 for(const r of [years,departments,currentYear,classRows])if(r.error)throw r.error;
 $('stat-members').textContent=members;$('stat-students').textContent=students;$('stat-teachers').textContent=teachers;$('stat-classes').textContent=classes;
 const y=currentYear.data;
 $('year-content').innerHTML=y?'<strong>'+esc(y.name)+'</strong><div>'+esc(y.starts_on)+' — '+esc(y.ends_on)+'</div>':'<span class="muted">'+tr('لا توجد سنة دراسية معتمدة حالياً.','Aucune année scolaire en cours.','No current academic year is set.')+'</span>';
 $('structure-content').innerHTML=departments.data.length?departments.data.map(d=>'<div class="list-item"><strong>'+esc(d.name)+'</strong><small>'+esc(d.slug)+'</small></div>').join(''):'<span class="muted">'+tr('لم تُسجل بنيات تربوية بعد.','Aucune structure pédagogique enregistrée.','No academic structures registered yet.')+'</span>';
 $('classes-list').innerHTML=classRows.data.length?classRows.data.map(c=>'<div class="list-item"><div><strong>'+esc(c.name)+'</strong><small>'+esc(c.code)+' · '+esc(c.study_level)+(c.study_track?' · '+esc(c.study_track):'')+'</small></div><small>'+esc(c.status)+'</small></div>').join(''):'<p class="muted">'+tr('لا توجد أقسام مسجلة بعد.','Aucune classe enregistrée.','No classes registered yet.')+'</p>';
}

const DIRECTORY_ROLES=['school_owner','school_admin','academic_director','coordinator'];
const roleLabel=role=>({student:tr('تلميذ','Élève','Student'),teacher:tr('أستاذ','Enseignant','Teacher')})[role]||role;
const statusLabel=status=>({active:tr('نشط','Actif','Active'),invited:tr('مدعو','Invité','Invited'),suspended:tr('موقوف','Suspendu','Suspended')})[status]||status;
async function loadDirectory(){
 const school=schools.find(x=>x.id===selectedSchool);
 const allowed=school&&DIRECTORY_ROLES.includes(school.membershipRole);
 hide('directory-denied');hide('directory-controls');hide('directory-pagination');
 $('directory-list').innerHTML='';
 if(!allowed){show('directory-denied');$('directory-status').textContent='';return;}
 show('directory-controls');show('directory-pagination');
 $('directory-status').textContent=tr('جارٍ تحميل دليل الأعضاء...','Chargement de l’annuaire...','Loading member directory...');
 const {data,error}=await db.rpc('gosvt_school_admin_list_members',{
  p_school_id:selectedSchool,
  p_role:$('directory-role').value||'all',
  p_search:$('directory-search').value.trim()||null,
  p_limit:100,
  p_offset:directoryOffset
 });
 if(error)throw error;
 const rows=Array.isArray(data)?data:[];
 $('directory-list').innerHTML=rows.map(row=>{
  const classes=Array.isArray(row.class_names)?row.class_names.filter(Boolean):[];
  const joined=row.joined_at?new Date(row.joined_at).toLocaleDateString(lang()==='fr'?'fr-FR':lang()==='en'?'en-GB':'ar-MA'):'';
  const actorRole=school.membershipRole;
  const canManage=['school_owner','school_admin'].includes(actorRole)&&row.member_role!=='school_owner'&&['active','suspended'].includes(row.membership_status);
  const actionLabel=row.membership_status==='suspended'?tr('إعادة التفعيل','Réactiver','Reactivate'):tr('تعليق العضوية','Suspendre','Suspend membership');
  const actionButton=canManage?'<button type="button" class="directory-action" data-member-action="'+(row.membership_status==='suspended'?'active':'suspended')+'" data-user-id="'+esc(row.user_id)+'" data-member-name="'+esc(row.display_name)+'">'+actionLabel+'</button>':'';
  return '<article class="directory-person"><div class="directory-avatar">'+(row.member_role==='teacher'?'🧑‍🏫':'🎓')+'</div><div class="directory-person-main"><strong>'+esc(row.display_name)+'</strong><div class="directory-meta"><span>'+esc(roleLabel(row.member_role))+'</span><span>'+esc(statusLabel(row.membership_status))+'</span></div><small>'+esc(classes.length?classes.join('، '):tr('لا يوجد قسم مرتبط','Aucune classe associée','No linked class'))+'</small><small>'+esc(joined?tr('تاريخ الانضمام: ','Date d’adhésion : ','Joined: ')+joined:'')+'</small>'+actionButton+'</div></article>';
 }).join('');
 $('directory-status').textContent=rows.length?tr('النتائج ','Résultats ','Results ')+(directoryOffset+1)+'–'+(directoryOffset+rows.length):tr('لا توجد نتائج مطابقة.','Aucun résultat correspondant.','No matching results.');
 $('directory-prev').disabled=directoryOffset===0;
 $('directory-next').disabled=rows.length<100;
}


const INVITE_ROLES=['school_owner','school_admin'];
const invitationRoleLabel=role=>({school_admin:tr('مدير المؤسسة','Administrateur scolaire','School administrator'),academic_director:tr('مدير تربوي','Directeur pédagogique','Academic director'),finance_manager:tr('مسؤول مالي','Responsable financier','Finance manager'),coordinator:tr('منسق','Coordinateur','Coordinator'),teacher:tr('أستاذ','Enseignant','Teacher'),student:tr('تلميذ','Élève','Student'),guardian:tr('ولي أمر','Parent / tuteur','Guardian')})[role]||role;
const invitationStatusLabel=status=>({pending:tr('في انتظار القبول','En attente','Pending'),accepted:tr('مقبولة','Acceptée','Accepted'),revoked:tr('ملغاة','Révoquée','Revoked'),expired:tr('منتهية','Expirée','Expired')})[status]||status;
function invitationAccess(){
 const school=schools.find(x=>x.id===selectedSchool);
 return !!school&&INVITE_ROLES.includes(school.membershipRole)&&school.status==='active';
}
async function loadInvitations(){
 const allowed=invitationAccess();
 hide('invitation-denied');hide('invitation-form');
 $('invitation-list').innerHTML='';
 $('invitation-result').textContent='';
 if(!allowed){show('invitation-denied');return;}
 const school=schools.find(x=>x.id===selectedSchool);
 for(const option of $('invitation-role').options){option.hidden=school.membershipRole==='school_admin'&&!['teacher','student','guardian','coordinator'].includes(option.value);}
 if($('invitation-role').selectedOptions[0]?.hidden)$('invitation-role').value='teacher';
 show('invitation-form');
 const {data,error}=await db.rpc('gosvt_school_admin_list_invitations',{p_school_id:selectedSchool});
 if(error)throw error;
 const rows=Array.isArray(data)?data:[];
 $('invitation-list').innerHTML=rows.map(row=>{
  const expiry=new Date(row.expires_at).toLocaleString(lang()==='fr'?'fr-FR':lang()==='en'?'en-GB':'ar-MA');
  const revoke=row.status==='pending'?'<button type="button" class="directory-action" data-invitation-revoke="'+esc(row.id)+'">'+tr('إلغاء الدعوة','Révoquer','Revoke')+'</button>':'';
  return '<article class="list-item"><div><strong>'+esc(row.email)+'</strong><small>'+esc(invitationRoleLabel(row.role))+' · '+esc(invitationStatusLabel(row.status))+'</small><small>'+esc(tr('تنتهي: ','Expire : ','Expires: ')+expiry)+'</small></div>'+revoke+'</article>';
 }).join('');
 if(!rows.length)$('invitation-list').innerHTML='<p class="muted">'+tr('لا توجد دعوات مسجلة.','Aucune invitation enregistrée.','No invitations recorded.')+'</p>';
}
async function createInvitation(event){
 event.preventDefault();
 if(!invitationAccess()){say(tr('ليست لديك صلاحية إرسال الدعوات.','Vous ne pouvez pas envoyer d’invitations.','You cannot send invitations.'));return;}
 const email=$('invitation-email').value.trim().toLowerCase();
 const role=$('invitation-role').value;
 const button=$('invitation-submit');
 button.disabled=true;$('invitation-result').textContent=tr('جارٍ إنشاء الدعوة...','Création de l’invitation...','Creating invitation...');
 try{
  const {data,error}=await db.rpc('gosvt_school_admin_create_invitation',{p_school_id:selectedSchool,p_email:email,p_role:role});
  if(error)throw error;
  const link=location.origin+'/school-invite.html?token='+encodeURIComponent(data.token);
  $('invitation-result').textContent=tr('أنشئت الدعوة. انسخ الرابط وأرسله إلى البريد المحدد. لا يمكن استرجاع الرمز لاحقاً. ','Invitation créée. Copiez le lien et envoyez-le à l’adresse indiquée. Le code ne pourra plus être récupéré. ','Invitation created. Copy the link and send it to the specified email. The token cannot be retrieved again. ')+link;
  $('invitation-result').dataset.invitationUrl=link;
  const copy=document.createElement('button');copy.type='button';copy.className='directory-action';copy.textContent=tr('نسخ رابط الدعوة','Copier le lien','Copy invitation link');
  copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(link);copy.textContent=tr('تم النسخ','Copié','Copied');}catch(_){$('invitation-result').textContent=link;}});
  $('invitation-result').appendChild(document.createTextNode(' '));$('invitation-result').appendChild(copy);
  $('invitation-email').value='';
  await loadInvitations();
 }catch(err){$('invitation-result').textContent=err.message||tr('تعذر إنشاء الدعوة.','Impossible de créer l’invitation.','Could not create invitation.');}
 finally{button.disabled=false;}
}
async function revokeInvitation(id,button){
 if(button.disabled)return;
 if(!(await window.GOSVTAuditDialog.confirm({
  title:tr('إلغاء الدعوة','Révoquer l’invitation','Revoke invitation'),
  message:tr('هل تريد إلغاء هذه الدعوة؟','Révoquer cette invitation ?','Revoke this invitation?'),
  confirmLabel:tr('إلغاء الدعوة','Révoquer','Revoke'),
  cancelLabel:tr('رجوع','Retour','Go back')
 })))return;
 button.disabled=true;
 try{
  const {error}=await db.rpc('gosvt_school_admin_revoke_invitation',{p_invitation_id:id});
  if(error)throw error;
  await loadInvitations();
  $('invitation-result').textContent=tr('تم إلغاء الدعوة.','Invitation révoquée.','Invitation revoked.');
 }catch(err){button.disabled=false;$('invitation-result').textContent=err.message;}
}

const CLASS_MANAGER_ROLES=['school_owner','school_admin','academic_director'];
let classOpsStudents=[],classOpsClasses=[],classOpsTeachers=[],classOpsSubjects=[];
function classOpsSay(message){$('class-operations-status').textContent=message||'';}
function fillSelect(id,rows,labeler,emptyLabel){
 const el=$(id);el.innerHTML='';
 if(emptyLabel){const opt=document.createElement('option');opt.value='';opt.textContent=emptyLabel;el.appendChild(opt);}
 for(const row of rows){const opt=document.createElement('option');opt.value=row.id;opt.textContent=labeler(row);el.appendChild(opt);}
}
async function loadAllClassMembers(role){
 const rows=[];const pageSize=100;let offset=0;
 while(true){
  const {data,error}=await db.rpc('gosvt_school_admin_list_members',{p_school_id:selectedSchool,p_role:role,p_search:null,p_limit:pageSize,p_offset:offset});
  if(error)throw error;
  const page=data||[];rows.push(...page);
  if(page.length<pageSize)break;
  offset+=pageSize;
  if(offset>=5000)throw new Error(tr('يتجاوز عدد الأعضاء حد التحميل الآمن؛ يرجى استخدام البحث أو تضييق القائمة.','La liste dépasse la limite de chargement sécurisée.','Roster exceeds the safe loading limit; narrow the list before continuing.'));
 }
 return rows.filter(x=>x.membership_status==='active');
}
async function loadClassOperations(){
 const school=schools.find(x=>x.id===selectedSchool);
 const allowed=school&&(platformManagerMode||CLASS_MANAGER_ROLES.includes(school.membershipRole))&&school.status==='active';
 hide('class-operations-denied');hide('class-operations-forms');
 if(!allowed){show('class-operations-denied');return;}
 show('class-operations-forms');
 if(platformManagerMode){
  const workspace=await loadPlatformWorkspace();
  const years=(workspace.years||[]).filter(x=>x.status==='current'),departments=workspace.departments||[];
  const classes=(workspace.classes||[]).filter(x=>x.status==='active');
  const students=workspace.students||[],teachers=workspace.teachers||[],subjects=workspace.subjects||[];
  const assignments=workspace.assignments||[],enrollments=workspace.enrollments||[];
  const currentYearIds=new Set(years.map(x=>x.id));
  classOpsClasses=classes.filter(x=>currentYearIds.has(x.academic_year_id));
  const activeClassIds=new Set(classOpsClasses.map(x=>x.id));
  const enrolledStudentIds=new Set(enrollments.filter(x=>activeClassIds.has(x.class_id)).map(x=>x.student_id));
  classOpsAllStudents=students;
  classOpsStudents=students.filter(x=>!enrolledStudentIds.has(x.user_id));
  classOpsTeachers=teachers;classOpsSubjects=subjects;
  fillSelect('class-year',years,x=>x.name,tr('لا توجد سنة حالية','Aucune année en cours','No current academic year'));
  if(years.length)$('class-year').value=years[0].id;
  fillSelect('class-department',departments,x=>x.name,tr('دون قسم تنظيمي','No department','No department'));
  fillSelect('enroll-class',classOpsClasses,x=>x.name+' ('+x.code+')',tr('اختر القسم','Choisir une classe','Select class'));
  fillSelect('assign-class',classOpsClasses,x=>x.name+' ('+x.code+')',tr('اختر القسم','Choisir une classe','Select class'));
  fillSelect('withdraw-class',classOpsClasses,x=>x.name+' ('+x.code+')',tr('اختر القسم','Choisir une classe','Select class'));
  fillSelect('enroll-student',classOpsStudents,x=>x.display_name,tr('اختر التلميذ النشط','Choisir un élève actif','Select active student'));
  fillSelect('assign-teacher',classOpsTeachers,x=>x.display_name,tr('اختر الأستاذ النشط','Choisir un enseignant actif','Select active teacher'));
  fillSelect('assign-subject',classOpsSubjects,x=>x.name,tr('اختر المادة','Choisir une matière','Select subject'));
  refreshWithdrawStudents(enrollments);
  const classMap=new Map(classOpsClasses.map(x=>[x.id,x.name]));
  const teacherMap=new Map(classOpsTeachers.map(x=>[x.user_id,x.display_name]));
  const subjectMap=new Map(classOpsSubjects.map(x=>[x.id,x.name]));
  fillSelect('end-assignment',assignments,x=>(classMap.get(x.class_id)||tr('قسم','Classe','Class'))+' · '+(teacherMap.get(x.teacher_id)||tr('أستاذ','Enseignant','Teacher'))+' · '+(subjectMap.get(x.subject_id)||String(x.subject_id||'').slice(0,8)),tr('اختر الإسناد','Choisir une affectation','Select assignment'));
  const ready=years.length>0;
  $('create-class-form').querySelector('button[type=submit]').disabled=!ready;
  for(const id of ['enroll-student-form','assign-teacher-form','withdraw-student-form','end-assignment-form'])$(id).querySelector('button[type=submit]').disabled=!ready;
  if(!ready)classOpsSay(tr('يجب تحديد سنة دراسية حالية أولاً.','Définissez d’abord une année scolaire actuelle.','Set a current academic year first.'));
  return;
 }
 const [years,departments,classes,students,teachers,subjects,assignments]=await Promise.all([
  db.from('school_academic_years').select('id,name,status').eq('school_id',selectedSchool).eq('status','current').order('starts_on',{ascending:false}),
  db.from('school_departments').select('id,name').eq('school_id',selectedSchool).order('name'),
  db.from('school_classes').select('id,name,code,status,academic_year_id').eq('school_id',selectedSchool).eq('status','active').order('name'),
  loadAllClassMembers('student'),
  loadAllClassMembers('teacher'),
  db.from('tutoring_subjects').select('id,name').eq('is_active',true).order('name'),
  db.from('school_teacher_assignments').select('id,class_id,teacher_id,subject_id,weekly_hours,status').eq('school_id',selectedSchool).in('status',['active','paused'])
 ]);
 for(const r of [years,departments,classes,subjects,assignments])if(r.error)throw r.error;
 const currentYearIds=new Set((years.data||[]).map(x=>x.id));
 classOpsClasses=(classes.data||[]).filter(x=>currentYearIds.has(x.academic_year_id));
 let currentEnrollments=[];
 if(classOpsClasses.length){
  const {data,error}=await db.from('school_class_members').select('student_id').eq('school_id',selectedSchool).eq('status','active').in('class_id',classOpsClasses.map(x=>x.id));
  if(error)throw error;currentEnrollments=data||[];
 }
 const enrolledStudentIds=new Set(currentEnrollments.map(x=>x.student_id));
 classOpsAllStudents=students;
 classOpsStudents=students.filter(x=>!enrolledStudentIds.has(x.user_id));
 classOpsTeachers=teachers;classOpsSubjects=subjects.data||[];
 fillSelect('class-year',years.data||[],x=>x.name,tr('لا توجد سنة حالية','Aucune année en cours','No current academic year'));
 if((years.data||[]).length)$('class-year').value=years.data[0].id;
 fillSelect('class-department',departments.data||[],x=>x.name,tr('دون قسم تنظيمي','No department','No department'));
 fillSelect('enroll-class',classOpsClasses,x=>x.name+' ('+x.code+')',tr('اختر القسم','Choisir une classe','Select class'));
 fillSelect('assign-class',classOpsClasses,x=>x.name+' ('+x.code+')',tr('اختر القسم','Choisir une classe','Select class'));
 fillSelect('withdraw-class',classOpsClasses,x=>x.name+' ('+x.code+')',tr('اختر القسم','Choisir une classe','Select class'));
 fillSelect('enroll-student',classOpsStudents,x=>x.display_name,tr('اختر التلميذ النشط','Choisir un élève actif','Select active student'));
 fillSelect('assign-teacher',classOpsTeachers,x=>x.display_name,tr('اختر الأستاذ النشط','Choisir un enseignant actif','Select active teacher'));
 fillSelect('assign-subject',classOpsSubjects,x=>x.name,tr('اختر المادة','Choisir une matière','Select subject'));
 let initialEnrollments=[];
 if($('withdraw-class').value){
  const {data,error}=await db.from('school_class_members').select('class_id,student_id').eq('school_id',selectedSchool).eq('class_id',$('withdraw-class').value).eq('status','active');
  if(error)throw error;initialEnrollments=data||[];
 }
 refreshWithdrawStudents(initialEnrollments);
 const classMap=new Map(classOpsClasses.map(x=>[x.id,x.name]));
 const teacherMap=new Map(classOpsTeachers.map(x=>[x.user_id,x.display_name]));
 const subjectMap=new Map(classOpsSubjects.map(x=>[x.id,x.name]));
 fillSelect('end-assignment',assignments.data||[],x=>(classMap.get(x.class_id)||tr('قسم','Classe','Class'))+' · '+(teacherMap.get(x.teacher_id)||tr('أستاذ','Enseignant','Teacher'))+' · '+(subjectMap.get(x.subject_id)||String(x.subject_id||'').slice(0,8)),tr('اختر الإسناد','Choisir une affectation','Select assignment'));
 const ready=(years.data||[]).length>0;
 $('create-class-form').querySelector('button[type=submit]').disabled=!ready;
 for(const id of ['enroll-student-form','assign-teacher-form','withdraw-student-form','end-assignment-form'])$(''+id).querySelector('button[type=submit]').disabled=!ready;
 if(!ready)classOpsSay(tr('يجب تحديد سنة دراسية حالية أولاً.','Définissez d’abord une année scolaire actuelle.','Set a current academic year first.'));
}
function refreshWithdrawStudents(enrollments=[]){
 const selected=$('withdraw-class').value;
 const enrolledIds=new Set(enrollments.filter(x=>x.class_id===selected).map(x=>x.student_id));
 const eligible=classOpsAllStudents.filter(x=>enrolledIds.has(x.user_id));
 fillSelect('withdraw-student',eligible,x=>x.display_name,tr('اختر التلميذ المسجل','Choisir un élève inscrit','Select enrolled student'));
}
async function submitWithdrawal(event){
 event.preventDefault();
 const studentLabel=$('withdraw-student').selectedOptions?.[0]?.textContent||'';
 if(!(await window.GOSVTAuditDialog.confirm({
  title:tr('سحب تلميذ من قسم','Retirer un élève d’une classe','Withdraw student from class'),
  message:tr('تأكيد سحب التلميذ من هذا القسم؟ ','Confirmer le retrait de cet élève de la classe ? ','Confirm withdrawing this student from the class? ')+studentLabel,
  confirmLabel:tr('تأكيد السحب','Confirmer le retrait','Withdraw'),
  cancelLabel:tr('رجوع','Retour','Go back')
 })))return;
 const button=$('withdraw-student-form').querySelector('button[type=submit]');button.disabled=true;
 try{
  const {error}=await db.rpc('gosvt_school_admin_withdraw_student',{p_school_id:selectedSchool,p_class_id:$('withdraw-class').value,p_student_id:$('withdraw-student').value,p_reason:$('withdraw-reason').value.trim()});
  if(error)throw error;
  $('withdraw-reason').value='';classOpsSay(tr('تم سحب التلميذ وتوثيق العملية.','Élève retiré et opération journalisée.','Student withdrawn and action audited.'));
  await loadOverview();await loadDirectory();await loadClassOperations();
 }catch(err){classOpsSay(err.message||tr('تعذر سحب التلميذ.','Impossible de retirer l’élève.','Could not withdraw student.'));}
 finally{button.disabled=false;}
}
async function submitEndAssignment(event){
 event.preventDefault();
 const assignmentLabel=$('end-assignment').selectedOptions?.[0]?.textContent||'';
 if(!(await window.GOSVTAuditDialog.confirm({
  title:tr('إنهاء إسناد أستاذ','Terminer une affectation','End teacher assignment'),
  message:tr('تأكيد إنهاء الإسناد التالي؟ ','Confirmer la fin de cette affectation ? ','Confirm ending this assignment? ')+assignmentLabel,
  confirmLabel:tr('إنهاء الإسناد','Terminer','End assignment'),
  cancelLabel:tr('رجوع','Retour','Go back')
 })))return;
 const button=$('end-assignment-form').querySelector('button[type=submit]');button.disabled=true;
 try{
  const {error}=await db.rpc('gosvt_school_admin_end_teacher_assignment',{p_school_id:selectedSchool,p_assignment_id:$('end-assignment').value,p_reason:$('end-assignment-reason').value.trim()});
  if(error)throw error;
  $('end-assignment-reason').value='';classOpsSay(tr('تم إنهاء الإسناد وتوثيق العملية.','Affectation terminée et opération journalisée.','Assignment ended and action audited.'));
  await loadClassOperations();
 }catch(err){classOpsSay(err.message||tr('تعذر إنهاء الإسناد.','Impossible de terminer l’affectation.','Could not end assignment.'));}
 finally{button.disabled=false;}
}
async function submitCreateClass(event){
 event.preventDefault();
 const button=$('create-class-form').querySelector('button[type=submit]');button.disabled=true;
 try{
  const level=$('class-level').value,track=$('class-track').value;
  if(track&& !({TC:['TCS','TCL'], '1BAC':['1BACSE','1BACSM','1BACL'],'2BAC':['2BACSVT','2BACSP','2BACSM']}[level]||[]).includes(track))throw new Error(tr('المسلك لا يطابق المستوى المحدد.','La filière ne correspond pas au niveau.','The track does not match the selected level.'));
  const {data,error}=await db.rpc('gosvt_school_admin_create_class',{p_school_id:selectedSchool,p_academic_year_id:$('class-year').value,p_name:$('class-name').value.trim(),p_code:$('class-code').value.trim(),p_study_level:level,p_study_track:track||null,p_capacity:Number($('class-capacity').value),p_department_id:$('class-department').value||null});
  if(error)throw error;
  $('create-class-form').reset();$('class-capacity').value='30';
  classOpsSay(tr('تم إنشاء القسم بنجاح.','Classe créée.','Class created successfully.'));
  await loadOverview();await loadClassOperations();
 }catch(err){classOpsSay(err.message||tr('تعذر إنشاء القسم.','Impossible de créer la classe.','Could not create class.'));}
 finally{button.disabled=false;}
}
async function submitEnrollment(event){
 event.preventDefault();const button=$('#enroll-student-form').querySelector('button[type=submit]');button.disabled=true;
 try{
  const {error}=await db.rpc('gosvt_school_admin_enroll_student',{p_school_id:selectedSchool,p_class_id:$('enroll-class').value,p_student_id:$('enroll-student').value});
  if(error)throw error;
  classOpsSay(tr('تم تسجيل التلميذ في القسم.','Élève inscrit dans la classe.','Student enrolled in class.'));
  await loadOverview();await loadDirectory();await loadClassOperations();
 }catch(err){classOpsSay(err.message||tr('تعذر تسجيل التلميذ.','Inscription impossible.','Could not enroll student.'));}
 finally{button.disabled=false;}
}
async function submitTeacherAssignment(event){
 event.preventDefault();const button=$('#assign-teacher-form').querySelector('button[type=submit]');button.disabled=true;
 try{
  const {error}=await db.rpc('gosvt_school_admin_assign_teacher',{p_school_id:selectedSchool,p_class_id:$('assign-class').value,p_teacher_id:$('assign-teacher').value,p_subject_id:$('assign-subject').value,p_weekly_hours:Number($('assign-hours').value)});
  if(error)throw error;
  classOpsSay(tr('تم حفظ إسناد الأستاذ والمادة.','Affectation enregistrée.','Teacher and subject assignment saved.'));
  await loadClassOperations();
 }catch(err){classOpsSay(err.message||tr('تعذر حفظ الإسناد.','Impossible d’enregistrer l’affectation.','Could not save assignment.'));}
 finally{button.disabled=false;}
}

async function boot(){
 if(!db)throw new Error(tr('تعذر الاتصال بخدمة قاعدة البيانات.','Connexion à la base de données impossible.','Could not connect to the database service.'));
 const {data,error}=await db.auth.getSession();if(error)throw error;user=data.session?.user||null;
 if(!user){hide('loading');show('denied');return;}
 $('admin-user').textContent=user.email||tr('حساب المؤسسة','Compte établissement','School account');
 schools=await loadMemberships();
 if(!schools.length){hide('loading');show('denied');return;}
 selectedSchool=schools[0].id;renderSchoolOptions();hide('loading');show('workspace');await loadOverview();await loadDirectory();await loadInvitations();await loadClassOperations();
 db.auth.onAuthStateChange((_event,session)=>{if(!session?.user){location.replace('/mobile-app.html');}});
}
$('school-select').addEventListener('change',async e=>{selectedSchool=e.target.value;directoryOffset=0;try{say('');await loadOverview();await loadDirectory();await loadInvitations();await loadClassOperations();}catch(err){say(err.message);}});
$('refresh').addEventListener('click',async()=>{const b=$('refresh');b.disabled=true;try{say('');await loadOverview();await loadDirectory();await loadInvitations();await loadClassOperations();say(tr('تم تحديث البيانات.','Données actualisées.','Data refreshed.'),false);}catch(err){say(err.message);}finally{b.disabled=false;}});
$('signout').addEventListener('click',async()=>{if(!db)return;const {error}=await db.auth.signOut();if(error)say(error.message);else location.replace('/mobile-app.html');});

$('invitation-form').addEventListener('submit',createInvitation);
$('create-class-form').addEventListener('submit',submitCreateClass);
$('enroll-student-form').addEventListener('submit',submitEnrollment);
$('assign-teacher-form').addEventListener('submit',submitTeacherAssignment);
$('withdraw-student-form').addEventListener('submit',submitWithdrawal);
$('end-assignment-form').addEventListener('submit',submitEndAssignment);
$('withdraw-class').addEventListener('change',async()=>{try{const classId=$('withdraw-class').value;if(!classId){refreshWithdrawStudents([]);return;}if(platformManagerMode){refreshWithdrawStudents((platformWorkspace?.enrollments||[]).filter(x=>x.class_id===classId));return;}const {data,error}=await db.from('school_class_members').select('class_id,student_id').eq('school_id',selectedSchool).eq('class_id',classId).eq('status','active');if(error)throw error;refreshWithdrawStudents(data||[]);}catch(e){classOpsSay(e.message);}});
$('invitation-list').addEventListener('click',e=>{const button=e.target.closest('[data-invitation-revoke]');if(button)revokeInvitation(button.dataset.invitationRevoke,button);});
$('directory-list').addEventListener('click',async e=>{
 const button=e.target.closest('[data-member-action]');
 if(!button||button.disabled)return;
 const next=button.dataset.memberAction;
 const name=button.dataset.memberName||'';
 const promptText=next==='suspended'?tr('هل تريد تعليق عضوية ','Voulez-vous suspendre le compte de ','Suspend membership for '):tr('هل تريد إعادة تفعيل عضوية ','Voulez-vous réactiver le compte de ','Reactivate membership for ');
 const reason=await window.GOSVTAuditDialog.open({
  title:next==='suspended'?tr('تعليق العضوية','Suspendre l’adhésion','Suspend membership'):tr('إعادة تفعيل العضوية','Réactiver l’adhésion','Reactivate membership'),
  message:promptText+name,
  label:tr('اكتب سبب تغيير حالة العضوية (5 أحرف على الأقل):','Indiquez le motif du changement (5 caractères minimum) :','Enter the reason for this change (at least 5 characters):'),
  confirmLabel:next==='suspended'?tr('تعليق','Suspendre','Suspend'):tr('إعادة تفعيل','Réactiver','Reactivate'),
  cancelLabel:tr('إلغاء','Annuler','Cancel'),
  minLength:5,
  maxLength:500,
  errorMessage:tr('يجب أن يتراوح السبب بين 5 و500 حرف.','Le motif doit contenir entre 5 et 500 caractères.','The reason must be between 5 and 500 characters.')
 });
 if(reason===null)return;
 const cleanReason=reason.trim();
 if(cleanReason.length<5||cleanReason.length>500){say(tr('يجب أن يتراوح السبب بين 5 و500 حرف.','Le motif doit contenir entre 5 et 500 caractères.','The reason must be between 5 and 500 characters.'));return;}
 button.disabled=true;
 try{
  const {error}=await db.rpc('gosvt_school_admin_set_member_status',{
   p_school_id:selectedSchool,
   p_user_id:button.dataset.userId,
   p_new_status:next,
   p_reason:cleanReason
  });
  if(error)throw error;
  await loadDirectory();
  say(tr('تم تحديث حالة العضوية وتسجيل العملية.','Statut mis à jour et action auditée.','Membership status updated and audited.'),false);
 }catch(err){button.disabled=false;say(err.message||tr('تعذر تحديث العضوية.','Impossible de modifier le membre.','Could not update membership.'));}
});
$('directory-refresh').addEventListener('click',()=>{directoryOffset=0;loadDirectory().catch(e=>{$('directory-status').textContent=e.message;});});
$('directory-role').addEventListener('change',()=>{directoryOffset=0;loadDirectory().catch(e=>{$('directory-status').textContent=e.message;});});
$('directory-search').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();directoryOffset=0;loadDirectory().catch(err=>{$('directory-status').textContent=err.message;});}});
$('directory-prev').addEventListener('click',()=>{directoryOffset=Math.max(0,directoryOffset-100);loadDirectory().catch(e=>say(e.message));});
$('directory-next').addEventListener('click',()=>{directoryOffset+=100;loadDirectory().catch(e=>say(e.message));});
document.addEventListener('gosvt:languagechange',()=>{if(schools.length){renderSchoolOptions();loadOverview().then(loadDirectory).then(loadInvitations).then(loadClassOperations).catch(e=>say(e.message));}});
boot().catch(e=>{hide('loading');show('denied');say(e.message||tr('تعذر تحميل لوحة المؤسسة.','Impossible de charger le tableau de bord.','Could not load the dashboard.'));});
})();