import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {randomUUID,createHmac} from 'node:crypto';
import {seal,unseal,auditDigest,now,hash,token,totpSecret} from './security.js';
export function connect(path,key){
 const auditKey=createHmac('sha256',key).update('ShelfForce audit signing v1').digest();
 const raw=new DatabaseSync(path);raw.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA secure_delete=ON;');raw.exec(readFileSync(new URL('../../db/migrations/0100_os.sql',import.meta.url),'utf8'));
 const run=(s,...v)=>raw.prepare(s).run(...v),get=(s,...v)=>raw.prepare(s).get(...v),all=(s,...v)=>raw.prepare(s).all(...v);
 function tx(fn){raw.exec('BEGIN IMMEDIATE');try{const v=fn();raw.exec('COMMIT');return v;}catch(e){raw.exec('ROLLBACK');throw e;}}
 const scope=u=>[u.tenant,u.project];
 const aad=r=>[r.tenant,r.project,r.id,r.kind,r.region,r.owner,r.status,r.version].join('|');
 const decode=r=>r?{id:r.id,kind:r.kind,region:r.region,owner:r.owner,status:r.status,version:r.version,created:r.created,updated:r.updated,...unseal(key,r.body,aad(r))}:null;
 function record(u,id){return decode(get('SELECT * FROM os_records WHERE tenant=? AND project=? AND id=?',...scope(u),id));}
 function find(u,kind){return all('SELECT * FROM os_records WHERE tenant=? AND project=? AND kind=?',...scope(u),kind).map(decode);}
 function save(u,r,existing){const t=now(),row={...r,tenant:u.tenant,project:u.project,id:existing?r.id:randomUUID(),version:existing?r.version+1:1};const cipher=seal(key,{title:r.title,data:r.data,creator:existing?r.creator:u.id},aad(row));if(existing){const result=run('UPDATE os_records SET status=?,body=?,version=?,updated=? WHERE tenant=? AND project=? AND id=? AND version=?',r.status,cipher,row.version,t,...scope(u),r.id,r.version);if(!result.changes)throw Object.assign(Error('Version conflict'),{status:409});}else run('INSERT INTO os_records VALUES(?,?,?,?,?,?,?,?,?,?,?)',row.id,...scope(u),r.kind,r.region,r.owner,r.status,cipher,1,t,t);return record(u,row.id);}
 function audit(u,action,object){const previous=get('SELECT digest FROM os_audit ORDER BY seq DESC LIMIT 1')?.digest||'genesis',at=now(),values=[...scope(u),u.id,action,object,at,previous];run('INSERT INTO os_audit(tenant,project,actor,action,object,at,previous,digest) VALUES(?,?,?,?,?,?,?,?)',...values,auditDigest(auditKey,values));}
 function invite(u,{username,role,region}){const code=token(),h=hash(code),secret=totpSecret();run('INSERT INTO invites VALUES(?,?,?,?,?,?,?,?)',h,...scope(u),username,role,region,seal(key,secret,'invite:'+h),now()+86400000);audit(u,'invite.created',username);return code;}
 function throttle(k,limit,window){return tx(()=>{const t=now(),r=get('SELECT * FROM throttles WHERE key=?',k);if(r&&r.until>t&&r.count>=limit)return false;run('INSERT INTO throttles VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET count=excluded.count,until=excluded.until',k,r&&r.until>t?r.count+1:1,r&&r.until>t?r.until:t+window);return true;});}
 return {raw,key,auditKey,run,get,all,tx,scope,decode,record,find,save,audit,invite,throttle,close:()=>raw.close()};
}
