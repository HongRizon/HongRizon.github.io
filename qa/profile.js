// Offline tests for the CV, links and annual distributions.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL,fileURLToPath}=require('node:url');
const {chromium}=require('./runner.js');
const root=path.resolve(__dirname,'..');
const file=pathToFileURL(path.join(root,'index.html')).href;
const yearly={};
for(const row of fs.readFileSync(path.join(root,'data','usdkrw.csv'),'utf8').trim().split(/\r?\n/).slice(1)){
 const [day,v]=row.split(',');
 (yearly[day.slice(0,4)]??=[]).push(+v);
}
const first=Number(Object.keys(yearly)[0]),last=Number(Object.keys(yearly).at(-1));
const fmt=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
(async()=>{
 const b=await chromium.launch();
 let checks=0;
 const test=(ok,label)=>{assert.ok(ok,label);checks++};
 const errors=[];
 try{
  for(const width of [1280,390,320]){
   const ctx=await b.newContext({viewport:{width,height:width===1280?800:844},reducedMotion:'reduce',hasTouch:width<600});
   const p=await ctx.newPage();p.setDefaultTimeout(5000);
   p.on('pageerror',e=>errors.push(e.message));
   p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
   await p.addInitScript(()=>{window.print=()=>{window.requestedPrint=true}});
   await p.goto(file);
   await p.evaluate(async()=>{await document.fonts.ready});
   test(await p.evaluate(()=>[...document.fonts].filter(f=>f.status==='loaded').length>=3),'Web fonts are available offline');
   const fields=await p.locator('.interests').evaluate(el=>el.lastChild.textContent.trim());
   test(fields.length>0&&await p.isVisible('.interests')&&[await p.title(),await p.getAttribute('meta[name="description"]','content'),await p.getAttribute('meta[property="og:title"]','content')].every(value=>value.includes(fields)),'Visible interests agree with the page and sharing metadata');
   test(await p.isVisible('.cv')&&await p.isVisible('nav a[href="#papers"]'),'Persistent actions');
   test((await p.locator('#pit-rae h3').boundingBox()).y<700,'First paper is on the initial screen');
   test(await p.evaluate(()=>matchMedia('(max-width:780px)').matches===!!document.querySelector('#papers + .land')),'Reading order');
   test(await p.evaluate(()=>!!document.querySelector('#contact #print-cv')&&!document.querySelector('.topwrap #print-cv')),'Contact has the print action while the header keeps the PDF');
   test(await p.evaluate(()=>{const el=document.querySelector('.consult');return /Python/.test(el.innerText)&&/out[- ]of[- ]sample/.test(el.innerText)&&el.getBoundingClientRect().bottom<innerHeight}),'Python and validation on first screen');
   test(await p.evaluate(()=>{const text=document.querySelector('#pit-rae .finding').innerText;return text.includes('22,791') && text.includes('1.23%') && text.includes('LightGBM')}),'Main research evidence visible before opening details');
   test(await p.isVisible('#pit-rae .credit') && (await p.innerText('#pit-rae .finding')).includes('12 quarters'),'Contribution and consistency are visible');
   const metrics=await p.evaluate(()=>['#at-end','#whole-path'].map(sel=>document.querySelector(sel).textContent.split(' ')[0]));
   test(await p.evaluate(()=>{const el=document.querySelector('.experiment');return el.innerText.includes('90%')&&!/EWMA|overlapping windows|fx-method|fx-n/.test(el.outerHTML)}),'Coverage stays concise without hidden model or sample notes');
   const fx=await ctx.newPage();
   await fx.goto(pathToFileURL(path.join(root,'usdkrw.html')).href);
   const actual=await fx.evaluate(()=>['#coverage-end','#coverage-path'].map(sel=>document.querySelector(sel).textContent));
   test(metrics.every((v,i)=>v===actual[i]) && (await p.getAttribute('.explore','href')).startsWith('usdkrw.html'),'Summary agrees with forecast explorer');
   test(!await fx.isVisible('#method .downloads')&&!await fx.isVisible('#forecast-body')&&!/EWMA|√252/.test(await fx.innerText('body')),'Method, downloads and table start collapsed');
   await fx.goto(new URL(await p.getAttribute('.method-link','href'),file).href);
   test(await fx.isVisible('#method .downloads'),'Direct method, data and Python link');
   test((await fx.innerText('#method .method-note')).includes('EWMA') &&
    await fx.locator('#method .sources a:visible').count()===2 &&
    await fx.locator('#n-days,#coverage-counts,#calib50,#miss-rate').count()===0 &&
    !/√252|[σ²]|Reproduce the coverage/i.test(await fx.innerText('#method')),'Method provides sources and model without duplicate calculations');
   await fx.evaluate(()=>document.fonts.ready);
   test(await fx.evaluate(()=>[...document.querySelectorAll('#method a[download]')].length===3 &&
     [...document.querySelectorAll('#method a[download]')].every(a=>{const r=a.getBoundingClientRect();return r.top>=0 && r.bottom<=innerHeight})),
    'All three downloads are visible after following the method link');
   await fx.close();
   const jump=p.locator('.intro a[href="#pit-rae"]');
   test(await jump.isVisible(),'Opening research links to first article');
   const example=p.locator('.case-link');
   if(await example.count()){
    const origin=await example.getAttribute('data-origin');
    const view=await ctx.newPage();
    await view.goto(await example.evaluate(a=>a.href));
    await view.locator('#financial-lab.chart-ready').waitFor();
    const text=await view.innerText('#fx-outcome');
    test(await view.getAttribute('#selected-date','datetime')===origin&&text.includes('inside that date')&&text.includes('First outside at step'),'Preview and explorer use the same crossing');
    await view.locator('#method summary').click();
    await view.locator('#download-forecast[download="usdkrw-forecast-'+origin+'.csv"]').waitFor();
    test(await view.innerText('#coverage-path')===metrics[1],'Example does not change aggregate coverage');
    await view.close();
   }
   await p.keyboard.press('Tab');await p.keyboard.press('Enter');
   test(await p.evaluate(()=>document.activeElement.id==='main'),'Skip link');
   test(await p.isVisible('#print-cv'),'Visible print action');
   await p.click('#print-cv');test(await p.evaluate(()=>window.requestedPrint),'Print action opens browser dialog');
   test(await p.evaluate(()=>document.querySelector('.rank span').getBoundingClientRect().bottom<innerHeight&&document.querySelector('.rank span').textContent==='2nd in Korea, 31st worldwide'),'Competition result on first screen');
   await p.click('.rank a');await p.waitForTimeout(100);
   test(await p.evaluate(()=>{const r=document.querySelector('#arc-result').getBoundingClientRect();return location.hash==='#arc-result'&&r.top>=60&&r.bottom<innerHeight}),'Result jumps to correct competition');
   await p.click('#mock-results summary');
   test(await p.isVisible('#mock-results dd')&&['13th','29th','35th competition','65th','70th'].every(v=>fs.readFileSync(path.join(root,'index.html'),'utf8').includes(v)),'Both mock investment results with edition separate from rank');
   await p.click('#mock-results summary');
   const mode=p.locator('header button.mode'),reset=p.locator('footer button.theme-reset');
   const theme=async (scheme,choice)=>await p.getAttribute('html','data-theme')===choice &&
    await p.evaluate(()=>localStorage.getItem('sbh-theme'))===choice &&
    await p.evaluate(()=>getComputedStyle(document.documentElement).colorScheme)===scheme &&
    await mode.getAttribute('aria-label')===(scheme==='light'?'Switch to dark mode':'Switch to light mode') &&
    await reset.isVisible()===!!choice;
   test(await theme('light',null)&&await p.locator('#themes,input[name="theme"]').count()===0,'Single theme button follows the system');
   await p.emulateMedia({colorScheme:'dark'});
   await p.getByRole('button',{name:'Switch to light mode'}).waitFor();
   test(await theme('dark',null),'Follows a system theme change');
   if(width<600)await mode.tap();else await mode.press('Enter');
   test(await theme('light','light')&&await reset.innerText()==='Use system theme','One activation switches from system dark to light');
   await mode.press('Space');
   test(await theme('dark','dark')&&await mode.evaluate(el=>el===document.activeElement),'Space switches back and preserves focus');
   await p.emulateMedia({colorScheme:'light'});
   test(await theme('dark','dark'),'Explicit theme overrides system changes');
   await p.reload();
   test(await theme('dark','dark'),'Persistent theme');
   await reset.press('Enter');
   test(await theme('light',null),'Reset clears the saved choice and follows the system');
   for(const hash of ['#papers','#experience','#contact','#education']){
    const nav=p.locator('nav a[href="'+hash+'"]');
    if(!await nav.isVisible())continue;
    await nav.click();await p.waitForTimeout(80);
    const box=await p.locator(hash+' h2').boundingBox();
    test(box.y>=60 && box.y<844,'Visible section '+hash);
    test(await nav.getAttribute('aria-current')==='location','Selected section '+hash);
   }
   await p.click('#copy-email');await p.waitForFunction(()=>document.querySelector('#feedback').textContent.length>0);
   test(await p.evaluate(()=>document.querySelector('#feedback').textContent.includes('copied')||getSelection().toString()===document.querySelector('#address').textContent),'Copy or select address');
   test(await p.isVisible('.distinction')&&await p.locator('#conferences article:visible').count()===0,'Award visible with conference list collapsed');
   await p.click('#conferences summary');
   test(await p.isVisible('.distinction')&&await p.locator('#conferences article:visible').count()===3,'Award and all three expanded conference entries');
   await p.click('.notes summary');await p.click('#key summary');
   test(await p.isVisible('.notes table')&&await p.isVisible('#key p')&&await p.locator('#conferences article:visible').count()===3,'Expanded research and key');
   test(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Expanded width');
   test(await p.evaluate(()=>{
    const note=document.querySelector('#key p').getBoundingClientRect();
    const controls=document.querySelector('.range').getBoundingClientRect();
    return note.top>=controls.bottom || controls.top>=note.bottom;
   }),'Expanded chart key clears the year controls');
   await p.click('#key summary');
   const year=async()=>Number(await p.textContent('#year'));
   await p.click('#earlier');
   test(await year()===last-1,'Previous year');
   await p.click('#later');
   test(await year()===last&&await p.isDisabled('#later'),'Latest year');
   const slider=p.locator('#art');
   await slider.press('Home');
   test(await year()===first&&await p.isDisabled('#earlier'),'Earliest year');
   const positions=()=>p.locator('#earlier,#year,#later').evaluateAll(nodes=>nodes.map(node=>{
    const {x,y,width,height}=node.getBoundingClientRect();
    return [x+scrollX,y+scrollY,width,height];
   }));
   const anchors=await positions();
   for(let y=first;y<=last;y++){
    const values=yearly[y];
    const range=fmt(Math.min(...values))+'–'+fmt(Math.max(...values));
    test(await year()===y&&await p.textContent('#annual-values')===range&&
      (await slider.getAttribute('aria-valuetext')).includes(values.length+' observations'),'Observed range '+y);
    assert.deepEqual(await positions(),anchors,'Year controls moved at '+y+' on '+width+'px');
    await slider.press('ArrowRight');
   }
   await slider.press('PageDown');test(await year()===last-5,'Year paging');
   await slider.press('End');test(await year()===last,'Last year');
   const marker=p.locator('.ridge[data-year="2015"] text');
   if(width<600)await marker.tap();else await marker.hover();
   test(await year()===2015,'Pointer select year');
   for(const bib of await p.locator('.bib').all()){
    const [dl]=await Promise.all([p.waitForEvent('download'),bib.click()]);
    const content=fs.readFileSync(await dl.path(),'utf8');
    const article=await bib.evaluate(el=>el.closest('article').querySelector('h3 a').href);
    test(content.includes(article.split('doi.org/')[1]),'Citation DOI');
    test(content===fs.readFileSync(path.join(root,'assets',dl.suggestedFilename()),'utf8'),'Citation matches the shipped file');
   }
   const local=await p.evaluate(()=>[...document.querySelectorAll('a[href],link[href]')].map(a=>a.href).filter(url=>url.startsWith('file:')));
   for(const url of local)test(fs.existsSync(fileURLToPath(url)),url);
   test(fs.readFileSync(path.join(root,'SeungBin-Hong-CV.pdf')).subarray(0,5).toString()==='%PDF-','CV');
   await p.goto(file+'#research');await p.waitForURL('**/index.html#papers');
   await p.evaluate(()=>document.documentElement.style.fontSize='200%');
   await p.waitForFunction(()=>parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)>document.querySelector('.topbar').offsetHeight);
   await p.locator('nav a[href="#papers"]').click();
   test(await p.evaluate(()=>document.querySelector('#papers').getBoundingClientRect().top>=document.querySelector('.topbar').getBoundingClientRect().bottom),'Research heading clears enlarged navigation');
   await p.goto(file+'#method');await p.waitForURL('**/usdkrw.html#method');
   test(await p.isVisible('.downloads'),'Old method link routes to Python example');
   await ctx.close();
  }
  const p=await b.newPage({javaScriptEnabled:false,viewport:{width:390,height:844}});
  await p.goto(file);
  test(await p.locator('.mode:visible,.theme-reset:visible').count()===0,'Static profile hides theme controls');
  test(await p.isVisible('.cv')&&await p.isVisible('#pit-rae')&&!await p.isVisible('#earlier')&&await p.isVisible('#art'),'Static CV fallback');
  test(!/EWMA|overlapping windows/i.test(await p.innerText('.experiment')) && (await p.innerText('.experiment')).includes('90%'),'Static profile uses the same compact coverage summary');
  if(await p.evaluate(()=>CSS.supports('reading-flow','flex-visual'))){
   await p.locator('.social a').last().focus();
   await p.keyboard.press('Tab');
   test(await p.evaluate(()=>document.activeElement===document.querySelector('#pit-rae h3 a')),'Mobile keyboard follows visible research order without scripts');
  }
  await p.goto(pathToFileURL(path.join(root,'usdkrw.html')).href);
  test(await p.locator('.mode:visible,.theme-reset:visible').count()===0,'Static explorer hides theme controls');
  test(!await p.isVisible('#method .downloads')&&!await p.isVisible('#forecast-body')&&!/EWMA|√252/.test(await p.innerText('body')),'Static explorer keeps details collapsed');
  await p.locator('#method summary').click();
  test(await p.isVisible('#method .method-note') && await p.locator('#method a[download]:visible').count()===3, 'Static method and downloads available without scripting');
  test(errors.length===0,errors.join('\n'));
  console.log(checks+' profile checks passed');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
