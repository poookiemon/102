'use strict';
const C=window.QuizCore, BANK=window.QUESTION_BANK, SOURCES=window.SOURCE_MANIFEST;
const S=window.Study;let studyData=S.load(localStorage);
const app=document.querySelector('#app');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const generatedQuestion=q=>q.provenance==='chatgpt';
const generatedBadge=q=>generatedQuestion(q)?'<span class="tag chatgpt-tag">ChatGPT-made</span>':'';
const importedSourceCount=SOURCES.filter(source=>source.provenance!=='chatgpt').length;
const display=C.label, letters=a=>(a||[]).map(i=>String.fromCharCode(65+i)).join(', ');
const answerLabel=q=>q.answerText||(q.answer?.length?`${letters(q.answer)} · ${q.answer.map(i=>q.options[i]).join(' / ')}`:'No reliable answer supplied');
const sourceLink=q=>`sources/${encodeURIComponent(q.source)}#page=${q.page}`;
const icons=['CB','BP','BC','EG','ST','SE'],tints=['#edf4ff','#f2edff','#fff1e8','#fceef4','#e8f6f1','#fff5dd','#eaf2ff'],tones=['#397acb','#8b69ca','#c58349','#bc6c8b','#398c77','#ad8b32','#5275ba'];
const DEFAULT_TOTAL=52;
const GENERATED_PRACTICE_KEY='cvs102-include-chatgpt';
let includeGenerated=true;
try{includeGenerated=localStorage.getItem(GENERATED_PRACTICE_KEY)!=='false';}catch{}
const defaultPool=defaultPoolForScope();
let includeReview=false,unique=true,total=Math.min(DEFAULT_TOTAL,defaultPool.length),counts=C.distribute(total,defaultPool);
const MODE_LABELS={practice:'Practice',exam:'Exam',flashcards:'Flashcards'};
const START_LABELS={practice:'Start practising',exam:'Start exam',flashcards:'Start flashcards'};
const MODE_COLORS={practice:'#1478ed',exam:'#8b69ca',flashcards:'#087c60'};
const modeLabel=mode=>Object.hasOwn(MODE_LABELS,mode)?MODE_LABELS[mode]:MODE_LABELS.practice;
let quizMode='practice',timerMinutes=0,bookmarksOnly=false,prioritizeMissed=false,historyMode='all';
let notebookMode=null;
let db={query:'',topic:'',source:'',status:'',page:1};
const ankiSelected=new Set();let ankiScope='all',ankiTopic=C.topics[0],ankiIncludeReview=true,ankiUnique=false,ankiBusy=false;
let quiz=null;try{quiz=JSON.parse(localStorage.getItem('cvs102-session-v1'));if(quiz&&(!Array.isArray(quiz.ids)||quiz.ids.some(id=>!BANK.some(q=>q.id===id))))quiz=null;}catch{}
restoreSetup();
if(quiz&&!quiz.completed&&quiz.mode!=='flashcards'){
 for(const id of quiz.ids){
  const question=BANK.find(item=>item.id===id),saved=quiz.responses?.[id];
  if(question&&Object.hasOwn(question,'previousStudyAnswerText')&&saved&&!saved.selected?.length&&(saved.text||saved.selfAssessed)){
   quiz.responses[id]={...saved,previousWrittenAnswer:saved.text||saved.previousWrittenAnswer,selected:[],text:'',submitted:false,result:null,selfAssessed:false};
  }
 }
 persist();
}

// Old choice positions must not be applied to a rewritten question in an unfinished session.
if(quiz&&!quiz.completed){
 let changed=false;
 for(const id of quiz.ids){
  const question=BANK.find(item=>item.id===id),saved=quiz.responses?.[id];
  if(question?.wordingRevision&&saved&&saved.wordingVersion!==question.wordingRevision.version){
   quiz.responses[id]={selected:[],text:'',submitted:false,result:null,selfAssessed:false,wordingVersion:question.wordingRevision.version,previousSourceResponse:saved};changed=true;
  }
 }
 if(changed)persist();
}

function setupStorageKey(){
 return typeof studyScope!=='undefined'&&studyScope==='lectures'?'cvs102-setup-lectures-v1':'cvs102-setup-v1';
}
function restoreSetup(){
 try{
  const saved=JSON.parse(localStorage.getItem(setupStorageKey()));
  if(!saved||!Number.isInteger(saved.total)||saved.total<1||!C.topics.every(t=>Number.isInteger(saved.counts?.[t])&&saved.counts[t]>=0))return;
  // Older builds saved the original default even when the setup was only opened.
  if(!saved.defaultTotal&&saved.total===20&&saved.quizMode==='practice'&&!saved.timerMinutes&&
     !saved.bookmarksOnly&&!saved.prioritizeMissed&&!saved.includeReview&&saved.unique!==false){
   const oldMix=C.distribute(20,defaultPoolForScope());
   if(C.topics.every(t=>saved.counts[t]===oldMix[t]))return;
  }
  quizMode=Object.hasOwn(MODE_LABELS,saved.quizMode)?saved.quizMode:'practice';timerMinutes=Number.isInteger(saved.timerMinutes)&&saved.timerMinutes>=0?saved.timerMinutes:0;bookmarksOnly=saved.bookmarksOnly===true;prioritizeMissed=saved.prioritizeMissed===true;
  includeReview=typeof saved.includeReview==='boolean'?saved.includeReview:false;
  unique=typeof saved.unique==='boolean'?saved.unique:true;
  const available=pool();total=Math.min(saved.total,available.length);
  counts=Object.fromEntries(C.topics.map(t=>[t,Math.min(saved.counts[t],available.filter(q=>q.topic===t).length)]));
  if(total!==saved.total||C.topics.some(t=>counts[t]!==saved.counts[t]))counts=C.distribute(total,available);
 }catch{}
}
function persistSetup(){
 if(!Number.isInteger(total)||total<1||!C.topics.every(t=>Number.isInteger(counts[t])&&counts[t]>=0))return;
 try{localStorage.setItem(setupStorageKey(),JSON.stringify({defaultTotal:DEFAULT_TOTAL,total,counts,includeReview,unique,quizMode,timerMinutes,bookmarksOnly,prioritizeMissed}));}catch{}
}
function persist(){try{if(quiz)localStorage.setItem('cvs102-session-v1',JSON.stringify(quiz));else localStorage.removeItem('cvs102-session-v1');}catch{}}
function scopedBank(){return typeof visibleBank==='function'?visibleBank():BANK;}
function questionAllowed(q){return includeGenerated||!generatedQuestion(q);}
function practiceBank(){return scopedBank().filter(questionAllowed);}
function defaultPoolForScope(){return C.pool(practiceBank());}
function pool(){const source=practiceBank();return C.pool(bookmarksOnly?source.filter(q=>studyData.bookmarks.includes(q.id)):source,includeReview,unique)}
function bindGeneratedPractice(){
 const control=document.getElementById('include-chatgpt');
 if(!control?.addEventListener)return;
 control.checked=includeGenerated;
 control.onchange=()=>{
  const section=location.hash.split('/')[0];
  includeGenerated=control.checked;
  try{localStorage.setItem(GENERATED_PRACTICE_KEY,String(includeGenerated));}catch{}
  const available=pool();
  total=Math.min(total||DEFAULT_TOTAL,available.length);
  if(C.validate(total,counts,available).length)counts=C.distribute(total,available);
  persistSetup();
  if(!section||['#setup','#notes','#topic-practice','#notebook'].includes(section))render();
 };
}
function navigate(hash){if(location.hash===hash)render();else location.hash=hash;}
function focusMain(){app.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});}
function scrollToLectureTarget(){
 const [page,,,section]=location.hash.slice(1).split('/');
 if(page!=='notes')return;
 if(section==='resume'||(!section&&!location.hash.split('/')[2])){document.getElementById('resume-reading')?.click();return;}
 const id=section==='questions'?'lecture-bank':/^\d+$/.test(section)?'lecture-part-'+section:'';
 if(id)document.getElementById(id)?.scrollIntoView?.({block:'start'});
}
function render(){
 const [page,subject,lecture,section]=(location.hash.slice(1)||'setup').split('/');
 measureReadingProgress?.();
 measureReadingProgress=undefined;
 if(typeof scopeControl==='function')scopeControl();
 bindGeneratedPractice();
 const active=page==='topic-practice'?'notes':['notes','database','bookmarks','notebook','progress','terminology'].includes(page)?page:'setup';
 document.querySelectorAll('[data-nav]').forEach(a=>{
  const current=a.dataset.nav===active;
  a.classList.toggle('active',current);
  if(current)a.setAttribute('aria-current','page');
  else a.removeAttribute('aria-current');
 });
 if((page==='notes'||page==='topic-practice')&&!topicSubjects().length)renderContentPending();
 else if(page==='notes')renderNotes(subject,lecture,section);
 else if(page==='topic-practice')renderTopicPractice(subject,lecture);
 else if(page==='terminology')renderTerminology();
 else if(page==='database')renderDatabase();
 else if(page==='bookmarks'){db.status='bookmarked';renderDatabase();}
 else if(page==='notebook')renderNotebook();
 else if(page==='progress')renderProgress();
 else if(page==='quiz'&&quiz)renderQuiz();
 else if(page==='results'&&quiz)renderResults();
 else renderSetup();
}
function renderContentPending(){
 app.innerHTML=`<section class="card"><h1>Cardiovascular Basics II</h1><p>The 102 course materials are awaiting import.</p><ul>${moduleSections.flatMap(s=>s.categories.map(c=>`<li>${esc(c.label)}</li>`)).join('')}</ul><a href="${moduleHandbook}">Module handbook</a></section>`;
}
const lectureImages={};
Object.assign(lectureImages,window.CVS_NOTE_IMAGES||{});
function figuresFor(topic,number,lessonKey){
 const figures=[...window.CVS_NOTE_FIGURES[topic][number-1],...(window.CVS_NOTE_SECTION_FIGURES[lessonKey]||[]),...(window.CVS_NOTE_IMAGE_GUIDES?.[lessonKey]||[])];
 const seen=new Set();
 return figures.filter(figure=>{
  if(!figure.file)return true;
  const key=figure.section+'/'+figure.file;
  if(seen.has(key))return false;
  seen.add(key);
  return true;
 });
}
function lectureFigure(guide){
 let title=guide.title,graphic,credit='';
 if(guide.file){
  const [file,caption,author,source,license,dimensions]=lectureImages[guide.file];
  title=caption;
  const path='assets/notes/'+file;
  graphic=`<a href="${path}" target="_blank" rel="noopener" aria-label="Open full-size diagram: ${esc(caption)}">
     <img src="${path}" alt="${esc(caption)}" ${dimensions?`width="${dimensions[0]}" height="${dimensions[1]}"`:""} loading="lazy" decoding="async">
    </a>`;
  if(author){
   const licenseBase=license.startsWith('zero/')?'https://creativecommons.org/publicdomain/':'https://creativecommons.org/licenses/';
   const licenseLabel=license.startsWith('zero/')?'CC0':'CC '+license.replace('/',' ').toUpperCase();
   credit=`<small><a href="${esc(source.startsWith('https://')?source:'https://commons.wikimedia.org/wiki/File:'+source)}">${esc(author)}</a> · ${license?`<a href="${licenseBase+license}/">${licenseLabel}</a>`:'Public domain'}</small>`;
  }
 }else{
  graphic=guide.rows.map(row=>`<ol class="lecture-mechanism" aria-label="Follow the stages">${row.map((label,i)=>`<li>
   ${i?'<span class="mechanism-connector" aria-hidden="true"></span>':''}<span>${esc(label)}</span>
  </li>`).join('')}</ol>`).join('');
 }
 return `<figure class="lecture-figure">
   <figcaption><strong>${esc(title)}</strong>${credit}</figcaption>
   ${graphic}
   <dl class="figure-reading">
    <div><dt>What to look at</dt><dd>${esc(guide.look)}</dd></div>
    <div><dt>Why it matters</dt><dd>${esc(guide.why)}</dd></div>
   </dl>
  </figure>`;
}

function lecturesFor(topic){
 return [...(window.CVS_LECTURES[topic]||[]),...(window.CVS_NOTE_SUPPLEMENTS?.[topic]||[])];
}

