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
  for (const [source, target] of mappings) {
    assert.match(html, new RegExp(source + '\\s*:\\s*' + target));
  }
  assert.match(html, /roleSet\.has\('schoolAdmin'\)/);
  assert.match(html, /roleSet\.has\('financeManager'\)/);
});

test('mobile app labels normalized school and finance roles', () => {
  assert.match(html, /schoolAdmin:'إدارة المؤسسة'/);
  assert.match(html, /financeManager:'المسؤول المالي'/);
});
