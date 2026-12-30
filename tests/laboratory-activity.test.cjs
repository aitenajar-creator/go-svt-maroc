'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { root } = require('./helpers.cjs');
const domain = require('../student-platform-domain.js');

function loadCatalog() {
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'laboratory-catalog.js'), 'utf8'), context);
  return context.window.GoSVTLaboratoryCatalog;
}

test('laboratory station catalog matches every interactive station on the page', () => {
  const html = fs.readFileSync(path.join(root, 'laboratory.html'), 'utf8');
  const sectionIds = [...html.matchAll(/<section class="gs-lab-section[^"]*" id="([^"]+)">/g)].map(match => match[1]);
  const catalog = loadCatalog();
  assert.equal(catalog.stations.length, 21);
  assert.deepEqual(Array.from(catalog.stations, station => station.id), sectionIds);
  assert.equal(new Set(sectionIds).size, 21);
  for (const station of catalog.stations) {
    assert.ok(station.title && station.titleFr, station.id + ' has Arabic and French titles');
    assert.ok(['TC', '1BAC', '2BAC'].includes(station.level), station.id + ' has a valid level');
    assert.equal(catalog.byId[station.id], station);
  }
});

test('laboratory related-lesson queries resolve to an available learning resource at the station level', () => {
  const catalog = JSON.parse(fs.readFileSync(path.join(root, 'student-platform-catalog.json'), 'utf8'));
  const laboratory = loadCatalog();
  const lessonTypes = new Set(['cours', 'private', 'resumes', 'exercices']);
  const lessons = catalog.resources.filter(resource => lessonTypes.has(resource.type));
  const queries = [...new Set(laboratory.stations.map(station => station.query).filter(Boolean))];
  assert.deepEqual(queries, ['وراث', 'التفاعلات', 'الضوئية', 'الجيولوجي', 'النظام البيئي', 'التوازنات', 'البيئية']);
  const linked = laboratory.stations.filter(item => item.query);
  assert.ok(linked.length >= 18, 'most stations link to at least one available learning resource');
  for (const station of linked) {
    const matches = lessons.filter(resource => domain.matchesSearch(resource, station.query) && resource.level === station.level);
    assert.ok(matches.length > 0, station.id + ' query should match a learning resource at ' + station.level);
  }
  const byId = laboratory.byId;
  assert.equal(byId['dna-pairing-lab'].query, 'وراث');
  assert.equal(byId['transcription-lab'].query, 'وراث');
  assert.equal(byId['genetics-lab'].query, 'وراث');
  assert.equal(byId['enzyme-lab'].query, 'التفاعلات');
  assert.equal(byId['ecosystem-balance'].query, 'التوازنات');
});

test('laboratory page loads activity styles and deferred catalog/activity scripts after the lab script', () => {
  const html = fs.readFileSync(path.join(root, 'laboratory.html'), 'utf8');
  assert.match(html, /laboratory-activity\.css\?v=/);
  const scripts = [...html.matchAll(/<script\b([^>]*?)src=["']([^"']+)["']([^>]*)><\/script>/gi)]
    .map(match => ({ attrs: match[1] + ' ' + match[3], src: match[2].split('?')[0] }));
  const index = src => scripts.findIndex(item => item.src === src);
  const catalogIndex = index('laboratory-catalog.js');
  const activityIndex = index('laboratory-activity.js');
  assert.ok(index('laboratory.js') >= 0);
  assert.ok(catalogIndex > index('laboratory.js'), 'catalog loads after laboratory.js');
  assert.ok(activityIndex > catalogIndex, 'activity loads after the catalog');
  assert.match(scripts[catalogIndex].attrs, /\bdefer\b/);
  assert.match(scripts[activityIndex].attrs, /\bdefer\b/);
  assert.ok(html.indexOf('laboratory-activity.css') < html.indexOf('</head>'));
});

test('laboratory activity persistence is account scoped, local-first and uses the existing safe event contract', () => {
  const code = fs.readFileSync(path.join(root, 'laboratory-activity.js'), 'utf8');
  assert.ok(code.includes("const STORAGE_PREFIX = 'gosvt-laboratory-v1:'"));
  assert.ok(code.includes("activeScope = activeUserId || 'guest'"));
  assert.ok(code.includes("from('student_learning_events')"));
  assert.ok(code.includes('upsert(batch, { onConflict: \'id\', ignoreDuplicates: true })'));
  assert.ok(code.includes("event_kind: 'lab'"));
  assert.ok(code.includes("resource_key: 'laboratory:' + stationId"));
  assert.ok(code.includes('student_id: uid') && code.includes('student_id: activeUserId'));
  assert.ok(code.includes('payload: { station: stationId, source: \'laboratory\', kind: \'station-completion\' }'));
  assert.ok(code.includes('NOTICE_KEY = \'gosvt-laboratory-notice\''));
  assert.ok(!/\b(confirm|prompt)\s*\(/.test(code), 'no blocking dialogs');
  assert.ok(!/\balert\s*\(/.test(code), 'no blocking alerts');
  assert.ok(!/service_role|password|access_token/i.test(code), 'no secrets in browser activity code');
  assert.ok(!/\.insert\(/.test(code), 'events use idempotent upserts only');
});

test('laboratory activity exposes station index and next-station navigation', () => {
  const code = fs.readFileSync(path.join(root, 'laboratory-activity.js'), 'utf8');
  assert.ok(code.includes('data-lab-next-station'));
  assert.ok(code.includes('data-lab-station-nav'));
  assert.ok(code.includes('data-lab-station-link'));
  assert.ok(code.includes('function createStationNav()'));
  assert.ok(code.includes('function goToStation(stationId)'));
  assert.ok(code.includes('function nextStationChoice()'));
  assert.ok(code.includes('scrollIntoView'));
  const css = fs.readFileSync(path.join(root, 'laboratory-activity.css'), 'utf8');
  assert.ok(css.includes('.gs-lab-station-nav'));
  assert.ok(css.includes('scroll-margin-top'));
});

test('student platform links laboratory stations, progress and deep links without breaking lesson flow', () => {
  const platform = fs.readFileSync(path.join(root, 'student-platform.js'), 'utf8');
  assert.ok(platform.includes("params.get('view')") && platform.includes("params.get('q')"));
  assert.ok(platform.includes('url.searchParams.delete(\'view\')') && platform.includes('url.searchParams.delete(\'q\')'));
  assert.ok(platform.includes('function labStationDone(id)'));
  assert.ok(platform.includes('laboratory.html#'));
  assert.ok(platform.includes('labProgressPanel()'));
  assert.ok(platform.includes("event.key==='gosvt-laboratory-notice'"));
  assert.ok(platform.includes('store.ingestLabEvent?.(notice.event)'));
  assert.ok(platform.includes('store.refreshEvents?.().catch'));
  const store = fs.readFileSync(path.join(root, 'student-platform-store.js'), 'utf8');
  assert.ok(store.includes('function ingestLabEvent(event)'));
  assert.ok(store.includes("event.student_id!==profile.id"));
  assert.ok(store.includes('async function refreshEvents()'));
  const labs = fs.readFileSync(path.join(root, 'student-platform-labs.js'), 'utf8');
  assert.ok(labs.includes("stationId:'genetics-lab'") && labs.includes("stationId:'photosynthesis-lab'"));
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(index.indexOf('laboratory-catalog.js') > 0);
  assert.ok(index.indexOf('laboratory-catalog.js') < index.indexOf('student-platform-labs.js'));
  assert.ok(index.indexOf('student-platform-labs.js') < index.indexOf('student-platform.js'));
});
