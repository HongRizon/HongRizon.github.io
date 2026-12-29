// Both documents inline this in the head so the saved choice is applied before paint.
function initTheme(){
 const root=document.documentElement;
 const storageKey='sbh-theme';
 const dark=matchMedia('(prefers-color-scheme: dark)');
 function setChoice(value){
  if(value==='dark'||value==='light')root.dataset.theme=value;
  else delete root.dataset.theme;
 }
 function restore(){
  try{setChoice(localStorage.getItem(storageKey))}catch{}
 }
 restore();
 document.addEventListener('DOMContentLoaded',()=>{
  const button=document.querySelector('.mode');
  const reset=document.querySelector('.theme-reset');
  const meta=document.querySelector('meta[name="theme-color"]');
  const isDark=()=>root.dataset.theme?root.dataset.theme==='dark':dark.matches;
  function render(){
   const action=isDark()?'Switch to light mode':'Switch to dark mode';
   button.setAttribute('aria-label',action);
   button.title=action+(root.dataset.theme?' · Shift+click to use system theme':'');
   reset.hidden=!root.dataset.theme;
   meta.content=getComputedStyle(root).getPropertyValue('--paper').trim();
   document.dispatchEvent(new Event('portfolio:theme'));
  }
  function choose(value){
   setChoice(value);
   try{
    if(value)localStorage.setItem(storageKey,value);
    else localStorage.removeItem(storageKey);
   }catch{}
   render();
  }
  button.addEventListener('click',e=>choose(e.shiftKey?null:(isDark()?'light':'dark')));
  reset.addEventListener('click',()=>{
   if(document.activeElement===reset)reset.closest('footer').querySelector('a').focus({preventScroll:true});
   choose(null);
  });
  const followSystem=()=>{if(!root.dataset.theme)render()};
  if(dark.addEventListener)dark.addEventListener('change',followSystem);
  else dark.addListener(followSystem);
  addEventListener('storage',event=>{
   if(event.key!==storageKey&&event.key!==null)return;
   setChoice(event.newValue);
   render();
  });
  addEventListener('pageshow',event=>{if(event.persisted){restore();render()}});
  render();
  button.hidden=false;
 });
}

export const theme={
 THEME_META:'<noscript><meta name="theme-color" media="(prefers-color-scheme: dark)" content="#101112"></noscript>\n<meta name="theme-color" content="#f9f9f5">',
 THEME_INIT:'<script>('+initTheme.toString()+')();</script>',
 THEME_BUTTON:'<button type="button" class="mode" aria-label="Switch color theme" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17Z" fill="currentColor"/></svg></button>',
 THEME_RESET:'<button type="button" class="theme-reset" hidden>Use system theme</button>'
};
