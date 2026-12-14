import {readFileSync} from 'node:fs';
import * as OpenCC from 'opencc-js';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
const tw=OpenCC.Converter({from:'cn',to:'twp'});
const read=name=>JSON.parse(readFileSync(new URL('./locales/'+name+'.json',import.meta.url),'utf8'));
const sections=['home','app','groups','core','titles','venues','other','summary','note','posts','guideUI','extra','artists','api'];
const all=Object.fromEntries(sections.map(n=>[n,read(n)]));
const langs=['ja','zh-Hans','zh-Hant','en'];
const hasJP=/[ぁ-んァ-ン一-龥]/u;
const htmlEscape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const scope=['官网135项企划均已核对，包括29项自主企划、18项公开征集、21项共同主办和67项合作企划，以及手册J1–J37、K1–K18。部分企划拆分为多件作品，另收录补充活动，因此地图条目数不同。未逐一列出所有单件展品和场次，日期或地点未定的条目标为待确认。','All 135 official listings are covered, including 29 festival projects, 18 open calls, 21 co-hosted and 67 partner programs, plus booklet numbers J1–J37 and K1–K18. Some programs are split into works and extra events are included. Individual exhibits and performances may be grouped. Unconfirmed dates and places are flagged.'];
const notes=['作品名称为参考译名，艺术家署名和街道地址保留日文，便于查找。','Work titles are guide translations. Original names and Japanese addresses help you match signs on site.'];
function locale(lang){
 const en=lang==='en';
 const say=([zh,english])=>en?english:lang==='zh-Hant'?tw(zh).replaceAll('帖子','貼文').replaceAll('群組程式碼','群組代碼').replaceAll('個人程式碼','個人代碼'):zh;
 const local=obj=>Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,say(v)]));
 const dic=local(Object.assign({},...sections.map(n=>all[n])));
 const t=(s,book=dic)=>Object.hasOwn(book,s)?book[s]:s;
 const shortDays=en?['Sun','Mon','Tue','Wed','Thu','Fri','Sat']:['周日','周一','周二','周三','周四','周五','周六'].map(x=>lang==='zh-Hant'?x.replace('周','週'):x);
 
 const scheduleKeys=Object.keys({...all.extra,...all.venues,...all.other}).sort((a,b)=>b.length-a.length);
 const scheduleRE=new RegExp(scheduleKeys.map(k=>k.replace(/[.*+?^$()|[\]{}\\]/g,'\\$&')).join('|'),'gu');
 function schedule(str){
  let s=str.replaceAll('⽣','生').replace(scheduleRE,k=>t(k)).normalize('NFKC').replace(/\((日|月|火|水|木|金|土)(?:・祝)?\)/g,(m,k)=>' ('+shortDays['日月火水木金土'.indexOf(k)]+(m.includes('祝')?say(['假日',' holiday']):'')+') ');
  if(!en)return s.replaceAll('から','至').replaceAll('まで','止').replaceAll('より','起').replaceAll('開演','开演').replaceAll('会場','会场').replaceAll('日間','天').replaceAll('の2','共2').replaceAll('回','场').replaceAll('時','时').replaceAll('⽣','生');
  return s.replaceAll('休:', 'Closed: ').replaceAll('(金・','(Fri · ').replace('11, late in the month','Late November:').replaceAll('〜','–').replaceAll('から','–').replaceAll('より','–').replaceAll('まで',' ').replaceAll('の2日間',' (2 days)').replaceAll('日間',' days').replace(/(\d+)回/g,'$1 sessions ').replaceAll('会場',' venue').replaceAll('開演',' start').replaceAll('月','/').replaceAll('年','/').replaceAll('日','').replaceAll('時',':00').replaceAll('階','F').replaceAll('・',' · ').replaceAll('、',', ').replaceAll('。','. ').replace(/ *\/ *–/g,'–').replaceAll('(/ · ','(Mon · ');
 }
 function localData(data){
  const d=structuredClone(data);
  d.title=t(d.title);d.scope=say(scope)+' '+say(notes);
  const cats=cs=>Object.fromEntries(Object.entries(cs).map(([k,n])=>[t(k),n]));
  d.coverage.categories=cats(d.coverage.categories);
  for(const v of Object.values(d.venues)){
   v.originalName=v.name;v.originalAddress=v.address;
   for(const k of ['name','address','area','position','note'])if(v[k])v[k]=t(v[k]);
  }
  for(const w of d.works){
   w.originalTitle=w.title;w.originalArtist=w.artist.split('\n')[0];
   for(const obj of [w,...Object.values(w.overrides||{})]){
    if(obj.officialSchedule){
     obj.note=schedule(obj.note||obj.officialSchedule);
     obj.officialSchedule=schedule(obj.officialSchedule);
     if(lang==='zh-Hant'){obj.note=tw(obj.note);obj.officialSchedule=tw(obj.officialSchedule)}
    }else if(obj.note)obj.note=t(obj.note);
    for(const k of ['code','category','genre','artist','title','fee','summary','hours'])if(typeof obj[k]==='string')obj[k]=t(obj[k]);
   }
   if(w.artist!==w.originalArtist&&w.originalArtist)w.artist+=' · '+w.originalArtist;
   const e=w.jinnoEvidence;
   if(e){
    e.title=w.title;
    for(const k of ['artist','kind','summary','visit','verification'])e[k]=t(e[k]);
    assert(e.summary!==data.works.find(x=>x.id===w.id).jinnoEvidence.summary);
   }
  }
  return d;
 }
 function ui(s,section){
  const dictionary={...dic,...local(all[section]||{})};
  function convert(part){
   const k=part.trim();
   if(!hasJP.test(k))return part;
   const val=t(k,dictionary);
   if(val===k&&k.includes('｜'))return k.split('｜').map(x=>t(x)).join(' · ');
   return part.replace(k,()=>val);
  }
  return s.replace(/(?<=>)[^<>]+(?=<)|(?<=")[^"<>]+(?=")/gu,part=>hasJP.test(part)?htmlEscape(convert(part)).replaceAll('&amp;amp;','&amp;'):part);
 }
 function script(s,name){
  const dict={...dic,...local(all[name])};
  if(name==='app'){
   s=s.replaceAll("['日','月','火','水','木','金','土']",JSON.stringify(shortDays))
    
    .replace(/o\.textContent=\(dt\.getUTCMonth\(\)\+1\).*?;/,"o.textContent=new Intl.DateTimeFormat('"+lang+"',{month:'short',day:'numeric',weekday:'short',timeZone:'UTC'}).format(dt);")
    .replace('name.length*6+6','name.length*'+(en?'4.25':'6')+'+6');
  }
  s=s.replace(/[^'"<>\x60\${}\n]+/gu,part=>hasJP.test(part)?part.replace(part.trim(),()=>t(part.trim(),dict)):part);
  if(en)s=s.replaceAll("+'）'","+')'").replaceAll(' ·  +',' · +').replaceAll('：',': ').replaceAll('。','. ').replaceAll('／',' / ').replaceAll('（',' (').replaceAll('）',')').replaceAll('Chiba U. <em>Sumida</em>','Chiba U.');
  if(name==='groups')s="'use strict';\nconst apiTranslations="+JSON.stringify(local(all.api))+';\n'+s.replace("'use strict';","").replace('Error(d.error||','Error(apiTranslations[d.error]||d.error||');
  new Script(s,{filename:lang+'/'+name+'.js'});
  return s;
 }
 return {t,say,ui,script,localData};
}
const languageNames=['日本語','简体中文','繁體中文','English'];
const captions=['言語','语言','語言','Language'];
function picker(lang){
 const n=langs.indexOf(lang);
 return '<label class="language"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4.5" ry="10"/><path d="M2 12h20M4 6.5Q12 10 20 6.5M4 17.5Q12 14 20 17.5"/></svg><select aria-label="'+captions[n]+' / Language" class="lang-choice">'+langs.map((l,i)=>'<option lang="'+l+'" value="'+l+'"'+(l===lang?' selected':'')+'>'+languageNames[i]+'</option>').join('')+'</select></label>';
}
function page(html,lang,file){
 const control=picker(lang);
 html=html.replace('lang="ja"','lang="'+lang+'"').replace('</head>','<script src="/language.js"></script><link rel="stylesheet" href="/language.css"></head>');
 if(file==='coverage')html=html.replace('</style>','</style><link rel="stylesheet" href="/language.css"><script src="/language.js"></script><body><div class="guide-language">'+control+'</div>');
 if(file==='jinno')html=html.replace('</header>',control+'</header>');
 if(file==='index')html=html.replace('</div></header>',control+'</div></header>').replace('<button id="mapFiltersToggle"',control+'<button id="mapFiltersToggle"');
 return html;
}
export function addLanguages(assets){
 const body=n=>assets['/'+n].body,raw=JSON.parse(body('data.json'));
 for(const lang of langs.slice(1)){
  const {t,say,ui,script,localData}=locale(lang);
  const data=localData(raw),coverage=JSON.parse(body('coverage.json'));
  const add=(name,s)=>assets['/'+lang+'/'+name]={type:assets['/'+name].type,body:s};
  add('data.json',JSON.stringify(data));
  for(const n of ['app','groups','core'])add(n+'.js',script(body(n+'.js'),n));
  let html=ui(body('index.html'),'home');
  add('index.html',page(html,lang,'index'));
  let guide=ui(body('jinno.html'),'guideUI');
  add('jinno.html',page(guide,lang,'jinno'));
  let table=body('coverage.html').replaceAll('\r','');
  table=table.replace(/<p><b>135 .*?<\/p><p>.*?<\/p>/s,'<p>'+say(scope)+'</p>');
  for(const item of coverage.programs){
   const original=item.title;
   const w=data.works.find(x=>item.recordIds.includes(x.id));
   item.title=t(original)!==original?t(original):w?.title||original;
   item.category=t(item.category);
   table=table.replace('>'+htmlEscape(original)+'</a>','>'+htmlEscape(item.title)+'</a>');
  }
  coverage.categories=data.coverage.categories;
  add('coverage.json',JSON.stringify(coverage));
  add('coverage.html',page(ui(table,'home'),lang,'coverage'));
  assert(!guide.includes('神野先生の投稿から読む'));
  assert(data.works.filter(w=>w.jinno).length===4);
 }
 for(const file of ['index','jinno','coverage'])assets['/'+file+'.html'].body=page(body(file+'.html'),'ja',file);
}

