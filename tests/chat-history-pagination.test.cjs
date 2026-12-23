const test=require('node:test');
const assert=require('node:assert/strict');
const {source}=require('./helpers.cjs');

test('direct and class chats load the newest page first with deterministic tie-breaking',()=>{
 const html=source('chat.html');
 assert.match(html,/from\('chat_messages'\).*?order\('created_at',\{ascending:false\}\)\.order\('id',\{ascending:false\}\)\.limit\(100\)/s);
 assert.match(html,/from\('chat_group_messages'\).*?order\('created_at',\{ascending:false\}\)\.order\('id',\{ascending:false\}\)\.limit\(100\)/s);
 assert.match(html,/hasOlderMessages=\(data\|\|\[\]\)\.length===100/);
 assert.match(html,/const rows=\(data\|\|\[\]\)\.reverse\(\)/);
});

test('older history uses a stable compound cursor, deduplicates records and preserves scroll position',()=>{
 const html=source('chat.html');
 assert.match(html,/async function loadOlderMessages\(\)/);
 assert.match(html,/\.or\('created_at\.lt\.'\+oldest\.created_at\+',and\(created_at\.eq\.'\+oldest\.created_at\+',id\.lt\.'\+oldest\.id\+'\)'\)/);
 assert.match(html,/const unique=\[\.\.\.new Map\(combined\.map\(m=>\[m\.id,m\]\)\)\.values\(\)\]/);
 assert.match(html,/renderMessages\(unique,mergedReadIds,token,true\)/);
 assert.match(html,/if\(preserveScroll\)el\.scrollTop=el\.scrollHeight-oldHeight\+oldTop/);
 assert.match(html,/id="load-older-messages"/);
});

test('history pagination resets on thread changes and sessions and supports direct/group read receipts',()=>{
 const html=source('chat.html');
 assert.match(html,/hasOlderMessages=false;loadingOlderMessages=false;currentReadIds=new Set\(\);messageSearch=''/);
 assert.match(html,/activeGroup\?'chat_group_message_reads':'chat_message_reads'/);
 assert.match(html,/\.upsert\(incoming,\{onConflict:'message_id,user_id',ignoreDuplicates:true\}\)/);
 assert.match(html,/loadOlderMessages\(\)/);
});
