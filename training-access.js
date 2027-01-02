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
  function waitForScript(element) {
    // Resolves on load/error (or after a generous safety timeout) so a slow
    // or hanging CDN script can never stall restoration of the lesson.
    return new Promise(function (resolve) {
      const done = function () { resolve(); };
      element.addEventListener('load', done, { once: true });
      element.addEventListener('error', done, { once: true });
      setTimeout(done, 10000);
    });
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
    languageScript.src = '/language-system.js?v=20261210-english-dictionary-v14';
    languageScript.defer = true;
    doc.head.appendChild(languageScript);
    const requestedHash = window.location.hash;
    // Fallback only: if DOM adoption below ever fails, navigate to a blob
    // copy of the cleaned lesson (with its original scripts intact) rather
    // than failing closed. The normal path never uses document.write,
    // which async code after parsing may not safely rely on.
    const fallbackHtml = '<!doctype html>\n' + doc.documentElement.outerHTML;
    // Swap the surviving scripts for placeholders. Scripts created by the
    // HTML parser inside a DOMParser document never execute when inserted
    // into the live document, so after adoption each placeholder is
    // replaced by a freshly created script element (same attributes and
    // text, in the original document order).
    const restoredScripts = [];
    doc.querySelectorAll('script').forEach(function (script) {
      if (script === languageScript) return;
      const placeholder = doc.createComment('gosvt-restored-script');
      restoredScripts.push({
        attributes: Array.from(script.attributes).map(function (attr) { return [attr.name, attr.value]; }),
        text: script.textContent || ''
      });
      script.replaceWith(placeholder);
    });
    try {
      doc.documentElement.classList.remove('training-auth-pending');
      const newRoot = document.importNode(doc.documentElement, true);
      document.replaceChild(newRoot, document.documentElement);
      // Ensure no legacy inline gate can leave the restored document obscured.
      document.documentElement.classList.remove('training-auth-pending');
      const placeholders = [];
      const walker = document.createTreeWalker(newRoot, NodeFilter.SHOW_COMMENT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.data === 'gosvt-restored-script') placeholders.push(node);
      }
      const liveLanguageScript = document.createElement('script');
      liveLanguageScript.src = '/language-system.js?v=20261210-english-dictionary-v14';
      document.head.appendChild(liveLanguageScript);
      await waitForScript(liveLanguageScript);
      for (let i = 0; i < placeholders.length && i < restoredScripts.length; i++) {
        const spec = restoredScripts[i];
        const script = document.createElement('script');
        spec.attributes.forEach(function (pair) { script.setAttribute(pair[0], pair[1]); });
        if (spec.text) script.textContent = spec.text;
        placeholders[i].replaceWith(script);
        const type = (script.getAttribute('type') || '').toLowerCase();
        const executableType = type === '' || /^(text|application)\/(x-)?(java|ecma)script$/.test(type);
        // Wait for classic external scripts so the original execution
        // order is preserved (module/data scripts are not awaited).
        if (executableType && script.getAttribute('src')) await waitForScript(script);
      }
    } catch (adoptionError) {
      console.warn('Private training DOM restore failed; falling back to blob navigation.', adoptionError);
      const fallbackUrl = URL.createObjectURL(new Blob([fallbackHtml], { type: 'text/html' }));
      window.location.replace(fallbackUrl);
      return;
    }
    if (requestedHash && window.location.hash !== requestedHash) {
      window.location.hash = requestedHash;
    }
  }).catch(function (error) {
    console.error('Private training loader:', error);
    showError('تحقق من اتصالك بالإنترنت ومن صلاحية جلستك، ثم أعد المحاولة. إذا استمرت المشكلة فقد تكون المادة غير متاحة مؤقتاً.');
  });
})();
