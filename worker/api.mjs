const encoder=new TextEncoder();
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
class ApiError extends Error{constructor(status,message){super(message);this.status=status;}}
function code(value){if(typeof value!=='string'||!/^\d{6}$/.test(value))throw new ApiError(400,'コードは半角数字6桁で入力してください。');return value;}
function label(value){if(typeof value!=='string'||!value.trim()||value.trim().length>24)throw new ApiError(400,'名前を1〜24文字で入力してください。');return value.trim();}
async function body(request){if(Number(request.headers.get('content-length'))>12000)throw new ApiError(413,'入力が長すぎます。');let raw=await request.text();if(raw.length>12000)throw new ApiError(413,'入力が長すぎます。');try{return JSON.parse(raw);}catch{throw new ApiError(400,'入力内容を確認してください。');}}
const query=(db,sql,...args)=>db.prepare(sql).bind(...args);
async function limit(db,key,max=30){const now=Date.now(),period=Math.floor(now/600000);const bucket=await hash(key+':'+period);const row=await query(db,'INSERT INTO rate_limits(bucket,count,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=count+1 RETURNING count',bucket,now+1200000).first();if(row.count>max)throw new ApiError(429,'試行回数が多いため、10分ほど待ってからお試しください。');}
async function authenticate(request,db){const token=request.headers.get('cookie')?.match(/(?:^|;\s*)sumida_session=([a-f0-9]{64})(?:;|$)/)?.[1];if(!token)throw new ApiError(401,'個人プロフィールを開いてください。');const p=await query(db,'SELECT p.id,p.name FROM sessions s JOIN profiles p ON p.id=s.profile_id WHERE s.token_hash=? AND s.expires_at>?',await hash(token),Date.now()).first();if(!p)throw new ApiError(401,'個人コードでプロフィールを開き直してください。');return p;}
async function session(db,p,request){const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');await query(db,'INSERT INTO sessions(token_hash,profile_id,expires_at) VALUES(?,?,?)',await hash(token),p.id,Date.now()+2592000000).run();const secure=new URL(request.url).protocol==='https:'?'; Secure':'';return json(await me(db,p),200,{'Set-Cookie':`sumida_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000${secure}`});}
async function me(db,p){const f=await query(db,'SELECT work_id FROM favorites WHERE profile_id=?',p.id).all();const g=await query(db,'SELECT g.id,g.name FROM groups g JOIN memberships m ON m.group_id=g.id WHERE m.profile_id=? ORDER BY m.joined_at,g.id',p.id).all();return {profile:p,favorites:f.results.map(x=>x.work_id),groups:g.results};}
async function member(db,gid,pid){if(!await query(db,'SELECT 1 AS ok FROM memberships WHERE group_id=? AND profile_id=?',gid,pid).first())throw new ApiError(403,'このグループには参加していません。');}
async function group(db,gid,pid){await member(db,gid,pid);const g=await query(db,'SELECT id,name FROM groups WHERE id=?',gid).first();const members=await query(db,'SELECT p.id,p.name FROM memberships m JOIN profiles p ON p.id=m.profile_id WHERE m.group_id=? ORDER BY m.joined_at,p.id',gid).all();const f=await query(db,'SELECT f.profile_id,f.work_id FROM favorites f JOIN memberships m ON m.profile_id=f.profile_id WHERE m.group_id=?',gid).all();return {...g,members:members.results.map(p=>({...p,favorites:f.results.filter(x=>x.profile_id===p.id).map(x=>x.work_id)}))};}
async function api(request,env,ctx){
 const url=new URL(request.url),path=url.pathname,db=env.DB;
 if(!db)throw new ApiError(503,'共有機能を準備中です。しばらくしてからお試しください。');
 if(!['GET','POST','PUT','DELETE'].includes(request.method))throw new ApiError(405,'対応していない操作です。');
 if(request.method!=='GET'){
  if(request.headers.get('Origin')&&request.headers.get('Origin')!==url.origin)throw new ApiError(403,'同じサイトから操作してください。');
  if(request.headers.get('Sec-Fetch-Site')==='cross-site')throw new ApiError(403,'同じサイトから操作してください。');
  if(request.headers.get('X-Sumida-Request')!=='1')throw new ApiError(403,'ページを再読み込みしてください。');
 }
 if(path==='/api/profile/create'&&request.method==='POST'){
  ctx?.waitUntil?.(Promise.all([query(db,'DELETE FROM sessions WHERE expires_at<?',Date.now()).run(),query(db,'DELETE FROM rate_limits WHERE expires_at<?',Date.now()).run()]));
  await limit(db,'entry:'+request.headers.get('CF-Connecting-IP'),30);const b=await body(request),name=label(b.name),ch=await hash('profile:'+code(b.code));const p={id:crypto.randomUUID(),name};
  const r=await query(db,'INSERT INTO profiles(id,code_hash,name,created_at) VALUES(?,?,?,?) ON CONFLICT(code_hash) DO NOTHING',p.id,ch,name,Date.now()).run();if(!r.meta.changes)throw new ApiError(409,'この個人コードは使用済みです。別のコードを選ぶか「プロフィールを開く」を使ってください。');return session(db,p,request);
 }
 if(path==='/api/profile/open'&&request.method==='POST'){
  ctx?.waitUntil?.(Promise.all([query(db,'DELETE FROM sessions WHERE expires_at<?',Date.now()).run(),query(db,'DELETE FROM rate_limits WHERE expires_at<?',Date.now()).run()]));
  await limit(db,'entry:'+request.headers.get('CF-Connecting-IP'),30);const b=await body(request);const p=await query(db,'SELECT id,name FROM profiles WHERE code_hash=?',await hash('profile:'+code(b.code))).first();if(!p)throw new ApiError(404,'個人コードが見つかりません。新しく作る場合は「作成」を選んでください。');return session(db,p,request);
 }
 const p=await authenticate(request,db);
 if(request.method!=='GET')await limit(db,'write:'+p.id,180);
 if(path==='/api/me'&&request.method==='GET')return json(await me(db,p));
 if(path==='/api/profile/close'&&request.method==='POST'){
  const token=request.headers.get('cookie')?.match(/sumida_session=([a-f0-9]{64})/)?.[1];if(token)await query(db,'DELETE FROM sessions WHERE token_hash=?',await hash(token)).run();return json({ok:true},200,{'Set-Cookie':'sumida_session=; HttpOnly; SameSite=Strict; Secure; Path=/; Max-Age=0'});
 }
 if(path==='/api/favorites/import'&&request.method==='POST'){
  const b=await body(request);if(!Array.isArray(b.ids)||b.ids.length>300||b.ids.some(id=>!VALID_WORK_IDS.has(id)))throw new ApiError(400,'作品の一覧を確認してください。');if(b.ids.length)await db.batch([...new Set(b.ids)].map(id=>query(db,'INSERT OR IGNORE INTO favorites(profile_id,work_id) VALUES(?,?)',p.id,id)));return json(await me(db,p));
 }
 const fav=path.match(/^\/api\/favorites\/([^/]+)$/);
 if(fav&&['PUT','DELETE'].includes(request.method)){
  const id=decodeURIComponent(fav[1]);if(!VALID_WORK_IDS.has(id))throw new ApiError(400,'作品が見つかりません。');await query(db,request.method==='PUT'?'INSERT OR IGNORE INTO favorites(profile_id,work_id) VALUES(?,?)':'DELETE FROM favorites WHERE profile_id=? AND work_id=?',p.id,id).run();return json({ok:true});
 }
 if(['/api/groups/create','/api/groups/join'].includes(path)&&request.method==='POST'){
  await limit(db,'group-entry:'+request.headers.get('CF-Connecting-IP'),30);const b=await body(request),ch=await hash('group:'+code(b.code));let g;
  if(path.endsWith('create')){
   const name=label(b.name);g={id:crypto.randomUUID(),name};const r=await query(db,'INSERT INTO groups(id,code_hash,name,created_at) VALUES(?,?,?,?) ON CONFLICT(code_hash) DO NOTHING',g.id,ch,name,Date.now()).run();if(!r.meta.changes)throw new ApiError(409,'このグループコードは使用済みです。別のコードを選んでください。');
  }else{g=await query(db,'SELECT id,name FROM groups WHERE code_hash=?',ch).first();if(!g)throw new ApiError(404,'グループが見つかりません。コードを確認してください。');}
  const r=await query(db,'INSERT OR IGNORE INTO memberships(group_id,profile_id,joined_at) SELECT ?,?,? WHERE (SELECT COUNT(*) FROM memberships WHERE group_id=?)<50',g.id,p.id,Date.now(),g.id).run();
  if(!r.meta.changes&&!await query(db,'SELECT 1 AS ok FROM memberships WHERE group_id=? AND profile_id=?',g.id,p.id).first())throw new ApiError(409,'このグループは50人に達しています。');return json(await group(db,g.id,p.id));
 }
 const gm=path.match(/^\/api\/groups\/([a-f0-9-]{36})$/);
 if(gm&&request.method==='GET')return json(await group(db,gm[1],p.id));
 if(gm&&request.method==='DELETE'){await member(db,gm[1],p.id);await query(db,'DELETE FROM memberships WHERE group_id=? AND profile_id=?',gm[1],p.id).run();return json({ok:true});}
 throw new ApiError(404,'ページが見つかりません。');
}
export default {async fetch(request,env,ctx){
 const url=new URL(request.url),path=url.pathname;
 try{
  if(path.startsWith('/api/'))return await api(request,env,ctx);
  if(/^\/(en|zh-Hans|zh-Hant)$/.test(path))return Response.redirect(url.origin+path+'/'+url.search,302);
  const key=path.endsWith('/')?path+'index.html':path;
  const asset=ASSETS[key]||(/^\/(en|zh-Hans|zh-Hant)\/(style\.css|map-pan\.js)$/.test(key)?ASSETS[key.slice(key.lastIndexOf('/'))]:null);if(!asset)return new Response('ページが見つかりません。',{status:404});
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405});
  return new Response(request.method==='HEAD'?null:asset.body,{headers:{'Content-Type':asset.type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'}});
 }catch(e){if(!(e instanceof ApiError))console.error('group-api-error',e?.message);return json({error:e instanceof ApiError?e.message:'通信に失敗しました。時間をおいて再度お試しください。'},e instanceof ApiError?e.status:500);}
}};
