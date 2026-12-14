(function(root){
'use strict';
function install(element,{start,move,end,pinch}){
 const fingers=new Map();
 let origin=null,pair=null,moved=false,pending=false,suppressClick=false;
 function geometry(){
  const [a,b]=fingers.values(),r=element.getBoundingClientRect();
  return {x:(a.x+b.x)/2-r.left,y:(a.y+b.y)/2-r.top,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
 }
 function finish(e){
  if(!fingers.size||(e&&!fingers.has(e.pointerId)))return;
  const ids=e?[e.pointerId]:[...fingers.keys()];
  for(const id of ids)fingers.delete(id);
  for(const id of ids)if(element.hasPointerCapture?.(id))element.releasePointerCapture(id);
  if(!pending)end(moved);
  pair=null;pending=false;suppressClick=moved;
  if(fingers.size){
   origin={...fingers.values().next().value};start();
  }else element.style.cursor='grab';
 }
 function capture(id){
  try{element.setPointerCapture(id);return true;}catch{finish();return false;}
 }
 element.addEventListener('pointerdown',e=>{
  const touch=e.pointerType==='touch',id=e.pointerId;
  if(fingers.has(id)||fingers.size>=2)return;
  if(fingers.size&&(!touch||!origin.touch||!pinch))return;
  if(!fingers.size){
   suppressClick=false;
   if(e.isPrimary===false||(!touch&&e.button!==0))return;
   pending=touch&&!!e.target.closest('.map-marker');
   if(!pending&&e.target.closest('button,a,input,select'))return;
   moved=false;origin={x:e.clientX,y:e.clientY,touch};
   fingers.set(id,{...origin});
   if(pending)return;
   start();element.style.cursor='grabbing';
  }else{
   if(pending){
    if(!capture(fingers.keys().next().value))return;
    pending=false;
   }else end(true);
   fingers.set(id,{x:e.clientX,y:e.clientY,touch});
   moved=true;pair=geometry();
  }
  if(capture(id))e.preventDefault();
 });
 element.addEventListener('pointermove',e=>{
  const point=fingers.get(e.pointerId);if(!point)return;
  if(e.pointerType==='mouse'&&e.buttons===0){finish(e);return;}
  point.x=e.clientX;point.y=e.clientY;
  if(pair){const next=geometry();pinch(pair,next);pair=next;}
  else{
   const x=point.x-origin.x,y=point.y-origin.y;
   moved ||= Math.hypot(x,y)>6;
   if(pending){
    if(!moved||!capture(e.pointerId))return;
    pending=false;start();
   }
   move(x,y);
  }
  e.preventDefault();
 });
 for(const name of ['pointerup','pointercancel'])element.addEventListener(name,finish);
 element.addEventListener('lostpointercapture',e=>{if(e.target===element||pending)finish(e);});
 element.addEventListener('dragstart',e=>e.preventDefault());
 element.addEventListener('click',e=>{if(suppressClick){suppressClick=false;e.preventDefault();e.stopImmediatePropagation();}},true);
 root.addEventListener?.('blur',()=>finish());
 return {finish:()=>finish(),active:()=>fingers.size>0};
}
function pinchView(c,z,a,b,w,h){
 const zoom=Math.max(12,Math.min(18,z+Math.log2(b.d/a.d))),s=2**(zoom-z);
 return {zoom,x:(c.x+a.x-w/2)*s-b.x+w/2,y:(c.y+a.y-h/2)*s-b.y+h/2};
}
const api={install,pinchView};if(typeof module==='object'&&module.exports)module.exports=api;else root.ArtMapPan=api;
})(typeof globalThis!=='undefined'?globalThis:this);
