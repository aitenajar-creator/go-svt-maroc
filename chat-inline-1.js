(()=>{'use strict';
function showChatBootError(message){
const login=document.getElementById('login'),messaging=document.getElementById('messaging'),status=document.getElementById('login-status');
if(login)login.classList.remove('hidden');
if(messaging)messaging.classList.add('hidden');
if(status)status.textContent='تعذر تشغيل واجهة المحادثات: '+(message||'خطأ غير معروف')+' — حدّث الصفحة أو افتحها من جديد.';
}
window.addEventListener('error',event=>showChatBootError(event.message||'تعذر تحميل أحد ملفات الصفحة'));
window.addEventListener('unhandledrejection',event=>showChatBootError(event.reason?.message||String(event.reason||'فشل طلب غير متوقع')));
})();
