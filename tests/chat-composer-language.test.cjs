const test=require('node:test');
const assert=require('node:assert/strict');
const {source}=require('./helpers.cjs');

test('chat composer submits through one form path and Enter uses the same path',()=>{
  const html=source('chat.html');
  assert.match(html,/<form id="message-form" class="composer">/);
  assert.match(html,/<button id="send" class="send" type="submit"/);
  assert.match(html,/\$\('message-form'\)\.addEventListener\('submit',e=>\{e\.preventDefault\(\);sendMessage\(\);\}\)/);
  assert.match(html,/\$\('message-form'\)\.requestSubmit\(\$\('send'\)\)/);
  assert.doesNotMatch(html,/\$\('send'\)\.addEventListener\('click',sendMessage\)/);
});

test('chat sends are bound to the initiating account and conversation',()=>{
  const html=source('chat.html');
  assert.match(html,/const conversationId=active\?\.id\|\|null,groupId=activeGroup\?\.id\|\|null,senderId=user\?\.id,sendEpoch=sessionEpoch/);
  assert.match(html,/const sameSession=\(\)=>sessionEpoch===sendEpoch&&user\?\.id===senderId/);
  assert.match(html,/if\(!sameThread\(\)\)throw new Error\('تغيرت المحادثة قبل اكتمال الإرسال/);
  assert.match(html,/conversation_id:conversationId,sender_id:senderId/);
  assert.match(html,/group_id:groupId,sender_id:senderId/);
});

test('chat translations never rewrite user-authored message bodies or participant names',()=>{
  const html=source('chat.html');
  assert.ok(html.includes("'<span data-no-translate>'+esc(m.body||'')+'</span>'"));
  assert.match(html,/data-no-translate style="display:block/);
  assert.match(html,/toLocaleString\(locale/);
  assert.match(html,/toLocaleTimeString\(locale/);
});

test('chat frame loads the shared language system and refreshes its cache key',()=>{
  const html=source('chat.html');
  assert.match(html,/language-system\.js\?v=20261224-unified-language-v1/);
  const mobile=source('mobile-app.html');
  assert.match(mobile,/chat\.html\?embedded=1&v=20261224-chat-composer-i18n-v1/);
  assert.match(mobile,/chat\.html\?v=20261224-chat-composer-i18n-v1/);
});
