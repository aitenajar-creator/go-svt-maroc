const test=require('node:test');
const assert=require('node:assert/strict');
const {source}=require('./helpers.cjs');

test('scientific data analysis workspace is integrated into the laboratory without external services',()=>{
 const html=source('laboratory.html'),js=source('scientific-data-lab.js'),css=source('scientific-data-lab.css'),hub=source('laboratory-hub.js');
 for(const id of ['scientific-data-lab','science-data-input','science-data-calculate','science-data-sample','science-data-export','science-data-table','science-data-stats','science-data-chart','science-data-summary','science-data-status']) assert.ok(html.includes('id="'+id+'"'),'missing data analysis control '+id);
 assert.match(html,/scientific-data-lab\.js\?v=20270102-scatter-v3/);
 assert.match(html,/scientific-data-lab\.css\?v=20270101-data-v1/);
 assert.ok(hub.includes("'scientific-data-lab':['data','investigation','assessment']"));
 assert.ok(html.includes('data-hub-topic="data"'));
 assert.ok(html.includes('data-ar="تحليل البيانات"'));
 assert.match(css,/@media\(max-width:820px\)/);
 assert.match(css,/\.gs-dark \.gs-science-data-lab/);
});

test('scientific data analysis computes descriptive statistics and linear association transparently',()=>{
 const js=source('scientific-data-lab.js'),html=source('laboratory.html');
 for(const expression of ['function statsFor(data)','const median=','const variance=','slope=','r=','coefficient','population']) assert.ok(js.toLowerCase().includes(expression.toLowerCase()),'missing analysis component '+expression);
 assert.match(js,/function interpretation\(r\)/);
 assert.match(js,/positive:'Positive linear association'/);
 assert.match(js,/negative:'Negative linear association'/);
 assert.match(js,/Weak linear correlation/);
 assert.match(js,/Standard deviation \(population\)/);
 assert.match(html,/division by n/);
});

test('data workspace supports editable input, table preview, accessible chart and CSV export',()=>{
 const html=source('laboratory.html'),js=source('scientific-data-lab.js');
 assert.match(html,/<textarea id="science-data-input"/);
 assert.match(html,/aria-live="polite"/);
 assert.match(js,/renderTable\(rows\)/);
 assert.match(js,/renderChart\(rows,s\)/);
 assert.match(js,/createElementNS/);
 assert.match(js,/class:'gs-data-point',tabindex:0/);
 assert.match(js,/add\('title'/);
 assert.doesNotMatch(js,/polyline/);
 assert.match(js,/Correlation does not establish causation/);
 assert.match(js,/new Blob\(\[content\],\{type:'text\/csv;charset=utf-8'\}\)/);
 assert.match(js,/science-data-input/);
});

test('sample measurements are explicitly synthetic and scientific interpretation avoids causal claims',()=>{
 const html=source('laboratory.html'),js=source('scientific-data-lab.js');
 assert.match(html,/بيانات اصطناعية للتدرب فقط/);
 assert.match(html,/لا يثبت السببية/);
 assert.match(html,/لا تصف وحده كل العلاقات|does not capture every relationship/);
 assert.match(js,/Illustrative synthetic seedling-growth dataset/);
 assert.match(html,/does not establish causation/);
});

test('scientific data workspace does not persist user data or make network requests',()=>{
 const js=source('scientific-data-lab.js');
 for(const forbidden of ['fetch(','localStorage','sessionStorage','innerHTML','XMLHttpRequest','indexedDB']) assert.ok(!js.includes(forbidden),'unexpected side effect '+forbidden);
 assert.match(js,/new MutationObserver/);
 assert.match(js,/attributeFilter:\['lang'\]/);
});


test('scientific data parser validates every row and supports decimal-comma tables',()=>{
 const js=source('scientific-data-lab.js');
 assert.match(js,/function splitRow\(line,delimiter\)/);
 assert.match(js,/function numericCell\(raw,decimalComma\)/);
 assert.match(js,/rowError:/);
 assert.match(js,/columnError:/);
 assert.match(js,/headerError:/);
 assert.match(js,/columnLabels/);
 assert.match(js,/# provenance:/);
 assert.match(js,/user-provided data; source and collection method not verified/);
});

 
test('delimiter detection ignores separators inside quoted column labels',()=>{
 const js=source('scientific-data-lab.js');
 assert.match(js,/function detectDelimiter\(line\)/);
 assert.match(js,/const delimiter=detectDelimiter\(first\)/);
 assert.match(js,/if\(!quoted&&Object\.prototype\.hasOwnProperty\.call\(counts,ch\)\)counts\[ch\]\+\+/);
});
