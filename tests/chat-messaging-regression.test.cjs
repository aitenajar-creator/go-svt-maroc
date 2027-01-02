const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.resolve(__dirname,'../chat.html'),'utf8')
 +'<script>'+fs.readFileSync(path.resolve(__dirname,'../chat-inline-1.js'),'utf8')+'</script>'
 +'<script>'+fs.readFileSync(path.resolve(__dirname,'../chat-inline-2.js'),'utf8')+'</script>';

test('messaging composer prevents draft loss while a message or attachment is being sent',()=>{
 assert.match(html,/body\.disabled=!threadOpen\|\|sendingMessage/);
 assert.match(html,/\$\('attach'\)\.disabled=!threadOpen\|\|sendingMessage/);
 assert.match(html,/sendingMessage=true;syncComposerState\(\)/);
 assert.match(html,/sendingMessage=false;[\s\S]{0,90}syncComposerState\(\)/);
});

test('messaging attachment workflow keeps supported office formats and the configured storage limit',()=>{
 for(const extension of ['pdf','doc','docx','xls','xlsx','ppt','pptx','odt','ods','odp','txt','csv','rtf','zip']) {
  assert.match(html,new RegExp(extension+':'));
 }
 assert.match(html,/file\.size>52428800/);
 assert.match(html,/chunkSize:6\*1024\*1024/);
 assert.match(html,/bucketName:'chat-attachments'/);
 assert.match(html,/createSignedUrl\(m\.attachment_path,3600\)/);
});

test('message submission guards account and thread changes and cleans up orphaned uploads',()=>{
 assert.match(html,/const sameSession=\(\)=>sessionEpoch===sendEpoch&&user\?\.id===senderId/);
 assert.match(html,/const sameThread=\(\)=>sameSession\(\)/);
 assert.match(html,/if\(!sameThread\(\)\)throw new Error/);
 assert.match(html,/if\(uploadedPath\)await db\.storage\.from\('chat-attachments'\)\.remove\(\[uploadedPath\]\)/);
});

test('chat page inline application script parses without executing browser actions',()=>{
 const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(match=>match[1]);
 const app=scripts.find(script=>script.includes('let user=null,sessionEpoch=0'));
 assert.ok(app,'main chat application script exists');
 assert.doesNotThrow(()=>new Function(app));
});
