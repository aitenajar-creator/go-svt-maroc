'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { root } = require('./helpers.cjs');

function loadOverview(options = {}) {
  const context = { window: {} };
  if (options.catalog) vm.runInNewContext(fs.readFileSync(path.join(root, 'laboratory-catalog.js'), 'utf8'), context);
  vm.runInNewContext(fs.readFileSync(path.join(root, 'student-platform-lab-overview.js'), 'utf8'), context);
  return context.window.GoSVTPlatformLabOverview;
}

test('student space loads the lab overview covering digital labs and guided experiments', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const overview = html.indexOf('student-platform-lab-overview.js');
  assert.ok(overview > html.indexOf('student-platform-labs.js'));
  assert.ok(overview < html.indexOf('student-platform.js'));
  assert.match(html, /student-platform-domain\.js\?v=20261230-glycemia-lab-v1/);
  assert.match(html, /student-platform-store\.js\?v=20261230-glycemia-lab-v1/);
  assert.match(html, /student-platform-labs\.js\?v=20261230-glycemia-lab-v1/);
  assert.match(html, /student-platform-lab-overview\.js\?v=20261230-glycemia-lab-v1/);
  assert.match(html, /student-platform\.css\?v=20261230-insights-v1/);
  assert.match(html, /student-platform\.js\?v=20261230-mastery-coverage-v1/);
  const css = fs.readFileSync(path.join(root, 'student-platform.css'), 'utf8');
  assert.ok(css.includes('.sp-digital-lab-grid'));
  assert.ok(css.includes('.sp-digital-progress-list'));
  assert.ok(css.includes('.sp-digital-lab-item-open'));
  assert.ok(css.includes('.sp-lab-stations-card'));
  assert.ok(css.includes('.sp-lab-stations-progress'));
  const platform = fs.readFileSync(path.join(root, 'student-platform.js'), 'utf8');
  assert.ok(platform.includes('GoSVTPlatformLabOverview'));
  assert.ok(platform.includes('digitalLabOverview()'));
  assert.ok(platform.includes('digitalLabProgress()'));
  const moduleCode = fs.readFileSync(path.join(root, 'student-platform-lab-overview.js'), 'utf8');
  assert.ok(moduleCode.includes("resourceKey: 'lab:genetics'"));
  assert.ok(moduleCode.includes("resourceKey: 'lab:enzyme'"));
  assert.ok(moduleCode.includes("resourceKey: 'lab:glycemia'"));
  assert.ok(moduleCode.includes('data-sp-action="lab"'));
  const store = fs.readFileSync(path.join(root, 'student-platform-store.js'), 'utf8');
  assert.ok(store.includes('function cleanLabEvent(event,studentId)'));
  assert.ok(store.includes('physiology:'));
  assert.ok(store.includes('molecular:'));
  assert.ok(store.includes("payload.source==='guided-check'"));
  assert.ok(store.includes("kind:'understanding-check'"));
  assert.ok(store.includes('clampLabInt(payload.selected,0,2,0)'));
  assert.ok(store.includes("lab==='genetics'"));
  assert.ok(store.includes("lab==='soil'"));
  assert.ok(store.includes("lab==='enzyme'"));
  assert.ok(store.includes("lab==='glycemia'"));
  for (const file of ['student-physiology-lab-progress.js', 'student-molecular-lab-progress.js']) {
    const code = fs.readFileSync(path.join(root, file), 'utf8');
    assert.ok(code.includes("NOTICE_KEY = 'gosvt-laboratory-notice'"), file + ' publishes the shared lab notice key');
    assert.ok(code.includes('notifyPlatform('), file + ' notifies the student space');
    assert.ok(!/service_role|password|access_token/i.test(code), file + ' contains no secrets');
  }
});

