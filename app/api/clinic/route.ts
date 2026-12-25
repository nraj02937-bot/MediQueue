import { env } from "cloudflare:workers";
const day = ()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const hex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,"0")).join("");
const hash=async (password:string,salt:string)=>hex(await crypto.subtle.deriveBits({name:"PBKDF2",salt:new TextEncoder().encode(salt),iterations:100000,hash:"SHA-256"},await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]),256));
const digest=async (s:string)=>hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));
const respond=(data:any,status=200,headers:Record<string,string>={})=>Response.json(data,{status,headers:{"Cache-Control":"no-store",...headers}});
const fail=(message:string,status=400)=>respond({error:message},status);
const today=()=>day();
const random=()=>crypto.randomUUID();
const clean=(v:any,max=300)=>typeof v==="string"?v.trim().slice(0,max):"";
const demo=[
 {id:"demo-patient",name:"Demo Patient",email:"patient@mediqueue.demo",role:"patient"},
 {id:"demo-doctor",name:"Dr. Aditi Sharma",email:"doctor@mediqueue.demo",role:"doctor",specialty:"General Medicine",hospital:"MediQueue Clinic",minutes:10},
 {id:"demo-doctor-2",name:"Dr. Rohan Verma",email:"rohan@mediqueue.demo",role:"doctor",specialty:"Dermatology",hospital:"MediQueue Clinic",minutes:15},
 {id:"demo-doctor-3",name:"Dr. Meera Singh",email:"meera@mediqueue.demo",role:"doctor",specialty:"Pediatrics",hospital:"MediQueue Clinic",minutes:12},
 {id:"demo-admin",name:"Clinic Admin",email:"admin@mediqueue.demo",role:"admin"}
];
let seeded=false;
async function seed(db:D1Database){
 if(seeded)return;
 if(await db.prepare("SELECT id FROM users WHERE id='demo-admin'").first()){seeded=true;return;}
 const p=await hash("Demo1234!","mediqueue-student-demo-v1");
 await db.batch(demo.flatMap(u=>[
  db.prepare("INSERT OR IGNORE INTO users(id,name,email,hash,salt,role) VALUES(?,?,?,?,?,?)").bind(u.id,u.name,u.email,p,"mediqueue-student-demo-v1",u.role),
  ...(u.role==="doctor"?[db.prepare("INSERT OR IGNORE INTO doctors(id,specialty,hospital,minutes,available) VALUES(?,?,?,?,1)").bind(u.id,u.specialty,u.hospital,u.minutes)]:[])
 ]));
 seeded=true;
}
async function session(req:Request,db:D1Database){
 const raw=req.headers.get("cookie")?.match(/(?:^|;\s*)mq_session=([^;]+)/)?.[1];if(!raw)return null;
 return db.prepare("SELECT u.id,u.name,u.email,u.role FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.id=? AND s.expires>?").bind(await digest(raw),Date.now()).first<any>();
}
async function signIn(db:D1Database,id:string){
 const token=random()+random();
 await db.prepare("INSERT INTO sessions(id,user_id,expires) VALUES(?,?,?)").bind(await digest(token),id,Date.now()+86400000).run();
 return respond({ok:true},200,{"Set-Cookie":`mq_session=${token}; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age=86400`});
}
async function doctors(db:D1Database){
 return (await db.prepare("SELECT d.*,u.name,u.email,(SELECT COUNT(*) FROM bookings b WHERE b.doctor_id=d.id AND b.day=? AND b.status IN ('waiting','active')) AS waiting FROM doctors d JOIN users u ON u.id=d.id ORDER BY u.name").bind(today()).all<any>()).results;
}
const joins="SELECT b.*,p.name AS patient_name,u.name AS doctor_name,d.specialty,d.hospital,d.minutes FROM bookings b JOIN users p ON p.id=b.patient_id JOIN users u ON u.id=b.doctor_id JOIN doctors d ON d.id=b.doctor_id";
export async function GET(req:Request){
 try{
 const db=env.DB;if(!db)return fail("Database binding is unavailable.",503);await seed(db);
 const user=await session(req,db);const ds=await doctors(db);
 if(!user)return respond({user:null,doctors:ds.map(({email,...d})=>d),bookings:[],day:today()});
 const q=user.role==="patient"?db.prepare(joins+" WHERE b.patient_id=? ORDER BY b.created DESC").bind(user.id):user.role==="doctor"?db.prepare(joins+" WHERE b.doctor_id=? ORDER BY b.day DESC,b.token").bind(user.id):db.prepare(joins+" WHERE b.day=? ORDER BY b.created DESC").bind(today());
 const bookings=(await q.all<any>()).results;
 if(user.role==="patient"){
 const queue=(await db.prepare("SELECT doctor_id,token,status FROM bookings WHERE day=? AND status IN ('waiting','active')").bind(today()).all<any>()).results;
 for(const b of bookings){b.ahead=b.status==="waiting"&&b.day===today()?queue.filter(x=>x.doctor_id===b.doctor_id&&x.token<b.token).length:0;b.wait=b.ahead*b.minutes;b.current=queue.find(x=>x.doctor_id===b.doctor_id&&x.status==="active")?.token??null;}
 }
 const patients=user.role==="admin"?(await db.prepare("SELECT id,name,email FROM users WHERE role='patient' ORDER BY name").all<any>()).results:[];
 return respond({user,doctors:ds.map(({email,...d})=>user.role==="admin"?{...d,email}:d),bookings,patients,day:today()});
 }catch(e){console.error("clinic GET",e);return fail("Clinic database is unavailable. Please try again.",503);}
}
export async function POST(req:Request){
 try{
 const db=env.DB;if(!db)return fail("Database binding is unavailable.",503);await seed(db);
 // Same-origin form requests only.
 const origin=req.headers.get("origin");if(origin&&origin!==new URL(req.url).origin)return fail("Invalid request origin.",403);
 const body=await req.json() as any;const action=body.action;
 if(action==="login"){
 const email=clean(body.email).toLowerCase(),password=clean(body.password,100);
 const u=await db.prepare("SELECT * FROM users WHERE email=?").bind(email).first<any>();
 if(!u||await hash(password,u.salt)!==u.hash)return fail("Incorrect email or password.",401);
 return signIn(db,u.id);
 }
 if(action==="register"){
 const name=clean(body.name,80),email=clean(body.email,120).toLowerCase(),password=clean(body.password,100);
 if(!name||!/^\S+@\S+\.\S+$/.test(email)||password.length<8)return fail("Enter a name, valid email and a password of at least 8 characters.");
 const id=random(),salt=random();
 try{await db.prepare("INSERT INTO users(id,name,email,hash,salt,role) VALUES(?,?,?,?,?,'patient')").bind(id,name,email,await hash(password,salt),salt).run();}catch{return fail("That email is already registered.",409);}
 return signIn(db,id);
 }
 if(action==="logout"){const raw=req.headers.get("cookie")?.match(/(?:^|;\s*)mq_session=([^;]+)/)?.[1];if(raw)await db.prepare("DELETE FROM sessions WHERE id=?").bind(await digest(raw)).run();return respond({ok:true},200,{"Set-Cookie":"mq_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict; Secure"});}
 const u=await session(req,db);if(!u)return fail("Please sign in first.",401);
 if(action==="book"&&u.role==="patient"){
 const doctor=clean(body.doctorId),reason=clean(body.reason,240);
 if(!doctor||!reason)return fail("Choose a doctor and enter a short demo reason.");
 try{
 const result=await db.prepare("INSERT INTO bookings(id,patient_id,doctor_id,day,token,status,reason,created) SELECT ?,?,?,?,COALESCE((SELECT MAX(token) FROM bookings WHERE doctor_id=? AND day=?),0)+1,'waiting',?,? WHERE EXISTS(SELECT 1 FROM doctors WHERE id=? AND available=1)").bind(random(),u.id,doctor,today(),doctor,today(),reason,Date.now(),doctor).run();
 if(!result.meta.changes)return fail("This doctor is unavailable.",409);
 }catch{return fail("You already have an active token today, or another booking occurred. Refresh and try again.",409);}
 return respond({ok:true});
 }
 if(action==="cancel"&&u.role==="patient"){
 const res=await db.prepare("UPDATE bookings SET status='cancelled',finished=? WHERE id=? AND patient_id=? AND status='waiting'").bind(Date.now(),clean(body.id),u.id).run();return res.meta.changes?respond({ok:true}):fail("Only waiting tokens can be cancelled.",409);
 }
 if(action==="next"&&u.role==="doctor"){
 try {const res=await db.prepare("UPDATE bookings SET status='active',started=? WHERE id=(SELECT id FROM bookings WHERE doctor_id=? AND day=? AND status='waiting' ORDER BY token LIMIT 1) AND NOT EXISTS(SELECT 1 FROM bookings WHERE doctor_id=? AND day=? AND status='active')").bind(Date.now(),u.id,today(),u.id,today()).run();return res.meta.changes?respond({ok:true}):fail("No waiting patient, or a consultation is already active.",409);}catch{return fail("A consultation is already active.",409);}
 }
 if(action==="complete"&&u.role==="doctor"){
 const diagnosis=clean(body.diagnosis,500),prescription=clean(body.prescription,1800),advice=clean(body.advice,600);if(!diagnosis||!prescription)return fail("Enter a demo diagnosis and prescription.");
 const res=await db.prepare("UPDATE bookings SET diagnosis=?,prescription=?,advice=?,status='completed',finished=? WHERE id=? AND doctor_id=? AND status='active'").bind(diagnosis,prescription,advice,Date.now(),clean(body.id),u.id).run();return res.meta.changes?respond({ok:true}):fail("No active consultation found.",409);
 }
 if(action==="availability"&&(u.role==="admin"||u.role==="doctor")){
 const id=u.role==="doctor"?u.id:clean(body.id);
 const res=await db.prepare("UPDATE doctors SET available=? WHERE id=?").bind(body.available?1:0,id).run();return res.meta.changes?respond({ok:true}):fail("Doctor not found.",404);
 }
 if(action==="addDoctor"&&u.role==="admin"){
 const name=clean(body.name,80),email=clean(body.email,120).toLowerCase(),password=clean(body.password,100),specialty=clean(body.specialty,100),hospital=clean(body.hospital,100),minutes=Number(body.minutes);
 if(!name||!/^\S+@\S+\.\S+$/.test(email)||password.length<8||!specialty||!hospital||!Number.isInteger(minutes)||minutes<5||minutes>60)return fail("Provide all fields, a valid email, password (8+ chars) and 5–60 minutes.");
 const id=random(),salt=random();try{await db.batch([db.prepare("INSERT INTO users(id,name,email,hash,salt,role) VALUES(?,?,?,?,?,'doctor')").bind(id,name,email,await hash(password,salt),salt),db.prepare("INSERT INTO doctors(id,specialty,hospital,minutes,available) VALUES(?,?,?,?,1)").bind(id,specialty,hospital,minutes)]);}catch{return fail("Email already exists.",409);}return respond({ok:true});
 }
 return fail("Action not allowed.",403);
 }catch(e){console.error("clinic POST",e);return fail("Unable to process the request. Please try again.",503);}
}
