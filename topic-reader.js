'use strict';

const topicStudy=window.TopicStudy;
const importedLinks=window.CVS_TOPIC_LINKS || {};
let studyScope='all';
try{if(localStorage.getItem('cvs102-study-scope')==='lectures')studyScope='lectures';}catch{}

function savedTopic(subject){
 try{return localStorage.getItem('cvs102-last-topic:'+studyScope+(subject?':'+subject:''));}catch{return null;}
}
function rememberTopic(subject,key,category){
 try{
  localStorage.setItem('cvs102-last-topic:'+studyScope,key);
  localStorage.setItem('cvs102-last-topic:'+studyScope+':'+subject,key);
  if(category)localStorage.setItem('cvs102-last-topic:'+studyScope+':module:'+category,key);
 }catch{}
}
function topicUnits(subject){
 return lecturesFor(subject).map((lesson,index)=>({lesson,number:index+1,key:subject+'/'+(index+1)}))
  .filter(({lesson})=>studyScope==='all'||topicStudy.lectureUnit(lesson));
}
function topicSubjects(){
 return [...new Set([...CourseNotes.subjects(),...(studyScope==='all'?C.topics:[])])].filter(subject=>topicUnits(subject).length);
}
function getTopicUnit(subject,number){
 const subjects=topicSubjects();
 const previous=savedTopic(null);
 const preferred=previous?.split('/')[0];
 if(!subjects.includes(subject)){
  if(!subjects.includes(preferred))return handbookSections()[0].categories[0].lessons[0];
  subject=preferred;
 }
 const units=topicUnits(subject);
 return units.find(unit=>unit.number===Number(number)) ||
  units.find(unit=>unit.key===savedTopic(subject)) || units[0];
}

