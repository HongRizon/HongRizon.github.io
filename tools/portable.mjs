// Run after build.mjs. No browser, packages or network are required to export.
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
const dest=path.resolve(process.argv[2] || path.join(root,'portable'))
const read=(name,encoding)=>fs.readFileSync(path.join(root,name),encoding)
const types={png:'image/png',svg:'image/svg+xml',woff2:'font/woff2',pdf:'application/pdf',
 csv:'text/csv',bib:'application/x-bibtex',py:'text/x-python'}
function inline(name){
 const mime=types[name.split('.').at(-1)]
 if(!mime || name.includes('..')) throw Error('Unsupported local asset '+name)
 return 'data:'+mime+';base64,'+read(name).toString('base64')
}
function embed(file){
 return read(file,'utf8')
  .replace(/url\((['"]?)(assets\/[\w.-]+\.woff2)\1\)/g,(_,q,name)=>'url('+inline(name)+')')
  .replace(/<link\b[^>]*href="([\w./-]+)"[^>]*>/g,(tag,name)=>
   tag.includes('rel="alternate"') ? '' : tag.replace('href="'+name+'"','href="'+inline(name)+'"'))
  .replace(/href="usdkrw\.html#(method|example)"/g,'data-section="$1" href="#usdkrw"')
  .replace(/<a\b[^>]*href="([\w./-]+)"[^>]*>/g,(tag,name)=>{
   if(name==='usdkrw.html')return tag.replace('href="'+name+'"','href="#usdkrw"')
   if(name==='index.html')return tag.replace('href="'+name+'"','href="#main" target="_parent" data-profile')
   const filename=path.basename(name)
   return tag.replace(/\sdata-citation="[^"]*"/g,'').replace(/\sdownload(?:="[^"]*")?/g,'').replace('View CV (PDF)','Download CV (PDF)')
    .replace('href="'+name+'"','data-local download="'+filename+'" href="'+inline(name)+'"')
  })
}

// Keep data URLs for browsers with scripts disabled. Native download links with
// object URLs also work when the file is renamed, moved or opened from file://.
function downloads(doc){
 for(const a of doc.querySelectorAll('a[data-local]')){
  const [prefix,payload]=a.href.split(',')
  const bytes=Uint8Array.from(atob(payload),x=>x.charCodeAt(0))
  a.href=URL.createObjectURL(new Blob([bytes],{type:prefix.slice(5,-7)}))
 }
}

function portable(){
 const homeTitle=document.title, root=document.documentElement
 const dialog=document.getElementById('usdkrw')
 const targets={usdkrw:'',example:'example',work:'','financial-lab':'',implementation:'method',method:'method',plot:'plot','forecast-data':'forecast-data'}
 let frame, content, opener
 const target=()=>targets[location.hash.slice(1)]
 const theme=doc=>doc.documentElement.dataset.theme||'system'
 function sync(a,b){
  if(theme(a)!==theme(b))b.defaultView.dispatchEvent(new b.defaultView.StorageEvent('storage',{key:'sbh-theme',newValue:theme(a)}))
 }
 function back(){
  if(history.state?.portableExplorer)history.back()
  else location.replace('#main')
 }
 function position(){
  if(!content||!dialog.open)return
  const item=content.getElementById(target())
  if(item?.tagName==='DETAILS')item.open=true
  if(item)item.scrollIntoView({block:'start',behavior:'instant'})
  else frame.contentWindow.scrollTo({top:0,behavior:'instant'})
 }
 function selectExample(){
  const example=target()==='example'
  content.documentElement.toggleAttribute('data-example',example)
  if(example)content.dispatchEvent(new Event('portfolio:example'))
 }
 function loaded(){
  const doc=frame.contentDocument
  if(!doc?.getElementById('financial-lab'))return
  content=doc
  selectExample()
  downloads(doc)
  sync(document,doc)
  doc.addEventListener('portfolio:theme',()=>sync(doc,document))
  doc.addEventListener('keydown',e=>{
   if(e.key!=='Escape')return
   e.preventDefault()
   // A second Escape returns to the CV after dismissing the replication note.
   const note=doc.getElementById('replication')
   if(note?.hidePopover && note.matches(':popover-open'))note.hidePopover()
   else back()
  })
  doc.addEventListener('click',e=>{
   const link=e.target.closest('a')
   if(!link)return
   if(link.hasAttribute('data-profile')){e.preventDefault();back()}
   else if(link.matches('.skip')){
    e.preventDefault()
    doc.getElementById('main').focus()
   }
  })
  if(dialog.open)document.title=doc.title
  position()
  doc.fonts.ready.then(position)
 }
 function route(){
  if(!Object.hasOwn(targets,location.hash.slice(1))){
   if(dialog.open){
    dialog.close()
    root.classList.remove('exploring')
    document.title=homeTitle
    opener?.focus({preventScroll:true})
    opener=null
   }
   return
  }
  if(!dialog.open){
   root.classList.add('exploring')
   dialog.showModal()
  }
  if(!frame){
   // The same embedded iframe works as a static fallback without JavaScript.
   const template=document.createElement('template')
   template.innerHTML=dialog.querySelector('noscript').textContent
   frame=template.content.firstElementChild
   frame.addEventListener('load',loaded)
   dialog.append(frame)
  }else if(content){
   selectExample()
   sync(document,content)
   document.title=content.title
   position()
  }
  frame.focus({preventScroll:true})
 }
 downloads(document)
 document.addEventListener('click',e=>{
  const link=e.target.closest('a[href="#usdkrw"]')
  if(!link||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button)return
  e.preventDefault()
  opener=link
  history.pushState({portableExplorer:true},'','#'+(link.dataset.section||'usdkrw'))
  route()
 })
 dialog.addEventListener('cancel',e=>{e.preventDefault();back()})
 addEventListener('hashchange',route)
 route()
}

// The standalone document handles explorer fragments locally.
const profile=embed('index.html').replace('<html lang="en">','<html lang="en" data-portable>')
const explorer=embed('usdkrw.html').replace(/<head>/,'<head>\n<base target="_blank">')
 .replace('class="skip" href="#main"','class="skip" target="_self" href="#main"')
const attr=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const licenses=fs.readdirSync(path.join(root,'assets')).filter(n=>n.endsWith('-OFL.txt')).sort()
 .map(n=>read('assets/'+n,'utf8')).join('\n').replaceAll('</script','<\\/script')
const style=`<style>
html.exploring,html:has(#usdkrw:target){overflow:hidden}
#usdkrw{position:fixed;inset:0;padding:0;margin:0;width:100%;height:100%;max-width:none;max-height:none;border:0;background:var(--paper);overflow:hidden}
#usdkrw:target{display:block;z-index:2147483647}
#usdkrw iframe{display:block;width:100%;height:100%;border:0}
</style>`
const extra=`<dialog id="usdkrw" aria-label="USD/KRW prediction intervals"><noscript><iframe title="USD/KRW prediction intervals" srcdoc="${attr(explorer)}"></iframe></noscript></dialog>
<script type="text/plain" id="font-licenses">${licenses}</script>
<script>(()=>{${downloads}
(${portable})();})();</script>`
const result=profile.replace('</head>',()=>style+'\n</head>').replace('</body>',()=>extra+'\n</body>')
if(!result.includes('data-portable>')||!result.includes('id="usdkrw"')||!result.includes('href="#usdkrw"'))throw Error('Missing portable navigation')
fs.mkdirSync(dest,{recursive:true})
const output=path.join(dest,'HongRizon.html')
fs.writeFileSync(output,result)
console.log('Wrote '+output+' ('+Buffer.byteLength(result)+' bytes)')
