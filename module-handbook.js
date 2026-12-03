'use strict';

const moduleHandbook='https://www.uni-goettingen.de/de/document/download/607f68349bb9db3d5cbcba04325baced.pdf/ModulVZ_CardiovascScience_MA_2025_NA_EN.pdf#page=11';
const moduleSections=[
 {label:'M.CVS.102 · Lectures',categories:[
  {id:'cell-biology',label:'Cardiovascular cell biology',units:['Cell_Biology']},
  {id:'biophysics',label:'Cardiovascular biophysics',units:['Biophysics']},
  {id:'biochemistry',label:'Cardiovascular biochemistry',units:['Biochemistry']},
  {id:'genetics',label:'Cardiovascular (epi)genetics',units:['Epigenetics']},
  {id:'signalling',label:'Cardiovascular signal transduction',units:['Signal_Transduction']}
 ]},
 {label:'M.CVS.102 · Seminar',categories:[
  {id:'seminar',label:'Current cardiovascular publications',units:['Seminar']}
 ]}
];

function handbookSections(){
 return moduleSections.map(section=>({...section,categories:section.categories.map(category=>({
  ...category,lessons:category.units.flatMap(topicUnits)
 })).filter(category=>category.lessons.length)})).filter(section=>section.categories.length);
}
