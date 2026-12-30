'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {source} = require('./helpers.cjs');

function createWorker() {
  const handlers = {};
  const stores = new Map();
  function cache(name) {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    return {
      async match(request) {
        const key = typeof request === 'string' ? request : request.url;
        const hit = store.get(key);
        return hit ? hit.clone() : undefined;
      },
      async put(request, response) {
        const key = typeof request === 'string' ? request : request.url;
        store.set(key, response.clone());
      },
      async keys() {
        return Array.from(store.keys(), key => new Request(key));
      },
      async delete(request) {
        const key = typeof request === 'string' ? request : request.url;
        return store.delete(key);
      },
      async addAll(requests) {
        for (const request of requests) {
          const key = typeof request === 'string' ? request : request.url;
          store.set(key, new Response('shell:' + key));
        }
      }
    };
  }
  const context = vm.createContext({
    URL,
    Request,
    Response,
    caches: {
      open: async name => cache(name),
      keys: async () => Array.from(stores.keys()),
      delete: async name => stores.delete(name)
    },
    fetch: async request => new Response('network:' + (typeof request === 'string' ? request : request.url)),
    self: {
      location: {origin: 'https://fixture.invalid'},
      addEventListener: (name, handler) => { handlers[name] = handler; }
    }
  });
  vm.runInContext(source('sw.js'), context);
  return {
    context,
    handlers,
    stores,
    cache,
    shellCache: vm.runInContext('SHELL_CACHE', context),
    runtimeCache: vm.runInContext('RUNTIME_CACHE', context),
    maxEntries: vm.runInContext('MAX_RUNTIME_ENTRIES', context)
  };
}

async function dispatch(worker, request) {
  let pending;
  worker.handlers.fetch({request, respondWith: promise => { pending = promise; }});
  assert.ok(pending, 'fetch handler must respond');
  return pending;
}

test('uncached offline navigations show offline.html instead of a misleading cached homepage', async () => {
  const worker = createWorker();
  await worker.cache(worker.shellCache).put('https://fixture.invalid/', new Response('HOME_PAGE'));
  await worker.cache(worker.shellCache).put('https://fixture.invalid/offline.html', new Response('OFFLINE_PAGE'));
  await worker.cache(worker.runtimeCache).put('https://fixture.invalid/cached-page', new Response('CACHED_PAGE'));
  worker.context.fetch = async () => { throw new Error('offline'); };

  const missing = await dispatch(worker, {url: 'https://fixture.invalid/missing-page', method: 'GET', mode: 'navigate'});
  assert.equal(await missing.text(), 'OFFLINE_PAGE');

  const cached = await dispatch(worker, {url: 'https://fixture.invalid/cached-page', method: 'GET', mode: 'navigate'});
  assert.equal(await cached.text(), 'CACHED_PAGE');
});

test('versioned assets are served from the exact cached URL before hitting the network', async () => {
  const worker = createWorker();
  let calls = 0;
  worker.context.fetch = async () => new Response('fresh-' + (++calls));
  await worker.cache(worker.shellCache).put('https://fixture.invalid/script.js', new Response('shell-old'));

  const first = await dispatch(worker, {url: 'https://fixture.invalid/script.js?v=2', method: 'GET'});
  assert.equal(await first.text(), 'fresh-1');
  const second = await dispatch(worker, {url: 'https://fixture.invalid/script.js?v=2', method: 'GET'});
  assert.equal(await second.text(), 'fresh-1');
  assert.equal(calls, 1, 'the versioned URL must not hit the network again');

  worker.context.fetch = async () => { throw new Error('offline'); };
  const offline = await dispatch(worker, {url: 'https://fixture.invalid/script.js?v=2', method: 'GET'});
  assert.equal(await offline.text(), 'fresh-1');
});

test('runtime cache is trimmed to the configured entry limit', async () => {
  const worker = createWorker();
  const total = worker.maxEntries + 10;
  for (let index = 0; index < total; index += 1) {
    const response = await dispatch(worker, {url: `https://fixture.invalid/asset-${index}.js?v=1`, method: 'GET'});
    assert.match(await response.text(), /^network:/);
  }
  const keys = Array.from(worker.stores.get(worker.runtimeCache).keys());
  assert.equal(keys.length, worker.maxEntries);
  assert.ok(!keys.includes('https://fixture.invalid/asset-0.js?v=1'), 'oldest entries must be evicted first');
  assert.ok(keys.includes(`https://fixture.invalid/asset-${total - 1}.js?v=1`), 'newest entries must be retained');
});

test('install manifests declare a stable id and separate maskable icon purposes', () => {
  for (const name of ['manifest.webmanifest', 'mobile-app.webmanifest']) {
    const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', name), 'utf8'));
    assert.ok(typeof manifest.id === 'string' && manifest.id.startsWith('/'), name + ' id must be a site path');
    assert.ok(manifest.icons.some(icon => icon.purpose === 'maskable'), name + ' must provide a maskable icon');
    for (const icon of manifest.icons) {
      assert.ok(!/\s/.test(icon.purpose), name + ' icon purpose must be a single token');
    }
  }
});
