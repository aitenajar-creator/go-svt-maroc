const test = require('node:test');
const assert = require('node:assert/strict');
const { source, between, browser, node, query, flush } = require('./helpers.cjs');

test('teacher community combines shared library, upload and personal tools in one workspace', () => {
  const html = source('teacher-community.html');
  const js = source('teacher-community.js');
  assert.match(html, /<nav id="tc-workspace-nav" class="tc-workspace-nav" aria-label="أدوات مساحة الأستاذ" hidden>/);
  for (const marker of ['data-workspace-link="library"','data-workspace-upload','data-workspace-panel="mine"','data-workspace-panel="favorites"','data-workspace-panel="directory"','data-workspace-panel="profile"','id="tc-workspace-admin"']) {
    assert.ok(html.includes(marker), 'workspace navigation is missing ' + marker);
  }
  assert.doesNotMatch(js, /tc-category-index #library\{display:none/i, 'the shared library must stay visible on the community home');
  assert.match(js, /document\.body\.classList\.add\('tc-category-index'\)/);
  assert.match(js, /\$\('tc-workspace-nav'\)\.hidden = !user/);
  assert.match(js, /\$\('tc-workspace-admin'\)\.hidden = !isAdmin/);
  assert.match(js, /memberStatusLabels = \{pending:'قيد المراجعة', approved:'مقبول', suspended:'معلق'\}/);
  assert.match(js, /memberStatusLabels\[m\.status\]/);
});

test('community admin can search, filter and inspect member profiles without loading every row', () => {
  const html = source('teacher-community.html');
  const js = source('teacher-community.js');
  for (const marker of ['tc-admin-member-search', 'tc-admin-member-status', 'tc-admin-member-reset', 'tc-admin-members-summary', 'tc-member-dialog']) {
    assert.ok(html.includes(marker), 'admin member UI is missing ' + marker);
  }
  assert.ok(js.includes('عرض الملف'));
  assert.ok(js.includes("adminMemberQuery.or('display_name.ilike.' + pattern"));
  assert.ok(js.includes("adminMemberQuery.eq('status', adminMemberStatus)"));
  assert.ok(js.includes('data-view-member'));
  assert.ok(js.includes('function openMemberProfile(memberRow)'));
  assert.ok(js.includes("adminMembersById.get(b.dataset.viewMember)"));
  assert.ok(js.includes("tc-admin-member-reset") && js.includes("loadAdmin(true,'members')"));

  const b = browser();
  const dialog = node(); dialog.open = false; let shown = 0; dialog.showModal = () => { shown++; dialog.open = true; };
  const body = node();
  b.nodes.set('tc-member-dialog', dialog);
  b.nodes.set('tc-member-dialog-body', body);
  b.context.$ = id => b.nodes.get(id) || null;
  b.run("function dateLabel(v){return String(v).slice(0,10);}");
  b.run("const memberStatusLabels = {pending:'قيد المراجعة', approved:'مقبول', suspended:'معلق'};");
  b.run(between(js, '  function openMemberProfile(memberRow)', '  async function handleAdminAction'));
  b.context.openMemberProfile({
    user_id: 'teacher-1', display_name: 'أستاذة علوم', professional_title: 'أستاذة مادة', school_name: 'ثانوية',
    city: 'الرباط', region: 'الرباط-سلا', bio: 'سيرة', interests: ['الوراثة', 'المناعة'], skills: ['البرمجة'],
    teaching_levels: ['2BAC'], streams: ['SVT'], status: 'pending', created_at: '2026-12-01T00:00:00Z', is_profile_public: true
  });
  assert.equal(shown, 1);
  const texts = body.children.map(child => child.textContent).join('|');
  assert.match(texts, /أستاذة علوم/);
  assert.match(texts, /قيد المراجعة/);
  assert.match(texts, /الوراثة، المناعة/);
  assert.match(texts, /الرباط/);
});

test('resource cards show publication state only for active own requests and offer resubmission after withdrawal or rejection', () => {
  const js = source('teacher-community.js');
  const b = browser();
  b.run(between(js, "  const $ = id => document.getElementById(id);", '  async function loadFavoriteIds'));
  b.run("user={id:'teacher-1'}; member={status:'approved'}; isAdmin=false; favoriteResourceIds=new Set();");
  b.context.resource = {
    id: 'res-1', owner_id: 'teacher-1', title: 'درس', description: '', category: 'lesson',
    file_name: 'lesson.pdf', mime_type: 'application/pdf', size_bytes: 1024, status: 'published',
    is_shared: true, created_at: '2026-12-30T00:00:00Z'
  };
  let html = b.run('resourceCard(resource,true)');
  assert.match(html, /data-publication-submit="res-1"/);
  assert.doesNotMatch(html, /data-publication-withdraw/);
  assert.match(html, /طلب النشر في المكتبة العامة/);

  b.run("publicationRequests.set('res-1',{id:'req-1',resource_id:'res-1',status:'pending'})");
  html = b.run('resourceCard(resource,true)');
  assert.match(html, /data-publication-withdraw="res-1"/);
  assert.match(html, /سحب طلب النشر العام/);
  assert.doesNotMatch(html, /data-publication-submit/);
  assert.match(html, /طلب النشر العام قيد المراجعة/);

  b.run("publicationRequests.set('res-1',{id:'req-1',resource_id:'res-1',status:'approved'})");
  html = b.run('resourceCard(resource,true)');
  assert.match(html, /data-publication-withdraw="res-1"/);
  assert.match(html, /إيقاف النشر العام/);
  assert.match(html, /منشور في المكتبة العامة/);
  assert.doesNotMatch(html, /data-publication-submit/);

  b.run("publicationRequests.set('res-1',{id:'req-1',resource_id:'res-1',status:'withdrawn'})");
  html = b.run('resourceCard(resource,true)');
  assert.match(html, /data-publication-submit="res-1"/);
  assert.doesNotMatch(html, /data-publication-withdraw/);
  assert.match(html, /تم سحب طلب النشر العام/);

  html = b.run('resourceCard(resource,false)');
  assert.doesNotMatch(html, /data-publication-submit/);
  assert.doesNotMatch(html, /data-publication-withdraw/);
});

test('publication requests hydrate per resource and ignore stale sessions', async () => {
  const js = source('teacher-community.js');
  const operations = [];
  const activeUser = { id: 'teacher-1' };
  const b = browser({
    user: activeUser,
    publicationRequests: new Map(),
    captureCommunitySession: () => ({ user: activeUser, generation: 1 }),
    communitySessionIsCurrent: snapshot => !!snapshot && snapshot.user.id === activeUser.id,
    client: { from: table => { assert.equal(table, 'teacher_publication_requests'); return query({ data: [{ id: 'req-1', resource_id: 'res-1', status: 'approved' }], error: null }, operations); } }
  });
  b.run(between(js, '  async function loadPublicationRequests', '  let teacherDirectoryRows'));
  await b.context.loadPublicationRequests(['res-1']);
  assert(operations.some(op => op[0] === 'in' && op[1] === 'resource_id'));
  assert.equal(b.context.publicationRequests.get('res-1').status, 'approved');

  const stale = browser({
    user: activeUser,
    publicationRequests: new Map(),
    captureCommunitySession: () => ({ user: activeUser, generation: 1 }),
    communitySessionIsCurrent: () => false,
    client: { from: () => query({ data: [{ id: 'req-2', resource_id: 'res-2', status: 'pending' }], error: null }) }
  });
  stale.run(between(js, '  async function loadPublicationRequests', '  let teacherDirectoryRows'));
  await stale.context.loadPublicationRequests(['res-2']);
  assert.equal(stale.context.publicationRequests.size, 0);
});

test('withdraw and submit actions guard ownership, keep state fresh and refresh workspace lists', async () => {
  const js = source('teacher-community.js');
  const activeUser = { id: 'teacher-1' };
  const calls = { invoke: [], notices: [], loads: [], confirm: 0 };
  const b = browser({
    user: activeUser,
    isAdmin: false,
    publicationRequests: new Map([['res-1', { id: 'req-1', resource_id: 'res-1', status: 'pending' }]]),
    captureCommunitySession: () => ({ user: activeUser, generation: 1 }),
    communitySessionIsCurrent: () => true,
    notifyAction: (message, tone) => calls.notices.push({ message, tone }),
    confirmAction: async () => { calls.confirm++; return true; },
    findResource: async id => ({ id, owner_id: 'teacher-1', status: 'published' }),
    loadLibrary: async () => { calls.loads.push('library'); },
    loadMyResources: async () => { calls.loads.push('my'); },
    loadAdmin: async () => { calls.loads.push('admin'); },
    loadAdminActivity: async () => { calls.loads.push('activity'); },
    client: {
      from: () => query({ data: null, error: null }),
      functions: { invoke: async (name, options) => {
        calls.invoke.push({ name, body: options.body });
        if (options.body.action === 'submit') return { data: { request: { id: 'req-9', status: 'pending' } }, error: null };
        return { data: { status: 'withdrawn' }, error: null };
      } }
    }
  });
  b.run(between(js, '  async function resourceAction', '  async function init'));
  const makeButton = dataset => ({ dataset, disabled: false, isConnected: true });

  const withdrawButton = makeButton({ publicationWithdraw: 'res-1' });
  await b.context.resourceAction({ target: { closest: () => withdrawButton } });
  assert.deepEqual(JSON.parse(JSON.stringify(calls.invoke[0])), { name: 'teacher-publication', body: { action: 'withdraw', request_id: 'req-1' } });
  assert.equal(b.context.publicationRequests.get('res-1').status, 'withdrawn');
  assert.equal(withdrawButton.disabled, false);
  assert(calls.loads.includes('library') && calls.loads.includes('my'));
  assert.equal(calls.notices.at(-1).tone, 'success');

  const submitButton = makeButton({ publicationSubmit: 'res-1' });
  await b.context.resourceAction({ target: { closest: () => submitButton } });
  assert.equal(calls.confirm, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(calls.invoke[1])), { name: 'teacher-publication', body: { action: 'submit', resource_id: 'res-1', consent: true } });
  assert.equal(b.context.publicationRequests.get('res-1').status, 'pending');
  assert.equal(submitButton.disabled, false);
  assert.match(calls.notices.at(-1).message, /طلب النشر العام/);

  const beforeStaleInvoke = calls.invoke.length;
  b.context.publicationRequests.clear();
  const staleButton = makeButton({ publicationWithdraw: 'res-2' });
  await b.context.resourceAction({ target: { closest: () => staleButton } });
  assert.equal(calls.invoke.length, beforeStaleInvoke, 'stale withdraw must not invoke the publication function without a request');
  assert.equal(calls.notices.at(-1).tone, 'error');
  assert.match(calls.notices.at(-1).message, /لا يوجد طلب نشر عام/);
  await flush();
});
