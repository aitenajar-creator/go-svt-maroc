/* GO SVT Maroc — shared sign-in gate for professional training pages.
   This is a navigation/UI gate only; static HTML remains publicly retrievable on GitHub Pages. */
(function () {
  'use strict';
  const root = document.documentElement;
  const client = window.supabaseClient;
  const current = window.location.pathname + window.location.search + window.location.hash;
  const login = '/professional-exam/?next=' + encodeURIComponent(current);
  function requireLogin() { window.location.replace(login); }
  if (!client || !client.auth || typeof client.auth.getUser !== 'function') {
    requireLogin();
    return;
  }
  client.auth.getUser().then(function (result) {
    if (result.error || !result.data || !result.data.user) {
      requireLogin();
      return;
    }
    root.classList.remove('training-auth-pending');
  }).catch(requireLogin);
})();