function lectureSections(lesson,lessonKey){
 const toBlocks=([heading,...paragraphs])=>[heading,paragraphs.map(text=>['text',text])];
 const additions=window.CVS_NOTE_SECTION_ADDITIONS?.[lessonKey]||[];
 const sections=[...lesson.sections.map(toBlocks),...(lesson.reference?.sections||[]),...additions.map(toBlocks)];
 return sections.map(([heading,blocks],index)=>{
  const clarifications=window.CVS_NOTE_SECTION_CLARIFICATIONS?.[lessonKey+'/'+(index+1)];
  const figure=window.CVS_TOPIC_FIGURES?.[lessonKey+'/'+(index+1)];
  const notes=clarifications?[...blocks,['heading','Exam reasoning'],...clarifications.map(text=>['text',text])]:blocks;
  return [heading,figure?[...notes,['authoredFigure',figure]]:notes];
 });
}

function questionNoteLink(question){
 const original=window.CVS_NOTES_QUESTION_MAP?.[question.id];
 const destination=typeof notesDestination==='function'?notesDestination(question):original;
 if(!destination)return '';
 const [topic,number,section]=destination.split('/');
 const lesson=lecturesFor(topic)[Number(number)-1];
 const [heading]=lectureSections(lesson,topic+'/'+number)[Number(section)-1];
 const guide=typeof studyScope!=='undefined'&&studyScope==='all'&&original&&destination!==original
  ?` · <a href="#notes/${original}">Question-bank guide</a>`:'';
 return `<p class="study-note-link"><a href="#notes/${destination}">Notes · ${esc(heading)} →</a>${guide}</p>`;
}

const pdfReading={};

const lectureReferences={};

