const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { root } = require('./helpers.cjs');

const source = fs.readFileSync(path.join(root, 'student-space.js'), 'utf8');
const start = source.indexOf('async function renderManagerStudentRegistry(container)');
const end = source.indexOf('function renderStudentSpace()', start);
const registry = source.slice(start, end);

test('Masahati student registry prevents overlapping refresh requests', () => {
  assert.ok(registry.includes('registryLoadInFlight=false'));
  assert.ok(registry.includes('if(registryLoadInFlight) return;'));
  assert.ok(registry.includes('registryLoadInFlight=true;'));
  assert.ok(registry.includes('registryLoadInFlight=false;'));
});

test('student registry always restores refresh control after success or failure', () => {
  assert.ok(registry.includes('if(refreshButton) refreshButton.disabled=true;'));
  assert.ok(registry.includes('} finally {'));
  assert.ok(registry.includes('if(refreshButton) refreshButton.disabled=false;'));
});

test('student registry handles missing backend and failed RPC without discarding last good data', () => {
  assert.ok(registry.includes("typeof window.supabaseClient.rpc!=='function'"));
  assert.ok(registry.includes("window.supabaseClient.rpc('gosvt_admin_student_registry')"));
  assert.ok(registry.includes('if(error) throw error;'));
  assert.ok(registry.includes('studentsLoaded?tr('));
  assert.ok(registry.includes('students=Array.isArray(data)?data:[];'));
});

test('student registry reports successful load count and logs technical failures', () => {
  assert.ok(registry.includes('عدد الحسابات: '));
  assert.ok(registry.includes("console.error('[GoSVT] Student registry load failed:',error)"));
});
