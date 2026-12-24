const {test,expect}=require('@playwright/test');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');

function installChatFixture(){
 const self='00000000-0000-4000-8000-000000000001';
 const peer='00000000-0000-4000-8000-000000000002';
 const conversation='10000000-0000-4000-8000-000000000001';
 const state=window.__chatFixture={
  self,peer,conversation,
  tables:{
   profiles:[{id:peer,display_name:'أستاذ الاختبار'},{id:self,display_name:'تلميذ الاختبار'}],
   chat_conversations:[{id:conversation,school_id:'school-a',participant_one:self,participant_two:peer,created_at:'2026-12-24T10:00:00.000Z',updated_at:'2026-12-24T10:00:00.000Z'}],
   chat_messages:[{id:'message-initial',conversation_id:conversation,sender_id:peer,body:'مرحباً، هذه رسالة اختبار.',created_at:'2026-12-24T10:01:00.000Z'}],
   chat_message_reads:[],chat_group_conversations:[],chat_group_messages:[],chat_group_message_reads:[],
   school_memberships:[],school_teacher_assignments:[],school_class_members:[],school_guardian_students:[],school_classes:[]
  },
  sent:[],
  listeners:[]
 };
 const clone=x=>x==null?x:JSON.parse(JSON.stringify(x));
 class Query{
  constructor(table){this.table=table;this.filters=[];this.mutation=null;this.payload=null;this.singleResult=false;}
  select(){return this;}
  eq(k,v){this.filters.push(r=>r[k]===v);return this;}
  neq(k,v){this.filters.push(r=>r[k]!==v);return this;}
  in(k,values){this.filters.push(r=>values.includes(r[k]));return this;}
  not(k,op,v){this.filters.push(r=>op==='is'&&v===null?r[k]!=null:true);return this;}
  or(){return this;}
  order(){return this;}
  limit(n){this.max=n;return this;}
  range(a,b){this.bounds=[a,b];return this;}
  insert(value){this.mutation='insert';this.payload=value;return this;}
  upsert(value){this.mutation='upsert';this.payload=value;return this;}
  update(value){this.mutation='update';this.payload=value;return this;}
  delete(){this.mutation='delete';return this;}
  result(single=false){
   const rows=state.tables[this.table]||(state.tables[this.table]=[]);
   if(this.mutation==='insert'){
    const values=Array.isArray(this.payload)?this.payload:[this.payload];
    const added=values.map((v,i)=>({...clone(v),id:v.id||'sent-'+(state.sent.length+i+1),created_at:v.created_at||new Date().toISOString()}));
    rows.push(...added);
    if(this.table==='chat_messages')state.sent.push(...added);
    return {data:single?clone(added[0]):clone(added),error:null};
   }
   if(this.mutation==='upsert'){
    const values=Array.isArray(this.payload)?this.payload:[this.payload];
    for(const v of values){const key=v.message_id||v.id;const old=rows.find(x=>(x.message_id||x.id)===key);if(!old)rows.push(clone(v));}
    return {data:clone(values),error:null};
   }
   let found=rows.filter(r=>this.filters.every(fn=>fn(r)));
   if(this.bounds)found=found.slice(this.bounds[0],this.bounds[1]+1);
   if(this.max!=null)found=found.slice(0,this.max);
   return {data:clone(single?found[0]||null:found),error:null};
  }
  single(){return Promise.resolve(this.result(true));}
  maybeSingle(){return Promise.resolve(this.result(true));}
  then(resolve,reject){return Promise.resolve(this.result(false)).then(resolve,reject);}
 }
 const user={id:self,email:'student@fixture.invalid',user_metadata:{display_name:'تلميذ الاختبار'}};
 const client={
  auth:{
   onAuthStateChange(fn){state.listeners.push(fn);queueMicrotask(()=>fn('INITIAL_SESSION',{user}));return {data:{subscription:{unsubscribe(){}}}};},
   getSession:async()=>({data:{session:{user}},error:null}),
   getUser:async()=>({data:{user},error:null}),
   signOut:async()=>({error:null})
  },
  from(table){return new Query(table);},
  channel(){const ch={on(){return ch;},subscribe(fn){if(fn)fn('SUBSCRIBED');return ch;},send:async()=> 'ok'};return ch;},
  removeChannel:async()=> 'ok',
  realtime:{setAuth:async()=>{}},
  storage:{from:()=>({createSignedUrl:async()=>({data:{signedUrl:'https://fixture.invalid/attachment'},error:null}),remove:async()=>({data:[],error:null})})},
  rpc:async()=>({data:[],error:null})
 };
 window.GoSVTRuntimeConfig={supabaseUrl:'https://fixture.invalid',supabasePublishableKey:'fixture-public-key'};
 window.supabase={createClient:()=>client};
}

