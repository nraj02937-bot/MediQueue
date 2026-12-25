// Run with Node 24: node scripts/test-demo-isolation.mjs
// Exercises the actual route and SQL using a local SQLite-backed D1 test adapter.
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync,readdirSync,mkdtempSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
const sql=new DatabaseSync(":memory:");
sql.exec("PRAGMA foreign_keys=ON");
for(const file of readdirSync("drizzle").filter(f=>f.endsWith(".sql")).sort())sql.exec(readFileSync("drizzle/"+file,"utf8"));
const adapter={
 prepare(query){
  return {run:async()=>({meta:{changes:Number(sql.prepare(query).run().changes)}}),bind(...values){
   const st=sql.prepare(query);
   return {
    async first(){return st.get(...values)||null},
    async all(){return {results:st.all(...values)}},
    async run(){return {meta:{changes:Number(st.run(...values).changes)}}}
   };
  }};
 },
 async batch(stmts){
  sql.exec("BEGIN");try{const result=[];for(const s of stmts)result.push(await s.run());sql.exec("COMMIT");return result}catch(e){sql.exec("ROLLBACK");throw e}
 }
};
globalThis.mqTestEnv={DB:adapter};
const dir=mkdtempSync(join(tmpdir(),"mq-isolation-"));
const route=join(dir,"route.ts");
writeFileSync(route,readFileSync("app/api/clinic/route.ts","utf8").replace('import { env } from "cloudflare:workers";','const env = globalThis.mqTestEnv;'));
try{
 const {GET,POST}=await import(pathToFileURL(route).href);
 class Browser {
  cookies={};url="https://mediqueue.example.test/api/clinic";
  async call(action,fields={}){const headers={cookie:Object.entries(this.cookies).map(([k,v])=>k+"="+v).join("; "),origin:"https://mediqueue.example.test"};
   const r=action?await POST(new Request(this.url,{method:"POST",headers:{"Content-Type":"application/json",...headers},body:JSON.stringify({action,...fields})})):await GET(new Request(this.url,{headers}));
   for(const str of r.headers.getSetCookie()){const pair=str.split(";")[0];const [k,...arr]=pair.split("=");const v=arr.join("=");if(v)this.cookies[k]=v;else delete this.cookies[k]}
   return {status:r.status,...await r.json()};
  }
  async login(role){const res=await this.call("login",{email:role+"@mediqueue.demo",password:"Demo1234!"});assert.equal(res.status,200);}
  async logout(){assert.equal((await this.call("logout")).status,200);}
 }
 // Existing private data must not be returned by the new demo API.
 sql.exec("INSERT INTO users(id,name,email,hash,salt,role) VALUES('legacy','Legacy Private','private@example.com','x','x','patient')");
 const a=new Browser(),b=new Browser();
 assert.equal((await a.call()).doctors.length,3);
 await a.login("patient");const aData=await a.call();const aDoctor=aData.doctors.find(d=>d.specialty==="General Medicine");
 await b.login("patient");const bData=await b.call();const bDoctor=bData.doctors.find(d=>d.specialty==="General Medicine");
 assert.notEqual(a.cookies.mq_workspace,b.cookies.mq_workspace);
 assert.notEqual(aDoctor.id,bDoctor.id);
 assert.equal((await b.call("book",{doctorId:aDoctor.id,reason:"Cross-workspace attempt"})).status,409);
 assert.equal((await a.call("book",{doctorId:aDoctor.id,reason:"Demo checkup"})).status,200);
 assert.equal((await a.call("book",{doctorId:aDoctor.id,reason:"Duplicate"})).status,409);
 const aBooking=(await a.call()).bookings[0];
 assert.equal(aBooking.token,1);
 assert.equal((await b.call()).bookings.length,0);
 await a.logout();await a.login("doctor");assert.equal((await a.call()).bookings.length,1);
 await b.logout();await b.login("doctor");assert.equal((await b.call()).bookings.length,0);
 assert.equal((await b.call("complete",{id:aBooking.id,diagnosis:"Demo",prescription:"Demo"})).status,409);
 assert.equal((await a.call("next")).status,200);
 assert.equal((await a.call("complete",{id:aBooking.id,diagnosis:"Sample",prescription:"Not for medical use"})).status,200);
 await a.logout();await a.login("patient");assert.equal((await a.call()).bookings[0].status,"completed");assert.equal((await a.call()).bookings[0].prescription,"Not for medical use");
 await a.logout();await a.login("admin");const admin=await a.call();assert.equal(admin.bookings.length,1);assert.equal(admin.bookings[0].prescription,undefined);assert.equal(admin.patients.length,1);assert(!JSON.stringify(admin).includes("Legacy Private"));
 await b.logout();await b.login("admin");assert.equal((await b.call()).bookings.length,0);
 assert.equal((await b.call("availability",{id:aDoctor.id,available:false})).status,404);
 assert.equal((await a.call("availability",{id:aDoctor.id,available:false})).status,200);
 assert.equal((await b.call()).doctors.find(d=>d.id===bDoctor.id).available,1);
 assert.equal((await b.call("register",{name:"Demo",email:"real@gmail.com",password:"Example123!"})).status,400);
 console.log("PASS: legacy privacy, separate browser workspaces, role switching, duplicate prevention, cross-workspace rejection, FIFO consultation, prescription, admin isolation, fictional email restrictions");
}finally{rmSync(dir,{recursive:true,force:true});sql.close()}
