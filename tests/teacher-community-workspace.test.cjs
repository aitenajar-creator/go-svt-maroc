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

test('community admin bulk member tools are present and bulk writes stay session-guarded', () => {
  const html = source('teacher-community.html');
  const js = source('teacher-community.js');
  for (const id of ['tc-admin-member-bulk','tc-admin-member-select-all','tc-admin-member-selected-count','tc-admin-member-bulk-approve','tc-admin-member-bulk-suspend','tc-admin-members-export','tc-admin-member-bulk-status']) {
    assert.ok(html.includes('id="' + id + '"'), 'bulk member UI is missing ' + id);
  }
  assert.ok(js.includes('data-select-member'));
  const bulk = between(js, '  async function updateSelectedMemberStatus(status)', '  async function exportAdminMembers()');
  const request = bulk.indexOf("client.from('teacher_community_members')");
  assert.ok(request >= 0);
  assert.ok(bulk.lastIndexOf('communitySessionIsCurrent(session)', request) >= 0, 'session must be checked before bulk write');
  assert.ok(bulk.indexOf('communitySessionIsCurrent(session)', request) > request, 'session must be rechecked after bulk write');
  assert.ok(bulk.includes('confirmAction('), 'bulk action requires confirmation');
  assert.ok(bulk.includes("in('user_id', targets).select('user_id')"), 'bulk action must be scoped to selected ids');
  assert.ok(js.includes("$('tc-admin-members-export')?.addEventListener('click',exportAdminMembers)"));
  assert.ok(js.includes("teacher-community-members-' + new Date().toISOString().slice(0,10) + '.csv'"));
});

test('member selection updates bulk controls and drops stale ids', () => {
  const js = source('teacher-community.js');
  const b = browser();
  const list = node();
  const boxA = node(); boxA.dataset.selectMember = 'm1';
  const boxB = node(); boxB.dataset.selectMember = 'm2';
  list.querySelectorAll = selector => selector === '[data-select-member]' ? [boxA, boxB] : [];
  const selectAll = node(), count = node(), approve = node(), suspend = node();
  selectAll.id = 'tc-admin-member-select-all';
  const nodes = {
    'tc-admin-members': list,
    'tc-admin-member-select-all': selectAll,
    'tc-admin-member-selected-count': count,
    'tc-admin-member-bulk-approve': approve,
    'tc-admin-member-bulk-suspend': suspend
  };
  b.context.$ = id => nodes[id] || null;
  b.run("const adminMembersById = new Map([['m1',{user_id:'m1',status:'pending'}],['m2',{user_id:'m2',status:'pending'}]]);");
  b.run("const adminSelectedMembers = new Set(['missing']);let adminMembersBulkBusy=false;");
  b.run(between(js, '  function syncAdminMemberSelection()', '  async function updateSelectedMemberStatus(status)'));
  b.context.syncAdminMemberSelection();
  assert.equal(b.run("adminSelectedMembers.has('missing')"), false, 'unloaded ids must be pruned');
  assert.equal(boxA.checked, false);
  assert.equal(selectAll.disabled, false);
  assert.equal(approve.disabled, true);

  selectAll.checked = true;
  b.context.handleMemberSelectionChange({ target: selectAll });
  assert.equal(b.run('adminSelectedMembers.size'), 2);
  assert.equal(boxA.checked, true);
  assert.equal(boxB.checked, true);
  assert.equal(count.textContent, 'تم تحديد 2 عضواً');
  assert.equal(approve.disabled, false);
  assert.equal(suspend.disabled, false);

  boxA.checked = false;
  b.context.handleMemberSelectionChange({ target: boxA });
  assert.equal(b.run("adminSelectedMembers.has('m1')"), false);
  assert.equal(b.run("adminSelectedMembers.has('m2')"), true);
  assert.equal(selectAll.indeterminate, true);
  assert.equal(count.textContent, 'تم تحديد 1 عضواً');

  selectAll.checked = false;
  b.context.handleMemberSelectionChange({ target: selectAll });
  assert.equal(b.run('adminSelectedMembers.size'), 0);
  assert.equal(count.textContent, 'لم يتم تحديد أي عضو');
  assert.equal(approve.disabled, true);
});

