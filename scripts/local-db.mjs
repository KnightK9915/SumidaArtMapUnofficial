import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync} from 'node:fs';
export function localDB(path=':memory:'){
 if(path!==':memory:')mkdirSync('.local',{recursive:true});const db=new DatabaseSync(path);db.exec('PRAGMA foreign_keys=ON');
 const exists=db.prepare("SELECT name FROM sqlite_master WHERE name='profiles'").get();if(!exists)db.exec(readFileSync('drizzle/0000_groups.sql','utf8').replaceAll('--> statement-breakpoint',''));
 function prepared(sql,args=[]){const st=db.prepare(sql);return {bind(...values){return prepared(sql,values)},async first(){return st.get(...args)||null},async all(){return {results:st.all(...args)}},async run(){const r=st.run(...args);return {success:true,meta:{changes:Number(r.changes)}}},_run(){return st.run(...args)}};}
 return {prepare:sql=>prepared(sql),async batch(statements){db.exec('BEGIN');try{const r=statements.map(s=>{const x=s._run();return {success:true,meta:{changes:Number(x.changes)}}});db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}},close:()=>db.close()};
}
