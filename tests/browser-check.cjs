const assert=require('node:assert/strict');
const {chromium}=require('playwright');

(async()=>{
 const browser=await chromium.launch();
 try{
  const context=await browser.newContext({viewport:{width:1250,height:850},acceptDownloads:true});
  const page=await context.newPage();
  const base=(process.env.CVS102_PREVIEW||'http://127.0.0.1:8414/');
  const errors=[];
  page.on('pageerror',error=>errors.push(String(error)));
  await page.goto(base);
  await page.waitForFunction(()=>document.querySelector('#offline-status').textContent.includes('Ready offline'));
  assert.equal(await page.locator('#total').inputValue(),'52');
  await page.locator('#include-chatgpt').uncheck();
  for(const mode of ['practice','exam','flashcards']){
   await page.locator('#mode-'+mode).check();
   assert(await page.evaluate(()=>buildQuestions().every(q=>q.provenance!=='chatgpt')));
  }
  await page.locator('#include-chatgpt').check();
  const reading='#notes/Cell_Biology/1';
  await page.goto(base+reading);
  await page.locator('#notes-heading').waitFor();
  assert.equal(await page.locator('#notes-mode').inputValue(),'step');
  assert.equal(await page.locator('#notes-subject').inputValue(),'cell-biology');
  await page.locator('img[src*=sarcomere]').click();
  assert(await page.locator('dialog.image-viewer[open]').isVisible());
  await page.getByRole('button',{name:'Close image viewer'}).click();
  await page.locator('#notes-mode').selectOption('ultra');
  assert(await page.locator('[data-revision-section]').first().isVisible());
  await page.evaluate(()=>window.scrollTo(0,document.querySelector('#lecture-part-3').getBoundingClientRect().top+scrollY+50));
  const before=await page.evaluate(()=>scrollY);
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('cvs102-reading-v1:Cell_Biology/1:ultra'))?.section===3);
  await page.goto(base+'#notes/Biochemistry/1');
  await page.locator('#notes-heading').getByText(/Amino acids/).waitFor();
  await page.goto(base+reading+'/resume');
  await page.waitForFunction(y=>Math.abs(window.scrollY-y)<5,before);
  await page.goto(base+'#topic-practice/Biochemistry/7');
  assert(await page.locator('.chatgpt-tag').isVisible());
  await page.locator('[name=topic-choice]').nth(1).check();
  await page.locator('#topic-next').click();
  assert(await page.getByRole('heading',{name:'Correct',exact:true}).isVisible());
  assert(await page.locator('.answer-box a[href="#notes/Biochemistry/7/2"]').isVisible());
  await page.locator('#include-chatgpt').uncheck();
  assert(await page.getByText('Enable Include ChatGPT-made questions to practise this topic.').isVisible());
  await page.locator('#include-chatgpt').check();
  assert(await page.getByRole('heading',{name:'Correct',exact:true}).isVisible());
  await page.goto(base+'#database');
  await page.locator('#filter-status').selectOption('review');
  assert.match(await page.locator('#db-count').textContent(),/^85 of 330/);
  await page.locator('#filter-status').selectOption('chatgpt');
  assert.match(await page.locator('#db-count').textContent(),/^33 of 330/);
  await page.locator('#anki-scope').selectOption('filtered');
  for(const id of ['pdf-export','anki-export']){
   const download=page.waitForEvent('download');
   await page.locator('#'+id).click();
   const finished=await download;
   assert.equal(await finished.failure(),null);
   assert.match(finished.suggestedFilename(),/CVS102.*33/);
  }
  await page.goto(base+'#terminology');
  await page.locator('#term-search').fill('troponin');
  assert(await page.locator('.terms-table tbody tr:not([hidden])').count()>0);
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+reading);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await context.setOffline(true);
  await page.reload();
  await page.locator('#notes-heading').waitFor();
  await page.goto(base+'#database');
  await page.locator('#db-count').waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS: 52 default, generated toggle, two reading modes, diagrams, exact resume, graded topic, source filters, PDF, Anki, phone layout and offline.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
