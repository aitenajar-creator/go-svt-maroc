'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const loader = fs.readFileSync(path.join(ROOT, 'training-access.js'), 'utf8');

test('training-access loader never restores lessons via document.write', () => {
  assert.doesNotMatch(loader, /document\.(open|write|close)\s*\(/);
});

test('training-access loader keeps the archived gate-script filtering', () => {
  assert.match(loader, /training-access\\\.js\|supabase-config\\\.js/);
  assert.match(loader, /training-auth-pending/);
  assert.match(loader, /classList\.remove\('training-auth-pending'\)/);
});

test('training-access loader adopts the parsed document and recreates its scripts in order', () => {
  assert.match(loader, /document\.importNode\(doc\.documentElement, true\)/);
  assert.match(loader, /document\.replaceChild\(newRoot, document\.documentElement\)/);
  assert.match(loader, /gosvt-restored-script/);
  assert.match(loader, /document\.createElement\('script'\)/);
  assert.match(loader, /placeholders\[i\]\.replaceWith\(script\)/);
  // Classic external scripts are awaited so execution order is preserved.
  assert.match(loader, /await waitForScript\(script\)/);
  assert.match(loader, /await waitForScript\(liveLanguageScript\)/);
});

test('training-access loader keeps language-system reset and hash restore', () => {
  assert.match(loader, /window\.__GOSVT_LANGUAGE_SYSTEM__ = false/);
  assert.match(loader, /language-system\.js\?v=20261210-english-dictionary-v14/);
  assert.match(loader, /requestedHash/);
});

test('training-access loader falls back to blob navigation only when DOM adoption fails', () => {
  assert.match(loader, /URL\.createObjectURL\(new Blob\(\[fallbackHtml\]/);
  assert.match(loader, /catch \(adoptionError\)/);
});

test('all training stubs and the generator template pin the same loader version', () => {
  const workflow = fs.readFileSync(
    path.join(ROOT, '.github/workflows/sync-professional-training.yml'), 'utf8');
  const template = workflow.match(/training-access\.js\?v=[\w-]+/);
  assert.ok(template, 'generator template must pin a training-access version');

  const trainingDir = path.join(ROOT, 'training');
  const stubs = fs.readdirSync(trainingDir).filter((name) => name.endsWith('.html')).sort();
  assert.equal(stubs.length, 68);
  for (const stub of stubs) {
    const html = fs.readFileSync(path.join(trainingDir, stub), 'utf8');
    const refs = html.match(/training-access\.js\?v=[\w-]+/g) || [];
    assert.deepEqual(refs, [template[0]], stub + ' must reference the templated loader version exactly once');
  }
});
