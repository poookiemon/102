(function(){
 'use strict';
 const e=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 window.CourseNotes={
  subjects:()=>Object.keys(window.CVS_IMPORTED_SUBJECTS||{}),
  label:topic=>window.CVS_IMPORTED_SUBJECTS?.[topic]?.label||topic.replaceAll('_',' '),
  pages(){return '';},
  coverage(){
   const m=window.CVS_COURSE_IMPORT;
   if(!m)return '';
   return `<details class="course-coverage"><summary>Source inventory · ${m.files} files</summary>
    <p>${m.lectureUnits} study units and ${m.sections} sections. The inventory includes duplicate copies, the timetable and revision material.</p>
    <label for="notes-file-search">Find a source file</label><input type="search" id="notes-file-search" placeholder="Search subject or filename">
    <ul class="course-file-list">${m.fileSummary.map(f=>`<li>${e(f.path)} · ${e(f.status)}${f.destinations.map((route,i)=>` · <a href="${e(route)}">Notes ${i+1}</a>`).join('')}</li>`).join('')}</ul>
    <p><a href="audit/course-notes-coverage.json">Download source inventory</a></p></details>`;
  }
 };
})();
