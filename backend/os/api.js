import {randomUUID} from 'node:crypto';
import {hash,token,seal,unseal,now,verifyPassword,passwordHash,verifyOtp,equal} from './security.js';
import {ROLES,modules,scoped,regionOK,canRead,view,writeRecord,schemaFor,fail} from './domain.js';
import {metrics,routePlan,agentList,runAgent,visible} from './intelligence.js';
const validSlug=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{2,48}$/.test(x);
const SESSION=8*3600000,IDLE=30*60000;
const safeUser=u=>({id:u.id,tenant:u.tenant,project:u.project,username:u.username,role:u.role,region:u.region});
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...headers}});
const cookie=(secure,value,age)=>'sf_session='+value+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+age+(secure?'; Secure':'');
const sessionToken=req=>req.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith('sf_session='))?.slice(11)||'';
export function makeApi(db,config){
 const secure=config.origin.startsWith('https://');let passwordJobs=0;
 async function bounded(fn){if(passwordJobs>=4)fail(429,'Authentication busy; retry shortly');passwordJobs++;try{return await fn();}finally{passwordJobs--;}}
 function session(req){const value=sessionToken(req);if(!/^[A-Za-z0-9_-]{43}$/.test(value))fail(401,'Sign in required');const h=hash(value),s=db.get('SELECT s.*,u.id,u.tenant,u.project,u.username,u.role,u.region,u.active FROM sessions s JOIN users u ON s.user_id=u.id WHERE s.hash=?',h);if(!s||!s.active||s.expires<=now()||s.seen<=now()-IDLE)fail(401,'Session expired; sign in again');db.run('UPDATE sessions SET seen=? WHERE hash=?',now(),h);return s;}
 async function body(req){if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))fail(415,'JSON required');try{const b=await req.json();if(!b||typeof b!=='object'||Array.isArray(b))fail(400,'Object required');return b;}catch(e){if(e.status)throw e;fail(400,'Invalid JSON');}}
 function requireAdmin(u){if(u.role!=='KTS Admin')fail(403,'Admin only');}
 function identityThrottle(key,limit=12){if(!db.throttle(hash(key),limit,15*60000))fail(429,'Too many attempts. Try again later.');}
 function startSession(u){return db.tx(()=>{const value=token(),csrf=token(),t=now();db.run('DELETE FROM sessions WHERE expires<? OR seen<? OR user_id=?',t,t-IDLE,u.id);db.run('INSERT INTO sessions VALUES(?,?,?,?,?)',hash(value),u.id,csrf,t+SESSION,t);db.audit(u,'session.login',u.id);return json({user:safeUser(u),csrf},200,{'set-cookie':cookie(secure,value,SESSION/1000)});});}
 function mutate(u,req,b,fn){const key=req.headers.get('idempotency-key');if(!key||!/^[a-zA-Z0-9_-]{16,80}$/.test(key))fail(400,'Idempotency key required');const fp=hash(JSON.stringify(b));return db.tx(()=>{const old=db.get('SELECT * FROM mutations WHERE user_id=? AND key=?',u.id,key);if(old){if(old.fingerprint!==fp)fail(409,'Idempotency key reused with different content');return JSON.parse(old.response);}const result=fn();db.run('INSERT INTO mutations VALUES(?,?,?,?,?)',u.id,key,fp,JSON.stringify({id:result.id,version:result.version}),now());return {id:result.id,version:result.version};});}
 return async function api(req,ip='local'){
 try{
 const url=new URL(req.url),path=url.pathname,post=req.method==='POST';
 if(!['GET','POST'].includes(req.method))fail(405,'Method not allowed');
 if(post&&req.headers.get('origin')!==config.origin)fail(403,'Origin denied');
 if(path==='/api/health'&&req.method==='GET')return json({status:'ok',version:'2.0.0'});
 if(post&&path==='/api/login'){
  const b=await body(req);identityThrottle('login-ip:'+ip,600);
  if(!validSlug(b.tenant)||!validSlug(b.username))fail(401,'Invalid credentials');
  identityThrottle('login-user:'+b.tenant+':'+b.username,8);
  const u=db.get('SELECT * FROM users WHERE tenant=? AND username=?',b.tenant,b.username);
  const ok=await bounded(()=>verifyPassword(b.password,u?.password||config.dummyPassword));
  if(!u||!u.active||!ok)fail(401,'Invalid credentials');
  const step=verifyOtp(unseal(db.key,u.secret,'user:'+u.id),b.otp,u.last_otp);
  if(step<0)fail(401,'Invalid or reused verification code');
  if(!db.run('UPDATE users SET last_otp=? WHERE id=? AND last_otp<? AND active=1',step,u.id,step).changes)fail(401,'Invalid or reused verification code');
  return startSession(u);
 }
 if(post&&['/api/enroll/start','/api/enroll/finish'].includes(path)){
  const b=await body(req);identityThrottle('enroll:'+ip,300);
  if(typeof b.code!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(b.code))fail(400,'Invalid invitation');const h=hash(b.code),i=db.get('SELECT * FROM invites WHERE hash=? AND expires>?',h,now());
  if(!i)fail(400,'Invalid or expired invitation');const secret=unseal(db.key,i.secret,'invite:'+h);
  if(path.endsWith('/start'))return json({tenant:i.tenant,username:i.username,secret,role:i.role});
  const step=verifyOtp(secret,b.otp);if(step<0)fail(400,'Invalid verification code');if(typeof b.password!=='string'||b.password.length<14||b.password.length>128)fail(400,'Use 14–128 characters in password');
  const pw=await bounded(()=>passwordHash(b.password)),id=randomUUID();
  const u=db.tx(()=>{if(!db.run('DELETE FROM invites WHERE hash=? AND expires>?',h,now()).changes)fail(409,'Invitation consumed');if(db.get('SELECT id FROM users WHERE tenant=? AND username=?',i.tenant,i.username))fail(409,'Account already exists');db.run('INSERT INTO users(id,tenant,project,username,role,region,secret,password,last_otp,created) VALUES(?,?,?,?,?,?,?,?,?,?)',id,i.tenant,i.project,i.username,i.role,i.region,seal(db.key,secret,'user:'+id),pw,step,now());const u=db.get('SELECT * FROM users WHERE id=?',id);db.audit(u,'account.enrolled',id);return u;});
  return startSession(u);
 }
 if(path==='/api/credential/verify'&&post){
  if(!db.throttle(hash('verify:'+ip),60,60000))fail(429,'Retry later');
  const code=(await body(req)).token;if(typeof code!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(code))fail(404,'Credential unavailable');
  const sh=db.get('SELECT * FROM credential_shares WHERE hash=? AND expires>?',hash(code),now());if(!sh)fail(404,'Credential unavailable');
  const credential=db.record(sh,sh.credential),subject=db.get('SELECT active FROM users WHERE id=? AND tenant=? AND project=?',sh.owner,sh.tenant,sh.project);
  if(!credential||credential.status!=='Issued'||credential.owner!==sh.owner||!subject?.active||credential.data.expiry<new Date().toISOString().slice(0,10))fail(404,'Credential unavailable');
  return json({valid:true,issuer:'KTS',association:credential.data.brand,credentialReference:credential.id.slice(0,8),expires:credential.data.expiry,notice:'Valid project affiliation credential; not an identity document or a general brand endorsement.'});
 }
 const u=session(req);
 if(post&&!equal(req.headers.get('x-csrf-token'),u.csrf))fail(403,'CSRF token required');
 if(!db.throttle(hash('api:'+u.id),240,60000))fail(429,'Slow down and retry');
 if(path==='/api/me'&&!post)return json({user:safeUser(u),csrf:u.csrf,modules:schemaFor(u),agents:agentList(u),projectName:db.get('SELECT name FROM projects WHERE tenant=? AND id=?',...db.scope(u)).name});
 if(path==='/api/logout'&&post){db.tx(()=>{db.run('DELETE FROM sessions WHERE hash=?',u.hash);db.audit(u,'session.logout',u.id);});return json({ok:true},200,{'set-cookie':cookie(secure,'',0)});}
 if(path==='/api/records'&&!post){
  const kind=url.searchParams.get('kind');if(!modules[kind]?.read.includes(u.role))fail(403,'Module not available');
  const after=url.searchParams.get('after')||'',limit=Math.min(100,Math.max(1,Number(url.searchParams.get('limit'))||40));if(after.length>50)fail(400,'Invalid cursor');
  const rows=db.all('SELECT * FROM os_records WHERE tenant=? AND project=? AND kind=? AND id>? ORDER BY id',...db.scope(u),kind,after).map(db.decode).filter(r=>canRead(u,r,db));
  return json({items:rows.slice(0,limit).map(r=>view(u,r)),next:rows.length>limit?rows[limit-1].id:null});
 }
 if(path==='/api/refs'&&!post){
  const kind=url.searchParams.get('kind');if(kind==='user'){if(!['KTS Admin','National Lead','Regional Lead'].includes(u.role))fail(403,'Forbidden');return json(db.all('SELECT id,username,region FROM users WHERE tenant=? AND project=? AND role=? AND active=1 LIMIT 5000',...db.scope(u),'Deployment Trainer').filter(x=>regionOK(u,x.region)).map(x=>({id:x.id,title:x.username,region:x.region})));}
  if(!modules[kind]?.read.includes(u.role))fail(403,'Forbidden');return json(visible(db,u,kind).slice(0,5000).map(x=>({id:x.id,title:view(u,x).title,region:x.region})));
 }
 if(path==='/api/records'&&post){const b=await body(req);return json(mutate(u,req,b,()=>writeRecord(db,u,b)));}
 if(path==='/api/dashboard'&&!post)return json(metrics(db,u));
 if(path==='/api/notice'&&!post){const cfg=db.find(u,'config')[0]?.data;return json({notice:cfg?.notice||'ShelfForce processes account and work assignment data to coordinate authorised project execution. Your organisation must provide its project-specific notice before real data is collected.',contact:cfg?.privacyContact||'Contact your project administrator for the designated privacy contact.',configured:!!(cfg?.notice&&cfg?.privacyContact)});}
 if(path==='/api/reports'&&!post){const month=url.searchParams.get('month');if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||''))fail(400,'Invalid report month');const rd=visible(db,u,'rd'),training=visible(db,u,'training'),journeys=visible(db,u,'journey');const regions=[...new Set([...rd,...training,...journeys].map(x=>x.region))].sort();return json({month,rows:regions.map(region=>({region,universe:rd.filter(x=>x.region===region&&x.status!=='Inactive').length,ready:rd.filter(x=>x.region===region&&x.status==='Ready').length,approvedJourneys:u.role==='Client'?null:journeys.filter(x=>x.region===region&&['Approved','Completed'].includes(x.status)&&x.data.start.startsWith(month)).length,certifiedThisMonth:training.filter(x=>x.region===region&&x.status==='Certified'&&x.data.date?.startsWith(month)).length,certifiedAllTime:training.filter(x=>x.region===region&&x.status==='Certified').length})),note:'Training date is delivery date, not certification date; approved journey count is monthly assignment count. Client journey counts are withheld.'});}
 if(path==='/api/import/rd'&&post){if(!['KTS Admin','National Lead','Regional Lead'].includes(u.role))fail(403,'Import not authorised');const b=await body(req);if(!Array.isArray(b.rows)||b.rows.length<1||b.rows.length>100)fail(400,'Import 1–100 records at a time');if(b.rows.some(x=>!x||x.kind!=='rd'||x.id||x.status!=='Pending'))fail(400,'Only new Pending RD records may be imported');const k=req.headers.get('idempotency-key');if(!k||!/^[A-Za-z0-9_-]{16,80}$/.test(k))fail(400,'Idempotency key required');const fp=hash(JSON.stringify(b));return json(db.tx(()=>{const old=db.get('SELECT * FROM mutations WHERE user_id=? AND key=?',u.id,k);if(old){if(old.fingerprint!==fp)fail(409,'Idempotency conflict');return JSON.parse(old.response);}const ids=b.rows.map(row=>writeRecord(db,u,row).id),result={count:ids.length,ids};db.run('INSERT INTO mutations VALUES(?,?,?,?,?)',u.id,k,fp,JSON.stringify(result),now());return result;}));}
 
 if(path==='/api/route'&&!post)return json(routePlan(db,u,url.searchParams.get('month')));
 if(path==='/api/ai'&&post){const b=await body(req);if(!db.throttle(hash('ai:'+u.id),5,60000))fail(429,'AI request limit');const result=await runAgent(db,u,b.agent,config);db.tx(()=>db.audit(u,'ai.'+result.mode,b.agent));return json(result);}
 if(path==='/api/ai/feedback'&&post){const b=await body(req);if(!agentList(u).some(x=>x.id===b.agent)||![-1,1].includes(b.rating))fail(400,'Invalid feedback');db.tx(()=>{db.run('INSERT INTO ai_feedback VALUES(?,?,?,?,?,?,?)',randomUUID(),...db.scope(u),u.id,b.agent,b.rating,now());db.audit(u,'ai.feedback',b.agent);});return json({ok:true});}
 if(path==='/api/credential/share'&&post){if(u.role!=='Deployment Trainer')fail(403,'Trainer only');const b=await body(req),r=db.record(u,b.id);if(!r||r.kind!=='credential'||r.owner!==u.id||r.status!=='Issued'||r.data.expiry<new Date().toISOString().slice(0,10))fail(404,'Credential unavailable');const code=token();db.tx(()=>{db.run('DELETE FROM credential_shares WHERE owner=? AND credential=?',u.id,r.id);db.run('INSERT INTO credential_shares VALUES(?,?,?,?,?,?)',hash(code),...db.scope(u),r.id,u.id,Math.min(now()+86400000,Date.parse(r.data.expiry)+86400000));db.audit(u,'credential.share',r.id);});return json({link:config.origin+'/#credential='+code,expiresInHours:24});}
 if(path==='/api/credential/unshare'&&post){const b=await body(req);db.tx(()=>{db.run('DELETE FROM credential_shares WHERE owner=? AND credential=?',u.id,b.id);db.audit(u,'credential.unshare',String(b.id).slice(0,80));});return json({ok:true});}
 if(path==='/api/rewards'&&!post){
  if(!['Deployment Trainer','Regional Lead','National Lead','KTS Admin'].includes(u.role))fail(403,'Forbidden');const ts=visible(db,u,'training').filter(x=>x.status==='Certified'),as=visible(db,u,'attendance').filter(x=>x.status==='Approved'),scores=new Map;for(const r of ts){const x=scores.get(r.owner)||{trainer:r.owner,certified:0,days:new Set};x.certified++;scores.set(r.owner,x);}for(const r of as){const x=scores.get(r.owner)||{trainer:r.owner,certified:0,days:new Set};x.days.add(r.data.date);scores.set(r.owner,x);}
  const result=[...scores.values()].map(x=>{const dates=[...x.days].sort();let best=0,streak=0,last=0;for(const d of dates){const t=Date.parse(d);streak=t-last===86400000?streak+1:1;best=Math.max(best,streak);last=t;}return {trainer:x.trainer===u.id?'You':x.trainer.slice(0,8),certified:x.certified,approvedDays:dates.length,streak:best,xp:x.certified*100+dates.length*5,badge:x.certified>=20?'Coverage champion':x.certified>=5?'Quality achiever':'Rising star'};}).sort((a,b)=>b.xp-a.xp);return json(result.slice(0,100));
 }
 if(path==='/api/users'&&!post){requireAdmin(u);return json(db.all('SELECT id,username,role,region,active,created FROM users WHERE tenant=? AND project=? ORDER BY username LIMIT 5000',...db.scope(u)));}
 if(path==='/api/users/invite'&&post){requireAdmin(u);const b=await body(req);if(!validSlug(b.username)||!ROLES.includes(b.role)||!validSlug(b.region)||scoped(b)&&b.region==='All'||!scoped(b)&&b.region!=='All')fail(400,'Invalid account profile or scope');if(db.get('SELECT id FROM users WHERE tenant=? AND username=?',u.tenant,b.username))fail(409,'Username exists');return json({code:db.tx(()=>{db.run('DELETE FROM invites WHERE tenant=? AND username=?',u.tenant,b.username);return db.invite(u,b);}),expiresInHours:24});}
 if(path==='/api/users/revoke'&&post){requireAdmin(u);const b=await body(req);if(b.id===u.id)fail(400,'Cannot revoke own account');db.tx(()=>{const x=db.run('UPDATE users SET active=0 WHERE tenant=? AND project=? AND id=? AND active=1',...db.scope(u),b.id);if(!x.changes)fail(404,'Account not found');db.run('DELETE FROM sessions WHERE user_id=?',b.id);db.audit(u,'account.revoked',b.id);});return json({ok:true});}
 if(path==='/api/audit'&&!post){requireAdmin(u);return json(db.all('SELECT seq,actor,action,object,at,digest FROM os_audit WHERE tenant=? AND project=? ORDER BY seq DESC LIMIT 100',...db.scope(u)));}
 if(path==='/api/privacy/export'&&!post){const items=db.all('SELECT * FROM os_records WHERE tenant=? AND project=? AND owner=? LIMIT 5001',...db.scope(u),u.id);if(items.length>5000)fail(409,'Request assisted export via Privacy Centre');db.tx(()=>db.audit(u,'privacy.export',u.id));return json({profile:safeUser(u),records:items.map(db.decode),notice:'Self-owned operational records; submit access request for complete review.'});}
 fail(404,'Not found');
 }catch(e){return json({error:e.status?e.message:'Unexpected server error'},e.status||500);}
 };
}
