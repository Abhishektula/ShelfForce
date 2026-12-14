import {connect} from '../backend/os/db.js';
import {keyFrom,auditDigest,now} from '../backend/os/security.js';
const db=connect(process.env.OS_DATABASE||'shelfforce-os.sqlite',keyFrom(process.env.OS_KEY_HEX));
try{
 const cmd=process.argv[2]||'verify-audit';
 if(cmd==='verify-audit'){
 let prev='genesis',n=0;for(const r of db.all('SELECT * FROM os_audit ORDER BY seq')){if(r.previous!==prev||r.digest!==auditDigest(db.auditKey,[r.tenant,r.project,r.actor,r.action,r.object,r.at,r.previous]))throw Error('Audit integrity failed at seq '+r.seq);prev=r.digest;n++;}console.log(JSON.stringify({verified:n,head:prev,warning:'Compare head with independently retained checkpoint; local chain alone cannot detect tail truncation.'}));
 }else if(cmd==='prune-transient'){
 const t=now(),queries=[['sessions','expires<? OR seen<?',[t,t-1800000]],['invites','expires<?',[t]],['throttles','until<?',[t]],['credential_shares','expires<?',[t]],['mutations','created<?',[t-30*86400000]]];const counts=Object.fromEntries(queries.map(([table,where,args])=>[table,db.get('SELECT count(*) AS n FROM '+table+' WHERE '+where,...args).n]));console.log(JSON.stringify({mode:process.argv.includes('--apply')?'apply':'dry-run',counts}));if(process.argv.includes('--apply'))db.tx(()=>{for(const [table,where,args] of queries)db.run('DELETE FROM '+table+' WHERE '+where,...args);});
 }else throw Error('Use verify-audit or prune-transient [--apply]');
}finally{db.close();}
