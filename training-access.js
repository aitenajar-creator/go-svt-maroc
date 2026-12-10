/* GO SVT Maroc — authenticated loader for private professional-training HTML.
   Public training routes contain only this loader; source lessons live in private Supabase Storage. */
(function () {
  'use strict';
  const root = document.documentElement;
  const client = window.supabaseClient;
  const file = decodeURIComponent(window.location.pathname.split('/').pop() || 'index.html');
  const login = '/professional-exam/?next=' + encodeURIComponent(window.location.pathname + window.location.search + window.location.hash);

  function showError(message) {
    root.classList.remove('training-auth-pending');
    document.body.innerHTML = '<main style="max-width:680px;margin:10vh auto;padding:28px;font:18px/1.9 Times New Roman,serif;color:#203243;background:#fff;border:1px solid #dbe4e8;border-radius:14px"><h2 style="color:#155b70">تعذر فتح مادة المراجعة</h2><p>' + message + '</p><p><a href="/training/">العودة إلى مكتبة المراجعة</a></p></main>';
  }
  if (!client || !client.auth || !client.functions) {
    window.location.replace(login);
    return;
  }

  client.auth.getUser().then(async function (authResult) {
    if (authResult.error || !authResult.data || !authResult.data.user) {
      window.location.replace(login);
      return;
    }
    const result = await client.functions.invoke('professional-training-access', { body: { file: file } });
    if (result.error || !result.data || !result.data.signedUrl) {
      throw new Error((result.data && result.data.error) || 'لم يتم الحصول على رابط آمن للمادة.');
    }
    const response = await fetch(result.data.signedUrl, { cache: 'no-store' });
    if (!response.ok) throw new Error('تعذر تحميل ملف المراجعة (' + response.status + ').');
    const html = await response.text();
    if (!/^\s*<!doctype html|^\s*<html/i.test(html)) throw new Error('صيغة ملف المراجعة غير صالحة.');
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    doc.querySelectorAll('script').forEach(function (script) {
      const src = script.getAttribute('src') || '';
      const code = script.textContent || '';
      // The archived source pages contain an old inline gate bootstrap. If it
      // runs after the private page is restored, it re-adds the pending class
      // and hides the entire page forever.
      if (/training-access\.js|supabase-config\.js/.test(src) || /training-auth-pending/.test(code)) {
        script.remove();
      }
    });
    doc.querySelectorAll('base').forEach(function (base) { base.remove(); });
    const base = doc.createElement('base');
    base.href = window.location.href.split('#')[0].split('?')[0];
    doc.head.prepend(base);
    // The public wrapper is replaced below by the private lesson document.
    // Reset the global guard and install the language system in the restored
    // document so the selected Arabic/French/English preference survives.
    window.__GOSVT_LANGUAGE_SYSTEM__ = false;
    const languageScript = doc.createElement('script');
    languageScript.src = '/language-system.js?v=20261210-english-dictionary-v13';
    languageScript.defer = true;
    doc.head.appendChild(languageScript);
    doc.documentElement.classList.remove('training-auth-pending');
    const requestedHash = window.location.hash;
    document.open();
    document.write('<!doctype html>\n' + doc.documentElement.outerHTML);
    document.close();
    // Ensure no legacy inline gate can leave the restored document obscured.
    document.documentElement.classList.remove('training-auth-pending');
    if (requestedHash && window.location.hash !== requestedHash) {
      window.location.hash = requestedHash;
    }
  }).catch(function (error) {
    console.error('Private training loader:', error);
    showError('تحقق من اتصالك بالإنترنت ومن صلاحية جلستك، ثم أعد المحاولة. إذا استمرت المشكلة فقد تكون المادة غير متاحة مؤقتاً.');
  });
})();
