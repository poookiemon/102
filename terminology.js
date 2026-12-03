'use strict';

const studyTerms=window.CVS_STUDY_TERMS||[];
function renderTerminology(){
 const listed=new Set(studyTerms.map(([,term])=>term.toLowerCase()));
 const glossary={...window.CVS_NOTE_GLOSSARY,...window.CVS_COURSE_ABBREVIATIONS};
 const rows=[...studyTerms,...Object.entries(glossary).filter(([term])=>!listed.has(term.toLowerCase()))
  .map(([term,text])=>['Course glossary',term,text,''])];
 app.innerHTML=`<div class="intro"><div><h1>Terminology</h1><p class="sub">Look up a term, its plain meaning and a memory trick.</p></div></div>
  <section class="card"><div class="terms-filter"><input type="search" id="term-search" placeholder="Search terms or definitions" aria-label="Search terms or definitions"><span id="term-count" role="status"></span></div>
  <div class="audit-scroll"><table class="audit-table terms-table"><thead><tr><th scope="col">Term</th><th scope="col">Subject</th><th scope="col">What it means</th><th scope="col">How to remember it</th></tr></thead><tbody>
  ${rows.map(([subject,term,text,cue])=>`<tr><td>${esc(term)}</td><td>${esc(subject)}</td><td>${esc(text)}</td><td>${esc(cue||'—')}</td></tr>`).join('')}</tbody></table></div></section>`;
 const search=document.getElementById('term-search'),count=document.getElementById('term-count');
 const elements=[...document.querySelectorAll('.terms-table tbody tr')];
 search.oninput=()=>{
  const words=search.value.toLowerCase().trim().split(/\s+/);
  elements.forEach(row=>{row.hidden=!words.every(word=>row.textContent.toLowerCase().includes(word));});
  count.textContent=`${elements.filter(row=>!row.hidden).length} terms`;
 };
 search.oninput();
}
