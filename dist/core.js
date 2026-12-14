(function(root){
'use strict';
const HOLIDAYS=new Set(['2026-09-21','2026-09-22','2026-09-23','2026-10-12','2026-11-03','2026-11-23']);
function minutes(s){const a=s.split(':').map(Number);return a[0]*60+a[1];}
function config(w,vid){return {...w,...(w.overrides?.[vid]||{})};}
function state(w,vid,date,time='12:00'){
 const c=config(w,vid),day=date||'2026-12-09';
 if(c.cancelled)return {key:'cancelled',text:'中止',day:false,open:false,c};
 if(!c.start||!c.end)return {key:'unknown',text:'会期・会場要確認',day:null,open:false,c};
 if(day<c.start||day>c.end)return {key:'out',text:day>c.end?'会期終了':'会期前',day:false,open:false,c};
 if(c.ranges&&!c.ranges.some(r=>day>=r[0]&&day<=r[1]))return {key:'out',text:'展示期間外',day:false,open:false,c};
 if(c.dates&&!c.dates.includes(day))return {key:'closed',text:'実施日ではありません',day:false,open:false,c};
 const dow=new Date(day+'T12:00:00Z').getUTCDay();
 if(c.holidayClosed&&HOLIDAYS.has(day))return {key:'closed',text:'祝日休場',day:false,open:false,c};
 if(c.weekdays&&!c.weekdays.includes(dow)&&!HOLIDAYS.has(day))return {key:'closed',text:'実施曜日ではありません',day:false,open:false,c};
 if((c.closed||[]).includes(dow)&&(!HOLIDAYS.has(day)||c.holidayClosed))return {key:'closed',text:'休場日',day:false,open:false,c};
 if(c.nextDayHolidayClosed){const prev=new Date(day+'T12:00:00Z');prev.setUTCDate(prev.getUTCDate()-1);if(prev.getUTCDay()===1&&HOLIDAYS.has(prev.toISOString().slice(0,10)))return {key:'closed',text:'祝日の翌日休館',day:false,open:false,c};}
 if(c.scheduleUnknown)return {key:'unknown',text:'実施日・時刻要確認',day:null,open:false,c};
 let h=c.dateHours?.[day]||c.hours;
 if(c.dateCutoff&&day<c.dateCutoff.before)h=c.dateCutoff.hours;
 if(!Array.isArray(h)||c.uncertainEnd)return {key:'unknown',text:c.uncertainEnd?'開演時刻のみ確認':'公開時刻要確認',day:true,open:false,c,h};
 const m=minutes(time),a=minutes(h[0]),b=minutes(h[1]);
 if(m<a)return {key:'closed',text:'開場前',day:true,open:false,c,h};
 if(m>=b)return {key:'closed',text:'閉場',day:true,open:false,c,h};
 if(c.lastEntry&&m>=minutes(c.lastEntry))return {key:'closed',text:'最終入場終了',day:true,open:false,c,h};
 return {key:c.reservation?'reservation':'open',text:c.reservation?'開場時刻内・要予約確認':'開場時刻内',day:true,open:true,c,h};
}
function hours(c,day){let h=c.dateHours?.[day]||c.hours;if(c.dateCutoff&&day&&day<c.dateCutoff.before)h=c.dateCutoff.hours;return Array.isArray(h)?(c.uncertainEnd?h[0]+'開演':h[0]==='00:00'&&h[1]==='24:00'?'終日公開':h.join('–')):typeof h==='string'?h:'時刻は公式案内で確認';}
function normalize(s){return String(s||'').normalize('NFKC').toLowerCase().replace(/[\s　]+/g,'');}
const api={state,config,hours,minutes,normalize};if(typeof module==='object'&&module.exports)module.exports=api;else root.ArtMapCore=api;
})(typeof globalThis!=='undefined'?globalThis:this);
