import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
test('actual HTTP runtime serves secure lightweight shell and blocks demo bypass',async t=>{
 const temp=mkdtempSync(join(tmpdir(),'sf-http-'));const reservation=createServer();await new Promise(resolve=>reservation.listen(0,'127.0.0.1',resolve));const port=reservation.address().port;await new Promise(resolve=>reservation.close(resolve));const origin='http://127.0.0.1:'+port;
 const child=spawn(process.execPath,['backend/os/server.js'],{env:{...process.env,NODE_ENV:'test',HOST:'127.0.0.1',PORT:String(port),PUBLIC_ORIGIN:origin,OS_KEY_HEX:randomBytes(32).toString('hex'),OS_DATABASE:join(temp,'db.sqlite'),AI_ENABLED:'false'},stdio:['ignore','pipe','pipe']});
 t.after(async()=>{child.kill();if(child.exitCode===null&&child.signalCode===null)await new Promise(r=>child.once('exit',r));rmSync(temp,{recursive:true,force:true});});
 await new Promise((resolve,reject)=>{let timeout=setTimeout(()=>reject(Error('Server startup timed out')),10000);child.stdout.on('data',b=>{if(b.toString().includes('listening')){clearTimeout(timeout);resolve();}});child.once('exit',()=>{clearTimeout(timeout);reject(Error('Server exited early'));});});
 const shell=await fetch(origin);assert.equal(shell.status,200);assert.match(await shell.text(),/ShelfForce OS/);assert.match(shell.headers.get('content-security-policy'),/script-src 'self'/);assert.equal(shell.headers.get('x-frame-options'),'DENY');
 for(const path of ['/app.js','/styles.css','/sw.js','/manifest.webmanifest','/icon.svg']){const r=await fetch(origin+path);assert.equal(r.status,200);assert.ok((await r.arrayBuffer()).byteLength>0);}
 const app=await fetch(origin+'/app.js',{headers:{'accept-encoding':'gzip'}});assert.equal(app.headers.get('content-encoding'),'gzip');
 const fake=await fetch(origin+'/api/records?kind=rd',{headers:{'x-demo-role':'KTS Admin'}});assert.equal(fake.status,401);assert.equal(fake.headers.get('cache-control'),'no-store');
 assert.equal((await fetch(origin+'/frontend/page.js')).status,404);assert.equal((await fetch(origin+'/api/data')).status,401);
 assert.equal((await fetch(origin+'/api/login',{method:'POST',headers:{origin:'https://untrusted.test','content-type':'application/json'},body:'{}'})).status,403);
});
