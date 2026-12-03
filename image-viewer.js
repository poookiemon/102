(() => {
 'use strict';
 const app=document.querySelector('#app');
 const viewer=document.createElement('dialog');
 viewer.className='image-viewer';
 viewer.setAttribute('aria-label','Enlarged image');
 viewer.innerHTML='<button type="button" class="image-viewer-zoom" aria-pressed="false">Full detail</button><button type="button" class="image-viewer-close" aria-label="Close image viewer" autofocus>Close ×</button><img alt=""><p></p>';
 document.body.append(viewer);
 const enlarged=viewer.querySelector('img');
 const caption=viewer.querySelector('p');
 let trigger;
 function prepareImages(){
  for(const image of app.querySelectorAll('img')){
   const control=image.closest('a')||image;
   control.dataset.imagePreview='';
   control.setAttribute('role','button');
   control.setAttribute('tabindex','0');
   control.setAttribute('aria-haspopup','dialog');
   control.setAttribute('aria-label','Enlarge image'+(image.alt?' · '+image.alt:''));
  }
 }
 function openImage(control){
  const image=control.matches('img')?control:control.querySelector('img');
  if(!image)return;
  trigger=control;
  viewer.classList.remove('image-viewer-detail');
  viewer.querySelector('.image-viewer-zoom').textContent='Full detail';
  viewer.querySelector('.image-viewer-zoom').setAttribute('aria-pressed','false');
  enlarged.src=image.currentSrc||image.src;
  enlarged.alt=image.alt;
  enlarged.referrerPolicy=image.referrerPolicy;
  caption.textContent=image.alt;
  viewer.showModal();
  document.body.classList.add('image-viewer-open');
 }
 app.addEventListener('click',event=>{
  const control=event.target.closest('[data-image-preview]');
  if(!control)return;
  event.preventDefault();
  openImage(control);
 });
 app.addEventListener('keydown',event=>{
  if(event.key!=='Enter'&&event.key!==' ')return;
  const control=event.target.closest('[data-image-preview]');
  if(!control)return;
  event.preventDefault();
  openImage(control);
 });
 viewer.querySelector('.image-viewer-close').onclick=()=>viewer.close();
 viewer.querySelector('.image-viewer-zoom').onclick=event=>{const expanded=viewer.classList.toggle('image-viewer-detail');event.currentTarget.textContent=expanded?'Fit image':'Full detail';event.currentTarget.setAttribute('aria-pressed',String(expanded));};
 viewer.addEventListener('click',event=>{
  if(event.target===viewer)viewer.close();
 });
 viewer.addEventListener('close',()=>{
  document.body.classList.remove('image-viewer-open');
  enlarged.removeAttribute('src');
  if(trigger?.isConnected)trigger.focus({preventScroll:true});
 });
 window.addEventListener('hashchange',()=>{if(viewer.open)viewer.close();});
 new MutationObserver(prepareImages).observe(app,{childList:true,subtree:true});
 prepareImages();
})();
