import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../backend/worker.js';
import {openDatabase} from '../backend/sqlite.js';
test('persistent sample data and role checks', async () => {
 const DB=openDatabase(); const origin='http://localhost'; 
 const call=(path, role='National Lead', body)=>worker.fetch(new Request(origin+path,{method:body?'POST':'GET',headers:{'x-demo-role':role,'x-demo-region':'North','origin':origin,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),{DB});
 const initial=await (await call('/api/data')).json(); assert.ok(initial.some(r=>r.kind==='rd'));
 const regional=await (await call('/api/data','Regional Lead')).json(); assert.ok(regional.every(r=>r.region!=='East'));
 const rec={kind:'issue',region:'North',title:'Test issue',owner:'T001',status:'Open',payload:{rd:'RD-001'}};
 assert.equal((await call('/api/record','Client',rec)).status,403);
 const result=await call('/api/record','Deployment Trainer',rec); assert.equal(result.status,200);
 const updated=await (await call('/api/data')).json(); assert.ok(updated.some(r=>r.title==='Test issue'));
 const audit=await (await call('/api/audit','KTS Admin')).json(); assert.ok(audit.length);
 DB.close();
});
test('frontend served',async()=>{const response=await worker.fetch(new Request('http://localhost/'),{}); assert.equal(response.status,200);assert.match(await response.text(),/ShelfForce/);});
