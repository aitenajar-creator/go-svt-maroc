const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const file=path.join(__dirname,'..','content','assessment-review','2bac-svt-assessments-v1.json');
const pack=JSON.parse(fs.readFileSync(file,'utf8'));

test('2BACSVT review package remains unpublished and targets only its intended track',()=>{
 assert.equal(pack.schema_version,1);
 assert.equal(pack.status,'review_draft_not_published');
 assert.equal(pack.target.study_level,'2BAC');
 assert.deepEqual(pack.target.study_tracks,['2BACSVT']);
 assert.equal(pack.assessments.length,3);
 for(const assessment of pack.assessments){
  assert.equal(assessment.study_level,'2BAC');
  assert.deepEqual(assessment.study_tracks,['2BACSVT']);
  assert.ok(Number.isInteger(assessment.duration_minutes));
  assert.ok(assessment.duration_minutes>=5&&assessment.duration_minutes<=180);
 }
});

test('all reviewed assessments have complete questions and valid zero-based answer indices',()=>{
 let count=0;
 for(const assessment of pack.assessments){
  assert.ok(assessment.questions.length>=3);
  for(const [index,q] of assessment.questions.entries()){
   count++;
   assert.ok(q.prompt.trim().length>=5,assessment.title+' Q'+(index+1)+': prompt');
   assert.ok(q.explanation.trim().length>=5,assessment.title+' Q'+(index+1)+': explanation');
   assert.ok(q.options.length>=2&&q.options.length<=6,assessment.title+' Q'+(index+1)+': options');
   assert.ok(q.options.every(option=>typeof option==='string'&&option.trim()),assessment.title+' Q'+(index+1)+': option text');
   assert.ok(Number.isInteger(q.answer)&&q.answer>=0&&q.answer<q.options.length,assessment.title+' Q'+(index+1)+': answer');
   assert.ok(Number.isInteger(q.points)&&q.points>=1&&q.points<=5,assessment.title+' Q'+(index+1)+': points');
  }
 }
 assert.equal(count,32);
});

test('review metadata records the source answer-index audit and selected source banks',()=>{
 const audit=pack.review_metadata.answer_key_audit;
 assert.equal(audit.matched_reused_questions,23);
 assert.equal(audit.mismatches,0);
 assert.match(audit.source_convention,/1-based/);
 assert.match(audit.source_convention,/zero-based/);
 assert.equal(pack.review_metadata.source_banks.length,4);
});

test('questions do not repeat verbatim across the three assessments',()=>{
 const prompts=pack.assessments.flatMap(a=>a.questions.map(q=>q.prompt.trim().toLocaleLowerCase()));
 assert.equal(new Set(prompts).size,prompts.length);
});

test('scientific corrections remain explicit in the review package',()=>{
 const all=pack.assessments.flatMap(a=>a.questions);
 assert.ok(all.some(q=>/troponine/i.test(q.explanation)&&/tropomyosine/i.test(q.explanation)));
 assert.ok(all.some(q=>/ATP.*glycolyse/i.test(q.explanation)&&/fermentation elle-même/i.test(q.explanation)));
 assert.ok(all.some(q=>/fréquence.*stimulations/i.test(q.explanation)&&/relâchement/i.test(q.explanation)));
});
