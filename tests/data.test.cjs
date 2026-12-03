const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const bank = require('../data/questions.json');
const sources = require('../data/sources.json');
const {grade,topics} = require('../core.js');
const {lectureUnit} = require('../topic-study.js');
const index = require('../pdf/questions-index.json');
const window = {};
for (const name of ['course','questions']) vm.runInNewContext(fs.readFileSync(__dirname+'/../data/'+name+'.js','utf8'),{window});
assert.equal(bank.length,330);
assert.equal(new Set(bank.map(q=>q.id)).size,bank.length);
assert.equal(bank.filter(q=>q.id.startsWith('supplied-')).length,283);
assert.equal(bank.filter(q=>q.id.startsWith('companion-')).length,14);
assert.equal(bank.filter(q=>q.provenance==='chatgpt').length,33);
assert.equal(bank.filter(q=>q.quizEligible).length,245);
assert.equal(sources.reduce((sum,s)=>sum+s.importedQuestions,0),297);
assert.deepEqual(JSON.parse(JSON.stringify(window.QUESTION_BANK)),bank);
let unitCount=0,sectionCount=0;
for(const [topic,lessons] of Object.entries(window.CVS_LECTURES)){
 assert(topics.includes(topic));
 for(const [index,lesson] of lessons.entries()){
  const key=topic+'/'+(index+1);
  unitCount++;
  const practice=bank.filter(q=>q.quizEligible&&q.notesRoute?.startsWith(key+'/'));
  assert(practice.length,key+' is missing graded practice');
  if(lesson.supplement)assert(!lectureUnit(lesson));
  for(const [i,[heading]] of lesson.reference.sections.entries()){
   const route=key+'/'+(i+1);
   sectionCount++;
   assert(heading&&window.CVS_NOTES_STEP_BY_STEP[route]?.steps.length&&window.CVS_EXAM_REVISION.sections[route]?.points.length,route);
  }
 }
}
assert.equal(unitCount,40);assert.equal(sectionCount,179);
for(const [route,figure] of Object.entries(window.CVS_TOPIC_FIGURES)){
 assert(window.CVS_NOTES_STEP_BY_STEP[route],route);
 assert(fs.existsSync(__dirname+'/../'+figure.file),figure.file);
}
for(const q of bank){
 assert(topics.includes(q.topic));
 assert(q.explanation&&q.memoryTrick);
 if(q.notesRoute){
  assert.equal(q.notesRoute,window.CVS_TOPIC_LINKS[q.id]);
  assert(window.CVS_NOTES_STEP_BY_STEP[q.notesRoute],q.id);
 }else assert(q.reviewRequired,q.id);
 if(q.quizEligible){
  assert(q.options.length>=2&&q.answer.length&&q.answer.every(i=>i>=0&&i<q.options.length),q.id);
  assert.equal(grade(q,q.answer),true,q.id);
 }else assert.equal(grade(q,[0]),null,q.id);
 assert(index.records[q.id]?.pages.length,q.id);
}
assert.equal(index.questionCount,bank.length);
assert.equal(index.pdfDigest,crypto.createHash('sha256').update(fs.readFileSync(__dirname+'/../pdf/questions.pdf')).digest('hex'));
assert.equal(index.sourceDigest,crypto.createHash('sha256').update(fs.readFileSync(__dirname+'/../data/questions.json')).digest('hex'));
const offline=fs.readFileSync(__dirname+'/../sw.js','utf8');
assert(offline.includes("PREFIX='cvs102-'"));
const files=JSON.parse(offline.match(/ASSETS=(\[[\s\S]*?\]);/)[1]);
for(const path of files)assert(fs.existsSync(__dirname+'/../'+path),path);
console.log('PASS: 40 study units, 179 sections, 330 records, verified grading eligibility and offline assets.');
