'use strict';
(()=>{
 const locales=['ja','zh-Hans','zh-Hant','en'];
 const current=document.documentElement.lang;
 const file=location.pathname.replace(/^\/(?:en|zh-Hans|zh-Hant)\//,'/');
 function destination(lang){return (lang==='ja'?'':'/'+lang)+file+location.search+location.hash;}
 const key='sumida-language';
 try{
  const saved=localStorage.getItem(key);
  if(current==='ja'&&saved&&saved!=='ja'&&locales.includes(saved))location.replace(destination(saved));
 }catch{}
 document.addEventListener('change',event=>{
  if(!event.target.matches('.lang-choice'))return;
  const next=event.target.value;
  if(!locales.includes(next)||next===current)return;
  try{localStorage.setItem(key,next);}catch{}
  window.dispatchEvent(new Event('sumida-language-change'));
  location.assign(destination(next));
 });
 window.addEventListener('pageshow',()=>document.querySelectorAll('.lang-choice').forEach(el=>el.value=current));
})();
