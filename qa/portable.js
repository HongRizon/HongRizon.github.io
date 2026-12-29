// Run after tools/portable.mjs. Copy only the standalone HTML to an empty
// directory, block the network and compare all bundled downloads byte for byte.
const {chromium}=require('./runner.js')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..')
const exported=path.resolve(process.argv[2]||path.join(root,'portable','HongRizon.html'))
;(async()=>{
 const browser=await chromium.launch()
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sbh-'))
 const moved=path.join(dir,'Offline CV.html')
 const url=pathToFileURL(moved).href
 const errors=[]
 let count=0
 try{
  fs.copyFileSync(exported,moved)
  for(const variant of ['desktop','mobile','static']){
   const mobile=variant==='mobile'
   const ctx=await browser.newContext({offline:true,javaScriptEnabled:variant!=='static',
    viewport:{width:mobile?360:1280,height:820},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'})
   const page=await ctx.newPage()
   page.setDefaultTimeout(5000)
   page.on('pageerror',e=>errors.push(e.message))
   page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
   page.on('request',r=>{
    if(!r.url().startsWith(url)&&!/^(?:blob:|data:|about:)/.test(r.url()))errors.push(r.url())
   })
   const download=async(link,folder='')=>{
    const [file]=await Promise.all([page.waitForEvent('download'),link.click()])
    const original=path.join(root,folder,file.suggestedFilename())
    assert.ok(fs.readFileSync(await file.path()).equals(fs.readFileSync(original)),original)
    count++
   }
   const fonts=async loc=>assert.ok(await loc.evaluate(async el=>{
    const d=el.ownerDocument
    await Promise.all([...d.fonts].map(f=>f.load()))
    await d.fonts.ready
    return d.documentElement.scrollWidth<=d.defaultView.innerWidth && [...d.fonts].filter(f=>f.status==='loaded').length>=3
   }),'Offline fonts and viewport on '+variant)
   await page.addInitScript(()=>{window.print=()=>{window.printCalled=true}})
   await page.goto(url)
   await fonts(page.locator('body'))
   const fx=page.frameLocator('#usdkrw iframe'), modal=page.locator('#usdkrw')
   if(variant!=='mobile'){
    await download(page.locator('.cv'))
    for(const bib of await page.locator('.bib').all())await download(bib,'assets')
    await page.click('#key summary')
    await download(page.locator('#key a[download]'),'data')
   }
   if(variant!=='static'){
    await page.click('#print-cv')
    assert.ok(await page.evaluate(()=>window.printCalled),'Print action')
    await page.locator('#art').press('ArrowLeft')
    const mode=page.locator('header button.mode')
    if(mobile)await mode.tap();else await mode.click()
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark')
   }else assert.equal(await page.locator('.mode:visible,.theme-reset:visible').count(),0)
   if(mobile)await page.tap('.explore')
   else await page.click('.explore')
   await modal.waitFor({state:'visible'})
   await fx.locator('#plot').waitFor()
   await fonts(fx.locator('body'))
   if(variant==='static'){
    assert.equal(await fx.locator('.mode:visible,.theme-reset:visible').count(),0)
    await fx.locator('#method summary').click()
    const [file]=await Promise.all([page.waitForEvent('download'),fx.locator('#download-forecast').click()])
    assert.equal(file.suggestedFilename(),'usdkrw-forecast-'+await fx.locator('#selected-date').getAttribute('datetime')+'.csv')
    assert.equal(fs.readFileSync(await file.path(),'utf8').trim().split('\n').length,21)
    await fx.locator('#forecast-data summary').click()
    assert.equal(await fx.locator('#forecast-body tr:visible').count(),20)
    await fx.locator('.site-head a').click()
    await modal.waitFor({state:'hidden'})
    await ctx.close()
    continue
   }
   await fx.locator('#financial-lab.chart-ready').waitFor()
   assert.equal(await fx.locator('html').getAttribute('data-theme'),'dark')
   const mode=fx.locator('header button.mode')
   assert.equal(await mode.getAttribute('aria-label'),'Switch to light mode')
   if(mobile)await mode.tap();else await mode.press('Space')
   assert.equal(await fx.locator('html').getAttribute('data-theme'),'light')
   await fx.locator('#fx-latest').click()
   await fx.locator('#fx-latest:disabled').waitFor()
   await fx.locator('#forecast-date').press('PageDown')
   await fx.locator('#fx-complete:disabled').waitFor()
   await fx.locator('#method summary').click()
   assert.equal(await fx.locator('#method a[data-local]').count(),2)
   for(const a of await fx.locator('#method a[data-local]').all()){
    await download(a,(await a.getAttribute('download')).endsWith('.csv')?'data':'tools')
   }
   await fx.locator('#forecast-data summary').click()
   const [forecast]=await Promise.all([page.waitForEvent('download'),fx.locator('#download-forecast').click()])
   assert.equal(fs.readFileSync(await forecast.path(),'utf8').trim().split('\n').length,21)
   await fx.locator('.site-head a').click()
   await modal.waitFor({state:'hidden'})
   assert.equal(await page.locator('html').getAttribute('data-theme'),'light')
   assert.equal(page.url(),url)
   await page.goForward()
   await modal.waitFor({state:'visible'})
   await fx.locator('footer button.theme-reset').click()
   for(const view of [page,fx]){
    assert.equal(await view.locator('html').getAttribute('data-theme'),null)
    assert.ok(await view.locator('.theme-reset').isHidden())
   }
   assert.equal(await page.evaluate(()=>localStorage.getItem('sbh-theme')),null)
   await page.goBack()
   await modal.waitFor({state:'hidden'})
   await page.click('.method-link')
   await fx.locator('#method[open] .downloads').waitFor()
   assert.equal(page.url(),url+'#method')
   await fx.locator('#method [popovertarget]').press('Enter')
   await fx.locator('#replication').waitFor()
   await page.keyboard.press('Escape')
   await fx.locator('#replication').waitFor({state:'hidden'})
   assert.ok(await modal.isVisible())
   assert.equal(page.url(),url+'#method')
   await fx.locator('.site-head a').click()
   await modal.waitFor({state:'hidden'})
   assert.equal(page.url(),url)
   const preview=page.locator('.case-link')
   if(await preview.count()){
    const origin=await preview.getAttribute('data-origin')
    await preview.click()
    await fx.locator('#selected-date[datetime="'+origin+'"]').waitFor()
    assert.match(await fx.locator('#fx-outcome').innerText(),/inside that date.*First outside at step/)
    await page.keyboard.press('Escape')
    await modal.waitFor({state:'hidden'})
    assert.equal(page.url(),url)
   }
   await page.goto(url+'#research')
   await page.waitForURL(url+'#papers')
   await page.goto(url+'#method')
   await fx.locator('#method[open]').waitFor()
   await fx.locator('.site-head a').click()
   await modal.waitFor({state:'hidden'})
   await page.goto(url+'#forecast-data')
   await page.reload()
   await fx.locator('#forecast-data[open]').waitFor()
   await page.keyboard.press('Escape')
   await modal.waitFor({state:'hidden'})
   await ctx.close()
  }
  assert.deepEqual(errors,[])
  console.log('Portable HTML passed desktop, mobile and no-script checks with '+count+' byte-identical downloads.')
 }finally{
  await browser.close()
  fs.rmSync(dir,{recursive:true,force:true})
 }
})().catch(e=>{console.error(e);process.exitCode=1})