async function prepareChat(page){
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!=='http://127.0.0.1:8765'){
   if(url.hostname==='cdn.jsdelivr.net'&&url.pathname.includes('supabase-js'))return route.fulfill({contentType:'application/javascript',body:''});
   return route.abort();
  }
  if(url.pathname==='/supabase-config.js')return route.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(root,'supabase-config.js'),'utf8')});
  return route.continue();
 });
 await page.addInitScript({content:'('+installChatFixture.toString()+')();'});
}

test('chat browser flow opens a real thread, renders history and sends a message through the composer',async({page})=>{
 await prepareChat(page);
 await page.setViewportSize({width:390,height:844});
 await page.goto('/chat.html');
 await expect(page.locator('#messaging')).toBeVisible();
 await expect(page.locator('#conversation-list')).toContainText('أستاذ الاختبار');
 await page.locator('#conversation-list [data-id]').click();
 await expect(page.locator('#thread-title')).toHaveText('أستاذ الاختبار');
 await expect(page.locator('#messages')).toContainText('مرحباً، هذه رسالة اختبار.');
 await expect(page.locator('#message-body')).toBeEnabled();
 await page.locator('#message-body').fill('رسالة جديدة من اختبار المتصفح');
 await expect(page.locator('#send')).toBeEnabled();
 await page.locator('#message-body').press('Enter');
 await expect(page.locator('#messages')).toContainText('رسالة جديدة من اختبار المتصفح');
 await expect(page.locator('#message-body')).toHaveValue('');
 await expect.poll(()=>page.evaluate(()=>window.__chatFixture.sent.length)).toBe(1);
 await expect(page.locator('#messages .bubble.mine')).toContainText('رسالة جديدة من اختبار المتصفح');
});


test('mobile chat navigation returns to the conversation list and restores the active thread',async({page})=>{
 await prepareChat(page);
 await page.setViewportSize({width:390,height:844});
 await page.goto('/chat.html');
 await expect(page.locator('#messaging')).toBeVisible();
 await page.locator('#conversation-list [data-id]').click();
 await expect(page.locator('#thread-title')).toHaveText('أستاذ الاختبار');
 await expect(page.locator('#messaging')).toHaveClass(/mobile-thread-open/);
 await expect(page.locator('.thread-panel')).toBeVisible();
 await page.locator('#back-to-chats').click();
 await expect(page.locator('#messaging')).not.toHaveClass(/mobile-thread-open/);
 await expect(page.locator('.list-panel')).toBeVisible();
 await page.locator('#conversation-list [data-id]').click();
 await expect(page.locator('#thread-title')).toHaveText('أستاذ الاختبار');
 await expect(page.locator('#message-body')).toBeEnabled();
});

test('conversation search filters the visible list without changing the active account session',async({page})=>{
 await prepareChat(page);
 await page.setViewportSize({width:390,height:844});
 await page.goto('/chat.html');
 await expect(page.locator('#conversation-list')).toContainText('أستاذ الاختبار');
 await page.locator('#conversation-search').fill('اسم غير موجود');
 await expect(page.locator('#conversation-list')).toContainText('لا توجد محادثات');
 await page.locator('#conversation-search').fill('أستاذ الاختبار');
 await expect(page.locator('#conversation-list')).toContainText('أستاذ الاختبار');
 await expect(page.locator('#messaging')).toBeVisible();
});
