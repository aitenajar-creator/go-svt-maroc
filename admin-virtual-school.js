(() => {
'use strict';
const client=window.supabaseClient,$=id=>document.getElementById(id),panel=$('virtual-school-admin-panel');
if(!client||!panel)return;
const state={userId:null,school:null,schools:[],years:[],departments:[],classes:[],members:[],teachers:[],students:[],classMembers:[],subjects:[],assignments:[],times:[],guardianLinks:[],studentRegistry:[],teacherRegistry:[],platformAdmin:false,schoolRoles:[]};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const say=(msg,error=false)=>{const el=$('vs-message');el.textContent=msg;el.className='message '+(error?'error':'muted');};
const empty='لا توجد بيانات مسجلة بعد.';
function initVirtualSchoolSections(){
const style=document.createElement('style');
style.textContent=`
#virtual-school-admin-panel .vs-card{overflow:hidden}
#virtual-school-admin-panel .vs-card-toggle{display:flex;width:100%;align-items:center;justify-content:space-between;gap:1rem;padding:.25rem 0;border:0;background:transparent;color:inherit;text-align:right;font:inherit;font-size:1.05rem;font-weight:800;cursor:pointer}
#virtual-school-admin-panel .vs-card-toggle:focus-visible{outline:3px solid #6b9b7a;outline-offset:4px;border-radius:8px}
#virtual-school-admin-panel .vs-card-toggle .vs-toggle-icon{display:inline-flex;align-items:center;justify-content:center;flex:0 0 2rem;width:2rem;height:2rem;border-radius:9px;background:#edf4ee;color:#28563a;transition:transform .18s ease}
#virtual-school-admin-panel .vs-card-toggle[aria-expanded="true"] .vs-toggle-icon{transform:rotate(180deg)}
#virtual-school-admin-panel .vs-card-body[hidden]{display:none!important}
#virtual-school-admin-panel .vs-card-body{padding-top:.85rem}
`;
document.head.appendChild(style);
panel.querySelectorAll('.vs-card').forEach((card,index)=>{
if(card.dataset.collapsibleReady==='true')return;
const heading=card.querySelector(':scope > h3');if(!heading)return;
const body=document.createElement('div');body.className='vs-card-body';body.hidden=true;
while(heading.nextSibling){body.appendChild(heading.nextSibling);}
const toggle=document.createElement('button');toggle.type='button';toggle.className='vs-card-toggle';toggle.id='vs-section-toggle-'+index;toggle.setAttribute('aria-expanded','false');
const title=document.createElement('span');title.textContent=heading.textContent;
const icon=document.createElement('span');icon.className='vs-toggle-icon';icon.setAttribute('aria-hidden','true');icon.textContent='⌄';
toggle.append(title,icon);heading.replaceWith(toggle);body.setAttribute('aria-labelledby',toggle.id);card.appendChild(body);
toggle.addEventListener('click',()=>{const open=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(open));body.hidden=!open;});
card.dataset.collapsibleReady='true';
});
}
initVirtualSchoolSections();
function list(id,items,render){$(id).innerHTML=items.length?items.map(render).join(''):'<div class="vs-empty">'+empty+'</div>';}
function renderStudentDirectory(){
const host=$('vs-student-directory');if(!host)return;
const query=String($('vs-student-search')?.value||'').trim().toLocaleLowerCase('ar');
if(!state.studentRegistry.length){host.innerHTML='<div class="vs-empty">لا توجد حسابات تلاميذ متاحة، أو تعذر تحميل الدليل.</div>';return;}
const matches=state.studentRegistry.filter(x=>[x.display_name,x.email,x.study_level,x.study_track].some(v=>String(v||'').toLocaleLowerCase('ar').includes(query))).slice(0,15);
if(!matches.length){host.innerHTML='<div class="vs-empty">لم نعثر على تلميذ بهذا الاسم أو البريد الإلكتروني.</div>';return;}
host.innerHTML=matches.map(x=>{
const member=state.members.find(m=>m.user_id===x.student_id);
const canActivate=member&&member.role==='student'&&['invited','suspended','left'].includes(member.status);
const status=member?(member.role!=='student'?'له دور آخر داخل المؤسسة':member.status==='active'?'منخرط بالفعل':member.status==='invited'?'دعوة معلقة':member.status==='suspended'?'انتماء موقوف':'انتماء سابق'):'غير منخرط';
const action=member?(canActivate?'<button type="button" class="primary-btn" data-add-school-student="'+esc(x.student_id)+'">تفعيل الانتماء</button>':'<span class="muted">'+esc(status)+'</span>'):'<button type="button" class="primary-btn" data-add-school-student="'+esc(x.student_id)+'">إضافة للمؤسسة</button>';
return '<div class="vs-item"><div><strong>'+esc(x.display_name||'تلميذ بدون اسم')+'</strong><small>'+esc(x.email||'')+' · '+esc([x.study_level,x.study_track].filter(Boolean).join(' / ')||'المستوى غير محدد')+'</small><small>'+esc(status)+(x.email_confirmed?' · البريد مؤكد':' · البريد غير مؤكد')+'</small></div>'+action+'</div>';
}).join('');
}
async function loadStudentRegistry(){
const {data,error}=await client.rpc('gosvt_admin_student_registry');
if(error)throw error;
state.studentRegistry=Array.isArray(data)?data:[];
renderStudentDirectory();
}
function renderTeacherDirectory(){
const host=$('vs-teacher-directory');if(!host)return;
const query=String($('vs-teacher-search')?.value||'').trim().toLocaleLowerCase('ar');
const matches=state.teacherRegistry.filter(x=>[x.display_name,x.email].some(v=>String(v||'').toLocaleLowerCase('ar').includes(query))).slice(0,20);
if(!matches.length){host.innerHTML='<div class="vs-empty">لم نعثر على حساب أستاذ مطابق. يجب أن يكون الأستاذ قد أنشأ حساباً وله دور أستاذ في المنصة.</div>';return;}
host.innerHTML=matches.map(x=>{
const member=state.members.find(m=>m.user_id===x.teacher_id);
const canActivate=member&&member.role==='teacher'&&['invited','suspended','left'].includes(member.status);
const status=member?(member.role!=='teacher'?'له دور آخر داخل المؤسسة':member.status==='active'?'منخرط بالفعل':member.status==='invited'?'دعوة معلقة':member.status==='suspended'?'انتماء موقوف':'انتماء سابق'):'غير منخرط';
const action=member?(canActivate?'<button type="button" class="primary-btn" data-add-school-teacher="'+esc(x.teacher_id)+'">تفعيل الانتماء</button>':'<span class="muted">'+esc(status)+'</span>'):'<button type="button" class="primary-btn" data-add-school-teacher="'+esc(x.teacher_id)+'">إضافة للمؤسسة</button>';
return '<div class="vs-item"><div><strong>'+esc(x.display_name||'أستاذ بدون اسم')+'</strong><small>'+esc(x.email||'')+'</small><small>'+esc(status)+(x.email_confirmed?' · البريد مؤكد':' · البريد غير مؤكد')+'</small></div>'+action+'</div>';
}).join('');
}
async function loadTeacherRegistry(){
const {data,error}=await client.rpc('gosvt_admin_teacher_registry');
if(error)throw error;
state.teacherRegistry=Array.isArray(data)?data:[];
render();
}
function parseStudentCsv(source){
const firstLine=String(source).replace(/^\uFEFF/,'').split(/\r?\n/,1)[0]||'';
const delimiter=(firstLine.match(/;/g)||[]).length>(firstLine.match(/,/g)||[]).length?';':',';
const rows=[];let row=[],field='',quoted=false;
const input=String(source).replace(/^\uFEFF/,'');
for(let i=0;i<input.length;i++){
const ch=input[i];
if(quoted){if(ch==='"'&&input[i+1]==='"'){field+='"';i++;}else if(ch==='"')quoted=false;else field+=ch;}
else if(ch==='"')quoted=true;
else if(ch===delimiter){row.push(field.trim());field='';}
else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&input[i+1]==='\n')i++;row.push(field.trim());if(row.some(Boolean))rows.push(row);row=[];field='';}
else field+=ch;
}
row.push(field.trim());if(row.some(Boolean))rows.push(row);
if(!rows.length)return [];
const norm=v=>String(v||'').trim().toLocaleLowerCase('ar').replace(/[\s_-]+/g,'');
const headers=rows[0].map(norm);
const emailIndex=headers.findIndex(x=>['email','e-mail','البريدالالكتروني','البريدالإلكتروني','courriel'].includes(x));
const dataRows=emailIndex>=0?rows.slice(1):rows;
const index=emailIndex>=0?emailIndex:0;
return [...new Set(dataRows.map(r=>String(r[index]||'').trim().toLocaleLowerCase()).filter(x=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)))];
}
async function importStudentCsv(file,button){
if(!file)throw new Error('اختر ملف CSV أولاً.');
if(file.size>1024*1024)throw new Error('حجم الملف يتجاوز 1 ميغابايت.');
if(!/\.csv$/i.test(file.name))throw new Error('احفظ لائحة Excel بصيغة CSV ثم أعد اختيارها.');
if(!state.school||!state.userId||!await verify(state.userId))throw new Error('انتهت صلاحية جلسة الإدارة. أعد تسجيل الدخول.');
const emails=parseStudentCsv(await file.text());
if(!emails.length)throw new Error('لم نعثر على عناوين بريد إلكتروني صالحة في الملف.');
if(emails.length>200)throw new Error('الحد الأقصى للاستيراد في العملية الواحدة هو 200 تلميذ.');
const {data:registry,error}=await client.rpc('gosvt_admin_student_registry');
if(error)throw error;
const byEmail=new Map((registry||[]).map(x=>[String(x.email||'').toLocaleLowerCase(),x]));
const existing=new Set(state.members.map(x=>x.user_id));
const matched=emails.map(email=>byEmail.get(email)).filter(Boolean);
const unique=[...new Map(matched.map(x=>[x.student_id,x])).values()];
const fresh=unique.filter(x=>!existing.has(x.student_id));
const unknown=emails.filter(email=>!byEmail.has(email));
if(!fresh.length)throw new Error('لم يتم العثور على تلاميذ جدد للإضافة. تحقق من البريد الإلكتروني أو من الانتماءات الحالية.');
const rows=fresh.map(x=>({school_id:state.school,user_id:x.student_id,role:'student',status:'active',invited_by:state.userId}));
const {error:insertError}=await client.from('school_memberships').insert(rows);
if(insertError)throw insertError;
$('vs-student-csv').value='';
await loadAll();
say('تم استيراد '+fresh.length+' تلميذ(ة) بنجاح. '+unknown.length+' بريد غير مطابق لحساب تلميذ تم تجاهله.');
}
function options(id,items,label,placeholder,value){const el=$(id),old=el.value;el.innerHTML='<option value="">'+placeholder+'</option>'+items.map(x=>'<option value="'+esc(x[value])+'">'+esc(label(x))+'</option>').join('');if(items.some(x=>String(x[value])===old))el.value=old;}
async function verify(userId,schoolId=state.school){const {data:{user},error}=await client.auth.getUser();if(error||!user||user.id!==userId)return false;const {data,error:e}=await client.from('profiles').select('role').eq('id',user.id).maybeSingle();if(e)return false;state.platformAdmin=data?.role==='admin';if(state.platformAdmin){state.schoolRoles=[];return true;}const allowed=['school_owner','school_admin','academic_director','coordinator'];let query=client.from('school_memberships').select('role').eq('user_id',user.id).eq('status','active').in('role',allowed);if(schoolId)query=query.eq('school_id',schoolId);const {data:members,error:membershipError}=await query;if(membershipError){state.schoolRoles=[];return false;}state.schoolRoles=[...new Set((members||[]).map(x=>x.role))];return state.schoolRoles.length>0;}
function applyRoleVisibility(){const roles=state.schoolRoles;const platform=state.platformAdmin;const show=(element,visible)=>{if(element)element.hidden=!visible;};show($('vs-school-form')?.closest('.vs-card'),platform);['vs-student-search','vs-student-directory','vs-student-csv','vs-student-csv-import','vs-teacher-search','vs-teacher-directory'].forEach(id=>show($(id),platform));show($('vs-member-form')?.closest('.vs-manual-member'),platform||roles.some(r=>['school_owner','school_admin'].includes(r)));const academic=platform||roles.some(r=>['school_owner','school_admin','academic_director'].includes(r));show($('vs-year-form')?.closest('.vs-card'),academic);show($('vs-department-form')?.closest('.vs-card'),academic);show($('vs-guardian-form')?.closest('.vs-guardian-card'),academic);}
async function loadSchools(){let schoolQuery=client.from('virtual_schools').select('id,name,slug,status');if(!state.platformAdmin){const allowed=['school_owner','school_admin','academic_director','coordinator'];const {data:members,error:membershipError}=await client.from('school_memberships').select('school_id').eq('user_id',state.userId).eq('status','active').in('role',allowed);if(membershipError)throw membershipError;const schoolIds=[...new Set((members||[]).map(x=>x.school_id).filter(Boolean))];if(!schoolIds.length)throw new Error('لا توجد مؤسسة تملك فيها صلاحية إدارية نشطة.');schoolQuery=schoolQuery.in('id',schoolIds);}const {data,error}=await schoolQuery.order('created_at');if(error)throw error;state.schools=data||[];if(!state.schools.length)throw new Error('لا توجد مؤسسات متاحة لهذا الحساب.');options('vs-school-select',state.schools,x=>x.name+' · '+x.slug,'اختر المؤسسة','id');if(!state.schools.some(x=>x.id===state.school))state.school=state.schools.find(x=>x.slug==='go-svt-maroc')?.id||state.schools[0].id;$('vs-school-select').value=state.school;if(!await verify(state.userId,state.school))throw new Error('لا تملك صلاحية إدارية داخل المؤسسة المختارة.');applyRoleVisibility();await loadAll();}
async function loadAll(){if(!state.school)return;if(!state.userId||!await verify(state.userId,state.school))throw new Error('لا تملك صلاحية إدارة هذه المؤسسة.');applyRoleVisibility();const school=state.school;const requests=await Promise.all([
client.from('school_academic_years').select('*').eq('school_id',school).order('starts_on',{ascending:false}),client.from('school_departments').select('*').eq('school_id',school).order('name'),client.from('school_classes').select('*').eq('school_id',school).order('name'),client.from('school_memberships').select('*').eq('school_id',school).order('created_at',{ascending:false}).limit(500),client.from('school_class_members').select('*').eq('school_id',school).order('enrolled_at',{ascending:false}),client.from('tutoring_subjects').select('id,name,is_active').eq('is_active',true).order('name'),client.from('school_teacher_assignments').select('*').eq('school_id',school).order('created_at',{ascending:false}),client.from('school_timetable_entries').select('*').eq('school_id',school).eq('is_active',true).order('weekday').order('starts_at'),client.from('school_guardian_students').select('*').eq('school_id',school).order('created_at',{ascending:false})]);
const failed=requests.find(x=>x.error);if(failed)throw failed.error;[state.years,state.departments,state.classes,state.members,state.classMembers,state.subjects,state.assignments,state.times,state.guardianLinks]=requests.map(x=>x.data||[]);state.teachers=state.members.filter(x=>x.role==='teacher'&&x.status==='active');state.students=state.members.filter(x=>x.role==='student'&&x.status==='active');render();say('تم تحميل بيانات المؤسسة. يمكنك الآن تدبير السنة الدراسية والأقسام والانتماءات والإسنادات والجدول.');}
function render(){
renderStudentDirectory();renderTeacherDirectory();
$('vs-stat-years').textContent=state.years.length;$('vs-stat-classes').textContent=state.classes.length;$('vs-stat-members').textContent=state.members.length;$('vs-stat-assignments').textContent=state.assignments.length;
list('vs-years-list',state.years,x=>'<div class="vs-item"><div><strong>'+esc(x.name)+'</strong><small>'+esc(x.starts_on)+' ← '+esc(x.ends_on)+' · '+esc(x.status)+'</small></div>'+(x.status==='current'?'<span>السنة الحالية</span>':'<button type="button" data-year-current="'+x.id+'">اعتماد كسنة حالية</button>')+'</div>');
list('vs-departments-list',state.departments,x=>'<div class="vs-item"><div><strong>'+esc(x.name)+'</strong><small>'+esc(x.slug)+'</small></div></div>');
list('vs-classes-list',state.classes,x=>'<div class="vs-item"><div><strong>'+esc(x.name)+'</strong><small>'+esc(x.code)+' · '+esc(x.study_level)+(x.study_track?' · '+esc(x.study_track):'')+' · '+esc(x.status)+'</small></div>'+(x.status==='archived'?'<span>مؤرشف</span>':'<button type="button" data-class-archive="'+x.id+'">أرشفة</button>')+'</div>');
list('vs-members-list',state.members,x=>'<div class="vs-item"><div><strong>'+esc(x.role)+'</strong><small>'+esc(x.user_id)+' · '+esc(x.status)+'</small></div><span>'+esc(x.created_at?.slice(0,10)||'')+'</span></div>');
list('vs-roster-list',state.classMembers,x=>{const student=state.studentRegistry.find(p=>p.student_id===x.student_id);return '<div class="vs-item"><div><strong>'+esc(state.classes.find(c=>c.id===x.class_id)?.name||'قسم')+'</strong><small>التلميذ: '+esc(student?.display_name||student?.email||x.student_id)+' · '+esc(x.status)+'</small></div></div>';});
list('vs-assignments-list',state.assignments,x=>'<div class="vs-item"><div><strong>'+esc(state.classes.find(c=>c.id===x.class_id)?.name||'قسم')+'</strong><small>الأستاذ: '+esc(state.teacherRegistry.find(t=>t.teacher_id===x.teacher_id)?.display_name||x.teacher_id)+' · '+esc(state.subjects.find(s=>s.id===x.subject_id)?.name||x.subject_id)+' · '+x.weekly_hours+' س/أسبوع</small></div></div>');
list('vs-timetable-list',state.times,x=>'<div class="vs-item"><div><strong>'+['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'][x.weekday]+' · '+esc(x.starts_at.slice(0,5))+'–'+esc(x.ends_at.slice(0,5))+'</strong><small>'+esc(state.classes.find(c=>c.id===x.class_id)?.name||'قسم')+' · '+esc(x.room_label)+' · '+esc(x.delivery_mode)+'</small></div></div>');
list('vs-guardian-links',state.guardianLinks,x=>'<div class="vs-item"><div><strong>'+esc(x.relationship)+' · '+(x.status==='active'?'علاقة معتمدة':x.status==='pending'?'قيد التحقق':'ملغاة')+'</strong><small>ولي الأمر: '+esc(x.guardian_id)+'<br>التلميذ: '+esc(x.student_id)+'</small></div>'+(x.status==='pending'?'<button type="button" data-guardian-verify="'+x.id+'">اعتماد العلاقة</button>':x.status==='active'?'<button type="button" data-guardian-revoke="'+x.id+'">إلغاء الربط</button>':'<span>—</span>')+'</div>');
options('vs-class-year',state.years,x=>x.name+' ('+x.status+')','أضف سنة دراسية أولاً','id');options('vs-class-department',state.departments,x=>x.name,'بدون قسم إداري','id');options('vs-roster-class',state.classes.filter(x=>x.status==='active'),x=>x.name+' · '+x.code,'اختر القسم','id');options('vs-roster-student',state.students,x=>{const student=state.studentRegistry.find(p=>p.student_id===x.user_id);return student?(student.display_name+' · '+student.email):x.user_id;},'اختر التلميذ','user_id');options('vs-assignment-class',state.classes.filter(x=>x.status==='active'),x=>x.name+' · '+x.code,'اختر القسم','id');options('vs-assignment-teacher',state.teachers,x=>{const t=state.teacherRegistry.find(p=>p.teacher_id===x.user_id);return t?(t.display_name+' · '+t.email):(x.user_id);},'اختر أستاذاً مسجلاً','user_id');options('vs-assignment-subject',state.subjects,x=>x.name,'اختر المادة','id');options('vs-time-assignment',state.assignments,x=>(state.classes.find(c=>c.id===x.class_id)?.name||'قسم')+' · '+(state.teacherRegistry.find(t=>t.teacher_id===x.teacher_id)?.display_name||x.teacher_id)+' · '+(state.subjects.find(s=>s.id===x.subject_id)?.name||''),'اختر الإسناد','id');
}
async function run(button,fn){button.disabled=true;try{await fn();}catch(e){say(e.message||'تعذر تنفيذ العملية.',true);}finally{button.disabled=false;}}
$('vs-guardian-form').addEventListener('submit',e=>{e.preventDefault();run(e.submitter,async()=>{const guardianId=$('vs-guardian-id').value.trim(),studentId=$('vs-guardian-student-id').value.trim();if(guardianId===studentId)throw new Error('لا يمكن ربط الحساب بنفسه.');if(!state.members.some(m=>m.user_id===guardianId&&m.role==='guardian'&&m.status==='active'))throw new Error('حساب ولي الأمر غير مسجل بانخراط نشط في هذه المؤسسة.');if(!state.members.some(m=>m.user_id===studentId&&m.role==='student'&&m.status==='active'))throw new Error('حساب التلميذ غير مسجل بانخراط نشط في هذه المؤسسة.');const existing=state.guardianLinks.find(g=>g.guardian_id===guardianId&&g.student_id===studentId);if(existing&&existing.status!=='revoked')throw new Error('توجد علاقة سابقة أو قيد التحقق بين الحسابين.');const row={school_id:state.school,guardian_id:guardianId,student_id:studentId,relationship:$('vs-guardian-relationship').value,status:'pending',verified_by:null,verified_at:null,created_by:state.userId,updated_at:new Date().toISOString()};const result=existing?await client.from('school_guardian_students').update(row).eq('id',existing.id):await client.from('school_guardian_students').insert(row);if(result.error)throw result.error;$('vs-guardian-form').reset();await loadAll();say('أضيف الربط في انتظار التحقق والاعتماد.');});});
$('vs-school-form').addEventListener('submit',e=>{e.preventDefault();run(e.submitter,async()=>{const {data,error}=await client.from('virtual_schools').insert({name:$('vs-school-name').value.trim(),slug:$('vs-school-slug').value.trim().toLowerCase(),description:$('vs-school-description').value.trim(),status:'active'}).select('id').single();if(error)throw error;$('vs-school-form').reset();state.school=data.id;await loadSchools();say('تم إنشاء المؤسسة وإضافتها إلى قائمة التدبير.');});});
$('vs-year-form').addEventListener('submit',e=>{e.preventDefault();run(e.submitter,async()=>{const row={school_id:state.school,name:$('vs-year-name').value.trim(),starts_on:$('vs-year-start').value,ends_on:$('vs-year-end').value,status:'planned'};if(row.ends_on<=row.starts_on)throw new Error('تاريخ نهاية السنة يجب أن يأتي بعد تاريخ بدايتها.');const {error}=await client.from('school_academic_years').insert(row);if(error)throw error;$('vs-year-form').reset();await loadAll();});});
$('vs-department-form').addEventListener('submit',e=>{e.preventDefault();run(e.submitter,async()=>{const {error}=await client.from('school_departments').insert({school_id:state.school,name:$('vs-department-name').value.trim(),slug:$('vs-department-slug').value.trim().toLowerCase(),description:$('vs-department-description').value.trim()});if(error)throw error;$('vs-department-form').reset();await loadAll();});});
function trackOptions(){const tracks={TC:['TCS','TCL'],'1BAC':['1BACSE','1BACSM','1BACL'],'2BAC':['2BACSVT','2BACSP','2BACSM']};$('vs-class-track').innerHTML='<option value="">بدون مسلك محدد</option>'+tracks[$('vs-class-level').value].map(x=>'<option value="'+x+'">'+x+'</option>').join('');}
$('vs-class-level').addEventListener('change',trackOptions);trackOptions();
$('vs-class-form').addEventListener('submit',e=>{e.preventDefault();run(e.submitter,async()=>{const row={school_id:state.school,academic_year_id:$('vs-class-year').value,department_id:$('vs-class-department').value||null,name:$('vs-class-name').value.trim(),code:$('vs-class-code').value.trim(),study_level:$('vs-class-level').value,study_track:$('vs-class-track').value||null,capacity:Number($('vs-class-capacity').value),status:'active'};if(!row.academic_year_id)throw new Error('أضف سنة دراسية قبل إنشاء الأقسام.');const {error}=await client.rpc('gosvt_school_admin_create_class',{p_school_id:row.school_id,p_academic_year_id:row.academic_year_id,p_name:row.name,p_code:row.code,p_study_level:row.study_level,p_study_track:row.study_track,p_capacity:row.capacity,p_department_id:row.department_id});if(error)throw error;$('vs-class-form').reset();trackOptions();await loadAll();});});
$('vs-member-form').addEventListener('submit',e=>{e.preventDefault();run(e.submitter,async()=>{const row={school_id:state.school,user_id:$('vs-member-user').value.trim(),role:$('vs-member-role').value,status:$('vs-member-status').value,invited_by:state.userId};const {error}=await client.from('school_memberships').insert(row);if(error)throw error;$('vs-member-form').reset();await loadAll();});});
$('vs-student-search').addEventListener('input',renderStudentDirectory);
$('vs-teacher-search').addEventListener('input',renderTeacherDirectory);
$('vs-student-csv-import').addEventListener('click',e=>run(e.currentTarget,async()=>{
const file=$('vs-student-csv').files?.[0];await importStudentCsv(file,e.currentTarget);
}));
panel.addEventListener('click',e=>{
const addTeacher=e.target.closest('[data-add-school-teacher]');
if(addTeacher){run(addTeacher,async()=>{
if(!state.school||!state.userId||!await verify(state.userId))throw new Error('انتهت صلاحية جلسة الإدارة. أعد تسجيل الدخول.');
const teacherId=addTeacher.dataset.addSchoolTeacher;
const {data:registry,error:registryError}=await client.rpc('gosvt_admin_teacher_registry');
if(registryError)throw registryError;
if(!(registry||[]).some(x=>x.teacher_id===teacherId))throw new Error('لم يعد هذا الحساب ضمن دليل الأساتذة المسموح بإدارته.');
const existing=state.members.find(m=>m.user_id===teacherId);
if(existing&&existing.role!=='teacher')throw new Error('هذا الحساب مرتبط بالمؤسسة بدور آخر؛ لا يمكن تحويله تلقائياً إلى أستاذ.');
if(existing){
if(!['invited','suspended','left'].includes(existing.status))throw new Error('هذا الأستاذ منخرط بالفعل في المؤسسة.');
const {error}=await client.from('school_memberships').update({status:'active',invited_by:state.userId,updated_at:new Date().toISOString()}).eq('id',existing.id).eq('school_id',state.school).eq('role','teacher');
if(error)throw error;
}else{
const {error}=await client.from('school_memberships').insert({school_id:state.school,user_id:teacherId,role:'teacher',status:'active',invited_by:state.userId});
if(error)throw error;
}
await loadAll();say('تمت إضافة الأستاذ إلى المؤسسة. يمكنك الآن إسناده إلى قسم ومادة.');
});return;}
const add=e.target.closest('[data-add-school-student]');if(!add)return;
run(add,async()=>{
if(!state.school||!state.userId||!await verify(state.userId))throw new Error('انتهت صلاحية جلسة الإدارة. أعد تسجيل الدخول.');
const studentId=add.dataset.addSchoolStudent;
const {data:registry,error:registryError}=await client.rpc('gosvt_admin_student_registry');
if(registryError)throw registryError;
if(!(registry||[]).some(x=>x.student_id===studentId))throw new Error('لم يعد هذا الحساب ضمن دليل التلاميذ المسموح بإدارته.');
const existing=state.members.find(m=>m.user_id===studentId);
if(existing&&existing.role!=='student')throw new Error('هذا الحساب مرتبط بالمؤسسة بدور آخر؛ راجع الانتماء الحالي قبل تغييره.');
if(existing){
if(!['invited','suspended','left'].includes(existing.status))throw new Error('هذا التلميذ منخرط بالفعل في المؤسسة.');
const {error}=await client.from('school_memberships').update({status:'active',invited_by:state.userId,updated_at:new Date().toISOString()}).eq('id',existing.id).eq('school_id',state.school).eq('role','student');
if(error)throw error;
}else{
const {error}=await client.from('school_memberships').insert({school_id:state.school,user_id:studentId,role:'student',status:'active',invited_by:state.userId});
if(error)throw error;
}
await loadAll();
say('تم تسجيل التلميذ في المؤسسة. يمكنك الآن إلحاقه بقسم دراسي من قائمة التسجيل في الأقسام.');
});
});
$('vs-roster-form').addEventListener('submit',e=>{e.preventDefault();run(e.submitter,async()=>{const classId=$('vs-roster-class').value;const selected=Array.from($('vs-roster-student').selectedOptions).map(x=>x.value).filter(Boolean);if(!classId||!selected.length)throw new Error('اختر القسم وتلميذاً واحداً على الأقل.');const existing=new Set(state.classMembers.filter(x=>x.class_id===classId).map(x=>x.student_id));const newIds=selected.filter(id=>!existing.has(id));if(!newIds.length)throw new Error('كل التلاميذ المختارين مسجلون بالفعل في هذا القسم.');const {error}=await client.rpc('gosvt_school_admin_enroll_students',{p_school_id:state.school,p_class_id:classId,p_student_ids:newIds});if(error)throw error;$('vs-roster-student').selectedIndex=-1;await loadAll();say('تم تسجيل '+newIds.length+' تلميذ(ة) في القسم دفعة واحدة.');});});
$('vs-assignment-form').addEventListener('submit',e=>{e.preventDefault();run(e.submitter,async()=>{const {error}=await client.rpc('gosvt_school_admin_assign_teacher',{p_school_id:state.school,p_class_id:$('vs-assignment-class').value,p_teacher_id:$('vs-assignment-teacher').value,p_subject_id:$('vs-assignment-subject').value,p_weekly_hours:Number($('vs-assignment-hours').value)});if(error)throw error;await loadAll();});});
$('vs-timetable-form').addEventListener('submit',e=>{e.preventDefault();run(e.submitter,async()=>{const a=state.assignments.find(x=>x.id===$('vs-time-assignment').value);if(!a)throw new Error('اختر إسناداً صحيحاً.');const start=$('vs-time-start').value,end=$('vs-time-end').value;if(end<=start)throw new Error('وقت نهاية الحصة يجب أن يكون بعد بدايتها.');const url=$('vs-time-url').value.trim()||null;if(url&&!url.startsWith('https://'))throw new Error('يجب أن يبدأ رابط اللقاء بـ HTTPS.');const row={school_id:state.school,class_id:a.class_id,teacher_assignment_id:a.id,weekday:Number($('vs-time-day').value),starts_at:start,ends_at:end,room_label:$('vs-time-room').value.trim()||'قاعة افتراضية',delivery_mode:$('vs-time-mode').value,meeting_url:url,is_active:true};const {error}=await client.from('school_timetable_entries').insert(row);if(error)throw error;$('vs-timetable-form').reset();await loadAll();});});
panel.addEventListener('click',e=>{const guardianVerify=e.target.closest('[data-guardian-verify]'),guardianRevoke=e.target.closest('[data-guardian-revoke]');if(guardianVerify)run(guardianVerify,async()=>{const {error}=await client.from('school_guardian_students').update({status:'active',verified_by:state.userId,verified_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',guardianVerify.dataset.guardianVerify).eq('status','pending');if(error)throw error;await loadAll();say('تم اعتماد العلاقة. أصبح بإمكان ولي الأمر الاطلاع على البيانات المسموح بها.');});if(guardianRevoke)run(guardianRevoke,async()=>{const {error}=await client.from('school_guardian_students').update({status:'revoked',updated_at:new Date().toISOString()}).eq('id',guardianRevoke.dataset.guardianRevoke);if(error)throw error;await loadAll();say('تم إلغاء الربط وإيقاف صلاحيات ولي الأمر.');});const year=e.target.closest('[data-year-current]'),archived=e.target.closest('[data-class-archive]');if(year)run(year,async()=>{const {error:first}=await client.from('school_academic_years').update({status:'planned',updated_at:new Date().toISOString()}).eq('school_id',state.school).eq('status','current');if(first)throw first;const {error}=await client.from('school_academic_years').update({status:'current',updated_at:new Date().toISOString()}).eq('id',year.dataset.yearCurrent).eq('school_id',state.school);if(error)throw error;await loadAll();});if(archived)run(archived,async()=>{const {error}=await client.rpc('gosvt_school_admin_archive_class',{p_school_id:state.school,p_class_id:archived.dataset.classArchive,p_reason:'أرشفة القسم من لوحة إدارة المنصة'});if(error)throw error;await loadAll();});});
$('vs-school-select').addEventListener('change',e=>{state.school=e.target.value;run($('vs-refresh'),async()=>{if(!await verify(state.userId,state.school))throw new Error('لا تملك صلاحية إدارية في المؤسسة المختارة.');applyRoleVisibility();await loadAll();});});$('vs-refresh').addEventListener('click',()=>run($('vs-refresh'),loadAll));
document.addEventListener('gosvt:admin-session',e=>{const id=e.detail?.userId||null;state.userId=id;if(!id){state.school=null;state.platformAdmin=false;state.schoolRoles=[];applyRoleVisibility();return;}state.platformAdmin=false;state.schoolRoles=[];run($('vs-refresh'),async()=>{if(!await verify(id,null))throw new Error('هذا الحساب لا يملك صلاحية إدارة أي مؤسسة.');await loadSchools();if(state.platformAdmin)await Promise.all([loadStudentRegistry(),loadTeacherRegistry()]);if(location.hash==='#virtual-school-admin-panel')document.querySelector('[data-admin-tab="virtual-school-admin-panel"]')?.click();});});
document.addEventListener('DOMContentLoaded',()=>{if(location.hash==='#virtual-school-admin-panel')document.querySelector('[data-admin-tab="virtual-school-admin-panel"]')?.click();},{once:true});
})();