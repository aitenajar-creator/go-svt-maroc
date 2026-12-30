/* Isolated learner-reader fixture: one authenticated student, one private lesson
 * and a localStorage-persisted student_progress table. It never contacts Supabase.
 */
module.exports = function installReaderFixture() {
  const KEY = 'gosvt-reader-progress-v1';
  const STUDENT = { id: '20000000-0000-4000-8000-000000000002', email: 'student@fixture.invalid', user_metadata: { display_name: 'Fixture Student' } };
  const LESSON = {
    id: '20000000-0000-4000-8000-000000000101',
    title: 'Le flux de la matière',
    content_html: '<main id="lesson-content"><h1>Le flux de la matière</h1><p>Contenu de cours isolé pour le test navigateur.</p></main>'
  };
  const read = () => {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]'); }
    catch (_) { return []; }
  };
  const save = rows => localStorage.setItem(KEY, JSON.stringify(rows));
  let progress = read();
  function rowsFor(table) {
    progress = read();
    if (table === 'profiles') return [{ id: STUDENT.id, role: 'student' }];
    if (table === 'private_student_lessons') return [LESSON];
    if (table === 'student_progress') return progress;
    return [];
  }
  function clone(value) { return value == null ? value : JSON.parse(JSON.stringify(value)); }
  class Query {
    constructor(table) { this.table = table; this.filters = []; }
    select() { return this; }
    eq(key, value) { this.filters.push(row => row[key] === value); return this; }
    in(key, values) { this.filters.push(row => values.includes(row[key])); return this; }
    order() { return this; }
    range(a, b) { this.bounds = [a, b]; return this; }
    limit(n) { this.max = n; return this; }
    upsert(value) {
      progress = read();
      const row = clone(value);
      const index = progress.findIndex(item => item.student_id === row.student_id && item.content_key === row.content_key && item.content_type === row.content_type);
      if (index >= 0) progress[index] = { ...progress[index], ...row };
      else progress.push(row);
      save(progress);
      return Promise.resolve({ data: null, error: null });
    }
    result(single) {
      let rows = rowsFor(this.table).filter(row => this.filters.every(fn => fn(row)));
      if (this.bounds) rows = rows.slice(this.bounds[0], this.bounds[1] + 1);
      if (this.max != null) rows = rows.slice(0, this.max);
      return { data: clone(single ? rows[0] || null : rows), error: null };
    }
    maybeSingle() { return Promise.resolve(this.result(true)); }
    single() { return Promise.resolve(this.result(true)); }
    then(resolve, reject) { return Promise.resolve(this.result(false)).then(resolve, reject); }
  }
  const client = {
    auth: {
      onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; },
      getSession: async () => ({ data: { session: { user: STUDENT } }, error: null }),
      getUser: async () => ({ data: { user: STUDENT }, error: null })
    },
    from(table) { return new Query(table); }
  };
  window.GoSVTRuntimeConfig = { supabaseUrl: 'https://fixture.invalid', supabasePublishableKey: 'fixture-public-key' };
  window.supabase = { createClient: () => client };
  window.__readerFixture = { snapshot: () => clone(read()) };
};
