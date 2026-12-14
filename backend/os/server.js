import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {connect} from './db.js';
import {keyFrom,passwordHash,token} from './security.js';
import {makeApi} from './api.js';
process.umask(0o077);
const env=process.env,port=Number(env.PORT||3000),origin=env.PUBLIC_ORIGIN||'http://localhost:'+port;
if(new URL(origin).origin!==origin||(!origin.startsWith('https://')&&!['localhost','127.0.0.1'].includes(new URL(origin).hostname)))throw Error('PUBLIC_ORIGIN must be HTTPS or localhost for development');
if(env.NODE_ENV==='production'&&!origin.startsWith('https://'))throw Error('Production requires HTTPS origin');
const db=connect(env.OS_DATABASE||'shelfforce-os.sqlite',keyFrom(env.OS_KEY_HEX));
const api=makeApi(db,{origin,dummyPassword:await passwordHash(token()),aiEnabled:env.AI_ENABLED==='true',aiKey:env.OPENAI_API_KEY,aiModel:env.OPENAI_MODEL});
const headers={'x-content-type-options':'nosniff','x-frame-options':'DENY','referrer-policy':'no-referrer','permissions-policy':'camera=(), microphone=(), geolocation=()','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; font-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",...(origin.startsWith('https:')?{'strict-transport-security':'max-age=31536000'}:{})};
const assets=new Map([['/','index.html','text/html'],['/app.js','app.js','text/javascript'],['/styles.css','styles.css','text/css'],['/sw.js','sw.js','text/javascript'],['/manifest.webmanifest','manifest.webmanifest','application/manifest+json'],['/icon.svg','icon.svg','image/svg+xml']].map(([p,f,m])=>[p,[readFileSync(new URL('../../frontend/os/'+f,import.meta.url)),m]]));
const srv=createServer(async(req,res)=>{
 try{
  if(!req.url?.startsWith('/')||req.url.startsWith('//')){res.writeHead(400,headers);res.end();return;}
  const url=new URL(req.url,origin);if(url.origin!==origin){res.writeHead(400,headers);res.end();return;}
  if(assets.has(url.pathname)&&['GET','HEAD'].includes(req.method)){const [bytes,type]=assets.get(url.pathname),gzip=/\bgzip\b/.test(req.headers['accept-encoding']||'');res.writeHead(200,{...headers,'content-type':type+'; charset=utf-8','cache-control':'no-cache','vary':'accept-encoding',...(gzip?{'content-encoding':'gzip'}:{})});res.end(req.method==='HEAD'?undefined:gzip?gzipSync(bytes):bytes);return;}
  if(!url.pathname.startsWith('/api/')){res.writeHead(404,headers);res.end();return;}
  const chunks=[];let length=0;for await(const c of req){length+=c.length;if(length>65536){res.writeHead(413,headers);res.end('Payload too large');return;}chunks.push(c);}
  const request=new Request(url,{method:req.method,headers:req.headers,...(['GET','HEAD'].includes(req.method)?{}:{body:Buffer.concat(chunks)})});const r=await api(request,req.socket.remoteAddress);
  const bytes=Buffer.from(await r.arrayBuffer()),gzip=bytes.length>512&&/\bgzip\b/.test(req.headers['accept-encoding']||'');
  res.writeHead(r.status,{...headers,...Object.fromEntries(r.headers),...(gzip?{'content-encoding':'gzip','vary':'accept-encoding'}:{})});res.end(gzip?gzipSync(bytes):bytes);
 }catch{if(!res.headersSent)res.writeHead(500,headers);res.end('Unexpected server error');}
});
srv.requestTimeout=30000;srv.headersTimeout=10000;srv.keepAliveTimeout=5000;srv.maxHeadersCount=50;
srv.listen(port,env.HOST||'127.0.0.1',()=>console.log('ShelfForce OS listening at '+origin));
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>srv.close(()=>{db.close();process.exit(0);}));
