// Offline visual regression matrix for both shipped documents.
const {chromium}=require('./runner.js');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const out=path.resolve(__dirname,'out');
(async()=>{
 const browser=await chromium.launch();
 const errors=[];
 const dimensions=[[320,720],[360,800],[375,820],[390,844],[430,900],[600,900],[768,1024],[781,830],[820,950],[960,900],[1024,768],[1280,800],[1440,900],[1534,937],[1920,1080]];
 for(const name of ['index','usdkrw']){
  const file=pathToFileURL(path.resolve(__dirname,'..',name+'.html')).href;
  for(const scheme of ['light','dark','forced','nojs']){
   const ctx=await browser.newContext({colorScheme:scheme==='dark'?'dark':'light',reducedMotion:'reduce',javaScriptEnabled:scheme!=='nojs',forcedColors:scheme==='forced'?'active':'none'});
   const p=await ctx.newPage();
   p.on('pageerror',e=>errors.push(e.message));
   p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
   await p.goto(file);
   for(const [width,height] of dimensions){
    if(['nojs','forced'].includes(scheme)&&![390,1280].includes(width))continue;
    await p.setViewportSize({width,height});
    if(scheme==='nojs')await p.waitForTimeout(130);
    else await p.evaluate(async()=>{await document.fonts.ready; await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
    const m=await p.evaluate(()=>({overflow:document.documentElement.scrollWidth-innerWidth,body:document.body.scrollHeight,firstPaper:document.querySelector('#pit-rae h3')?.getBoundingClientRect().top,wraps:[...document.querySelectorAll('h1,.article-body,.resources,.topwrap,.figline')].filter(el=>el.scrollWidth-el.clientWidth>2).map(el=>(el.className||el.tagName)+' +'+(el.scrollWidth-el.clientWidth)).join(', ')}));
    if(m.overflow>0||m.wraps)errors.push(name+' '+width+' '+scheme+' '+JSON.stringify(m));
    if(scheme==='light')console.log(name,width,'height',m.body,'first paper',m.firstPaper?.toFixed(0),'overflow',m.overflow);
    if(name==='index' && [1534,390].includes(width) && scheme==='light')await p.screenshot({path:path.join(out,'HongRizon-'+width+'.png')});
    if([320,390,781,820,1280,1440].includes(width))await p.screenshot({path:path.join(out,name+'-'+width+'-'+scheme+'.png'),fullPage:true});
   }
   await ctx.close();
  }
 }
 await browser.close();
 if(errors.length){console.log(errors);process.exitCode=1}
})();
