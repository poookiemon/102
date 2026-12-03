(function(root){
 'use strict';
 function select(bank,{scope='all',topic='',filteredIds=[],selectedIds=[],includeReview=true,unique=false}={}){
  const ids=new Set(scope==='selected'?selectedIds:filteredIds),seen=new Set();
  return bank.filter(q=>{
   if(scope==='topic'&&q.topic!==topic)return false;
   if(scope==='review'&&!q.reviewRequired)return false;
   if((scope==='selected'||scope==='filtered')&&!ids.has(q.id))return false;
   if(!includeReview&&q.reviewRequired)return false;
   if(unique&&seen.has(q.duplicateGroup))return false;
   seen.add(q.duplicateGroup);return true;
  });
 }
 function buildPackage(questions,{SQL,collectionBytes,zipSync,mediaBytes={}}){
  if(!questions.length)throw Error('Choose at least one question to export.');
  const selected=new Set(questions.map(q=>q.id)),db=new SQL.Database(new Uint8Array(collectionBytes));
  try{
   const rows=db.exec('SELECT id, flds FROM notes')[0]?.values||[];
   const found=new Set(rows.map(row=>row[1].split('\x1f')[0]));
   for(const id of selected)if(!found.has(id))throw Error('The Anki bank is out of date. Refresh the website and try again.');
   db.run('BEGIN');const deleteCards=db.prepare('DELETE FROM cards WHERE nid = ?'),deleteNote=db.prepare('DELETE FROM notes WHERE id = ?');
   try{for(const [id,fields] of rows)if(!selected.has(fields.split('\x1f')[0])){deleteCards.run([id]);deleteNote.run([id]);}}finally{deleteCards.free();deleteNote.free();}
   const used=new Set(db.exec('SELECT DISTINCT did FROM cards')[0].values.map(row=>String(row[0])));
   const decks=JSON.parse(db.exec('SELECT decks FROM col')[0].values[0][0]);
   for(const id of Object.keys(decks))if(id!=='1'&&!used.has(id))delete decks[id];
   db.run('UPDATE col SET decks = ?',[JSON.stringify(decks)]);db.run('COMMIT');db.run('VACUUM');
   const paths=new Set(questions.flatMap(q=>[q.image,q.sourceImage,q.additionalSourceView?.image].filter(Boolean)));
   const media={},files={'collection.anki2':db.export()};let index=0;
   for(const path of paths){const name='cvs102-'+path.split('/').at(-1);if(!mediaBytes[path])throw Error('A selected source image could not be loaded. Try again.');media[String(index)]=name;files[String(index)]=mediaBytes[path];index++;}
   files.media=new TextEncoder().encode(JSON.stringify(media));
   return zipSync(files,{level:6});
  }finally{db.close();}
 }
 let libsPromise;
 function script(src){return new Promise((resolve,reject)=>{const el=document.createElement('script');el.src=src;el.onload=resolve;el.onerror=()=>{el.remove();reject(Error('The Anki exporter could not load. Check your connection and try again.'));};document.head.appendChild(el);});}
 async function libraries(){
  if(!libsPromise)libsPromise=Promise.all([root.initSqlJs?null:script('vendor/sql-wasm.js'),root.fflate?null:script('vendor/fflate.js')]).then(async()=>({SQL:await root.initSqlJs({locateFile:()=>new URL('vendor/sql-wasm.wasm',document.baseURI).href}),zipSync:root.fflate.zipSync})).catch(e=>{libsPromise=null;throw e;});
  return libsPromise;
 }
 async function bytes(path){const res=await fetch(path);if(!res.ok)throw Error('A deck file could not be loaded. Refresh the website and try again.');return new Uint8Array(await res.arrayBuffer());}
 async function exportDeck(questions){
  const paths=[...new Set(questions.flatMap(q=>[q.image,q.sourceImage,q.additionalSourceView?.image].filter(Boolean)))];
  const [libs,collectionBytes,entries]=await Promise.all([libraries(),bytes('anki/collection.anki2'),Promise.all(paths.map(async path=>[path,await bytes(path)]))]);
  return buildPackage(questions,{...libs,collectionBytes,mediaBytes:Object.fromEntries(entries)});
 }
 const api={select,buildPackage,exportDeck};if(typeof module!=='undefined')module.exports=api;else root.AnkiExport=api;
})(typeof window!=='undefined'?window:globalThis);
