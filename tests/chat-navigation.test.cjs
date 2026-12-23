const test=require('node:test');
const assert=require('node:assert/strict');
const {source}=require('./helpers.cjs');

test('school chat provides a return path from contact discovery to the conversation inbox',()=>{
  const html=source('chat.html');
  assert.match(html,/id="back-to-conversations"/);
  assert.match(html,/let user=null,[^;]*contactsMode=false,availableContacts=\[\]/);
  assert.match(html,/function renderContacts\(\)/);
  assert.match(html,/if\(contactsMode\)\{renderContacts\(\);return;\}/);
  assert.match(html,/contactsMode=false;searchTerm='';\$\('conversation-search'\)\.value='';renderList\(\)/);
  assert.match(html,/availableContacts=unique\.map/);
});

test('school chat exposes an explicit sign-out action and resets contact discovery on account changes',()=>{
  const html=source('chat.html');
  assert.match(html,/id="sign-out"/);
  assert.match(html,/db\.auth\.signOut\(\)/);
  assert.match(html,/availableContacts=\[\];contactsMode=false/);
  assert.match(html,/async function handleSession\(u\).*?await stopChannel\(\)/s);
});

test('contact discovery is filtered locally and rendered with escaped profile data',()=>{
  const html=source('chat.html');
  assert.match(html,/availableContacts\.filter\(x=>\(x\.name\+' '\+x\.kind\)\.toLocaleLowerCase\(\)\.includes\(searchTerm\)\)/);
  assert.match(html,/esc\(x\.name\)/);
  assert.match(html,/esc\(x\.id\)/);
  assert.match(html,/esc\(x\.school\)/);
});