function lectureText(text){
 return esc(text).replace(/\[((?:p{1,2}\.|E\d*\b)[^\]]*)\]/g,'<span class="lecture-citation">[$1]</span>');
}
const plainNoteRules=(window.CVS_PLAIN_LANGUAGE?.phrases||[]).map(([from,to])=>({
 pattern:new RegExp('\\b'+from.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b','gi'),to
}));
const noteTermDefinitions=window.CVS_PLAIN_LANGUAGE?.terms||{};
const termKeys=Object.keys(noteTermDefinitions).sort((a,b)=>b.length-a.length);
const noteTermPattern=termKeys.length?new RegExp('\\b('+termKeys.map(term=>term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')\\b','gi'):null;
function plainNoteText(text){
 let value=window.CVS_PLAIN_LANGUAGE?.rewrites?.[text]||String(text);
 for(const {pattern,to} of plainNoteRules){
  value=value.replace(pattern,match=>to&&/^[A-Z]/.test(match)&&/^[A-Z][a-z]/.test(match)?to[0].toUpperCase()+to.slice(1):to);
 }
 return value;
}
function explainNoteText(text,seen){
 const value=plainNoteText(text);
 if(!noteTermPattern)return lectureText(value);
 let html='',offset=0;
 for(const match of value.matchAll(noteTermPattern)){
  html+=lectureText(value.slice(offset,match.index));
  const term=match[0],key=term.toLowerCase();
  const definition=noteTermDefinitions[key]||noteTermDefinitions[term];
  if(definition&&!seen.has(key)){
   seen.add(key);
   html+=`<span class="note-defined-term">${esc(term)} <span class="note-term-meaning">(${esc(definition)})</span></span>`;
  }else html+=lectureText(term);
  offset=match.index+term.length;
 }
 return html+lectureText(value.slice(offset));
}
function plainParagraphs(text,seen=new Set()){
 const sentences=typeof Intl.Segmenter==='function'
  ?Array.from(new Intl.Segmenter('en',{granularity:'sentence'}).segment(window.CVS_PLAIN_LANGUAGE?.rewrites?.[text]||String(text)),part=>part.segment)
  :[String(text)];
 const paragraphs=[];
 for(let i=0;i<sentences.length;i+=2)paragraphs.push(`<p>${explainNoteText(sentences.slice(i,i+2).join(''),seen)}</p>`);
 return paragraphs.join('');
}
// These substitutions shorten wording without removing sentences or changing qualifiers.
const ultraNoteRules=[
 ['right ventricular','RV'],['left ventricular','LV'],['right ventricle','RV'],['left ventricle','LV'],
 ['right atrium','RA'],['left atrium','LA'],['heart rate','HR'],['stroke volume','SV'],
 ['cardiac output','CO'],['blood pressure','BP'],['mean arterial pressure','MAP'],
 ['sarcoplasmic reticulum','SR'],['endoplasmic reticulum','ER'],['extracellular matrix','ECM'],
 ['central nervous system','CNS'],['action potentials','APs'],['action potential','AP'],
 ['red blood cells','RBCs'],['red blood cell','RBC'],
 ['is located in','lies in'],['are located in','lie in'],['is found in','lies in'],['are found in','lie in'],
 ['can be found in','can occur in'],['is a','='],['is an','='],
 ['is the','='],['are the','='],['in order to','to'],['as a result of','because of'],['due to the fact that','because'],
 ['in addition to','plus'],['as well as','+'],['with respect to','relative to'],['with regard to','relative to'],
 ['in the absence of','without'],['in the presence of','with'],['a large number of','many'],
 ['a small number of','few'],['the majority of','most'],['a number of','several'],
 ['approximately','≈'],['for example','e.g.'],['that is to say','i.e.'],['in other words','i.e.'],
 ['is defined as','='],['are defined as','='],['is equal to','='],['equals','='],
 ['is greater than','>'],['is less than','<'],['greater than','>'],['less than','<'],
 ['at the same time','simultaneously'],['subsequently','then'],['predominantly','mainly'],
 ['consists of','contains'],['is composed of','contains'],['are composed of','contain'],
 ['utilizes','uses'],['utilises','uses'],['utilize','use'],['utilise','use'],
 ['consequently','therefore'],['increases','↑'],['decreases','↓'],
 ['an increase in','↑'],['a decrease in','↓'],['an increased','↑'],['a decreased','↓'],
 ['and','+'],['with','w/'],['without','w/o'],['the','']
].map(([from,to])=>({pattern:new RegExp('\\b'+from+'\\b','gi'),to}));
function compactNoteText(text){
 let value=String(text);
 // Keep units such as “beats per minute”; only shorten exact phrases above.
 for(const {pattern,to} of ultraNoteRules)value=value.replace(pattern,to);
 return value.replace(/ {2,}/g,' ').trim();
}
function compactParagraphs(text){
 const sentences=typeof Intl.Segmenter==='function'
  ?Array.from(new Intl.Segmenter('en',{granularity:'sentence'}).segment(String(text)),part=>part.segment.trim()).filter(Boolean)
  :[String(text)];
 return `<ul class="ultra-facts">${sentences.map(sentence=>`<li>${lectureText(compactNoteText(sentence))}</li>`).join('')}</ul>`;
}
function readingParagraphs(text,seen){
 if(notesMode==='source')return `<p>${lectureText(text)}</p>`;
 if(notesMode==='revision')return `<ul class="revision-points"><li>${lectureText(text)}</li></ul>`;
 return notesMode==='ultra'?compactParagraphs(text):plainParagraphs(text,seen);
}
function ultraSectionHelp(key,nodes){
 const guide=window.CVS_NOTES_STEP_BY_STEP[key];
 const content=JSON.stringify(nodes);
 const searchContent=content+' '+compactNoteText(content);
 const shortForms={'RV':'right ventricle or right ventricular; lung-volume RV means residual volume','LV':'left ventricle or left ventricular','RA':'right atrium','LA':'left atrium','HR':'heart rate','SV':'stroke volume','CO':'cardiac output','BP':'blood pressure','MAP':'mean arterial pressure','SR':'sarcoplasmic reticulum','ER':'endoplasmic reticulum','ECM':'extracellular matrix','CNS':'central nervous system','AP':'action potential','APs':'action potentials','RBC':'red blood cell','RBCs':'red blood cells'};
 const terms=Object.entries({...noteTermDefinitions,...shortForms}).filter(([term])=>{
  const escaped=term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  return new RegExp('(^|[^\p{L}\p{N}])'+escaped+'(?=$|[^\p{L}\p{N}])','iu').test(searchContent);
 });
 return `<p class="ultra-cue"><strong>Memory cue</strong> · ${esc(guide.cue)}</p>${terms.length?notesReveal('ultra-terms-'+key.replaceAll('/','-'),'Show term definitions',`<dl class="step-glossary">${terms.map(([term,meaning])=>`<div><dt>${esc(term)}</dt><dd>${esc(meaning)}</dd></div>`).join('')}</dl>`):''}`;
}

function lectureBlocks(blocks){
 const markup=[],seen=new Set();
 const renderText=['revision','source'].includes(notesMode)?lectureText:notesMode==='ultra'?text=>lectureText(compactNoteText(text)):text=>explainNoteText(text,seen);
 let items=[];
 const closeList=()=>{
  if(items.length)markup.push(`<div class="lecture-explained-points">${items.join('')}</div>`);
  items=[];
 };
 for(let i=0;i<blocks.length;i++){
  const [kind,value]=blocks[i],next=blocks[i+1];
  if(kind==='label'&&next?.[0]==='text'&&value!=='Source attribution'){
   items.push(`<div class="lecture-explained-point"><h4>${renderText(value)}</h4>${readingParagraphs(notesMode==='source'?next[1]:next[1].replace(/^[a-z]/,letter=>letter.toUpperCase()),seen)}</div>`);
   i++;
   continue;
  }
  closeList();
  if(kind==='coursePages'){markup.push(CourseNotes.pages(value));continue;}
  if(kind==='authoredFigure'){markup.push(`<figure class="course-teaching-figure"><img src="${esc(value.file)}" alt="${esc(value.title)}" width="${value.width||1000}" height="${value.height||650}" loading="lazy"><figcaption><strong>${esc(value.title)}</strong><p><strong>What to look at:</strong> ${esc(value.look)}</p><p><strong>Why it matters:</strong> ${esc(value.why)}</p></figcaption></figure>`);continue;}
  if(kind==='figureGuide'&&blocks.some(([type])=>type==='authoredFigure'))continue;
  if(kind==='figureGuide'){markup.push(`<aside class="course-figure-guide"><p><strong>What to look at:</strong> ${esc(value.look)}</p><p><strong>Why it matters:</strong> ${esc(value.why)}</p></aside>`);continue;}
  if(kind==='heading'||kind==='label'&&value!=='Source attribution')markup.push(`<h4>${renderText(value)}</h4>`);
  else if(kind==='table'){
   const [head,...rows]=value;
   markup.push(`<div class="lecture-table-wrap"><table class="lecture-table"><thead><tr>${head.map(label=>`<th scope="col">${renderText(label)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(([name,...cells])=>`<tr><th scope="row">${renderText(name)}</th>${cells.map(cell=>`<td>${renderText(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
  }else if(kind==='key'||kind==='text'&&/^(Key insight|Key point|Exam trap): /i.test(value)){
   markup.push(`<aside class="lecture-takeaway"><strong>${/^Exam trap:/i.test(value)?'Exam tip':'Remember'}</strong>${readingParagraphs(value.replace(/^(Key insight|Key point|Exam trap): /i,''),seen)}</aside>`);
  }else if(kind==='reference'||kind==='label'&&value==='Source attribution'&&next?.[0]==='text'){
   markup.push(`<p class="lecture-citation">${lectureText(kind==='reference'?value:next[1])}</p>`);
   if(kind==='label')i++;
  }else markup.push(readingParagraphs(value,seen));
 }
 closeList();
 return markup.join('');
}

function revisionPointsMarkup(points){
 return `<ul class="revision-points">${points.map(point=>`<li>${lectureText(point)}</li>`).join('')}</ul>`;
}
function originalNoteMarkup(nodes){
 const previous=notesMode;
 try{notesMode='source';return lectureBlocks(nodes);}finally{notesMode=previous;}
}
function revisionSectionMarkup(key,nodes){
 const entry=window.CVS_EXAM_REVISION.sections[key];
 const data=nodes.filter(([kind])=>kind==='table'||kind==='reference'||kind==='coursePages'||kind==='figureGuide'||kind==='authoredFigure');
 const tables=(entry.tables||[]).map(table=>`<div class="revision-comparison">${lectureBlocks([['heading',table.title],['table',table.rows]])}${table.note?`<p class="revision-table-note">${lectureText(table.note)}</p>`:''}${table.source?`<p class="lecture-citation"><a href="${esc(table.source.url)}">${esc(table.source.title)}</a></p>`:''}</div>`).join('');
 return `<div data-revision-section="${esc(key)}">${revisionPointsMarkup(entry.points)}${tables}${lectureBlocks(data)}
 ${notesReveal('revision-source-'+key.replaceAll('/','-'),'Show expanded notes',originalNoteMarkup(nodes.filter(([kind])=>!['coursePages','figureGuide','authoredFigure'].includes(kind))))}</div>`;
}
function revisionConceptMarkup(concept,ids){
 const points=[...new Set(ids.flatMap(id=>window.CVS_EXAM_REVISION.concepts[id]||[]))];
 return revisionPointsMarkup(points.length?points:[concept.text]);
}

function notesReveal(id,label,content,open=false){
 return `<button class="text-button notes-reveal" type="button" aria-expanded="${open}" aria-controls="${id}" data-notes-reveal data-show="${esc(label)}">${open?'Hide '+esc(label.replace(/^Show /,'').toLowerCase()):esc(label)}</button>
  <div id="${id}" ${open?'':'hidden'}>${content}</div>`;
}

function setNotesPanel(button,open){
 const panel=document.getElementById(button.getAttribute('aria-controls'));
 panel.hidden=!open;
 button.setAttribute('aria-expanded',String(open));
 const label=button.dataset.show;
 button.textContent=open?'Hide '+label.replace(/^Show /,'').toLowerCase():label;
}

function bankConcept(question){
 const authored=window.CVS_BANK_CONCEPT_NOTES?.[question.id];
 if(authored){
  const [title,text,reference]=authored;
  return {title,text,reference};
 }
 const rows=window.STUDY_DIAGRAMS.get(question.id)||[];
 const explanation=question.explanation.trim();
 const correction=explanation.split('Study note:').at(-1).trim();
 const generic=/^the answer shown comes from|^use this as a revision prompt|^no (source|reliable)|^answer (unavailable|pending)/i;
 const text=generic.test(correction)?'':correction;
 const showMechanism=rows.length&&(!text||text.length<115||question.reviewRequired);
 const firstRow=rows[0]||[];
 const title=firstRow[0]||'Key distinction';
 return {title,text,rows:showMechanism?rows:null};
}
function bankConceptNotes(questions){
 if(!questions.length)return '';
 const distinct=new Map();
 for(const q of questions){
  const concept=bankConcept(q);
  const key=JSON.stringify(concept);
  if(!distinct.has(key))distinct.set(key,{concept,ids:[]});
  distinct.get(key).ids.push(q.id);
 }
 return `<div class="bank-concepts">
  <h4>Concepts tested in this section</h4>
  <ul>
   ${[...distinct.values()].map(({concept,ids})=>`<li data-concept-questions="${esc(ids.join(' '))}">
    <strong>${esc(concept.title)}</strong>
    ${notesMode==='revision'&&ids.some(id=>BANK.find(q=>q.id===id)?.reviewRequired)?'<p class="hint">Includes an answer key under review; study the concepts, not an assumed correct option.</p>':''}
    ${concept.text?(notesMode==='ultra'?revisionConceptMarkup(concept,ids):readingParagraphs(concept.text)):''}
    ${concept.rows?studySchematicMarkup(concept.rows,'Mechanism or comparison'):''}
    ${concept.reference?`<p class="lecture-citation"><a href="${esc(concept.reference)}">Supporting study</a></p>`:''}
   </li>`).join('')}
  </ul>
 </div>`;
}

function lectureQuestion(q){
 const answer=`<div class="bank-recall-body">
   <p><strong>${q.reviewRequired?'Source / study answer':'Answer'}</strong> · ${esc(answerLabel(q))}</p>
   ${explanationMarkup(q)}
   ${q.issue?`<p class="review-note">${esc(q.issue)}</p>`:''}
   ${sourceMarkup(q)}
  </div>`;
 return `<div class="notes-recall bank-recall" data-note-question="${esc(q.id)}">
  <h5>${esc(q.question)} ${generatedBadge(q)}${q.reviewRequired?' <span class="tag warn">Review</span>':''}</h5>
  ${q.image?`<img class="question-image" src="${esc(q.image)}" alt="Question figure">`:''}
  ${q.options.length?`<ol type="A">${q.options.map(option=>`<li>${esc(option)}</li>`).join('')}</ol>`:''}
  ${notesReveal('note-answer-'+q.id,'Show answer',answer)}
 </div>`;
}

let notesMode='step';
try{const savedMode=localStorage.getItem('cvs102-notes-mode-v1');if(savedMode==='ultra'||savedMode==='revision')notesMode='ultra';}catch{}
function notesReadingKey(lessonKey){return lessonKey+':'+notesMode+(studyScope==='lectures'?':lectures':'');}
function stepByStepMarkup(key,nodes){
 const guide=window.CVS_NOTES_STEP_BY_STEP[key];
 const text=JSON.stringify(nodes)+' '+JSON.stringify(guide);
 const terms=Object.entries(window.CVS_NOTE_GLOSSARY).filter(([term])=>{
  const escaped=term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  return new RegExp('(^|[^a-zA-Z])'+escaped+'([^a-zA-Z]|$)','i').test(text);
 });
 return `<div class="step-guide" data-step-section="${key}">
  <h4>Start with the idea</h4>
  <p class="step-intro">${esc(guide.intro)}</p>
  <ol class="step-explanation" aria-label="Step by step explanation">${guide.steps.map(step=>`<li>${esc(step)}</li>`).join('')}</ol>
  <aside class="memory-cue"><strong>Memory cue</strong><p>${esc(guide.cue)}</p></aside>
  ${terms.length?notesReveal('terms-'+key.replaceAll('/','-'),'Show terms in plain language',`<dl class="step-glossary">${terms.map(([term,definition])=>`<div><dt>${esc(term)}</dt><dd>${esc(definition)}</dd></div>`).join('')}</dl>`):''}
 </div>`;
}
function readingMCQ(key){
 const mcq=window.CVS_NOTES_STEP_BY_STEP[key]?.mcq;
 if(!mcq)return null;
 const bank=mcq.bankQuestionId&&BANK.find(q=>q.id===mcq.bankQuestionId);
 if(studyScope==='lectures'&&bank&&!inLectureScope(importedLinks[bank.id]))return null;
 return bank?{...mcq,question:bank.question,options:bank.options,answer:bank.answer,explanation:bank.explanation,reviewRequired:bank.reviewRequired,answerText:bank.answerText}:mcq;
}
function stepRecallMarkup(key){
 const mcq=readingMCQ(key);
 if(!mcq)return '';
 const id='step-answer-'+key.replaceAll('/','-');
 const correct=mcq.reviewRequired?mcq.answerText:mcq.answer.map(index=>String.fromCharCode(65+index)+'. '+mcq.options[index]).join(' / ');
 return `<div class="step-recall" data-reading-mcq="${key}"><h4>Quick MCQ</h4><p>${esc(mcq.question)}</p>
  <p class="hint">${mcq.reviewRequired?'Provisional study options · ungraded. The original answer is not verified.':mcq.answer.length>1?'Choose all correct answers.':'Choose one answer.'}</p>
  <div class="options">${mcq.options.map((option,index)=>`<label class="option"><input type="${mcq.answer.length>1?'checkbox':'radio'}" name="reading-${key}" value="${index}" data-reading-choice="${key}"><span><span class="letter">${String.fromCharCode(65+index)}.</span> ${esc(option)}</span></label>`).join('')}</div>
  <p id="reading-result-${key.replaceAll('/','-')}" class="reading-mcq-result" role="status"></p>
  ${notesReveal(id,mcq.reviewRequired?'Show provisional guidance':'Show answer & explanation',`<p><strong>${mcq.reviewRequired?'Provisional guidance — ungraded':'Correct answer'}</strong> · ${esc(correct)}</p>${plainParagraphs(mcq.explanation)}`)}</div>`;
}

const noteProgress = new Map();
let measureReadingProgress;
function readingState(lessonKey){
 lessonKey=notesReadingKey(lessonKey);
 if(!noteProgress.has(lessonKey)){
  const saved={percent:0,offset:null};
  try{
   const stored=JSON.parse(localStorage.getItem('cvs102-reading-v1:'+lessonKey));
   const percent=typeof stored==='number'?stored:stored?.percent;
   if(Number.isInteger(percent)&&percent>=0&&percent<=100)saved.percent=percent;
   if(Number.isFinite(stored?.offset))saved.offset=stored.offset;
   if(Number.isInteger(stored?.section)&&Number.isFinite(stored.inSection)){
    saved.section=stored.section;
    saved.inSection=stored.inSection;
   }
  }catch{}
  noteProgress.set(lessonKey,saved);
 }
 return noteProgress.get(lessonKey);
}
function trackReadingProgress(lessonKey){
 const state=readingState(lessonKey);
 const content=document.querySelector('#lecture-reading');
 const bar=document.querySelector('#lecture-progress');
 const label=document.querySelector('#lecture-progress-text');
 const badge=document.querySelector('#current-lecture-progress');
 const resume=document.querySelector('#resume-reading');
 const reset=document.querySelector('#reset-reading');
 const storageKey='cvs102-reading-v1:'+notesReadingKey(lessonKey);
 function updateControls(){
  bar.value=state.percent;
  label.textContent=state.percent+'%';
  badge.textContent=state.percent+'%';
  resume.disabled=reset.disabled=state.offset===null&&state.percent===0;
 }
 resume.onclick=()=>{
  const {top,height}=content.getBoundingClientRect();
  const section=state.section?document.getElementById('lecture-part-'+state.section):null;
  const offset=state.offset??(height*state.percent/100-window.innerHeight);
  const target=section?section.getBoundingClientRect().top+state.inSection:top+offset;
  window.scrollTo({top:Math.max(0,window.scrollY+target),behavior:'instant'});
 };
 reset.onclick=()=>{
  state.percent=0;
  state.offset=null;
  delete state.section;delete state.inSection;
  try{localStorage.removeItem(storageKey);}catch{}
  updateControls();
  window.scrollTo({top:0,behavior:'instant'});
 };
 measureReadingProgress=()=>{
  if(!content.isConnected||window.scrollY===0)return;
  const {top,height}=content.getBoundingClientRect();
  if(height<=0||top>=window.innerHeight)return;
  const offset=-top;
  const reached=Math.min(100,Math.floor(100*(window.innerHeight-top)/height));
  const percent=Math.max(state.percent,reached);
  if(offset===state.offset&&percent===state.percent)return;
  const changed=percent!==state.percent||state.offset===null;
  state.percent=percent;
  state.offset=offset;
  const anchor=[...content.children].find(section=>{
   const rect=section.getBoundingClientRect();
   return rect.top<=0&&rect.bottom>0;
  });
  state.section=anchor?Number(anchor.id.replace('lecture-part-','')):null;
  state.inSection=anchor?-anchor.getBoundingClientRect().top:null;
  try{localStorage.setItem(storageKey,JSON.stringify(state));}catch{}
  if(changed)updateControls();
 };
 updateControls();
}
window.addEventListener('scroll',()=>measureReadingProgress?.(),{passive:true});

function renderNotes(subject,requested,requestedSection){
 const {key:lessonKey,number,lesson}=getTopicUnit(subject,requested);
 const topic=lessonKey.split('/')[0];
 const links=lesson.links||[];
 const handbook=handbookSections();
 const category=handbook.flatMap(section=>section.categories)
  .find(item=>item.lessons.some(unit=>unit.key===lessonKey));
 const lessons=category.lessons;
 rememberTopic(topic,lessonKey,category.id);
 const route='#notes/'+topic+'/';
 const readingProgress=readingState(lessonKey).percent;
 const parts=lectureSections(lesson,lessonKey);
 const guides=figuresFor(topic,number,lessonKey);
 const reference=lectureReferences[lessonKey];
 const questionsBySection=new Map();
 for(const q of assignedQuestions(lessonKey)){
  const destination=notesDestination(q);
  const section=Number(destination.split('/')[2]);
  if(!questionsBySection.has(section))questionsBySection.set(section,[]);
  questionsBySection.get(section).push(q);
 }
 const questionCount=[...questionsBySection.values()].reduce((count,items)=>count+items.length,0);
 app.innerHTML=`<div class="intro"><div>
  <div class="eyebrow">Cardiovascular Basics II</div>
  <h1>Study by topic</h1>
  <p>Choose a topic from the <a href="${moduleHandbook}">102 module handbook</a>, read the notes, then practise the linked questions.</p>${topicCoverage()}
 </div><div class="notes-mode-control"><label for="notes-mode">Reading mode</label>
  <select id="notes-mode"><option value="step" ${notesMode==='step'?'selected':''}>Step by step</option><option value="ultra" ${notesMode==='ultra'?'selected':''}>Ultra short</option></select>
 </div></div>
 ${notesMode==='ultra'?'<p class="ultra-key">↑ increase · ↓ decrease · ≈ approximately · &gt; greater than · &lt; less than · w/ with · w/o without · + and. Expand abbreviations using “Show term definitions” in each section.</p>':''}
 ${lesson.imported&&['ultra','revision'].includes(notesMode)?`<details class="course-abbreviations"><summary>Abbreviations used in course notes</summary><dl>${Object.entries(window.CVS_COURSE_ABBREVIATIONS).map(([term,meaning])=>`<dt>${esc(term)}</dt><dd>${esc(meaning)}</dd>`).join('')}</dl></details>`:''}
 <div class="notes-layout">
  <aside class="card notes-picker">
   <label for="notes-subject">Module handbook topic</label>
   <select id="notes-subject">${handbook.map(section=>`<optgroup label="${esc(section.label)}">${section.categories.map(item=>`<option value="${item.id}" ${item.id===category.id?'selected':''}>${esc(item.label)}</option>`).join('')}</optgroup>`).join('')}</select>
   <h3 id="lecture-list-heading">Lectures and readings</h3>
   <nav id="notes-lecture" class="lecture-list" aria-labelledby="lecture-list-heading">
    <ol>${lessons.map(({lesson:item,key})=>{
     const current=key===lessonKey;
     const percent=readingState(key).percent;
     const progress=topicSummary(key);
     return `<li><a href="#notes/${key}/resume" ${current?'aria-current="page"':''}><span>${esc(item.title)}${progress.done?' <span class="topic-done">✓ Done</span>':progress.answered.length?' <span class="topic-done">In practice</span>':''}</span><small ${current?'id="current-lecture-progress"':''}>${percent||current?percent+'%':''}</small></a></li>`;
    }).join('')}</ol>
   </nav>
   ${category.related?.length?`<div class="module-related"><h3>Related notes</h3><ul>${category.related.map(([label,section])=>`<li><a href="#notes/${section}">${esc(label)}</a></li>`).join('')}</ul></div>`:''}
  </aside>
  <article class="notes-subject lecture-document ${notesMode==='ultra'?'ultra-notes':notesMode==='revision'?'revision-notes':''}" aria-labelledby="notes-heading">
   <div class="lecture-reading-progress">
    <label for="lecture-progress">Reading progress <span id="lecture-progress-text">${readingProgress}%</span></label>
    <progress id="lecture-progress" value="${readingProgress}" max="100"></progress>
    <div class="lecture-reading-actions">
     <button type="button" class="text-button" id="resume-reading">Resume reading</button>
     <button type="button" class="text-button" id="reset-reading">Reset progress</button>
    </div>
   </div>
   <div class="lecture-heading">
    <p class="eyebrow">${esc(category.label)} · ${lessons.findIndex(item=>item.key===lessonKey)+1} of ${lessons.length}</p>
    <h2 id="notes-heading">${esc(lesson.title)}</h2>
    <p class="hint">Course material · ${esc(lesson.source)}</p>
   ${lesson.supplement?`<p class="hint"><strong>Supplement</strong> · Grounded in retake materials or cited references.</p>`: ''}
    ${pdfReading[lessonKey]?`<p class="hint">Read alongside Cardiovascular_System.pdf · ${esc(pdfReading[lessonKey])}</p>`:''}
    ${reference?`<p class="hint"><a href="${reference[1]}">${esc(reference[0])}</a></p>`:''}
   </div>
   ${topicControls(lessonKey,questionCount)}
   <nav class="lecture-outline" aria-label="On this lecture">
    <h3>Contents</h3>
    <ol>${parts.map(([heading],i)=>`<li><a href="${route}${number}/${i+1}">${esc(heading)}</a></li>`).join('')}</ol>
    ${questionCount?`<a class="lecture-bank-link" href="${route}${number}/questions">Question bank · ${questionCount} linked</a>`:''}
   </nav>
   <div id="lecture-reading" class="lecture-sections">
    ${parts.map(([heading,nodes],index)=>{
     const figures=guides.filter(guide=>guide.section===index);
     const sectionQuestions=questionsBySection.get(index+1)||[];
     return `<section id="lecture-part-${index+1}" class="notes-section" aria-labelledby="lecture-heading-${index+1}">
      <h3 id="lecture-heading-${index+1}"><span class="lecture-section-number">${index+1}.</span> ${esc(heading)}</h3>
      ${notesMode==='step'?stepByStepMarkup(lessonKey+'/'+(index+1),nodes):['ultra','revision'].includes(notesMode)?ultraSectionHelp(lessonKey+'/'+(index+1),nodes):''}
      <div class="lecture-section-body">
       <div class="lecture-prose">${notesMode==='ultra'&&window.CVS_EXAM_REVISION?.sections[lessonKey+'/'+(index+1)]?revisionSectionMarkup(lessonKey+'/'+(index+1),nodes):lectureBlocks(lesson.imported&&notesMode==='step'?nodes.filter(([kind])=>kind!=='text'):nodes)}</div>
       ${figures.length?`<div class="lecture-figures" aria-label="Figures for ${esc(heading)}">${figures.map(lectureFigure).join('')}</div>`:''}
      </div>
      ${bankConceptNotes(sectionQuestions)}
      ${notesMode==='step'?stepRecallMarkup(lessonKey+'/'+(index+1)):''}
      ${sectionQuestions.length?`<div class="section-bank">${notesReveal('note-questions-'+(index+1),'Show questions ('+sectionQuestions.length+')',sectionQuestions.map(lectureQuestion).join(''),requestedSection===String(index+1))}</div>`:''}
     </section>`;
    }).join('')}
   </div>
   ${questionCount?`<section id="lecture-bank" class="notes-section quick-review" aria-labelledby="lecture-bank-title">
    <h3 id="lecture-bank-title">Questions by section · ${questionCount}</h3>
    <ul>${[...questionsBySection.keys()].sort((a,b)=>a-b).map(section=>`<li><a href="${route}${number}/${section}">${esc(parts[section-1][0])} · ${questionsBySection.get(section).length}</a></li>`).join('')}</ul>
   </section>`:''}
   ${links.length?`<section class="notes-section notes-sources">
    <h3>Sources and further reading</h3>
    <ul>
     ${links.map(([label,path])=>`<li><a href="${path}">${esc(label)}</a></li>`).join('')}
    </ul>
   </section>`: ''}
   ${topicControls(lessonKey,questionCount)}
  </article>
 </div>`;
 document.querySelector('#notes-mode').onchange=event=>{
  measureReadingProgress?.();
  measureReadingProgress=undefined;
  notesMode=event.target.value==='ultra'?'ultra':'step';
  try{localStorage.setItem('cvs102-notes-mode-v1',notesMode);}catch{}
  render();
  focusMain();
  document.getElementById('resume-reading')?.click();
 };
 document.querySelector('#notes-subject').onchange=event=>{
  const selected=handbook.flatMap(section=>section.categories).find(item=>item.id===event.target.value);
  const previous=savedTopic('module:'+selected.id);
  const target=selected.lessons.find(unit=>unit.key===previous)||selected.lessons[0];
  navigate('#notes/'+target.key+'/resume');
 };
 document.querySelector('#notes-file-search')?.addEventListener('input',event=>{const term=event.target.value.trim().toLocaleLowerCase();document.querySelectorAll('.course-file-list li').forEach(item=>{item.hidden=!item.textContent.toLocaleLowerCase().includes(term);});});
 const picker=document.querySelector('#notes-lecture');
 const currentLink=picker.querySelector?.('[aria-current="page"]');
 if(currentLink)picker.scrollTop=Math.max(0,currentLink.offsetTop-(picker.clientHeight-currentLink.offsetHeight)/2);
 trackReadingProgress(lessonKey);
 document.querySelectorAll('[data-reading-choice]').forEach(input=>{
  input.onchange=()=>{
   const key=input.dataset.readingChoice;
   const mcq=readingMCQ(key);
   if(mcq.reviewRequired){document.getElementById('reading-result-'+key.replaceAll('/','-')).textContent='Ungraded. Compare the provisional guidance and the missing source information; no correct/incorrect result is assigned.';return;}
   const selected=Array.from(document.querySelectorAll('[data-reading-choice]')).filter(choice=>choice.dataset.readingChoice===key&&choice.checked).map(choice=>Number(choice.value)).sort();
   const right=selected.join(',')===[...mcq.answer].sort().join(',');
   document.getElementById('reading-result-'+key.replaceAll('/','-')).textContent=right?'Correct. Read the explanation to check your reasoning.':'Review your choice and compare it with the explanation.';
  };
 });
 document.querySelectorAll('[data-notes-reveal]').forEach(button=>{
  button.onclick=()=>setNotesPanel(button,button.getAttribute('aria-expanded')!=='true');
 });
}
function renderSetup(){
 const available=pool();
 app.innerHTML=`<div class="intro"><div><div class="eyebrow">A little practice. A stronger foundation.</div><h1>Make this session yours.</h1><p class="sub">Choose your question count and mix, or <a href="#notes">study one topic at a time</a>.</p></div><div class="pill"><strong>${BANK.length}</strong> questions · <strong>${importedSourceCount}</strong> imported sources</div></div>
 ${quiz?`<div class="note" style="margin:0 0 22px">Your ${quiz.ids.length}-question ${quiz.mode==='exam'?'exam':quiz.mode==='flashcards'?'flashcard session':'session'} is saved on this device. <button class="text-button" id="resume">Resume session →</button><button class="text-button" id="clear-session">Clear session</button></div>`:''}
 <div class="setup-grid"><section class="card" aria-label="Quiz configuration">${studyModeOptions()}<div class="total-row"><div><h2><span class="step">1</span>Your question count</h2><p>Up to ${available.length} available with these settings</p></div><label><span class="sr-only" hidden>Total questions</span><input id="total" class="total-input" aria-label="Total questions" type="number" min="1" max="${available.length}" value="${total}"></label></div>${sessionOptions()}<div class="section-label"><h2><span class="step">2</span>Choose your topic mix</h2><div><button class="text-button" id="default-mix">Use 52-question mix</button><button class="text-button" id="balance">Balance for me</button><button class="text-button" id="weak-mix" ${hasWeakTopics()?'':'disabled'}>Focus weak topics</button></div></div><p class="sub" style="font-size:12px">Topic counts must add up to your total.</p><div>${C.topics.map((t,i)=>{const max=available.filter(q=>q.topic===t).length;return `<div class="topic-row"><span class="topic-icon" style="--tint:${tints[i]};--tone:${tones[i]}">${icons[i]}</span><label class="topic-name" for="count-${t}">${display(t)}<small>${max} available</small></label><div class="stepper"><button data-topic="${t}" data-delta="-1" aria-label="Fewer ${display(t)} questions">−</button><input id="count-${t}" data-count="${t}" aria-label="${display(t)} question count" type="number" min="0" max="${max}" value="${counts[t]}"><button data-topic="${t}" data-delta="1" aria-label="More ${display(t)} questions">+</button></div></div>`}).join('')}</div></section><aside class="card summary"><div class="eyebrow">Your session</div><h2>A plan for your practice</h2><div id="allocation"></div><div class="settings"><label class="check"><input id="unique" type="checkbox" ${unique?'checked':''}>Avoid exact repeated questions</label><label class="check"><input id="review" type="checkbox" ${includeReview?'checked':''}>Include items needing review <span title="These stay ungraded">ⓘ</span></label></div><div id="validation" role="status" aria-live="polite"></div><button class="primary wide" id="start">${START_LABELS[quizMode]} →</button><p class="hint">Your settings and session save on this device. Bookmarks and completed history are kept when you clear a session.</p></aside></div><div class="note">The <a href="#database">question database</a> includes ${importedSourceCount} imported sources and labelled ChatGPT-made lecture practice. Incomplete prompts and disputed keys stay available there. Review items are ungraded when included in a quiz.</div>`;
 document.querySelector('#total').addEventListener('input',e=>{total=Number(e.target.value);updateAllocation()});
 document.querySelectorAll('[data-count]').forEach(el=>el.addEventListener('input',()=>{counts[el.dataset.count]=Number(el.value);updateAllocation()}));
 document.querySelectorAll('[data-delta]').forEach(el=>el.onclick=()=>{const t=el.dataset.topic,max=available.filter(q=>q.topic===t).length;counts[t]=Math.min(max,Math.max(0,counts[t]+Number(el.dataset.delta)));document.getElementById(`count-${t}`).value=counts[t];updateAllocation()});
 document.querySelector('#default-mix').onclick=()=>{total=Math.min(DEFAULT_TOTAL,available.length);counts=C.distribute(total,available);renderSetup()};
 document.querySelector('#balance').onclick=()=>{counts=C.distribute(total,available);renderSetup()};
 for(const id of ['unique','review'])document.querySelector('#'+id).onchange=e=>{if(id==='unique')unique=e.target.checked;else includeReview=e.target.checked;const p=pool();total=Math.min(total,p.length);counts=C.distribute(total,p);renderSetup()};
 bindSessionOptions();document.querySelector('#start').onclick=()=>{try{startQuiz(buildQuestions(),quizMode)}catch(e){document.querySelector('#validation').textContent=e.message}};
 if(quiz){document.querySelector('#resume').onclick=()=>navigate(quiz.completed?'#results':'#quiz');document.querySelector('#clear-session').onclick=()=>{quiz=null;persist();renderSetup();focusMain()};}updateAllocation();
}
function updateAllocation(){persistSetup();const sum=C.topics.reduce((n,t)=>n+counts[t],0),errors=C.validate(total,counts,pool());document.querySelector('#allocation').innerHTML=`<div class="summary-total">${sum}<small> / ${total}</small></div><div class="summary-description">${sum===total?'Your topic mix is ready.':sum<total?`${total-sum} more to allocate`:`Remove ${sum-total} questions`}</div><div class="progress"><span style="width:${Math.min(100,total>0?sum/total*100:0)}%"></span></div>${C.topics.filter(t=>counts[t]).map(t=>`<div class="summary-line"><span>${display(t)}</span><strong>${counts[t]}</strong></div>`).join('')}`;document.querySelector('#validation').innerHTML=errors.map(e=>`<p class="error">${esc(e)}</p>`).join('');document.querySelector('#start').disabled=errors.length>0;}
function saveStudy(){try{S.save(localStorage,studyData);const el=document.querySelector('#storage-warning');if(el)el.hidden=true;}catch{const el=document.querySelector('#storage-warning');if(el){el.hidden=false;el.textContent='This browser could not save your study data. Keep this page open; check available device storage or browser privacy settings.';}}}
function stats(){return S.metrics(studyData.attempts,C.topics)}
function hasWeakTopics(){return C.topics.some(t=>stats().byTopic[t].weak)}
function bookmarkMarkup(q){const saved=studyData.bookmarks.includes(q.id);return `<button class="text-button bookmark" data-bookmark="${esc(q.id)}" aria-pressed="${saved}">${saved?'★ Bookmarked':'☆ Bookmark'}</button>`}
function bindBookmarks(){document.querySelectorAll('[data-bookmark]').forEach(el=>el.onclick=()=>{const id=el.dataset.bookmark,i=studyData.bookmarks.indexOf(id);if(i<0)studyData.bookmarks.push(id);else studyData.bookmarks.splice(i,1);saveStudy();if(location.hash==='#bookmarks'||(location.hash==='#database'&&db.status==='bookmarked'))renderDBResults();else{const saved=studyData.bookmarks.includes(id);el.textContent=saved?'★ Bookmarked':'☆ Bookmark';el.setAttribute('aria-pressed',String(saved));}})}
function studyModeOptions(){
 const descriptions={
  practice:'Get feedback after each answer',
  flashcards:'Reveal the answer and explanation',
  exam:'See answers at the end'
 };
 return `<fieldset class="study-mode"><legend>Choose a study mode</legend>
  <div class="study-mode-choices">
   ${Object.entries(MODE_LABELS).map(([mode,label])=>`<label class="study-mode-choice">
    <input type="radio" name="quiz-mode" id="mode-${mode}" value="${mode}" ${quizMode===mode?'checked':''}>
    <span><strong>${label}</strong><small>${descriptions[mode]}</small></span>
   </label>`).join('')}
  </div>
 </fieldset>`;
}
function sessionOptions(){return `<div class="session-options"><div class="session-mode" ${quizMode!=='exam'?'hidden':''}><label>Time limit (minutes)<input id="exam-minutes" aria-label="Exam time limit in minutes" type="number" min="0" max="720" value="${timerMinutes}"><small>0 = no timer</small></label></div><label class="check"><input type="checkbox" id="bookmarks-only" ${bookmarksOnly?'checked':''}>Use bookmarked questions only (${studyData.bookmarks.length} saved)</label><label class="check"><input type="checkbox" id="prioritize-missed" ${prioritizeMissed?'checked':''}>Prioritize previously missed questions within my topic mix</label><p class="hint">Weak topics use your latest 10 completed attempts: at least 5 scored answers and accuracy below 70%. <a href="#progress">See your progress</a>.</p></div>`}
function bindSessionOptions(){
 document.querySelectorAll('[name="quiz-mode"]').forEach(input=>{
  input.onchange=()=>{
   quizMode=input.value;
   renderSetup();
   document.getElementById(input.id).focus({preventScroll:true});
  };
 });
 document.querySelector('#exam-minutes').oninput=e=>{timerMinutes=Number(e.target.value);persistSetup()};document.querySelector('#bookmarks-only').onchange=e=>{bookmarksOnly=e.target.checked;const available=pool();total=Math.min(Math.max(1,total),available.length);counts=C.distribute(total,available);renderSetup()};document.querySelector('#prioritize-missed').onchange=e=>{prioritizeMissed=e.target.checked;persistSetup()};document.querySelector('#weak-mix').onclick=()=>{const mix=S.weakMix(total,pool(),C.topics,stats());if(mix){counts=mix;prioritizeMissed=true;renderSetup()}};}
function buildQuestions(){const available=pool(),errors=C.validate(total,counts,available);if(quizMode==='exam'&&(!Number.isInteger(timerMinutes)||timerMinutes<0||timerMinutes>720))errors.push('Use a whole-number time limit from 0 to 720 minutes.');if(errors.length)throw Error(errors.join(' '));if(!prioritizeMissed)return C.build(total,counts,available);const scored=stats();return C.shuffle(C.topics.flatMap(t=>S.prioritize(available.filter(q=>q.topic===t),scored).slice(0,counts[t])));}
function startQuiz(qs,mode='practice'){quiz={attemptId:`${Date.now()}-${Math.random().toString(36).slice(2)}`,ids:qs.map(q=>q.id),index:0,responses:{},startedAt:new Date().toISOString(),completed:false,mode,deadline:mode==='exam'&&timerMinutes>0?Date.now()+timerMinutes*60000:null};persist();navigate('#quiz');focusMain()}
function current(){return BANK.find(q=>q.id===quiz.ids[quiz.index])}
function response(q){
 const saved=quiz.responses[q.id];
 if(!saved)return {selected:[],text:'',submitted:false,result:null,wordingVersion:q.wordingRevision?.version||0};
 return q.reviewRequired?{...saved,result:null,selfAssessed:false}:saved;
}
function sourceMarkup(q){
 if(generatedQuestion(q))return `<p class="source-line">${generatedBadge(q)} · Written for extra practice using the linked study notes.<br>${esc(q.noteSource)} · ${esc(q.noteSection)}</p>`;

 const reviewed=q.keyReview?`${esc(q.keyReview.sourceFile)} · page ${q.keyReview.page} · Q${q.keyReview.pdfQuestion}`:'';
 const origin=q.reviewRequired?'Provisional study guidance · ungraded; confirmation needed':q.wordingRevision?`Rewritten study question · original version retained in the question database’s source details.${reviewed?`<br>Original question reviewed with ${reviewed}`:''}`:q.keyReview?`Reviewed with ${reviewed} · ${q.quizEligible?(q.keyReview.gradingBasis==='best-listed-course-answer'?'Graded · best-listed course answer; see explanation':q.answer?.length>1?'Graded · choose all correct answers':'Ready for scored practice'):'Ungraded; see qualification'}`:!q.answerOrigin?'Answer pending review':q.answerOrigin==='study-answer'?'Answer added as a study explanation':q.answerOrigin==='companion-key'?'Answer from supplied study materials':'Reviewed study answer';
 return `<div class="source-line"><span>${esc(q.source)}${q.source.endsWith('.pdf')?` · page ${q.page}`:''} · Q${esc(q.sourceQuestion)}</span><br>${origin} · ${q.explanationOrigin==='source'?'Explanation from source':'Added study explanation'}${q.sourceUrl?`<br><a href="${esc(q.sourceUrl)}" target="_blank" rel="noopener">Original quiz source</a>`:''}${q.references.length?`<br>${q.references.map((r,i)=>`<a href="${esc(r)}" target="_blank" rel="noopener">Supporting reference ${i+1} ↗</a>`).join(' · ')}`:''}</div>`;
}
function sourceRecordMarkup(q){
 if(generatedQuestion(q))return `<details class="source-line"><summary>Question provenance</summary><p>Written by ChatGPT for lecture practice · ${esc(q.id)}</p></details>`;

 const originalKey=q.sourceAnswer?.length?letters(q.sourceAnswer):q.sourceAnswerText||'Not supplied';
 return `<details class="source-line"><summary>Source key & record details</summary><p>ID: ${esc(q.id)}<br>Original source key (retained; may be flawed): ${esc(originalKey)}<br>Exact-repeat group: ${esc(q.duplicateGroup)}<br>Quiz status: ${q.quizEligible?'Ready':'Retained for review; ungraded'}</p>${q.wordingRevision?`<p><strong>Rewritten for clarity.</strong> ${esc(q.wordingRevision.reason)} The original version below is superseded and is not used for scoring.</p>`:''}${q.sourceQuestionText?`<p><strong>Original wording:</strong> ${esc(q.sourceQuestionText)}</p>`:''}${q.sourceOptions?.length?`<p><strong>Original answer choices:</strong></p><ol type="A">${q.sourceOptions.map(option=>`<li>${esc(option)}</li>`).join('')}</ol>`:''}${q.keyReview?`<p><strong>Supplied study key for the original question:</strong> ${esc(q.keyReview.providedAnswer)}<br>${esc(q.keyReview.providedExplanation)}</p>`:''}${q.sourceExplanation?`<p><strong>Original source explanation:</strong> ${esc(q.sourceExplanation)}</p>`:''}${q.wordingRevision?`<p><strong>Study explanation before the wording repair:</strong> ${esc(q.wordingRevision.previousRecord.explanation)}</p>`:''}${q.additionalSourceView?`<p>Additional source: ${esc(q.additionalSourceView.source)} · ${esc(q.additionalSourceView.note)} <a href="${esc(q.additionalSourceView.image)}" target="_blank" rel="noopener"><img class="question-image" src="${esc(q.additionalSourceView.image)}" alt="Duplicate original exam source view" loading="lazy"></a></p>`:''}${q.sourceImage?`<p><a href="${esc(q.sourceImage)}" target="_blank" rel="noopener"><img class="question-image" src="${esc(q.sourceImage)}" alt="Original source screenshot; may show source answer markings" loading="lazy"></a></p>`:''}${q.alignmentReview?`<p><strong>Alignment audit:</strong> ${esc(q.alignmentReview.reasons.join(' '))}</p>`:''}</details>`;
}

const studyVisuals=new Map();
function studySchematicMarkup(rows,caption){
 return `<figure class="study-visual study-schematic">
   <figcaption>${esc(caption)}</figcaption>
   ${rows.map(row=>`<ol class="diagram-flow">${row.map((label,index)=>`<li>
    ${index?'<span class="diagram-arrow" aria-hidden="true">→</span>':''}
    <span class="diagram-node">${esc(label)}</span>
   </li>`).join('')}</ol>`).join('')}
  </figure>`;
}
function studyVisualMarkup(question){
 const visual=studyVisuals.get(question.id);
 if(!visual){
  const rows=window.STUDY_DIAGRAMS.get(question.id);
  return rows?.length?studySchematicMarkup(rows,'Study diagram'):'';
 }
 return `<figure class="study-visual">
  <a href="${esc(visual.source)}" target="_blank" rel="noopener noreferrer">
   <img src="${esc(visual.image)}" alt="${esc(visual.alt)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">
  </a>
  <figcaption>${esc(visual.caption)}
   <small><a href="${esc(visual.source)}" target="_blank" rel="noopener noreferrer">Image source</a> ·
   <a href="${esc(visual.license)}" target="_blank" rel="noopener noreferrer">${esc(visual.credit)}</a></small>
  </figcaption>
 </figure>`;
}
function explanationMarkup(question){
 const cue=question.memoryTrick||window.CVS_QUESTION_MEMORY?.[question.id];
 return `<div class="study-explanation">
  <div><strong>Why this answer fits</strong>${plainParagraphs(question.explanation)}
  ${cue?`<aside class="memory-cue"><strong>Memory trick</strong><p>${esc(cue)}</p></aside>`:''}</div>
  ${studyVisualMarkup(question)}
 </div>${questionNoteLink(question)}`;
}
function canSelfAssess(q){
 return !q.reviewRequired&&quiz.mode==='flashcards';
}
function flashcardPrompt(q){
 const choices=q.options.length
  ? `<details class="question-nav"><summary>Show answer choices</summary><ol type="A">${q.options.map(option=>`<li>${esc(option)}</li>`).join('')}</ol></details>`
  : '';
 return `<p class="hint">Try recalling the answer, then reveal it when you’re ready.</p>${choices}`;
}
function answerMarkup(q,r){const result=r.result,review=q.reviewRequired;return `<div class="answer-box ${review?'review':result===false?'wrong':''}" id="answer-feedback" tabindex="-1" role="status"><h3>${review?'Review this source item':result===true?'Correct. Nicely done.':result===false?'A chance to learn.':'Compare your answer'}</h3>${r.text?`<p><strong>Your answer:</strong> ${esc(r.text)}</p>`:r.selected.length?`<p><strong>Your answer:</strong> ${letters(r.selected)}</p>`:''}<p><strong>${review?'Source / study answer':'Correct answer'}:</strong> ${esc(answerLabel(q))}</p>${explanationMarkup(q)}${q.issue?`<p><strong>Source issue:</strong> ${esc(q.issue)}</p>`:''}${canSelfAssess(q)?selfAssessmentMarkup(q,r):''}</div>`}
function selfAssessmentMarkup(q,r){return `<p>How did you do?${r.result!==null?` Saved: ${r.result?'I knew it':'Need more practice'}`:''}</p><button class="secondary" data-self="false" data-question="${esc(q.id)}">Need more practice</button> <button class="secondary" data-self="true" data-question="${esc(q.id)}">I knew it</button>`}
function bindSelfAssessment(){document.querySelectorAll('[data-self]').forEach(el=>el.onclick=()=>{const q=BANK.find(q=>q.id===el.dataset.question),r=response(q);r.result=el.dataset.self==='true';r.selfAssessed=true;quiz.responses[q.id]=r;persist();if(quiz.completed){recordCompletedAttempt();renderResults()}else renderQuiz();})}
function questionNavigator(){
 const flashcards=quiz.mode==='flashcards';
 const doneLabel=flashcards?'reviewed':'answered';
 const pendingLabel=flashcards?'unreviewed':'unanswered';
 const reviewed=quiz.ids.filter(id=>quiz.responses[id]?.submitted).length;
 const buttons=quiz.ids.map((id,index)=>{
  const submitted=quiz.responses[id]?.submitted;
  return `<button class="${submitted?'answered':''} ${index===quiz.index?'current':''}" data-jump="${index}" aria-label="Go to ${flashcards?'card':'question'} ${index+1}, ${submitted?doneLabel:pendingLabel}">${index+1}</button>`;
 }).join('');
 return `<details class="question-nav"><summary>${flashcards?'Card':'Question'} navigator · ${reviewed} / ${quiz.ids.length} ${doneLabel}</summary><div>${buttons}</div></details>`;
}
function renderQuiz(){
 const q=current();if(!q){navigate('#setup');return}
 const r=response(q);
 const exam=quiz.mode==='exam',flashcards=quiz.mode==='flashcards',complete=quiz.ids.filter(id=>quiz.responses[id]?.submitted).length,reveal=!exam&&r.submitted;
 app.innerHTML=`<section class="quiz-shell"><div class="quiz-top"><a href="#setup">← Quiz setup</a><span>${modeLabel(quiz.mode)} · ${complete} of ${quiz.ids.length} ${flashcards?'reviewed':'answered'} ${exam&&quiz.deadline?'<strong id="exam-clock" class="exam-clock"></strong>':''}</span></div><div class="progress"><span style="width:${complete/quiz.ids.length*100}%"></span></div><div class="card quiz-card"><div class="quiz-top"><span class="tag">${display(q.topic)}</span><span>${flashcards?'CARD':'QUESTION'} ${quiz.index+1} / ${quiz.ids.length}</span></div>${bookmarkMarkup(q)}${generatedBadge(q)}${q.reviewRequired?'<span class="tag warn">Source needs review · ungraded</span>':q.wordingRevision?'<span class="tag">Rewritten for clarity</span>':''}<h1 class="quiz-heading">${esc(q.question)}</h1>${q.image?`<img class="question-image" src="${q.image}" alt="Question figure from the supplied source">`:''}<div id="response">${flashcards?flashcardPrompt(q):!q.options.length?'<p class="review-note">This original recollection is incomplete and stays ungraded. Review its explanation; no answer selection is required.</p>':`<p class="hint" style="margin-bottom:12px">${q.answer&&q.answer.length>1?'Choose all correct answers.':'Choose one answer.'}</p><div class="options">${q.options.map((o,i)=>`<label class="option ${reveal&&q.quizEligible&&q.answer?.includes(i)?'correct':reveal&&q.quizEligible&&r.selected.includes(i)&&!q.answer?.includes(i)?'incorrect':''}"><input name="answer" type="${q.answer?.length>1?'checkbox':'radio'}" value="${i}" ${r.selected.includes(i)?'checked':''} ${reveal?'disabled':''}><span><span class="letter">${String.fromCharCode(65+i)}.</span> ${esc(o)}</span></label>`).join('')}</div>`}</div>${reveal?answerMarkup(q,r):''}<div class="quiz-actions"><button class="secondary" id="previous" ${quiz.index===0?'disabled':''}>← Previous</button><div>${exam?`<button class="primary" id="exam-next">${quiz.index===quiz.ids.length-1?'Submit exam':'Save & next →'}</button>`:!r.submitted?`<button class="primary" id="check">${flashcards?'Reveal answer':'Check answer'}</button>`:`<button class="primary" id="next">${quiz.index===quiz.ids.length-1?'Finish session':flashcards?'Next card →':'Next question →'}</button>`}</div></div><p id="quiz-error" class="error" role="alert"></p>${questionNavigator()}${exam?'<p class="hint">Answers and explanations appear after you submit. The timer continues if you leave or reload.</p>':sourceMarkup(q)}<button class="text-button" id="finish">${exam?'End exam early':'Finish & review session'}</button><p class="hint">Only attempts with all ${quiz.ids.length} questions ${flashcards?'reviewed':'answered'} enter your history.</p></div></section>`;
 document.querySelector('#previous').onclick=()=>{quiz.index--;persist();renderQuiz();focusMain()};
 document.querySelectorAll('[data-jump]').forEach(el=>el.onclick=()=>{quiz.index=Number(el.dataset.jump);persist();renderQuiz();focusMain()});
 document.querySelectorAll('input[name=answer]').forEach(el=>el.onchange=()=>{const saved=response(q);saved.selected=[...document.querySelectorAll('input[name=answer]:checked')].map(x=>Number(x.value));if(exam){saved.submitted=saved.selected.length>0;saved.result=null;}quiz.responses[q.id]=saved;persist()});
 if(exam)document.querySelector('#exam-next').onclick=()=>{const saved=response(q);if(q.reviewRequired&&!q.options.length){saved.submitted=true;saved.result=null;quiz.responses[q.id]=saved;persist();}if(!saved.submitted){document.querySelector('#quiz-error').textContent='Answer this question first, or use the navigator to return later.';return}if(quiz.index===quiz.ids.length-1){if(!S.isComplete(quiz)){document.querySelector('#quiz-error').textContent=`Answer the remaining ${quiz.ids.filter(id=>!quiz.responses[id]?.submitted).length} questions before submitting.`;return}finish('submitted')}else{quiz.index++;persist();renderQuiz();focusMain()}};
 else if(!r.submitted)document.querySelector('#check').onclick=()=>{
  const saved=response(q);
  if(!flashcards&&q.options.length&&!saved.selected.length){
   document.querySelector('#quiz-error').textContent='Select an answer first.';
   return;
  }
  saved.submitted=true;
  saved.result=flashcards?null:C.grade(q,saved.selected);
  quiz.responses[q.id]=saved;
  persist();
  renderQuiz();
  if(flashcards)document.querySelector('#answer-feedback').focus();
 };
 else document.querySelector('#next').onclick=()=>{if(quiz.index===quiz.ids.length-1)finish('submitted');else{quiz.index++;persist();renderQuiz();focusMain()}};
 document.querySelector('#finish').onclick=()=>finish('ended-early');bindBookmarks();bindSelfAssessment();updateExamClock();
}
function recordCompletedAttempt(){const attempt=S.makeAttempt(quiz,BANK);if(attempt){const existing=studyData.attempts.some(item=>item.id===attempt.id),superseded=quiz.ids.some(id=>{const q=BANK.find(item=>item.id===id);return q.wordingRevision&&quiz.responses[id]?.wordingVersion!==q.wordingRevision.version;});if(existing&&superseded)return true;studyData=S.record(studyData,attempt);saveStudy();return true}return false}
function finish(reason='submitted'){quiz.completed=true;quiz.finishedAt=quiz.finishedAt||new Date().toISOString();quiz.finishReason=reason;if(quiz.mode==='exam')for(const id of quiz.ids){const q=BANK.find(q=>q.id===id),r=response(q);if(r.submitted){r.result=C.grade(q,r.selected);quiz.responses[id]=r;}}persist();recordCompletedAttempt();navigate('#results');focusMain()}
function updateExamClock(){if(!quiz||quiz.mode!=='exam'||quiz.completed||!quiz.deadline)return;const left=Math.max(0,Math.ceil((quiz.deadline-Date.now())/1000)),el=document.querySelector('#exam-clock');if(el)el.textContent=` · ${Math.floor(left/60)}:${String(left%60).padStart(2,'0')} left`;if(!left)finish('timeout')}
function renderResults(){
 const flashcards=quiz.mode==='flashcards';
 const qs=quiz.ids.map(id=>BANK.find(q=>q.id===id)),responses=qs.map(q=>response(q)),graded=responses.filter(r=>r.submitted&&typeof r.result==='boolean'),correct=graded.filter(r=>r.result).length,answered=responses.filter(r=>r.submitted).length,missed=qs.filter(q=>response(q).result===false),complete=S.isComplete(quiz);
 app.innerHTML=`<section class="quiz-shell"><div class="result-hero"><div class="eyebrow">${modeLabel(quiz.mode)} review${quiz.finishReason==='timeout'?' · time expired':''}</div><h1>Every question moves you forward.</h1><div class="result-score">${correct}<small> / ${graded.length}</small></div><p class="sub" style="margin:auto">Correct among graded answers. Your optional self-ratings count toward this score.</p><p class="hint">${answered} / ${qs.length} ${flashcards?'reviewed':'answered'} · ${responses.filter(r=>r.submitted&&r.result===null).length} ungraded</p><p class="note">${complete?`All questions ${flashcards?'reviewed':'answered'}. This attempt is saved in your history.`:'This partial attempt is not included in your history or graph.'} <a href="#progress">My progress →</a> · <a href="#notebook">Mistake notebook →</a></p></div><div class="card"><h2>Your topic breakdown</h2>${C.topics.filter(t=>qs.some(q=>q.topic===t)).map(t=>{const items=qs.filter(q=>q.topic===t),g=items.filter(q=>typeof response(q).result==='boolean'),right=g.filter(q=>response(q).result).length;return `<div class="topic-row"><span class="topic-name">${display(t)}<small>${items.length} questions in this session</small></span><strong>${right} / ${g.length} graded</strong></div>`}).join('')}<div class="quiz-actions"><a class="secondary" href="#setup" style="text-decoration:none">Build another quiz</a><button class="primary" id="retry" ${missed.length?'':'disabled'}>Retry missed (${missed.length})</button>${!complete&&quiz.mode!=='exam'?`<button class="secondary" id="continue-partial">${flashcards?'Continue unreviewed cards':'Continue unanswered questions'}</button>`:''}</div><div class="result-list"><h2>Review your questions</h2>${qs.map(q=>{const r=response(q);return `<details><summary>${r.result===true?'✓':r.result===false?'↺':'○'} ${esc(q.question)}</summary>${bookmarkMarkup(q)}${r.text?`<p><strong>Your answer:</strong> ${esc(r.text)}</p>`:r.selected.length?`<p><strong>Your answer:</strong> ${letters(r.selected)}</p>`:''}<p><strong>${q.reviewRequired?'Source / study answer':'Answer'}:</strong> ${esc(answerLabel(q))}</p>${explanationMarkup(q)}${r.submitted&&canSelfAssess(q)?selfAssessmentMarkup(q,r):''}${q.issue?`<p class="review-note">${esc(q.issue)}</p>`:''}${sourceMarkup(q)}</details>`}).join('')}</div></div></section>`;
 document.querySelector('#retry').onclick=()=>startQuiz(C.shuffle(missed),flashcards?'flashcards':'practice');if(document.querySelector('#continue-partial'))document.querySelector('#continue-partial').onclick=()=>{quiz.completed=false;quiz.finishedAt=null;quiz.index=quiz.ids.findIndex(id=>!quiz.responses[id]?.submitted);persist();navigate('#quiz');focusMain()};bindBookmarks();bindSelfAssessment();
}
function historyChart(attempts){const width=Math.max(760,attempts.length*45+100),height=280,left=50,right=25,top=20,bottom=45,plotH=height-top-bottom,plotW=width-left-right,point=(a,i)=>({x:left+(attempts.length===1?plotW/2:i*plotW/(attempts.length-1)),y:top+(100-a.percent)/100*plotH});const scored=attempts.map((a,i)=>({a,i})).filter(({a})=>a.percent!==null);return `<div class="history-chart"><svg viewBox="0 0 ${width} ${height}" style="min-width:${width}px" role="img" aria-label="Graded accuracy for each fully completed attempt. All values are also listed in the table below."><title>Accuracy across all fully completed attempts</title>${[0,25,50,75,100].map(p=>`<line x1="${left}" y1="${top+(100-p)/100*plotH}" x2="${width-right}" y2="${top+(100-p)/100*plotH}" stroke="#e2e8f0"/><text x="${left-8}" y="${top+(100-p)/100*plotH+4}" text-anchor="end" font-size="11" fill="#69788e">${p}%</text>`).join('')}<polyline points="${scored.map(({a,i})=>{const p=point(a,i);return `${p.x},${p.y}`}).join(' ')}" fill="none" stroke="#a5bddd" stroke-width="2"/>${scored.map(({a,i})=>{const p=point(a,i);return `<circle cx="${p.x}" cy="${p.y}" r="5" fill="${MODE_COLORS[a.mode]||MODE_COLORS.practice}"><title>Attempt ${i+1}: ${Math.round(a.percent)}%, ${a.correct}/${a.graded} scored, ${a.total} questions, ${esc(a.mode)}</title></circle>`}).join('')}${attempts.map((a,i)=>`<text x="${point(a,i).x}" y="${height-23}" font-size="10" text-anchor="middle" fill="#69788e">${i+1}</text>`).join('')}<text x="${width/2}" y="${height-4}" font-size="11" text-anchor="middle" fill="#69788e">Completed attempt</text></svg></div>`}
function renderProgress(){const all=studyData.attempts,attempts=all.filter(a=>historyMode==='all'||a.mode===historyMode),m=stats(),scored=attempts.reduce((n,a)=>n+a.graded,0),correct=attempts.reduce((n,a)=>n+a.correct,0);app.innerHTML=`<div class="intro"><div><div class="eyebrow">Your learning over time</div><h1>Every completed attempt counts.</h1><p class="sub">History is saved on this device. Only attempts with every question answered or every flashcard revealed appear here; Clear session keeps this history and your bookmarks.</p></div><a class="secondary" href="#setup">Build a quiz →</a></div><div class="stat-grid"><div class="stat"><b>${all.length}</b><small>Fully completed attempts</small></div><div class="stat"><b>${all.reduce((n,a)=>n+a.total,0)}</b><small>Questions completed</small></div><div class="stat"><b>${scored?Math.round(correct/scored*100)+'%':'—'}</b><small>Graded accuracy · selected mode</small></div><div class="stat"><b>${studyData.bookmarks.length}</b><small>Bookmarked questions</small></div></div><section class="card"><div class="section-label"><h2>Your attempt history</h2><label class="history-filter">Show<select id="history-mode"><option value="all" ${historyMode==='all'?'selected':''}>All modes</option><option value="practice" ${historyMode==='practice'?'selected':''}>Practice</option><option value="flashcards" ${historyMode==='flashcards'?'selected':''}>Flashcards</option><option value="exam" ${historyMode==='exam'?'selected':''}>Exam</option></select></label></div><p class="hint">Blue = practice · Green = flashcards · Purple = exam. Accuracy uses scored answers only, including self-assessed recall. Ungraded items do not affect the percentage. Scroll the graph sideways for long histories.</p>${attempts.length?historyChart(attempts):'<div class="empty">Finish all questions in a quiz to start your graph.</div>'}<div class="audit-scroll"><table class="audit-table"><thead><tr><th>Attempt</th><th>Finished</th><th>Mode</th><th>Completed</th><th>Correct / graded</th><th>Accuracy</th></tr></thead><tbody>${attempts.map((a,i)=>`<tr><td>${i+1}</td><td>${a.finishedAt?esc(new Date(a.finishedAt).toLocaleString()):'Earlier saved session (finish time unknown)'}</td><td>${modeLabel(a.mode)}</td><td>${a.total} / ${a.total}</td><td>${a.correct} / ${a.graded}</td><td>${a.percent===null?'Ungraded':Math.round(a.percent)+'%'}</td></tr>`).join('')}</tbody></table></div></section><section class="card weak-card"><h2>Your topic strengths</h2><p class="sub">Based on your latest ${m.recentCount} of up to 10 fully completed attempts. A topic needs at least 5 scored answers before it can be marked weak (below 70%).</p>${C.topics.map(t=>{const s=m.byTopic[t];return `<div class="topic-row"><span class="topic-name">${display(t)}<small>${s.scored} scored answers · ${s.weak?'Focus here':s.scored<5?'Building a baseline':'Keep practising'}</small></span><strong class="${s.weak?'weak-label':''}">${s.accuracy===null?'—':Math.round(s.accuracy*100)+'%'}</strong></div>`}).join('')}<p class="hint">Weak-topic practice gives more questions to weak topics and prioritizes previously missed questions. It updates as new completed attempts replace older ones in the latest 10.</p><a href="#setup">Choose your next practice session →</a></section>`;document.querySelector('#history-mode').onchange=e=>{historyMode=e.target.value;renderProgress()};}
function notebookRow(entry){
 const {question,wrongCount,streak,mastered,needsReview}=entry;
 const status=mastered?'<span class="tag mastered">Mastered</span>':needsReview?'<span class="tag warn">Review priority</span>':'';
 return `<li class="notebook-row">
  <div>
   <span class="tag">${esc(display(question.topic))}</span> ${status}
   <h3>${esc(question.question)}</h3>
   <p>${wrongCount} ${wrongCount===1?'miss':'misses'} in total · ${streak} wrong in a row</p>
  </div>
  <div class="notebook-actions">
   <button class="secondary" data-notebook-practice="${esc(question.id)}">Practise</button>
   <button class="secondary" id="mastery-${esc(question.id)}" data-notebook-mastery="${esc(question.id)}" aria-pressed="${mastered}">${mastered?'Move back to practice':'Mark as mastered'}</button>
  </div>
 </li>`;
}
function renderNotebook(){
 const entries=S.notebook(studyData,practiceBank());
 const active=entries.filter(entry=>!entry.mastered);
 const priority=active.filter(entry=>entry.needsReview);
 const mastered=entries.filter(entry=>entry.mastered);
 const ordered=[...priority,...active.filter(entry=>!entry.needsReview),...mastered];
 const mode=notebookMode??(quizMode==='flashcards'?'flashcards':'practice');
 app.innerHTML=`
  <div class="intro">
   <div><h1>Mistake notebook</h1><p class="sub">Missed questions from all completed attempts, saved on this device.</p></div>
  </div>
  <section class="card" aria-label="Mistake notebook">
   <p class="sub">Three wrong answers in a row give a question review priority. A correct answer resets the streak. Mastered questions return to practice if you miss them again.</p>
   <div class="notebook-toolbar">
    <label class="history-filter">Study mode
     <select id="notebook-mode">
      <option value="practice" ${mode==='practice'?'selected':''}>Practice</option>
      <option value="flashcards" ${mode==='flashcards'?'selected':''}>Flashcards</option>
     </select>
    </label>
    <button class="primary" id="notebook-practice" ${active.length?'':'disabled'}>Practise mistakes (${active.length})</button>
    <button class="secondary" id="notebook-priority" ${priority.length?'':'disabled'}>Practise review list (${priority.length})</button>
   </div>
   ${quiz&&!quiz.completed?'<p class="hint">Starting notebook practice replaces your active session. <a href="#quiz">Resume your session</a>.</p>':''}
   ${ordered.length?`<ul class="notebook-list" aria-label="Missed questions">${ordered.map(notebookRow).join('')}</ul>`:'<p class="empty">No missed questions match the current study filters.</p>'}
  </section>`;
 const start=rows=>startQuiz(C.shuffle(rows.map(row=>row.question)),notebookMode??mode);
 document.querySelector('#notebook-mode').onchange=event=>{notebookMode=event.target.value;};
 document.querySelector('#notebook-practice').onclick=()=>{if(active.length)start(active);};
 document.querySelector('#notebook-priority').onclick=()=>{if(priority.length)start(priority);};
 document.querySelectorAll('[data-notebook-practice]').forEach(button=>{
  button.onclick=()=>start([entries.find(entry=>entry.question.id===button.dataset.notebookPractice)]);
 });
 document.querySelectorAll('[data-notebook-mastery]').forEach(button=>{
  button.onclick=()=>{
   const id=button.dataset.notebookMastery;
   studyData=S.setMastered(studyData,id,button.getAttribute('aria-pressed')!=='true');
   saveStudy();
   renderNotebook();
   document.getElementById(`mastery-${id}`)?.focus();
  };
 });
}
function filtered(){const search=db.query.toLowerCase().trim();return scopedBank().filter(q=>(!db.topic||q.topic===db.topic)&&(!db.source||q.source===db.source)&&(!db.status||(db.status==='review'?q.reviewRequired:db.status==='ready'?q.quizEligible:db.status==='chatgpt'?generatedQuestion(q):db.status==='bookmarked'?studyData.bookmarks.includes(q.id):q.kind==='flashcard'))&&(!search||[q.question,...q.options,q.explanation,q.answerText,q.source,q.id,q.sourceQuestionText,...(q.sourceOptions||[])].join(' ').toLowerCase().includes(search)))}
function dbQuestion(q,index){return `<div class="db-entry"><label class="db-select"><input type="checkbox" data-anki-select="${esc(q.id)}" aria-label="Select question ${index} for export" ${ankiSelected.has(q.id)?'checked':''}><span>Select for export</span></label><details class="db-card" ${databaseExpanded?'open':''}><summary><span class="db-number">${index}</span><span class="db-title">${esc(q.question)}<small>${display(q.topic)} · ${esc(q.source)} · Q${esc(q.sourceQuestion)}</small></span>${generatedBadge(q)}${q.reviewRequired?'<span class="tag warn">Review</span>':q.wordingRevision?'<span class="tag">Rewritten</span>':''}<span class="chevron">⌄</span></summary><div class="db-body">${bookmarkMarkup(q)}${q.image?`<img class="question-image" src="${q.image}" alt="Question figure">`:''}${q.options.length?`<ol type="A">${q.options.map((o,i)=>`<li class="${q.quizEligible&&q.answer?.includes(i)?'keyed':''}">${esc(o)}${q.quizEligible&&q.answer?.includes(i)?' ✓':''}</li>`).join('')}</ol>`:'<span class="tag">Recall / short answer</span>'}<div class="db-answer"><p><strong>${q.reviewRequired?'Source / study answer':'Answer'}:</strong> ${esc(answerLabel(q))}</p>${explanationMarkup(q)}</div>${q.issue?`<p class="review-note"><strong>Needs review:</strong> ${esc(q.issue)}</p>`:''}${sourceMarkup(q)}${sourceRecordMarkup(q)}</div></details></div>`}

let databaseExpanded=false;
function renderDatabase(){
 const bank=scopedBank();
 const ready=bank.filter(q=>q.quizEligible).length,repeat=bank.length-new Set(bank.map(q=>q.duplicateGroup)).size;
 app.innerHTML=`<div class="intro"><div><div class="eyebrow">Everything in one place</div><h1>${db.status==='bookmarked'?'Your bookmarked questions.':'Your question database.'}</h1><p class="sub">Search the supplied question bank and labelled ChatGPT-made practice. Each question includes its answer and explanation.</p></div><a class="secondary" href="#setup" style="text-decoration:none">Build a quiz →</a></div><div class="stat-grid"><div class="stat"><b>${bank.length}</b><small>Question entries</small></div><div class="stat"><b>${importedSourceCount}</b><small>Sources imported</small></div><div class="stat"><b>${ready}</b><small>Ready for practice</small></div><div class="stat"><b>${bank.length-ready}</b><small>Retained for review</small></div></div>${ankiPanel()}<div class="filters"><input id="search" type="search" placeholder="Search questions, answers, explanations…" aria-label="Search database" value="${esc(db.query)}"><select id="filter-topic" aria-label="Filter by topic"><option value="">All subjects</option>${C.topics.map(t=>`<option value="${t}" ${db.topic===t?'selected':''}>${display(t)} (${bank.filter(q=>q.topic===t).length})</option>`).join('')}</select><select id="filter-source" aria-label="Filter by source"><option value="">All sources</option>${SOURCES.map(s=>`<option ${db.source===s.file?'selected':''}>${esc(s.file)}</option>`).join('')}</select><select id="filter-status" aria-label="Filter by status"><option value="">All items</option><option value="ready" ${db.status==='ready'?'selected':''}>Ready for practice</option><option value="review" ${db.status==='review'?'selected':''}>Needs review</option><option value="chatgpt" ${db.status==='chatgpt'?'selected':''}>ChatGPT-made practice</option><option value="bookmarked" ${db.status==='bookmarked'?'selected':''}>Bookmarked questions</option></select></div><div class="db-toolbar"><div class="database-question-controls"><button class="text-button" id="expand-db-questions">Expand all questions &amp; answers</button><button class="text-button" id="collapse-db-questions">Collapse all questions &amp; answers</button></div><span id="db-count" role="status" aria-live="polite"></span><div class="download"><button class="text-button" id="select-filtered" style="padding:0">Select all results</button><button class="text-button" id="clear-selected" style="padding:0">Clear selection</button>${typeof studyScope==='undefined'||studyScope==='all'?'<a href="data/questions.json" download>Download JSON ↗</a><a href="data/questions.sqlite" download>Download SQLite ↗</a>':''}<button class="text-button" id="reset-filters" style="padding:0">Clear filters</button></div></div><div id="db-results"></div><div id="db-pagination" class="pagination"></div><details class="card audit"><summary>Source coverage & import audit · ${importedSourceCount} imported sources</summary><p class="hint">Source questions are retained across the supplied files and online quizzes. There are ${repeat} additional exact-repeat occurrences. Topic assignment is by question content. Incomplete prompts remain in this database.</p><div class="audit-scroll"><table class="audit-table"><thead><tr><th>Source file</th><th>Pages</th><th>Question entries</th><th>Review</th></tr></thead><tbody>${SOURCES.map(s=>`<tr><td>${esc(s.file)}</td><td>${s.pages??"—"}</td><td>${s.generatedQuestions??s.importedQuestions}</td><td>${bank.filter(q=>q.source===s.file&&q.reviewRequired).length}</td></tr>`).join('')}</tbody></table></div><p class="hint">Every supplied source is inventoried below. Repeated questions retain their source records; use Avoid exact repeats when building a quiz. Screenshot originals can be inspected in source details after revealing an answer.</p><p class="hint">Source answers and explanations are retained. Added study explanations are labeled. A source flag is not a complete independent medical validation; disputed or incomplete items are excluded from graded practice by default. Source filenames, page references and file hashes are included for checking against your local files.</p><div class="download"><a href="data/sources.json" download>Source manifest & hashes ↗</a><a href="audit/COVERAGE.md">Coverage notes ↗</a></div></details>`;
 bindAnkiPanel();
 document.querySelector('#search').oninput=e=>{db.query=e.target.value;db.page=1;renderDBResults()};
 for(const [id,key] of [['filter-topic','topic'],['filter-source','source'],['filter-status','status']])document.getElementById(id).onchange=e=>{db[key]=e.target.value;db.page=1;renderDBResults()};
 document.querySelector('#expand-db-questions').onclick=()=>{databaseExpanded=true;renderDBResults()};
 document.querySelector('#collapse-db-questions').onclick=()=>{databaseExpanded=false;renderDBResults()};
 document.querySelector('#reset-filters').onclick=()=>{db={query:'',topic:'',source:'',status:'',page:1};renderDatabase()};renderDBResults();
}
function renderDBResults(){const items=filtered(),size=20,pages=Math.max(1,Math.ceil(items.length/size));db.page=Math.min(db.page,pages);const start=(db.page-1)*size;document.querySelector('#db-count').textContent=`${items.length} of ${scopedBank().length} entries${items.length?` · showing ${start+1}–${Math.min(start+size,items.length)}`:''}`;document.querySelector('#db-results').innerHTML=items.length?items.slice(start,start+size).map((q,i)=>dbQuestion(q,start+i+1)).join(''):'<div class="card empty">No matching questions. Try another search or clear your filters.</div>';document.querySelector('#db-pagination').innerHTML=`<button class="secondary" id="db-prev" ${db.page===1?'disabled':''}>← Previous</button><span class="hint" style="margin:0">Page ${db.page} of ${pages}</span><button class="secondary" id="db-next" ${db.page===pages?'disabled':''}>Next →</button>`;for(const [id,delta] of [['db-prev',-1],['db-next',1]])document.getElementById(id).onclick=()=>{db.page+=delta;renderDBResults();document.querySelector('.filters').scrollIntoView({behavior:'instant',block:'start'})};document.querySelectorAll('[data-anki-select]').forEach(el=>el.onchange=()=>{if(el.checked)ankiSelected.add(el.dataset.ankiSelect);else ankiSelected.delete(el.dataset.ankiSelect);document.querySelector('#anki-message').textContent='';ankiScope='selected';document.querySelector('#anki-scope').value=ankiScope;updateAnkiPanel()});document.querySelector('#select-filtered').onclick=()=>{items.forEach(q=>ankiSelected.add(q.id));ankiScope='selected';document.querySelector('#anki-scope').value=ankiScope;renderDBResults()};document.querySelector('#clear-selected').onclick=()=>{ankiSelected.clear();renderDBResults()};updateAnkiPanel();bindBookmarks();}
function ankiPanel(){return `<section class="card anki-panel" aria-label="Question export"><div><div class="eyebrow">PDF and Anki downloads</div><h2>Take your questions with you.</h2><p class="sub">Export the whole database, one subject, needs-review items, filtered results, or hand-picked questions.</p></div><div class="anki-controls"><label>Export<select id="anki-scope"><option value="all" ${ankiScope==='all'?'selected':''}>Whole database</option><option value="topic" ${ankiScope==='topic'?'selected':''}>One subject</option><option value="review" ${ankiScope==='review'?'selected':''}>Needs review (unverified keys)</option><option value="filtered" ${ankiScope==='filtered'?'selected':''}>Current filtered results</option><option value="selected" ${ankiScope==='selected'?'selected':''}>Selected questions</option></select></label><label id="anki-topic-label" ${ankiScope!=='topic'?'hidden':''}>Subject<select id="anki-topic">${C.topics.map(t=>`<option value="${t}" ${t===ankiTopic?'selected':''}>${display(t)}</option>`).join('')}</select></label><button class="primary" id="anki-export">Download Anki deck</button><button class="secondary" id="pdf-export">Download PDF</button></div><div class="anki-options"><label class="check"><input id="anki-review" type="checkbox" ${ankiIncludeReview||ankiScope==='review'?'checked':''} ${ankiScope==='review'?'disabled':''}>Include items needing review</label><label class="check"><input id="anki-unique" type="checkbox" ${ankiUnique?'checked':''}>Avoid exact repeats</label></div><p class="hint" id="anki-count" role="status" aria-live="polite"></p><p id="anki-message" role="status" aria-live="polite"></p><details class="anki-help"><summary>About your downloads</summary><p><strong>PDF:</strong> Includes questions, answer choices, answers, explanations, diagrams and source details. Each question starts on its own page. Needs-review items keep their ungraded warning.</p><p><strong>Anki:</strong> Open the downloaded .apkg file in Anki, or use File → Import. Cards use topic subdecks with questions and choices on the front, answers and explanations on the back. Review items keep their warning and needs_review tag.</p><p>Tick “Select for export” below to choose individual questions. Selections stay as you filter or change pages. “Needs review” means source questions with unverified keys. Both download buttons use the same selection and repeat settings.</p></details></section>`;}
function ankiItems(){return window.AnkiExport.select(scopedBank(),{scope:ankiScope,topic:ankiTopic,filteredIds:filtered().map(q=>q.id),selectedIds:[...ankiSelected],includeReview:ankiScope==='review'||ankiIncludeReview,unique:ankiUnique});}
function updateAnkiPanel(){
 const items=ankiItems(),review=items.filter(q=>q.reviewRequired).length;
 document.querySelector('#anki-topic-label').hidden=ankiScope!=='topic';
 const include=document.querySelector('#anki-review');include.disabled=ankiBusy||ankiScope==='review';include.checked=ankiScope==='review'||ankiIncludeReview;
 document.querySelector('#anki-count').textContent=`${items.length} ${items.length===1?'question':'questions'} to export${review?` · ${review} needing review`:''} · ${ankiSelected.size} individually selected`;
 for(const id of ['anki-export','pdf-export'])document.getElementById(id).disabled=ankiBusy||!items.length;
}
async function downloadQuestions(format){
 const items=ankiItems();if(!items.length||ankiBusy)return;
 const exportName=ankiScope==='topic'?ankiTopic:ankiScope;
 ankiBusy=true;
 const button=document.getElementById(format==='pdf'?'pdf-export':'anki-export'),message=document.querySelector('#anki-message');
 button.textContent=format==='pdf'?'Preparing your PDF…':'Preparing your deck…';message.textContent='';updateAnkiPanel();
 try{
  const bytes=format==='pdf'?await window.PdfExport.exportPDF(items):await window.AnkiExport.exportDeck(items);
  const url=URL.createObjectURL(new Blob([bytes],{type:format==='pdf'?'application/pdf':'application/octet-stream'}));
  const link=document.createElement('a');link.href=url;link.download=`CVS102-${exportName}-${items.length}-${format==='pdf'?'questions.pdf':'cards.apkg'}`;
  document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  message.className='hint';message.textContent=format==='pdf'?`Your ${items.length}-question PDF has downloaded.`:`Your ${items.length}-card deck is ready. Open the downloaded .apkg file in Anki.`;
 }catch(error){message.className='error';message.textContent=error.message||'The export failed. Please try again.';}
 finally{ankiBusy=false;button.textContent=format==='pdf'?'Download PDF':'Download Anki deck';if(location.hash==='#database'||location.hash==='#bookmarks')updateAnkiPanel();}
}
function bindAnkiPanel(){
 for(const[id,change]of [['anki-scope',el=>ankiScope=el.value],['anki-topic',el=>ankiTopic=el.value],['anki-review',el=>ankiIncludeReview=el.checked],['anki-unique',el=>ankiUnique=el.checked]])document.getElementById(id).onchange=event=>{change(event.target);document.querySelector('#anki-message').textContent='';updateAnkiPanel();};
 document.querySelector('#anki-export').onclick=()=>downloadQuestions('anki');
 document.querySelector('#pdf-export').onclick=()=>downloadQuestions('pdf');
}
window.addEventListener('storage',event=>{if(event.key===S.KEY){studyData=S.load(localStorage);render();}});window.addEventListener('hashchange',()=>{if(location.hash==='#bookmarks')db={query:'',topic:'',source:'',status:'bookmarked',page:1};render();focusMain();scrollToLectureTarget();});if(quiz?.completed&&S.isComplete(quiz)){if(!quiz.finishedAt)quiz.legacyHistory=true;recordCompletedAttempt()}render();scrollToLectureTarget();if(typeof window.setInterval==='function')window.setInterval(updateExamClock,1000);updateExamClock();