function inLectureScope(route){
 if(!route)return false;
 const [subject,number]=route.split('/');
 return topicStudy.lectureUnit(window.CVS_LECTURES[subject]?.[Number(number)-1]);
}
function visibleBank(){
 return studyScope==='all'?BANK:BANK.filter(q=>inLectureScope(importedLinks[q.id]));
}
function notesDestination(q){
 return importedLinks[q.id] || window.CVS_NOTES_QUESTION_MAP?.[q.id];
}
function assignedQuestions(key){
 return visibleBank().filter(q=>notesDestination(q)?.startsWith(key+'/'));
}
function linkedGradedQuestions(key){
 return C.pool(assignedQuestions(key).filter(q=>q.options.length>1),false,true);
}
function topicQuestions(key){return linkedGradedQuestions(key).filter(questionAllowed);}
function topicSummary(key,questions=topicQuestions(key)){
 const saved=topicStudy.load(localStorage,studyScope,key,questions);
 return topicStudy.status(saved,questions);
}
function nextTopic(key){
 const units=handbookSections().flatMap(section=>section.categories.flatMap(category=>category.lessons));
 return units[units.findIndex(unit=>unit.key===key)+1];
}
function topicControls(key,count){
 const questions=topicQuestions(key);
 const all=linkedGradedQuestions(key);
 const filtered=all.length-questions.length;
 if(!questions.length&&filtered)return '<div class="topic-controls"><p>Enable <strong>Include ChatGPT-made questions</strong> to practise this topic.</p></div>';
 const summary=topicSummary(key,questions);
 const action=summary.done?'View completed topic':summary.answered.length?'Resume topic practice':questions.length?'Practise this topic':'Finish reading';
 return `<div class="topic-controls"><p>${summary.done?'Topic complete':questions.length?`${summary.answered.length} of ${questions.length} practice questions answered`:'Reading topic'}${filtered?` · ${filtered} ChatGPT-made questions excluded`:''}${count>all.length?' · Source repeats and ungraded items are available in the linked notes.':''}</p>
 <a class="primary" href="#topic-practice/${esc(key)}">${action} →</a></div>`;
}
function scopeControl(){
 const picker=document.getElementById('study-scope');
 if(!picker?.addEventListener)return;
 picker.value=studyScope;
 const label=document.getElementById('study-scope-count');
 if(label)label.textContent=studyScope==='lectures'?`${visibleBank().length} questions linked to supplied lectures`:`${BANK.length} questions, including supplements`;
 picker.onchange=event=>{
  measureReadingProgress?.();
  measureReadingProgress=undefined;
  persistSetup();
  studyScope=event.target.value==='lectures'?'lectures':'all';
  try{localStorage.setItem('cvs102-study-scope',studyScope);}catch{}
  includeReview=false;unique=true;bookmarksOnly=false;prioritizeMissed=false;quizMode='practice';timerMinutes=0;
  const available=defaultPoolForScope();
  total=Math.min(DEFAULT_TOTAL,available.length);
  counts=C.distribute(total,available);
  restoreSetup();
  db={query:'',topic:'',source:'',status:'',page:1};
  const page=location.hash.split('/')[0];
  if((page==='#topic-practice'||page==='#notes')&&topicSubjects().length)navigate('#notes/'+getTopicUnit().key+'/resume');
  else{render();scrollToLectureTarget();}
 };
}
function renderTopicPractice(subject,number){
 const {key,lesson}=getTopicUnit(subject,number);
 rememberTopic(key.split('/')[0],key);
 const all=linkedGradedQuestions(key);
 const questions=all.filter(questionAllowed);
 if(!questions.length&&all.length){
  app.innerHTML=topicHeading(lesson,`<section class="card"><p>Enable <strong>Include ChatGPT-made questions</strong> to practise this topic.</p><a class="secondary" href="#notes/${esc(key)}/resume">← Resume reading</a></section>`);
  return;
 }
 const state=topicStudy.load(localStorage,studyScope,key,all);
 const summary=topicStudy.status(state,questions);
 const save=()=>topicStudy.save(localStorage,studyScope,key,state);
 const update=()=>{save();renderTopicPractice(...key.split('/'));app.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});};
 const next=nextTopic(key);
 const notes=`<a class="secondary" href="#notes/${esc(key)}/resume">← Resume reading</a>`;
 const finish=()=>{
  if(questions.length&&!state.finishedAt){
   state.finishedAt=new Date().toISOString();
   const attempt=S.makeAttempt({attemptId:'topic:'+studyScope+':'+key+':'+state.startedAt,
    startedAt:state.startedAt,finishedAt:state.finishedAt,ids:questions.map(q=>q.id),responses:state.responses,mode:'practice',completed:true},BANK);
   if(attempt){studyData=S.record(S.load(localStorage),attempt);saveStudy();}
  }
 };
 if(summary.done)finish();
 let stage='';
 if(summary.done){
  save();
  stage=`<section class="card"><h2>Topic complete</h2>
   <p>${questions.length?`${questions.length-summary.missed.length} of ${questions.length} correct on your first pass${summary.missed.length?` · ${summary.missed.length} missed questions reviewed`:''}.`:'Reading complete.'}</p>
   <div class="topic-actions">${notes}${next?`<a class="primary" href="#notes/${next.key}/resume">Next topic →</a>`:'<a class="primary" href="#notes">Choose a topic</a>'}</div></section>`;
 }else if(!questions.length){
  stage=`<section class="card"><p>This topic has no linked graded MCQs. You can mark the reading complete when you’re ready.</p>
   <div class="topic-actions">${notes}<button type="button" class="primary" id="topic-complete-reading">Mark reading complete</button></div></section>`;
 }else{
  const reviewing=state.passComplete && summary.answered.length===questions.length && summary.pendingReview.length>0;
  let q=reviewing?summary.pendingReview[0]:questions.find(item=>item.id===state.current);
  if(state.passComplete&&summary.answered.length<questions.length&&state.responses[q?.id]?.submitted)q=null;
  if(!q)q=questions.find(item=>!state.responses[item.id]?.submitted)||questions.at(-1);
  const r=state.responses[q.id]||{selected:[],version:q.wordingRevision?.version??null};
  const showAnswer=r.submitted||reviewing;
  const feedback=showAnswer?`<div class="answer-box ${r.result?'':'wrong'}" id="topic-answer" tabindex="-1">
   <h3>${r.result?'Correct':'Review your answer'}</h3>
   <p><strong>Your answer</strong> · ${letters(r.selected)}</p>
   <p><strong>Correct answer</strong> · ${esc(answerLabel(q))}</p>${explanationMarkup(q)}${sourceMarkup(q)}${sourceRecordMarkup(q)}</div>`:'';
  stage=`<section class="card topic-question">
   <p class="eyebrow">${reviewing?`Review mistakes · ${summary.missed.length-summary.pendingReview.length} of ${summary.missed.length} reviewed`:`Question ${questions.indexOf(q)+1} of ${questions.length} · ${summary.answered.length} answered`}</p>
   ${bookmarkMarkup(q)} ${generatedBadge(q)}
   <h2>${esc(q.question)}</h2>
   ${q.image?`<img class="question-image" src="${esc(q.image)}" alt="Question figure">`:''}
   <fieldset class="topic-choices">${q.options.map((option,i)=>`<label class="option"><input type="${q.answer.length>1?'checkbox':'radio'}" name="topic-choice" value="${i}" ${r.selected.includes(i)?'checked':''} ${showAnswer?'disabled':''}> <span><b>${letters([i])}.</b> ${esc(option)}</span></label>`).join('')}</fieldset>
   ${feedback}
   <div class="topic-actions">${notes}<button class="primary" id="topic-next" ${!showAnswer&&!r.selected.length?'disabled':''}>${reviewing?'Mark reviewed':showAnswer?(summary.answered.length===questions.length?(summary.missed.length?'Review misses':'Finish topic'):'Next question'):'Check answer'} →</button></div>
  </section>`;
  app.innerHTML=topicHeading(lesson,stage);
  const button=document.getElementById('topic-next');
  const choices=[...document.querySelectorAll('[name="topic-choice"]')];
  for(const input of choices)input.onchange=()=>{
   r.selected=choices.filter(choice=>choice.checked).map(choice=>Number(choice.value));
   state.responses[q.id]=r;state.current=q.id;save();button.disabled=!r.selected.length;
  };
  button.onclick=()=>{
   state.startedAt ||= new Date().toISOString();
   state.read=true;
   if(reviewing){r.reviewed=true;state.current=null;}
   else if(showAnswer){
    state.current=questions.find(item=>!state.responses[item.id]?.submitted)?.id??null;
    state.passComplete=state.current===null;
   }
   else{
    if(!r.selected.length)return;
    r.submitted=true;r.result=C.grade(q,r.selected);state.responses[q.id]=r;state.current=q.id;
    save();renderTopicPractice(...key.split('/'));document.getElementById('topic-answer')?.focus();return;
   }
   update();
  };
  bindBookmarks();
  return;
 }
 app.innerHTML=topicHeading(lesson,stage);
 const complete=document.getElementById('topic-complete-reading');
 if(complete)complete.onclick=()=>{state.read=true;update();};
}
function topicHeading(lesson,content){
 return `<div class="intro"><div><p class="eyebrow">Study by topic</p><h1>${esc(lesson.title)}</h1></div><a class="secondary" href="#notes">Choose a topic</a></div>${content}`;
}

function topicCoverage(){
 const anyLecture=Object.values(window.CVS_LECTURES).flat().filter(topicStudy.lectureUnit);
 const direct=Object.entries(importedLinks);
 const lectureQuestions=direct.filter(([,route])=>inLectureScope(route)).length;
 const generated=BANK.filter(generatedQuestion).length;
 return `<details class="course-coverage"><summary>Notes coverage check</summary>
  <ul><li>${anyLecture.length} lecture units with supplied teaching materials</li>
  <li>${lectureQuestions} questions linked to taught lecture material</li>
  <li>${generated} ChatGPT-made MCQs across the notes and supplements</li></ul>
  <p>Lecture material only includes the lecture units backed by supplied teaching materials. All material also includes seminar notes, clearly marked biophysics supplements and the full supplied question bank.</p>
  ${CourseNotes.coverage()}</details>`;
}
