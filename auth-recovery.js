/* Shared password recovery helper for teacher and virtual-school portals. */
(function () {
  'use strict';

  if (window.GOSVTAuthRecovery) return;

  const handledClients = new WeakSet();

  function lang() {
    return document.documentElement.lang === 'fr' ? 'fr' : 'ar';
  }

  function text(ar, fr) {
    return lang() === 'fr' ? fr : ar;
  }

  function ensureResetStyles() {
    if (document.getElementById('gosvt-auth-reset-styles')) return;
    const style = document.createElement('style');
    style.id = 'gosvt-auth-reset-styles';
    style.textContent = [
      'dialog.gosvt-auth-reset-dialog{border:0;border-radius:16px;padding:0;width:min(92vw,480px);max-height:92vh;overflow:auto;background:#fff;color:#183b2d;box-shadow:0 24px 70px rgba(9,28,20,.28);font-family:inherit;font-size:1rem}',
      'dialog.gosvt-auth-reset-dialog::backdrop{background:rgba(9,28,20,.55)}',
      '.gosvt-auth-reset-form{display:grid;gap:13px;padding:22px}',
      '.gosvt-auth-reset-title{margin:0;font-size:1.15rem;line-height:1.5}',
      '.gosvt-auth-reset-message{margin:0;color:#4b6155;line-height:1.75}',
      '.gosvt-auth-reset-field{display:grid;gap:6px;font-size:.9rem;font-weight:700}',
      '.gosvt-auth-reset-field input{box-sizing:border-box;width:100%;border:1px solid #b9ccc1;border-radius:10px;padding:11px;background:#fff;color:#183b2d;font:inherit}',
      '.gosvt-auth-reset-field input:focus-visible{outline:3px solid rgba(23,107,73,.28);outline-offset:1px;border-color:#176b49}',
      '.gosvt-auth-reset-error{margin:0;color:#a32c35;font-size:.9rem;font-weight:700;line-height:1.6}',
      '.gosvt-auth-reset-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:9px}',
      '.gosvt-auth-reset-actions button{border:0;border-radius:10px;padding:10px 16px;font:inherit;font-weight:700;font-size:.92rem;cursor:pointer}',
      '.gosvt-auth-reset-cancel{background:#e9f1ec;color:#183b2d}',
      '.gosvt-auth-reset-save{background:#176b49;color:#fff}'
    ].join('\n');
    document.head.append(style);
  }

  function ensureLinkStyles() {
    if (document.getElementById('gosvt-auth-forgot-styles')) return;
    const style = document.createElement('style');
    style.id = 'gosvt-auth-forgot-styles';
    style.textContent = '.auth-forgot-link{display:block;width:100%;box-sizing:border-box;margin-top:8px;padding:8px 0;border:0;background:none;color:#176b49;font:inherit;font-weight:700;text-decoration:underline;text-align:center;cursor:pointer}.auth-forgot-link:focus-visible{outline:3px solid rgba(23,107,73,.28);outline-offset:2px;border-radius:6px}.auth-forgot-link:disabled{opacity:.55;cursor:wait}';
    document.head.append(style);
  }

  function openPasswordResetDialog(client, onDone) {
    ensureResetStyles();
    const previousFocus = document.activeElement;
    return new Promise(resolve => {
      const dialog = document.createElement('dialog');
      dialog.className = 'gosvt-auth-reset-dialog';
      dialog.setAttribute('aria-modal', 'true');
      const titleId = 'gosvt-auth-reset-title';
      dialog.setAttribute('aria-labelledby', titleId);

      const form = document.createElement('form');
      form.className = 'gosvt-auth-reset-form';
      form.noValidate = true;

      const heading = document.createElement('h2');
      heading.className = 'gosvt-auth-reset-title';
      heading.id = titleId;
      heading.textContent = text('تعيين كلمة مرور جديدة', 'Définir un nouveau mot de passe');

      const message = document.createElement('p');
      message.className = 'gosvt-auth-reset-message';
      message.textContent = text('اختر كلمة مرور جديدة من 8 أحرف على الأقل لحسابك.', 'Choisissez un nouveau mot de passe d’au moins 8 caractères pour votre compte.');

      const passwordLabel = document.createElement('label');
      passwordLabel.className = 'gosvt-auth-reset-field';
      passwordLabel.textContent = text('كلمة المرور الجديدة', 'Nouveau mot de passe');
      const passwordInput = document.createElement('input');
      passwordInput.id = 'gosvt-auth-reset-password';
      passwordInput.type = 'password';
      passwordInput.autocomplete = 'new-password';
      passwordInput.minLength = 8;
      passwordInput.required = true;
      passwordLabel.append(passwordInput);

      const confirmLabel = document.createElement('label');
      confirmLabel.className = 'gosvt-auth-reset-field';
      confirmLabel.textContent = text('تأكيد كلمة المرور', 'Confirmer le mot de passe');
      const confirmInput = document.createElement('input');
      confirmInput.id = 'gosvt-auth-reset-confirm';
      confirmInput.type = 'password';
      confirmInput.autocomplete = 'new-password';
      confirmInput.minLength = 8;
      confirmInput.required = true;
      confirmLabel.append(confirmInput);

      const error = document.createElement('p');
      error.className = 'gosvt-auth-reset-error';
      error.setAttribute('role', 'alert');
      error.hidden = true;

      const actions = document.createElement('div');
      actions.className = 'gosvt-auth-reset-actions';
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'gosvt-auth-reset-cancel';
      cancel.textContent = text('إلغاء', 'Annuler');
      const save = document.createElement('button');
      save.type = 'submit';
      save.className = 'gosvt-auth-reset-save';
      save.textContent = text('حفظ كلمة المرور', 'Enregistrer');
      actions.append(cancel, save);
      form.append(heading, message, passwordLabel, confirmLabel, error, actions);
      dialog.append(form);
      document.body.append(dialog);

      let settled = false;
      const finish = value => {
        if (settled) return;
        settled = true;
        if (dialog.open) dialog.close();
        dialog.remove();
        if (previousFocus && typeof previousFocus.focus === 'function' && document.contains(previousFocus)) previousFocus.focus();
        resolve(value);
      };
      const showError = value => { error.textContent = value; error.hidden = !value; };

      form.addEventListener('submit', async event => {
        event.preventDefault();
        const password = passwordInput.value;
        const confirmation = confirmInput.value;
        if (password.length < 8) {
          showError(text('يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.', 'Le mot de passe doit contenir au moins 8 caractères.'));
          passwordInput.focus();
          return;
        }
        if (password !== confirmation) {
          showError(text('كلمتا المرور غير متطابقتين.', 'Les deux mots de passe ne correspondent pas.'));
          confirmInput.focus();
          return;
        }
        save.disabled = true;
        cancel.disabled = true;
        try {
          const { error: updateError } = await client.auth.updateUser({ password });
          if (updateError) throw updateError;
          finish({ saved: true });
          if (typeof onDone === 'function') await onDone();
        } catch (err) {
          save.disabled = false;
          cancel.disabled = false;
          showError(err && err.message ? err.message : text('تعذر تحديث كلمة المرور.', 'Impossible de mettre à jour le mot de passe.'));
        }
      });
      cancel.addEventListener('click', () => finish({ saved: false }));
      dialog.addEventListener('cancel', event => { event.preventDefault(); finish({ saved: false }); });
      dialog.addEventListener('close', () => finish({ saved: false }));
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      passwordInput.focus();
    });
  }

  function cleanRecoveryUrl() {
    return window.location.pathname + window.location.search;
  }

  function attach(options) {
    options = options || {};
    const client = options.client;
    const form = document.getElementById(options.formId);
    const emailInput = document.getElementById(options.emailId);
    const message = options.messageId ? document.getElementById(options.messageId) : null;
    if (!client || !client.auth || !form || !emailInput) return null;

    if (!handledClients.has(client.auth)) {
      handledClients.add(client.auth);
      let resetInProgress = false;
      const handleRecovery = async () => {
        if (resetInProgress) return;
        resetInProgress = true;
        const result = await openPasswordResetDialog(client, async () => {
          try { await client.auth.signOut(); } catch (_) {}
          window.location.replace(cleanRecoveryUrl());
        });
        resetInProgress = false;
        if (!result || !result.saved) {
          try { await client.auth.signOut(); } catch (_) {}
          window.location.replace(cleanRecoveryUrl());
        }
      };
      client.auth.onAuthStateChange(event => {
        if (event === 'PASSWORD_RECOVERY') setTimeout(handleRecovery, 0);
      });
      if (/[?#&]type=recovery(?:&|$)/.test(window.location.hash + window.location.search)) setTimeout(handleRecovery, 0);
    }

    if (!document.getElementById(options.forgotId)) {
      ensureLinkStyles();
      const forgot = document.createElement('button');
      forgot.type = 'button';
      forgot.id = options.forgotId;
      forgot.className = options.linkClass || 'auth-forgot-link';
      forgot.textContent = text('نسيت كلمة المرور؟', 'Mot de passe oublié ?');
      const submit = form.querySelector('[type="submit"]');
      if (submit && submit.parentNode) submit.insertAdjacentElement('afterend', forgot);
      else form.append(forgot);
      forgot.addEventListener('click', async () => {
        const dialog = window.GOSVTAuditDialog;
        if (!dialog || typeof dialog.open !== 'function') return;
        const value = await dialog.open({
          title: text('استعادة كلمة المرور', 'Réinitialiser le mot de passe'),
          message: text('أدخل بريدك الإلكتروني لإرسال رابط إعادة تعيين كلمة المرور.', 'Saisissez votre adresse e-mail pour recevoir un lien de réinitialisation.'),
          label: text('البريد الإلكتروني', 'Adresse e-mail'),
          value: emailInput.value.trim(),
          confirmLabel: text('إرسال الرابط', 'Envoyer le lien'),
          cancelLabel: text('إلغاء', 'Annuler'),
          errorMessage: text('أدخل بريداً إلكترونياً صالحاً.', 'Veuillez saisir une adresse e-mail valide.')
        });
        if (!value) return;
        const emailValue = value.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue)) {
          if (message) { message.classList.remove('error'); message.textContent = text('أدخل بريداً إلكترونياً صالحاً.', 'Adresse e-mail invalide.'); }
          return;
        }
        forgot.disabled = true;
        try {
          const redirectTo = typeof options.redirectTo === 'function' ? options.redirectTo() : window.location.origin + window.location.pathname;
          const { error } = await client.auth.resetPasswordForEmail(emailValue, { redirectTo });
          if (error) throw error;
          if (message) {
            message.classList.remove('error');
            message.textContent = text('إذا كان هذا البريد مسجلاً فستصلك رسالة تحتوي رابط إعادة تعيين كلمة المرور.', 'Si cette adresse est enregistrée, un e-mail contenant le lien de réinitialisation sera envoyé.');
          }
        } catch (err) {
          if (message) {
            message.classList.add('error');
            message.textContent = err && err.message ? err.message : text('تعذر إرسال رابط الاستعادة.', 'Impossible d’envoyer le lien de réinitialisation.');
          }
        } finally {
          forgot.disabled = false;
        }
      });
    }
    return true;
  }

  window.GOSVTAuthRecovery = { attach, openPasswordResetDialog };
})();
