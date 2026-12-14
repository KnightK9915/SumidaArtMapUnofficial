import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const code=await readFile('dist/server/index.js','utf8');
const worker=(await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))).default;
const fetchPath=path=>worker.fetch(new Request('https://example.org'+path),{},{});
async function get(path){
 const response=await fetchPath(path);
 assert.equal(response.status,200,path);
 return response.text();
}
const raw=JSON.parse(await get('/data.json'));
for(const lang of ['ja','en','zh-Hans','zh-Hant']){
 const prefix=lang==='ja'?'/':'/'+lang+'/';
 if(lang!=='ja')assert.equal((await fetchPath('/'+lang+'?q=J3')).headers.get('location'),'https://example.org'+prefix+'?q=J3');
 const html=await get(prefix), guide=await get(prefix+'jinno.html');
 for(const page of [html,guide,await get(prefix+'coverage.html')]){
  assert(page.includes('lang="'+lang+'"')&&page.includes('class="lang-choice"'),prefix);
  for(const [,url] of page.matchAll(/(?:src|href)="([^"]+\.(?:css|js))"/g))await get(url.startsWith('/')?url:prefix+url);
 }
 const data=JSON.parse(await get(prefix+'data.json'));
 assert.deepEqual(data.works.map(w=>w.id),raw.works.map(w=>w.id));
 assert.equal(JSON.parse(await get(prefix+'coverage.json')).programs.length,135);
 const articles=[...guide.matchAll(/<article id="([^"]+)" data-kind="([^"]+)"/g)];
 assert.equal(articles.length,11);
 for(const [,id,kind] of articles){
  assert(html.includes('value="'+kind+'"')&&guide.includes('value="'+kind+'"'),lang+id);
 }
 const picks=data.works.filter(w=>w.jinno);
 assert.equal(picks.length,4);
 for(const w of picks)assert(guide.includes('?q='+encodeURIComponent(w.originalTitle||w.title)),lang+w.id);
 for(const w of data.works)if(w.jinnoEvidence)assert(html.includes('value="'+w.jinnoEvidence.kind+'"'));
 console.log(lang,'OK',data.works.length,Object.keys(data.venues).length,articles.length,picks.length);
}
