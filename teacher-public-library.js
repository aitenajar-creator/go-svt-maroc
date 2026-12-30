(() => {
  const cfg = window.GoSVTTeacherSupabaseConfig;
  if (!cfg || !window.supabase) { document.getElementById('status').textContent = 'تعذر تهيئة المكتبة حالياً.'; return; }
  const db = window.supabase.createClient(cfg.url, cfg.publishableKey);
  const $ = id => document.getElementById(id);
  const labels = {curriculum:'المناهج والتوجيهات',lesson:'الدروس',worksheet:'الجذاذات',presentation:'العروض التقديمية',assessment:'الفروض والتقويم',exam:'الامتحانات',correction:'التصحيح',planning:'التخطيط السنوي',professional:'وثائق مهنية',training:'التكوين المستمر',other:'موارد أخرى'};
  const levels = {tc:'الجذع المشترك','1bac':'الأولى باكالوريا','2bac':'الثانية باكالوريا'};
  const streams = {experimental:'العلوم التجريبية',svt:'علوم الحياة والأرض',physics:'العلوم الفيزيائية',math:'العلوم الرياضية',other:'مسالك أخرى'};
  const PAGE_SIZE = 12;
  const RESOURCE_FIELDS = 'id,title,description,category,school_level,school_stream,language,school_year,chapter,theme,file_name,mime_type,size_bytes,public_object_path,published_at';
  const state = {rows:[], page:0, total:0, loading:false, requestId:0};
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function safeSearch(value) {
    return String(value || '').replace(/[,()"'\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
  }
  function buildQuery() {
    const safe = safeSearch($('q').value);
    let query = db.from('teacher_public_resources').select(RESOURCE_FIELDS, {count:'exact'});
    for (const [id, column] of [['category','category'],['level','school_level'],['stream','school_stream'],['language','language'],['school-year','school_year']]) {
      const value = $(id).value;
      if (value) query = query.eq(column, value);
    }
    if (safe) {
      query = query.or(['title','description','file_name','chapter','theme'].map(column => column + '.ilike.%' + safe + '%').join(','));
    }
    const sort = $('sort').value;
    if (sort === 'oldest') query = query.order('published_at', {ascending:true});
    else if (sort === 'title') query = query.order('title', {ascending:true});
    else query = query.order('published_at', {ascending:false});
    const from = state.page * PAGE_SIZE;
    return query.range(from, from + PAGE_SIZE - 1);
  }
  function card(r) {
    const tags = [labels[r.category], levels[r.school_level], streams[r.school_stream], r.language === 'ar' ? 'العربية' : r.language === 'fr' ? 'الفرنسية' : '', r.school_year, r.chapter, r.theme].filter(Boolean);
    const preview = ['application/pdf','image/jpeg','image/png','image/webp'].includes(r.mime_type);
    return '<article class="card"><span class="tag">' + esc(labels[r.category] || 'مورد تربوي') + '</span><h2>' + esc(r.title) + '</h2><p>' + esc(r.description || 'مورد تربوي منشور بموافقة صاحبه.') + '</p><div class="tags">' + tags.slice(1).map(t => '<span class="tag">' + esc(t) + '</span>').join('') + '</div><div class="actions"><button type="button" data-public-open="' + esc(r.id) + '" data-preview="' + (preview ? '1' : '0') + '">' + (preview ? 'معاينة' : 'تحميل') + '</button></div></article>';
  }
  function totalPages() { return Math.max(1, Math.ceil(state.total / PAGE_SIZE)); }
  function updatePagination() {
    const pages = totalPages();
    const pagination = $('pagination');
    pagination.hidden = state.total <= PAGE_SIZE;
    $('page-info').textContent = 'الصفحة ' + (state.page + 1) + ' من ' + pages;
    $('page-prev').disabled = state.page <= 0;
    $('page-next').disabled = state.page + 1 >= pages;
  }
  function render() {
    $('resources').innerHTML = state.rows.map(card).join('');
    updatePagination();
    $('status').textContent = state.total
      ? 'عدد الموارد المعروضة: ' + state.rows.length + ' من أصل ' + state.total + ' مورد'
      : 'لا توجد موارد تطابق خيارات البحث.';
  }
  async function loadPage() {
    const requestId = ++state.requestId;
    state.loading = true;
    $('status').textContent = 'جارٍ تحميل الموارد المنشورة...';
    if ($('page-prev')) $('page-prev').disabled = true;
    if ($('page-next')) $('page-next').disabled = true;
    try {
      const {data, error, count} = await buildQuery();
      if (requestId !== state.requestId) return;
      if (error) throw error;
      state.rows = data || [];
      state.total = count === null || count === undefined ? state.rows.length : Number(count);
      render();
    } catch (error) {
      if (requestId !== state.requestId) return;
      state.rows = [];
      state.total = 0;
      $('resources').innerHTML = '';
      $('pagination').hidden = true;
      $('status').textContent = 'تعذر تحميل الموارد. حاول لاحقاً.';
    } finally {
      if (requestId === state.requestId) state.loading = false;
    }
  }
  function applyFilters() {
    state.page = 0;
    loadPage();
  }
  let searchTimer = null;
  $('q').addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(applyFilters, 250);
  });
  ['category','level','stream','language','school-year','sort'].forEach(id => $(id).addEventListener('change', applyFilters));
  $('page-prev').addEventListener('click', () => {
    if (state.loading || state.page <= 0) return;
    state.page--;
    loadPage();
    $('resources').scrollIntoView({behavior:'smooth', block:'start'});
  });
  $('page-next').addEventListener('click', () => {
    if (state.loading || state.page + 1 >= totalPages()) return;
    state.page++;
    loadPage();
    $('resources').scrollIntoView({behavior:'smooth', block:'start'});
  });
  $('resources').addEventListener('click', async e => {
    const b = e.target.closest('[data-public-open]');
    if (!b) return;
    const tab = window.open('about:blank', '_blank');
    if (tab) {
      try { tab.opener = null; tab.document.title = 'جارٍ تجهيز الملف...'; } catch (_) {}
    }
    b.disabled = true;
    try {
      const {data, error} = await db.functions.invoke('teacher-publication', {body:{action:'public-url', public_resource_id:b.dataset.publicOpen, preview:b.dataset.preview === '1'}});
      if (error || !data?.signedUrl) throw error || new Error(data?.error || 'تعذر تجهيز رابط الملف');
      if (tab && !tab.closed) tab.location.replace(data.signedUrl);
      else throw new Error('اسمح بالنوافذ المنبثقة لهذا الموقع ثم أعد المحاولة.');
    } catch (err) {
      if (tab && !tab.closed) tab.close();
      $('status').textContent = err.message || 'تعذر فتح الملف.';
    } finally {
      b.disabled = false;
    }
  });
  loadPage();
})();
