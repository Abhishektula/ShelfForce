import {ROLES,canRead,fail} from './domain.js';
const day=86400000;
export const agents={
 route:['RouteIQ','Route and geographic risks',['Regional Lead','National Lead','KTS Admin']],
 plan:['PlanIQ','Capacity, coverage and prioritisation',['Regional Lead','National Lead','KTS Admin']],
 field:['FieldIQ','Daily field execution and blockers',['Deployment Trainer','Regional Lead','National Lead','KTS Admin']],
 readiness:['ReadinessIQ','Readiness gaps and pre-travel gates',['Hypercare','Regional Lead','National Lead','KTS Admin']],
 training:['LearningIQ','Training quality and certification',['Deployment Trainer','Regional MIS','National MIS','Regional Lead','National Lead','KTS Admin','Hypercare']],
 support:['HypercareIQ','Support backlog and escalation',['Hypercare','Regional Lead','National Lead','KTS Admin','Client']],
 data:['MIS Intelligence','Data validation and exceptions',['Regional MIS','National MIS','KTS Admin','National Lead']],
 governance:['GovernanceIQ','Milestones, risks and decisions',['Regional Lead','National Lead','KTS Admin','Client']],
 finance:['CommercialIQ','Expense and milestone gate review',['KTS Admin','National Lead']],
 talent:['TalentIQ','Engagement and fair recognition',['Deployment Trainer','Regional Lead','National Lead','KTS Admin']],
 quality:['QualityIQ','UAT, defects and test execution',['UAT','National MIS','National Lead','KTS Admin']],
 security:['PrivacyIQ','Privacy request and incident workflow',['KTS Admin']]
};
export function visible(db,u,kind){return db.find(u,kind).filter(r=>canRead(u,r,db));}
export function metrics(db,u){
 const r=visible(db,u,'rd'),t=visible(db,u,'training'),j=visible(db,u,'journey'),issues=visible(db,u,'issue'),tickets=visible(db,u,'ticket'),cfg=u.role==='Client'?db.find(u,'config')[0]:visible(db,u,'config')[0];
 const count=(xs,p)=>xs.filter(p).length,open=x=>!['Resolved','Closed','Cancelled'].includes(x.status),today=new Date().toISOString().slice(0,10),certified=new Set(t.filter(x=>x.status==='Certified').map(x=>x.data.rd)).size;
 // For the client, expose aggregates of operational queues only, never rows.
 const support=u.role==='Client'?db.find(u,'ticket'):tickets;
 const risks=u.role==='Client'?db.find(u,'issue'):issues;
 const denominator=['National Lead','National MIS','KTS Admin','Client'].includes(u.role)?cfg?.data.universe??null:null;
 return {universe:r.filter(x=>x.status!=='Inactive').length,approvedUniverse:denominator,ready:count(r,x=>x.status==='Ready'),blocked:count(r,x=>x.status==='Blocked'),certified,coverage:denominator?Math.round(certified/denominator*10000)/100:null,submitted:count(t,x=>x.status==='Submitted'),validated:count(t,x=>x.status==='Validated'),planned:count(j,x=>x.status==='Approved'),openIssues:count(risks,open),overdueIssues:count(risks,x=>open(x)&&x.data.due<today),openTickets:count(support,open),resolvedTickets:count(support,x=>!open(x)),firstTimeResolved:count(support,x=>!open(x)&&x.data.firstTime),pendingExpenses:count(visible(db,u,'expense'),x=>x.status==='Submitted'),misExceptions:count(visible(db,u,'exception'),open),uatFailed:count(visible(db,u,'uat'),x=>x.status==='Failed'),privacyPending:count(visible(db,u,'privacy'),x=>!['Fulfilled','Declined'].includes(x.status)),incidents:count(visible(db,u,'incident'),x=>x.status!=='Closed')};
}
export function routePlan(db,u,month){
 if(!agents.route[2].includes(u.role))fail(403,'Planning not allowed');if(typeof month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))fail(400,'Choose month');
 const cfg=db.find(u,'config')[0];const radius=cfg?.data.radius??100,limit=cfg?.data.workdays??17;
 const rds=visible(db,u,'rd').filter(r=>r.status!=='Inactive'),resources=visible(db,u,'resource').filter(r=>r.status==='Available'&&r.data.certified&&r.data.month===month&&!r.data.backup),booked=visible(db,u,'journey').filter(j=>['Approved','Completed','Submitted','Draft'].includes(j.status)),certified=new Set(visible(db,u,'training').filter(x=>x.status==='Certified').map(x=>x.data.rd));
 const candidates=rds.filter(r=>r.status==='Ready'&&!certified.has(r.id)&&!booked.some(j=>j.data.rd===r.id)).sort((a,b)=>a.data.base.localeCompare(b.data.base)||a.data.km-b.data.km||a.id.localeCompare(b.id));
 const first=Date.parse(month+'-01'),end=new Date(first);end.setUTCMonth(end.getUTCMonth()+1);const occupancy=new Map,usage=new Map;
 for(const res of resources){occupancy.set(res.data.user,new Set);usage.set(res.data.user,0);}
 for(const j of booked){if(!occupancy.has(j.owner))continue;const start=Date.parse(j.data.start);for(let i=0;i<j.data.days+j.data.travelDays;i++){const d=start+i*day;if(d>=first&&d<+end){occupancy.get(j.owner).add(d);usage.set(j.owner,usage.get(j.owner)+1);}}}
 const proposals=[],unallocated=[];
 for(const r of candidates){const outstation=r.data.overnight||r.data.km>radius,travelDays=outstation?1:0,duration=r.data.days+travelDays;
 const choices=resources.filter(x=>x.region===r.region&&usage.get(x.data.user)+duration<=Math.min(limit,x.data.days)).sort((a,b)=>Number(b.data.base===r.data.base)-Number(a.data.base===r.data.base)||usage.get(a.data.user)-usage.get(b.data.user));
 let found=false;
 for(const res of choices){for(let d=first;d+duration*day<=+end;d+=day){if(Array.from({length:duration},(_,i)=>d+i*day).some(x=>occupancy.get(res.data.user).has(x)))continue;
 const start=new Date(d).toISOString().slice(0,10);proposals.push({rd:r.id,rdTitle:r.title,trainer:res.data.user,region:r.region,start,days:r.data.days,travelDays,classification:outstation?'Outstation / satellite':r.data.km===0?'Base':'Hub',base:r.data.base,km:r.data.km});for(let i=0;i<duration;i++)occupancy.get(res.data.user).add(d+i*day);usage.set(res.data.user,usage.get(res.data.user)+duration);found=true;break;}if(found)break;}
 if(!found)unallocated.push({rd:r.id,title:r.title,reason:'No compatible certified capacity within month'});
 }
 return {radius,workdays:limit,proposals,unallocated,blocked:rds.filter(r=>r.status!=='Ready').length,warnings:['Road distances must be independently verified.','Calendar-day slots are conservative placeholders; confirm holidays, safe travel times and rest before approval.','All recommendations require manager review; no automatic booking.']};
}
const agentKeys={route:['universe','ready','blocked','planned'],plan:['universe','approvedUniverse','ready','planned','certified','coverage'],field:['planned','openIssues','submitted','certified'],readiness:['universe','ready','blocked'],training:['submitted','validated','certified','coverage'],support:['openTickets','resolvedTickets','firstTimeResolved','overdueIssues'],data:['submitted','validated','misExceptions'],governance:['approvedUniverse','certified','coverage','openIssues','overdueIssues'],finance:['pendingExpenses','certified'],talent:['certified','submitted'],quality:['uatFailed','openIssues'],security:['privacyPending','incidents']};
const advice={route:'Review blocked nodes, verify distances and run RouteIQ before assigning travel.',plan:'Compare certified coverage with approved baseline; reconcile unallocated capacity and schedule risk.',field:'Review assigned journey, attendance, training evidence and unresolved issues.',readiness:'Confirm devices, access, people and connectivity before travel.',training:'Review pending submissions and independent validation; do not certify without evidence.',support:'Prioritise overdue tickets and verify first-contact resolution.',data:'Reconcile exceptions before publication; never overwrite submitted evidence.',governance:'Review scope baseline, coverage gaps and overdue actions in governance meeting.',finance:'Check expense approvals and accepted milestones before processing invoices.',talent:'Recognise validated completion and quality; avoid volume-only incentives.',quality:'Retest failed UAT cases and confirm defects are resolved.',security:'Review open incidents and rights requests; escalate to accountable privacy team.'};
export function agentList(u){return Object.entries(agents).filter(([,a])=>a[2].includes(u.role)).map(([id,a])=>({id,name:a[0],description:a[1]}));}
export async function runAgent(db,u,id,config,provider=fetch){
 if(!agents[id]?.[2].includes(u.role))fail(403,'Agent not available');
 const m=metrics(db,u),facts=Object.fromEntries(agentKeys[id].map(k=>[k,m[k]]));
 const fallback={mode:'rules',agent:id,facts,recommendation:advice[id],limitations:'Rules-based guidance; no model connected and no decisions executed.'};
 if(!config.aiEnabled||db.find(u,'config')[0]?.data.aiAllowed!==true)return fallback;
 if(!config.aiKey||!config.aiModel)fail(503,'AI provider not configured');
 // Only bounded numerical aggregate fields and fixed task labels leave the system. No raw prompts, titles, IDs, names, notes or credentials.
 try{const response=await provider('https://api.openai.com/v1/responses',{method:'POST',headers:{authorization:'Bearer '+config.aiKey,'content-type':'application/json'},signal:AbortSignal.timeout(20000),body:JSON.stringify({model:config.aiModel,store:false,max_output_tokens:750,input:[{role:'system',content:'You are ShelfForce decision support. Use only supplied aggregate facts. State unknowns and propose three practical human-reviewed actions. Do not invent numbers, perform actions, request personal data, or claim compliance.'},{role:'user',content:JSON.stringify({task:agents[id][1],facts})}]})});
 if(!response.ok)return {...fallback,limitations:'Provider unavailable; rules-based fallback.'};const x=await response.json(),answer=x.output?.flatMap(i=>i.content||[]).filter(i=>i.type==='output_text').map(i=>i.text).join('\n');if(!answer)return fallback;return {mode:'genai',agent:id,facts,recommendation:answer.slice(0,6000),limitations:'Model-generated advice. Verify facts; human approval required.'};
 }catch{return {...fallback,limitations:'Provider unavailable; rules-based fallback.'};}
}
