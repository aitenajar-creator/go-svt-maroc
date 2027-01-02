(function(){
'use strict';
var status=document.getElementById('lesson-status');
function show(message){if(status){status.hidden=false;status.textContent=message;}}
function loadScript(src,label,timeout,integrity){
 return new Promise(function(resolve,reject){
  var script=document.createElement('script'),done=false,timer;
  function finish(error){if(done)return;done=true;clearTimeout(timer);script.onload=script.onerror=null;if(error)reject(error);else resolve();}
  script.src=src;script.async=true;if(integrity){script.integrity=integrity;script.crossOrigin='anonymous';}
  script.onload=function(){finish();};
  script.onerror=function(){finish(new Error('تعذر تحميل '+label+'.'))};
  timer=setTimeout(function(){finish(new Error('انتهت مهلة تحميل '+label+'.'))},timeout);
  document.head.appendChild(script);
 });
}
show('تم تشغيل الصفحة. جارٍ تحميل مكتبة الاتصال…');
loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js','مكتبة Supabase',15000,'sha384-8iyj9fdzaHyaEbnrpV+/XO7DfQDpyCLUCXjvf8ZUSCdo2V6Tl2aFEkgp+PKsaN+p')
.then(function(){show('تم تحميل المكتبة. جارٍ إعداد الاتصال…');return loadScript('supabase-config.js?v=20261125-review1','إعداد الاتصال',12000)})
.then(function(){show('تم إعداد الاتصال. جارٍ تحميل الدرس…');return loadScript('lesson-reader.js?v=20261125-review1','عارض الدرس',12000)})
.catch(function(error){console.error('[GoSVT inline reader bootstrap]',error);show((error&&error.message?error.message:'تعذر تشغيل العارض')+' يرجى إعادة المحاولة أو إرسال رسالة الخطأ إلى الإدارة.')});
})();