test('bulk member status update confirms, excludes already-matching statuses and reloads admin lists', async () => {
  const js = source('teacher-community.js');
  const operations = [], notices = [], loads = [];
  const b = browser({
    isAdmin: true,
    user: { id: 'admin-1' },
    adminMembersById: new Map([
      ['m1', { user_id: 'm1', status: 'pending' }],
      ['m2', { user_id: 'm2', status: 'pending' }],
      ['m3', { user_id: 'm3', status: 'approved' }]
    ]),
    adminSelectedMembers: new Set(['m1', 'm2', 'm3']),
    adminMembersBulkBusy: false,
    captureCommunitySession: () => ({ user: { id: 'admin-1' }, generation: 1 }),
    communitySessionIsCurrent: () => true,
    confirmAction: async (message, title, confirmLabel) => { notices.push({ confirm: { message, title, confirmLabel } }); return true; },
    notifyAction: (message, tone) => notices.push({ message, tone }),
    tr: value => value,
    memberStatusLabels: { pending: 'قيد المراجعة', approved: 'مقبول', suspended: 'معلق' },
    loadAdmin: async () => { loads.push('admin'); },
    client: { from: table => { assert.equal(table, 'teacher_community_members'); return query({ data: [{ user_id: 'm1' }, { user_id: 'm2' }], error: null }, operations); } }
  });
  const statusEl = node(), approve = node(), suspend = node();
  b.context.$ = id => ({ 'tc-admin-member-bulk-status': statusEl, 'tc-admin-member-bulk-approve': approve, 'tc-admin-member-bulk-suspend': suspend })[id] || null;
  b.run(between(js, '  function syncAdminMemberSelection()', '  async function updateSelectedMemberStatus(status)'));
  b.run(between(js, '  async function updateSelectedMemberStatus(status)', '  async function exportAdminMembers()'));
  await b.context.updateSelectedMemberStatus('approved');
  const update = operations.find(op => op[0] === 'update');
  assert.ok(update, 'bulk update must be sent');
  assert.equal(update[1].status, 'approved');
  const inOp = operations.find(op => op[0] === 'in');
  assert.equal(inOp[1], 'user_id');
  assert.deepEqual(JSON.parse(JSON.stringify(inOp[2])), ['m1', 'm2'], 'already-approved members are excluded');
  assert.ok(operations.some(op => op[0] === 'select' && op[1] === 'user_id'));
  assert.equal(loads.length, 1);
  assert.equal(b.run('adminSelectedMembers.size'), 0);
  assert.equal(approve.disabled, true);
  assert.match(statusEl.textContent, /تم تحديث حالة 2 عضواً بنجاح/);
  assert.equal(notices.at(-1).tone, 'success');
  assert.match(notices[0].confirm.message, /2 عضواً/);
});

test('admin member CSV export applies sanitized server filters and protects cells', async () => {
  const js = source('teacher-community.js');
  const operations = [], anchors = [], revoked = [];
  let exportedBlob = null;
  class FakeBlob {
    constructor(parts, options) { this.parts = parts; this.type = options && options.type; this.text = parts.join(''); exportedBlob = this; }
  }
  const rows = [{
    user_id: 'm1', display_name: '=SUM(A1:A2)', professional_title: 'أستاذة', school_name: 'ثانوية',
    city: 'الرباط', region: 'الرباط-سلا', status: 'pending', created_at: '2026-12-01T00:00:00Z', is_profile_public: true
  }];
  const b = browser({
    isAdmin: true,
    user: { id: 'admin-1' },
    captureCommunitySession: () => ({ user: { id: 'admin-1' }, generation: 1 }),
    communitySessionIsCurrent: () => true,
    memberStatusLabels: { pending: 'قيد المراجعة', approved: 'مقبول', suspended: 'معلق' },
    dateLabel: value => String(value).slice(0, 10),
    Blob: FakeBlob,
    URL: { createObjectURL: () => 'blob:fixture', revokeObjectURL: url => revoked.push(url) },
    setTimeout: fn => { fn(); return 1; },
    clearTimeout: () => {},
    client: {
      from: table => {
        assert.equal(table, 'teacher_community_members');
        const q = query({ data: rows, error: null }, operations);
        q.or = (...args) => { operations.push(['or', ...args]); return q; };
        return q;
      }
    }
  });
  const search = node(); search.value = ' أستاذة = ';
  const status = node(); status.value = 'pending';
  const exportBtn = node(), bulkStatus = node();
  b.context.$ = id => ({
    'tc-admin-member-search': search, 'tc-admin-member-status': status,
    'tc-admin-members-export': exportBtn, 'tc-admin-member-bulk-status': bulkStatus
  })[id] || null;
  b.context.document.createElement = tag => { const el = node(); el.tag = tag; if (tag === 'a') anchors.push(el); return el; };
  b.run(between(js, '  function csvCell(value)', '  async function exportMyResources()'));
  b.run(between(js, '  async function exportAdminMembers()', '  function wire()'));
  await b.context.exportAdminMembers();
  assert.ok(operations.some(op => op[0] === 'or' && op[1].includes('display_name.ilike.%أستاذة%')), 'search filter must be sanitized and sent server-side');
  assert.ok(!operations.some(op => op[0] === 'or' && op[1].includes('=')), 'PostgREST filter characters must not pass through');
  assert.ok(operations.some(op => op[0] === 'eq' && op[1] === 'status' && op[2] === 'pending'));
  assert.ok(operations.some(op => op[0] === 'range' && op[1] === 0 && op[2] === 499));
  assert.equal(exportBtn.disabled, false);
  assert.equal(exportBtn.textContent, '⬇ تصدير الأعضاء CSV');
  assert.match(bulkStatus.textContent, /1 عضواً/);
  assert.equal(anchors.length, 1);
  assert.equal(anchors[0].href, 'blob:fixture');
  assert.match(anchors[0].download, /^teacher-community-members-\d{4}-\d{2}-\d{2}\.csv$/);
  assert.equal(revoked.length, 1);
  assert.ok(exportedBlob && exportedBlob.parts[0].charCodeAt(0) === 0xfeff, 'CSV must include a UTF-8 BOM');
  assert.ok(exportedBlob.text.includes('الاسم الكامل'));
  assert.ok(exportedBlob.text.includes('قيد المراجعة'));
  assert.ok(exportedBlob.text.includes("'=SUM(A1:A2)"), 'formula-like cells must be neutralized');
  assert.equal(exportedBlob.text.split('\r\n').length, 2);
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
