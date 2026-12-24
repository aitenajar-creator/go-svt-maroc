const test=require('node:test');
const assert=require('node:assert/strict');
const {source}=require('./helpers.cjs');

test('chat attachment picker offers office, PDF and common document formats',()=>{
  const html=source('chat.html');
  const input=html.match(/<input id="attachment"[^>]+>/)?.[0]||'';
  for(const ext of ['.pdf','.doc','.docx','.xls','.xlsx','.ppt','.pptx','.odt','.ods','.odp','.txt','.csv','.rtf','.zip'])assert.ok(input.includes(ext),`missing ${ext} from picker`);
});

test('chat upload validates file extensions, normalizes MIME and enforces the 50 MiB Free-plan cap with resumable TUS',()=>{
  const html=source('chat.html');
  for(const ext of ['docx','xlsx','pptx','doc','xls','ppt','pdf','odt','ods','odp','txt','csv','rtf','zip'])assert.ok(html.includes(ext+':'),`missing MIME mapping for ${ext}`);
  assert.match(html,/file\.size>52428800/);
  assert.match(html,/createSignedUrl\(m\.attachment_path,3600\)/,'signed attachment links remain valid long enough to open later');
  assert.doesNotMatch(html,/createSignedUrl\(m\.attachment_path,120\)/,'avoid two-minute attachment link expiry');
  assert.match(html,/contentType:uploadMime/);
  assert.match(html,/attachment_mime:uploadMime/);
  assert.match(html,/tus-js-client@4\.3\.1\/dist\/tus\.min\.js/);
  assert.match(html,/new window\.tus\.Upload/);
  assert.match(html,/chunkSize:6\*1024\*1024/);
  assert.match(html,/upload\.findPreviousUploads\(\)/);
  assert.match(html,/item\.metadata\?\.bucketName==='chat-attachments'/);
  assert.match(html,/oldPath\.startsWith\(expectedPrefix\)/);
  assert.match(html,/uploadedPath=resumable\.metadata\.objectName/);
  assert.match(html,/جار رفع المرفق/);
  assert.match(html,/file\.type!=='application\/octet-stream'/);
});

test('chat document attachment migration updates only an existing private bucket and keeps the 50 MiB cap',()=>{
  const sql=source('supabase/migrations/20261224010000_chat_document_attachment_types.sql');
  for(const mime of ['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/vnd.oasis.opendocument.text','text/csv'])assert.ok(sql.includes(mime),`missing ${mime}`);
  assert.match(sql,/where id = 'chat-attachments'[\s\S]*?and public = false/);
  assert.match(sql,/get diagnostics updated_rows = row_count/);
  assert.match(sql,/if updated_rows <> 1 then[\s\S]*?raise exception/);
  assert.match(sql,/file_size_limit = 52428800/);
  assert.match(sql,/alter table public\.chat_messages[\s\S]*?chat_messages_attachment_consistency/);
  assert.match(sql,/alter table public\.chat_group_messages[\s\S]*?chat_group_messages_attachment_consistency/);
  assert.equal((sql.match(/attachment_mime is not null/g)||[]).length,2,'both individual and group attachments must require a MIME type');
  assert.equal((sql.match(/attachment_size is not null/g)||[]).length,2,'both individual and group attachments must require a file size');
  assert.match(sql,/attachment_size between 1 and 52428800/);
  assert.match(sql,/attachment_path like \('groups\/'/);
});
