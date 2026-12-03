(function(root){
 'use strict';
 const fields=['id','question','options','answer','answerText','explanation','issue','reviewRequired','source','page','sourceQuestion','image','answerOrigin','explanationOrigin','references','keyReview','wordingRevision','sourceQuestionText','sourceOptions','sourceAnswer','sourceAnswerText','provenance','notesRoute','noteSection','memoryTrick'];
 async function digest(bytes){
  if(!root.crypto?.subtle)throw Error('PDF downloads need a secure browser connection. Open the HTTPS website and try again.');
  return Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 }
 function recordBytes(question){return new TextEncoder().encode(JSON.stringify(fields.map(key=>question[key]??null)));}
 async function buildPDF(questions,{PDFDocument,bankBytes,index}){
  if(!questions.length)throw Error('Choose at least one question to export.');
  const ids=new Set(),pages=[];
  for(const question of questions){
   if(ids.has(question.id))continue;ids.add(question.id);
   const record=index.records?.[question.id];
   if(!record||record.signature!==await digest(recordBytes(question)))throw Error('The PDF bank is out of date. Load the website update and try again.');
   if(!record.pages?.length||record.pages.some(page=>!Number.isInteger(page)||page<0||page>=index.pageCount))throw Error('The PDF page index could not be read. Refresh the website and try again.');
   pages.push(...record.pages);
  }
  if(await digest(bankBytes)!==index.pdfDigest)throw Error('The PDF files do not match. Load the website update and try again.');
  const source=await PDFDocument.load(bankBytes);
  if(source.getPageCount()!==index.pageCount)throw Error('The PDF bank is incomplete. Please refresh and try again.');
  const output=await PDFDocument.create();
  const copies=await output.copyPages(source,pages);copies.forEach(page=>output.addPage(page));
  output.setTitle('CVS 102 · '+ids.size+' study questions');
  output.setAuthor('CVS 102 Study Studio');
  output.setSubject('Questions, choices, study answers, explanations and diagrams. Unverified keys remain labelled.');
  return output.save();
 }
 let libraryPromise,assetsPromise;
 function library(){
  if(!libraryPromise)libraryPromise=new Promise((resolve,reject)=>{
   if(root.PDFLib)return resolve(root.PDFLib);
   const script=document.createElement('script');script.src='vendor/pdf-lib.js';script.onload=()=>resolve(root.PDFLib);script.onerror=()=>{script.remove();libraryPromise=null;reject(Error('The PDF exporter could not load. Refresh the website and try again.'));};document.head.appendChild(script);
  });
  return libraryPromise;
 }
 async function get(path,type){const response=await fetch(path);if(!response.ok)throw Error('A PDF file could not load. Load the website update and try again.');return type==='json'?response.json():new Uint8Array(await response.arrayBuffer());}
 function assets(){
  if(!assetsPromise)assetsPromise=Promise.all([get('pdf/questions.pdf'),get('pdf/questions-index.json','json')]).then(([bankBytes,index])=>({bankBytes,index})).catch(error=>{assetsPromise=null;throw error;});
  return assetsPromise;
 }
 async function exportPDF(questions){const [libs,files]=await Promise.all([library(),assets()]);return buildPDF(questions,{PDFDocument:libs.PDFDocument,...files});}
 const api={buildPDF,exportPDF,recordBytes};
 if(typeof module!=='undefined')module.exports=api;else root.PdfExport=api;
})(typeof window!=='undefined'?window:globalThis);
