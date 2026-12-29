(() => {
 'use strict';
 const $=s=>document.querySelector(s);
 const all=s=>Array.from(document.querySelectorAll(s));
 const root=document.documentElement;
 all('.interactive').forEach(el=>el.hidden=false);
 $('#print-cv').addEventListener('click',()=>window.print());
 // Local files have opaque origins. Offer the exact citation bytes as a Blob
 // there, while web deployments use the ordinary, shareable .bib URLs.
 if(location.protocol==='file:'){
  all('.bib[data-citation]').forEach(link=>link.addEventListener('click',event=>{
   event.preventDefault();
   const a=document.createElement('a');
   a.download=link.getAttribute('href').split('/').pop();
   a.href=URL.createObjectURL(new Blob([link.dataset.citation],{type:'application/x-bibtex'}));
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }));
 }
 // Match the DOM reading order to the mobile layout. The figure follows the research on narrow screens.
 const small=matchMedia('(max-width:780px)'), figure=$('.land');
 function order(){
  const previous=small.matches?$('#papers'):$('.bio');
  if(figure.previousElementSibling!==previous)previous.after(figure);
 }
 order();small.addEventListener?.('change',order);
 const plot=$('#art'), lines=all('.ridge'), prev=$('#earlier'),next=$('#later');
 const fmt=x=>Number(x).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
 const selection=document.createElementNS('http://www.w3.org/2000/svg','path');
 selection.setAttribute('class','trace selection');
 selection.setAttribute('transform',lines[0].querySelector('.trace').getAttribute('transform'));
 $('#ridges').append(selection);
 let selected=lines.length-1;
 function highlight(i){
  const target=Math.max(0,Math.min(i,lines.length-1));
  lines[selected].classList.remove('chosen');selected=target;
  const line=lines[selected], {year,lo,hi,count}=line.dataset;
  line.classList.add('chosen');
  // Draw the selected curve on top, even when a later distribution overlaps it.
  selection.setAttribute('d',line.querySelector('.trace').getAttribute('d'));
  $('#year').textContent=year;
  $('#annual-values').textContent=fmt(lo)+'–'+fmt(hi);
  prev.disabled=selected===0;next.disabled=selected===lines.length-1;
  plot.setAttribute('aria-valuenow',year);
  plot.setAttribute('aria-valuetext',year+', '+count+' observations, range '+fmt(lo)+' to '+fmt(hi)+' won per US dollar');
 }
 plot.setAttribute('role','slider');plot.tabIndex=0;
 plot.setAttribute('aria-label','Year of daily USD/KRW distribution');
 plot.setAttribute('aria-valuemin',lines[0].dataset.year);
 plot.setAttribute('aria-valuemax',lines.at(-1).dataset.year);
 highlight(selected);
 plot.addEventListener('keydown',e=>{
  const v={ArrowLeft:selected-1,ArrowRight:selected+1,ArrowDown:selected-1,ArrowUp:selected+1,PageUp:selected+5,PageDown:selected-5,Home:0,End:lines.length-1};
  if(Object.hasOwn(v,e.key)){e.preventDefault();highlight(v[e.key])}
 });
 function choose(e){
  const line=e.target.closest('.ridge');
  if(line){const i=lines.indexOf(line);if(i!==selected)highlight(i)}
  else if(e.target.id==='ridges'){
   const rect=e.target.getBoundingClientRect();
   const x=(e.clientX-rect.left)*530/rect.width,y=(e.clientY-rect.top)*294/rect.height;
   if(x>=55&&x<=501&&y>=46&&y<=263)highlight(Math.round((y-50)*(lines.length-1)/209));
  }
 }
 plot.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')choose(e)});
 plot.addEventListener('click',choose);
 prev.addEventListener('click',()=>highlight(selected-1));next.addEventListener('click',()=>highlight(selected+1));
 const copier=$('#copy-email'),label=$('#copy-email span'),address=$('#address'),status=$('#feedback');
 let timer;
 copier.addEventListener('click',async()=>{
  let ok=false;
  try{await navigator.clipboard.writeText(address.textContent);ok=true}catch{
   const sel=getSelection(),r=document.createRange();r.selectNodeContents(address);sel.removeAllRanges();sel.addRange(r);
   try{ok=document.execCommand('copy')}catch{}
   if(ok)sel.removeAllRanges();
  }
  clearTimeout(timer);
  label.textContent=ok?'Copied':'Select & copy';
  status.textContent=ok?'Email address copied.':'Email selected. Use the copy command.';
  timer=setTimeout(()=>{label.textContent='Copy';status.textContent=''},2400);
 });
 // Preserve links previously shared from the original single-page site.
 const old={research:'#papers',record:'#experience',honors:'#experience',work:'usdkrw.html','financial-lab':'usdkrw.html',implementation:'usdkrw.html#method',plot:'usdkrw.html#plot',method:'usdkrw.html#method','forecast-data':'usdkrw.html#forecast-data'};
 function redirect(){
  const key=location.hash.slice(1);
  if(Object.hasOwn(old,key)&&(!root.hasAttribute('data-portable')||old[key].startsWith('#')))location.replace(old[key]);
  if(key==='conferences'||key==='mock-results')$('#'+key).open=true;
 }
 redirect();addEventListener('hashchange',redirect);
 const header=$('.topwrap'),menu=all('nav a'), sections=menu.map(a=>$(a.hash));
 let frame;
 function mark(){
  frame=0;
  const bar=header.offsetHeight;
  const bounds=sections.map(el=>el.getBoundingClientRect());
  const atEnd=scrollY+innerHeight>=document.documentElement.scrollHeight-3;
  let current=bounds.findLastIndex(r=>r.top<=bar+50);
  const linked=sections.findIndex(el=>el.id===location.hash.slice(1));
  if(atEnd) current=linked>=0&&bounds[linked].top>=0?linked:sections.length-1;
  else if(linked>=0&&Math.abs(bounds[linked].top-(bar+20))<40)current=linked;
  else if(current>=0&&bounds[current].bottom<bar+4)current=-1;
  menu.forEach((a,i)=>{if(i===current)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')});
 }
 function queue(){if(!frame)frame=requestAnimationFrame(mark)}
 // At large text sizes the sticky navigation can wrap onto multiple lines.
 if('ResizeObserver' in window)new ResizeObserver(()=>{
  root.style.setProperty('--nav-height',header.offsetHeight+'px');
  queue();
 }).observe(header);
 addEventListener('scroll',queue,{passive:true});addEventListener('resize',queue);addEventListener('hashchange',queue);mark();
})();
