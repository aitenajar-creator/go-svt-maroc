/* GO SVT Maroc — Teacher classroom and student support UI.
 * Data access is enforced by Supabase RLS/RPC; this script never assigns roles.
 */
(function () {
  'use strict';
  const client = window.supabaseClient;
  if (!client) return;
  const rootId = 'student-space-content';
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ar = () => (typeof currentLang !== 'undefined' ? currentLang === 'ar' : document.documentElement.dir === 'rtl');
  const tr = (a, f) => {
    const language = document.documentElement.lang || (ar() ? 'ar' : 'fr');
    if (language === 'ar') return a;
    if (language === 'en') {
      const translated = window.GOSVTLanguage ? window.GOSVTLanguage.t(a) : a;
      return translated || a;
    }
    return f;
  };
  const questionStatusLabel = status => status === 'answered'
    ? tr('تمت الإجابة — يمكنك إرسال متابعة','Réponse reçue — vous pouvez envoyer un suivi')
    : tr('ينتظر جواب الأستاذ','En attente de réponse de l’enseignant');
  function confirmAction(message,title,confirmLabel){
    if(!window.GOSVTAuditDialog||typeof window.GOSVTAuditDialog.confirm!=='function')return Promise.resolve(false);
    return window.GOSVTAuditDialog.confirm({
      title:title||tr('تأكيد الإجراء','Confirmation'),
      message,
      cancelLabel:tr('إلغاء','Annuler'),
      confirmLabel:confirmLabel||tr('تأكيد','Confirmer')
    });
  }
  const noteTypeLabel = type => ({
    understanding:tr('صعوبات الفهم','Difficultés de compréhension'),
    results:tr('ضعف النتائج','Résultats insuffisants'),
    attendance:tr('المواظبة والمشاركة','Assiduité et participation'),
    progress:tr('تقدم دراسي','Progrès scolaires'),
    other:tr('ملاحظة عامة','Note générale')
  }[type] || tr('ملاحظة عامة','Note générale'));
  const tracks = {
    TC: [['TCS','الجذع المشترك العلمي'],['TCL','الجذع المشترك الأدبي']],
    '1BAC': [['1BACSE','العلوم التجريبية'],['1BACSM','العلوم الرياضية'],['1BACL','الآداب']],
    '2BAC': [['2BACSVT','علوم الحياة والأرض'],['2BACSP','العلوم الفيزيائية'],['2BACSM','العلوم الرياضية']]
  };
  let mountedFor = null;
  let busy = false;
  let lastClassReport = null;
  let inboxFilter = 'open';

  function styles() {
    if (document.getElementById('gs-classroom-style')) return;
    const style = document.createElement('style');
    style.id = 'gs-classroom-style';
    style.textContent = `
      #gs-classroom{margin:2rem 0;padding:clamp(1rem,3vw,1.6rem);border:1px solid var(--gs-class-border,#d9e5d7);border-radius:18px;background:var(--gs-class-bg,#fff);color:var(--gs-class-text,#263528);box-shadow:0 8px 28px rgba(30,70,35,.07);direction:inherit}
      html.gs-dark #gs-classroom{--gs-class-bg:#17231b;--gs-class-text:#e7f0e8;--gs-class-border:#344a38}
      #gs-classroom *{box-sizing:border-box}#gs-classroom h3{margin:0 0 .45rem;color:inherit}#gs-classroom p{margin:.35rem 0}
      #gs-classroom .gs-cl-head{display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;margin-bottom:1rem}
      #gs-classroom .gs-cl-tag{font-size:.8rem;border-radius:99px;padding:.25rem .7rem;background:#e6f2e5;color:#245b2c}
      #gs-classroom .gs-cl-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:1rem}
      #gs-classroom .gs-cl-card{border:1px solid var(--gs-class-border,#d9e5d7);border-radius:14px;padding:1rem;min-width:0}
      #gs-classroom label{display:block;font-weight:600;margin:.55rem 0 .25rem}
      #gs-classroom input,#gs-classroom select,#gs-classroom textarea{width:100%;min-width:0;padding:.72rem;border:1px solid #b8c9b8;border-radius:9px;background:var(--gs-class-bg,#fff);color:inherit;font:inherit}
      #gs-classroom textarea{min-height:105px;resize:vertical}
      #gs-classroom button{font:inherit;cursor:pointer;border:0;border-radius:9px;padding:.65rem .95rem;min-height:42px;background:#2c6b36;color:white;font-weight:700}
      #gs-classroom button:disabled{opacity:.55;cursor:wait}
      #gs-classroom .gs-cl-secondary{background:#e8f1e8;color:#245b2c}
      #gs-classroom .gs-cl-list{display:grid;gap:.65rem;margin-top:.75rem}
      #gs-classroom .gs-cl-row{padding:.75rem;border-radius:10px;background:rgba(120,160,120,.09);min-width:0;overflow-wrap:anywhere}
      #gs-classroom .gs-cl-attendance{display:grid;gap:.55rem;margin-top:.7rem;padding:.7rem;border:1px solid var(--gs-class-border,#d9e5d7);border-radius:10px}
      #gs-classroom .gs-cl-attendance-row{display:grid;grid-template-columns:minmax(100px,1fr) minmax(110px,.8fr) auto minmax(65px,auto);gap:.5rem;align-items:center;padding:.45rem 0;border-top:1px solid rgba(120,160,120,.2)}
      #gs-classroom .gs-cl-attendance-row small{font-size:.78rem;opacity:.8}
      @media(max-width:620px){#gs-classroom .gs-cl-attendance-row{grid-template-columns:1fr 1fr}#gs-classroom .gs-cl-attendance-row span{grid-column:1/-1}}
      #gs-classroom .gs-cl-muted{opacity:.75;font-size:.9rem}#gs-classroom .gs-cl-msg{min-height:1.5rem;color:#2b7135;font-weight:600}
      #gs-classroom .gs-cl-thread{max-height:360px;overflow:auto;display:grid;gap:.5rem;margin:.7rem 0}
      #gs-classroom .gs-cl-bubble{padding:.7rem;border-radius:12px;background:rgba(120,160,120,.13);overflow-wrap:anywhere}
      #gs-classroom .gs-cl-bubble small{display:block;opacity:.7;margin-bottom:.25rem}
      #gs-classroom :focus-visible{outline:3px solid #2c8b55;outline-offset:3px}
      #gs-classroom a{overflow-wrap:anywhere}
      #gs-classroom .gs-cl-row, #gs-classroom .gs-cl-card{min-width:0}
      #gs-classroom details>summary{cursor:pointer;font-weight:700;padding:.45rem 0}
      #gs-classroom button{max-width:100%;white-space:normal;line-height:1.45}
      /* Teacher/admin task cards: match the green visual-card language without changing student view. */
      #gs-classroom.gs-cl-teacher-view .gs-cl-card{
        border:1px solid rgba(55,112,83,.2);
        border-radius:19px;
        background:linear-gradient(145deg,#fff 0%,#f1f8f3 100%);
        box-shadow:0 8px 22px rgba(24,67,48,.08);
        padding:clamp(.9rem,2vw,1.2rem);
        transition:box-shadow .2s ease,transform .2s ease;
      }
      /* Teacher/admin information rows and conversation items: clearer grouped surfaces. */
      /* Compact status badges for teacher notes and submitted assignments. */
      #gs-classroom.gs-cl-teacher-view .gs-cl-pill{
        display:inline-flex;
        align-items:center;
        max-width:100%;
        padding:.22rem .7rem;
        border-radius:999px;
        background:#e5f2e8;
        border:1px solid rgba(45,112,72,.18);
        color:#245b3b;
        font-size:.82rem;
        font-weight:800;
        line-height:1.5;
      }
      #gs-classroom.gs-cl-teacher-view [data-submission-card]::before{
        content:"";
        display:block;
        width:100%;
        height:4px;
        margin:-.9rem 0 .75rem;
        border-radius:999px;
        background:#c58a36;
      }
      #gs-classroom.gs-cl-teacher-view [data-submission-card][data-reviewed="true"]::before{
        background:#3d9660;
      }
      html.gs-dark #gs-classroom.gs-cl-teacher-view .gs-cl-pill{
        background:#294b36;
        border-color:#456b50;
        color:#e0f0e5;
      }
      #gs-classroom.gs-cl-teacher-view .gs-cl-progress{
        height:9px;
        margin:.35rem 0 .65rem;
        overflow:hidden;
        border-radius:999px;
        background:#dce9df;
        box-shadow:inset 0 1px 2px rgba(24,67,48,.08);
      }
      #gs-classroom.gs-cl-teacher-view .gs-cl-progress span{
        display:block;
        height:100%;
        border-radius:inherit;
        background:linear-gradient(90deg,#78b88a,#27804b);
        transition:width .25s ease;
      }
      html.gs-dark #gs-classroom.gs-cl-teacher-view .gs-cl-progress{background:#3a5141}
      html.gs-dark #gs-classroom.gs-cl-teacher-view .gs-cl-progress span{background:linear-gradient(90deg,#78b88a,#48a86a)}
      #gs-classroom.gs-cl-teacher-view .gs-cl-row{
        padding:.9rem 1rem;
        border:1px solid rgba(55,112,83,.14);
        border-radius:14px;
        background:linear-gradient(135deg,#f5faf6,#eaf4ed);
        box-shadow:0 3px 10px rgba(24,67,48,.045);
        line-height:1.65;
      }
      #gs-classroom.gs-cl-teacher-view .gs-cl-bubble{
        border:1px solid rgba(55,112,83,.13);
        border-radius:14px;
        background:linear-gradient(135deg,#f0f7f2,#e5f0e8);
        line-height:1.65;
      }
      #gs-classroom.gs-cl-teacher-view input:focus,
      #gs-classroom.gs-cl-teacher-view select:focus,
      #gs-classroom.gs-cl-teacher-view textarea:focus{
        border-color:#438365;
        box-shadow:0 0 0 3px rgba(67,131,101,.15);
        outline:none;
      }
      html.gs-dark #gs-classroom.gs-cl-teacher-view .gs-cl-row{
        background:linear-gradient(135deg,#243a2c,#293f31);
        border-color:#3a5c46;
      }
      html.gs-dark #gs-classroom.gs-cl-teacher-view .gs-cl-bubble{
        background:linear-gradient(135deg,#263e30,#2e4938);
        border-color:#3a5c46;
      }
      html.gs-dark #gs-classroom.gs-cl-teacher-view input:focus,
      html.gs-dark #gs-classroom.gs-cl-teacher-view select:focus,
      html.gs-dark #gs-classroom.gs-cl-teacher-view textarea:focus{
        border-color:#75ae8c;
        box-shadow:0 0 0 3px rgba(117,174,140,.2);
      }
      #gs-classroom.gs-cl-teacher-view .gs-cl-card>h3{
        display:flex;
        align-items:center;
        gap:.55rem;
        padding:.75rem .9rem;
        margin:0 0 .8rem;
        border-radius:13px;
        color:#fff;
        background:linear-gradient(115deg,#173f35,#648f7c);
        font-size:1rem;
        line-height:1.55;
      }
      #gs-classroom.gs-cl-teacher-view button{
        min-height:44px;
        border-radius:13px;
        padding:.68rem 1rem;
        background:linear-gradient(115deg,#1b5946,#4c876c);
        box-shadow:0 4px 12px rgba(22,72,51,.12);
        transition:transform .18s ease,box-shadow .18s ease,filter .18s ease;
      }
      #gs-classroom.gs-cl-teacher-view button:hover:not(:disabled){
        transform:translateY(-1px);
        box-shadow:0 7px 16px rgba(22,72,51,.18);
        filter:brightness(1.04);
      }
      /* Make selected teacher inbox filters and toggles unmistakable. */
      #gs-classroom.gs-cl-teacher-view button[aria-pressed="true"]{
        background:linear-gradient(115deg,#1b5946,#4c876c);
        color:#fff;
        border:1px solid rgba(27,89,70,.3);
        box-shadow:0 4px 12px rgba(22,72,51,.16);
      }
      #gs-classroom.gs-cl-teacher-view button[aria-pressed="false"]{
        opacity:.88;
      }
      #gs-classroom.gs-cl-teacher-view button[aria-pressed="true"]:hover:not(:disabled){
        filter:brightness(1.08);
      }
      html.gs-dark #gs-classroom.gs-cl-teacher-view button[aria-pressed="true"]{
        background:linear-gradient(115deg,#2c654d,#4b8060);
        color:#fff;
        border-color:#5c8d6b;
      }
      #gs-classroom.gs-cl-teacher-view button.gs-cl-secondary{
        background:linear-gradient(120deg,#edf6ef,#dcece1);
        color:#205b43;
        border:1px solid rgba(49,111,77,.16);
        box-shadow:none;
      }
      html.gs-dark #gs-classroom.gs-cl-teacher-view .gs-cl-card{
        background:linear-gradient(145deg,#1d3025,#263c2e);
        border-color:#3a5c46;
        box-shadow:0 8px 22px rgba(0,0,0,.16);
      }
      html.gs-dark #gs-classroom.gs-cl-teacher-view .gs-cl-card>h3{
        background:linear-gradient(115deg,#244b3b,#426d57);
        color:#fff;
      }
      html.gs-dark #gs-classroom.gs-cl-teacher-view button.gs-cl-secondary{
        background:linear-gradient(120deg,#2b4938,#365942);
        color:#e0f0e5;
        border-color:#496b53;
      }
      #gs-classroom.gs-cl-teacher-view button:focus-visible{
        outline:3px solid #a9d8b7;
        outline-offset:3px;
      }
      #gs-classroom.gs-cl-teacher-view details>summary{
        display:flex;
        align-items:center;
        justify-content:space-between;
        gap:.8rem;
        min-height:58px;
        padding:.75rem 1rem;
        border:1px solid rgba(55,112,83,.2);
        border-radius:15px;
        background:linear-gradient(115deg,#edf6ef,#dcece1);
        color:#205b43;
        font-weight:800;
        line-height:1.5;
        list-style:none;
        transition:background .2s ease,box-shadow .2s ease;
      }
      #gs-classroom.gs-cl-teacher-view details>summary::-webkit-details-marker{display:none}
      #gs-classroom.gs-cl-teacher-view details>summary::after{
        content:"＋";
        flex:0 0 30px;
        width:30px;
        height:30px;
        display:grid;
        place-items:center;
        border-radius:9px;
        background:rgba(40,104,72,.12);
        color:inherit;
        font-size:1.1rem;
      }
      #gs-classroom.gs-cl-teacher-view details[open]>summary::after{content:"−"}
      #gs-classroom.gs-cl-teacher-view details>summary:hover{
        background:linear-gradient(115deg,#e1f0e5,#cfe5d7);
        box-shadow:0 5px 14px rgba(22,72,51,.1);
      }
      html.gs-dark #gs-classroom.gs-cl-teacher-view details>summary{
        background:linear-gradient(115deg,#2b4938,#365942);
        color:#e0f0e5;
        border-color:#496b53;
      }
      html.gs-dark #gs-classroom.gs-cl-teacher-view details>summary:hover{
        background:linear-gradient(115deg,#345943,#416d50);
      }
      #gs-classroom.gs-cl-teacher-view details>summary:focus-visible{
        outline:3px solid #a9d8b7;
        outline-offset:3px;
      }
      @media(max-width:520px){
        #gs-classroom{margin:1rem 0;padding:.8rem;border-radius:14px}
        #gs-classroom .gs-cl-head{align-items:stretch;gap:.65rem}
        #gs-classroom .gs-cl-head>div{min-width:0}
        #gs-classroom .gs-cl-card{padding:.8rem}
        #gs-classroom button{width:100%;min-height:44px}
        #gs-classroom .gs-cl-grid{grid-template-columns:minmax(0,1fr)}
        #gs-classroom .gs-cl-tag{align-self:flex-start}
      }
      @media(prefers-reduced-motion:reduce){#gs-classroom *{scroll-behavior:auto!important;transition:none!important;animation:none!important}}
    `;
    document.head.appendChild(style);
  }

  function panelShell(role) {
    return `<section id="gs-classroom" class="${role === 'teacher' || role === 'admin' ? 'gs-cl-teacher-view' : 'gs-cl-student-view'}" aria-labelledby="gs-cl-title">
      <div class="gs-cl-head"><div><h3 id="gs-cl-title">🎓 ${tr('فضاء الأستاذ والتواصل','Espace enseignant et échanges')}</h3><p class="gs-cl-muted">${tr('متابعة تعليمية داخل الأقسام المسندة فقط.','Suivi pédagogique limité aux classes autorisées.')}</p></div><div style="display:flex;align-items:center;gap:.5rem;flex-wrap:wrap"><span class="gs-cl-tag">${role === 'admin' ? tr('مدير المنصة','Administrateur') : role === 'teacher' ? tr('أستاذ','Enseignant') : tr('تلميذ','Élève')}</span><button type="button" class="gs-cl-secondary" data-action="refresh-panel">${tr('تحديث البيانات','Actualiser les données')}</button></div></div>
      <div id="gs-cl-content"><p class="gs-cl-muted">${tr('جارٍ تحميل فضاء القسم...','Chargement de l’espace classe...')}</p></div>
    </section>`;
  }

  async function currentUser() {
    const {data,error}=await client.auth.getUser();
    if(error) throw error;
    return data.user || null;
  }
  function sessionIsCurrent(user,host) {
    if(!user||(host&&host.isConnected===false))return false;
    const account=window.StudentAccount;
    if(!account)return true;
    if(typeof account.isLoggedIn==='function'&&!account.isLoggedIn())return false;
    const active=typeof account.getUser==='function'?account.getUser():null;
    return !!active&&active.id===user.id;
  }
  function actionSessionIsCurrent(user) {
    return sessionIsCurrent(user,document.getElementById('gs-cl-content'));
  }
  async function profileFor(user) {
    const {data,error}=await client.from('profiles').select('id,display_name,role').eq('id',user.id).single();
    if(error) throw error;
    return data;
  }
  function downloadClassReport(report) {
    if (!report) return;
    const rows = [
      [tr('المؤشر','Indicateur'),tr('القيمة','Valeur')],
      [tr('عدد التلاميذ','Nombre d’élèves'),report.studentCount],
      [tr('التصحيحات المسجلة في واجبات هذا القسم','Copies corrigées dans cette classe'),report.gradedSubmissionCount],
      [tr('إجابات الواجبات الفريدة المستلمة','Soumissions de devoirs uniques reçues'),report.uniqueSubmissionCount],
      [tr('إجمالي فرص التسليم','Nombre total de remises attendues'),report.expectedSubmissionCount],
      [tr('معدل التسليم (%)','Taux de remise (%)'),report.submissionRate],
      [tr('واجبات متأخرة غير مسلمة','Devoirs en retard non remis'),report.overdueMissingCount],
      [tr('تاريخ التصدير','Date d’export'),new Date().toLocaleString(ar()?'ar-MA':'fr-FR')]
    ];
    const csv='\uFEFF'+rows.map(row=>row.map(value=>'"'+String(value==null?'':value).replace(/"/g,'""')+'"').join(';')).join('\r\n');
    const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});
    const url=URL.createObjectURL(blob);
    const link=document.createElement('a');
    link.href=url;
    link.download='go-svt-rapport-classe-'+new Date().toISOString().slice(0,10)+'.csv';
    document.body.appendChild(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  function notice(text, bad) {
    const el=document.querySelector('#gs-classroom .gs-cl-msg');
    if(el){el.textContent=text;el.style.color=bad?'#b42318':'#2b7135';}
  }
  function mount() {
    const root=document.getElementById(rootId);
    const existing=root?root.querySelector('#gs-classroom'):null;
    const account=window.StudentAccount;
    if(!root||!account||!account.isReady()||!account.isLoggedIn()){
      if(existing)existing.remove();
      mountedFor=null;
      return;
    }
    const p=account.getProfile();
    if(!p||!['student','teacher','admin'].includes(p.role)){
      if(existing)existing.remove();
      mountedFor=null;
      return;
    }
    const activeUser=typeof account.getUser==='function'?account.getUser():null;
    const key=((activeUser&&activeUser.id)||p.id||'')+':'+p.role;
    if(existing){
      if(mountedFor===key) return;
      existing.remove();
    }
    mountedFor=key;
    root.insertAdjacentHTML('beforeend',panelShell(p.role));
    styles();
    load(p).catch(err=>{if(mountedFor!==key)return;const el=document.getElementById('gs-cl-content');if(el)el.innerHTML=`<p class="gs-cl-msg">${esc(err.message||tr('تعذر تحميل القسم.','Impossible de charger la classe.'))}</p>`;});
  }

  async function load(profile) {
    const host=document.getElementById('gs-cl-content');
    if(!host)return;
    const user=await currentUser();
    if(!sessionIsCurrent(user,host))return;
    if(profile.role==='teacher'||profile.role==='admin') await loadTeacher(host,user,profile);
    else await loadStudent(host,user);
  }

  async function loadStudent(host,user) {
    const {data:academic,error:academicError}=await client.from('student_academic_profiles').select('study_level,study_track').eq('student_id',user.id).maybeSingle();
    if(academicError)throw academicError;
    if(!sessionIsCurrent(user,host))return;
    const {data:links,error}=await client.rpc('gosvt_student_classes');
    if(error) throw error;
    if(!sessionIsCurrent(user,host))return;
    const classes=(links||[]).map(x=>({id:x.class_id,name:x.class_name,study_level:x.study_level,study_track:x.study_track}));
    const academicSetup=academic?'':`<div class="gs-cl-card" style="margin-bottom:1rem"><h3>${tr('🎓 تثبيت المستوى والمسلك الدراسي','🎓 Confirmer le niveau et la filière')}</h3><p class="gs-cl-muted">${tr('هذه البيانات مطلوبة للانضمام إلى الأقسام. يمكنك تثبيتها مرة واحدة فقط، ولا يمكن تغييرها من هذا النموذج لاحقاً.','Ces informations sont nécessaires pour rejoindre une classe. Vous ne pouvez les confirmer qu’une seule fois et elles ne pourront plus être modifiées depuis ce formulaire.')}</p><label for="gs-cl-academic-level">${tr('المستوى','Niveau')}</label><select id="gs-cl-academic-level"><option value="TC">TC</option><option value="1BAC">1BAC</option><option value="2BAC">2BAC</option></select><label for="gs-cl-academic-track">${tr('المسلك','Filière')}</label><select id="gs-cl-academic-track"></select><button type="button" data-action="save-academic-profile">${tr('تأكيد بياناتي الدراسية','Confirmer mes informations scolaires')}</button></div>`;
    host.innerHTML=`
      ${academicSetup}
      <div class="gs-cl-grid">
        <div class="gs-cl-card"><h3>${tr('الانضمام إلى قسم','Rejoindre une classe')}</h3><p class="gs-cl-muted">${tr('أدخل رمز القسم الذي يمنحك إياه الأستاذ.','Saisissez le code fourni par votre enseignant.')}</p><label for="gs-cl-code">${tr('رمز الانضمام','Code de classe')}</label><input id="gs-cl-code" maxlength="20" autocomplete="off" placeholder="XXXXXXXXXXXXXXXXXXXX"><button type="button" data-action="join" ${academic?'':'disabled'}>${tr('الانضمام','Rejoindre')}</button>${academic?'':'<p class="gs-cl-muted">'+tr('ثبّت المستوى والمسلك أولاً لتفعيل الانضمام.','Confirmez d’abord votre niveau et votre filière pour activer l’inscription.')+'</p>'}</div>
        <div class="gs-cl-card"><h3>${tr('أقسامك','Mes classes')}</h3><div class="gs-cl-list">${classes.length?classes.map(c=>`<div class="gs-cl-row"><strong>${esc(c.name)}</strong><p class="gs-cl-muted">${esc(c.study_level)} · ${esc(c.study_track)}</p></div>`).join(''):`<p class="gs-cl-muted">${tr('لم تنضم إلى أي قسم بعد.','Vous n’avez rejoint aucune classe.')}</p>`}</div></div>
      </div>
      <div class="gs-cl-card" style="margin-top:1rem"><h3>${tr('💬 اسأل أستاذك','💬 Poser une question')}</h3><label for="gs-cl-question-class">${tr('القسم','Classe')}</label><select id="gs-cl-question-class">${classes.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select><label for="gs-cl-question-title">${tr('موضوع السؤال','Sujet de la question')}</label><input id="gs-cl-question-title" maxlength="180" placeholder="${tr('مثلاً: صعوبة في درس المناعة','Ex. : difficulté sur l’immunité')}"><label for="gs-cl-question-body">${tr('اكتب سؤالك','Votre question')}</label><textarea id="gs-cl-question-body" maxlength="8000"></textarea><button type="button" data-action="ask" ${classes.length?'':'disabled'}>${tr('إرسال السؤال','Envoyer la question')}</button><p class="gs-cl-msg" role="status" aria-live="polite"></p></div>
      <div class="gs-cl-card" style="margin-top:1rem"><h3>${tr('أسئلتي ومناقشاتي','Mes questions et échanges')}</h3><div id="gs-cl-my-questions" class="gs-cl-list"><p class="gs-cl-muted">${tr('جارٍ التحميل...','Chargement...')}</p></div></div>`;
    if(!academic){
      const level=document.getElementById('gs-cl-academic-level'),track=document.getElementById('gs-cl-academic-track');
      function fillAcademicTracks(){track.innerHTML=(tracks[level.value]||[]).map(x=>`<option value="${x[0]}">${esc(x[0])} — ${esc(x[1])}</option>`).join('');}
      level.addEventListener('change',fillAcademicTracks);fillAcademicTracks();
    }
    const {data:questions,error:qerr}=await client.from('teacher_questions').select('id,subject,body,status,created_at,class_id').eq('student_id',user.id).order('created_at',{ascending:false}).limit(40);
    if(qerr) throw qerr;
    if(!sessionIsCurrent(user,host))return;
    const qhost=document.getElementById('gs-cl-my-questions');
    if(qhost)qhost.innerHTML=(questions||[]).length?(questions||[]).map(q=>`<article class="gs-cl-row" data-inbox-question="true" data-search-text="${esc((q.subject||'')+' '+(q.body||''))}"><strong>${esc(q.subject)}</strong><p>${esc(q.body)}</p><p class="gs-cl-muted"><strong>${esc(questionStatusLabel(q.status))}</strong> · ${new Date(q.created_at).toLocaleString()}</p><button class="gs-cl-secondary" type="button" data-action="thread" data-id="${esc(q.id)}">${tr('فتح المحادثة','Ouvrir la discussion')}</button><div id="gs-cl-thread-${esc(q.id)}"></div></article>`).join(''):`<p class="gs-cl-muted">${tr('لم ترسل أي سؤال بعد.','Vous n’avez pas encore envoyé de question.')}</p>`;
    const work=document.createElement('div');work.id='gs-cl-student-work';work.innerHTML='<div class="gs-cl-card" style="margin-top:1rem"><h3>'+tr('📚 واجباتي','📚 Mes devoirs')+'</h3><div id="gs-cl-student-assignments" class="gs-cl-list"></div></div><div class="gs-cl-grid" style="margin-top:1rem"><div class="gs-cl-card"><h3>'+tr('📢 إعلانات الأقسام','📢 Annonces')+'</h3><div id="gs-cl-student-announcements" class="gs-cl-list"></div></div><div class="gs-cl-card"><h3>'+tr('🗓️ حصص المراجعة','🗓️ Séances de révision')+'</h3><div id="gs-cl-student-sessions" class="gs-cl-list"></div></div></div>';
    host.appendChild(work);
    await loadStudentExtras(classes,user);
  }

  async function loadTeacher(host,user,profile) {
    let query=client.from('teacher_classes').select('id,name,study_level,study_track,join_code,created_at').order('created_at',{ascending:false});
    if(profile.role!=='admin')query=query.eq('teacher_id',user.id);
    const {data:classes,error}=await query;
    if(error)throw error;
    if(!sessionIsCurrent(user,host))return;
    host.innerHTML=`
      <div class="gs-cl-grid">
        <div class="gs-cl-card"><h3>${tr('إنشاء قسم جديد','Créer une classe')}</h3><label for="gs-cl-name">${tr('اسم القسم','Nom de la classe')}</label><input id="gs-cl-name" maxlength="120" placeholder="${tr('مثلاً: الثانية باكالوريا SVT','Ex. : 2e Bac SVT')}"><label for="gs-cl-level">${tr('المستوى','Niveau')}</label><select id="gs-cl-level"><option value="TC">TC</option><option value="1BAC">1BAC</option><option value="2BAC">2BAC</option></select><label for="gs-cl-track">${tr('المسلك','Filière')}</label><select id="gs-cl-track"></select><button type="button" data-action="create-class">${tr('إنشاء القسم','Créer la classe')}</button></div>
        <div class="gs-cl-card"><h3>${tr('أقسامك ورموز الانضمام','Classes et codes d’accès')}</h3><div class="gs-cl-list" id="gs-cl-classes">${classes.length?classes.map(c=>`<article class="gs-cl-row"><strong>${esc(c.name)}</strong><p class="gs-cl-muted">${esc(c.study_level)} · ${esc(c.study_track)}</p><p><strong>${tr('رمز الانضمام','Code')}: ${esc(c.join_code)}</strong></p><button type="button" class="gs-cl-secondary" data-action="roster" data-id="${esc(c.id)}">${tr('عرض التلاميذ','Voir les élèves')}</button></article>`).join(''):`<p class="gs-cl-muted">${tr('لا توجد أقسام بعد.','Aucune classe pour le moment.')}</p>`}</div></div>
      </div>
      <div class="gs-cl-card" style="margin-top:1rem"><h3>🔔 ${tr('تنبيهات المتابعة','Alertes de suivi')}</h3><div id="gs-cl-alerts" class="gs-cl-grid"><p class="gs-cl-muted">${tr('جارٍ إعداد التنبيهات...','Préparation des alertes...')}</p></div></div>
      <div class="gs-cl-card" style="margin-top:1rem"><h3>${tr('📨 أسئلة التلاميذ','📨 Questions des élèves')}</h3><div id="gs-cl-inbox" class="gs-cl-list"><p class="gs-cl-muted">${tr('جارٍ التحميل...','Chargement...')}</p></div></div>
      <div class="gs-cl-card" style="margin-top:1rem"><h3>${tr('👥 ملف القسم','👥 Tableau de classe')}</h3><div id="gs-cl-roster"><p class="gs-cl-muted">${tr('اختر قسماً لعرض التلاميذ والمؤشرات الدراسية.','Choisissez une classe pour afficher les élèves et les indicateurs.')}</p></div></div>
      <p class="gs-cl-msg" role="status" aria-live="polite"></p>`;
    const level=document.getElementById('gs-cl-level'),track=document.getElementById('gs-cl-track');
    function fillTracks(){track.innerHTML=(tracks[level.value]||[]).map(x=>`<option value="${x[0]}">${esc(x[0])} — ${esc(x[1])}</option>`).join('');}
    level.addEventListener('change',fillTracks);fillTracks();
    const ids=(classes||[]).map(c=>c.id);
    if(ids.length){
      const alertHost=document.getElementById('gs-cl-alerts');
      const today=new Date().toISOString();
      const [pendingQuestions,lateAssignments,latePlans]=await Promise.all([
        client.from('teacher_questions').select('id',{count:'exact',head:true}).in('class_id',ids).neq('status','answered'),
        client.from('teacher_assignments').select('id',{count:'exact',head:true}).in('class_id',ids).not('due_at','is',null).lt('due_at',today),
        client.from('teacher_student_support_plans').select('id',{count:'exact',head:true}).in('class_id',ids).not('due_at','is',null).lt('due_at',today).neq('status','completed')
      ]);
      if(pendingQuestions.error)throw pendingQuestions.error;
      if(lateAssignments.error)throw lateAssignments.error;
      if(latePlans.error)throw latePlans.error;
      if(!sessionIsCurrent(user,host))return;
      if(alertHost){
        const cards=[
          {n:pendingQuestions.count||0,t:tr('أسئلة تنتظر جوابك','Questions en attente'),d:tr('أسئلة التلاميذ التي لم تتم الإجابة عنها','Questions des élèves sans réponse')},
          {n:lateAssignments.count||0,t:tr('واجبات تجاوزت آخر أجل','Devoirs après échéance'),d:tr('واجبات تجاوز تاريخ تسليمها','Devoirs dont la date limite est dépassée')},
          {n:latePlans.count||0,t:tr('خطط دعم تحتاج إلى مراجعة','Plans de soutien à revoir'),d:tr('خطط لم تكتمل وتجاوزت تاريخ المراجعة','Plans non terminés dont la date de révision est dépassée')}
        ];
        const priorities=[
          {n:pendingQuestions.count||0,level:1,t:tr('أجب عن أسئلة التلاميذ أولاً','Répondre d’abord aux questions des élèves'),d:tr('توجد أسئلة تنتظر إجابتك.','Des questions attendent votre réponse.'),href:'#gs-cl-inbox',cta:tr('فتح صندوق الأسئلة','Ouvrir la boîte de réception')},
          {n:latePlans.count||0,level:2,t:tr('راجع خطط الدعم المتأخرة','Réviser les plans de soutien en retard'),d:tr('تحقق من الخطط غير المكتملة وحدد الإجراء التالي.','Vérifiez les plans incomplets et définissez la prochaine action.'),href:'#gs-cl-classes',cta:tr('مراجعة الأقسام','Examiner les classes')},
          {n:lateAssignments.count||0,level:3,t:tr('تابع الواجبات المتأخرة','Suivre les devoirs en retard'),d:tr('تحقق من التسليمات الناقصة في أقسامك.','Vérifiez les remises manquantes dans vos classes.'),href:'#gs-cl-classes',cta:tr('مراجعة الأقسام','Examiner les classes')}
        ].filter(x=>x.n>0).sort((a,b)=>a.level-b.level);
        alertHost.innerHTML=cards.map(x=>'<article class="gs-cl-row"><strong style="font-size:1.5rem">'+x.n+'</strong><p><strong>'+x.t+'</strong></p><small class="gs-cl-muted">'+x.d+'</small></article>').join('')+
          '<section class="gs-cl-row" style="grid-column:1/-1"><h4>'+tr('أولوياتك اليوم','Vos priorités du jour')+'</h4>'+
          (priorities.length?'<ol>'+priorities.map(x=>'<li style="margin:.5rem 0"><strong>'+x.t+'</strong> — '+x.n+'<p class="gs-cl-muted">'+x.d+'</p><a class="gs-cl-secondary" href="'+x.href+'">'+x.cta+'</a></li>').join('')+'</ol>':'<p class="gs-cl-muted">'+tr('لا توجد مهام عاجلة حسب المؤشرات الحالية. أحسنت!','Aucune tâche urgente selon les indicateurs actuels. Bravo !')+'</p>')+
          '</section>';
      }

      const {data:questions,error:qerr}=await client.from('teacher_questions').select('id,class_id,student_id,subject,body,status,created_at').in('class_id',ids).order('created_at',{ascending:false}).limit(60);
      if(qerr)throw qerr;
      if(!sessionIsCurrent(user,host))return;
      const questionIds=(questions||[]).map(q=>q.id);
      const latestActivity=new Map();
      if(questionIds.length){
        const {data:messages,error:messageError}=await client.from('teacher_question_messages').select('question_id,created_at').in('question_id',questionIds).order('created_at',{ascending:false});
        if(messageError)throw messageError;
        if(!sessionIsCurrent(user,host))return;
        (messages||[]).forEach(message=>{
          if(!latestActivity.has(message.question_id))latestActivity.set(message.question_id,message.created_at);
        });
      }
      const activeTeacher=await currentUser();
      if(!activeTeacher||!sessionIsCurrent(user,host))return;
      let pinsReady=true;
      const {data:pins,error:pinsError}=await client.from('teacher_question_pins').select('question_id').eq('teacher_id',activeTeacher.id);
      if(pinsError)pinsReady=false;
      if(!sessionIsCurrent(user,host))return;
      const pinnedIds=new Set((pins||[]).map(pin=>pin.question_id));
      const orderedQuestions=[...(questions||[])].sort((a,b)=>{
        const pinOrder=Number(pinnedIds.has(b.id))-Number(pinnedIds.has(a.id));
        return pinOrder||new Date(latestActivity.get(b.id)||b.created_at)-new Date(latestActivity.get(a.id)||a.created_at);
      });
      const inbox=document.getElementById('gs-cl-inbox');
      if(inbox){
        const openCount=(questions||[]).filter(q=>q.status!=='answered').length;
        const answeredCount=(questions||[]).filter(q=>q.status==='answered').length;
        inbox.innerHTML='<label for="gs-cl-inbox-search">'+tr('البحث في الأسئلة','Rechercher dans les questions')+'</label><input id="gs-cl-inbox-search" type="search" maxlength="120" placeholder="'+tr('ابحث في الموضوع أو نص السؤال','Rechercher dans le sujet ou le texte')+'" autocomplete="off">'+
          '<div class="gs-cl-head" role="group" aria-label="'+tr('تصفية الأسئلة','Filtrer les questions')+'">'+
          '<button type="button" class="gs-cl-secondary" data-action="filter-inbox" data-filter="open" aria-pressed="'+(inboxFilter==='open')+'">'+tr('تحتاج إلى جواب','À traiter')+' ('+openCount+')</button>'+
          '<button type="button" class="gs-cl-secondary" data-action="filter-inbox" data-filter="answered" aria-pressed="'+(inboxFilter==='answered')+'">'+tr('تمت الإجابة','Répondues')+' ('+answeredCount+')</button>'+
          '<button type="button" class="gs-cl-secondary" data-action="filter-inbox" data-filter="all" aria-pressed="'+(inboxFilter==='all')+'">'+tr('كل الأسئلة','Toutes')+' ('+(questions||[]).length+')</button>'+ (pinsReady?'<button type="button" class="gs-cl-secondary" data-action="filter-inbox" data-filter="pinned" aria-pressed="'+(inboxFilter==='pinned')+'">'+tr('المثبتة','Épinglées')+' ('+(questions||[]).filter(q=>pinnedIds.has(q.id)).length+')</button>':'')+'</div>'+
          (orderedQuestions.filter(q=>inboxFilter==='all'||(inboxFilter==='pinned'?pinnedIds.has(q.id):inboxFilter==='answered'?q.status==='answered':q.status!=='answered')).length
            ? orderedQuestions.filter(q=>inboxFilter==='all'||(inboxFilter==='pinned'?pinnedIds.has(q.id):inboxFilter==='answered'?q.status==='answered':q.status!=='answered')).map(q=>`<article class="gs-cl-row" data-inbox-question="true" data-search-text="${esc((q.subject||'')+' '+(q.body||''))}">${pinnedIds.has(q.id)?'<p class="gs-cl-muted">📌 '+(ar()?'سؤال مثبت':'Question épinglée')+'</p>':''}<strong>${esc(q.subject)}</strong><p>${esc(q.body)}</p><p class="gs-cl-muted">${q.status==='answered'?tr('تمت الإجابة','Répondu') : tr('ينتظر جواب الأستاذ','En attente de réponse')} · ${tr('آخر نشاط','Dernière activité')}: ${new Date(latestActivity.get(q.id)||q.created_at).toLocaleString(ar()?'ar-MA':'fr-FR')}</p>${pinsReady?`<button type="button" class="gs-cl-secondary" data-action="toggle-pin" data-id="${esc(q.id)}">${pinnedIds.has(q.id)?tr("إلغاء التثبيت","Désépingler"):tr("تثبيت السؤال","Épingler la question")}</button>`:``}<button type="button" data-action="thread" data-id="${esc(q.id)}">${q.status==='answered'?tr('فتح المحادثة','Ouvrir la discussion'):tr('الإجابة عن السؤال','Répondre')}</button><div id="gs-cl-thread-${esc(q.id)}"></div></article>`).join('')
            : '<p class="gs-cl-muted">'+(inboxFilter==='pinned'?tr('لا توجد أسئلة مثبتة حالياً.','Aucune question épinglée pour le moment.'):inboxFilter==='answered'?tr('لا توجد أسئلة تمت الإجابة عنها بعد.','Aucune question répondue pour le moment.'):inboxFilter==='open'?tr('أحسنت! لا توجد أسئلة تنتظر الإجابة.','Aucune question en attente.'):tr('لا توجد أسئلة واردة حالياً.','Aucune question reçue.'))+'</p>');
        if(!pinsReady){const n=document.createElement('p');n.className='gs-cl-muted';n.textContent=tr('تثبيت الأسئلة غير متاح بعد. نفّذ تحديث قاعدة البيانات في Supabase.','Épinglage indisponible : appliquez la migration dans Supabase.');inbox.prepend(n);}
        const searchInput=document.getElementById('gs-cl-inbox-search');
        if(searchInput)searchInput.addEventListener('input',()=>{
          const term=searchInput.value.trim().toLocaleLowerCase();
          inbox.querySelectorAll('[data-inbox-question="true"]').forEach(card=>{
            const value=(card.dataset.searchText||'').toLocaleLowerCase();
            card.hidden=!!term&&!value.includes(term);
          });
        });
      }
    } else {
      const alertHost=document.getElementById('gs-cl-alerts');
      if(alertHost)alertHost.innerHTML='<p class="gs-cl-muted">'+tr('أنشئ قسماً أولاً لعرض تنبيهات المتابعة والأولويات.','Créez une classe pour afficher les alertes de suivi et les priorités.')+'</p>';
      const inbox=document.getElementById('gs-cl-inbox');if(inbox)inbox.innerHTML=`<p class="gs-cl-muted">${tr('أنشئ قسماً أولاً لاستقبال الأسئلة.','Créez une classe pour recevoir des questions.')}</p>`;
    }
    const work=document.createElement('div');work.id='gs-cl-teacher-work';work.style.marginTop='1rem';host.appendChild(work);
    await loadTeacherExtras(classes,user);
    if(profile.role==='teacher') await loadTutoringTeacherCourses(host,user);
  }

  async function loadTutoringTeacherCourses(host,user){
    if(!host||!sessionIsCurrent(user,host))return;
    const finance=document.createElement('section');finance.className='gs-cl-card';finance.style.marginTop='1rem';
    finance.innerHTML='<h3>💰 '+tr('مستحقاتي وتسوياتي','Mes rémunérations et règlements')+'</h3><div class="gs-cl-list" data-teacher-settlements><p class="gs-cl-muted">'+tr('جارٍ تحميل بيانات المستحقات...','Chargement des règlements...')+'</p></div>';
    host.appendChild(finance);
    const financeList=finance.querySelector('[data-teacher-settlements]');
    const {data:settlements,error:settlementError}=await client.from('tutoring_teacher_settlements')
      .select('id,course_id,period_start,period_end,amount_due,amount_paid,currency,status,payment_method,payment_reference,paid_at,notes,created_at')
      .eq('teacher_id',user.id).order('period_start',{ascending:false}).limit(100);
    if(settlementError)throw settlementError;
    if(!sessionIsCurrent(user,finance))return;
    const courseIds=[...new Set((settlements||[]).map(x=>x.course_id).filter(Boolean))];
    let settlementCourses=[];
    if(courseIds.length){
      const {data,error}=await client.from('tutoring_courses').select('id,title').in('id',courseIds);
      if(error)throw error;settlementCourses=data||[];
    }
    const settlementCourseMap=new Map(settlementCourses.map(x=>[x.id,x.title]));
    financeList.replaceChildren();
    if(!settlements?.length){const empty=document.createElement('p');empty.className='gs-cl-muted';empty.textContent=tr('لا توجد تسويات مسجلة بعد. ستظهر هنا المستحقات التي يعتمدها المدير.','Aucun règlement enregistré. Les montants validés par la direction apparaîtront ici.');financeList.append(empty);}
    (settlements||[]).forEach(item=>{
      const card=document.createElement('article');card.className='gs-cl-row';
      const title=document.createElement('strong');title.textContent=settlementCourseMap.get(item.course_id)||tr('مستحقات عامة','Rémunération générale');
      const period=document.createElement('p');period.className='gs-cl-muted';period.textContent=item.period_start+' → '+item.period_end;
      const due=document.createElement('p');due.textContent=tr('المستحق المعتمد: ','Montant validé : ')+Number(item.amount_due).toFixed(2)+' '+item.currency;
      const paid=document.createElement('p');paid.textContent=tr('المبلغ المصروف: ','Montant versé : ')+Number(item.amount_paid).toFixed(2)+' '+item.currency;
      const remaining=document.createElement('p');remaining.textContent=tr('المتبقي: ','Reste à recevoir : ')+Math.max(0,Number(item.amount_due)-Number(item.amount_paid)).toFixed(2)+' '+item.currency;
      const status=document.createElement('small');status.textContent=item.status==='paid'?tr('تم الصرف بالكامل','Entièrement payé'):item.status==='partially_paid'?tr('تم صرف جزء من المستحقات','Partiellement payé'):tr('بانتظار الصرف','En attente de paiement');
      card.append(title,period,due,paid,remaining,status);
      if(item.payment_reference){const reference=document.createElement('p');reference.className='gs-cl-muted';reference.textContent=tr('مرجع الصرف: ','Référence : ')+item.payment_reference;card.append(reference);}
      financeList.append(card);
    });
    const panel=document.createElement('section');
    panel.id='gs-tutoring-teacher-courses';
    panel.className='gs-cl-card';
    panel.style.marginTop='1rem';
    panel.innerHTML='<h3>🎓 '+tr('دروسي الخصوصية المدفوعة','Mes cours particuliers payants')+'</h3><p class="gs-cl-muted">'+tr('العروض المسندة إليك والتلاميذ الذين اكتملت تسجيلاتهم وأداءاتهم.','Offres qui vous sont attribuées et élèves dont l’inscription et le paiement sont validés.')+'</p><div class="gs-cl-list" data-tutoring-course-list><p class="gs-cl-muted">'+tr('جارٍ تحميل عروضك...','Chargement de vos offres...')+'</p></div>';
    host.appendChild(panel);
    const list=panel.querySelector('[data-tutoring-course-list]');
    const {data:courses,error}=await client.from('tutoring_courses')
      .select('id,title,description,study_level,study_track,session_duration_minutes,session_count,capacity,price_amount,currency,status')
      .eq('teacher_id',user.id).order('created_at',{ascending:false}).limit(100);
    if(error)throw error;
    if(!sessionIsCurrent(user,panel))return;
    if(!courses?.length){list.innerHTML='<p class="gs-cl-muted">'+tr('لم يتم إسناد عروض مدفوعة إليك بعد.','Aucune offre payante ne vous est encore attribuée.')+'</p>';return;}
    const ids=courses.map(x=>x.id);
    const {data:enrollments,error:enrollmentError}=await client.from('tutoring_enrollments')
      .select('id,course_id,student_id,created_at').in('course_id',ids).eq('status','active').order('created_at',{ascending:false}).limit(1000);
    if(enrollmentError)throw enrollmentError;
    if(!sessionIsCurrent(user,panel))return;
    const counts=new Map();
    (enrollments||[]).forEach(x=>counts.set(x.course_id,(counts.get(x.course_id)||0)+1));
    list.replaceChildren();
    for(const course of courses){
      const card=document.createElement('article');card.className='gs-cl-row';
      const title=document.createElement('strong');title.textContent=course.title;
      const meta=document.createElement('p');meta.className='gs-cl-muted';meta.textContent=course.study_level+(course.study_track?' · '+course.study_track:'')+' · '+Number(course.price_amount).toFixed(2)+' '+course.currency+' · '+(counts.get(course.id)||0)+' / '+course.capacity+' '+tr('تلميذاً مسجلاً بأداء مؤكد','élèves inscrits et payés');
      const details=document.createElement('p');details.textContent=(course.session_count||1)+' '+tr('حصص مبرمجة في العرض','séances prévues dans l’offre')+' · '+course.session_duration_minutes+' '+tr('دقيقة للحصة','min par séance');
      card.append(title,meta,details);
      const sessionBox=document.createElement('div');sessionBox.className='gs-cl-list';
      const schedule=document.createElement('form');schedule.className='gs-cl-card';schedule.dataset.tutoringSchedule=course.id;
      const label=document.createElement('label');label.textContent=tr('موعد الحصة المباشرة','Date de la séance en direct');
      const date=document.createElement('input');date.type='datetime-local';date.required=true;date.min=new Date(Date.now()+5*60000).toISOString().slice(0,16);label.appendChild(date);
      const descriptionLabel=document.createElement('label');descriptionLabel.textContent=tr('محاور الحصة (اختياري)','Contenu de la séance (facultatif)');
      const description=document.createElement('textarea');description.maxLength=2000;description.rows=2;description.placeholder=tr('أدخل محاور الحصة أو تعليمات الاستعداد...','Ajoutez les objectifs ou les consignes de préparation...');descriptionLabel.appendChild(description);
      const durationLabel=document.createElement('label');durationLabel.textContent=tr('مدة الحصة بالدقائق','Durée en minutes');
      const duration=document.createElement('input');duration.type='number';duration.min='15';duration.max='240';duration.required=true;duration.value=String(course.session_duration_minutes||60);durationLabel.appendChild(duration);
      const submit=document.createElement('button');submit.type='submit';submit.textContent=tr('برمجة حصة مباشرة للمسجلين','Programmer une séance pour les inscrits');
      const status=document.createElement('p');status.className='gs-cl-msg';status.setAttribute('role','status');
      schedule.append(label,descriptionLabel,durationLabel,submit,status);
      schedule.addEventListener('submit',async event=>{
        event.preventDefault();if(!sessionIsCurrent(user,panel))return;submit.disabled=true;status.textContent=tr('جارٍ برمجة الحصة...','Programmation en cours...');
        try{
          const startsAt=new Date(date.value);
          if(!Number.isFinite(startsAt.getTime())||startsAt.getTime()<Date.now()+5*60000)throw new Error(tr('اختر موعداً بعد خمس دقائق على الأقل.','Choisissez une date dans au moins cinq minutes.'));
          const {data,error:resultError}=await client.functions.invoke('livekit-token',{body:{action:'schedule-course-session',courseId:course.id,startsAt:startsAt.toISOString(),durationMinutes:Number(duration.value),description:description.value.trim()}});
          if(resultError)throw resultError;
          if(data?.error)throw new Error(data.error);
          status.textContent=tr('تمت برمجة الحصة وإرسال الدعوات إلى '+(data.invitedStudents||0)+' تلميذاً مسجلاً بأداء مؤكد.','Séance programmée et invitations envoyées à '+(data.invitedStudents||0)+' élèves inscrits et payés.');
          date.value='';description.value='';
          await refreshSessions(course.id,sessionBox,user);
        }catch(error){status.textContent=error.message||tr('تعذر برمجة الحصة.','Impossible de programmer la séance.');status.style.color='#b42318';}
        finally{submit.disabled=false;}
      });
      const sessionsTitle=document.createElement('strong');sessionsTitle.textContent=tr('الحصص المباشرة','Séances en direct');
      sessionBox.append(sessionsTitle,schedule);
      card.appendChild(sessionBox);
      await mountTutoringCourseResources(course,card,user,panel);
      list.appendChild(card);
      await refreshSessions(course.id,sessionBox,user);
    }
  }


  async function mountTutoringCourseResources(course,card,user,panel){
    const section=document.createElement('section');section.className='gs-cl-card';section.style.marginTop='1rem';
    const heading=document.createElement('h4');heading.textContent=tr('📚 موارد العرض التعليمي','📚 Ressources du cours');
    const intro=document.createElement('p');intro.className='gs-cl-muted';intro.textContent=tr('أضف ملفات الدرس والتمارين والتصحيحات أو روابط تعليمية. لا تظهر للتلاميذ إلا بعد نشرها، ولا يستطيع الوصول إليها إلا المسجلون الذين فُعّلت اشتراكاتهم.','Ajoutez des cours, exercices, corrigés ou liens. Seules les ressources publiées sont visibles aux élèves dont l’inscription est activée.');
    const form=document.createElement('form');form.className='gs-cl-card';form.style.display='grid';form.style.gap='.65rem';
    const titleLabel=document.createElement('label');titleLabel.textContent=tr('عنوان المورد','Titre de la ressource');
    const title=document.createElement('input');title.required=true;title.maxLength=160;title.placeholder=tr('مثلاً: ملخص الدرس الأول','Ex. : résumé du premier cours');titleLabel.append(title);
    const descriptionLabel=document.createElement('label');descriptionLabel.textContent=tr('وصف مختصر (اختياري)','Description (facultative)');
    const description=document.createElement('textarea');description.rows=2;description.maxLength=1200;descriptionLabel.append(description);
    const typeLabel=document.createElement('label');typeLabel.textContent=tr('نوع المورد','Type de ressource');
    const type=document.createElement('select');
    [['file',tr('ملف مرفق','Fichier joint')],['link',tr('رابط خارجي آمن HTTPS','Lien externe HTTPS')]].forEach(([v,label])=>{const option=document.createElement('option');option.value=v;option.textContent=label;type.append(option);});
    typeLabel.append(type);
    const fileLabel=document.createElement('label');const fileText=document.createElement('span');fileText.textContent=tr('الملف (PDF أو Office أو صورة أو فيديو، حتى 25MB)','Fichier (PDF, Office, image ou vidéo, 25 Mo max)');
    const file=document.createElement('input');file.type='file';file.accept='application/pdf,image/jpeg,image/png,image/webp,.doc,.docx,.ppt,.pptx,.xls,.xlsx,video/mp4,video/webm';fileLabel.append(fileText,file);
    const linkLabel=document.createElement('label');const linkText=document.createElement('span');linkText.textContent=tr('الرابط التعليمي (يجب أن يبدأ بـ https://)','Lien pédagogique (doit commencer par https://)');
    const link=document.createElement('input');link.type='url';link.placeholder='https://';linkLabel.append(linkText,link);
    const publishLabel=document.createElement('label');publishLabel.style.display='flex';publishLabel.style.alignItems='center';publishLabel.style.gap='.5rem';
    const publish=document.createElement('input');publish.type='checkbox';publish.checked=true;publishLabel.append(publish,document.createTextNode(tr('نشر المورد للتلاميذ بعد الحفظ','Publier la ressource après enregistrement')));
    const submit=document.createElement('button');submit.type='submit';submit.textContent=tr('إضافة المورد','Ajouter la ressource');
    const editHint=document.createElement('p');editHint.className='gs-cl-muted';editHint.hidden=true;
    const cancelEdit=document.createElement('button');cancelEdit.type='button';cancelEdit.hidden=true;cancelEdit.textContent=tr('إلغاء التعديل','Annuler la modification');
    const allowedMimes=['application/pdf','image/jpeg','image/png','image/webp','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','video/mp4','video/webm'];
    let editingResource=null;
    const feedback=document.createElement('p');feedback.className='gs-cl-msg';feedback.setAttribute('role','status');
    const list=document.createElement('div');list.className='gs-cl-list';
    form.append(titleLabel,descriptionLabel,typeLabel,fileLabel,linkLabel,publishLabel,editHint,cancelEdit,submit,feedback);
    section.append(heading,intro,form,list);card.append(section);
    const syncType=()=>{const kind=editingResource?editingResource.resource_type:type.value;fileLabel.hidden=kind!=='file';linkLabel.hidden=kind!=='link';file.required=kind==='file'&&!editingResource;link.required=kind==='link';};
    type.addEventListener('change',syncType);syncType();
    const resetForm=()=>{
      form.reset();editingResource=null;type.disabled=false;publish.checked=true;type.value='file';
      fileText.textContent=tr('الملف (PDF أو Office أو صورة أو فيديو، حتى 25MB)','Fichier (PDF, Office, image ou vidéo, 25 Mo max)');
      linkText.textContent=tr('الرابط التعليمي (يجب أن يبدأ بـ https://)','Lien pédagogique (doit commencer par https://)');
      editHint.hidden=true;editHint.textContent='';cancelEdit.hidden=true;submit.textContent=tr('إضافة المورد','Ajouter la ressource');syncType();
    };
    const startEdit=resource=>{
      if(!sessionIsCurrent(user,panel))return;
      editingResource=resource;type.value=resource.resource_type;type.disabled=true;
      title.value=resource.title||'';description.value=resource.description||'';publish.checked=!!resource.is_published;
      file.value='';link.value=resource.external_url||'';
      if(resource.resource_type==='file'){
        fileText.textContent=tr('ملف جديد لاستبدال الملف الحالي (اختياري، حتى 25MB)','Nouveau fichier pour remplacer l’actuel (facultatif, 25 Mo max)');
        editHint.textContent=tr('تعديل المورد: يمكنك تحديث العنوان والوصف وحالة النشر، واختيار ملف جديد لاستبداله بعد نجاح الحفظ.','Modifier la ressource : actualisez le titre, la description et la publication ; choisissez un nouveau fichier pour remplacer l’actuel après enregistrement.');
      }else{
        linkText.textContent=tr('الرابط التعليمي (يجب أن يبدأ بـ https://)','Lien pédagogique (doit commencer par https://)');
        editHint.textContent=tr('تعديل المورد: حدّث العنوان والوصف والرابط وحالة النشر.','Modifier la ressource : actualisez le titre, la description, le lien et la publication.');
      }
      editHint.hidden=false;cancelEdit.hidden=false;submit.textContent=tr('حفظ التعديل','Enregistrer la modification');feedback.textContent='';feedback.style.color='';
      syncType();
      if(typeof form.scrollIntoView==='function')form.scrollIntoView({behavior:'smooth',block:'nearest'});
    };
    cancelEdit.addEventListener('click',()=>{if(!sessionIsCurrent(user,panel))return;resetForm();feedback.textContent='';feedback.style.color='';});
    async function refresh(){
      if(!sessionIsCurrent(user,panel))return;
      const {data,error}=await client.from('tutoring_course_resources')
        .select('id,title,description,resource_type,file_path,file_name,external_url,is_published,created_at')
        .eq('course_id',course.id).order('created_at',{ascending:false}).limit(100);
      if(error)throw error;
      if(!sessionIsCurrent(user,panel))return;
      list.replaceChildren();
      if(!data?.length){const empty=document.createElement('p');empty.className='gs-cl-muted';empty.textContent=tr('لم تضف موارد لهذا العرض بعد.','Aucune ressource ajoutée à cette offre.');list.append(empty);return;}
      data.forEach(resource=>{
        const row=document.createElement('article');row.className='gs-cl-row';
        const name=document.createElement('strong');name.textContent=resource.title;
        const desc=document.createElement('p');desc.className='gs-cl-muted';desc.textContent=resource.description||resource.file_name||resource.external_url||'';
        const state=document.createElement('small');state.textContent=resource.is_published?tr('منشور للتلاميذ','Publié aux élèves'):tr('مسودة — غير ظاهر للتلاميذ','Brouillon — invisible aux élèves');
        const actions=document.createElement('div');actions.style.display='flex';actions.style.flexWrap='wrap';actions.style.gap='.45rem';
        const open=document.createElement('button');open.type='button';open.textContent=tr('فتح','Ouvrir');
        open.addEventListener('click',async()=>{
          open.disabled=true;
          const popup=window.open('about:blank','_blank');
          if(popup)popup.opener=null;
          try{
            if(!popup)throw new Error(tr('اسمح بفتح النوافذ المنبثقة لعرض المورد.','Autorisez les fenêtres contextuelles pour ouvrir la ressource.'));
            let url=resource.external_url;
            if(resource.resource_type==='file'){
              const {data:signed,error:signedError}=await client.storage.from('tutoring-course-resources').createSignedUrl(resource.file_path,300);
              if(signedError)throw signedError;url=signed?.signedUrl;
            }
            const safe=safeHttpUrl(url);if(!safe)throw new Error(tr('تعذر إنشاء رابط آمن للمورد.','Impossible de créer un lien sécurisé.'));
            popup.location.href=safe;
          }catch(error){if(popup)popup.close();feedback.textContent=error.message||tr('تعذر فتح المورد.','Impossible d’ouvrir la ressource.');feedback.style.color='#b42318';}
          finally{open.disabled=false;}
        });
        const toggle=document.createElement('button');toggle.type='button';toggle.textContent=resource.is_published?tr('إلغاء النشر','Dépublier'):tr('نشر','Publier');
        toggle.addEventListener('click',async()=>{
          toggle.disabled=true;
          try{const {error}=await client.from('tutoring_course_resources').update({is_published:!resource.is_published,updated_at:new Date().toISOString()}).eq('id',resource.id);if(error)throw error;await refresh();}
          catch(error){feedback.textContent=error.message||tr('تعذر تحديث حالة النشر.','Impossible de modifier la publication.');feedback.style.color='#b42318';}
          finally{toggle.disabled=false;}
        });
        const edit=document.createElement('button');edit.type='button';edit.textContent=tr('تعديل','Modifier');
        edit.addEventListener('click',()=>startEdit(resource));
        const remove=document.createElement('button');remove.type='button';remove.textContent=tr('حذف','Supprimer');
        remove.addEventListener('click',async()=>{
          if(!await confirmAction(tr('هل تريد حذف هذا المورد نهائياً؟','Supprimer définitivement cette ressource ?'),tr('تأكيد الحذف','Confirmation de suppression'),tr('حذف','Supprimer')))return;
          if(!sessionIsCurrent(user,panel)||!remove.isConnected)return;
          remove.disabled=true;
          try{
            if(resource.resource_type==='file'&&resource.file_path){
              const {error:storageError}=await client.storage.from('tutoring-course-resources').remove([resource.file_path]);
              if(storageError)throw storageError;
            }
            const {error}=await client.from('tutoring_course_resources').delete().eq('id',resource.id);if(error)throw error;await refresh();
          }catch(error){feedback.textContent=error.message||tr('تعذر حذف المورد.','Impossible de supprimer la ressource.');feedback.style.color='#b42318';}
          finally{remove.disabled=false;}
        });
        actions.append(open,toggle,edit,remove);row.append(name,desc,state,actions);list.append(row);
      });
    }
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(!sessionIsCurrent(user,panel))return;
      submit.disabled=true;feedback.textContent=tr('جارٍ حفظ المورد...','Enregistrement de la ressource...');feedback.style.color='';
      let uploadedPath=null;
      try{
        const cleanTitle=title.value.trim(),cleanDescription=description.value.trim();
        if(cleanTitle.length<2)throw new Error(tr('أدخل عنواناً واضحاً للمورد.','Saisissez un titre valide.'));
        const parseSelectedFile=()=>{
          const selected=file.files?.[0];if(!selected)throw new Error(tr('اختر ملفاً أولاً.','Choisissez d’abord un fichier.'));
          if(!allowedMimes.includes(selected.type)||selected.size<1||selected.size>26214400)throw new Error(tr('نوع الملف غير مدعوم أو يتجاوز 25MB.','Type de fichier non pris en charge ou fichier supérieur à 25 Mo.'));
          return selected;
        };
        const parseLink=()=>{
          let parsed;try{parsed=new URL(link.value.trim());}catch(_){throw new Error(tr('أدخل رابطاً صالحاً.','Saisissez un lien valide.'));}
          if(parsed.protocol!=='https:')throw new Error(tr('يجب أن يبدأ الرابط بـ https://','Le lien doit commencer par https://'));
          return parsed.href;
        };
        const safeFileName=name=>name.replace(/[^a-zA-Z0-9._-]+/g,'-').slice(-120)||'resource-file';
        if(editingResource){
          const resource=editingResource,isFile=resource.resource_type==='file';
          const payload={title:cleanTitle,description:cleanDescription,is_published:publish.checked,updated_at:new Date().toISOString()};
          if(isFile){
            const selected=file.files?.[0]||null;
            if(selected){
              if(!allowedMimes.includes(selected.type)||selected.size<1||selected.size>26214400)throw new Error(tr('نوع الملف غير مدعوم أو يتجاوز 25MB.','Type de fichier non pris en charge ou fichier supérieur à 25 Mo.'));
              uploadedPath=course.id+'/'+resource.id+'/'+crypto.randomUUID()+'-'+safeFileName(selected.name);
              const {error:uploadError}=await client.storage.from('tutoring-course-resources').upload(uploadedPath,selected,{contentType:selected.type,upsert:false});
              if(uploadError)throw uploadError;
              if(!sessionIsCurrent(user,panel))throw new Error(tr('تغيرت الجلسة أثناء رفع الملف؛ لم يتم تحديث المورد.','Session modifiée pendant l’envoi ; la ressource n’a pas été mise à jour.'));
              Object.assign(payload,{file_path:uploadedPath,file_name:selected.name.slice(0,180),mime_type:selected.type,file_size_bytes:selected.size});
            }
          }else payload.external_url=parseLink();
          if(!sessionIsCurrent(user,panel))throw new Error(tr('تغيرت الجلسة؛ لم يتم تحديث المورد.','Session modifiée ; la ressource n’a pas été mise à jour.'));
          let update=client.from('tutoring_course_resources').update(payload).eq('id',resource.id).eq('course_id',course.id);
          if(uploadedPath&&resource.file_path)update=update.eq('file_path',resource.file_path);
          const {data:updated,error}=await update.select('id').maybeSingle();
          if(error)throw error;
          if(!updated?.id)throw new Error(tr('لم يتم العثور على المورد أو تغيّر من طرف آخر؛ أعد التحميل وحاول مجدداً.','Ressource introuvable ou modifiée ailleurs ; rechargez et réessayez.'));
          const previousPath=uploadedPath?(resource.file_path||null):null;
          if(previousPath){
            uploadedPath=null;
            const {error:storageError}=await client.storage.from('tutoring-course-resources').remove([previousPath]);
            if(!sessionIsCurrent(user,panel))return;
            if(storageError){resetForm();await refresh();feedback.textContent=tr('تم تحديث المورد، لكن تعذر حذف الملف القديم من التخزين.','Ressource mise à jour, mais l’ancien fichier n’a pas pu être supprimé du stockage.');feedback.style.color='#b42318';return;}
          }else uploadedPath=null;
          if(!sessionIsCurrent(user,panel))return;
          resetForm();feedback.textContent=tr('تم تحديث المورد بنجاح.','Ressource mise à jour avec succès.');feedback.style.color='';await refresh();return;
        }
        const resourceId=crypto.randomUUID();
        const payload={id:resourceId,course_id:course.id,title:cleanTitle,description:cleanDescription,resource_type:type.value,is_published:publish.checked,created_by:user.id};
        if(type.value==='file'){
          const selected=parseSelectedFile();
          uploadedPath=course.id+'/'+resourceId+'/'+safeFileName(selected.name);
          const {error:uploadError}=await client.storage.from('tutoring-course-resources').upload(uploadedPath,selected,{contentType:selected.type,upsert:false});
          if(uploadError)throw uploadError;
          Object.assign(payload,{file_path:uploadedPath,file_name:selected.name.slice(0,180),mime_type:selected.type,file_size_bytes:selected.size});
        }else payload.external_url=parseLink();
        if(!sessionIsCurrent(user,panel))throw new Error(tr('تغيرت الجلسة؛ لم يتم حفظ المورد.','Session modifiée ; la ressource n’a pas été enregistrée.'));
        const {error}=await client.from('tutoring_course_resources').insert(payload);if(error)throw error;
        uploadedPath=null;
        resetForm();feedback.textContent=tr('تمت إضافة المورد بنجاح.','Ressource ajoutée avec succès.');feedback.style.color='';await refresh();
      }catch(error){
        if(uploadedPath)await client.storage.from('tutoring-course-resources').remove([uploadedPath]).catch(()=>{});
        if(sessionIsCurrent(user,panel)){feedback.textContent=error.message||tr('تعذر حفظ المورد.','Impossible d’enregistrer la ressource.');feedback.style.color='#b42318';}
      }finally{submit.disabled=false;}
    });
    try{await refresh();}catch(error){feedback.textContent=error.message||tr('تعذر تحميل الموارد.','Impossible de charger les ressources.');feedback.style.color='#b42318';}
  }

  async function refreshSessions(courseId,host,user){
    if(!host||!sessionIsCurrent(user,host))return;
    let list=host.querySelector('[data-course-sessions]');
    if(!list){list=document.createElement('div');list.dataset.courseSessions='true';host.appendChild(list);}
    list.innerHTML='<p class="gs-cl-muted">'+tr('جارٍ تحميل الحصص...','Chargement des séances...')+'</p>';
    const {data,error}=await client.functions.invoke('livekit-token',{body:{action:'list-course-sessions',courseId}});
    if(error)throw error;if(data?.error)throw new Error(data.error);
    if(!sessionIsCurrent(user,host))return;
    const sessions=data.sessions||[];
    list.replaceChildren();
    if(!sessions.length){list.textContent=tr('لم تتم برمجة حصص لهذا العرض بعد.','Aucune séance programmée pour cette offre.');return;}
    const {data:activeEnrollments,error:activeError}=await client.from('tutoring_enrollments')
      .select('student_id').eq('course_id',courseId).in('status',['active','completed']).limit(500);
    if(activeError)throw activeError;
    const studentIds=[...new Set((activeEnrollments||[]).map(x=>x.student_id))];
    let profiles=[];
    if(studentIds.length){
      const result=await client.from('profiles').select('id,display_name').in('id',studentIds);
      if(!result.error)profiles=result.data||[];
    }
    const names=new Map(profiles.map(x=>[x.id,x.display_name||x.id.slice(0,8)]));
    for(const session of sessions){
      const card=document.createElement('article');card.className='gs-cl-row';
      const title=document.createElement('strong');title.textContent=session.title;
      const meta=document.createElement('p');meta.className='gs-cl-muted';meta.textContent=new Date(session.starts_at).toLocaleString(ar()?'ar-MA':'fr-FR')+' · '+session.duration_minutes+' '+tr('دقيقة','min')+' · '+session.status;
      card.append(title,meta);
      if(session.status==='live'||session.status==='ended'){
        const attendance=document.createElement('div');attendance.className='gs-cl-attendance';
        const heading=document.createElement('strong');heading.textContent=tr('تسجيل حضور التلاميذ','Feuille de présence');
        attendance.append(heading);
        let records=[];
        const {data:existing,error:attendanceError}=await client.from('tutoring_session_attendance')
          .select('student_id,attendance_status,note').eq('session_id',session.id);
        if(attendanceError)throw attendanceError;
        records=existing||[];
        const recordMap=new Map(records.map(x=>[x.student_id,x]));
        if(!studentIds.length){const empty=document.createElement('p');empty.textContent=tr('لا يوجد تلميذ نشط في هذا العرض.','Aucun élève actif dans cette offre.');attendance.append(empty);}
        studentIds.forEach(studentId=>{
          const row=document.createElement('div');row.className='gs-cl-attendance-row';
          const name=document.createElement('span');name.textContent=names.get(studentId)||tr('تلميذ','Élève')+' '+studentId.slice(0,8);
          const select=document.createElement('select');
          [['present',tr('حاضر','Présent')],['absent',tr('غائب','Absent')],['excused',tr('مبرر','Excusé')]].forEach(([value,label])=>{const option=document.createElement('option');option.value=value;option.textContent=label;select.append(option);});
          const prior=recordMap.get(studentId);if(prior)select.value=prior.attendance_status;
          const save=document.createElement('button');save.type='button';save.textContent=tr('حفظ','Enregistrer');
          const feedback=document.createElement('small');feedback.setAttribute('role','status');
          save.addEventListener('click',async()=>{
            save.disabled=true;feedback.textContent=tr('جارٍ الحفظ...','Enregistrement...');
            try{
              const {error}=await client.from('tutoring_session_attendance').upsert({
                session_id:session.id,course_id:courseId,student_id:studentId,
                attendance_status:select.value,marked_by:user.id
              },{onConflict:'session_id,student_id'});
              if(error)throw error;
              feedback.textContent=tr('تم الحفظ','Enregistré');
            }catch(error){feedback.textContent=error.message||tr('تعذر الحفظ','Échec');feedback.style.color='#b42318';}
            finally{save.disabled=false;}
          });
          row.append(name,select,save,feedback);attendance.append(row);
        });
        card.append(attendance);
      }else{
        const note=document.createElement('p');note.className='gs-cl-muted';note.textContent=tr('سيصبح تسجيل الحضور متاحاً عند بدء الحصة.','La feuille de présence sera disponible au démarrage de la séance.');card.append(note);
      }
      list.append(card);
    }
  }

  function safeHttpUrl(value) {
    try { const u=new URL(String(value||''),window.location.origin); return /^https?:$/.test(u.protocol)?u.href:''; }
    catch (_) { return ''; }
  }
  function safeLink(value,label) {
    const url=safeHttpUrl(value);
    return url ? '<p><a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a></p>' : '';
  }
  async function loadStudentExtras(classes,user) {
    const ids=classes.map(c=>c.id);
    const host=document.getElementById('gs-cl-student-work');
    if(!host)return;
    if(!ids.length){host.innerHTML='<p class="gs-cl-muted">'+tr('انضم إلى قسم لعرض واجباته وإعلاناته وحصصه.','Rejoignez une classe pour voir ses devoirs, annonces et séances.')+'</p>';return;}
    const [ar,ann,ses]=await Promise.all([
      client.from('teacher_assignments').select('id,class_id,title,instructions,resource_url,due_at,created_at').in('class_id',ids).order('created_at',{ascending:false}).limit(60),
      client.from('teacher_announcements').select('id,class_id,title,body,created_at').in('class_id',ids).order('created_at',{ascending:false}).limit(40),
      client.from('teacher_review_sessions').select('id,class_id,title,description,starts_at,meeting_url').in('class_id',ids).order('starts_at',{ascending:true}).limit(40)
    ]);
    if(ar.error)throw ar.error;if(ann.error)throw ann.error;if(ses.error)throw ses.error;
    if(!sessionIsCurrent(user,host))return;
    const assignments=ar.data||[];
    const sub=assignments.length?await client.from('teacher_assignment_submissions').select('id,assignment_id,answer,score,feedback,submitted_at,reviewed_at').eq('student_id',user.id).in('assignment_id',assignments.map(a=>a.id)): {data:[],error:null};
    if(sub.error)throw sub.error;
    if(!sessionIsCurrent(user,host))return;
    const byId=new Map((sub.data||[]).map(x=>[x.assignment_id,x]));
    const aHost=document.getElementById('gs-cl-student-assignments');
    if(aHost)aHost.innerHTML=assignments.length?assignments.map(a=>{
      const x=byId.get(a.id),due=a.due_at?new Date(a.due_at).toLocaleString():'—';
      return '<article class="gs-cl-row"><strong>'+esc(a.title)+'</strong><p>'+esc(a.instructions||'')+'</p><p class="gs-cl-muted">'+tr('آخر أجل','Échéance')+': '+esc(due)+'</p>'+safeLink(a.resource_url,tr('فتح المورد المرفق','Ouvrir la ressource'))+(x?'<p class="gs-cl-muted">'+tr('تم إرسال إجابتك','Réponse envoyée')+' · '+esc(new Date(x.submitted_at).toLocaleString())+'</p><p>'+tr('النقطة','Note')+': <strong>'+(x.score==null?'—':esc(x.score)+'/20')+'</strong></p><p>'+esc(x.feedback||tr('لم يضف الأستاذ ملاحظته بعد.','Aucun commentaire pour le moment.'))+'</p><details><summary>'+tr('عرض إجابتي','Voir ma réponse')+'</summary><p>'+esc(x.answer)+'</p></details>':'<label>'+tr('إجابتك','Votre réponse')+'</label><textarea data-answer-for="'+esc(a.id)+'" maxlength="12000"></textarea><button type="button" data-action="submit-assignment" data-id="'+esc(a.id)+'">'+tr('إرسال الإجابة','Envoyer la réponse')+'</button>')+'</article>';
    }).join(''):'<p class="gs-cl-muted">'+tr('لا توجد واجبات منشورة حالياً.','Aucun devoir publié pour le moment.')+'</p>';
    const nHost=document.getElementById('gs-cl-student-announcements');
    if(nHost)nHost.innerHTML=(ann.data||[]).length?ann.data.map(x=>'<article class="gs-cl-row"><strong>'+esc(x.title)+'</strong><p>'+esc(x.body)+'</p><small class="gs-cl-muted">'+esc(new Date(x.created_at).toLocaleString())+'</small></article>').join(''):'<p class="gs-cl-muted">'+tr('لا توجد إعلانات.','Aucune annonce.')+'</p>';
    const sHost=document.getElementById('gs-cl-student-sessions');
    if(sHost)sHost.innerHTML=(ses.data||[]).length?ses.data.map(x=>'<article class="gs-cl-row"><strong>'+esc(x.title)+'</strong><p>'+esc(x.description||'')+'</p><p class="gs-cl-muted">'+esc(new Date(x.starts_at).toLocaleString())+'</p>'+safeLink(x.meeting_url,tr('الانضمام إلى الحصة','Rejoindre la séance'))+'</article>').join(''):'<p class="gs-cl-muted">'+tr('لا توجد حصص مبرمجة.','Aucune séance programmée.')+'</p>';
  }
  let submissionPageLoader = null;
  function submissionQuery(classIds, assignmentId, state) {
    let query = client.from('teacher_assignment_submissions')
      .select('id,assignment_id,student_id,answer,score,feedback,submitted_at,reviewed_at,teacher_assignments!inner(id,title,class_id)', { count: 'exact' })
      .in('teacher_assignments.class_id', classIds);
    if (assignmentId !== 'all') query = query.eq('assignment_id', assignmentId);
    if (state === 'pending') query = query.is('reviewed_at', null);
    if (state === 'reviewed') query = query.not('reviewed_at', 'is', null);
    return query.order('submitted_at', { ascending: false }).order('id', { ascending: false });
  }
  async function renderTeacherSubmissions(host, classIds, user) {
    if (!host) return;
    const current = () => host.isConnected !== false && (!window.StudentAccount ||
      (window.StudentAccount.getUser() && window.StudentAccount.getUser().id === user.id));
    const assignments = [];
    for (let offset = 0; ; offset += 200) {
      const { data, error } = await client.from('teacher_assignments').select('id,title,class_id')
        .in('class_id', classIds).order('created_at', { ascending: false }).order('id').range(offset, offset + 199);
      if (!current()) return;
      if (error) throw error;
      assignments.push(...(data || []));
      if (!data || data.length < 200) break;
    }
    host.innerHTML = '<label for="gs-cl-submission-assignment">'+tr('تصفية حسب الواجب','Filtrer par devoir')+'</label>'+
      '<select id="gs-cl-submission-assignment"><option value="all">'+tr('جميع الواجبات','Tous les devoirs')+'</option>'+
      assignments.map(item=>'<option value="'+esc(item.id)+'">'+esc(item.title)+'</option>').join('')+'</select>'+
      '<label for="gs-cl-submission-status">'+tr('حالة التصحيح','État de correction')+'</label>'+
      '<select id="gs-cl-submission-status"><option value="all">'+tr('كل الإجابات','Toutes les réponses')+'</option><option value="pending">'+tr('تحتاج إلى تصحيح','À corriger')+'</option><option value="reviewed">'+tr('تم تصحيحها','Corrigées')+'</option></select>'+
      '<p id="gs-cl-submission-filter-status" role="status" aria-live="polite"></p><div id="gs-cl-submission-cards" class="gs-cl-list"></div>'+
      '<button type="button" id="gs-cl-submission-more" class="gs-cl-secondary" hidden>'+tr('تحميل المزيد','Charger la suite')+'</button>';
    const cards = host.querySelector('#gs-cl-submission-cards');
    const status = host.querySelector('#gs-cl-submission-filter-status');
    const more = host.querySelector('#gs-cl-submission-more');
    let offset = 0, loading = false, refreshPending = false;
    const pageSize = 50;
    async function loadPage(reset = true) {
      if (!current()) return;
      if (loading) { if (reset) refreshPending = true; return; }
      loading = true; more.disabled = true;
      if (reset) { offset = 0; cards.replaceChildren(); more.hidden = true; }
      status.textContent = tr('جارٍ تحميل الإجابات…','Chargement des réponses…');
      try {
        const assignmentId = host.querySelector('#gs-cl-submission-assignment').value;
        const state = host.querySelector('#gs-cl-submission-status').value;
        const { data, error, count } = await submissionQuery(classIds, assignmentId, state).range(offset, offset + pageSize - 1);
        if (!current()) return;
        if (error) throw error;
        const page = data || [];
        cards.insertAdjacentHTML('beforeend', page.map(item => {
          const reviewed = !!item.reviewed_at;
          const title = item.teacher_assignments && item.teacher_assignments.title || tr('واجب','Devoir');
          return '<article class="gs-cl-row" data-submission-card="true" data-assignment-id="'+esc(item.assignment_id)+'" data-reviewed="'+reviewed+'"><strong>'+esc(title)+'</strong>'+
            '<p class="gs-cl-muted">'+(reviewed?tr('تم التصحيح','Corrigée'):tr('بانتظار التصحيح','En attente de correction'))+' · '+esc(item.student_id.slice(0,8))+' · '+esc(new Date(item.submitted_at).toLocaleString())+'</p>'+
            '<details><summary>'+tr('عرض الإجابة','Voir la réponse')+'</summary><p>'+esc(item.answer)+'</p></details>'+
            '<label>'+tr('النقطة من 20','Note sur 20')+'<input type="number" min="0" max="20" step="0.25" data-score-for="'+esc(item.id)+'" value="'+(item.score==null?'':esc(item.score))+'"></label>'+
            '<label>'+tr('ملاحظات التصحيح','Commentaire')+'<textarea data-feedback-for="'+esc(item.id)+'" maxlength="5000">'+esc(item.feedback||'')+'</textarea></label>'+
            '<button type="button" data-action="grade-submission" data-id="'+esc(item.id)+'">'+tr('حفظ التصحيح','Enregistrer la correction')+'</button></article>';
        }).join(''));
        offset += page.length;
        more.hidden = page.length < pageSize || (count !== null && offset >= count);
        status.textContent = tr('الإجابات المعروضة: ','Réponses affichées : ')+offset+' / '+(count == null ? '—' : count);
      } catch (error) {
        if (!current()) return;
        status.textContent = tr('تعذر تحميل الإجابات. أعد المحاولة: ','Chargement impossible. Réessayez : ')+(error.message || error);
        more.hidden = false;
      } finally {
        loading = false; more.disabled = false;
        if (refreshPending && current()) { refreshPending = false; void loadPage(true); }
      }
    }
    submissionPageLoader = loadPage;
    more.addEventListener('click', () => loadPage(false));
    await loadPage(true);
  }

  async function loadTeacherExtras(classes,user) {
    const host=document.getElementById('gs-cl-teacher-work');
    if(!host)return;
    const ids=classes.map(c=>c.id);
    if(!ids.length){host.innerHTML='<p class="gs-cl-muted">'+tr('أنشئ قسماً أولاً لنشر الواجبات والإعلانات والحصص.','Créez une classe pour publier devoirs, annonces et séances.')+'</p>';return;}
    const opts=classes.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('');
    host.innerHTML='<div class="gs-cl-grid">'+
      '<div class="gs-cl-card"><h3>'+tr('📝 نشر واجب','📝 Publier un devoir')+'</h3><label>'+tr('القسم','Classe')+'</label><select id="gs-cl-assignment-class">'+opts+'</select><label>'+tr('عنوان الواجب','Titre')+'</label><input id="gs-cl-assignment-title" maxlength="180"><label>'+tr('التعليمات','Consignes')+'</label><textarea id="gs-cl-assignment-instructions" maxlength="8000"></textarea><label>'+tr('رابط المورد (اختياري)','Lien ressource (facultatif)')+'</label><input id="gs-cl-assignment-url" type="url" placeholder="https://..."><label>'+tr('آخر أجل (اختياري)','Échéance (facultatif)')+'</label><input id="gs-cl-assignment-due" type="datetime-local"><button type="button" data-action="create-assignment">'+tr('نشر الواجب','Publier')+'</button></div>'+
      '<div class="gs-cl-card"><h3>'+tr('📢 نشر إعلان','📢 Publier une annonce')+'</h3><label>'+tr('القسم','Classe')+'</label><select id="gs-cl-announcement-class">'+opts+'</select><label>'+tr('العنوان','Titre')+'</label><input id="gs-cl-announcement-title" maxlength="180"><label>'+tr('نص الإعلان','Message')+'</label><textarea id="gs-cl-announcement-body" maxlength="8000"></textarea><button type="button" data-action="create-announcement">'+tr('نشر الإعلان','Publier')+'</button></div>'+
      '<div class="gs-cl-card"><h3>'+tr('📅 برمجة حصة مراجعة','📅 Programmer une séance')+'</h3><label>'+tr('القسم','Classe')+'</label><select id="gs-cl-session-class">'+opts+'</select><label>'+tr('عنوان الحصة','Titre')+'</label><input id="gs-cl-session-title" maxlength="180"><label>'+tr('الوصف','Description')+'</label><textarea id="gs-cl-session-description" maxlength="5000"></textarea><label>'+tr('التاريخ والوقت','Date et heure')+'</label><input id="gs-cl-session-start" type="datetime-local"><label>'+tr('رابط اللقاء (اختياري)','Lien de réunion (facultatif)')+'</label><input id="gs-cl-session-url" type="url" placeholder="https://..."><button type="button" data-action="create-session">'+tr('برمجة الحصة','Programmer')+'</button></div></div>'+
      '<div class="gs-cl-card" style="margin-top:1rem"><h3>'+tr('📥 إجابات التلاميذ والتصحيح','📥 Réponses et correction')+'</h3><div id="gs-cl-submissions" class="gs-cl-list">'+tr('جارٍ تحميل الإجابات...','Chargement des réponses...')+'</div></div>';
    await renderTeacherSubmissions(document.getElementById('gs-cl-submissions'), ids, user);
  }

  async function renderThread(id) {
    const host=document.getElementById('gs-cl-thread-'+id);if(!host)return;
    const account=window.StudentAccount;
    const user=await currentUser();
    if(!user||!host.isConnected)return;
    const {data:messages,error}=await client.from('teacher_question_messages').select('id,sender_id,body,created_at').eq('question_id',id).order('created_at',{ascending:true});
    if(error)throw error;
    const latestUser=await currentUser();
    const accountUser=account&&typeof account.getUser==='function'?account.getUser():null;
    if(!host.isConnected||!latestUser||latestUser.id!==user.id||(account&&accountUser&&accountUser.id!==user.id))return;
    host.innerHTML=`<div class="gs-cl-thread">${(messages||[]).map(m=>`<div class="gs-cl-bubble"><small>${m.sender_id===user.id?tr('أنت','Vous'):tr('الطرف الآخر','Votre correspondant')} · ${new Date(m.created_at).toLocaleString()}</small>${esc(m.body)}</div>`).join('')}</div><label>${tr('اكتب رداً','Écrire une réponse')}</label><textarea data-reply-for="${esc(id)}" maxlength="8000"></textarea><button type="button" data-action="reply" data-id="${esc(id)}">${tr('إرسال الرد','Envoyer une réponse')}</button>`;
  }

  function profileForNotePermission(note,user,profile){
    return !!(profile&&(profile.role==='admin'||note.teacher_id===user.id));
  }

  async function act(button) {
    if(busy)return;
    const action=button.dataset.action, id=button.dataset.id;
    busy=true;button.disabled=true;
    try {
      const user=await currentUser();if(!user)throw new Error(tr('يرجى تسجيل الدخول.','Veuillez vous connecter.'));
      if(!actionSessionIsCurrent(user))return;
      if(action==='refresh-panel'){
        await refreshPanel();
      } else if(action==='save-academic-profile'){
        const study_level=document.getElementById('gs-cl-academic-level')?.value;
        const study_track=document.getElementById('gs-cl-academic-track')?.value;
        if(!actionSessionIsCurrent(user))return;
        const {error}=await client.rpc('gosvt_set_student_academic_profile',{p_study_level:study_level,p_study_track:study_track});
        if(!actionSessionIsCurrent(user))return;
        if(error){
          if(String(error.message||'').includes('academic_profile_already_set'))throw new Error(tr('تم تثبيت بياناتك الدراسية من قبل. أعد تحميل الصفحة.','Vos informations scolaires sont déjà confirmées. Actualisez la page.'));
          throw error;
        }
        if (window.StudentAccount && window.StudentAccount.refreshProfile) await window.StudentAccount.refreshProfile();
        if(!actionSessionIsCurrent(user))return;
        notice(tr('تم تثبيت المستوى والمسلك بنجاح.','Votre niveau et votre filière ont été confirmés.'));
        await refreshPanel();
      } else if(action==='join'){
        const code=document.getElementById('gs-cl-code').value.trim();
        if(!actionSessionIsCurrent(user))return;
        const {data,error}=await client.rpc('gosvt_join_teacher_class',{p_join_code:code});
        if(!actionSessionIsCurrent(user))return;
        if(error){
          if(String(error.message||'').includes('join_rate_limited'))throw new Error(tr('تجاوزت عدد المحاولات المسموح بها. حاول مجدداً بعد 15 دقيقة.','Trop de tentatives. Réessayez dans 15 minutes.'));
          if(String(error.message||'').includes('academic_profile_required'))throw new Error(tr('ثبّت المستوى والمسلك الدراسي أولاً.','Confirmez d’abord votre niveau et votre filière.'));
          throw error;
        }
        if(!data)throw new Error(tr('رمز غير صحيح أو لا يطابق مستواك ومسلكك الدراسي.','Code invalide ou incompatible avec votre niveau et votre filière.'));
        notice(tr('تم الانضمام إلى القسم بنجاح.','Vous avez rejoint la classe.'));
        await refreshPanel();
      } else if(action==='ask'){
        const classId=document.getElementById('gs-cl-question-class').value;
        const subject=document.getElementById('gs-cl-question-title').value.trim();
        const body=document.getElementById('gs-cl-question-body').value.trim();
        if(!classId)throw new Error(tr('انضم إلى قسم أولاً قبل إرسال السؤال.','Rejoignez d’abord une classe avant d’envoyer une question.'));
        if(subject.length<3)throw new Error(tr('اكتب موضوعاً واضحاً من 3 أحرف على الأقل.','Saisissez un sujet d’au moins 3 caractères.'));
        if(body.length<5)throw new Error(tr('اكتب تفاصيل السؤال في 5 أحرف على الأقل.','Décrivez votre question en au moins 5 caractères.'));
        if(!actionSessionIsCurrent(user))return;
        const {error}=await client.from('teacher_questions').insert({class_id:classId,student_id:user.id,subject,body});
        if(error)throw error;
        if(!actionSessionIsCurrent(user))return;
        notice(tr('تم إرسال سؤالك إلى الأستاذ.','Votre question a été envoyée.'));
        await refreshPanel();
      } else if(action==='create-class'){
        const name=document.getElementById('gs-cl-name').value.trim();
        const study_level=document.getElementById('gs-cl-level').value;
        const study_track=document.getElementById('gs-cl-track').value;
        if(name.length<3)throw new Error(tr('اسم القسم يجب أن يتكون من 3 أحرف على الأقل.','Le nom de la classe doit contenir au moins 3 caractères.'));
        if(!study_level||!study_track)throw new Error(tr('حدد المستوى والمسلك الدراسي.','Sélectionnez le niveau et la filière.'));
        if(!actionSessionIsCurrent(user))return;
        const {error}=await client.from('teacher_classes').insert({teacher_id:user.id,name,study_level,study_track});
        if(error)throw error;
        if(!actionSessionIsCurrent(user))return;
        await refreshPanel();
      } else if(action==='roster'){
        notice(tr('جارٍ تحميل قائمة التلاميذ ومؤشرات القسم...','Chargement de la liste des élèves et des indicateurs...'));
        const {data,error}=await client.rpc('gosvt_teacher_class_roster',{p_class_id:id});if(error)throw error;
        if(!actionSessionIsCurrent(user))return;
        const host=document.getElementById('gs-cl-roster');
        const students=data||[];
        window.__gosvtTeacherRoster=students;
        const assignmentsResult=await client.from('teacher_assignments').select('id,title,due_at').eq('class_id',id);
        if(assignmentsResult.error)throw assignmentsResult.error;
        if(!actionSessionIsCurrent(user))return;
        const assignmentIds=(assignmentsResult.data||[]).map(a=>a.id);
        const submissionsResult=assignmentIds.length
          ? await client.from('teacher_assignment_submissions').select('assignment_id,student_id,submitted_at,score').in('assignment_id',assignmentIds)
          : {data:[],error:null};
        if(submissionsResult.error)throw submissionsResult.error;
        if(!actionSessionIsCurrent(user))return;
        const submissions=submissionsResult.data||[];
        const submittedByStudent=new Map();
        const submittedPairs=new Set();
        const submissionByPair=new Map();
        submissions.forEach(x=>{
          const pair=x.student_id+':'+x.assignment_id;
          if(submittedPairs.has(pair))return;
          submittedPairs.add(pair);
          submissionByPair.set(pair,x);
          submittedByStudent.set(x.student_id,(submittedByStudent.get(x.student_id)||0)+1);
        });
        const now=Date.now();
        const overdueAssignments=(assignmentsResult.data||[]).filter(a=>a.due_at&&new Date(a.due_at).getTime()<now);
        const overdueByStudent=new Map();
        students.forEach(s=>{const missing=overdueAssignments.filter(a=>!submittedPairs.has(s.student_id+':'+a.id)).length;overdueByStudent.set(s.student_id,missing);});
        const assignmentAverages=students.filter(s=>s.average_assignment_percentage!=null).map(s=>Number(s.average_assignment_percentage));
        const classAverage=assignmentAverages.length?(assignmentAverages.reduce((a,b)=>a+b,0)/assignmentAverages.length).toFixed(1):'—';
        const sortedAverages=assignmentAverages.slice().sort((a,b)=>a-b);
        const classMedian=sortedAverages.length
          ? (sortedAverages.length%2
            ? sortedAverages[(sortedAverages.length-1)/2]
            : (sortedAverages[sortedAverages.length/2-1]+sortedAverages[sortedAverages.length/2])/2)
          : null;
        const scoreBands=[
          {min:0,max:49.999,label:tr('أقل من 50%','Moins de 50 %')},
          {min:50,max:69.999,label:tr('من 50 إلى 69%','De 50 à 69 %')},
          {min:70,max:84.999,label:tr('من 70 إلى 84%','De 70 à 84 %')},
          {min:85,max:100,label:tr('85% فأكثر','85 % et plus')}
        ].map(b=>({...b,count:assignmentAverages.filter(score=>score>=b.min&&score<=b.max).length}));
        const unassessedCount=students.length-assignmentAverages.length;
        const classAnalyticsHtml='<section class="gs-cl-card" style="margin:0 0 1rem"><h4>'+tr('📊 تحليل تصحيحات واجبات القسم','📊 Analyse des corrections des devoirs de la classe')+'</h4>'+
          '<div class="gs-cl-grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));margin:.65rem 0">'+
          '<div class="gs-cl-row"><strong>'+(classAverage==='—'?'—':classAverage+'%')+'</strong><p class="gs-cl-muted">'+tr('متوسط النقط المسجلة في واجبات هذا القسم','Moyenne des notes enregistrées pour les devoirs de cette classe')+'</p></div>'+
          '<div class="gs-cl-row"><strong>'+(classMedian===null?'—':classMedian.toFixed(1)+'%')+'</strong><p class="gs-cl-muted">'+tr('الوسيط','Médiane')+'</p></div>'+
          '<div class="gs-cl-row"><strong>'+assignmentAverages.length+'/'+students.length+'</strong><p class="gs-cl-muted">'+tr('تلاميذ لهم واجبات مصححة','Élèves avec devoirs corrigés')+'</p></div>'+
          '</div><p class="gs-cl-muted">'+tr('توزيع متوسط نقط الواجبات المصححة في هذا القسم فقط. النقط محولة إلى نسبة مئوية من سلم 20.','Répartition des moyennes des devoirs corrigés dans cette classe uniquement. Les notes sont converties en pourcentage à partir du barème sur 20.')+'</p>'+
          '<div class="gs-cl-list">'+scoreBands.map(b=>'<div class="gs-cl-row"><div class="gs-cl-head" style="margin:0"><strong>'+esc(b.label)+'</strong><strong>'+b.count+'</strong></div><div role="img" aria-label="'+esc(b.label)+' : '+b.count+'" style="height:9px;background:var(--gs-cl-border,#ddd);border-radius:8px;overflow:hidden;margin-top:.4rem"><span style="display:block;width:'+(assignmentAverages.length?Math.round(b.count/assignmentAverages.length*100):0)+'%;height:100%;background:var(--gs-cl-accent,#27866b)"></span></div></div>').join('')+
          (unassessedCount?'<p class="gs-cl-muted">'+unassessedCount+' '+tr('تلاميذ دون واجبات مصححة بعد','élèves sans devoir corrigé pour le moment')+'</p>':'')+
          '</div><small class="gs-cl-muted">'+tr('هذه إحصائيات واجبات هذا القسم فقط، ولا تشمل نتائج التلميذ في أقسام أخرى أو اختبارات التدريب الشخصية.','Ces statistiques concernent uniquement les devoirs de cette classe, sans inclure les résultats de l’élève dans d’autres classes ni ses quiz personnels.')+'</small></section>';
        const submissionActivityDays=Array.from({length:7},(_,i)=>{
          const date=new Date();date.setHours(0,0,0,0);date.setDate(date.getDate()-(6-i));
          const key=date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');
          return {key,date,count:0};
        });
        const activityByDate=new Map(submissionActivityDays.map(day=>[day.key,day]));
        submissionByPair.forEach(submission=>{
          if(!submission.submitted_at)return;
          const date=new Date(submission.submitted_at);
          if(Number.isNaN(date.getTime()))return;
          const key=date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');
          const day=activityByDate.get(key);if(day)day.count++;
        });
        const maxDailySubmissions=Math.max(1,...submissionActivityDays.map(day=>day.count));
        const submissionActivityHtml='<section class="gs-cl-card" style="margin:0 0 1rem"><h4>'+tr('📅 نشاط تسليم الواجبات خلال آخر 7 أيام','📅 Activité des remises durant les 7 derniers jours')+'</h4>'+
          (assignmentIds.length?'<p class="gs-cl-muted">'+tr('عدد عمليات التسليم الفريدة المسجلة يومياً في هذا القسم.','Nombre de remises uniques enregistrées chaque jour dans cette classe.')+'</p><div class="gs-cl-list">'+
          submissionActivityDays.map(day=>'<div class="gs-cl-row"><div class="gs-cl-head" style="margin:0"><span>'+esc(day.date.toLocaleDateString(ar()?'ar-MA':'fr-FR',{weekday:'short',day:'numeric',month:'short'}))+'</span><strong>'+day.count+'</strong></div><div role="img" aria-label="'+day.count+'" style="height:9px;background:var(--gs-cl-border,#ddd);border-radius:8px;overflow:hidden;margin-top:.35rem"><span style="display:block;width:'+Math.round(day.count/maxDailySubmissions*100)+'%;height:100%;background:var(--gs-cl-accent,#27866b)"></span></div></div>').join('')+
          '</div><small class="gs-cl-muted">'+tr('يعرض هذا الرسم التسليمات المسجلة فقط، ولا يستنتج سبب التأخر أو عدم التسليم.','Ce graphique présente uniquement les remises enregistrées et ne déduit pas les raisons des retards ou des absences de remise.')+'</small>': '<p class="gs-cl-muted">'+tr('لا توجد واجبات منشأة لهذا القسم بعد.','Aucun devoir n’a encore été créé pour cette classe.')+'</p>')+'</section>';
        const submissionRate=students.length&&assignmentIds.length
          ? Math.min(100,Math.round((submittedPairs.size/(students.length*assignmentIds.length))*100)):null;
        const overdueMissingCount=Array.from(overdueByStudent.values()).reduce((sum,value)=>sum+value,0);
        const followUpCount=students.filter(s=>(overdueByStudent.get(s.student_id)||0)>0).length;
        const gradedSubmissionCount=students.reduce((sum,s)=>sum+(Number(s.graded_submissions)||0),0);
        lastClassReport=students.length?{
          studentCount:students.length,gradedSubmissionCount,uniqueSubmissionCount:submittedPairs.size,
          expectedSubmissionCount:students.length*assignmentIds.length,
          submissionRate:submissionRate===null?'—':submissionRate,
          overdueMissingCount
        }:null;
        if(host)host.innerHTML=students.length
          ? '<div class="gs-cl-head"><strong>'+tr('ملخص القسم','Résumé de la classe')+'</strong><button type="button" class="gs-cl-secondary" data-action="export-class-report">'+tr('تصدير تقرير CSV','Exporter le rapport CSV')+'</button></div><div class="gs-cl-grid" style="margin-bottom:1rem">'+
            '<div class="gs-cl-row"><strong>'+students.length+'</strong><p class="gs-cl-muted">'+tr('تلميذاً في القسم','élèves dans la classe')+'</p></div>'+
            '<div class="gs-cl-row"><strong>'+submittedPairs.size+'</strong><p class="gs-cl-muted">'+tr('إجابات واجب فريدة مستلمة','réponses uniques reçues')+'</p></div>'+
            '<div class="gs-cl-row"><strong>'+gradedSubmissionCount+'</strong><p class="gs-cl-muted">'+tr('واجباً تم تصحيحه','devoirs corrigés')+'</p></div>'+
            '<div class="gs-cl-row"><strong>'+followUpCount+'</strong><p class="gs-cl-muted">'+tr('تلاميذ مقترح تتبعهم','élèves à suivre')+'</p></div>'+
            '</div>'+
            classAnalyticsHtml+
            submissionActivityHtml+
            (submissionRate===null?'':'<p class="gs-cl-muted">'+tr('معدل تسليم الواجبات','Taux de remise')+': '+submissionRate+'%</p>')+
            '<label for="gs-cl-roster-search">'+tr('البحث عن تلميذ بالاسم أو المسلك','Rechercher un élève par nom ou filière')+'</label><input id="gs-cl-roster-search" type="search" autocomplete="off" placeholder="'+tr('اكتب اسم التلميذ أو المستوى أو المسلك...','Saisissez un nom, un niveau ou une filière...')+'"><div class="gs-cl-head" style="justify-content:flex-start;margin:.5rem 0" role="group" aria-label="'+tr('تصفية التلاميذ','Filtrer les élèves')+'"><button type="button" class="gs-cl-secondary" data-roster-filter="all" aria-pressed="true">'+tr('جميع التلاميذ','Tous les élèves')+'</button><button type="button" class="gs-cl-secondary" data-roster-filter="followup" aria-pressed="false">'+tr('يحتاجون إلى متابعة','À suivre')+'</button></div><label for="gs-cl-roster-sort">'+tr('ترتيب القائمة','Trier la liste')+'</label><select id="gs-cl-roster-sort"><option value="default">'+tr('الترتيب الأصلي','Ordre initial')+'</option><option value="followup">'+tr('الأكثر حاجة إلى المتابعة','Priorité au suivi')+'</option><option value="score">'+tr('أقل متوسط نتائج أولاً','Résultats les plus faibles d’abord')+'</option><option value="name">'+tr('الاسم أبجدياً','Nom par ordre alphabétique')+'</option></select><p id="gs-cl-roster-search-status" class="gs-cl-muted" role="status" aria-live="polite"></p>'+
            students.map(s=>{
              const submitted=submittedByStudent.get(s.student_id)||0;
              const overdue=overdueByStudent.get(s.student_id)||0;
              const assignmentProgress=assignmentIds.length?Math.round(submitted/assignmentIds.length*100):null;
              const reasons=[];
              if(overdue>0)reasons.push(tr('واجبات متأخرة غير مسلمة: '+overdue,'Devoirs en retard non remis : '+overdue));
              const needsFollowUp=reasons.length>0;
              const assignmentDetails=(assignmentsResult.data||[]).map(a=>{
                const submission=submissionByPair.get(s.student_id+':'+a.id);
                const isLate=!submission&&a.due_at&&new Date(a.due_at).getTime()<now;
                const state=submission?tr('تم التسليم','Remis'):isLate?tr('متأخر وغير مسلّم','En retard · non remis'):tr('لم يسلّم بعد','Pas encore remis');
                const date=submission?new Date(submission.submitted_at).toLocaleString(ar()?'ar-MA':'fr-FR'):(a.due_at?tr('آخر أجل: ','Échéance : ')+new Date(a.due_at).toLocaleString(ar()?'ar-MA':'fr-FR'):tr('دون تاريخ محدد','Sans échéance'));
                return '<li><strong>'+esc(a.title)+'</strong> — '+esc(state)+'<small class="gs-cl-muted" style="display:block">'+esc(date)+'</small></li>';
              }).join('');
              return '<article class="gs-cl-row" data-student-card="true" data-follow-up="'+(needsFollowUp?'true':'false')+'" data-student-name="'+esc(s.display_name||'')+'" data-student-score="'+(s.average_assignment_percentage==null?'':Number(s.average_assignment_percentage))+'"><strong>'+esc(s.display_name)+'</strong>'+(needsFollowUp?'<p class="gs-cl-muted">'+tr('متابعة تربوية مقترحة','Suivi pédagogique suggéré')+'</p><ul>'+reasons.map(reason=>'<li>'+esc(reason)+'</li>').join('')+'</ul>':'')+
                '<p class="gs-cl-muted">'+esc(s.study_level||'')+' · '+esc(s.study_track||'')+' · '+tr('تاريخ الانضمام','Inscrit le')+' '+(s.joined_at?esc(new Date(s.joined_at).toLocaleDateString(ar()?'ar-MA':'fr-FR')):'—')+'</p>'+
                '<p>'+tr('واجبات هذا القسم المصححة','Devoirs corrigés dans cette classe')+': <strong>'+(Number(s.graded_submissions)||0)+'</strong> · '+tr('متوسط النقط المسجلة','Moyenne des notes enregistrées')+': <strong>'+(s.average_assignment_percentage==null?'—':esc(s.average_assignment_percentage)+'%')+'</strong></p>'+
                '<p class="gs-cl-muted">'+tr('الواجبات المسلمة','Devoirs remis')+': '+submitted+'/'+assignmentIds.length+(assignmentProgress===null?'':' · '+assignmentProgress+'%')+'</p>'+(assignmentProgress===null?'':'<div class="gs-cl-progress" role="progressbar" aria-label="'+tr('نسبة تسليم واجبات التلميذ','Progression des remises de devoirs de l’élève')+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+assignmentProgress+'"><span style="width:'+assignmentProgress+'%"></span></div>')+(overdue?'<p class="gs-cl-muted">'+tr('واجبات متأخرة غير مسلمة','Devoirs en retard non remis')+': '+overdue+'</p>':'')+
                (assignmentIds.length?'<details class="gs-cl-row" style="margin:.5rem 0"><summary>'+tr('تفاصيل تسليم الواجبات','Détail des remises de devoirs')+'</summary><ul class="gs-cl-list">'+assignmentDetails+'</ul></details>':'')+
                '<div class="gs-cl-head"><button type="button" class="gs-cl-secondary" data-action="student-notes" data-id="'+esc(s.student_id)+'" data-class-id="'+esc(id)+'" data-name="'+esc(s.display_name)+'">'+tr('ملاحظات الأستاذ الخاصة','Notes pédagogiques privées')+'</button><button type="button" class="gs-cl-secondary" data-action="open-support-plan" data-id="'+esc(s.student_id)+'" data-class-id="'+esc(id)+'" data-name="'+esc(s.display_name)+'">'+tr('خطة الدعم الفردية','Plan de soutien individuel')+'</button><button type="button" class="gs-cl-secondary" data-action="student-report" data-id="'+esc(s.student_id)+'" data-class-id="'+esc(id)+'" data-name="'+esc(s.display_name)+'">'+tr('التقرير التربوي','Rapport pédagogique')+'</button></div><div id="gs-cl-notes-'+esc(s.student_id)+'"></div><div id="gs-cl-support-'+esc(s.student_id)+'"></div><div id="gs-cl-report-'+esc(s.student_id)+'"></div></article>';
            }).join('')
          : '<p class="gs-cl-muted">'+tr('لا يوجد تلاميذ في هذا القسم بعد.','Aucun élève dans cette classe.')+'</p>';
        notice(students.length?tr('تم تحميل قائمة التلاميذ بنجاح: '+students.length,'Liste des élèves chargée : '+students.length):tr('تم تحميل القسم، ولا يوجد تلاميذ منضمون إليه بعد.','Classe chargée : aucun élève n’y est encore inscrit.'));
        const rosterSearchStatus=document.getElementById('gs-cl-roster-search-status');
        if(rosterSearchStatus)rosterSearchStatus.textContent=tr('جميع التلاميذ معروضون: '+students.length,'Tous les élèves sont affichés : '+students.length);
      } else if(action==='student-report'){
        const classId=button.dataset.classId,studentId=id;
        const host=document.getElementById('gs-cl-report-'+studentId);
        if(!host)throw new Error(tr('تعذر فتح التقرير التربوي.','Impossible d’ouvrir le rapport pédagogique.'));
        const [notesResult,plansResult,trendResult]=await Promise.all([
          client.from('teacher_student_notes').select('note,note_type,created_at').eq('class_id',classId).eq('student_id',studentId).order('created_at',{ascending:false}).limit(50),
          client.from('teacher_student_support_plans').select('title,status,due_at,created_at').eq('class_id',classId).eq('student_id',studentId).order('created_at',{ascending:false}).limit(20),
          client.rpc('gosvt_teacher_student_assignment_trend',{p_class_id:classId,p_student_id:studentId})
        ]);
        if(notesResult.error)throw notesResult.error;
        if(plansResult.error)throw plansResult.error;
        if(trendResult.error)throw trendResult.error;
        if(!actionSessionIsCurrent(user))return;
        const notes=notesResult.data||[],plans=plansResult.data||[],trend=trendResult.data||[];
        const categories=['understanding','results','attendance','progress','other'];
        const categoryCounts=categories.map(type=>({type,count:notes.filter(n=>(n.note_type||'other')===type).length})).filter(x=>x.count);
        const categoryNames={understanding:tr('صعوبات الفهم','Difficultés de compréhension'),results:tr('ضعف النتائج','Résultats insuffisants'),attendance:tr('المواظبة والمشاركة','Assiduité et participation'),progress:tr('تقدم دراسي','Progrès scolaires'),other:tr('ملاحظات عامة','Notes générales')};
        const planCounts={planned:plans.filter(p=>p.status==='planned').length,in_progress:plans.filter(p=>p.status==='in_progress').length,completed:plans.filter(p=>p.status==='completed').length};
        const statusNames={planned:tr('مخططة','Planifiées'),in_progress:tr('قيد التنفيذ','En cours'),completed:tr('مكتملة','Terminées')};
        const timeline=[
          ...notes.map(n=>({date:n.created_at,title:tr('ملاحظة تربوية','Note pédagogique'),detail:categoryNames[n.note_type||'other']})),
          ...plans.map(p=>({date:p.created_at,title:tr('خطة دعم','Plan de soutien'),detail:(p.title||'')+' · '+(statusNames[p.status]||p.status)}))
        ].filter(x=>x.date).sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,20);
        const trendBars=trend.map(x=>({date:x.submission_date,average:Number(x.average_percentage)||0,count:Number(x.graded_submission_count)||0,best:Number(x.best_percentage)||0}));
        const firstWindow=trendBars.slice(0,Math.min(3,trendBars.length)),lastWindow=trendBars.slice(-Math.min(3,trendBars.length));
        const meanWindow=arr=>arr.length?arr.reduce((sum,x)=>sum+x.average,0)/arr.length:null;
        const earlyAverage=meanWindow(firstWindow),recentAverage=meanWindow(lastWindow);
        const trendDelta=earlyAverage===null||recentAverage===null?null:Number((recentAverage-earlyAverage).toFixed(1));
        const latestPlan=plans.filter(p=>p.created_at).sort((a,b)=>new Date(b.created_at)-new Date(a.created_at))[0];
        const beforePlan=latestPlan?trendBars.filter(x=>new Date(x.date+'T23:59:59')<new Date(latestPlan.created_at)):[],afterPlan=latestPlan?trendBars.filter(x=>new Date(x.date+'T00:00:00')>=new Date(latestPlan.created_at)):[];
        const beforePlanAverage=meanWindow(beforePlan),afterPlanAverage=meanWindow(afterPlan);
        const trendHtml=trendBars.length
          ? '<div class="gs-cl-grid" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));margin:.7rem 0">'+trendBars.map(x=>'<div class="gs-cl-row"><strong>'+x.average.toFixed(1)+'%</strong><div role="img" aria-label="'+tr('متوسط تصحيح الواجبات في هذا القسم','Moyenne des devoirs corrigés dans cette classe')+' '+x.average.toFixed(1)+'%" style="height:9px;background:var(--gs-cl-border,#ddd);border-radius:8px;overflow:hidden"><span style="display:block;width:'+Math.max(0,Math.min(100,x.average))+'%;height:100%;background:var(--gs-cl-accent,#27866b)"></span></div><small class="gs-cl-muted">'+esc(new Date(x.date+'T00:00:00').toLocaleDateString(ar()?'ar-MA':'fr-FR'))+' · '+x.count+' '+tr('واجبات مصححة','devoirs corrigés')+' · '+tr('أفضل','Meilleur')+' '+x.best+'%</small></div>').join('')+'</div>'
          : '<p class="gs-cl-muted">'+tr('لا تتوفر محاولات تدريب مسجلة كافية لعرض التطور بعد.','Pas encore assez de devoirs corrigés pour afficher l’évolution.')+'</p>';
        const supportComparison=latestPlan
          ? '<p>'+tr('آخر خطة دعم: ','Dernier plan de soutien : ')+'<strong>'+esc(latestPlan.title)+'</strong> · '+esc(new Date(latestPlan.created_at).toLocaleDateString(ar()?'ar-MA':'fr-FR'))+'</p>'+
            (beforePlanAverage!==null&&afterPlanAverage!==null?'<p>'+tr('متوسط تصحيح الواجبات قبل الخطة: ','Moyenne des devoirs corrigés avant le plan : ')+beforePlanAverage.toFixed(1)+'% · '+tr('بعد الخطة: ','après le plan : ')+afterPlanAverage.toFixed(1)+'% · '+tr('التغير: ','variation : ')+(afterPlanAverage-beforePlanAverage>0?'+':'')+(afterPlanAverage-beforePlanAverage).toFixed(1)+'%</p>':'<p class="gs-cl-muted">'+tr('نحتاج إلى واجبات مصححة قبل الخطة وبعدها للمقارنة.','Des devoirs corrigés avant et après le plan sont nécessaires pour comparer.')+'</p>')+
            '<small class="gs-cl-muted">'+tr('هذه مقارنة وصفية ولا تثبت أن الخطة وحدها سببت تغير النتائج.','Cette comparaison est descriptive et ne prouve pas que le plan a causé l’évolution des résultats.')+'</small>'
          : '<p class="gs-cl-muted">'+tr('أضف خطة دعم لمقارنة النتائج قبلها وبعدها لاحقاً.','Ajoutez un plan de soutien pour comparer les résultats avant et après ultérieurement.')+'</p>';
        const rosterStudent=(window.__gosvtTeacherRoster||[]).find(x=>x.student_id===studentId);
        const reportSummary=rosterStudent
          ? '<p>'+tr('واجبات هذا القسم المستلمة','Devoirs remis dans cette classe')+': <strong>'+Number(rosterStudent.assignment_submissions||0)+'</strong> · '+tr('الواجبات المصححة','Devoirs corrigés')+': <strong>'+Number(rosterStudent.graded_submissions||0)+'</strong> · '+tr('متوسط النقط المسجلة','Moyenne des notes enregistrées')+': <strong>'+(rosterStudent.average_assignment_percentage==null?'—':esc(rosterStudent.average_assignment_percentage)+'%')+'</strong></p>'
          : '';
        host.innerHTML='<section class="gs-cl-card" style="margin-top:.7rem"><strong>'+tr('التقرير التربوي الفردي: ','Rapport pédagogique individuel : ')+esc(button.dataset.name)+'</strong><p class="gs-cl-muted">'+tr('يعرض هذا التقرير واجبات هذا القسم وتصحيحاتها فقط؛ لا يعرض نتائج التلميذ في أقسام أخرى أو محاولاته الشخصية.','Ce rapport présente uniquement les devoirs et corrections de cette classe ; il ne montre pas les résultats de l’élève dans d’autres classes ni ses quiz personnels.')+'</p>'+reportSummary+'<h4>'+tr('تطور تصحيحات الواجبات في هذا القسم','Évolution des corrections des devoirs de cette classe')+'</h4><p>'+tr('الفترات المعروضة','Périodes affichées')+': '+trendBars.length+' · '+tr('متوسط الفترات الأولى','Moyenne des premières périodes')+': '+(earlyAverage===null?'—':earlyAverage.toFixed(1)+'%')+' · '+tr('متوسط الفترات الأحدث','Moyenne des périodes récentes')+': '+(recentAverage===null?'—':recentAverage.toFixed(1)+'%')+' · '+tr('التغير','Variation')+': '+(trendDelta===null?'—':(trendDelta>0?'+':'')+trendDelta+'%')+'</p>'+trendHtml+'<h4>'+tr('مقارنة تصحيحات الواجبات بخطة الدعم','Comparaison des corrections des devoirs avec le plan de soutien')+'</h4>'+supportComparison+'<h4>'+tr('الملاحظات التربوية','Notes pédagogiques')+'</h4><p>'+tr('عدد الملاحظات المعروضة','Notes consultées')+': '+notes.length+'</p><ul>'+categoryCounts.map(x=>'<li>'+esc(categoryNames[x.type])+': '+x.count+'</li>').join('')+'</ul>'+(notes[0]?'<p class="gs-cl-muted">'+tr('آخر ملاحظة','Dernière note')+' ('+esc(categoryNames[notes[0].note_type||'other'])+') · '+esc(new Date(notes[0].created_at).toLocaleDateString(ar()?'ar-MA':'fr-FR'))+'</p><p>'+esc(notes[0].note)+'</p>':'<p class="gs-cl-muted">'+tr('لا توجد ملاحظات مسجلة.','Aucune note enregistrée.')+'</p>')+'<h4>'+tr('خطط الدعم','Plans de soutien')+'</h4><p>'+tr('مجموع الخطط','Total des plans')+': '+plans.length+'</p><ul>'+Object.keys(planCounts).map(k=>'<li>'+esc(statusNames[k])+': '+planCounts[k]+'</li>').join('')+'</ul>'+(plans[0]?'<p>'+tr('آخر خطة','Dernier plan')+': <strong>'+esc(plans[0].title)+'</strong>'+(plans[0].due_at?' · '+tr('تاريخ المراجعة','Date de révision')+': '+esc(plans[0].due_at):'')+'</p>':'<p class="gs-cl-muted">'+tr('لا توجد خطط دعم بعد.','Aucun plan de soutien pour le moment.')+'</p>')+'<h4>'+tr('السجل الزمني للمتابعة','Historique chronologique du suivi')+'</h4>'+(timeline.length?'<ol>'+timeline.map(x=>'<li style="margin:.45rem 0"><strong>'+esc(x.title)+'</strong> · '+esc(x.detail)+'<br><small class="gs-cl-muted">'+esc(new Date(x.date).toLocaleString(ar()?'ar-MA':'fr-FR'))+'</small></li>').join('')+'</ol>':'<p class="gs-cl-muted">'+tr('لا توجد أحداث مسجلة بعد.','Aucun événement enregistré pour le moment.')+'</p>')+'<small class="gs-cl-muted">'+tr('السجل يجمع الملاحظات وخطط الدعم المسجلة لهذا التلميذ داخل هذا القسم فقط.','L’historique regroupe les notes et plans de soutien de cet élève dans cette classe uniquement.')+'</small><small class="gs-cl-muted">'+tr('التقرير مخصص لمتابعة الأستاذ ولا يظهر للتلميذ.','Rapport réservé au suivi de l’enseignant et non visible par l’élève.')+'</small><p><button type="button" class="gs-cl-secondary" data-action="print-student-report" data-id="'+esc(studentId)+'">'+tr('طباعة التقرير','Imprimer le rapport')+'</button></p></section>';
      } else if(action==='print-student-report'){
        const report=document.getElementById('gs-cl-report-'+id);
        if(!report||!report.querySelector('.gs-cl-card'))throw new Error(tr('افتح التقرير أولاً قبل الطباعة.','Ouvrez d’abord le rapport avant l’impression.'));
        let printStyle=document.getElementById('gs-cl-print-style');
        if(!printStyle){
          printStyle=document.createElement('style');printStyle.id='gs-cl-print-style';
          printStyle.textContent='@media print{body *{visibility:hidden!important}#gs-cl-report-print-target,#gs-cl-report-print-target *{visibility:visible!important}#gs-cl-report-print-target{position:absolute!important;inset:0!important;width:100%!important;margin:0!important;padding:12mm!important;background:#fff!important;color:#111!important;box-shadow:none!important;border:0!important}#gs-cl-report-print-target button{display:none!important}#gs-cl-report-print-target .gs-cl-card{break-inside:avoid}}';
          document.head.appendChild(printStyle);
        }
        document.querySelectorAll('#gs-classroom .gs-cl-report-print-target').forEach(el=>{el.classList.remove('gs-cl-report-print-target');el.removeAttribute('id');});
        report.classList.add('gs-cl-report-print-target');report.id='gs-cl-report-print-target';
        const cleanup=()=>{report.classList.remove('gs-cl-report-print-target');report.removeAttribute('id');window.removeEventListener('afterprint',cleanup);};
        window.addEventListener('afterprint',cleanup);
        window.print();
      } else if(action==='open-support-plan'){
        const classId=button.dataset.classId,studentId=id;
        const host=document.getElementById('gs-cl-support-'+studentId);
        if(!host)throw new Error(tr('تعذر فتح خطة الدعم.','Impossible d’ouvrir le plan de soutien.'));
        const {data:plans,error}=await client.from('teacher_student_support_plans').select('id,title,actions,success_criteria,due_at,status,created_at').eq('class_id',classId).eq('student_id',studentId).order('created_at',{ascending:false}).limit(20);
        if(error)throw error;
        if(!actionSessionIsCurrent(user))return;
        const statusLabel=status=>({planned:tr('مخططة','Planifiée'),in_progress:tr('قيد التنفيذ','En cours'),completed:tr('مكتملة','Terminée')}[status]||status);
        host.innerHTML='<div class="gs-cl-card" style="margin-top:.7rem"><strong>'+tr('خطة الدعم الفردية لـ ','Plan de soutien individuel pour ')+esc(button.dataset.name)+'</strong>'+(plans||[]).map(p=>'<article class="gs-cl-row"><strong>'+esc(p.title)+'</strong><p>'+esc(p.actions)+'</p>'+(p.success_criteria?'<p class="gs-cl-muted">'+tr('مؤشر النجاح: ','Critère de réussite : ')+esc(p.success_criteria)+'</p>':'')+'<small class="gs-cl-muted">'+tr('الحالة: ','Statut : ')+esc(statusLabel(p.status))+(p.due_at?' · '+tr('الأجل: ','Échéance : ')+esc(p.due_at):'')+'</small></article>').join('')+(plans.length?'':'<p class="gs-cl-muted">'+tr('لا توجد خطة دعم بعد.','Aucun plan de soutien pour le moment.')+'</p>')+'<label>'+tr('عنوان الخطة','Titre du plan')+'</label><input data-support-title="'+esc(studentId)+'" maxlength="160" placeholder="'+tr('مثلاً: دعم في فهم الوراثة','Ex. : soutien en génétique')+'"><label>'+tr('الإجراءات التربوية','Actions pédagogiques')+'</label><textarea data-support-actions="'+esc(studentId)+'" maxlength="5000" placeholder="'+tr('حدد الأنشطة والتمارين والمواكبة المقترحة','Décrivez les activités, exercices et l’accompagnement')+'"></textarea><label>'+tr('مؤشر النجاح','Critère de réussite')+'</label><input data-support-criteria="'+esc(studentId)+'" maxlength="500" placeholder="'+tr('كيف سنقيس التحسن؟','Comment mesurer les progrès ?')+'"><label>'+tr('تاريخ المراجعة','Date de révision')+'</label><input type="date" data-support-due="'+esc(studentId)+'"><label>'+tr('الحالة','Statut')+'</label><select data-support-status="'+esc(studentId)+'"><option value="planned">'+tr('مخططة','Planifiée')+'</option><option value="in_progress">'+tr('قيد التنفيذ','En cours')+'</option><option value="completed">'+tr('مكتملة','Terminée')+'</option></select><button type="button" data-action="save-support-plan" data-id="'+esc(studentId)+'" data-class-id="'+esc(classId)+'">'+tr('حفظ خطة الدعم','Enregistrer le plan')+'</button></div>';
      } else if(action==='save-support-plan'){
        const field=attr=>document.querySelector('['+attr+'="'+CSS.escape(id)+'"]');
        const title=field('data-support-title')?.value.trim()||'';
        const actions=field('data-support-actions')?.value.trim()||'';
        const success_criteria=field('data-support-criteria')?.value.trim()||'';
        const due_at=field('data-support-due')?.value||null;
        const status=field('data-support-status')?.value||'planned';
        if(title.length<2||actions.length<3)throw new Error(tr('أدخل عنواناً وإجراءات واضحة للخطة.','Saisissez un titre et des actions précises.'));
        if(!actionSessionIsCurrent(user))return;
        const {error}=await client.from('teacher_student_support_plans').insert({class_id:button.dataset.classId,student_id:id,teacher_id:user.id,title,actions,success_criteria,due_at,status});
        if(error)throw error;
        if(!actionSessionIsCurrent(user))return;
        notice(tr('تم حفظ خطة الدعم الفردية.','Plan de soutien individuel enregistré.'));
        const host=document.getElementById('gs-cl-support-'+id);
        if(host)host.innerHTML='<p class="gs-cl-msg">'+tr('حُفظت الخطة. اضغط على «خطة الدعم الفردية» لعرض السجل المحدث.','Plan enregistré. Cliquez sur « Plan de soutien individuel » pour actualiser le registre.')+'</p>';
      } else if(action==='student-notes'){
        const classId=button.dataset.classId, studentId=id;
        const notesHost=document.getElementById('gs-cl-notes-'+studentId);
        if(!notesHost)throw new Error(tr('تعذر فتح سجل الملاحظات.','Impossible d’ouvrir les notes.'));
        const {data:notes,error}=await client.from('teacher_student_notes').select('id,note,note_type,created_at,teacher_id').eq('class_id',classId).eq('student_id',studentId).order('created_at',{ascending:false}).limit(50);
        if(error)throw error;
        if(!actionSessionIsCurrent(user))return;
        const noteActorProfile=await profileFor(user);
        if(!actionSessionIsCurrent(user))return;
        notesHost.innerHTML='<div class="gs-cl-card" style="margin-top:.7rem"><strong>'+tr('ملاحظات الأستاذ الخاصة بـ ','Notes privées pour ')+esc(button.dataset.name)+'</strong><div class="gs-cl-list">'+(notes||[]).map(n=>{const canManage=profileForNotePermission(n,user,noteActorProfile);return '<article class="gs-cl-row" data-note-card="'+esc(n.id)+'" data-note-type="'+esc(n.note_type||'other')+'"><span class="gs-cl-pill">'+esc(noteTypeLabel(n.note_type))+'</span><p data-note-text="'+esc(n.id)+'">'+esc(n.note)+'</p><small class="gs-cl-muted">'+esc(new Date(n.created_at).toLocaleString(ar()?'ar-MA':'fr-FR'))+'</small>'+(canManage?'<div class="gs-cl-head" style="margin-top:.5rem"><button type="button" class="gs-cl-secondary" data-action="edit-student-note" data-id="'+esc(n.id)+'" data-student-id="'+esc(studentId)+'" data-class-id="'+esc(classId)+'">'+tr('تعديل','Modifier')+'</button><button type="button" class="gs-cl-secondary" data-action="delete-student-note" data-id="'+esc(n.id)+'" data-student-id="'+esc(studentId)+'" data-class-id="'+esc(classId)+'">'+tr('حذف','Supprimer')+'</button></div>':'')+'</article>';}).join('')+(notes.length?'':'<p class="gs-cl-muted">'+tr('لا توجد ملاحظات مسجلة بعد.','Aucune note enregistrée.')+'</p>')+'</div><label>'+tr('تصنيف الملاحظة','Catégorie de la note')+'</label><select data-note-type-for="'+esc(studentId)+'"><option value="understanding">'+tr('صعوبات الفهم','Difficultés de compréhension')+'</option><option value="results">'+tr('ضعف النتائج','Résultats insuffisants')+'</option><option value="attendance">'+tr('المواظبة والمشاركة','Assiduité et participation')+'</option><option value="progress">'+tr('تقدم دراسي','Progrès scolaires')+'</option><option value="other">'+tr('ملاحظة عامة','Note générale')+'</option></select><label>'+tr('إضافة ملاحظة تربوية','Ajouter une note pédagogique')+'</label><textarea data-note-for="'+esc(studentId)+'" maxlength="5000"></textarea><button type="button" data-action="save-student-note" data-id="'+esc(studentId)+'" data-class-id="'+esc(classId)+'">'+tr('حفظ الملاحظة','Enregistrer la note')+'</button></div>';
      } else if(action==='edit-student-note'){
        const card=button.closest('[data-note-card]');
        const text=card&&card.querySelector('[data-note-text]');
        if(!card||!text)throw new Error(tr('تعذر فتح الملاحظة للتعديل.','Impossible de modifier cette note.'));
        card.insertAdjacentHTML('beforeend','<label>'+tr('تصنيف الملاحظة','Catégorie de la note')+'</label><select data-edit-note-type="'+esc(id)+'"><option value="understanding">'+tr('صعوبات الفهم','Difficultés de compréhension')+'</option><option value="results">'+tr('ضعف النتائج','Résultats insuffisants')+'</option><option value="attendance">'+tr('المواظبة والمشاركة','Assiduité et participation')+'</option><option value="progress">'+tr('تقدم دراسي','Progrès scolaires')+'</option><option value="other">'+tr('ملاحظة عامة','Note générale')+'</option></select><label>'+tr('تعديل الملاحظة','Modifier la note')+'</label><textarea data-edit-note="'+esc(id)+'" maxlength="5000">'+esc(text.textContent)+'</textarea><button type="button" data-action="update-student-note" data-id="'+esc(id)+'" data-student-id="'+esc(button.dataset.studentId)+'" data-class-id="'+esc(button.dataset.classId)+'">'+tr('حفظ التعديل','Enregistrer les modifications')+'</button>');
        const typeSelect=card.querySelector('[data-edit-note-type="'+CSS.escape(id)+'"]');
        if(typeSelect)typeSelect.value=card.dataset.noteType||'other';
        button.disabled=true;
      } else if(action==='update-student-note'){
        const field=document.querySelector('[data-edit-note="'+CSS.escape(id)+'"]');
        const typeField=document.querySelector('[data-edit-note-type="'+CSS.escape(id)+'"]');
        const note=field?field.value.trim():'';
        const note_type=typeField?typeField.value:'other';
        if(!note)throw new Error(tr('لا يمكن حفظ ملاحظة فارغة.','La note ne peut pas être vide.'));
        if(!actionSessionIsCurrent(user))return;
        const {error}=await client.from('teacher_student_notes').update({note,note_type}).eq('id',id);
        if(error)throw error;
        if(!actionSessionIsCurrent(user))return;
        notice(tr('تم تحديث الملاحظة.','Note mise à jour.'));
        const card=button.closest('[data-note-card]');
        const text=card&&card.querySelector('[data-note-text]');
        if(text)text.textContent=note;
        if(card){const typeBadge=card.querySelector('.gs-cl-pill');if(typeBadge)typeBadge.textContent=noteTypeLabel(note_type);if(card)card.dataset.noteType=note_type;card.querySelectorAll('label,textarea[data-edit-note],select[data-edit-note-type],button[data-action="update-student-note"]').forEach(el=>el.remove());}
      } else if(action==='delete-student-note'){
        if(!await confirmAction(tr('هل تريد حذف هذه الملاحظة نهائياً؟','Supprimer définitivement cette note ?'),tr('تأكيد الحذف','Confirmation de suppression'),tr('حذف','Supprimer')))return;
        if(!actionSessionIsCurrent(user))return;
        const {error}=await client.from('teacher_student_notes').delete().eq('id',id);
        if(error)throw error;
        if(!actionSessionIsCurrent(user))return;
        notice(tr('تم حذف الملاحظة.','Note supprimée.'));
        const card=button.closest('[data-note-card]');
        if(card)card.remove();
      } else if(action==='save-student-note'){
        const field=document.querySelector('[data-note-for="'+CSS.escape(id)+'"]');
        const note=field?field.value.trim():'';
        const typeField=document.querySelector('[data-note-type-for="'+CSS.escape(id)+'"]');
        const note_type=typeField?typeField.value:'other';
        if(!note)throw new Error(tr('اكتب الملاحظة قبل الحفظ.','Saisissez une note avant l’enregistrement.'));
        if(!actionSessionIsCurrent(user))return;
        const {error}=await client.from('teacher_student_notes').insert({class_id:button.dataset.classId,student_id:id,teacher_id:user.id,note,note_type});
        if(error)throw error;
        if(!actionSessionIsCurrent(user))return;
        notice(tr('تم حفظ الملاحظة الخاصة.','Note privée enregistrée.'));
        const notesHost=document.getElementById('gs-cl-notes-'+id);
        if(notesHost)notesHost.innerHTML='<p class="gs-cl-msg">'+tr('حُفظت الملاحظة. اضغط على «ملاحظات الأستاذ الخاصة» لعرض السجل المحدث.','Note enregistrée. Cliquez sur « Notes pédagogiques privées » pour actualiser le registre.')+'</p>';
      } else if(action==='create-assignment'){
        const class_id=document.getElementById('gs-cl-assignment-class').value;
        const title=document.getElementById('gs-cl-assignment-title').value.trim();
        const instructions=document.getElementById('gs-cl-assignment-instructions').value.trim();
        if(title.length<2)throw new Error(tr('أدخل عنواناً من حرفين على الأقل.','Saisissez un titre d’au moins 2 caractères.'));
        const rawUrl=document.getElementById('gs-cl-assignment-url').value.trim();
        const resource_url=rawUrl?safeHttpUrl(rawUrl):null;
        if(rawUrl&&!resource_url)throw new Error(tr('الرابط يجب أن يبدأ بـ http أو https.','Le lien doit commencer par http ou https.'));
        const rawDue=document.getElementById('gs-cl-assignment-due').value;
        const due_at=rawDue?new Date(rawDue).toISOString():null;
        if(!actionSessionIsCurrent(user))return;
        const {error}=await client.from('teacher_assignments').insert({class_id,created_by:user.id,title,instructions,resource_url,due_at});if(error)throw error;
        if(!actionSessionIsCurrent(user))return;
        notice(tr('تم نشر الواجب.','Devoir publié.'));await refreshPanel();
      } else if(action==='create-announcement'){
        const class_id=document.getElementById('gs-cl-announcement-class').value;
        const title=document.getElementById('gs-cl-announcement-title').value.trim();
        const body=document.getElementById('gs-cl-announcement-body').value.trim();
        if(title.length<2||body.length<1)throw new Error(tr('أدخل عنوان الإعلان ونصه.','Saisissez le titre et le texte de l’annonce.'));
        if(!actionSessionIsCurrent(user))return;
        const {error}=await client.from('teacher_announcements').insert({class_id,created_by:user.id,title,body});if(error)throw error;
        if(!actionSessionIsCurrent(user))return;
        notice(tr('تم نشر الإعلان.','Annonce publiée.'));await refreshPanel();
      } else if(action==='create-session'){
        const class_id=document.getElementById('gs-cl-session-class').value;
        const title=document.getElementById('gs-cl-session-title').value.trim();
        const description=document.getElementById('gs-cl-session-description').value.trim();
        if(title.length<2)throw new Error(tr('أدخل عنوان الحصة.','Saisissez le titre de la séance.'));
        const rawStart=document.getElementById('gs-cl-session-start').value;
        if(!rawStart)throw new Error(tr('حدد تاريخ الحصة ووقتها.','Veuillez choisir la date et l’heure.'));
        const startDate=new Date(rawStart);
        if(!Number.isFinite(startDate.getTime()))throw new Error(tr('تاريخ الحصة غير صالح.','La date de la séance est invalide.'));
        if(startDate.getTime()<Date.now()-60000)throw new Error(tr('اختر موعداً في المستقبل.','Choisissez une date future.'));
        const starts_at=startDate.toISOString();
        const rawUrl=document.getElementById('gs-cl-session-url').value.trim();
        const meeting_url=rawUrl?safeHttpUrl(rawUrl):null;
        if(rawUrl&&!meeting_url)throw new Error(tr('الرابط يجب أن يبدأ بـ http أو https.','Le lien doit commencer par http ou https.'));
        if(!actionSessionIsCurrent(user))return;
        const {error}=await client.from('teacher_review_sessions').insert({class_id,created_by:user.id,title,description,starts_at,meeting_url});if(error)throw error;
        if(!actionSessionIsCurrent(user))return;
        notice(tr('تمت برمجة حصة المراجعة.','Séance programmée.'));await refreshPanel();
      } else if(action==='submit-assignment'){
        const field=document.querySelector('[data-answer-for="'+CSS.escape(id)+'"]');
        const answer=field?field.value.trim():'';
        if(!answer)throw new Error(tr('اكتب إجابتك قبل الإرسال.','Saisissez votre réponse avant l’envoi.'));
        if(!actionSessionIsCurrent(user))return;
        const {error}=await client.from('teacher_assignment_submissions').insert({assignment_id:id,student_id:user.id,answer});if(error)throw error;
        if(!actionSessionIsCurrent(user))return;
        notice(tr('تم إرسال إجابتك إلى الأستاذ.','Votre réponse a été envoyée.'));await refreshPanel();
      } else if(action==='grade-submission'){
        const scoreField=document.querySelector('[data-score-for="'+CSS.escape(id)+'"]');
        const feedbackField=document.querySelector('[data-feedback-for="'+CSS.escape(id)+'"]');
        const rawScore=scoreField?scoreField.value.trim():'';
        const score=rawScore===''?null:Number(rawScore);
        if(score!==null&&(!Number.isFinite(score)||score<0||score>20))throw new Error(tr('النقطة يجب أن تكون بين 0 و20.','La note doit être comprise entre 0 et 20.'));
        const feedback=feedbackField?feedbackField.value.trim():'';
        if(!actionSessionIsCurrent(user))return;
        const {error}=await client.from('teacher_assignment_submissions').update({score,feedback,reviewed_at:new Date().toISOString()}).eq('id',id);if(error)throw error;
        if(!actionSessionIsCurrent(user))return;
        notice(tr('تم حفظ التصحيح.','Correction enregistrée.'));await refreshPanel();
      } else if(action==='export-class-report'){
        if(!lastClassReport)throw new Error(tr('لا يوجد تقرير جاهز للتصدير.','Aucun rapport disponible à exporter.'));
        downloadClassReport(lastClassReport);
      } else if(action==='filter-inbox'){
        const filter=button.dataset.filter;
        if(!['open','answered','all','pinned'].includes(filter))throw new Error(tr('عامل التصفية غير صالح.','Filtre invalide.'));
        inboxFilter=filter;
        await refreshPanel();
      } else if(action==='toggle-pin'){
        const existing=await client.from('teacher_question_pins').select('question_id').eq('teacher_id',user.id).eq('question_id',id).maybeSingle();
        if(existing.error)throw existing.error;
        if(!actionSessionIsCurrent(user))return;
        if(existing.data){
          if(!actionSessionIsCurrent(user))return;
          const {error}=await client.from('teacher_question_pins').delete().eq('teacher_id',user.id).eq('question_id',id);
          if(error)throw error;
          if(!actionSessionIsCurrent(user))return;
        }else{
          if(!actionSessionIsCurrent(user))return;
          const {error}=await client.from('teacher_question_pins').insert({teacher_id:user.id,question_id:id});
          if(error)throw error;
          if(!actionSessionIsCurrent(user))return;
        }
        await refreshPanel();
      } else if(action==='thread'){
        await renderThread(id);
      } else if(action==='reply'){
        const field=document.querySelector('[data-reply-for="'+CSS.escape(id)+'"]');
        const body=field?field.value.trim():'';
        if (!body) throw new Error(tr('اكتب الرد قبل الإرسال.','Saisissez une réponse avant l’envoi.'));
        if (!field.dataset.replyToken || field.dataset.replyBody !== body || field.dataset.replyOwner !== user.id) {
          field.dataset.replyToken = window.crypto && window.crypto.randomUUID
            ? window.crypto.randomUUID() : 'reply_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2);
          field.dataset.replyBody = body;
          field.dataset.replyOwner = user.id;
        }
        if(!actionSessionIsCurrent(user))return;
        const {error}=await client.rpc('gosvt_send_teacher_reply',{
          p_question_id:id, p_body:body, p_client_message_id:field.dataset.replyToken, p_expected_sender_id:user.id
        });
        if(error)throw error;
        if(!actionSessionIsCurrent(user))return;
        await renderThread(id);
        notice(tr('تم إرسال الرد.','Réponse envoyée.'));
      }
    } catch(err){notice(err.message||tr('تعذر تنفيذ العملية.','Action impossible.'),true);}
    finally{busy=false;if(button.isConnected)button.disabled=false;}
  }

  async function refreshPanel(){
    const root=document.getElementById(rootId),panel=root&&root.querySelector('#gs-classroom');
    if(!panel)return;
    panel.remove();
    mountedFor=null;
    mount();
  }
  function applySubmissionFilters(){
    if (submissionPageLoader) void submissionPageLoader(true);
  }
  document.addEventListener('change',e=>{
    if(e.target&&(e.target.id==='gs-cl-submission-assignment'||e.target.id==='gs-cl-submission-status'))applySubmissionFilters();
  });
  function applyRosterFilters(){
    const host=document.getElementById('gs-cl-roster');
    if(!host)return;
    const search=document.getElementById('gs-cl-roster-search');
    const term=String(search&&search.value||'').trim().toLocaleLowerCase();
    const activeFilter=host.querySelector('[data-roster-filter][aria-pressed="true"]');
    const followUpOnly=!!activeFilter&&activeFilter.dataset.rosterFilter==='followup';
    const cards=Array.from(host.querySelectorAll('[data-student-card="true"]'));
    let visible=0;
    cards.forEach(card=>{
      const textMatch=!term||card.textContent.toLocaleLowerCase().includes(term);
      const followUpMatch=!followUpOnly||card.dataset.followUp==='true';
      const match=textMatch&&followUpMatch;
      card.hidden=!match;
      if(match)visible++;
    });
    const status=document.getElementById('gs-cl-roster-search-status');
    if(status)status.textContent=visible===0
      ?(followUpOnly&&!term?tr('لا يوجد تلاميذ ضمن قائمة المتابعة حالياً.','Aucun élève dans la liste de suivi actuellement.'):
        tr('لا توجد نتائج مطابقة. غيّر البحث أو أظهر جميع التلاميذ.','Aucun résultat. Modifiez la recherche ou affichez tous les élèves.'))
      :tr('النتائج المعروضة: '+visible+' من '+cards.length,'Résultats affichés : '+visible+' sur '+cards.length);
  }
  document.addEventListener('input',e=>{
    if(e.target&&e.target.id==='gs-cl-roster-search')applyRosterFilters();
  });
  document.addEventListener('change',e=>{
    if(!e.target||e.target.id!=='gs-cl-roster-sort')return;
    const host=document.getElementById('gs-cl-roster');
    if(!host)return;
    const cards=Array.from(host.querySelectorAll('[data-student-card="true"]'));
    cards.forEach((card,index)=>{
      if(card.dataset.originalOrder===undefined)card.dataset.originalOrder=String(index);
    });
    const mode=e.target.value;
    cards.sort((a,b)=>{
      if(mode==='followup'){
        const priority=Number(b.dataset.followUp==='true')-Number(a.dataset.followUp==='true');
        if(priority)return priority;
      }
      if(mode==='score'){
        const av=a.dataset.studentScore===''?Infinity:Number(a.dataset.studentScore);
        const bv=b.dataset.studentScore===''?Infinity:Number(b.dataset.studentScore);
        if(av!==bv)return av-bv;
      }
      if(mode==='name')return (a.dataset.studentName||'').localeCompare(b.dataset.studentName||'',ar()?'ar':'fr',{sensitivity:'base'});
      return Number(a.dataset.originalOrder||0)-Number(b.dataset.originalOrder||0);
    });
    cards.forEach(card=>host.appendChild(card));
  });
  document.addEventListener('click',e=>{
    const filter=e.target.closest&&e.target.closest('#gs-cl-roster [data-roster-filter]');
    if(!filter)return;
    e.preventDefault();
    const host=document.getElementById('gs-cl-roster');
    if(!host)return;
    host.querySelectorAll('[data-roster-filter]').forEach(button=>button.setAttribute('aria-pressed',button===filter?'true':'false'));
    applyRosterFilters();
  });
  document.addEventListener('click',e=>{
    const button=e.target.closest&&e.target.closest('#gs-classroom [data-action]');
    if(button){e.preventDefault();act(button);}
  });
  document.addEventListener('gosvt:auth-changed',()=>{mountedFor=null;const panel=document.querySelector('#gs-classroom');if(panel)panel.remove();setTimeout(mount,0);});
  const observer=new MutationObserver(()=>mount());
  function start(){const root=document.getElementById(rootId);if(root)observer.observe(root,{childList:true});mount();}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
  window.GoSVTClassroom={refresh:refreshPanel};
})();