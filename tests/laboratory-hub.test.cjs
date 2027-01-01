const test=require('node:test');
const assert=require('node:assert/strict');
const {source}=require('./helpers.cjs');

test('laboratory discovery hub is integrated without replacing existing science modules',()=>{
 const html=source('laboratory.html');
 assert.ok(html.includes('<script src="laboratory.js?v=20270101-cell-division-init-v2" defer></script>'));
 for(const id of ['laboratory-hub','microscope-lab','cell-lab','dna-pairing-lab','genetics-lab','geology-lab','ecosystem-lab','tectonic-model','digestive-journey']) assert.ok(html.includes('id="'+id+'"'),'missing section '+id);
 assert.match(html,/<script src="laboratory-hub\.js\?v=20270101-scientific-hub-v1" defer><\/script>/);
 assert.match(html,/<link rel="stylesheet" href="laboratory-hub\.css\?v=20270101-scientific-hub-v1">/);
});

test('laboratory catalogue maps every declared activity to an existing section and scientific domain',()=>{
 const html=source('laboratory.html'),js=source('laboratory-hub.js');
 const ids=[...js.matchAll(/^ '([^']+)':\['(cell|molecular|physiology|geology|ecology|data|innovation|challenges)','(simulation|investigation|assessment)'/gm)].map(m=>m[1]);
 assert.equal(ids.length,26,'catalogue should explicitly classify all 26 existing modules');
 for(const id of ids) assert.match(html,new RegExp('id="'+id+'"'),'catalogue target must exist: '+id);
 assert.match(js,/const catalog=Object\.keys\(meta\)\.map/);
 assert.match(js,/if\(!heading\)return null/);
});

