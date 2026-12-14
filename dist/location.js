'use strict';
function installLocation({move,point,level,layer}){
 const [start,stop,waiting,denied,failed]=({
  ja:['現在地を表示','位置情報の取得を停止','現在地を確認中…','ブラウザで位置情報を許可してください。','現在地を取得できません。位置情報の設定を確認して再試行してください。'],
  'zh-Hans':['显示当前位置','停止定位','正在定位…','请在浏览器中允许访问位置。','定位失败，请检查定位设置后重试。'],
  'zh-Hant':['顯示目前位置','停止定位','正在定位…','請允許瀏覽器存取位置。','無法定位，請檢查定位設定後再試一次。'],
  en:['Show my location','Stop sharing location with this map','Locating…','Allow location access in your browser.','Location unavailable. Check location settings and try again.']
 })[document.documentElement.lang];
 const button=document.createElement('button'),status=document.createElement('div'),dot=document.createElement('div');
 button.id='locate';
 button.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-width="2" fill="none"><circle cx="12" cy="12" r="8"/><path d="M12 0v4m0 16v4M0 12h4m16 0h4"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>';
 const controls=document.querySelector('.zoom');
 controls.prepend(button);
 status.id='locationStatus';
 status.setAttribute('role','status');
 controls.after(status);
 dot.id='myPosition';
 dot.setAttribute('role','img');
 dot.setAttribute('aria-label',start);
 let watch=null,last=null,generation=0,timer;
 function label(on){
  button.setAttribute('aria-pressed',String(on));
  button.title=on?stop:start;
  button.setAttribute('aria-label',button.title);
 }
 function message(text){
  clearTimeout(timer);
  status.textContent=text;
  if(text)timer=setTimeout(()=>status.textContent='',6000);
 }
 function end(text=''){
  generation++;
  if(watch!==null)navigator.geolocation.clearWatch(watch);
  watch=null;last=null;dot.remove();label(false);message(text);
 }
 function render(){
  if(!last)return;
  const {x,y}=point(last.lat,last.lon);
  const metersPerPixel=40075016.69*Math.cos(last.lat*Math.PI/180)/(256*2**level());
  dot.style.left=x+'px';dot.style.top=y+'px';
  dot.style.setProperty('--radius',Math.min(900,last.accuracy/metersPerPixel)+'px');
  if(!dot.isConnected)layer.append(dot);
 }
 label(false);
 button.onclick=()=>{
  if(watch!==null)return end();
  const token=++generation;
  label(true);message(waiting);
  try{
   watch=navigator.geolocation.watchPosition(({coords})=>{
    if(token!==generation)return;
    const next={lat:coords.latitude,lon:coords.longitude,accuracy:coords.accuracy};
    move(next,last);last=next;render();message('± '+Math.ceil(last.accuracy)+' m');
   },error=>{if(token===generation)end(error.code===1?denied:failed);},
   {enableHighAccuracy:true,maximumAge:5000,timeout:20000});
  }catch{end(failed);}
 };
 window.addEventListener('pagehide',()=>end());
 return {render,active:()=>watch!==null};
}
