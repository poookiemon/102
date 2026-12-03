(function(){
 const status=document.getElementById('offline-status');
 const update=document.getElementById('offline-update');
 const sync=document.getElementById('sync-latest');
 const syncStatus=document.getElementById('sync-status');
 const serviceWorker=navigator.serviceWorker;
 let ready=false,syncing=false;
 const registration=serviceWorker?.register('./sw.js',{scope:'./',updateViaCache:'none'}).catch(()=>{
  status.textContent='Offline setup is incomplete · reconnect and reload to try again';
  return null;
 });

 function show(){
  status.textContent=ready?(navigator.onLine?'Ready offline · saved on this device':'Offline · using saved website'):'Preparing offline access…';
 }
 function message(text){
  syncStatus.textContent=text;
  syncStatus.hidden=!text;
 }
 function refresh(){
  if(window.location.hash.startsWith('#notes')&&typeof savedTopic==='function'){
   measureReadingProgress?.();
   const topic=savedTopic(null);
   if(topic)history.replaceState(history.state,'','#notes/'+topic+'/resume');
  }
  location.reload();
 }

 // Wait for installation/activation when there is a new worker. The current
 // complete offline cache remains available if a download fails partway.
 async function checkAndActivate(reg){
  if(!reg.waiting)await reg.update();
  const worker=reg.waiting||reg.installing;
  if(!worker)return;
  await new Promise((resolve,reject)=>{
   function cleanup(){
    clearTimeout(timeout);
    worker.removeEventListener('statechange',onStateChange);
   }
   function onStateChange(){
    if(worker.state==='installed')worker.postMessage({type:'SKIP_WAITING'});
    if(worker.state==='activated'){cleanup();resolve();}
    if(worker.state==='redundant'){cleanup();reject(Error('Website update could not be installed'));}
   }
   const timeout=setTimeout(()=>{cleanup();reject(Error('Website update is taking too long'));},45000);
   worker.addEventListener('statechange',onStateChange);
   onStateChange();
  });
 }

 async function syncLatest(){
  if(syncing)return;
  if(!navigator.onLine){message('You’re offline. Reconnect to check for updates.');return;}
  syncing=true;
  sync.disabled=true;
  update.disabled=true;
  message('Checking for website updates…');
  try{
   const reg=await registration;
   if(reg)await checkAndActivate(reg);
   refresh();
  }catch{
   message('Could not check for updates. Try again when your connection is stable.');
   syncing=false;
   sync.disabled=false;
   update.disabled=false;
  }
 }
 sync.addEventListener('click',syncLatest);
 update.addEventListener('click',syncLatest);
 if(!serviceWorker){status.textContent='Offline access is unavailable in this browser';return;}

 function backgroundCheck(reg){
  if(navigator.onLine&&!syncing)reg.update().catch(()=>{});
 }
 registration.then(reg=>{
  if(!reg)return;
  function showUpdate(){update.hidden=!(reg.waiting&&serviceWorker.controller);}
  function watchInstall(){
   reg.installing?.addEventListener('statechange',showUpdate);
  }
  reg.addEventListener('updatefound',watchInstall);
  serviceWorker.addEventListener('controllerchange',showUpdate);
  watchInstall();
  showUpdate();
  serviceWorker.ready.then(()=>{ready=true;show();});
  backgroundCheck(reg);
  document.addEventListener('visibilitychange',()=>{
   if(document.visibilityState==='visible')backgroundCheck(reg);
  });
  window.addEventListener('online',()=>{message('');show();backgroundCheck(reg);});
  window.addEventListener('offline',show);
 });
})();
