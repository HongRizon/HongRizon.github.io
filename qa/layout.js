const {chromium}=require('./runner.js')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const b=await chromium.launch()
 const p=await b.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
 await p.goto(pathToFileURL(require('path').resolve(__dirname,'..','index.html')).href)
 await p.evaluate(()=>document.fonts.ready)
 const widths=[...new Set([...Array.from({length:134},(_,i)=>320+i),...Array.from({length:102},(_,i)=>458+i*7),...([479,620,780,959,1100,1140,1280,1440,1534,1918].flatMap(w=>[w,w+1,w+2]))])].sort((a,b)=>a-b)
 const failures=[]
 for(const width of widths){
  await p.setViewportSize({width,height:900})
  const v=await p.evaluate(()=>{
   const el=s=>document.querySelector(s),box=s=>el(s).getBoundingClientRect()
   let flags=[]
   if(document.documentElement.scrollWidth>innerWidth)flags.push('document')
   for(const sel of ['.topwrap','h1','.resources','.rank','.art','.social','.article-body','.actions','.figline','.paper','.awards','.email','footer']){
    if(el(sel).scrollWidth>el(sel).clientWidth+1)flags.push(sel+'+'+(el(sel).scrollWidth-el(sel).clientWidth))
   }
   const key=box('#key summary'), range=box('.range')
   if(key.right>range.left-2 && key.bottom>range.top+0.5 && key.top<range.bottom-0.5)flags.push('chart controls overlap')
   const stats=document.querySelectorAll('.coverage-link > span')
   if(Math.abs(stats[0].getBoundingClientRect().y-stats[1].getBoundingClientRect().y)>2)flags.push('coverage split')
   // Count actual lines. A 44px tap target can hold a single line or two.
   for(const sel of ['.method-link','.explore > span']){
    const r=document.createRange()
    r.selectNodeContents(el(sel))
    const y=Array.from(r.getClientRects()).filter(rect=>rect.width>0).map(rect=>rect.top)
    if(!y.length||Math.max(...y)-Math.min(...y)>2)flags.push('coverage row wrapped '+sel)
   }
   if(innerWidth<1130 && ['.explore','.method-link'].some(sel=>box(sel).height<44))flags.push('small tap target')
   if(Math.abs(box('.explore').top-box('.method-link').top)>2)flags.push('coverage links split')
   if(innerWidth>=1130&&Math.abs(box('.coverage-link').top+box('.coverage-link').height/2-box('.explore').top-box('.explore').height/2)>2)flags.push('coverage misaligned')
   if(innerWidth===360 && box('#pit-rae .resources').bottom>800)flags.push('replication links off screen')
   if(innerWidth===390 && box('#pit-rae .resources').bottom>844)flags.push('replication links off screen')
   if(box('.social').height>72)flags.push('social wrapped')
   const mode=box('header button.mode')
   if(mode.right>innerWidth-6)flags.push('clipped theme')
   if(mode.width<44||mode.height<44)flags.push('small theme button')
   if(box('nav').right>box('.cv').left-2)flags.push('nav collision')
   if(box('h1').height>parseFloat(getComputedStyle(el('h1')).lineHeight)*1.25)flags.push('name wrapped')
   if(box('.rank span').bottom>600||box('#pit-rae h3').top>700)flags.push('above fold')
   return flags
  })
  if(v.length)failures.push([width,v])
 }
 console.log('Widths tested',widths.length,'errors',failures.length,JSON.stringify(failures).slice(0,1800))
 await b.close()
 if(failures.length)process.exitCode=1
})()