test('scientific catalogue filters are wired to search, domain and activity type controls',()=>{
 const html=source('laboratory.html'),js=source('laboratory-hub.js');
 for(const id of ['lab-hub-search','lab-hub-topic','lab-hub-kind','lab-hub-grid','lab-hub-empty','lab-hub-clear']) assert.ok(html.includes('id="'+id+'"'),'missing control '+id);
 assert.match(js,/search\.addEventListener\('input',render\)/);
 assert.match(js,/topic\.addEventListener\('change'/);
 assert.match(js,/kind\.addEventListener\('change',render\)/);
 assert.match(js,/normalize\(item\.title\+' '\+item\.description/);
 assert.match(js,/setAttribute\('aria-pressed',String\(selected\)\)/);
});

test('catalogue uses safe DOM text insertion and does not invent experiment results or persist fake progress',()=>{
 const js=source('laboratory-hub.js');
 assert.match(js,/make\('h4','',item\.title\)/);
 assert.match(js,/make\('p','gs-lab-card-description',item\.description\)/);
 assert.doesNotMatch(js,/innerHTML|localStorage|sessionStorage/);
 assert.match(js,/visited\.add\(id\)/);
 assert.match(js,/Opened during this session|تم فتحه في هذه الجلسة/);
});

test('catalogue labels update when the shared site language changes',()=>{
 const js=source('laboratory-hub.js');
 assert.match(js,/const observer=new MutationObserver/);
 assert.match(js,/attributeFilter:\['lang'\]/);
 assert.match(js,/const locale=\(\)=>words\[/);
 assert.match(js,/ar:\{/);assert.match(js,/fr:\{/);assert.match(js,/en:\{/);
});

test('catalogue remains responsive and respects reduced-motion and dark theme preferences',()=>{
 const css=source('laboratory-hub.css');
 assert.match(css,/@media\(max-width:900px\)/);
 assert.match(css,/@media\(max-width:620px\)/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(css,/\.gs-dark \.gs-lab-hub/);
});

test('water quality scientific note is separated with real HTML whitespace, not literal escape sequences',()=>{
 const html=source('laboratory.html');
 assert.doesNotMatch(html,/\\n\s*<p class="gs-water-quality-note"/);
 assert.doesNotMatch(html,/unit\.">\\n/);
 assert.match(html,/<div class="gs-water-quality-results"[\s\S]*?<\/div>\s*<p class="gs-water-quality-note"/);
});

test('microscope identifies digital display zoom and applies the full 0.4x to 4x range',()=>{
 const html=source('laboratory.html'),js=source('laboratory.js');
 assert.ok(html.includes('تكبير العرض الرقمي'));
 assert.ok(html.includes('لا يغيّر ذلك التكبير البصري للمجهر'));
 assert.ok(html.includes('aria-hidden=\"true\">×0.4</span>'));
 assert.ok(html.includes('aria-hidden=\"true\">×4.0</span>'));
 assert.ok(!html.includes('<span>×40</span>'));
 assert.ok(!html.includes('<span>×400</span>'));
 assert.match(js,/Math\.max\(\.4,Math\.min\(4,n\/100\)\)/);
 assert.match(js,/setAttribute\('aria-valuetext',label\)/);
});

test('mitosis and meiosis dynamic content contains complete English translations',()=>{
 const js=source('laboratory.js'),html=source('laboratory.html');
 for(const stage of ['prophase','metaphase','anaphase','telophase']){
  assert.match(js,new RegExp(stage+':\\{ar:[^}]*fr:[^}]*en:'));
 }
 assert.equal((js.match(/whyEn:/g)||[]).length,6);
 assert.match(js,/Correctly classified:/);
 assert.match(js,/Ordered phases:/);
 assert.match(html,/data-en="Order the stages of mitosis"/);
 assert.match(html,/data-en="Distinguish mitosis from meiosis"/);
});


test('osmosis simulation is integrated as a distinct, safe, three-language laboratory activity',()=>{
 const html=source('laboratory.html'),js=source('membrane-transport-lab.js'),hub=source('laboratory-hub.js');
 for(const id of ['membrane-transport-lab','membrane-left-concentration','membrane-right-concentration','membrane-direction','membrane-explanation','membrane-reset','membrane-equalize']) assert.ok(html.includes('id="'+id+'"'),'missing osmosis element '+id);
 assert.ok(html.includes('membrane-transport-lab.js?v=20270101-osmosis-v1'));
 assert.ok(html.includes('membrane-transport-lab.css?v=20270101-osmosis-v1'));
 assert.ok(hub.includes("'membrane-transport-lab':['cell','simulation','cell']"));
 assert.ok(js.includes("addEventListener('input',update)"));
 assert.ok(html.includes('aria-live="polite"'));
 assert.ok(html.includes('data-en="Water movement across a semipermeable membrane"'));
 assert.ok(html.includes('not a quantitative simulation'));
 for(const forbidden of ['fetch(','localStorage','sessionStorage','innerHTML']) assert.ok(!js.includes(forbidden),'unexpected side effect: '+forbidden);
});

test('microscope specimen atlas exposes four curated reference specimens with sourced-image hooks',()=>{
 const html=source('laboratory.html'),js=source('specimen-library.js'),css=source('specimen-library.css');
 for(const id of ['specimen-library','specimen-title','specimen-description','specimen-cues','specimen-question']) assert.ok(html.includes('id="'+id+'"'),'missing specimen atlas element '+id);
 for(const id of ['onion','stomata','cheek','yeast']){assert.ok(html.includes('data-specimen="'+id+'"'));assert.ok(html.includes('data-specimen-photo="'+id+'"'));}
 assert.match(html,/specimen-library\.js\?v=20270101-specimen-atlas-v1/);
 assert.match(html,/specimen-library\.css\?v=20270101-specimen-atlas-v1/);
 assert.match(js,/new MutationObserver/);assert.match(js,/data-specimen-photo/);
 assert.doesNotMatch(js,/innerHTML|localStorage|sessionStorage|fetch\(/);
 assert.match(css,/@media\(max-width:760px\)/);assert.match(css,/\.gs-dark \.gs-specimen-library/);
});
test('immune response module teaches innate, adaptive and memory concepts with safe conceptual scope',()=>{
 const html=source('laboratory.html'),js=source('immune-response-lab.js'),css=source('immune-response-lab.css'),hub=source('laboratory-hub.js');
 for(const id of ['immune-response-lab','immune-response-model','immune-stage-title','immune-stage-description','immune-stage-keypoint','immune-previous','immune-next','immune-quiz-score','immune-quiz-feedback','immune-quiz-reset']) assert.ok(html.includes('id="'+id+'"'),'missing immune element '+id);
 assert.ok(hub.includes("'immune-response-lab':['physiology','simulation','physiology']"));
 assert.match(html,/immune-response-lab\.js\?v=20270101-immune-v2/);assert.match(html,/immune-response-lab\.css\?v=20270101-immune-v1/);
 assert.match(js,/antigenic determinants/);assert.match(js,/memory cells/);assert.match(js,/rationales\[l\]\[index\]/);assert.match(js,/antigen-presenting cells display antigen fragments/);assert.match(js,/new MutationObserver/);
 assert.doesNotMatch(js,/innerHTML|localStorage|sessionStorage|fetch\(/);
 assert.match(html,/لا يحاكي عدوى أو علاجاً ولا يقدم تشخيصاً طبياً/);
 assert.match(css,/@media\(max-width:760px\)/);assert.match(css,/\.gs-dark \.gs-immune-card/);
});
