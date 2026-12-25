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

// Public educational demo: separate, expiring workspace for each browser.
// Legacy private-demo tables above remain untouched.
export const demoWorkspaces=sqliteTable("demo_workspaces",{
 id:text("id").primaryKey(), expires:integer("expires").notNull()
});
export const demoUsers=sqliteTable("demo_users",{
 id:text("id").primaryKey(), scope:text("scope").notNull().references(()=>demoWorkspaces.id,{onDelete:"cascade"}),name:text("name").notNull(),email:text("email").notNull(),hash:text("hash").notNull(),salt:text("salt").notNull(),role:text("role").notNull()
},t=>[uniqueIndex("demo_email_scope").on(t.scope,t.email)]);
export const demoDoctors=sqliteTable("demo_doctors",{
 id:text("id").primaryKey().references(()=>demoUsers.id,{onDelete:"cascade"}),scope:text("scope").notNull().references(()=>demoWorkspaces.id,{onDelete:"cascade"}),specialty:text("specialty").notNull(),hospital:text("hospital").notNull(),minutes:integer("minutes").notNull().default(10),available:integer("available").notNull().default(1)
});
export const demoBookings=sqliteTable("demo_bookings",{
 id:text("id").primaryKey(),scope:text("scope").notNull().references(()=>demoWorkspaces.id,{onDelete:"cascade"}),patientId:text("patient_id").notNull().references(()=>demoUsers.id,{onDelete:"cascade"}),doctorId:text("doctor_id").notNull().references(()=>demoDoctors.id,{onDelete:"cascade"}),day:text("day").notNull(),token:integer("token").notNull(),status:text("status").notNull().default("waiting"),reason:text("reason").notNull(),created:integer("created").notNull(),started:integer("started"),finished:integer("finished"),diagnosis:text("diagnosis"),prescription:text("prescription"),advice:text("advice")
},t=>[uniqueIndex("demo_unique_token").on(t.scope,t.doctorId,t.day,t.token),uniqueIndex("demo_one_live_patient").on(t.scope,t.patientId,t.day).where(sql`status in ('waiting','active')`),uniqueIndex("demo_one_active_doctor").on(t.scope,t.doctorId,t.day).where(sql`status='active'`)]);
export const demoSessions=sqliteTable("demo_sessions",{
 id:text("id").primaryKey(),scope:text("scope").notNull().references(()=>demoWorkspaces.id,{onDelete:"cascade"}),userId:text("user_id").notNull().references(()=>demoUsers.id,{onDelete:"cascade"}),expires:integer("expires").notNull()
});
