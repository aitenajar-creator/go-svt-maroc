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

test('send guard recognizes the active direct conversation when no group is selected',()=>{
  const html=source('chat.html');
  const match=html.match(/const sameThread=\(\)=>([^;]+);/);
  assert.ok(match,'sendMessage must define a thread identity guard');
  const sameThread=new Function('sameSession','active','activeGroup','conversationId','groupId','return ('+match[1]+');');
  assert.equal(sameThread(()=>true,{id:'conversation-1'},null,'conversation-1',null),true);
  assert.equal(sameThread(()=>true,{id:'conversation-2'},null,'conversation-1',null),false);
});

test('send guard recognizes the active class group when no direct conversation is selected',()=>{
  const html=source('chat.html');
  const match=html.match(/const sameThread=\(\)=>([^;]+);/);
  assert.ok(match,'sendMessage must define a thread identity guard');
  const sameThread=new Function('sameSession','active','activeGroup','conversationId','groupId','return ('+match[1]+');');
  assert.equal(sameThread(()=>true,null,{id:'group-1'},null,'group-1'),true);
  assert.equal(sameThread(()=>true,null,{id:'group-2'},null,'group-1'),false);
});

test('mobile app iframe and standalone chat link request the repaired chat asset version',()=>{
  const html=source('mobile-app.html');
  assert.match(html,/\/chat\.html\?embedded=1&v=20261224-chat-thread-guard-v2/);
  assert.match(html,/\/chat\.html\?v=20261224-chat-thread-guard-v2/);
});



test('WhatsApp-style composer exposes attachment preview and removes selected files',()=>{
  const html=source('chat.html');
  assert.match(html,/<div id="attachment-preview" class="attachment-preview" hidden aria-live="polite"><\\/div>/);
  assert.match(html,/function syncComposerState\\(\\)[\\s\\S]*?preview\\.innerHTML=.*remove-attachment/);
  assert.match(html,/attachment-preview'\\)\\.addEventListener\\('click',[\\s\\S]*?\\$\\('attachment'\\)\\.value=''/);
  assert.match(html,/\\$\\('attach'\\)\\.addEventListener\\('click',\\(\\)=>\\$\\('attachment'\\)\\.click\\(\\)\\)/);
});

test('WhatsApp-style send control activates only for a selected thread with text or an attachment',()=>{
  const html=source('chat.html');
  assert.match(html,/const threadOpen=!!\\(active\\|\\|activeGroup\\)/);
  assert.match(html,/\\$\\('send'\\)\\.disabled=!threadOpen\\|\\|\\(!body\\.value\\.trim\\(\\)&&!file\\)\\|\\|sendingMessage/);
  assert.match(html,/body\\.placeholder=threadOpen\\?'اكتب رسالة مدرسية\\.\\.\\.':'اختر محادثة لبدء المراسلة\\.\\.\\.'/);
  assert.match(html,/\\$\\('message-body'\\)\\.addEventListener\\('input',\\(\\)=>\\{handleComposerTyping\\(\\);syncComposerState\\(\\);\\}\\)/);
});
