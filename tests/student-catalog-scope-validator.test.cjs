const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const validator = path.join(__dirname, '..', 'scripts', 'check-student-catalog.py');

function runCatalog(resource) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'student-catalog-scope-'));
  try {
    fs.mkdirSync(path.join(root, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(root, 'assets', 'resource.pdf'), 'fixture');
    fs.writeFileSync(path.join(root, 'student-platform-catalog.json'), JSON.stringify({ version: 1, resources: [resource] }));
    return spawnSync('python3', [validator, '--root', root], { encoding: 'utf8' });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

function baseResource(extra = {}) {
  return {
    id: 'fixture-resource',
    path: '/assets/resource.pdf',
    type: 'cours',
    title: 'Fixture resource',
    level: 'TC',
    tracks: ['TCS'],
    language: 'arabe',
    ...extra
  };
}

test('student catalog validator accepts explicit valid track and shared-skill scopes', () => {
  assert.equal(runCatalog(baseResource()).status, 0, 'normal track-scoped entry is valid');
  assert.equal(runCatalog(baseResource({ scope: 'shared-skill', level: undefined, tracks: [] })).status, 0, 'shared-skill entry is valid when it has no level or track assignment');
});

test('student catalog validator rejects unknown scopes and shared-skill track leakage', () => {
  const unknown = runCatalog(baseResource({ scope: 'global' }));
  assert.notEqual(unknown.status, 0);
  assert.match(unknown.stderr + unknown.stdout, /unsupported scope/);

  const leakedTracks = runCatalog(baseResource({ scope: 'shared-skill', tracks: ['TCS'] }));
  assert.notEqual(leakedTracks.status, 0);
  assert.match(leakedTracks.stderr + leakedTracks.stdout, /shared-skill resources must not carry level or track assignments/);

  const leakedLevel = runCatalog(baseResource({ scope: 'shared-skill', level: 'TC', tracks: [] }));
  assert.notEqual(leakedLevel.status, 0);
  assert.match(leakedLevel.stderr + leakedLevel.stdout, /shared-skill resources must not carry level or track assignments/);
});

test('student catalog validator rejects staff-only fiches and unclassified resource folders', () => {
  const fiches = runCatalog(baseResource({ type: 'fiches' }));
  assert.notEqual(fiches.status, 0);
  assert.match(fiches.stderr + fiches.stdout, /unsupported type fiches/);
  const ressources = runCatalog(baseResource({ type: 'ressources' }));
  assert.notEqual(ressources.status, 0);
  assert.match(ressources.stderr + ressources.stdout, /unsupported type ressources/);
});
