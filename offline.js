'use strict';
// Offline fallback page: retry button (registered here instead of an
// inline onclick attribute so the page carries no inline handlers).
document.getElementById('offline-reload')?.addEventListener('click', () => location.reload());
