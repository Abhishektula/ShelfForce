import { page } from "../frontend/page.js";
const roles={
"National Lead":["Overview","RouteIQ","RD Universe","Journey Plans","Workforce","Training","Hypercare","Approvals","Issues","Milestones","Reports","Rewards","Intelligence"],
"Regional Lead":["Overview","RouteIQ","RD Universe","Journey Plans","Workforce","Attendance","Training","Hypercare","Approvals","Issues","Expenses","Reports","Rewards","Intelligence"],
"Deployment Trainer":["Overview","Journey Plans","Attendance","Tasks","Training","Issues","Expenses","Rewards","Credential","Knowledge","Intelligence"],
"Regional MIS":["Overview","RD Universe","Attendance","Training","Validation","Exceptions","Reports","Intelligence"],
"National MIS":["Overview","RD Universe","Training","Validation","Exceptions","Reports","Intelligence"],
"Client":["Overview","RD Universe","Training","Hypercare","Issues","Milestones","Reports","Intelligence"],
"KTS Admin":["Overview","RouteIQ","RD Universe","Journey Plans","Workforce","Attendance","Tasks","Training","Hypercare","Approvals","Issues","Milestones","Expenses","Validation","Reports","Rewards","Credential","Users","Commercials","Audit","Settings","Knowledge","Intelligence"],
"Hypercare":["Overview","RD Universe","Hypercare","Tasks","Issues","Training","Journey Plans","Knowledge","Reports","Intelligence"],
"UAT":["Overview","UAT","Issues","Knowledge","Reports","Intelligence"]
};
const kinds={"RD Universe":"rd","Journey Plans":"journey","Workforce":"trainer","Attendance":"attendance","Tasks":"task","Training":"training","Hypercare":"call","Issues":"issue","Milestones":"milestone","Expenses":"expense","Validation":"training","Exceptions":"exception","Users":"user","Commercials":"invoice","Settings":"setting","Knowledge":"knowledge","UAT":"uat","Credential":"credential","Approvals":"journey"};
const initial=[
...Array.from({length:12},(_,i)=>({id:"RD-"+String(i+1).padStart(3,"0"),kind:"rd",region:i<6?"North":"East",title:["Gurugram","Faridabad","Rewari","Panipat","Jaipur","Alwar","Kolkata","Howrah","Bardhaman","Durgapur","Asansol","Haldia"][i]+" Distributor",owner:"ASM-"+(i<6?"N01":"E01"),status:i%5===2?"Blocked":"Ready",payload:{km:[8,37,65,96,242,145,12,25,105,170,215,125][i],base:i<6?"Gurugram":"Kolkata",city:["Gurugram","Faridabad","Rewari","Panipat","Jaipur","Alwar","Kolkata","Howrah","Bardhaman","Durgapur","Asansol","Haldia"][i],days:5}})),
...Array.from({length:6},(_,i)=>({id:"T00"+(i+1),kind:"trainer",region:i<3?"North":"East",title:["Aarav Sharma","Neha Singh","Rahul Verma","Priya Das","Rohan Sen","Ananya Roy"][i],owner:"KTS",status:"Active",payload:{days:17,xp:0}})),
{id:"ISS-001",kind:"issue",region:"North",title:"DMS access unavailable",owner:"Client IT",status:"Open",payload:{priority:"High",due:"2027-06-05",rd:"RD-003"}},
{id:"TASK-001",kind:"task",region:"North",title:"Confirm seller availability",owner:"T001",status:"Pending",payload:{rd:"RD-001"}},
{id:"M-001",kind:"milestone",region:"All",title:"20% certified coverage",owner:"National Lead",status:"Scheduled",payload:{target:436}},
{id:"M-002",kind:"milestone",region:"All",title:"100% certified coverage",owner:"National Lead",status:"Scheduled",payload:{target:2177}},
{id:"KB-001",kind:"knowledge",region:"All",title:"RD readiness SOP",owner:"KTS",status:"Approved",payload:{notes:"Confirm DMS/SFA access, devices, connectivity, participants and location before travel."}},
{id:"CFG-001",kind:"setting",region:"All",title:"SETU rollout configuration",owner:"KTS",status:"Active",payload:{north:1070,east:1107,trainers:100,workdays:17,daysPerRD:5,radius:100}},
{id:"J-001",kind:"journey",region:"North",title:"RD-001 • initial assignment",owner:"T001",status:"Approved",payload:{rd:"RD-001",start:"2027-06-01",days:5,travelDays:0}},
{id:"TR-001",kind:"training",region:"North",title:"DMS/SFA session • RD-001",owner:"T001",status:"Draft",payload:{rd:"RD-001",modules:0,total:5,participants:0,signoff:false}},
{id:"UAT-001",kind:"uat",region:"All",title:"Verify DMS login and navigation",owner:"UAT",status:"Pending",payload:{expected:"Valid login opens dashboard"}}
];
const json=(v,s=200)=>new Response(JSON.stringify(v),{status:s,headers:{"content-type":"application/json","cache-control":"no-store"}});
const now=()=>new Date().toISOString();
async function seed(db){await db.batch(initial.map(r=>db.prepare("INSERT OR IGNORE INTO records(id,kind,region,title,owner,status,payload,updated_at) VALUES(?,?,?,?,?,?,?,?)").bind(r.id,r.kind,r.region,r.title,r.owner,r.status,JSON.stringify(r.payload),now())))}
const scoped=(role)=>["Regional Lead","Regional MIS","Deployment Trainer","Hypercare"].includes(role);
const writable=(role,kind)=>role==="KTS Admin"||({"National Lead":["journey","milestone","issue","task"],"Regional Lead":["journey","issue","task","expense"],"Deployment Trainer":["attendance","task","training","issue","expense"],"Regional MIS":["training","exception"],"National MIS":["training","exception"],"Hypercare":["call","issue","rd","task","training"],"UAT":["uat","issue"]}[role]||[]).includes(kind);
async function api(req,env,url){
const db=env.DB;if(!db)return json({error:"Database binding unavailable"},503);
const role=req.headers.get("x-demo-role")||"National Lead",region=req.headers.get("x-demo-region")||"North";
if(!roles[role]||!["North","East","All"].includes(region))return json({error:"Invalid demo scope"},400);
const visible=r=>(!scoped(role)||r.region===region||r.region==="All")&&(role!=="Deployment Trainer"||!["journey","training","attendance","task","expense"].includes(r.kind)||r.owner==="T001")&&(role!=="Client"||!["expense","invoice","user","setting","attendance","trainer","credential"].includes(r.kind));
if(url.pathname==="/api/data"&&req.method==="GET"){
await seed(db);const {results}=await db.prepare("SELECT * FROM records ORDER BY updated_at DESC").all();return json(results.filter(visible).map(r=>({...r,payload:JSON.parse(r.payload)})))}
if(url.pathname==="/api/audit"&&req.method==="GET"){if(role!=="KTS Admin")return json({error:"Forbidden"},403);return json((await db.prepare("SELECT * FROM audit ORDER BY created_at DESC LIMIT 100").all()).results)}
if(url.pathname==="/api/record"&&req.method==="POST"){
if(req.headers.get("origin")!==url.origin)return json({error:"Origin denied"},403);
const b=await req.json();if(!writable(role,b.kind)||!Object.values(kinds).includes(b.kind))return json({error:"Role cannot modify this record"},403);
if(!b.title||typeof b.title!=="string"||b.title.length>220||!["North","East","All"].includes(b.region)||!b.status)return json({error:"Missing required fields"},400);
if(scoped(role)&&b.region!==region)return json({error:"Outside region"},403);
const old=b.id?await db.prepare("SELECT * FROM records WHERE id=?").bind(b.id).first():null;
if(old&&(!visible(old)||old.kind!==b.kind||old.region!==b.region))return json({error:"Forbidden"},403);
if(old&&old.version!==b.version)return json({error:"Record changed. Refresh and retry."},409);
if(role==="Deployment Trainer"&&b.owner!=="T001")return json({error:"Trainer can only submit own records"},403);
if(b.kind==="training"){
const allowed=role==="Deployment Trainer"||role==="Hypercare"?["Draft","Submitted"]:["Returned","Validated","Certified"];
if(!allowed.includes(b.status)&&role!=="KTS Admin")return json({error:"Invalid training approval role"},403);
if(b.status==="Certified"){if(!old||old.status!=="Validated"||!JSON.parse(old.payload).signoff||JSON.parse(old.payload).modules<JSON.parse(old.payload).total)return json({error:"Validated modules and sign-off required"},400);const dup=await db.prepare("SELECT id FROM records WHERE kind='training' AND status='Certified' AND json_extract(payload,'$.rd')=? AND id<>?").bind(b.payload.rd,b.id).first();if(dup)return json({error:"RD already certified"},409)}
}
if(b.kind==="journey"&&b.status==="Approved"){let rd=await db.prepare("SELECT * FROM records WHERE kind='rd' AND id=?").bind(b.payload.rd||"").first();if(!rd||rd.status!=="Ready")return json({error:"RD must be ready"},400)}
const id=old?.id||crypto.randomUUID(),timestamp=now();const p=JSON.stringify(b.payload||{});const stmt=old?db.prepare("UPDATE records SET title=?,owner=?,status=?,payload=?,version=version+1,updated_at=? WHERE id=? AND version=?").bind(b.title,b.owner||"",b.status,p,timestamp,id,b.version):db.prepare("INSERT INTO records(id,kind,region,title,owner,status,payload,updated_at) VALUES(?,?,?,?,?,?,?,?)").bind(id,b.kind,b.region,b.title,b.owner||"",b.status,p,timestamp);
await db.batch([stmt,db.prepare("INSERT INTO audit VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),id,role,old?"UPDATE":"CREATE",JSON.stringify({before:old,after:b}),timestamp)]);return json({id,ok:true})}
return json({error:"Not found"},404)
}

export default{async fetch(req,env){const url=new URL(req.url);try{if(url.pathname.startsWith("/api/"))return await api(req,env,url);if(url.pathname!=="/")return new Response("Not found",{status:404});return new Response(page.replace("__ROLES__",JSON.stringify(roles)).replace("__KINDS__",JSON.stringify(kinds)),{headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}})}catch(e){return json({error:"Request failed: "+e.message},500)}}};
