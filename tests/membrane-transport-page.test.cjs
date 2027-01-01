const test=require('node:test');
const assert=require('node:assert/strict');
const {source}=require('./helpers.cjs');

test('membrane transport lab is linked from physiology and identifies itself as a simulation',()=>{
 const physiology=source('student-physiology-lab.html');
 const lab=source('student-membrane-transport-lab.html');
 assert.match(physiology,/student-membrane-transport-lab\.html/);
 assert.match(lab,/student-membrane-transport\.js\?v=20270101-osmosis-v1/);
 assert.match(lab,/student-membrane-transport-lab\.css\?v=20270101-osmosis-v1/);
 assert.match(lab,/محاكاة رقمية تعليمية ببيانات افتراضية/);
 assert.match(lab,/لا يمر المذاب/);
 assert.match(lab,/Limits|حدود النموذج/);
});

test('osmosis lab has Arabic French and English controls and visible scientific limitations',()=>{
 const lab=source('student-membrane-transport-lab.html');
 for(const lang of ['ar','fr','en'])assert.ok(lab.includes('data-language="'+lang+'"'));
 for(const id of ['left-concentration','right-concentration','step-water','run-water','reset-water','volume-a','volume-b','concentration-a','concentration-b','gradient-value','movement-value'])assert.ok(lab.includes('id="'+id+'"'),'missing '+id);
 assert.match(lab,/لا يجوز تعميم فرضية مرور الماء وحده/);
 assert.match(lab,/ΔV/);
 assert.match(lab,/0.02 ×/);
 assert.match(lab,/ليستا ثابتين فيزيائيين/);
});
