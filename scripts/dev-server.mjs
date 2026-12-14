import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {localDB} from './local-db.mjs';
const source=await readFile('dist/server/index.js','utf8'),worker=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).default;
const db=localDB('.local/preview.sqlite');
createServer(async(req,res)=>{try{const chunks=[];for await(const c of req)chunks.push(c);const body=Buffer.concat(chunks);const request=new Request('http://127.0.0.1:8766'+req.url,{method:req.method,headers:req.headers,...(body.length?{body}:{} )});const response=await worker.fetch(request,{DB:db},{waitUntil:p=>p.catch(()=>{})});res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));}catch(e){console.error(e.message);res.writeHead(500);res.end('Preview error');}}).listen(8766,'127.0.0.1',()=>{
 const url='http://127.0.0.1:8766/';
 console.log('Local: '+url);
 if(process.platform==='win32' && process.env.SUMIDA_OPEN==='1'){
  spawn('explorer.exe',[url],{stdio:'ignore'}).on('error',()=>console.log(url)).unref();
 }
});
