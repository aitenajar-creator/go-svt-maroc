'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.resolve(__dirname, '..', 'mobile-app.html'), 'utf8');

test('profile-only school roles resolve to the same workspace as school memberships', () => {
  const mappings = [
    ['school_owner', 'schoolAdmin'],
    ['school_admin', 'schoolAdmin'],
    ['academic_director', 'schoolAdmin'],
    ['coordinator', 'schoolAdmin'],
    ['finance_manager', 'financeManager'],
    ['guardian', 'guardian'],
    ['parent', 'guardian']
  ];
  const mappingBlock = html.match(/normalizedProfileRole=\(\{([\s\S]*?)\}\)\[profileRole\]/);
  assert.ok(mappingBlock, 'profile role normalization map must exist');
  for (const [source, target] of mappings) {
    assert.match(mappingBlock[1], new RegExp(source + ":'" + target + "'"));
  }
  assert.match(html, /roleSet\.has\('schoolAdmin'\)/);
  assert.match(html, /roleSet\.has\('financeManager'\)/);
  assert.match(html, /roleSet\.add\(normalizedProfileRole==='admin'\?'admin':normalizedProfileRole\)/);
});

test('mobile app labels normalized school and finance roles exactly once', () => {
  assert.equal((html.match(/schoolAdmin:'إدارة المؤسسة'/g) || []).length, 1);
  assert.equal((html.match(/financeManager:'المسؤول المالي'/g) || []).length, 1);
});

test('school management and finance manager roles route to the dedicated finance workspace', () => {
  assert.ok(html.includes("if(roleSet.has('schoolAdmin')||roleSet.has('financeManager'))out.push(tile('📊',t3('الإدارة المالية','Gestion financière','Finance management')"));
  assert.match(html, /تسجيل المداخيل والمصاريف وتتبع الرصيد وسجل العمليات/);
  assert.match(html, /\/school-finance\.html/);
  assert.doesNotMatch(html, /الإدارة المالية والمدرسية|Finance and school management/);
});
