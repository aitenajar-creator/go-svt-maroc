'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { root } = require('./helpers.cjs');

function loadOverview() {
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'student-platform-lab-overview.js'), 'utf8'), context);
  return context.window.GoSVTPlatformLabOverview;
}

test('student space loads the digital lab overview between guided labs and the platform controller', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const overview = html.indexOf('student-platform-lab-overview.js');
  assert.ok(overview > html.indexOf('student-platform-labs.js'));
  assert.ok(overview < html.indexOf('student-platform.js'));
  assert.match(html, /student-platform-lab-overview\.js\?v=20261230-digital-labs-v1/);
  assert.match(html, /student-platform\.css\?v=20261230-digital-labs-v1/);
  const css = fs.readFileSync(path.join(root, 'student-platform.css'), 'utf8');
  assert.ok(css.includes('.sp-digital-lab-grid'));
  assert.ok(css.includes('.sp-digital-progress-list'));
  const platform = fs.readFileSync(path.join(root, 'student-platform.js'), 'utf8');
  assert.ok(platform.includes('GoSVTPlatformLabOverview'));
  assert.ok(platform.includes('digitalLabOverview()'));
  assert.ok(platform.includes('digitalLabProgress()'));
  const store = fs.readFileSync(path.join(root, 'student-platform-store.js'), 'utf8');
  assert.ok(store.includes('function cleanLabEvent(event,studentId)'));
  assert.ok(store.includes('physiology:'));
  assert.ok(store.includes('molecular:'));
  for (const file of ['student-physiology-lab-progress.js', 'student-molecular-lab-progress.js']) {
    const code = fs.readFileSync(path.join(root, file), 'utf8');
    assert.ok(code.includes("NOTICE_KEY = 'gosvt-laboratory-notice'"), file + ' publishes the shared lab notice key');
    assert.ok(code.includes('notifyPlatform('), file + ' notifies the student space');
    assert.ok(!/service_role|password|access_token/i.test(code), file + ' contains no secrets');
  }
});

test('digital lab summary accepts completed units, best quiz scores and ignores invalid payloads', () => {
  const overview = loadOverview();
  assert.equal(overview.labs.length, 2);
  const empty = overview.summarize([]);
  assert.equal(empty['physiology:digestive'].completed, false);
  assert.equal(empty['molecular:plant'].completed, false);
  assert.equal(empty['molecular:plant'].bestScore, null);

  const summary = overview.summarize([
    { event_kind: 'lab', resource_key: 'physiology:digestive', payload: { source: 'physiology-lab', kind: 'journey-complete', stagesVisited: 5 } },
    { event_kind: 'lab', resource_key: 'physiology:respiratory', payload: { source: 'physiology-lab', kind: 'quiz-complete', score: 2, total: 3, stagesVisited: 4 } },
    { event_kind: 'lab', resource_key: 'molecular:plant', payload: { source: 'molecular-lab', kind: 'model-complete', partsExplored: 6, totalParts: 6 } },
    { event_kind: 'lab', resource_key: 'molecular:animal', payload: { source: 'molecular-lab', kind: 'model-complete', partsExplored: 2, totalParts: 5 } },
    { event_kind: 'lab', resource_key: 'physiology:respiratory', payload: { source: 'wrong-source', kind: 'quiz-complete', score: 3, total: 3, stagesVisited: 4 } },
    { event_kind: 'lab', resource_key: 'molecular:unknown', payload: { source: 'molecular-lab', kind: 'model-complete', partsExplored: 9 } }
  ]);
  assert.equal(summary['physiology:digestive'].completed, true);
  assert.equal(summary['physiology:respiratory'].completed, true);
  assert.equal(summary['physiology:respiratory'].bestScore, 2);
  assert.equal(summary['physiology:respiratory'].bestTotal, 3);
  assert.equal(summary['molecular:plant'].completed, true);
  assert.equal(summary['molecular:animal'].completed, false);
  assert.equal(summary['molecular:dna'].completed, false);

  const clamped = overview.summarize([
    { event_kind: 'lab', resource_key: 'physiology:respiratory', payload: { source: 'physiology-lab', kind: 'quiz-complete', score: 999, total: 3, stagesVisited: 999 } }
  ]);
  assert.equal(clamped['physiology:respiratory'].bestScore, 3);
  assert.equal(clamped['physiology:respiratory'].bestTotal, 3);
  assert.equal(clamped['physiology:respiratory'].completed, true);
});

test('digital lab overview renders both lab links, unit states and completed progress panel', () => {
  const overview = loadOverview();
  const events = [
    { event_kind: 'lab', resource_key: 'physiology:digestive', payload: { source: 'physiology-lab', kind: 'quiz-complete', score: 3, total: 3, stagesVisited: 5 } },
    { event_kind: 'lab', resource_key: 'molecular:plant', payload: { source: 'molecular-lab', kind: 'model-complete', partsExplored: 6, totalParts: 6 } }
  ];
  const html = overview.renderOverview(events);
  assert.ok(html.includes('data-digital-labs'));
  assert.ok(html.includes('data-digital-lab="physiology"'));
  assert.ok(html.includes('data-digital-lab="molecular"'));
  assert.ok(html.includes('href="/student-physiology-lab.html"'));
  assert.ok(html.includes('href="/student-molecular-lab.html"'));
  assert.ok(html.includes('2 / 5 وحدات مكتملة'));
  assert.match(html, /class="sp-digital-lab-item is-done" data-lab-unit="physiology:digestive"/);
  assert.match(html, /class="sp-digital-lab-item" data-lab-unit="molecular:dna"/);
  assert.ok(html.includes('أفضل نتيجة 3/3'));
  const progress = overview.renderProgress(events);
  assert.ok(progress.includes('class="sp-panel sp-digital-progress-panel"'));
  assert.equal((progress.match(/sp-digital-progress-item/g) || []).length, 2);
  assert.ok(progress.includes('الخلية النباتية'));
  assert.ok(progress.includes('الجهاز الهضمي'));
  const emptyProgress = overview.renderProgress([]);
  assert.ok(emptyProgress.includes('ابدأ بوحدة واحدة'));
  assert.ok(emptyProgress.includes('0 / 5'));
});
