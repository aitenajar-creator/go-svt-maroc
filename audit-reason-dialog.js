(function () {
  'use strict';

  if (window.GOSVTAuditDialog) return;

  let counter = 0;
  let stylesAdded = false;

  function ensureStyles() {
    if (stylesAdded || document.getElementById('gosvt-audit-dialog-styles')) return;
    stylesAdded = true;
    const style = document.createElement('style');
    style.id = 'gosvt-audit-dialog-styles';
    style.textContent = [
      'dialog.gosvt-audit-dialog{border:0;border-radius:16px;padding:0;width:min(92vw,520px);max-height:90vh;overflow:auto;background:#fff;color:#183b2d;box-shadow:0 24px 70px rgba(9,28,20,.28);font-family:inherit;font-size:1rem}',
      'dialog.gosvt-audit-dialog::backdrop{background:rgba(9,28,20,.55)}',
      '.gosvt-audit-dialog-form{display:grid;gap:14px;padding:22px}',
      '.gosvt-audit-dialog-title{margin:0;font-size:1.15rem;line-height:1.5}',
      '.gosvt-audit-dialog-message{margin:0;color:#4b6155;line-height:1.75}',
      '.gosvt-audit-dialog-field{display:grid;gap:6px}',
      '.gosvt-audit-dialog-field label{font-size:.9rem;font-weight:700;line-height:1.6}',
      '.gosvt-audit-dialog-field textarea{box-sizing:border-box;width:100%;min-height:112px;resize:vertical;border:1px solid #b9ccc1;border-radius:10px;padding:11px;background:#fff;color:#183b2d;font:inherit;line-height:1.7}',
      '.gosvt-audit-dialog-field textarea:focus-visible{outline:3px solid rgba(23,107,73,.28);outline-offset:1px;border-color:#176b49}',
      '.gosvt-audit-dialog-error{margin:0;color:#a32c35;font-size:.9rem;font-weight:700;line-height:1.6}',
      '.gosvt-audit-dialog-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:9px}',
      '.gosvt-audit-dialog-actions button{border:0;border-radius:10px;padding:10px 16px;font:inherit;font-weight:700;font-size:.92rem;line-height:1.4;cursor:pointer}',
      '.gosvt-audit-dialog-actions button:focus-visible{outline:3px solid rgba(23,107,73,.35);outline-offset:2px}',
      '.gosvt-audit-dialog-cancel{background:#e9f1ec;color:#183b2d}',
      '.gosvt-audit-dialog-confirm{background:#176b49;color:#fff}'
    ].join('\n');
    document.head.append(style);
  }

  function openAuditDialog(options) {
    options = options || {};
    ensureStyles();
    const previousFocus = document.activeElement;
    const confirmOnly = options.confirmOnly === true;
    const noticeOnly = options.noticeOnly === true;
    const minLength = Number.isFinite(Number(options.minLength)) ? Math.max(0, Number(options.minLength)) : 0;
    const maxLength = Number.isFinite(Number(options.maxLength)) ? Math.max(minLength, Number(options.maxLength)) : 0;

    return new Promise(resolve => {
      const uid = 'gosvt-audit-dialog-' + (++counter);
      const titleId = uid + '-title';
      const messageId = uid + '-message';
      const errorId = uid + '-error';

      const dialog = document.createElement('dialog');
      dialog.className = 'gosvt-audit-dialog';
      dialog.setAttribute('aria-modal', 'true');
      dialog.setAttribute('aria-labelledby', titleId);
      dialog.setAttribute('aria-describedby', (confirmOnly || noticeOnly) ? messageId : messageId + ' ' + errorId);

      const form = document.createElement('form');
      form.className = 'gosvt-audit-dialog-form';
      form.noValidate = true;

      const heading = document.createElement('h2');
      heading.className = 'gosvt-audit-dialog-title';
      heading.id = titleId;
      heading.textContent = options.title || '';

      const message = document.createElement('p');
      message.className = 'gosvt-audit-dialog-message';
      message.id = messageId;
      message.textContent = options.message || '';
      if (!options.message) message.hidden = true;

      let textarea = null;
      let error = null;

      if (!confirmOnly && !noticeOnly) {
        const field = document.createElement('div');
        field.className = 'gosvt-audit-dialog-field';

        const label = document.createElement('label');
        label.htmlFor = uid + '-reason';
        label.textContent = options.label || '';

        textarea = document.createElement('textarea');
        textarea.id = uid + '-reason';
        textarea.rows = 4;
        textarea.value = options.value || '';
        if (minLength) textarea.minLength = minLength;
        if (maxLength) textarea.maxLength = maxLength;

        error = document.createElement('p');
        error.className = 'gosvt-audit-dialog-error';
        error.id = errorId;
        error.setAttribute('role', 'alert');
        error.textContent = '';
        error.hidden = true;

        field.append(label, textarea);
        form.append(field, error);
      }

      const actions = document.createElement('div');
      actions.className = 'gosvt-audit-dialog-actions';

      const cancelButton = document.createElement('button');
      cancelButton.type = 'button';
      cancelButton.className = 'gosvt-audit-dialog-cancel';
      cancelButton.textContent = options.cancelLabel || 'Cancel';
      cancelButton.hidden = noticeOnly;

      const confirmButton = document.createElement('button');
      confirmButton.type = 'submit';
      confirmButton.className = 'gosvt-audit-dialog-confirm';
      confirmButton.textContent = options.confirmLabel || 'Confirm';

      actions.append(cancelButton, confirmButton);
      form.prepend(heading, message);
      form.append(actions);
      dialog.append(form);
      document.body.append(dialog);

      let settled = false;
      let errorText = options.errorMessage || '';
      const cancelValue = () => noticeOnly ? undefined : confirmOnly ? false : null;

      function showError(text) {
        errorText = text;
        if (!error) return;
        error.textContent = text;
        error.hidden = !text;
      }

      function finish(value) {
        if (settled) return;
        settled = true;
        dialog.removeEventListener('cancel', onCancel);
        dialog.removeEventListener('close', onClose);
        if (dialog.open) dialog.close();
        dialog.remove();
        if (previousFocus && typeof previousFocus.focus === 'function' && document.contains(previousFocus)) {
          previousFocus.focus();
        }
        resolve(value);
      }

      function onCancel(event) {
        event.preventDefault();
        finish(cancelValue());
      }

      function onClose() {
        if (!settled) finish(cancelValue());
      }

      form.addEventListener('submit', event => {
        event.preventDefault();
        if (noticeOnly) {
          finish(undefined);
          return;
        }
        if (confirmOnly) {
          finish(true);
          return;
        }
        const value = textarea.value.trim();
        if ((minLength && value.length < minLength) || (maxLength && value.length > maxLength)) {
          showError(errorText || options.errorMessage || '');
          textarea.focus();
          return;
        }
        finish(value);
      });

      if (textarea) {
        textarea.addEventListener('input', () => {
          if (error && !error.hidden) showError('');
        });
      }

      cancelButton.addEventListener('click', () => finish(cancelValue()));
      dialog.addEventListener('cancel', onCancel);
      dialog.addEventListener('close', onClose);

      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      if (confirmOnly) cancelButton.focus();
      else if (noticeOnly) confirmButton.focus();
      else textarea.focus();
    });
  }

  function confirmAuditDialog(options) {
    return openAuditDialog(Object.assign({}, options || {}, { confirmOnly: true }));
  }

  function noticeAuditDialog(options) {
    return openAuditDialog(Object.assign({}, options || {}, { noticeOnly: true }));
  }

  window.GOSVTAuditDialog = { open: openAuditDialog, confirm: confirmAuditDialog, notice: noticeAuditDialog };
})();
