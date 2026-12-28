const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const D=require('../student-platform-domain.js');
const catalog=JSON.parse(fs.readFileSync(path.join(__dirname,'..','student-platform-catalog.json'),'utf8')).resources;

const learner=D.profile({id:'audience-fixture',role:'student',study_level:'2BAC',study_track:'2BACSVT'});

test('teacher-only categories never enter the student catalog',()=>{
  for(const type of ['fiches','documents']){
    assert.equal(D.allowed({type,level:'2BAC',tracks:['2BACSVT'],is_published:true},learner),false,type);
  }
});

test('unclassified resources fail closed while explicit student/shared resources are eligible',()=>{
  assert.equal(D.allowed({type:'ressources',level:'2BAC',tracks:['2BACSVT']},learner),false);
  assert.equal(D.allowed({type:'ressources',audience:'teacher',level:'2BAC',tracks:['2BACSVT']},learner),false);
  assert.equal(D.allowed({type:'ressources',audience:'student',level:'2BAC',tracks:['2BACSVT']},learner),true);
  assert.equal(D.allowed({type:'ressources',audience:'shared',level:'2BAC',tracks:['2BACSVT']},learner),true);
});

test('divers remains a shared category and summaries remain learner resources',()=>{
  assert.equal(D.allowed({type:'divers',is_published:true},learner),true);
  assert.equal(D.allowed({type:'resumes',level:'2BAC',tracks:['2BACSVT']},learner),true);
});

test('generated learner catalog contains no teacher fiches or documents',()=>{
  assert(catalog.length>0);
  assert.equal(catalog.some(item=>['fiches','documents'].includes(item.type)),false);
  assert.equal(catalog.filter(item=>item.type==='resumes').length>0,true);
});
