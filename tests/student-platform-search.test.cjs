const test = require('node:test');
const assert = require('node:assert/strict');
const Domain = require('../student-platform-domain.js');

test('Arabic search ignores hamza, diacritics and common letter variants', () => {
  const resource = {
    type: 'cours',
    title: 'آليات امتصاص الماء والأملاح المعدنية',
    original_title: 'Mécanismes d’absorption de l’eau',
  };
  assert.equal(Domain.matchesSearch(resource, 'اليات امتصاص الماء'), true);
  assert.equal(Domain.matchesSearch(resource, 'امتصاص الاملاح المعدنيه'), true);
  assert.equal(Domain.matchesSearch(resource, 'مِيَاه'), false);
});

test('search is accent-insensitive and matches all terms independent of order', () => {
  const resource = {
    type: 'cours',
    title: 'Chapitre 2 : Les échanges gazeux chlorophylliens',
    year: 2025,
  };
  assert.equal(Domain.matchesSearch(resource, 'chlorophylliens échanges'), true);
  assert.equal(Domain.matchesSearch(resource, 'echanges gazeux 2025'), true);
  assert.equal(Domain.matchesSearch(resource, 'échanges cellule'), false);
});

test('Arabic and Latin digit forms normalize consistently', () => {
  assert.equal(Domain.normalize('السنة ٢٠٢٥'), Domain.normalize('السنة 2025'));
});


test('search normalization collapses repeated whitespace and line breaks', () => {
  assert.equal(Domain.normalize('  درس   علمي\\n  مهم  '), Domain.normalize('درس علمي مهم'));
  const resource = { type: 'cours', title: 'التبادلات الغازية اليخضورية' };
  assert.equal(Domain.matchesSearch(resource, 'التبادلات\\n  الغازية'), true);
});
