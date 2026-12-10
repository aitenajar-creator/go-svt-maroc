(function(){
  'use strict';
  const client=window.supabaseClient;
  if(!client) return;
  const lang=(document.documentElement.lang||'ar').toLowerCase().startsWith('fr')?'fr':((document.documentElement.lang||'ar').toLowerCase().startsWith('en')?'en':'ar');
  function localized(data,field){
    const direct=data[field+'_'+lang];
    if(direct)return direct;
    const arabic=data[field+'_ar'];
    if(lang==='en'&&arabic&&window.GOSVTLanguage&&typeof window.GOSVTLanguage.t==='function')return window.GOSVTLanguage.t(arabic)||arabic;
    return arabic||'';
  }
  function setText(id,value){const el=document.getElementById(id);if(el&&value)el.textContent=value;}
  async function load(){
    try{
      const {data,error}=await client.from('site_founder_profile').select('*').eq('id','main').maybeSingle();
      if(error||!data)return;
      setText('gs-founder-name',localized(data,'name'));
      setText('gs-founder-role',localized(data,'role'));
      setText('gs-founder-bio',localized(data,'bio'));
      const extra=document.getElementById('gs-founder-bio-extra'); if(extra)extra.hidden=true;
      setText('gs-founder-vision-text',data['vision_'+lang]);
      if(data.portrait_path){
        const url=client.storage.from('site-content').getPublicUrl(data.portrait_path).data.publicUrl;
        const photo=document.getElementById('gs-founder-photo'), placeholder=document.getElementById('gs-founder-placeholder');
        if(photo){photo.src=url;photo.hidden=false;}
        if(placeholder)placeholder.hidden=true;
      }
    }catch(error){console.warn('[GO SVT] Founder profile could not be loaded.',error);}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',load,{once:true});else load();
})();