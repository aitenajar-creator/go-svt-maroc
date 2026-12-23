const test=require('node:test');
const assert=require('node:assert/strict');
const {source}=require('./helpers.cjs');

test('chat auth changes invalidate the previous session before loading another account',()=>{
  const html=source('chat.html');
  assert.match(html,/sessionEpoch=0/);
  assert.match(html,/async function handleSession\(u\)\{const epoch=\+\+sessionEpoch;user=u\|\|null;threadLoadToken\+\+;await stopChannel\(\)/);
  assert.match(html,/if\(epoch!==sessionEpoch\|\|user\?\.id!==u\.id\)return/);
  assert.match(html,/event==='INITIAL_SESSION'\|\|event==='SIGNED_IN'\|\|event==='SIGNED_OUT'/);
  assert.doesNotMatch(html,/function session\(u\)/);
});

test('chat conversation and group list queries discard results from a stale account session',()=>{
  const html=source('chat.html');
  assert.match(html,/async function loadConversations\(epoch=sessionEpoch\)\{\s*const ownerId=user\?\.id;if\(!ownerId\)return;/);
  assert.match(html,/if\(epoch!==sessionEpoch\|\|user\?\.id!==ownerId\)return;conversations=data\|\|\[\]/);
  assert.match(html,/async function loadGroups\(ensure=false,epoch=sessionEpoch\)\{\s*const ownerId=user\?\.id;if\(!ownerId\)return;/);
  assert.match(html,/if\(epoch!==sessionEpoch\|\|user\?\.id!==ownerId\)return;groups=data\|\|\[\]/);
});

test('chat logout clears prior account content and stops the active realtime channel',()=>{
  const html=source('chat.html');
  assert.match(html,/active=null;activeGroup=null;conversations=\[\];groups=\[\];currentMessageRows=\[\]/);
  assert.match(html,/if\(!u\)\{\$\('login'\)\.classList\.remove\('hidden'\);\$\('messaging'\)\.classList\.add\('hidden'\);renderList\(\);return;/);
  assert.match(html,/await stopChannel\(\);if\(epoch!==sessionEpoch\)return/);
});
