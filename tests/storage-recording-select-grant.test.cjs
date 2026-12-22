const test=require('node:test');
const assert=require('node:assert/strict');
const {source}=require('./helpers.cjs');

test('professional training storage permission fix is registered and narrowly scoped',()=>{
 const migrationPath='supabase/migrations/20261222001500_storage_recording_policy_select_grant.sql';
 const sql=source(migrationPath);
 const manifest=JSON.parse(source('supabase/project-manifest.json'));
 const migrations=manifest.projects.main.migrations;
 const previous=migrations.indexOf('20261222001400_school_class_management_operations.sql');
 const current=migrations.indexOf('20261222001500_storage_recording_policy_select_grant.sql');

 assert.ok(previous>=0 && current>previous,'storage grant migration must follow school class operations');
 assert.match(sql,/grant select on table public\\.live_session_recordings to authenticated;/i);
 assert.doesNotMatch(sql,/\\bto\\s+(public|anon)\\b/i);
 assert.doesNotMatch(sql,/alter table public\\.live_session_recordings\\s+disable row level security/i);
 assert.doesNotMatch(sql,/create policy|drop policy|alter policy/i);
});
