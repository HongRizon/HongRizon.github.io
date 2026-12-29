// Cross-check color tokens that a DOM scan may leave for review (SVG and charts).
const {chromium}=require('./runner.js');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const path=require('node:path');
function luminance(hex){
 const rgb=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255)
   .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
}
function ratio(a,b){
 const x=luminance(a),y=luminance(b);
 return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}
(async()=>{
 const browser=await chromium.launch();
 try{
  const profile={};
  for(const pageName of ['index','usdkrw'])for(const colorScheme of ['light','dark']){
   const p=await browser.newPage({colorScheme});
   await p.goto(pathToFileURL(path.resolve(__dirname,'..',pageName+'.html')).href);
   const v=await p.evaluate(()=>{
    const style=getComputedStyle(document.documentElement);
    return Object.fromEntries('paper surface wash ink text muted accent quiet line strong rust plot miss up down'.split(' ').map(k=>[k,style.getPropertyValue('--'+k).trim()]));
   });
   assert.equal(v.paper,colorScheme==='dark'?'#101112':'#f9f9f5',pageName+' page background');
   assert.equal(v.accent,colorScheme==='dark'?'#68b4dc':'#10648d');
   assert.equal(v.rust,'#bc7120');
   assert.equal(v.plot,v.accent);
   assert.equal(v.quiet,v.accent);
   if(pageName==='index')profile[colorScheme]=v;
   else {
    const first=profile[colorScheme];
    for(const k of ['paper','ink','text','muted','line','strong','accent','quiet','plot','rust','wash']){
     assert.equal(v[k],first[k],colorScheme+' palette mismatch: '+k);
    }
    assert.equal(v.surface,first.wash);
    assert.equal(v.miss,first.rust);
    assert.equal(v.up,first.plot);
    assert.equal(v.down,first.plot);
   }
   const body=['ink','text','muted','accent','quiet','rust'];
   const textRatios=body.flatMap(k=>[ratio(v[k],v.paper),ratio(v[k],v.surface||v.wash)]);
   const lines=['plot','miss','up','rust','strong'].filter(k=>v[k]).map(k=>ratio(v[k],v.paper));
   console.log(pageName,colorScheme,'min text',Math.min(...textRatios).toFixed(2),'min trace or marker',Math.min(...lines).toFixed(2));
   if(!(Math.min(...textRatios)>=4.5 && Math.min(...lines)>=3))process.exitCode=1;
   await p.close();
  }
 }finally{await browser.close()}
})();
