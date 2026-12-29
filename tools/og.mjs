// Render the sharing image and icons from the profile's local typefaces and graphic.
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
const {chromium}=createRequire(import.meta.url)('../qa/runner.js')
const root=new URL('../',import.meta.url)
const asset=name=>fileURLToPath(new URL(name,root))
const mark=fs.readFileSync(asset('assets/mark.svg'),'utf8').trim()
const browser=await chromium.launch()
try{
 const p=await browser.newPage({colorScheme:'light',viewport:{width:1200,height:630}})
 await p.goto(new URL('index.html',root).href)
 await p.addStyleTag({content:
  '.card{padding:60px 64px 56px;width:1200px;height:630px;display:grid;grid-template-columns:1fr 540px;gap:0 20px;align-items:center}'+
  '.copy{padding-bottom:15px}.card .mark{width:58px;height:auto;display:block;margin-bottom:35px}'+
  '.card h1{font-size:71px;letter-spacing:-.04em;line-height:1.1;margin-bottom:15px}.card .local{font-size:25px;color:var(--muted)}'+
  '.card .subject{font-size:31px;text-wrap:balance;line-height:1.42;color:var(--accent);letter-spacing:-.032em;margin-top:43px}'+
  '.card .art{margin-top:30px}.byline{border-top:1px solid var(--strong);padding-top:24px;grid-column:1/-1;display:flex;justify-content:space-between;align-self:end;font-size:20px;letter-spacing:-.02em}'+
  '.card .byline span:last-child{color:var(--accent)}'
 })
 await p.evaluate(()=>{
  const fields=document.querySelector('.interests').lastChild.textContent
  const mark=document.querySelector('.mark').outerHTML, art=document.querySelector('#art').outerHTML
  document.body.innerHTML='<main class="card"><div class="copy">'+mark+'<h1>SeungBin Hong</h1><div lang="ko" class="local">홍승빈</div><p class="subject"></p></div>'+art+'<div class="byline"><span>Jeju National University &nbsp; · &nbsp; WorldQuant BRAIN</span><span>hongrizon.github.io</span></div></main>'
  document.querySelector('.subject').textContent=fields
 })
 await p.evaluate(async()=>{await document.fonts.ready});await p.screenshot({path:asset('og.png')})
 for(const [w,file] of [[32,'favicon-32.png'],[180,'apple-touch-icon.png']]){
  const icon=await browser.newPage({viewport:{width:w,height:w}})
  const pad=w===32?2:23
  await icon.setContent('<!DOCTYPE html><html><body style="margin:0;display:grid;place-items:center;background:#f9f9f5;height:100vh"><div style="width:'+(w-pad*2)+'px">'+mark.replace('<svg ','<svg style="display:block" ')+'</div></body></html>')
  await icon.screenshot({path:asset(file)})
 }
}finally{await browser.close()}
console.log('Rendered og.png, favicon-32.png and apple-touch-icon.png')
