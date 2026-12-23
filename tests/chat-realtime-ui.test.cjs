const test=require('node:test');
const assert=require('node:assert/strict');
const {source}=require('./helpers.cjs');

test('chat realtime only broadcasts typing after subscription',()=>{
  const html=source('chat.html');
  assert.match(html,/let user=null,[^;]*channelSubscribed=false/);
  assert.match(html,/function sendTypingState\(typing\)\{if\(!channel\|\|!channelSubscribed\|\|!user\)return;/);
  assert.equal((html.match(/channelSubscribed=s==='SUBSCRIBED'/g)||[]).length,2);
});

test('switching direct and group conversations removes the previous realtime channel first',()=>{
  const html=source('chat.html');
  assert.match(html,/async function openConversation\(id\)\{const c=conversations\.find\(x=>x\.id===id\);if\(!c\)return;const token=\+\+threadLoadToken;await stopChannel\(\);/);
  assert.match(html,/async function openGroup\(id\)\{\s*const g=groups\.find\(x=>x\.id===id\);if\(!g\)return;const token=\+\+threadLoadToken;await stopChannel\(\);/);
  assert.match(html,/async function stopChannel\(\)\{[^}]*channelSubscribed=false/);
});

test('remote typing indicator automatically expires and restores the active thread label',()=>{
  const html=source('chat.html');
  assert.match(html,/function baseThreadSubtitle\(\)/);
  assert.match(html,/function showTyping\(payload\)/);
  assert.match(html,/remoteTypingTimer=setTimeout\(\(\)=>\{remoteTyping=false;\$\('thread-subtitle'\)\.textContent=baseThreadSubtitle\(\);remoteTypingTimer=null;\},4500\)/);
});

test('typing events are wired to the composer and both conversation channel types',()=>{
  const html=source('chat.html');
  assert.match(html,/\$\('message-body'\)\.addEventListener\('input',handleComposerTyping\)/);
  assert.match(html,/\.on\('broadcast',\{event:'typing'\},showTyping\)/);
  assert.equal((html.match(/\.on\('broadcast',\{event:'typing'\},showTyping\)/g)||[]).length,2);
});

test('stale direct-message loads cannot overwrite a newly selected conversation',()=>{
  const html=source('chat.html');
  assert.match(html,/threadLoadToken=0/);
  assert.match(html,/async function openConversation\(id\)\{const c=conversations\.find\(x=>x\.id===id\);if\(!c\)return;const token=\+\+threadLoadToken;await stopChannel\(\);/);
  assert.match(html,/async function loadMessages\(token=threadLoadToken\).*?active\?\.id!==conversationId/s);
  assert.match(html,/renderMessages\(rows,readIds,token\)/);
});

test('stale class-group loads cannot overwrite a newly selected thread',()=>{
  const html=source('chat.html');
  assert.match(html,/async function openGroup\(id\)\{\s*const g=groups\.find\(x=>x\.id===id\);if\(!g\)return;const token=\+\+threadLoadToken;await stopChannel\(\);/);
  assert.match(html,/async function loadGroupMessages\(token=threadLoadToken\).*?activeGroup\?\.id!==groupId/s);
});


test('chat session changes close realtime channels and clear account-scoped UI state',()=>{
  const html=source('chat.html');
  assert.match(html,/async function session\(u\)\{const generation=\+\+sessionGeneration;await stopChannel\(\);/);
  assert.match(html,/threadLoadToken\+\+;user=u\|\|null;active=null;activeGroup=null;conversations=\[\];groups=\[\];currentMessageRows=\[\]/);
  assert.match(html,/if\(!u\)\{\$\('login'\)\.classList\.remove\('hidden'\);\$\('messaging'\)\.classList\.add\('hidden'\);return;\}/);
  assert.match(html,/db\.auth\.onAuthStateChange\(\(event,nextSession\)=>\{if\(event==='SIGNED_OUT'\)\{void session\(null\)/);
});

test('chat conversation queries are bound to the authenticated owner and stale session results are discarded',()=>{
  const html=source('chat.html');
  assert.match(html,/async function loadConversations\(\)\{\s*const ownerId=user\?\.id;if\(!ownerId\)return;/);
  assert.match(html,/if\(user\?\.id!==ownerId\)return;conversations=data\|\|\[\]/);
  assert.match(html,/async function loadGroups\(ensure=false\)\{\s*const ownerId=user\?\.id;if\(!ownerId\)return;/);
  assert.match(html,/if\(generation!==sessionGeneration\|\|user\?\.id!==u\.id\)return/);
});
