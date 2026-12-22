const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');

test('push subscription storage is private and scoped to its owner',()=>{
 const sql=read('supabase/migrations/20261222000200_web_push_delivery.sql');
 assert.match(sql,/create table if not exists public\.push_subscriptions/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/with check \(user_id = \(select auth\.uid\(\)\)\)/);
 assert.match(sql,/using \(user_id = \(select auth\.uid\(\)\)\)/);
 assert.match(sql,/revoke all on public\.push_subscriptions from anon, authenticated/);
});

test('notification inserts dispatch push through vaulted server credentials without blocking in-app notices',()=>{
 const sql=read('supabase/migrations/20261222000200_web_push_delivery.sql');
 for(const key of ['gosvt_push_function_url','gosvt_push_service_role_key','gosvt_push_webhook_secret'])assert.ok(sql.includes(key),key);
 assert.match(sql,/after insert on public\.user_notifications/);
 assert.match(sql,/net\.http_post/);
 assert.match(sql,/Missing deployment secrets must not block in-app notification creation/);
 assert.match(sql,/revoke all on function private\.gosvt_dispatch_user_notification_push\(\) from public, anon, authenticated/);
});

test('public key endpoint never returns the private VAPID key',()=>{
 const source=read('supabase/functions/push-public-key/index.ts');
 assert.match(source,/VAPID_PUBLIC_KEY/);
 assert.doesNotMatch(source,/VAPID_PRIVATE_KEY/);
});

test('push sender authenticates database webhook and removes expired endpoints',()=>{
 const source=read('supabase/functions/send-push-notification/index.ts');
 assert.match(source,/x-gosvt-push-secret/);
 assert.match(source,/GOSVT_PUSH_WEBHOOK_SECRET/);
 assert.match(source,/VAPID_PRIVATE_KEY/);
 assert.match(source,/statusCode === 404 \|\| statusCode === 410/);
 assert.match(source,/targetUrl/);
 assert.match(source,/admin\.from\([\"']push_subscriptions[\"']\)/);
});

test('push delivery migration is registered after homework notification migration',()=>{
 const manifest=JSON.parse(read('supabase/project-manifest.json'));
 const migrations=manifest.projects.main.migrations;
 assert.ok(migrations.indexOf('20261222000200_web_push_delivery.sql')>migrations.indexOf('20261222000100_school_homework_notifications.sql'));
});
