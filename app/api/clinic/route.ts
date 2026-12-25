import { env } from "cloudflare:workers";
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const hex=(b:ArrayBuffer|Uint8Array)=>Array.from(b instanceof Uint8Array?b:new Uint8Array(b)).map(x=>x.toString(16).padStart(2,"0")).join("");
const hash=async (password:string,salt:string)=>hex(await crypto.subtle.deriveBits({name:"PBKDF2",salt:new TextEncoder().encode(salt),iterations:100000,hash:"SHA-256"},await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]),256));
const digest=async (s:string)=>hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));
const respond=(data:any,status=200,cookies:string[]=[])=>{const headers=new Headers({"Cache-Control":"no-store","Content-Type":"application/json"});for(const cookie of cookies)headers.append("Set-Cookie",cookie);return new Response(JSON.stringify(data),{status,headers});};
const fail=(message:string,status=400)=>respond({error:message},status);
const random=()=>crypto.randomUUID();
const workspaceToken=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const clean=(v:any,max=300)=>typeof v==="string"?v.trim().slice(0,max):"";
const DAY=86400000,WORKSPACE_TTL=7*DAY;
const demoPassword="Demo1234!";
const demo=[
 {id:"demo-patient",name:"Demo Patient",email:"patient@mediqueue.demo",role:"patient"},
 {id:"demo-doctor",name:"Dr. Aditi Sharma",email:"doctor@mediqueue.demo",role:"doctor",specialty:"General Medicine",hospital:"MediQueue Clinic",minutes:10},
 {id:"demo-doctor-2",name:"Dr. Rohan Verma",email:"rohan@mediqueue.demo",role:"doctor",specialty:"Dermatology",hospital:"MediQueue Clinic",minutes:15},
 {id:"demo-doctor-3",name:"Dr. Meera Singh",email:"meera@mediqueue.demo",role:"doctor",specialty:"Pediatrics",hospital:"MediQueue Clinic",minutes:12},
 {id:"demo-admin",name:"Clinic Admin",email:"admin@mediqueue.demo",role:"admin"}
];
function cookie(req:Request,name:string){return req.headers.get("cookie")?.split(";").map(s=>s.trim()).find(s=>s.startsWith(name+"="))?.slice(name.length+1)||"";}
const secureCookie=(name:string,value:string,maxAge:number)=>`${name}=${value}; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age=${maxAge}`;
type Workspace={scope:string,token:string,expires:number};
async function currentWorkspace(req:Request,db:D1Database):Promise<Workspace|null>{
 const token=cookie(req,"mq_workspace");if(!/^[0-9a-f]{64}$/.test(token))return null;
 const scope=await digest(token);const w=await db.prepare("SELECT expires FROM demo_workspaces WHERE id=? AND expires>?").bind(scope,Date.now()).first<{expires:number}>();
 return w?{scope,token,expires:w.expires}:null;
}
async function newWorkspace(db:D1Database):Promise<Workspace>{
 const token=workspaceToken(),scope=await digest(token),expires=Date.now()+WORKSPACE_TTL;
 // Bounded retention cleanup. No private legacy tables are read or changed.
 await db.prepare("DELETE FROM demo_workspaces WHERE id IN (SELECT id FROM demo_workspaces WHERE expires<? LIMIT 25)").bind(Date.now()).run();
 const salt=random(),p=await hash(demoPassword,salt);
 await db.batch([db.prepare("INSERT INTO demo_workspaces(id,expires) VALUES(?,?)").bind(scope,expires),...demo.flatMap(u=>{
  const id=scope+":"+u.id;return [
   db.prepare("INSERT INTO demo_users(id,scope,name,email,hash,salt,role) VALUES(?,?,?,?,?,?,?)").bind(id,scope,u.name,u.email,p,salt,u.role),
   ...(u.role==="doctor"?[db.prepare("INSERT INTO demo_doctors(id,scope,specialty,hospital,minutes,available) VALUES(?,?,?,?,?,1)").bind(id,scope,u.specialty,u.hospital,u.minutes)]:[])
  ];
 })]);
 return {scope,token,expires};
}
async function session(req:Request,db:D1Database,w:Workspace){
 const raw=cookie(req,"mq_session");if(!/^[a-f0-9-]{72}$/.test(raw))return null;
 return db.prepare("SELECT u.id,u.name,u.email,u.role FROM demo_users u JOIN demo_sessions s ON s.user_id=u.id AND s.scope=u.scope WHERE s.id=? AND s.scope=? AND u.scope=? AND s.expires>?").bind(await digest(raw),w.scope,w.scope,Date.now()).first<any>();
}
async function signIn(db:D1Database,w:Workspace,id:string){
 const token=random()+random();const expires=Math.min(Date.now()+DAY,w.expires);
 await db.prepare("INSERT INTO demo_sessions(id,scope,user_id,expires) VALUES(?,?,?,?)").bind(await digest(token),w.scope,id,expires).run();
 return respond({ok:true},200,[secureCookie("mq_workspace",w.token,Math.max(1,Math.floor((w.expires-Date.now())/1000))),secureCookie("mq_session",token,Math.max(1,Math.floor((expires-Date.now())/1000)))]);
}
async function doctors(db:D1Database,scope:string){
 return (await db.prepare("SELECT d.id,d.specialty,d.hospital,d.minutes,d.available,u.name,u.email,(SELECT COUNT(*) FROM demo_bookings b WHERE b.scope=d.scope AND b.doctor_id=d.id AND b.day=? AND b.status IN ('waiting','active')) AS waiting FROM demo_doctors d JOIN demo_users u ON u.id=d.id AND u.scope=d.scope WHERE d.scope=? ORDER BY u.name").bind(today(),scope).all<any>()).results;
}
const publicDoctors=()=>demo.filter(u=>u.role==="doctor").map(({id,name,specialty,hospital,minutes})=>({id,name,specialty,hospital,minutes,available:1,waiting:0}));
const joins="SELECT b.id,b.patient_id,b.doctor_id,b.day,b.token,b.status,b.reason,b.created,b.started,b.finished,b.diagnosis,b.prescription,b.advice,p.name AS patient_name,u.name AS doctor_name,d.specialty,d.hospital,d.minutes FROM demo_bookings b JOIN demo_users p ON p.id=b.patient_id AND p.scope=b.scope JOIN demo_users u ON u.id=b.doctor_id AND u.scope=b.scope JOIN demo_doctors d ON d.id=b.doctor_id AND d.scope=b.scope";
const fictionalEmail=(email:string)=>/^[a-z0-9._+-]+@(mediqueue\.demo|example\.test)$/.test(email);
export async function GET(req:Request){
 try{
 const db=env.DB;if(!db)return fail("Database binding is unavailable.",503);
 const w=await currentWorkspace(req,db);if(!w)return respond({user:null,doctors:publicDoctors(),bookings:[],day:today()});
 const user=await session(req,db,w);const ds=await doctors(db,w.scope);
 if(!user)return respond({user:null,doctors:ds.map(({email,...d})=>d),bookings:[],day:today()});
 const q=user.role==="patient"?db.prepare(joins+" WHERE b.scope=? AND b.patient_id=? ORDER BY b.created DESC").bind(w.scope,user.id):user.role==="doctor"?db.prepare(joins+" WHERE b.scope=? AND b.doctor_id=? ORDER BY b.day DESC,b.token").bind(w.scope,user.id):db.prepare(joins+" WHERE b.scope=? AND b.day=? ORDER BY b.created DESC").bind(w.scope,today());
 const bookings=(await q.all<any>()).results;
 if(user.role==="patient"){
 const queue=(await db.prepare("SELECT doctor_id,token,status FROM demo_bookings WHERE scope=? AND day=? AND status IN ('waiting','active')").bind(w.scope,today()).all<any>()).results;
 for(const b of bookings){b.ahead=b.status==="waiting"&&b.day===today()?queue.filter(x=>x.doctor_id===b.doctor_id&&x.token<b.token).length:0;b.wait=b.ahead*b.minutes;b.current=queue.find(x=>x.doctor_id===b.doctor_id&&x.status==="active")?.token??null;}
 }
 // Admin summary does not need clinical notes or prescriptions.
 if(user.role==="admin")for(const b of bookings){delete b.diagnosis;delete b.prescription;delete b.advice;delete b.reason;}
 const patients=user.role==="admin"?(await db.prepare("SELECT id,name,email FROM demo_users WHERE scope=? AND role='patient' ORDER BY name").bind(w.scope).all<any>()).results:[];
 return respond({user,doctors:ds.map(({email,...d})=>user.role==="admin"?{...d,email}:d),bookings,patients,day:today()});
 }catch(e){console.error("clinic GET",e);return fail("Clinic database is unavailable. Please try again.",503);}
}
export async function POST(req:Request){
 try{
 const db=env.DB;if(!db)return fail("Database binding is unavailable.",503);
 const origin=req.headers.get("origin");if(origin&&origin!==new URL(req.url).origin)return fail("Invalid request origin.",403);
 if(Number(req.headers.get("content-length")||0)>12000)return fail("Request too large.",413);
 const body=await req.json() as any;const action=body.action;
 let w=await currentWorkspace(req,db);
 if(action==="login"){
 const email=clean(body.email).toLowerCase(),password=clean(body.password,100);
 if(!w){if(!demo.some(d=>d.email===email)||password!==demoPassword)return fail("Incorrect email or password. Try a demo account.",401);w=await newWorkspace(db);}
 const u=await db.prepare("SELECT * FROM demo_users WHERE scope=? AND email=?").bind(w.scope,email).first<any>();
 if(!u||await hash(password,u.salt)!==u.hash)return fail("Incorrect email or password.",401);
 return signIn(db,w,u.id);
 }
 if(action==="register"){
 const name=clean(body.name,80),email=clean(body.email,120).toLowerCase(),password=clean(body.password,100);
 if(!name||!fictionalEmail(email)||password.length<8)return fail("Use a fictional name, an @example.test or @mediqueue.demo email, and a password of at least 8 characters.");
 if(demo.some(d=>d.email===email))return fail("Use a new fictional email.",409);
 if(!w)w=await newWorkspace(db);
 const id=random(),salt=random();
 try{await db.prepare("INSERT INTO demo_users(id,scope,name,email,hash,salt,role) VALUES(?,?,?,?,?,?,'patient')").bind(id,w.scope,name,email,await hash(password,salt),salt).run();}catch{return fail("That email is already registered in this workspace.",409);}
 return signIn(db,w,id);
 }
 if(action==="logout"){
 const raw=cookie(req,"mq_session");if(raw&&w)await db.prepare("DELETE FROM demo_sessions WHERE id=? AND scope=?").bind(await digest(raw),w.scope).run();
 return respond({ok:true},200,[secureCookie("mq_session","",0)]);
 }
 if(!w)return fail("Start a demo in this browser first.",401);
 const u=await session(req,db,w);if(!u)return fail("Please sign in first.",401);
 const scope=w.scope;
 if(action==="book"&&u.role==="patient"){
 const doctor=clean(body.doctorId),reason=clean(body.reason,240);
 if(!doctor||!reason)return fail("Choose a doctor and enter a short demo reason.");
 try{
 const result=await db.prepare("INSERT INTO demo_bookings(id,scope,patient_id,doctor_id,day,token,status,reason,created) SELECT ?,?,?,?,?,COALESCE((SELECT MAX(token) FROM demo_bookings WHERE scope=? AND doctor_id=? AND day=?),0)+1,'waiting',?,? WHERE EXISTS(SELECT 1 FROM demo_doctors WHERE scope=? AND id=? AND available=1)").bind(random(),scope,u.id,doctor,today(),scope,doctor,today(),reason,Date.now(),scope,doctor).run();
 if(!result.meta.changes)return fail("This doctor is unavailable in this workspace.",409);
 }catch{return fail("You already have an active token today, or another booking occurred. Refresh and try again.",409);}
 return respond({ok:true});
 }
 if(action==="cancel"&&u.role==="patient"){
 const res=await db.prepare("UPDATE demo_bookings SET status='cancelled',finished=? WHERE scope=? AND id=? AND patient_id=? AND status='waiting'").bind(Date.now(),scope,clean(body.id),u.id).run();return res.meta.changes?respond({ok:true}):fail("Only waiting tokens can be cancelled.",409);
 }
 if(action==="next"&&u.role==="doctor"){
 try {const res=await db.prepare("UPDATE demo_bookings SET status='active',started=? WHERE scope=? AND id=(SELECT id FROM demo_bookings WHERE scope=? AND doctor_id=? AND day=? AND status='waiting' ORDER BY token LIMIT 1) AND NOT EXISTS(SELECT 1 FROM demo_bookings WHERE scope=? AND doctor_id=? AND day=? AND status='active')").bind(Date.now(),scope,scope,u.id,today(),scope,u.id,today()).run();return res.meta.changes?respond({ok:true}):fail("No waiting patient, or a consultation is already active.",409);}catch{return fail("A consultation is already active.",409);}
 }
 if(action==="complete"&&u.role==="doctor"){
 const diagnosis=clean(body.diagnosis,500),prescription=clean(body.prescription,1800),advice=clean(body.advice,600);if(!diagnosis||!prescription)return fail("Enter a demo diagnosis and prescription.");
 const res=await db.prepare("UPDATE demo_bookings SET diagnosis=?,prescription=?,advice=?,status='completed',finished=? WHERE scope=? AND id=? AND doctor_id=? AND status='active'").bind(diagnosis,prescription,advice,Date.now(),scope,clean(body.id),u.id).run();return res.meta.changes?respond({ok:true}):fail("No active consultation found.",409);
 }
 if(action==="availability"&&(u.role==="admin"||u.role==="doctor")){
 const id=u.role==="doctor"?u.id:clean(body.id);
 const res=await db.prepare("UPDATE demo_doctors SET available=? WHERE scope=? AND id=?").bind(body.available?1:0,scope,id).run();return res.meta.changes?respond({ok:true}):fail("Doctor not found.",404);
 }
 if(action==="addDoctor"&&u.role==="admin"){
 const name=clean(body.name,80),email=clean(body.email,120).toLowerCase(),password=clean(body.password,100),specialty=clean(body.specialty,100),hospital=clean(body.hospital,100),minutes=Number(body.minutes);
 if(!name||!fictionalEmail(email)||password.length<8||!specialty||!hospital||!Number.isInteger(minutes)||minutes<5||minutes>60)return fail("Provide fictional details, an @example.test or @mediqueue.demo email, password (8+ chars) and 5–60 minutes.");
 const id=random(),salt=random();try{await db.batch([db.prepare("INSERT INTO demo_users(id,scope,name,email,hash,salt,role) VALUES(?,?,?,?,?,?,'doctor')").bind(id,scope,name,email,await hash(password,salt),salt),db.prepare("INSERT INTO demo_doctors(id,scope,specialty,hospital,minutes,available) VALUES(?,?,?,?,?,1)").bind(id,scope,specialty,hospital,minutes)]);}catch{return fail("Email already exists.",409);}return respond({ok:true});
 }
 return fail("Action not allowed.",403);
 }catch(e){console.error("clinic POST",e);return fail("Unable to process the request. Please try again.",503);}
}
