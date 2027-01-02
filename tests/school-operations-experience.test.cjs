const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=file=>{let text=fs.readFileSync(path.join(root,file),'utf8');if(file==='chat.html')text+='\n<script>'+fs.readFileSync(path.join(root,'chat-inline-1.js'),'utf8')+'</script><script>'+fs.readFileSync(path.join(root,'chat-inline-2.js'),'utf8')+'</script>';return text;};

test('school administration, teacher workspace and messaging share one responsive operations design',()=>{
 const css=read('school-operations-experience.css');
 const admin=read('school-admin.html');
 const teacher=read('teacher-school.html');
 const chat=read('chat.html');
 for(const html of [admin,teacher,chat])assert.match(html,/school-operations-experience\.css\?v=20261224-v1/);
 assert.match(admin,/school-main/);
 assert.match(admin,/ops-workspace-nav/);
 assert.match(admin,/href="#member-directory"/);
 assert.match(admin,/assets\/brand\/microscope-generated\.jpg/);
 assert.match(admin,/href="\/chat\.html">المراسلات المدرسية/);
 assert.match(teacher,/assets\/brand\/microscope-generated\.jpg/);
 assert.match(teacher,/href="\/chat\.html"/);
 assert.match(chat,/class="brand chat-brand"/);
 assert.match(chat,/assets\/brand\/microscope-generated\.jpg/);
 assert.match(css,/\.ops-skip-link:focus/);
 assert.match(css,/focus-visible/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(css,/\.ts-side-nav/);
 assert.doesNotMatch(css,/:where\([^)]*\.ts-header[^)]*\)\{position:relative/);
 assert.match(css,/\.chat-app \.layout/);
 assert.match(css,/grid-template-columns:minmax\(290px,360px\) minmax\(0,1fr\)/);
});

test('operations design changes remain presentational and do not replace existing data workflows',()=>{
 const teacher=read('teacher-school.js');
 const admin=read('school-admin.js');
 const chat=read('chat.html');
 assert.match(teacher,/school_attendance_records/);
 assert.match(teacher,/school_assessments/);
 assert.match(teacher,/school_homework/);
 assert.match(admin,/gosvt_school_admin_list_members/);
 assert.match(admin,/gosvt_school_admin/);
 assert.match(chat,/postgres_changes/);
 assert.match(chat,/sendMessage\(\)/);
 assert.match(chat,/handleSession\(/);
 assert.match(chat,/if\(new URLSearchParams\(location\.search\)\.has\('embedded'\)\)/);
});
