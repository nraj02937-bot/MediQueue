import { sqliteTable, text, integer, uniqueIndex } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
export const users=sqliteTable("users",{
 id:text("id").primaryKey(), name:text("name").notNull(), email:text("email").notNull().unique(), hash:text("hash").notNull(), salt:text("salt").notNull(), role:text("role").notNull()
});
export const doctors=sqliteTable("doctors",{
 id:text("id").primaryKey().references(()=>users.id), specialty:text("specialty").notNull(), hospital:text("hospital").notNull(), minutes:integer("minutes").notNull().default(10), available:integer("available").notNull().default(1)
});
export const bookings=sqliteTable("bookings",{
 id:text("id").primaryKey(), patientId:text("patient_id").notNull().references(()=>users.id), doctorId:text("doctor_id").notNull().references(()=>doctors.id), day:text("day").notNull(), token:integer("token").notNull(), status:text("status").notNull().default("waiting"), reason:text("reason").notNull(), created:integer("created").notNull(), started:integer("started"), finished:integer("finished"), diagnosis:text("diagnosis"), prescription:text("prescription"), advice:text("advice")
},t=>[uniqueIndex("unique_token").on(t.doctorId,t.day,t.token),uniqueIndex("one_live_patient").on(t.patientId,t.day).where(sql`status in ('waiting','active')`),uniqueIndex("one_active_doctor").on(t.doctorId,t.day).where(sql`status='active'`)]);
export const sessions=sqliteTable("sessions",{id:text("id").primaryKey(),userId:text("user_id").notNull().references(()=>users.id),expires:integer("expires").notNull()});
