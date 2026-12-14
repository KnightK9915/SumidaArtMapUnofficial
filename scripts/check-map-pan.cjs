const assert=require('node:assert/strict');
const {install}=require('../dist/map-pan.js');
class Surface extends EventTarget{
 constructor(){super();this.style={};this.pointer=null;}
 closest(){return null;}
 setPointerCapture(id){this.pointer=id;}
 hasPointerCapture(id){return this.pointer===id;}
 releasePointerCapture(id){assert.equal(this.pointer,id);this.pointer=null;this.send('lostpointercapture',{pointerId:id});}
 send(type,props={}){const e=new Event(type,{cancelable:true});for(const [k,v]of Object.entries({pointerId:1,isPrimary:true,pointerType:'mouse',button:0,buttons:1,clientX:0,clientY:0,...props}))Object.defineProperty(e,k,{value:v});Object.defineProperty(e,'target',{value:this});this.dispatchEvent(e);return e;}
}
const element=new Surface(),events=[],pan=install(element,{start:()=>events.push('start'),move:(x,y)=>events.push([x,y]),end:moved=>events.push(['end',moved])});
element.send('pointerdown',{clientX:10,clientY:20});assert(pan.active());assert.equal(element.pointer,1);
// A long, continuous gesture retains the entire displacement and pointer.
for(let i=1;i<=200;i++)element.send('pointermove',{clientX:10+i*30,clientY:20-i*15});
assert.deepEqual(events.at(-1),[6000,-3000]);assert.equal(element.pointer,1);
element.send('pointermove',{pointerId:2,clientX:9000});assert.deepEqual(events.at(-1),[6000,-3000]);
element.send('pointerup');assert(!pan.active());assert.equal(element.style.cursor,'grab');assert.equal(events.filter(e=>Array.isArray(e)&&e[0]==='end').length,1);
assert(element.send('click').defaultPrevented);assert(!element.send('click').defaultPrevented);
// Lost capture, pointer cancellation and a missed mouse-up all allow another drag.
for(const reason of ['lostpointercapture','pointercancel','missed-up']){
 element.send('pointerdown');element.send('pointermove',{clientX:50});
 element.send(reason==='missed-up'?'pointermove':reason,{buttons:0});assert(!pan.active());
 element.send('pointerdown',{pointerId:3});assert(pan.active());pan.finish();assert(!pan.active());
}
element.send('pointerdown',{isPrimary:false});assert(!pan.active());
element.send('pointerdown',{button:2});assert(!pan.active());
element.send('pointerdown',{pointerType:'touch',pointerId:7});element.send('pointermove',{pointerType:'touch',pointerId:7,clientX:900,clientY:600});assert.deepEqual(events.at(-1),[900,600]);element.send('pointercancel',{pointerId:7});assert(!pan.active());
element.send('pointerdown');element.send('pointerup');assert(!element.send('click').defaultPrevented);
assert(element.send('dragstart').defaultPrevented);
console.log('PASS: 6,000px pan, pointer ownership, lost capture, cancellation, missed mouse-up, repeat dragging and accidental-click suppression');
const {pinchView}=require('../dist/map-pan.js');
const surface=new Surface(),held=new Set(),motions=[];
surface.getBoundingClientRect=()=>({left:10,top:100});
surface.hasPointerCapture=id=>held.has(id);
surface.setPointerCapture=id=>held.add(id);
surface.releasePointerCapture=id=>{held.delete(id);surface.send('lostpointercapture',{pointerId:id});};
const control=install(surface,{start(){},move:(x,y)=>motions.push([x,y]),end(){},pinch:(a,b)=>motions.push(pinchView({x:1000,y:2000},14,a,b,400,600))});
const send=(type,id,x,y)=>surface.send('pointer'+type,{pointerType:'touch',pointerId:id,isPrimary:id===1,clientX:x,clientY:y});
send('down',1,60,300);send('down',2,160,300);send('move',2,260,300);
assert.deepEqual(motions.at(-1),{zoom:15,x:1850,y:3900});
send('move',2,160,300);assert.equal(motions.at(-1).zoom,13);
send('up',1);send('move',2,180,295);assert.deepEqual(motions.at(-1),[20,-5]);
send('up',2);assert(!control.active());assert.equal(held.size,0);assert(surface.send('click').defaultPrevented);
send('down',1,0,0);send('down',2,80,0);control.finish();assert.equal(held.size,0);
for(const [z,d] of [[12,10],[18,200]])assert.equal(pinchView({x:0,y:0},z,{x:0,y:0,d:100},{x:0,y:0,d},400,600).zoom,z);
console.log('PASS: two-touch zoom, midpoint, limits, handoff, cleanup');
