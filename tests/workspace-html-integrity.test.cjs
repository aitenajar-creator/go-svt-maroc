const test=require('node:test');
const assert=require('node:assert/strict');
const {source}=require('./helpers.cjs');

test('workspace pages expose one shared skip link with a focusable main region',()=>{
  for(const [page,target] of [['teacher-school.html','ts-main-content'],['school-admin.html','school-main'],['school-student.html','ss-main-content']]){
    const html=source(page);
    assert.equal((html.match(/<a\b[^>]*class=["'][^"']*\bskip-link\b/gi)||[]).length,1,page+' must expose a single skip link');
    assert.match(html,new RegExp('<a class="a11y-skip-link" href="#'+target+'"'));
    assert.equal(html.includes('sw-skip-link')||html.includes('ops-skip-link'),false,page+' must not duplicate the shared accessibility link');
  }
  assert.match(source('admin.html'),/<main id="main-content" class="admin-shell" tabindex="-1">/);
});

test('virtual school direction heading uses well-formed inline SVG',()=>{
  const html=source('school-direction.html');
  const icon=html.match(/<span class="heading-icon">([\s\S]*?)<\/span>/)?.[1]||'';
  assert.ok(icon.includes('stroke-linecap="round"/></svg>'),'every path must close before the SVG closes');
  assert.equal(icon.includes('round"</svg>'),false);
});

test('teacher community invite action is bound by one script only',()=>{
  const html=source('teacher-community.html');
  const js=source('teacher-community.js');
  assert.equal(html.includes('inviteButton.addEventListener'),false,'inline duplicate invite handler must be removed');
  assert.equal((js.match(/tc-invite-friends'\)\.addEventListener\('click',\s*inviteFriends\)/g)||[]).length,1);
});
