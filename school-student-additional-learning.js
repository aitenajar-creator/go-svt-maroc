(() => {
'use strict';
const client=window.supabaseClient,$=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let mountedFor=null,mountVersion=0,clickController=null;
async function mount(user,classes){
 const root=$('ss-private-lessons-list');if(!root||!user||mountedFor===user.id)return;
 const version=mountVersion;mountedFor=user.id;root.textContent='جارٍ تحميل الدروس المنشورة لمستواك...';
 const levels=[...new Set((classes||[]).map(c=>c.study_level).filter(Boolean))];
 const tracks=[...new Set((classes||[]).map(c=>c.study_track).filter(Boolean))];
 if(!levels.length){root.textContent='لم يتم تحديد المستوى الدراسي في تسجيلك المدرسي بعد.';return;}
 const {data,error}=await client.from('private_student_lessons').select('id,title,study_level,study_track,language,description').eq('is_published',true).in('study_level',levels).order('study_level').order('title');
 if(error){mountedFor=null;throw error;}
 if(version!==mountVersion)return;
 const lessons=(data||[]).filter(x=>!x.study_track||tracks.includes(x.study_track));
 const [progress,favorites]=await Promise.all([
  client.from('student_progress').select('content_key,completed').eq('student_id',user.id).eq('content_type','lesson'),
  client.from('student_favorites').select('content_key').eq('student_id',user.id).eq('content_type','lesson')
 ]);
 if(progress.error||favorites.error){mountedFor=null;throw progress.error||favorites.error;}
 if(version!==mountVersion)return;
 const done=new Set((progress.data||[]).filter(x=>x.completed).map(x=>x.content_key));
 const fav=new Set((favorites.data||[]).map(x=>x.content_key));
 function render(){
  root.innerHTML=lessons.length?lessons.map(x=>{
   const key='private-lesson:'+x.id;
   return '<article class="ss-private-card"><strong>'+esc(x.title)+'</strong><small>'+esc(x.study_level)+' · '+esc(x.study_track||'جميع الشعب')+' · '+(x.language==='ar'?'العربية':'Français')+'</small><p>'+esc(x.description||'درس للمراجعة والتعلم الذاتي.')+'</p><small>'+(done.has(key)?'✓ مكتمل':'قيد التعلم')+'</small><button type="button" data-fav="'+esc(x.id)+'" aria-pressed="'+fav.has(key)+'">'+(fav.has(key)?'★ في مفضلتي':'☆ أضف إلى المفضلة')+'</button><a href="lesson-reader.html?reader=20261122-1&id='+encodeURIComponent(x.id)+'">قراءة الدرس ←</a></article>';
  }).join(''):'<div class="ss-empty">لا توجد دروس منشورة مطابقة لمستواك وشعبتك حالياً.</div>';
 }
 clickController?.abort();clickController=new AbortController();
 root.addEventListener('click',async e=>{
  const b=e.target.closest('[data-fav]');if(!b)return;
  const key='private-lesson:'+b.dataset.fav;b.disabled=true;
  try{
   if(fav.has(key)){
    const r=await client.from('student_favorites').delete().eq('student_id',user.id).eq('content_type','lesson').eq('content_key',key);
    if(r.error)throw r.error;fav.delete(key);
   }else{
    const r=await client.from('student_favorites').upsert({student_id:user.id,content_type:'lesson',content_key:key},{onConflict:'student_id,content_key,content_type'});
    if(r.error)throw r.error;fav.add(key);
   }
   render();
  }catch(err){b.textContent='تعذر تحديث المفضلة';b.disabled=false;}
 },{signal:clickController.signal});
 render();
}
function reset(){mountVersion++;mountedFor=null;clickController?.abort();clickController=null;const root=$('ss-private-lessons-list');if(root)root.replaceChildren();}
window.GOSVTSchoolLearning={mount,reset};
})();