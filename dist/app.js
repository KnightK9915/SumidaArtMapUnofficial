'use strict';
const $=s=>document.querySelector(s),C=ArtMapCore;
const escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pinIcon='<svg viewBox="0 0 20 24" aria-hidden="true"><path d="M10 22s7-8 7-13A7 7 0 0 0 3 9c0 5 7 13 7 13Z"/><circle cx="10" cy="9" r="2.5"/></svg>';
let D,view='all',allDates=false,selectedVenue=null,selectedWork=null,visible=[],saved=new Set();
for(let dt=new Date('2026-09-04T12:00:00Z');dt<=new Date('2027-02-21T12:00:00Z');dt.setUTCDate(dt.getUTCDate()+1)){const o=document.createElement('option');o.value=dt.toISOString().slice(0,10);o.textContent=(dt.getUTCMonth()+1)+'月'+dt.getUTCDate()+'日（'+['日','月','火','水','木','金','土'][dt.getUTCDay()]+'）';$('#date').append(o);}$('#date').value='2026-12-13';
for(let m=0;m<1440;m+=15){const o=document.createElement('option');o.value=String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');o.textContent=o.value;$('#time').append(o);}$('#time').value='12:00';
try{saved=new Set(JSON.parse(localStorage.getItem('sumida-art-saved-v1')||'[]'));}catch{}
const mapEl=$('#map'),tileEl=$('#tiles'),markerEl=$('#markers');
let zoom=14,center={lat:35.713,lon:139.816},drag=null,drawQueued=false,tileSuccess=0,tileFailure=0;
let tiles=new Map();
const locator=installLocation({
 layer:markerEl,point:mapPoint,level:()=>zoom,
 move(next,previous){
  if(previous && (drag || center.lat!==previous.lat || center.lon!==previous.lon))return;
  if(!previous){panController.finish();zoom=Math.max(zoom,16);}
  center={lat:next.lat,lon:next.lon};
  requestDraw();
 }
});
function project(lat,lon,z=zoom){const size=256*2**z,s=Math.sin(Math.max(-85.05112878,Math.min(85.05112878,lat))*Math.PI/180);return {x:(lon+180)/360*size,y:(.5-Math.log((1+s)/(1-s))/(4*Math.PI))*size};}
function unproject(x,y,z=zoom){const size=256*2**z;return {lon:x/size*360-180,lat:Math.atan(Math.sinh(Math.PI*(1-2*Math.max(0,Math.min(size,y))/size)))*180/Math.PI};}
function dimensions(){return {w:mapEl.clientWidth||800,h:mapEl.clientHeight||600};}
function mapPoint(lat,lon){const p=project(lat,lon),c=project(center.lat,center.lon),{w,h}=dimensions();return {x:p.x-c.x+w/2,y:p.y-c.y+h/2};}
function requestDraw(){if(!drawQueued){drawQueued=true;requestAnimationFrame(()=>{drawQueued=false;drawMap();});}}
function setZoom(z,anchor){panController.finish();z=Math.max(12,Math.min(18,z));if(z===zoom)return;const {w,h}=dimensions(),a=anchor||{x:w/2,y:h/2},c=project(center.lat,center.lon),p=unproject(c.x+a.x-w/2,c.y+a.y-h/2);zoom=z;const np=project(p.lat,p.lon);center=unproject(np.x-a.x+w/2,np.y-a.y+h/2);requestDraw();}
function meetingDay(){return !allDates&&$('#date').value==='2026-12-13';}
function fitMap(){panController.finish();const vids=[...new Set(visible.flatMap(w=>w.venues.filter(id=>(!$('#area').value||D.venues[id].area===$('#area').value)&&(allDates||C.state(w,id,$('#date').value,$('#time').value).day!==false))))],vs=vids.map(id=>D.venues[id]).filter(v=>v.lat);if(meetingDay()&&!vids.includes('koyama'))vs.push(D.venues.koyama);
 if(!vs.length)return;let minLat=Math.min(...vs.map(v=>v.lat)),maxLat=Math.max(...vs.map(v=>v.lat)),minLon=Math.min(...vs.map(v=>v.lon)),maxLon=Math.max(...vs.map(v=>v.lon));center={lat:(minLat+maxLat)/2,lon:(minLon+maxLon)/2};const {w,h}=dimensions();zoom=18;while(zoom>12){const a=project(minLat,minLon),b=project(maxLat,maxLon);if(Math.abs(b.x-a.x)<w-100&&Math.abs(b.y-a.y)<h-110)break;zoom--;}requestDraw();}
let tileScale=1;
tileEl.style.transformOrigin='0 0';
function drawMap(){
 if(drag){const x=drag.dx-(drag.renderedX||0),y=drag.dy-(drag.renderedY||0);if(Math.abs(x)<256*tileScale&&Math.abs(y)<256*tileScale){const transform=`translate3d(${x}px,${y}px,0)`;tileEl.style.transform=transform+' scale('+tileScale+')';markerEl.style.transform=transform;return;}const current=drag;drag=null;drawMap();drag=current;drag.renderedX=drag.dx;drag.renderedY=drag.dy;return;}
 tileEl.style.transform='';markerEl.style.transform='';
 const {w,h}=dimensions(),level=Math.round(zoom),cp=project(center.lat,center.lon,level),size=2**level,wanted=new Set();
 tileScale=2**(zoom-level);
 tileEl.style.transform='scale('+tileScale+')';
 const tw=w/tileScale,th=h/tileScale,left=cp.x-tw/2,top=cp.y-th/2;
 for(let x=Math.floor(left/256)-1;x<=Math.floor((left+tw)/256)+1;x++)for(let y=Math.floor(top/256)-1;y<=Math.floor((top+th)/256)+1;y++){
  if(y<0||y>=size)continue;const key=`${level}/${x}/${y}`;wanted.add(key);let img=tiles.get(key);if(!img){img=new Image();img.alt='';img.draggable=false;img.decoding='async';img.onload=()=>{tileSuccess++;$('#tileError').hidden=true;};img.onerror=()=>{tileFailure++;if(!tileSuccess&&tileFailure>2)$('#tileError').hidden=false;};img.src=`https://tile.openstreetmap.org/${level}/${((x%size)+size)%size}/${y}.png`;}if(!img.isConnected)tileEl.append(img);tiles.delete(key);tiles.set(key,img);img.style.left=`${x*256-left}px`;img.style.top=`${y*256-top}px`;
 }
 for(const [key,img]of tiles)if(!wanted.has(key)){img.remove();if(tiles.size>96){img.onload=null;img.onerror=null;tiles.delete(key);}}
 markerEl.replaceChildren();locator.render();if(!D)return;
 const groups=new Map();for(const work of visible)for(const id of work.venues){const v=D.venues[id];if(!v.lat||($('#area').value&&v.area!==$('#area').value))continue;if(!allDates&&C.state(work,id,$('#date').value,$('#time').value).day===false)continue;if($('#openOnly').checked&&!C.state(work,id,$('#date').value,$('#time').value).open)continue;if(!groups.has(id))groups.set(id,[]);groups.get(id).push(work);}
 $('#venueCount').textContent=groups.size;
 const unmapped=new Set(visible.flatMap(w=>w.venues).filter(id=>!D.venues[id].lat));$('#unmappedCount').textContent=unmapped.size?`位置未確定 ${unmapped.size}会場`:'';
 const campus=D.venues.chiba,cpPoint=mapPoint(campus.lat,campus.lon);
 const campusWorks=groups.get('chiba')||[];
 const clusters=[];for(const [id,works]of groups){if(id===towerId||id==='chiba'||(id==='koyama'&&meetingDay()))continue;const v=D.venues[id],p=mapPoint(v.lat,v.lon);if(p.x<-40||p.y<-40||p.x>w+40||p.y>h+40)continue;let cluster=clusters.find(c=>Math.hypot(c.x-p.x,c.y-p.y)<40);if(cluster){cluster.entries.push({id,works});cluster.x=(cluster.x*(cluster.entries.length-1)+p.x)/cluster.entries.length;cluster.y=(cluster.y*(cluster.entries.length-1)+p.y)/cluster.entries.length;}else clusters.push({x:p.x,y:p.y,entries:[{id,works}]});}
 const onlyRail=railMode.value==='rail';
 $('#countUnit').textContent=onlyRail?'駅を表示':'会場を表示';
 const towerBox=onlyRail?null:drawTower(clusters,w,h);
 drawStations(clusters,w,h,towerBox);
 if(onlyRail){
  $('#venueCount').textContent=markerEl.querySelectorAll('.rail-pin').length;
  $('#unmappedCount').textContent='';
  return;
 }
 for(const cluster of clusters){const entries=cluster.entries,ids=entries.map(e=>e.id),states=entries.flatMap(e=>e.works.map(work=>C.state(work,e.id,$('#date').value,$('#time').value))),anyOpen=states.some(s=>s.open),anyUnknown=states.some(s=>s.key==='unknown'),count=new Set(entries.flatMap(e=>e.works.map(w=>w.id))).size;const b=document.createElement('button');b.className='map-marker '+(anyOpen?'':anyUnknown?'unknown':'closed')+(ids.includes(selectedVenue)?' focused':'');b.style.left=cluster.x+'px';b.style.top=cluster.y+'px';b.title=ids.length>1?ids.length+'会場・'+count+'作品':D.venues[ids[0]].name+'：'+count+'作品';b.setAttribute('aria-label',b.title);b.innerHTML=`${count}${ids.length>1?'<sup>＋</sup>':''}<span class="marker-label">${escapeHTML(b.title)}</span>`;b.onclick=e=>{e.stopPropagation();ids.length>1?showCluster(ids):showVenue(ids[0]);};markerEl.append(b);}
 if(cpPoint.x>=-40&&cpPoint.x<=w+40&&cpPoint.y>=-40&&cpPoint.y<=h+40){
  const pin=document.createElement('button');
  pin.className='map-marker campus-pin'+(selectedVenue==='chiba'?' focused':'');
  pin.style.left=cpPoint.x+'px';pin.style.top=cpPoint.y+'px';
  pin.style.setProperty('--offset',Math.max(68-cpPoint.x,Math.min(0,w-68-cpPoint.x))+'px');
  if(cpPoint.y<95)pin.classList.add('below');
  pin.title=campus.name+'（'+campus.address+'）';
  pin.setAttribute('aria-label',campus.name+'：'+campusWorks.length+'作品');
  pin.innerHTML=`<span class="campus-print"><svg aria-hidden="true" viewBox="0 0 126 48">
   <path fill="#fff" d="M1 15 17 7 27 10Q29 -2 40 1Q49 3 48 12L124 10 126 41 5 47Z"/>
   <circle cx="36" cy="12" r="9" fill="#f24d19"/>
   <path fill="#0068b7" d="M5 18 20 10 22 40 7 43Z"/>
   <path fill="#b0bfc8" d="M20 10 40 19 41 39 22 40Z"/>
   <path fill="#00a33e" d="M4 36 19 31 44 38 43 41 6 44Z"/>
   <path fill="#1e1513" d="M16 29 28 25 29 41 17 43Z"/>
   <path fill="#fff" d="M20 42 19 35Q19 30 22 30T26 34L26 41Z"/>
   <path stroke="white" stroke-width="2" d="M9 21l8-4m-8 9 8-4m-7 9 7-4"/>
   <path stroke="#1e1513" stroke-width="2" d="M25 17v5m5-3v5m5-3v5"/>
   <path fill="#f24d19" d="M93 34 120 32 119 37 94 38Z"/>
  </svg><b>千葉大学 <em>墨田</em></b></span>`;
  pin.onclick=e=>{e.stopPropagation();showVenue('chiba',true);};
  markerEl.append(pin);
 }
 if(meetingDay()){
  const v=D.venues.koyama,p=mapPoint(v.lat,v.lon);
  if(p.x<0||p.x>w||p.y<0||p.y>h)return;
  const meet=document.createElement('button');
  meet.className='map-marker meet-pin'+(p.y>h-115?' above':'');
  meet.style.left=p.x+'px';meet.style.top=p.y+'px';
  meet.style.setProperty('--shift',Math.max(72-p.x,Math.min(0,w-72-p.x))+'px');
  meet.setAttribute('aria-label','12月13日 10:00 集合　'+v.name);
  meet.innerHTML=`<span><svg viewBox="0 0 40 40" aria-hidden="true">
   <circle cx="29" cy="10" r="8" fill="#f24d19"/><path d="M2 35L10 19H33L38 34Z" fill="#b0bfc8"/>
   <path d="M0 23L14 8 30 12 39 24 23 23 14 15 7 24Z" fill="#1e1513"/>
   <path d="M7 24L14 15 22 23V35H7Z" fill="#0068b7"/><path d="M12 35V25H17V35M25 26H32V31H25Z" fill="white"/>
   <path d="M1 34L38 33V37L2 39Z" fill="#00a33e"/></svg>
   <b>10:00 集合</b><em>立花大正民家園</em></span>`;
  meet.onclick=e=>{e.stopPropagation();showVenue('koyama',true);};
  markerEl.append(meet);
 }
}
let activeClusterIds=null,mobileDetailBody=null;
function closeMapDetail(){
 $('#detail').hidden=true;document.body.classList.remove('has-map-detail');selectedVenue=null;selectedWork=null;activeClusterIds=null;
 if($('#venueSheet').open)$('#venueSheet').close();requestDraw();
}
function openVenueSheet(){
 if(!mobileDetailBody||$('#detail').hidden)return;
 $('#venueSheetBody').replaceChildren(mobileDetailBody);
 if(!$('#venueSheet').open)$('#venueSheet').showModal();
}
function presentMapDetail(title,summary,meta,route){
 const detail=$('#detail'),sheet=$('#venueSheet'),scroll=$('#venueSheetBody').scrollTop;
 const body=document.createElement('div');body.className='detail-body';body.append(...detail.childNodes);mobileDetailBody=body;
 const peek=document.createElement('div');peek.className='detail-peek';
 peek.innerHTML=`<button class="peek-close" aria-label="会場カードを閉じる">×</button><h2>${escapeHTML(title)}</h2><p class="peek-summary">${escapeHTML(summary)}</p><p class="peek-meta">${escapeHTML(meta)}</p><div class="peek-actions"><button class="peek-open">作品を見る</button>${route?`<a href="${escapeHTML(route)}" target="_blank" rel="noopener" class="route-print">${routePrint}</a>`:''}</div>`;
 const rail=body.querySelector('.nearest-rail');
 if(rail)peek.querySelector('.peek-actions').before(rail.cloneNode(true));
 peek.querySelector('.peek-close').onclick=()=>{closeMapDetail();render();};peek.querySelector('.peek-open').onclick=openVenueSheet;
 detail.replaceChildren(peek);document.body.classList.add('has-map-detail');
 if(sheet.open&&innerWidth<=820){$('#venueSheetBody').replaceChildren(body);$('#venueSheetBody').scrollTop=scroll;}else detail.append(body);
}
function showCluster(ids){
 activeClusterIds=[...ids];selectedVenue=null;selectedWork=null;
 const detail=$('#detail');detail.hidden=false;detail.innerHTML='<button class="close-detail" aria-label="詳細を閉じる">×</button><p class="eyebrow">近接するピンをまとめて表示</p><h2>この周辺の会場</h2><p class="detail-address">会場を選ぶと、作品と開場日時を確認できます。</p><div class="cluster-venues"></div>';
 detail.querySelector('.close-detail').onclick=()=>{closeMapDetail();render();};
 for(const id of ids){const b=document.createElement('button');b.className='cluster-venue';b.textContent=D.venues[id].name;b.onclick=()=>showVenue(id);detail.querySelector('.cluster-venues').append(b);}
 presentMapDetail('この周辺の'+ids.length+'会場',ids.map(id=>D.venues[id].name).join('／'),'会場を選んで作品を確認できます');
 detail.querySelector('.peek-open').textContent='会場を選ぶ';detail.scrollTop=0;
}
function persist(){try{if(!GroupSharing.connected)localStorage.setItem('sumida-art-saved-v1',JSON.stringify([...saved]));}catch{}$('#savedCount').textContent=saved.size;}
async function toggleSave(id){const on=!saved.has(id);if(!await GroupSharing.saveWork(id,on))return;saved.has(id)?saved.delete(id):saved.add(id);persist();render();if(selectedVenue)showVenue(selectedVenue,false);toast(saved.has(id)?'「行きたい」に保存しました':'「行きたい」から外しました');}
let toastTimer;function toast(s){$('#toast').textContent=s;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,2000);}
// Representative station points, adapted from Seo-4d696b75/station_database (CC BY 4.0).
const stations=[
 ['押上',35.710702,139.812935,'京成押上線・都営浅草線・半蔵門線・東武スカイツリーライン'],
 ['錦糸町',35.696802,139.814136,'JR総武線（各駅停車・快速）・半蔵門線'],
 ['両国',35.695790,139.793334,'JR総武線（各駅停車）・都営大江戸線'],
 ['曳舟',35.718418,139.816634,'東武スカイツリーライン・東武亀戸線'],
 ['京成曳舟',35.718441,139.820012,'京成押上線'],
 ['東向島',35.724324,139.819306,'東武スカイツリーライン'],
 ['鐘ヶ淵',35.733712,139.820344,'東武スカイツリーライン'],
 ['小村井',35.710316,139.827595,'東武亀戸線'],
 ['東あずま',35.707067,139.831883,'東武亀戸線'],
 ['八広',35.727687,139.828738,'京成押上線'],
 ['本所吾妻橋',35.708580,139.804624,'都営浅草線'],
 ['菊川',35.688379,139.806016,'都営新宿線'],
 ['とうきょうスカイツリー',35.710430,139.809332,'東武スカイツリーライン'],
 ['浅草',35.711883,139.798214,'東武スカイツリーライン・銀座線・都営浅草線'],
 ['浅草（TX）',35.713817,139.792389,'つくばエクスプレス'],
 ['蔵前',35.703236,139.790931,'都営浅草線・都営大江戸線'],
 ['森下',35.687960,139.797042,'都営新宿線・都営大江戸線'],
 ['住吉',35.689073,139.815681,'都営新宿線・半蔵門線'],
 ['西大島',35.689349,139.826206,'都営新宿線'],
 ['大島',35.689905,139.835650,'都営新宿線'],
 ['亀戸',35.697345,139.826262,'JR総武線（各駅停車）・東武亀戸線'],
 ['亀戸水神',35.699976,139.833422,'東武亀戸線'],
 ['平井',35.706430,139.842181,'JR総武線（各駅停車）'],
 ['四ツ木',35.731962,139.834918,'京成押上線'],
 ['南千住',35.734033,139.799400,'JR常磐線・日比谷線・つくばエクスプレス'],
 ['堀切',35.742977,139.817727,'東武スカイツリーライン'],
 ['三ノ輪',35.729623,139.791485,'日比谷線'],
 ['三ノ輪橋',35.732248,139.791412,'東京さくらトラム（都電荒川線）'],
 ['浅草橋',35.697403,139.784427,'JR総武線（各駅停車）・都営浅草線'],
 ['浜町',35.688516,139.788154,'都営新宿線']
];
const nearestCache=new WeakMap();
function nearestRail(v){
 if(!Number.isFinite(v.lat)||!Number.isFinite(v.lon))return null;
 if(nearestCache.has(v))return nearestCache.get(v);
 const rad=Math.PI/180;
 let best=null;
 for(const [name,lat,lon] of stations){
  const a=Math.sin((lat-v.lat)*rad/2)**2+Math.cos(v.lat*rad)*Math.cos(lat*rad)*Math.sin((lon-v.lon)*rad/2)**2;
  const meters=12742000*Math.asin(Math.sqrt(a));
  if(!best||meters<best.meters)best={name:name==='浅草（TX）'?'浅草駅（TX）':name+'駅',meters};
 }
 nearestCache.set(v,best);
 return best;
}
function railInfo(v){
 const near=nearestRail(v);
 const distance=near&&(near.meters<10?'10 m未満':'約'+Math.round(near.meters/10)*10+' m');
 return `<div class="nearest-rail">${trainArt}<span>最寄り駅</span>${near?`<strong>${escapeHTML(near.name)}</strong><small>直線 ${distance}</small>`:'<small>会場位置未確定のため不明</small>'}</div>`;
}
function workLocations(ids){
 const rows=ids.map(id=>{
  const v=D.venues[id];
  return `<div class="venue-line">${pinIcon}<span>${escapeHTML(v.name)}</span></div>${railInfo(v)}`;
 });
 if(rows.length<=3)return rows.join('');
 return rows[0]+`<details class="other-venues"><summary>ほか${rows.length-1}会場の最寄り駅を見る</summary>${rows.slice(1).join('')}</details>`;
}
const trainArt=`<svg viewBox="0 0 36 38" aria-hidden="true">
<path fill="#fff" d="M1 5 33 1 36 31 6 37Z"/>
<path fill="#ffcd34" d="M2 7 31 2 34 30 5 35Z"/>
<path fill="#211913" d="M11 7 24 6 29 10 29 25 25 27 29 31 25 31 22 28 14 28 11 32 7 32 11 27 8 25 7 11Z"/>
<path fill="#fff" d="m11 12 6-1v7l-6 1zm8-1 6-1 1 7-7 1Z"/>
<path fill="#f24d19" d="M8 20 29 18v3L8 23Z"/>
<path stroke="#ffcd34" stroke-width="2" d="M15 9h6"/>
<g fill="#fff"><circle cx="13" cy="25" r="1.5"/><circle cx="24" cy="24" r="1.5"/></g></svg>`;
const railMode=$('#railMode');
$('#railControl').insertAdjacentHTML('afterbegin',trainArt);
railMode.onchange=()=>{closeMapDetail();requestDraw();};
$('#railClose').onclick=()=>$('#railDialog').close();
function showStation([name,lat,lon,lines]){
 const title=name==='浅草（TX）'?'浅草駅（つくばエクスプレス）':name+'駅';
 $('#railName').textContent=title;
 $('#railLines').textContent=lines;
 const nav=$('#railNav');
 nav.innerHTML=routePrint;
 nav.href=googlePlace(lat+','+lon);
 $('#railFocus').onclick=()=>{ $('#railDialog').close();panController.finish();center={lat,lon};zoom=15;railMode.value='both';if(innerWidth<=820)switchMobile('map');requestDraw(); };
 $('#railDialog').showModal();
}
const towerId='official-7937-unknown';
function drawTower(clusters,w,h){
 const v=D.venues[towerId],p=mapPoint(v.lat,v.lon);
 if(p.x<0||p.x>w||p.y<0||p.y>h)return;
 const height=zoom<14?57:zoom<16?72:91,width=height*.59;
 const nearby=clusters.some(c=>Math.abs(c.x-p.x)<width/2+19&&Math.abs(c.y-p.y)<25);
 let lift=nearby?24:3,dx=0;
 const campus=D.venues.chiba,c=mapPoint(campus.lat,campus.lon);
 const free=(x,y)=>x>width/2&&x<w-width/2&&y>height&&y<h&&
  !(Math.abs(x-c.x)<66+width/2&&Math.abs(y-height/2-(c.y+(c.y<95?32:-32)))<32+height/2)&&
  !clusters.some(q=>Math.abs(q.x-x)<width/2+19&&Math.abs(q.y-y+height/2)<height/2+19);
 if(!free(p.x,p.y-lift)){
  outer:for(const radius of [32,46,60,74,88])for(let i=0;i<16;i++){
   const x=radius*Math.cos(i*Math.PI/8),y=radius*Math.sin(i*Math.PI/8);
   if(y>=0&&free(p.x+x,p.y-y)){dx=x;lift=y;break outer;}
  }
 }
 const stem=Math.hypot(dx,lift),angle=Math.atan2(dx,lift);
 const end=nearby?Math.max(0,stem-17):stem;
 const pin=document.createElement('button');
 pin.className='map-marker tower-pin'+(selectedVenue===towerId?' focused':'');
 pin.style.cssText=`left:${p.x+dx}px;top:${p.y-lift}px;--tower-w:${width}px;--tower-h:${height}px;--stem:${end}px;--tilt:${angle}rad;--dot-x:${-dx}px;--dot-y:${lift}px;--dot:${nearby?"none":"block"}`;
 pin.title='東京スカイツリー®';
 pin.setAttribute('aria-label','東京スカイツリー®の詳細');
 pin.innerHTML=`<svg aria-hidden="true" viewBox="0 0 60 102">
 <circle cx="39" cy="46" r="19" fill="#f24d19" stroke="#fff" stroke-width="3"/>
 <path fill="#0068b7" stroke="white" stroke-width="2" d="M3 88 51 84 56 96 5 100Z"/>
 <path stroke="#fff" stroke-width="4" stroke-linejoin="round" paint-order="stroke" fill="#151b32" d="M26 3h2l1 16h2v12l4 2-2 7-2 1 1 7h7l-3 9-3 2q2 20 11 33l-34 2q10-20 11-35l-3-2-3-8 7-1 1-7-2-1-2-7 4-2V19h2Z"/>
 <path stroke="#fff" stroke-width="1.45" fill="none" d="m22 35 10-1M18 51l18-1M20 55l15-1M24 60l7 9-10 10 13 11M30 60l-7 10 10 9-14 12M27 41v6"/>
 <path fill="#ffcd34" d="m19 52 17-1-1 2-15 1Z"/>
 <path fill="#009d59" d="M2 94 22 91 21 98 4 100Z"/>
 </svg>`;
 pin.onclick=e=>{e.stopPropagation();showVenue(towerId);};
 markerEl.append(pin);
 return [p.x+dx,p.y-lift-height/2,width/2,height/2];
}
function drawStations(clusters,w,h,towerBox){
 const only=railMode.value==='rail';
 if(railMode.value==='off')return;
 const used=only?[]:clusters.map(c=>[c.x,c.y,20,20]);
 if(towerBox)used.push(towerBox);
 if(!only)for(const id of meetingDay()?['chiba','koyama']:['chiba']){
  const v=D.venues[id],p=mapPoint(v.lat,v.lon);
  used.push([p.x,p.y+(id==='chiba'?(p.y<95?32:-32):(p.y>h-115?-32:32)),68,34]);
 }
 const fits=(x,y,a,b)=>!used.some(([u,v,r,s])=>Math.abs(u-x)<a+r&&Math.abs(v-y)<b+s);
 const labels=[];
 used.push([w-65,94,56,24],[w-33,h-162,23,45]);
 for(const station of stations){
  const [name,lat,lon]=station,p=mapPoint(lat,lon);
  if(p.x<0||p.x>w||p.y<0||p.y>h)continue;
  const size=zoom>=15||only?32:23,r=size/2;
  let x=p.x,y=p.y;
  // Move a crowded symbol onto a short leader, retaining its true anchor.
  for(const d of [0,25,40,54]){
   let found=false;
   for(let i=0;i<(d?8:1);i++){
    const a=p.x+d*Math.cos(i*Math.PI/4),b=p.y+d*Math.sin(i*Math.PI/4);
    if(a<r||b<r||a>w-r||b>h-r||!fits(a,b,r,r))continue;
    x=a;y=b;found=true;break;
   }
   if(found)break;
  }
  if(x!==p.x||y!==p.y){
   const line=document.createElement('i');
   line.className='rail-leader';
   line.style.cssText=`left:${p.x}px;top:${p.y}px;width:${Math.hypot(y-p.y,x-p.x)}px;transform:rotate(${Math.atan2(y-p.y,x-p.x)}rad)`;
   markerEl.append(line);
  }
  const pin=document.createElement('button');
  pin.className='map-marker rail-pin';
  pin.style.cssText=`left:${x}px;top:${y}px;--size:${size}px`;
  pin.title=(name==='浅草（TX）'?'浅草駅（TX）':name+'駅')+' ・ '+station[3];pin.setAttribute('aria-label',pin.title);
  pin.setAttribute('aria-haspopup','dialog');pin.innerHTML=trainArt;
  pin.onclick=e=>{e.stopPropagation();showStation(station);};
  markerEl.append(pin);used.push([x,y,r,r]);
  if(only||zoom>=14.5)labels.push({pin,x,y,r,name});
 }
 for(const {pin,x,y,r,name} of labels){
  const a=name.length*6+6;
  for(const [dx,dy] of [[a+r,0],[-a-r,0],[0,r+10],[0,-r-10]]){
   if(x+dx<a||x+dx>w-a||y+dy<10||y+dy>h-10||!fits(x+dx,y+dy,a,10))continue;
   const tag=document.createElement('b');tag.textContent=name;
   tag.style.cssText=`left:calc(50% + ${dx}px);top:calc(50% + ${dy}px)`;
   pin.append(tag);used.push([x+dx,y+dy,a,10]);break;
  }
 }
}
const routePrint=`<svg aria-hidden="true" class="route-art" viewBox="0 0 58 46" fill="none">
 <path fill="#fff" d="M2 13 19 6 36 12 53 7 56 37 38 43 21 37 5 44Z"/>
 <path fill="#b0bfc8" d="M5 15 19 9 21 34 7 40Z"/>
 <path fill="#00a33e" d="M19 9 35 15 38 40 21 34Z"/>
 <path fill="#0068b7" d="M6 26 20 18 36 23 37 28 20 23 6 31Z"/>
 <path stroke="#201714" stroke-dasharray="2 4" stroke-linecap="round" stroke-width="2.2" d="M12 34Q10 14 24 27T43 22"/>
 <circle cx="12" cy="34" r="3.2" fill="#201714"/>
 <path fill="#f24d19" stroke="#fff" stroke-width="1.6" d="M43 25S32 16 32 11a11 10 0 1 1 22 0Q54 16 43 25Z"/>
 <circle cx="43" cy="11" r="4" fill="white"/>
</svg><span>Google マップで見る</span>`;
function googlePlace(query){
 return 'https://www.google.com/maps/search/?'+new URLSearchParams({api:'1',query});
}
function venueMap(v){
 return googlePlace([v.originalName||v.name,v.originalAddress||v.address].filter(Boolean).join(' '));
}
$('#routeClose').onclick=()=>$('#routeDialog').close();
function addNavigation(card,work,ids){
 const venues=ids.map(id=>D.venues[id]).filter(v=>v.lat&&v.lon);
 if(!venues.length)return;
 const multiple=venues.length>1;
 const action=document.createElement(multiple?'button':'a');
 action.className='card-route route-print';
 action.innerHTML=routePrint;
 action.addEventListener('click',e=>e.stopPropagation());
 if(!multiple){
  action.href=venueMap(venues[0]);action.target='_blank';action.rel='noopener';
  action.setAttribute('aria-label','Google マップで見る：'+venues[0].name);
 }else{
  action.setAttribute('aria-haspopup','dialog');
  const count=document.createElement('small');count.textContent=venues.length+'会場';action.append(count);
  action.onclick=()=>{
   $('#routeWork').textContent=work.title;
   $('#routeOptions').replaceChildren(...venues.map(v=>{
    const link=document.createElement('a'),address=document.createElement('small');
    link.href=venueMap(v);link.target='_blank';link.rel='noopener';
    link.textContent=v.name;address.textContent=v.address;link.append(address);link.insertAdjacentHTML("beforeend",railInfo(v));
    return link;
   }));
   $('#routeDialog').showModal();$('#routeDialog').scrollTop=0;
  };
 }
 card.append(action);
}
function candidateVenues(w){return w.venues.filter(id=>!$('#area').value||D.venues[id].area===$('#area').value);}
function originalTitle(w){
 return w.originalTitle&&w.originalTitle!==w.title?'<p class="original-title" lang="ja">'+escapeHTML(w.originalTitle)+'</p>':'';
}
function matches(w){const q=C.normalize($('#search').value),vs=candidateVenues(w);if(!vs.length)return false;if($('#category').value&&w.category!==$('#category').value)return false;if(view==='group'&&!GroupSharing.contains(w.id))return false;if(view==='jinno'&&(!w.jinnoEvidence||($('#jinnoKind').value&&w.jinnoEvidence.kind!==$('#jinnoKind').value)))return false;if(view==='saved'&&!saved.has(w.id))return false;if(q&&!C.normalize([w.code,w.title,w.originalTitle,w.artist,w.originalArtist,...vs.flatMap(id=>[D.venues[id].name,D.venues[id].originalName]),w.summary].join(' ')).includes(q))return false;const ss=vs.map(id=>C.state(w,id,$('#date').value,$('#time').value));if(!allDates&&!ss.some(s=>s.day!==false))return false;if($('#openOnly').checked&&!ss.some(s=>s.open))return false;return true;}
function overall(w){const ss=candidateVenues(w).map(id=>({id,...C.state(w,id,$('#date').value,$('#time').value)}));return ss.find(s=>s.open)||ss.find(s=>s.day===true)||ss.find(s=>s.day===null)||ss[0];}
function period(w){if(!w.start)return '会期未定';return w.start.slice(5).replace('-','/')+(w.start===w.end?'':'–'+w.end.slice(5).replace('-','/'));}
function sortWorks(a,b){const mode=$('#sort').value;if(mode==='closing'){const end=w=>{const s=overall(w);return Array.isArray(s?.h)&&s.h.length>1?C.minutes(s.h[1]):9999;};return end(a)-end(b)||a.code.localeCompare(b.code, 'ja', {numeric:true});}return a.code.localeCompare(b.code,'ja',{numeric:true})||a.title.localeCompare(b.title,'ja');}
function jinnoBadge(w){if(w.jinno)return '<span class="badge jinno">神野先生の推薦</span>';const e=w.jinnoEvidence;if(!e)return '';const label=e.kind==='本人の評価・解説'?'神野先生の解説':e.kind==='会場での言及'?'神野先生が言及':'関連投稿・会期終了';return '<span class="badge jinno-mention">'+label+'</span>';}
function jinnoLink(w){const e=w.jinnoEvidence;return e?`<a class="jinno-source" href="${escapeHTML(e.source)}" target="_blank" rel="noopener">${w.id==='J20'?'神野先生の関連投稿を見る':'神野先生のFacebook投稿を見る'}</a>`:'';}
function jinnoNotes(w){const e=w.jinnoEvidence;if(!e)return '';const title=w.jinno?'神野先生の推薦':e.kind==='本人の評価・解説'?'神野先生の作品解説':e.kind==='会場での言及'?'神野先生の投稿での言及':'神野先生の解説（会期終了）';return `<section class="jinno-notes"><h4>${title}</h4><p>${escapeHTML(e.summary)}</p><p class="visit-note"><strong>${w.id==='J25'?'会期について':'会場メモ'}</strong><br>${escapeHTML(e.visit)}</p><p class="jinno-verification">投稿の要約・会場メモはアートマップ編集者によるものです。</p>${jinnoLink(w)}</section>`;}
function render(){
 if(!D)return;$('#groupView').hidden=view!=='group';$('#jinnoView').hidden=view!=='jinno';visible=D.works.filter(matches).sort(sortWorks);persist();$('#resultCount').textContent=visible.length+'作品・企画';$('#dateLabel').textContent=allDates?'全会期を表示':$('#date').value.replaceAll('-','/');$('#filterHint').textContent=view==='jinno'&&allDates?'確認済みの言及作品を、終了企画も含めて表示しています。推薦・解説・紹介は区別しています。':allDates?'終了・中止・会場未定の企画も含みます。':$('#openOnly').checked?'確認済みの時間内にある作品。予約・臨時変更は公式案内へ。':'選択日の鑑賞候補を表示。休場は除外し、未確定情報は残しています。';
 const result=$('#results');result.replaceChildren();for(const w of visible){const s=overall(w),card=document.createElement('article');card.className='work-card'+(w.id===selectedWork?' selected':'');card.tabIndex=0;card.setAttribute('aria-label',w.title+'の詳細');let vs=candidateVenues(w);if(!allDates){const available=vs.filter(id=>C.state(w,id,$('#date').value,$('#time').value).day!==false);if(available.length)vs=available;}if($('#openOnly').checked)vs=vs.filter(id=>C.state(w,id,$('#date').value,$('#time').value).open);
 card.innerHTML=`<div class="card-top"><span class="code">${escapeHTML(w.code)}</span>${jinnoBadge(w)}${w.supplement?'<span class="badge">関連企画</span>':''}</div><button class="save ${saved.has(w.id)?'is-saved':''}" aria-label="${saved.has(w.id)?'行きたいから外す':'行きたいに保存'}：${escapeHTML(w.title)}" aria-pressed="${saved.has(w.id)}">${saved.has(w.id)?'★':'☆'}</button><h2>${escapeHTML(w.title)}</h2>${originalTitle(w)}<p class="artist">${escapeHTML(w.artist)}</p>${workLocations(vs)}<div class="schedule"><span class="status ${s.key}">${escapeHTML(s.text)}</span><span>${escapeHTML(C.hours(s.c,$('#date').value))}</span></div>${view==='group'?'<p class="shared-people">行きたい：'+escapeHTML(GroupSharing.people(w.id).join('、'))+'</p>':''}${jinnoLink(w)}<div class="card-footer">${escapeHTML(period(w))} ${w.reservation?'・予約／申込を確認':''}${!vs.some(id=>D.venues[id].lat)?'・位置未確定':''}</div>`;
 card.querySelector('.other-venues')?.addEventListener('click',e=>e.stopPropagation());
 addNavigation(card,w,vs);
 card.querySelector('.jinno-source')?.addEventListener('click',e=>e.stopPropagation());card.querySelector('.save').onclick=e=>{e.stopPropagation();toggleSave(w.id);};const open=()=>{selectedWork=w.id;showVenue(vs[0],true,w.id);if(innerWidth<=820)switchMobile('map');};card.onclick=open;card.onkeydown=e=>{if(e.target===card&&(e.key==='Enter'||e.key===' ')){e.preventDefault();open();}};result.append(card);
 }
 if(!visible.length){const e=document.createElement('div');e.className='empty';e.innerHTML=view==='saved'?'まだ「行きたい」作品がありません。<br>作品の☆を押すと保存できます。':'条件に合う作品がありません。<br>日付やエリア、時刻の条件を変えてみてください。';const b=document.createElement('button');b.textContent='条件をリセット';b.onclick=reset; e.append(b);result.append(e);}
 if(selectedVenue&&!(selectedVenue==='koyama'&&meetingDay())&&!visible.some(w=>w.venues.includes(selectedVenue))){closeMapDetail();}syncMapToolbar();requestDraw();
}
function showVenue(id,pan=true,focusWork){activeClusterIds=null;const v=D.venues[id];if(!v)return;selectedVenue=id;if(focusWork)selectedWork=focusWork;const works=D.works.filter(w=>w.venues.includes(id)&&matches(w));const meeting=id==='koyama'&&meetingDay();const display=id==='chiba'||meeting?works.filter(w=>!$('#area').value||$('#area').value===v.area):works.length?works:D.works.filter(w=>w.venues.includes(id));const detail=$('#detail');detail.hidden=false;
 detail.innerHTML=`<button class="close-detail" aria-label="詳細を閉じる">×</button><p class="eyebrow">${escapeHTML(v.area)}</p><h2>${escapeHTML(v.name)}</h2><p class="detail-address">${escapeHTML(v.address)}</p>${railInfo(v)}<div class="external-links"><a href="${escapeHTML(venueMap(v))}" target="_blank" rel="noopener" class="route-print">${routePrint}</a></div><details class="position-note"><summary>位置の精度について</summary><p class="detail-address">${escapeHTML(v.position)}。${escapeHTML(v.note)}</p></details><div id="venueWorks"></div>`;
 detail.querySelector('.close-detail').onclick=()=>{closeMapDetail();render();};for(const w of display.sort((a,b)=>a.id===focusWork?-1:b.id===focusWork?1:sortWorks(a,b))){const s=C.state(w,id,$('#date').value,$('#time').value),c=s.c,section=document.createElement('article');section.className='detail-work';const closed=(c.closed||[]).map(n=>['日','月','火','水','木','金','土'][n]).join('・');section.innerHTML=`<div class="card-top"><span class="code">${escapeHTML(w.code)}</span><span class="status ${s.key}">${escapeHTML(s.text)}</span></div><h3>${escapeHTML(w.title)}</h3>${originalTitle(w)}<p class="artist">${escapeHTML(w.artist)}</p><dl><dt>会期</dt><dd>${escapeHTML(period(c))}${c.ranges?'（期間内に休止あり）':''}</dd><dt>開場</dt><dd>${escapeHTML(C.hours(c,$('#date').value))}${c.lastEntry?'／最終入場 '+escapeHTML(c.lastEntry):''}</dd><dt>休場</dt><dd>${closed?escapeHTML(closed)+'曜'+(c.holidayClosed?'・祝日':'（祝日は原則開催）'):'個別の日程・会場条件を確認'}</dd>${c.fee?`<dt>料金</dt><dd>${escapeHTML(c.fee)}</dd>`:''}${w.duration?`<dt>鑑賞目安</dt><dd>${w.duration}分（編集上の目安）</dd>`:''}</dl>${w.summary?`<p>${escapeHTML(w.summary)}</p>`:''}${c.note?`<p class="note">${escapeHTML(c.note)}</p>`:''}${w.reservation?'<p class="note">予約・申込条件と残席は公式ページでご確認ください。この地図では予約を行いません。</p>':''}${jinnoNotes(w)}<button class="detail-save ${saved.has(w.id)?'saved':''}" aria-pressed="${saved.has(w.id)}">${saved.has(w.id)?'★ 行きたいに保存済み':'☆ 行きたいに保存'}</button><a class="source-link" href="${escapeHTML(c.source)}" target="_blank" rel="noopener">公式ページ・最新情報を確認</a>`;section.querySelector('.detail-save').onclick=()=>toggleSave(w.id);$('#venueWorks').append(section);}
 for(const [index,section] of [...detail.querySelectorAll('.detail-work')].entries()){const work=display[index];if(work.venues.length>1){const nav=document.createElement('div');nav.className='other-venues';nav.setAttribute('aria-label','この作品の他の会場');for(const other of work.venues){const b=document.createElement('button');b.textContent=D.venues[other].name;b.className=other===id?'active':'';b.onclick=()=>showVenue(other,true,work.id);nav.append(b);}section.append(nav);}}
 if(!display.length)detail.querySelector('#venueWorks').textContent='現在の条件に合う作品はありません。';
 if(meeting)detail.querySelector('h2').insertAdjacentHTML('afterend','<p class="meet-note">12月13日（日）10:00 集合<br><small>この地図の利用者向けの集合予定です。芸術祭公式の集合案内ではありません。</small></p>');
 const first=display.find(w=>w.id===(focusWork||selectedWork))||display[0];const status=first?C.state(first,id,$('#date').value,$('#time').value):null;
 presentMapDetail(v.name,meeting?'12/13（日）10:00 集合 ・ '+v.address:first?first.title+(display.length>1?' ほか'+(display.length-1)+'件':''):v.address,status?status.text+' ・ '+C.hours(status.c,$('#date').value):'',v.lat?venueMap(v):null);
 if(!display.length)detail.querySelector('.peek-open').textContent='会場情報を見る';
 if(pan&&v.lat){center={lat:v.lat,lon:v.lon};zoom=Math.max(zoom,15);}requestDraw();detail.scrollTop=0;
}
const mobileFilterSlots=['.category-wrap','#groupView','#jinnoView'].map(selector=>{const node=document.querySelector(selector),slot=document.createComment('mobile filter slot');node.before(slot);return {node,slot};});
function syncMobileFilters(){const map=innerWidth<=820&&document.body.classList.contains('map-mode');for(const {node,slot} of mobileFilterSlots){if(map)$('#mapExtraFilters').append(node);else slot.after(node);}}
function switchMobile(mode){panController.finish();if(document.body.classList.contains('map-filters-open'))$('#mapFiltersToggle').click();document.body.classList.toggle('map-mode',mode==='map');$('#mobileMap').classList.toggle('active',mode==='map');$('#mobileList').classList.toggle('active',mode==='list');syncMobileFilters();requestDraw();}
function syncMapToolbar(){$('#mapView').value=view;$('#mapView option[value=saved]').textContent='行きたい（'+saved.size+'）';$('#mapView option[value=group]').textContent='グループ（'+$('#groupCount').textContent+'）';const d=$('#date').value;$('#mapCondition').textContent=(allDates?'全会期':d.slice(5).replace('-','/'))+' ・ '+$('#time').value+($('#area').value?' ・ '+$('#area').value:'')+($('#openOnly').checked?' ・ 開場中':'');}
function syncDayButtons(){document.querySelectorAll('[data-day]').forEach(b=>b.classList.toggle('active',allDates?b.dataset.day==='all':b.dataset.day===$('#date').value));$('#openOnly').disabled=allDates;if(allDates)$('#openOnly').checked=false;}
function reset(){allDates=false;$('#date').value='2026-12-13';$('#time').value='12:00';$('#area').value='';$('#category').value='';$('#search').value='';$('#openOnly').checked=false;view='all';['all','jinno','saved','group'].forEach(k=>$('#'+k+'Tab').classList.toggle('active',k===view));syncDayButtons();render();fitMap();}
function refresh(){render();if(selectedVenue)showVenue(selectedVenue,false);else if(activeClusterIds){const ids=activeClusterIds.filter(id=>visible.some(w=>w.venues.includes(id)));ids.length?showCluster(ids):closeMapDetail();}}
document.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>{allDates=b.dataset.day==='all';if(!allDates)$('#date').value=b.dataset.day;syncDayButtons();refresh();});$('#date').onchange=()=>{if(!$('#date').value)return;allDates=false;syncDayButtons();refresh();};$('#time').oninput=refresh;$('#openOnly').onchange=refresh;$('#area').onchange=()=>{refresh();fitMap();};$('#category').onchange=()=>{refresh();fitMap();};$('#search').oninput=refresh;$('#sort').onchange=refresh;$('#jinnoKind').onchange=refresh;$('#reset').onclick=reset;
for(const k of ['all','jinno','saved','group'])$('#'+k+'Tab').onclick=()=>{if(k==='group'&&!GroupSharing.hasGroup){GroupSharing.open();return;}if(k==='jinno'){allDates=true;$('#openOnly').checked=false;$('#area').value='';$('#category').value='';$('#search').value='';$('#jinnoKind').value='';syncDayButtons();}view=k;['all','jinno','saved','group'].forEach(t=>$('#'+t+'Tab').classList.toggle('active',t===k));refresh();};
$('#about').onclick=()=>$('#infoDialog').showModal();$('#closeInfo').onclick=()=>$('#infoDialog').close();$('#infoDialog').onclick=e=>{if(e.target===$('#infoDialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();}};
$('#mapView').onchange=()=>{const k=$('#mapView').value;$('#'+k+'Tab').click();$('#mapView').value=view;fitMap();};
matchMedia('(max-width:820px)').addEventListener('change',syncMobileFilters);
$('#mapFiltersToggle').onclick=()=>{const open=document.body.classList.toggle('map-filters-open');$('#mapFiltersToggle').setAttribute('aria-expanded',String(open));$('#mapFiltersToggle').textContent=open?'閉じる':'条件を変更';requestDraw();};
$('#venueSheetBack').onclick=()=>$('#venueSheet').close();
$('#venueSheet').addEventListener('close',()=>{if(mobileDetailBody)$('#detail').append(mobileDetailBody);});
matchMedia('(max-width:820px)').addEventListener('change',e=>{if(!e.matches&&$('#venueSheet').open)$('#venueSheet').close();});
$('#mobileMap').onclick=()=>switchMobile('map');$('#mobileList').onclick=()=>switchMobile('list');$('#fit').onclick=fitMap;$('#zoomIn').onclick=()=>setZoom(zoom+1);$('#zoomOut').onclick=()=>setZoom(zoom-1);
mapEl.addEventListener('wheel',e=>{e.preventDefault();const r=mapEl.getBoundingClientRect();setZoom(zoom+(e.deltaY<0?1:-1),{x:e.clientX-r.left,y:e.clientY-r.top});},{passive:false});
const panController=ArtMapPan.install(mapEl,{
 start(){drawMap();drag={c:project(center.lat,center.lon),dx:0,dy:0};},
 move(x,y){if(!drag)return;const size=256*2**zoom;drag.dx=x;drag.dy=Math.max(drag.c.y-size,Math.min(drag.c.y,y));center=unproject(drag.c.x-x,drag.c.y-drag.dy);requestDraw();},
 pinch(a,b){
  const {w,h}=dimensions(),v=ArtMapPan.pinchView(project(center.lat,center.lon),zoom,a,b,w,h);
  zoom=v.zoom;center=unproject(v.x,v.y);requestDraw();
 },
 end(){drag=null;requestDraw();}
});
mapEl.addEventListener('keydown',e=>{if(e.target!==mapEl)return;panController.finish();const p=project(center.lat,center.lon);if(e.key==='+'||e.key==='=')setZoom(zoom+1);else if(e.key==='-')setZoom(zoom-1);else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();center=unproject(p.x+({'ArrowLeft':-100,'ArrowRight':100}[e.key]||0),p.y+({'ArrowUp':-100,'ArrowDown':100}[e.key]||0));requestDraw();}});
new ResizeObserver(requestDraw).observe(mapEl);
const stateKey='sumida-switch-view';
window.addEventListener('sumida-language-change',()=>{
 if(!D)return;
 const filters=Object.fromEntries(['date','time','area','category','jinnoKind'].map(id=>[id,$('#'+id).selectedIndex]));
 try{sessionStorage.setItem(stateKey,JSON.stringify({filters,allDates,view,query:$('#search').value,open:$('#openOnly').checked,rail:railMode.value,map:document.body.classList.contains('map-mode'),center:locator.active()?null:center,zoom,venue:selectedVenue,work:selectedWork,at:Date.now()}));}catch{}
});
function restoreLanguageView(){
 let s;
 try{s=JSON.parse(sessionStorage.getItem(stateKey));sessionStorage.removeItem(stateKey);}catch{}
 if(!s||Date.now()-s.at>60000)return;
 for(const id of ['date','time','area','category','jinnoKind'])if($('#'+id).options[s.filters[id]])$('#'+id).selectedIndex=s.filters[id];
 allDates=s.allDates;view=s.view;$('#search').value=s.query;$('#openOnly').checked=s.open;railMode.value=s.rail;syncDayButtons();
 for(const id of ['all','jinno','saved','group'])$('#'+id+'Tab').classList.toggle('active',view===id);
 if(s.map)switchMobile('map');
 requestAnimationFrame(()=>{if(s.center&&s.zoom){center=s.center;zoom=s.zoom;requestDraw();}if(s.venue&&D.venues[s.venue])showVenue(s.venue,false,s.work);});
}
fetch('data.json').then(r=>{if(!r.ok)throw Error('読み込み失敗');return r.json();}).then(d=>{D=d;const initialQuery=new URLSearchParams(location.search).get('q');if(initialQuery){$('#search').value=initialQuery;allDates=true;syncDayButtons();}$('#scope').textContent=D.scope;const areas=[...new Set(Object.values(D.venues).map(v=>v.area))];for(const area of areas){const o=document.createElement('option');o.value=area;o.textContent=area;$('#area').append(o);}restoreLanguageView();render();fitMap();GroupSharing.init(saved,state=>{if(state.favorites)saved=new Set(state.favorites);refresh();});}).catch(()=>{$('#resultCount').textContent='データを読み込めません';$('#results').innerHTML='<p class="empty">通信環境をご確認のうえ、ページを再読み込みしてください。</p>';});

/* Only the list scrolls on desktop. Phones scroll the entire document. */
{
 const banner=$('.identity'),results=$('#results');
 const narrow=matchMedia('(max-width:820px)');
 const motion=matchMedia('(prefers-reduced-motion:no-preference)');
 let preview=false,away=false,tapTimer;
 function updatePrint(){
  const y=narrow.matches?window.scrollY:results.scrollTop;
  if(y>26)away=true;
  else if(y<5)away=false;
  banner.classList.toggle('is-split',motion.matches&&(away!==preview));
 }
 function leavePrint(){clearTimeout(tapTimer);preview=false;updatePrint();}
 banner.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){preview=true;updatePrint();}});
 banner.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')leavePrint();});
 banner.addEventListener('pointercancel',leavePrint);
 banner.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'){clearTimeout(tapTimer);preview=true;updatePrint();tapTimer=setTimeout(leavePrint,1000);}},{passive:true});

 results.addEventListener('scroll',updatePrint,{passive:true});
 window.addEventListener('scroll',updatePrint,{passive:true});
 narrow.addEventListener('change',leavePrint);
 motion.addEventListener('change',leavePrint);
 updatePrint();
}
