/* Shared, stateful browser fixture for the managed-assessment lifecycle.
 * State is stored per Playwright browser context so admin and learner tabs
 * exercise the same isolated backend without touching Supabase production.
 */
module.exports = function installLearningFixture() {
  const KEY = 'gosvt-learning-fixture-v1';
  const ADMIN = { id: '10000000-0000-4000-8000-000000000001', email: 'admin@fixture.invalid', user_metadata: { display_name: 'Fixture Admin' } };
  const STUDENT = { id: '20000000-0000-4000-8000-000000000002', email: 'student@fixture.invalid', user_metadata: { display_name: 'Fixture Student' } };
  const TRACKS = { TC: ['TCS', 'TCL'], '1BAC': ['1BACSE', '1BACSM', '1BACL'], '2BAC': ['2BACSVT', '2BACSP', '2BACSM'] };
  const fresh = () => ({ assessments: [], questions: [], attempts: [] });
  function read() {
    try { return JSON.parse(localStorage.getItem(KEY)) || fresh(); }
    catch (_) { return fresh(); }
  }
  window.__learningFixtureTrackMismatch = new URLSearchParams(window.location.search).has('trackMismatch');
  let db = read();
  let user = null;
  const listeners = [];
  const persist = () => localStorage.setItem(KEY, JSON.stringify(db));
  const clone = value => value == null ? value : JSON.parse(JSON.stringify(value));
  const error = message => ({ message });
  function profileRow() {
    return user?.id === ADMIN.id
      ? { id: ADMIN.id, role: 'admin', display_name: 'Fixture Admin' }
      : user?.id === STUDENT.id
        ? { id: STUDENT.id, role: 'student', display_name: 'Fixture Student' }
        : null;
  }
  function rowsFor(table) {
    // Each page has its own fixture instance; refresh shared context storage before reads.
    db = read();
    if (table === 'profiles') return profileRow() ? [profileRow()] : [];
    if (table === 'student_academic_profiles') return user?.id === STUDENT.id
      ? [{ student_id: STUDENT.id, study_level: window.__learningFixtureTrackMismatch ? '2BAC' : '2BAC', study_track: window.__learningFixtureTrackMismatch ? '2BACSP' : '2BACSVT' }]
      : [];
    if (table === 'learning_assessments') return db.assessments;
    if (table === 'learning_questions') return user?.id === ADMIN.id ? db.questions : [];
    if (table === 'learning_attempts') return db.attempts.filter(row => user?.id === ADMIN.id || row.student_id === user?.id);
    return [];
  }
  function cleanAnswers(attempt, answers) {
    const valid = {};
    for (const q of attempt.question_snapshot) {
      const value = answers?.[q.id];
      if (Number.isInteger(value) && value >= 0 && value < q.options.length) valid[q.id] = value;
    }
    return valid;
  }
  const sameAnswers = (a, b) => JSON.stringify(Object.keys(a || {}).sort().map(k => [k, a[k]])) === JSON.stringify(Object.keys(b || {}).sort().map(k => [k, b[k]]));
  function rpc(name, args) {
    // Keep admin and learner tabs on the same isolated browser-context state.
    db = read();
    if (!user) return { data: null, error: error('not_authenticated') };
    if (name === 'gosvt_platform_save_assessment') {
      if (user.id !== ADMIN.id || args.p_expected_user !== ADMIN.id) return { data: null, error: error('not_authorized') };
      const doc = args.p_document || {};
      const allowed = TRACKS[doc.study_level] || [];
      if (!doc.title || !Array.isArray(doc.study_tracks) || !doc.study_tracks.length || doc.study_tracks.some(t => !allowed.includes(t))) return { data: null, error: error('invalid_assessment') };
      if (doc.is_published && (!doc.reviewed || !Array.isArray(doc.questions) || doc.questions.length < 3)) return { data: null, error: error('assessment_not_reviewed') };
      const id = args.p_id || crypto.randomUUID();
      const previous = db.assessments.find(x => x.id === id);
      const revision = (previous?.revision || 0) + 1;
      db.assessments = db.assessments.filter(x => x.id !== id);
      db.questions = db.questions.filter(x => x.assessment_id !== id);
      const assessment = { id, title: doc.title, description: doc.description || '', study_level: doc.study_level, study_tracks: doc.study_tracks, duration_minutes: doc.duration_minutes, question_count: doc.questions.length, is_published: !!doc.is_published, revision, updated_at: new Date().toISOString() };
      db.assessments.push(assessment);
      doc.questions.forEach((q, i) => db.questions.push({ id: crypto.randomUUID(), assessment_id: id, prompt: q.prompt, options: q.options, answer: q.answer, explanation: q.explanation, points: q.points || 1, position: i }));
      persist();
      return { data: id, error: null };
    }
    if (name === 'gosvt_platform_start_assessment') {
      if (user.id !== STUDENT.id || args.p_expected_student !== STUDENT.id) return { data: null, error: error('not_authorized') };
      const assessment = db.assessments.find(x => x.id === args.p_assessment_id && x.is_published);
      const academic = rowsFor('student_academic_profiles')[0];
      if (!assessment || !academic || assessment.study_level !== academic.study_level || !assessment.study_tracks.includes(academic.study_track)) return { data: null, error: error('assessment_not_available_for_profile') };
      let attempt = db.attempts.find(x => x.student_id === user.id && x.assessment_id === assessment.id && !x.submitted_at);
      if (!attempt) {
        const snapshot = db.questions.filter(q => q.assessment_id === assessment.id).map(q => ({ id: q.id, prompt: q.prompt, options: q.options, answer: q.answer, explanation: q.explanation, points: q.points }));
        if (snapshot.length < 3) return { data: null, error: error('assessment_has_no_questions') };
        const now = Date.now();
        attempt = { id: crypto.randomUUID(), student_id: user.id, assessment_id: assessment.id, title_snapshot: assessment.title, question_snapshot: snapshot, started_at: new Date(now).toISOString(), deadline_at: new Date(now + assessment.duration_minutes * 60000).toISOString(), submitted_at: null, answers: {}, last_sequence: 0, score: null, max_score: snapshot.reduce((sum, q) => sum + q.points, 0), feedback: null };
        db.attempts.push(attempt); persist();
      }
      return { data: { id: attempt.id, title: attempt.title_snapshot, assessment_id: attempt.assessment_id, deadline_at: attempt.deadline_at, server_time: new Date().toISOString(), last_sequence: attempt.last_sequence, answers: attempt.answers, questions: attempt.question_snapshot.map(({ answer, explanation, ...q }) => q) }, error: null };
    }
    if (name === 'gosvt_platform_save_answers') {
      if (user.id !== STUDENT.id || args.p_expected_student !== STUDENT.id) return { data: null, error: error('not_authorized') };
      const attempt = db.attempts.find(x => x.id === args.p_attempt_id && x.student_id === user.id);
      if (!attempt || attempt.submitted_at) return { data: null, error: error('attempt_not_found_or_closed') };
      if (!Number.isSafeInteger(args.p_sequence) || args.p_sequence < 1) return { data: null, error: error('invalid_sequence') };
      if (Date.now() > Date.parse(attempt.deadline_at)) return { data: null, error: error('attempt_deadline_passed') };
      const clean = cleanAnswers(attempt, args.p_answers);
      if (args.p_sequence <= attempt.last_sequence) return { data: { accepted: args.p_sequence === attempt.last_sequence && sameAnswers(clean, attempt.answers), last_sequence: attempt.last_sequence }, error: null };
      attempt.answers = clean; attempt.last_sequence = args.p_sequence; persist();
      return { data: { accepted: true, last_sequence: attempt.last_sequence }, error: null };
    }
    if (name === 'gosvt_platform_submit_assessment') {
      if (user.id !== STUDENT.id || args.p_expected_student !== STUDENT.id) return { data: null, error: error('not_authorized') };
      const attempt = db.attempts.find(x => x.id === args.p_attempt_id && x.student_id === user.id);
      if (!attempt) return { data: null, error: error('attempt_not_found') };
      if (!attempt.submitted_at) {
        const clean = cleanAnswers(attempt, args.p_answers);
        if (Date.now() <= Date.parse(attempt.deadline_at)) {
          if (!Number.isSafeInteger(args.p_sequence) || args.p_sequence < attempt.last_sequence) return { data: null, error: error('attempt_updated_elsewhere') };
          if (args.p_sequence === attempt.last_sequence && !sameAnswers(clean, attempt.answers)) return { data: null, error: error('attempt_updated_elsewhere') };
          if (args.p_sequence > attempt.last_sequence) { attempt.answers = clean; attempt.last_sequence = args.p_sequence; }
        }
        let score = 0;
        attempt.feedback = attempt.question_snapshot.map(q => {
          const selected = Number.isInteger(attempt.answers[q.id]) ? attempt.answers[q.id] : null;
          const correct = selected === q.answer;
          const earned = correct ? q.points : 0; score += earned;
          return { id: q.id, prompt: q.prompt, options: q.options, answer: q.answer, explanation: q.explanation, points: q.points, selected, correct, earned };
        });
        attempt.score = score; attempt.submitted_at = new Date().toISOString(); persist();
      }
      return { data: { id: attempt.id, title: attempt.title_snapshot, score: attempt.score, maximum: attempt.max_score, percentage: Math.round(100 * attempt.score / attempt.max_score), feedback: attempt.feedback, submitted_at: attempt.submitted_at, server_graded: true }, error: null };
    }
    return { data: null, error: error('unknown_rpc:' + name) };
  }
  class Query {
    constructor(table) { this.table = table; this.filters = []; this.mutation = null; this.payload = null; }
    select() { return this; }
    eq(k, v) { this.filters.push(row => row[k] === v); return this; }
    in(k, values) { this.filters.push(row => values.includes(row[k])); return this; }
    is(k, v) { this.filters.push(row => row[k] === v); return this; }
    not(k, op, v) { this.filters.push(row => op === 'is' && v === null ? row[k] != null : true); return this; }
    gte(k, v) { this.filters.push(row => String(row[k]) >= String(v)); return this; }
    lt(k, v) { this.filters.push(row => String(row[k]) < String(v)); return this; }
    order() { return this; }
    range(a, b) { this.bounds = [a, b]; return this; }
    limit(n) { this.max = n; return this; }
    insert(value) { this.mutation = 'insert'; this.payload = value; return this; }
    upsert(value) { this.mutation = 'upsert'; this.payload = value; return this; }
    update(value) { this.mutation = 'update'; this.payload = value; return this; }
    delete() { this.mutation = 'delete'; return this; }
    result(single) {
      let rows = rowsFor(this.table).filter(row => this.filters.every(fn => fn(row)));
      if (this.mutation) {
        if (this.table === 'student_learning_events') return { data: [], error: null };
        if (this.table === 'learning_attempts') return { data: null, error: error('attempts_are_rpc_managed') };
      }
      if (this.bounds) rows = rows.slice(this.bounds[0], this.bounds[1] + 1);
      if (this.max != null) rows = rows.slice(0, this.max);
      const data = clone(single ? rows[0] || null : rows);
      return { data, error: null, count: rows.length };
    }
    maybeSingle() { return Promise.resolve(this.result(true)); }
    single() { return Promise.resolve(this.result(true)); }
    then(resolve, reject) { return Promise.resolve(this.result(false)).then(resolve, reject); }
  }
  const client = {
    auth: {
      onAuthStateChange(fn) { listeners.push(fn); return { data: { subscription: { unsubscribe() {} } } }; },
      getSession: async () => ({ data: { session: user ? { user } : null }, error: null }),
      getUser: async () => ({ data: { user }, error: null }),
      async signInWithPassword({ email }) { user = email === ADMIN.email ? ADMIN : email === STUDENT.email ? STUDENT : null; listeners.forEach(fn => fn('SIGNED_IN', user ? { user } : null)); return user ? { data: { user, session: { user } }, error: null } : { data: { user: null, session: null }, error: error('invalid_credentials') }; },
      async signOut() { user = null; listeners.forEach(fn => fn('SIGNED_OUT', null)); return { error: null }; }
    },
    from(table) { return new Query(table); },
    rpc: async (name, args) => rpc(name, args),
    storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: 'https://fixture.invalid/file' } }) }) }
  };
  window.GoSVTRuntimeConfig = { supabaseUrl: 'https://fixture.invalid', supabasePublishableKey: 'fixture-public-key' };
  window.supabase = { createClient: () => client };
  window.__learningFixture = { reset() { db = fresh(); persist(); }, snapshot() { return clone(db); }, expireActiveAttempt() { db = read(); const row = db.attempts.find(x => x.student_id === user?.id && !x.submitted_at); if (row) { row.deadline_at = new Date(Date.now() - 1000).toISOString(); persist(); } return clone(row || null); } };
};