test('lab summary accepts digital completions and counts three distinct guided trials', () => {
  const overview = loadOverview();
  assert.equal(overview.labs.length, 3);
  assert.equal(overview.labs.find(lab => lab.id === 'guided').items.length, 5);
  assert.equal(overview.labs.find(lab => lab.id === 'guided').items.map(item => item.key).join(','), 'guided:genetics,guided:photosynthesis,guided:soil,guided:enzyme,guided:glycemia');
  const empty = overview.summarize([]);
  assert.equal(empty['physiology:digestive'].completed, false);
  assert.equal(empty['molecular:plant'].completed, false);
  assert.equal(empty['guided:genetics'].completed, false);
  assert.equal(empty['guided:genetics'].trials, 0);
  assert.equal(empty['guided:enzyme'].completed, false);
  assert.equal(empty['guided:enzyme'].trials, 0);
  assert.equal(empty['guided:glycemia'].completed, false);
  assert.equal(empty['guided:glycemia'].trials, 0);

  const guidedEvents = [
    { event_kind: 'lab', resource_key: 'lab:genetics', payload: { parameters: { mother: 'Aa', father: 'Aa' } } },
    { event_kind: 'lab', resource_key: 'lab:genetics', payload: { parameters: { mother: 'Aa', father: 'Aa' } } },
    { event_kind: 'lab', resource_key: 'lab:genetics', payload: { parameters: { mother: 'AA', father: 'aa' } } },
    { event_kind: 'lab', resource_key: 'lab:genetics', payload: { parameters: { mother: 'XX', father: 'Aa' } } },
    { event_kind: 'lab', resource_key: 'lab:enzyme', payload: { parameters: { temperature: 37, ph: 7 } } },
    { event_kind: 'lab', resource_key: 'lab:glycemia', payload: { parameters: { glucose: 1.4, insulin: 20 } } }
  ];
  const partial = overview.summarize(guidedEvents);
  assert.equal(partial['guided:genetics'].trials, 2);
  assert.equal(partial['guided:genetics'].completed, false);
  assert.equal(partial['guided:enzyme'].trials, 0);
  assert.equal(partial['guided:glycemia'].trials, 0);

  const summary = overview.summarize([
    ...guidedEvents,
    { event_kind: 'lab', resource_key: 'lab:genetics', payload: { parameters: { mother: 'aa', father: 'aa' } } },
    { event_kind: 'lab', resource_key: 'lab:soil', payload: { parameters: { sand: 0 } } },
    { event_kind: 'lab', resource_key: 'lab:soil', payload: { parameters: { sand: 50 } } },
    { event_kind: 'lab', resource_key: 'lab:soil', payload: { parameters: { sand: 100 } } },
    { event_kind: 'lab', resource_key: 'lab:photosynthesis', payload: { parameters: { light: 50, co2: 600 } } },
    { event_kind: 'lab', resource_key: 'lab:enzyme', payload: { parameters: { temperature: 37, ph: 7, substrate: 60 } } },
    { event_kind: 'lab', resource_key: 'lab:enzyme', payload: { parameters: { temperature: 37, ph: 7, substrate: 60 } } },
    { event_kind: 'lab', resource_key: 'lab:enzyme', payload: { parameters: { temperature: 60, ph: 7, substrate: 60 } } },
    { event_kind: 'lab', resource_key: 'lab:enzyme', payload: { parameters: { temperature: 37, ph: 2, substrate: 60 } } },
    { event_kind: 'lab', resource_key: 'lab:glycemia', payload: { parameters: { glucose: 1.4, insulin: 20, glucagon: 20 } } },
    { event_kind: 'lab', resource_key: 'lab:glycemia', payload: { parameters: { glucose: 1.8, insulin: 20, glucagon: 20 } } },
    { event_kind: 'lab', resource_key: 'lab:glycemia', payload: { parameters: { glucose: 1.4, insulin: 80, glucagon: 20 } } },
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
  assert.equal(summary['guided:genetics'].completed, true);
  assert.equal(summary['guided:genetics'].trials, 3);
  assert.equal(summary['guided:soil'].completed, true);
  assert.equal(summary['guided:photosynthesis'].completed, false);
  assert.equal(summary['guided:photosynthesis'].trials, 0);
  assert.equal(summary['guided:enzyme'].completed, true);
  assert.equal(summary['guided:enzyme'].trials, 3);
  assert.equal(summary['guided:glycemia'].completed, true);
  assert.equal(summary['guided:glycemia'].trials, 3);

  const clamped = overview.summarize([
    { event_kind: 'lab', resource_key: 'physiology:respiratory', payload: { source: 'physiology-lab', kind: 'quiz-complete', score: 999, total: 3, stagesVisited: 999 } },
    { event_kind: 'lab', resource_key: 'lab:soil', payload: { parameters: { sand: 999 } } },
    { event_kind: 'lab', resource_key: 'lab:soil', payload: { parameters: { sand: 100 } } },
    { event_kind: 'lab', resource_key: 'lab:soil', payload: { parameters: { sand: 'bad' } } }
  ]);
  assert.equal(clamped['physiology:respiratory'].bestScore, 3);
  assert.equal(clamped['physiology:respiratory'].bestTotal, 3);
  assert.equal(clamped['physiology:respiratory'].completed, true);
  assert.equal(clamped['guided:soil'].trials, 1);
});

test('lab overview renders all units, guided actions and completed progress entries', () => {
  const overview = loadOverview();
  const events = [
    { event_kind: 'lab', resource_key: 'physiology:digestive', payload: { source: 'physiology-lab', kind: 'quiz-complete', score: 3, total: 3, stagesVisited: 5 } },
    { event_kind: 'lab', resource_key: 'molecular:plant', payload: { source: 'molecular-lab', kind: 'model-complete', partsExplored: 6, totalParts: 6 } },
    { event_kind: 'lab', resource_key: 'lab:genetics', payload: { parameters: { mother: 'Aa', father: 'Aa' } } },
    { event_kind: 'lab', resource_key: 'lab:genetics', payload: { parameters: { mother: 'AA', father: 'aa' } } },
    { event_kind: 'lab', resource_key: 'lab:genetics', payload: { parameters: { mother: 'aa', father: 'aa' } } }
  ];
  const html = overview.renderOverview(events);
  assert.ok(html.includes('data-digital-labs'));
  assert.ok(html.includes('data-digital-lab="physiology"'));
  assert.ok(html.includes('data-digital-lab="molecular"'));
  assert.ok(html.includes('data-digital-lab="guided"'));
  assert.ok(html.includes('href="/student-physiology-lab.html"'));
  assert.ok(html.includes('href="/student-molecular-lab.html"'));
  assert.ok(html.includes('3 / 10 وحدات مكتملة'));
  assert.ok(html.includes('data-lab-unit="guided:enzyme"'));
  assert.ok(html.includes('data-lab-unit="guided:glycemia"'));
  assert.match(html, /class="sp-digital-lab-item is-done" data-lab-unit="physiology:digestive"/);
  assert.match(html, /class="sp-digital-lab-item" data-lab-unit="molecular:dna"/);
  assert.match(html, /class="sp-digital-lab-item is-done" data-lab-unit="guided:genetics"/);
  assert.ok(html.includes('مكتمل · 3/3 حالات'));
  assert.ok(html.includes('data-sp-action="lab" data-id="genetics" data-lab-open="guided:genetics"'));
  assert.ok(html.includes('data-sp-action="lab" data-id="enzyme" data-lab-open="guided:enzyme"'));
  assert.ok(html.includes('data-sp-action="lab" data-id="glycemia" data-lab-open="guided:glycemia"'));
  assert.ok(html.includes('أفضل نتيجة 3/3'));
  const progress = overview.renderProgress(events);
  assert.ok(progress.includes('class="sp-panel sp-digital-progress-panel"'));
  assert.equal((progress.match(/sp-digital-progress-item/g) || []).length, 3);
  assert.ok(progress.includes('3 / 10'));
  assert.ok(progress.includes('الخلية النباتية'));
  assert.ok(progress.includes('الجهاز الهضمي'));
  assert.ok(progress.includes('href="/student-physiology-lab.html?system=digestive"'));
  assert.ok(progress.includes('href="/student-molecular-lab.html?model=plant"'));
  assert.match(progress, /<button type="button" class="sp-digital-progress-item" data-sp-action="lab" data-id="genetics" data-lab-progress-unit="guided:genetics">/);
  const emptyProgress = overview.renderProgress([]);
  assert.ok(emptyProgress.includes('ابدأ بوحدة واحدة'));
  assert.ok(emptyProgress.includes('0 / 10'));
});

test('guided understanding checks are tracked without inflating trial counts', () => {
  const overview = loadOverview();
  const summary = overview.summarize([
    { event_kind: 'lab', resource_key: 'lab:genetics', payload: { parameters: { mother: 'Aa', father: 'Aa' } } },
    { event_kind: 'lab', resource_key: 'lab:genetics', payload: { parameters: { mother: 'AA', father: 'aa' } } },
    { event_kind: 'lab', resource_key: 'lab:genetics', payload: { parameters: { mother: 'aa', father: 'aa' } } },
    { event_kind: 'lab', resource_key: 'lab:genetics', payload: { source: 'guided-check', kind: 'understanding-check', lab: 'genetics', selected: 0, correct: true } },
    { event_kind: 'lab', resource_key: 'lab:soil', payload: { source: 'guided-check', kind: 'understanding-check', lab: 'soil', selected: 1, correct: false } },
    { event_kind: 'lab', resource_key: 'lab:enzyme', payload: { source: 'guided-check', kind: 'understanding-check', lab: 'enzyme', selected: 1, correct: true } },
    { event_kind: 'lab', resource_key: 'lab:glycemia', payload: { source: 'guided-check', kind: 'understanding-check', lab: 'glycemia', selected: 1, correct: true } },
    { event_kind: 'lab', resource_key: 'lab:photosynthesis', payload: { source: 'guided-check', kind: 'understanding-check', lab: 'photosynthesis', selected: 9, correct: true } }
  ]);
  assert.equal(summary['guided:genetics'].trials, 3);
  assert.equal(summary['guided:genetics'].checkAttempted, true);
  assert.equal(summary['guided:genetics'].checkPassed, true);
  assert.equal(summary['guided:soil'].trials, 0);
  assert.equal(summary['guided:soil'].checkAttempted, true);
  assert.equal(summary['guided:soil'].checkPassed, false);
  assert.equal(summary['guided:photosynthesis'].trials, 0);
  assert.equal(summary['guided:photosynthesis'].checkPassed, false);
  assert.equal(summary['guided:enzyme'].trials, 0);
  assert.equal(summary['guided:enzyme'].checkAttempted, true);
  assert.equal(summary['guided:enzyme'].checkPassed, true);
  assert.equal(summary['guided:glycemia'].trials, 0);
  assert.equal(summary['guided:glycemia'].checkAttempted, true);
  assert.equal(summary['guided:glycemia'].checkPassed, true);
  assert.ok(overview.renderOverview([
    { event_kind: 'lab', resource_key: 'lab:genetics', payload: { parameters: { mother: 'Aa', father: 'Aa' } } },
    { event_kind: 'lab', resource_key: 'lab:genetics', payload: { parameters: { mother: 'AA', father: 'aa' } } },
    { event_kind: 'lab', resource_key: 'lab:genetics', payload: { parameters: { mother: 'aa', father: 'aa' } } },
    { event_kind: 'lab', resource_key: 'lab:genetics', payload: { source: 'guided-check', kind: 'understanding-check', lab: 'genetics', selected: 0, correct: true } }
  ]).includes('فهم متحقق'));
});

test('laboratory station completions are summarized and shown with the digital labs', () => {
  const overview = loadOverview({ catalog: true });
  const events = [
    { event_kind: 'lab', resource_key: 'laboratory:enzyme-factors-lab', payload: { station: 'enzyme-factors-lab', source: 'laboratory', kind: 'station-completion' } },
    { event_kind: 'lab', resource_key: 'laboratory:enzyme-factors-lab', payload: { station: 'enzyme-factors-lab', source: 'laboratory', kind: 'station-completion' } },
    { event_kind: 'lab', resource_key: 'laboratory:microscope-lab', payload: { station: 'microscope-lab', source: 'untrusted', kind: 'station-completion' } },
    { event_kind: 'lab', resource_key: 'laboratory:not-a-station', payload: { station: 'not-a-station', source: 'laboratory', kind: 'station-completion' } }
  ];
  const summary = overview.summarize(events);
  assert.equal(summary['laboratory:stations'].visited, 1);
  assert.equal(summary['laboratory:stations'].total, 21);
  assert.equal(summary['laboratory:stations'].completed, false);
  assert.equal(summary['laboratory:enzyme-factors-lab'].completed, true);
  assert.equal(summary['laboratory:microscope-lab'].completed, false);
  const html = overview.renderOverview(events);
  assert.ok(html.includes('data-lab-stations-summary'));
  assert.ok(html.includes('href="/laboratory.html"'));
  assert.ok(html.includes('1 / 21 محطة منجزة'));
  const progress = overview.renderProgress(events);
  assert.ok(progress.includes('data-lab-stations-progress'));
  assert.ok(progress.includes('1 / 21 محطة منجزة'));
});

test('stationsForResource matches station queries within the resource level', () => {
  const overview = loadOverview({ catalog: true });
  const enzyme = overview.stationsForResource({ id: 'e1', type: 'cours', level: '2BAC', title: 'التفاعلات المسؤولة عن تحرير الطاقة' });
  assert.equal(enzyme.map(item => item.key).join(','), 'laboratory:enzyme-lab,laboratory:enzyme-factors-lab');
  assert.ok(enzyme[0].title.includes('الإنزيمات'));
  const genetics = overview.stationsForResource({ id: 'g1', type: 'resumes', level: '2BAC', title: 'طبيعة الخبر الوراثي وآلية تعبيره' });
  assert.equal(genetics.map(item => item.id).join(','), 'dna-pairing-lab,transcription-lab,genetics-lab');
  const photo = overview.stationsForResource({ id: 'p1', type: 'cours', level: '1BAC', title: 'تحويل الطاقة الضوئية وتركيب المادة العضوية' });
  assert.equal(photo.map(item => item.id).join(','), 'photosynthesis-lab');
  assert.equal(overview.stationsForResource({ id: 'p2', type: 'cours', level: '2BAC', title: 'تحويل الطاقة الضوئية وتركيب المادة العضوية' }).length, 0);
  assert.equal(overview.stationsForResource({ id: 'q1', type: 'quiz', level: '2BAC', title: 'التفاعلات' }).length, 0);
  assert.equal(overview.stationsForResource({ id: 'm1', type: 'cours', level: '2BAC', title: 'دور العضلة الهيكلية في تحويل الطاقة' }).length, 0);
  assert.equal(overview.stationsForResource(null).length, 0);
});

test('resources link back to matching digital lab units', () => {
  const overview = loadOverview({ catalog: true });
  const photo = overview.labsForResource({ id: 'c1', type: 'cours', title: 'تحويل الطاقة الضوئية وتركيب المادة العضوية' });
  assert.equal(photo.map(item => item.key).join(','), 'guided:photosynthesis,molecular:plant');
  const genetics = overview.labsForResource({ id: 'g1', type: 'resumes', title: 'طبيعة الخبر الوراثي وآلية تعبيره' });
  assert.equal(genetics.map(item => item.key).join(','), 'guided:genetics,molecular:dna');
  const soil = overview.labsForResource({ id: 's1', type: 'cours', title: 'العوامل الترابية وعلاقتها بالكائنات الحية' });
  assert.equal(soil.map(item => item.key).join(','), 'guided:soil');
  const enzyme = overview.labsForResource({ id: 'e1', type: 'cours', title: 'التفاعلات المسؤولة عن تحرير الطاقة' });
  assert.equal(enzyme.map(item => item.key).join(','), 'guided:enzyme');
  const glycemia = overview.labsForResource({ id: 'h1', type: 'cours', title: 'التواصل الهرموني وتنظيم تحلون الدم' });
  assert.equal(glycemia.map(item => item.key).join(','), 'guided:glycemia');
  assert.ok(overview.renderLabLinks({ id: 'h1', type: 'cours', title: 'التواصل الهرموني وتنظيم تحلون الدم' }).includes('data-sp-action="lab" data-id="glycemia"'));
  assert.ok(overview.renderLabLinks({ id: 'e1', type: 'cours', title: 'التفاعلات المسؤولة عن تحرير الطاقة' }).includes('data-sp-action="lab" data-id="enzyme"'));
  assert.equal(overview.labsForResource({ id: 'u1', type: 'cours', title: 'إنجاز خريطة الجغرافيا القديمة' }).length, 0);
  assert.equal(overview.labsForResource({ id: 'q1', type: 'quiz', title: 'اختبر فهمك: وظائف النبات والتركيب الضوئي' }).length, 0);

  const html = overview.renderLabLinks({ id: 'c1', type: 'cours', title: 'تحويل الطاقة الضوئية وتركيب المادة العضوية' });
  assert.ok(html.includes('data-resource-labs="c1"'));
  assert.ok(html.includes('data-sp-action="lab" data-id="photosynthesis"'));
  assert.ok(html.includes('href="/student-molecular-lab.html?model=plant"'));
  assert.ok(html.includes('جرّب الفكرة في المختبر'));
  const compact = overview.renderLabLinks({ id: 'g1', type: 'resumes', title: 'طبيعة الخبر الوراثي وآلية تعبيره' }, { compact: true });
  assert.ok(compact.includes('sp-course-lab-link'));
  assert.ok(compact.includes('data-sp-action="lab" data-id="genetics"'));
  assert.ok(compact.includes('تجربة مرتبطة'));
  assert.ok(!compact.includes('data-lab-station'));
  const geneticsFull = overview.renderLabLinks({ id: 'g1', type: 'resumes', level: '2BAC', title: 'طبيعة الخبر الوراثي وآلية تعبيره' });
  assert.ok(geneticsFull.includes('data-lab-station="dna-pairing-lab"'));
  assert.ok(geneticsFull.includes('href="/laboratory.html#genetics-lab"'));
  assert.ok(geneticsFull.includes('محطة:'));
  const geology = overview.renderLabLinks({ id: 'geo1', type: 'cours', level: '1BAC', title: 'استرداد التاريخ الجيولوجي لمنطقة رسوبية' });
  assert.ok(geology.includes('data-lab-station="geology-lab"'));
  assert.ok(geology.includes('data-lab-resource="laboratory:geology-lab"'));
  assert.equal(overview.renderLabLinks({ id: 'geo2', type: 'cours', level: '2BAC', title: 'استرداد التاريخ الجيولوجي لمنطقة رسوبية' }), '');
  assert.equal(overview.renderLabLinks({ id: 'u1', type: 'cours', title: 'إنجاز خريطة الجغرافيا القديمة' }), '');

  const platform = fs.readFileSync(path.join(root, 'student-platform.js'), 'utf8');
  assert.ok(platform.includes('renderLabLinks?.(r,{compact:true})'));
  assert.ok(platform.includes('renderLabLinks?.(r)'));
  const css = fs.readFileSync(path.join(root, 'student-platform.css'), 'utf8');
  assert.ok(css.includes('.sp-course-lab-link'));
  assert.ok(css.includes('.sp-resource-labs'));
});

test('lab overview links each unit to related lessons, practice and stations', () => {
  const overview = loadOverview({ catalog: true });
  const resources = [
    { id: 'c1', type: 'cours', title: 'امتصاص الماء والأملاح المعدنية عند النباتات' },
    { id: 'c2', type: 'cours', title: 'تحويل الطاقة الضوئية وتركيب المادة العضوية' },
    { id: 'q1', type: 'quiz', title: 'اختبر فهمك: وظائف النبات والتركيب الضوئي' },
    { id: 'soil-c', type: 'cours', title: 'العوامل الترابية وعلاقتها بالكائنات الحية' },
    { id: 'soil-q', type: 'quiz', title: 'العوامل الترابية وعلاقتها بالكائنات الحية' },
    { id: 'gen-res', type: 'resumes', title: 'طبيعة الخبر الوراثي وآلية تعبيره' },
    { id: 'enz-res', type: 'cours', title: 'التفاعلات المسؤولة عن تحرير الطاقة' },
    { id: 'enz-q', type: 'quiz', title: 'التفاعلات المسؤولة عن تحرير الطاقة' },
    { id: 'gly-res', type: 'cours', title: 'التواصل الهرموني وتنظيم تحلون الدم' },
    { id: 'gly-q', type: 'quiz', title: 'التواصل الهرموني وتنظيم تحلون الدم' },
    { id: 'unrelated', type: 'cours', title: 'إنجاز خريطة الجغرافيا القديمة' }
  ];
  const related = overview.buildRelated(resources);
  assert.equal(related['guided:photosynthesis'].lessons.length, 2);
  assert.ok(related['guided:photosynthesis'].lessons.some(item => item.id === 'c1'));
  assert.ok(related['guided:photosynthesis'].lessons.some(item => item.id === 'c2'));
  assert.equal(related['guided:photosynthesis'].quiz.id, 'q1');
  assert.equal(related['guided:photosynthesis'].stations.map(item => item.id).join(','), 'photosynthesis-lab');
  assert.equal(related['guided:soil'].lessons[0].id, 'soil-c');
  assert.equal(related['guided:soil'].quiz.id, 'soil-q');
  assert.equal(related['guided:genetics'].lessons[0].id, 'gen-res');
  assert.equal(related['guided:genetics'].stations.map(item => item.id).join(','), 'genetics-lab,dna-pairing-lab');
  assert.equal(related['guided:enzyme'].lessons[0].id, 'enz-res');
  assert.equal(related['guided:enzyme'].quiz.id, 'enz-q');
  assert.equal(related['guided:enzyme'].stations.map(item => item.id).join(','), 'enzyme-lab,enzyme-factors-lab');
  assert.equal(related['guided:glycemia'].lessons[0].id, 'gly-res');
  assert.equal(related['guided:glycemia'].quiz.id, 'gly-q');
  assert.equal(related['guided:glycemia'].stations.length, 0);
  assert.equal(related['physiology:digestive'].stations.map(item => item.id).join(','), 'digestive-journey');
  assert.equal(related['physiology:respiratory'].lessons.length, 0);
  assert.equal(related['physiology:respiratory'].stations.length, 0);
  assert.equal(related['molecular:animal'].lessons.length, 0);
  assert.equal(related['molecular:animal'].stations.map(item => item.id).join(','), 'cell-lab');
  assert.ok(!related['guided:photosynthesis'].lessons.some(item => item.id === 'unrelated'));

  const html = overview.renderOverview([], resources);
  assert.ok(html.includes('data-lab-related="guided:photosynthesis"'));
  assert.ok(html.includes('data-sp-action="open" data-id="c1"'));
  assert.ok(html.includes('data-sp-action="practice" data-id="q1"'));
  assert.ok(html.includes('href="/laboratory.html#photosynthesis-lab"'));
  assert.ok(html.includes('href="/laboratory.html#digestive-journey"'));
  assert.ok(html.includes('data-lab-related="guided:enzyme"'));
  assert.ok(html.includes('data-lab-related="guided:glycemia"'));
  assert.ok(html.includes('data-sp-action="open" data-id="gly-res"'));
  assert.ok(html.includes('data-sp-action="practice" data-id="gly-q"'));
  assert.ok(html.includes('href="/laboratory.html#enzyme-factors-lab"'));
  assert.ok(!html.includes('data-lab-related="physiology:respiratory"'));
});
