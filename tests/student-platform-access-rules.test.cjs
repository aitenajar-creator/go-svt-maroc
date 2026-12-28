const test = require('node:test');
const assert = require('node:assert/strict');
const Domain = require('../student-platform-domain.js');

test('student profiles require a valid level, track and id', () => {
  assert.equal(Domain.profile({ id: 'p1', role: 'student', study_level: '1BAC', study_track: '1BACSE' }).track, '1BACSE');
  assert.equal(Domain.profile({ id: 'p1', role: 'admin', study_level: '1BAC', study_track: '1BACSE' }), null);
  assert.equal(Domain.profile({ role: 'student', study_level: '1BAC', study_track: '1BACSE' }), null);
  assert.equal(Domain.profile({ id: 'p1', role: 'student', study_level: '1BAC', study_track: '2BACSVT' }), null);
});

test('resource access is restricted to matching level and track unless shared skill', () => {
  const learner = { id: 'p1', level: '1BAC', track: '1BACSE' };
  assert.equal(Domain.allowed({ level: '1BAC', tracks: ['1BACSE'] }, learner), true);
  assert.equal(Domain.allowed({ level: '1BAC', tracks: ['1BACSM'] }, learner), false);
  assert.equal(Domain.allowed({ level: '2BAC', tracks: ['1BACSE'] }, learner), false);
  assert.equal(Domain.allowed({ scope: 'shared-skill' }, learner), true);
  assert.equal(Domain.allowed({ level: '1BAC', tracks: ['1BACSE'], is_published: false }, learner), false);
});

test('resource URL guard rejects unsafe schemes and credentials', () => {
  assert.equal(Domain.safeUrl('javascript:alert(1)'), '');
  assert.equal(Domain.safeUrl('data:text/html,unsafe'), '');
  assert.equal(Domain.safeUrl('https://user:pass@example.com/file'), '');
  assert.equal(Domain.safeUrl('https://example.com/file'), 'https://example.com/file');
  assert.equal(Domain.safeUrl('/cours/lesson.pdf'), 'https://gosvtmaroc.com/cours/lesson.pdf');
});


test('teacher-only and unclassified shared folders are excluded from learner access', () => {
  const learner = { id: 'p1', level: '1BAC', track: '1BACSE' };
  const matching = { level: '1BAC', tracks: ['1BACSE'] };
  assert.equal(Domain.allowed({ ...matching, type: 'fiches' }, learner), false);
  assert.equal(Domain.allowed({ ...matching, type: 'documents' }, learner), false);
  assert.equal(Domain.allowed({ ...matching, type: 'ressources' }, learner), false);
  assert.equal(Domain.allowed({ ...matching, type: 'ressources', audience: 'teacher' }, learner), false);
  assert.equal(Domain.allowed({ ...matching, type: 'ressources', audience: 'student' }, learner), true);
  assert.equal(Domain.allowed({ type: 'divers' }, learner), false);
  assert.equal(Domain.allowed({ type: 'divers', audience: 'shared' }, learner), true);
});
