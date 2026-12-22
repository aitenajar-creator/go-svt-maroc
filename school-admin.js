(()=>{'use strict';
const $=id=>document.getElementById(id),db=window.supabaseClient;
const ADMIN_ROLES=['school_owner','school_admin','academic_director','coordinator','finance_manager'];
let user=null,schools=[],selectedSchool=null;
const lang=()=>window.GOSVTLanguage?.get?.()||document.documentElement.lang||'ar';
const tr=(ar,fr,en)=>lang()==='fr'?fr:lang()==='en'?en:ar;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const say=(m,error=true)=>{$('page-message').textContent=m||'';$('page-message').style.color=error?'#9b3440':'#24714d';};
function show(id){$(id).classList.remove('hidden');}
function hide(id){$(id).classList.add('hidden');}
async function loadMemberships(){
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
 $('school-select').innerHTML=schools.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+' · '+esc(s.membershipRole)+'</option>').join('');
 if(selectedSchool)$('school-select').value=selectedSchool;
}
async function count(table,schoolId,extra={}){
 let q=db.from(table).select('id',{count:'exact',head:true}).eq('school_id',schoolId);
 for(const [key,value] of Object.entries(extra))q=q.eq(key,value);
 const {count,error}=await q;if(error)throw error;return count||0;
}
async function loadOverview(){
 const school=schools.find(x=>x.id===selectedSchool);if(!school)throw new Error(tr('لم يتم العثور على المؤسسة المحددة.','Établissement sélectionné introuvable.','Selected school was not found.'));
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
async function boot(){
 if(!db)throw new Error(tr('تعذر الاتصال بخدمة قاعدة البيانات.','Connexion à la base de données impossible.','Could not connect to the database service.'));
 const {data,error}=await db.auth.getSession();if(error)throw error;user=data.session?.user||null;
 if(!user){hide('loading');show('denied');return;}
 $('admin-user').textContent=user.email||tr('حساب المؤسسة','Compte établissement','School account');
 schools=await loadMemberships();
 if(!schools.length){hide('loading');show('denied');return;}
 selectedSchool=schools[0].id;renderSchoolOptions();hide('loading');show('workspace');await loadOverview();
 db.auth.onAuthStateChange((_event,session)=>{if(!session?.user){location.replace('/mobile-app.html');}});
}
$('school-select').addEventListener('change',async e=>{selectedSchool=e.target.value;try{say('');await loadOverview();}catch(err){say(err.message);}});
$('refresh').addEventListener('click',async()=>{const b=$('refresh');b.disabled=true;try{say('');await loadOverview();say(tr('تم تحديث البيانات.','Données actualisées.','Data refreshed.'),false);}catch(err){say(err.message);}finally{b.disabled=false;}});
$('signout').addEventListener('click',async()=>{if(!db)return;const {error}=await db.auth.signOut();if(error)say(error.message);else location.replace('/mobile-app.html');});
document.addEventListener('gosvt:languagechange',()=>{if(schools.length){renderSchoolOptions();loadOverview().catch(e=>say(e.message));}});
boot().catch(e=>{hide('loading');show('denied');say(e.message||tr('تعذر تحميل لوحة المؤسسة.','Impossible de charger le tableau de bord.','Could not load the dashboard.'));});
})();