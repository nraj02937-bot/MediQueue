# MediQueue — Online Clinic Token Booking & Queue Management System

A college minor-project prototype, not production medical software. Use only fictional data. 
The project is a React (Vinext/Next-compatible) web frontend with TypeScript server API and Cloudflare D1 (SQLite-compatible) database. It is built for a Cloudflare Worker deployment rather than a separate Express server.

## Live Demo

[**Open MediQueue — Live Website**](https://mediqueue-clinic-demo.biglatte512.chatgpt.site)

The working application is privately hosted and requires authorized ChatGPT sign-in. Use the demo accounts below with fictional data only.

## Demo accounts

All demo accounts use password **Demo1234!**. The hosted site is private. Do not make the demo public or use real medical information.

| Role | Email |
| --- | --- |
| Patient | patient@mediqueue.demo |
| Doctor (general medicine) | doctor@mediqueue.demo |
| Doctor (dermatology) | rohan@mediqueue.demo |
| Doctor (pediatrics) | meera@mediqueue.demo |
| Admin | admin@mediqueue.demo |

## Run the project locally
Requirements: Node.js 22.13+ (Node 24 recommended), npm, internet for npm packages. From the project folder:
```sh
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_woozy_ezekiel_stane.sql
npm run start
```
Use the local URL printed by Wrangler (usually http://127.0.0.1:8787). Apply the SQL migration only once for each local DB. Local database is separate from hosted database. Browser cookies are Secure; localhost/127.0.0.1 are generally treated as trustworthy origins. For GitHub, initialize a new repository or add these source files to an existing repository; do not commit node_modules, local DB, secrets or build artifacts. No GitHub account is linked here.

## Demonstration sequence
1. Sign in as patient, select Dr. Aditi Sharma, enter a fictional reason and book a token.
2. In a second browser profile, sign in as doctor and click Call next patient.
3. Return to patient; queue status refreshes automatically every 5 seconds.
4. Doctor enters fictional consultation details and completes consultation.
5. Patient opens Prescriptions, selects the completed token, then prints.
6. Admin can see today's appointment counts, patient accounts, doctor availability, and add doctors.

## Implementation
- `app/page.tsx`: responsive patient, doctor and admin views, authentication, booking, search, queue polling, prescription printing.
- `app/api/clinic/route.ts`: server-side role checks, salted PBKDF2 password hashing, opaque hashed sessions, booking and consultation logic.
- `db/schema.ts` and `drizzle/`: SQLite schema and versioned migration.
- `app/globals.css`: responsive teal/blue design and print layout.
- `worker/index.ts`: hosted Worker entrypoint.

Tokens increment per doctor per India calendar day, with FIFO consultation order. Database partial unique indexes prevent more than one active consultation per doctor per day and more than one live booking per patient per day. The estimated wait is patients ahead × average consultation time; actual times vary. This is token-based queue booking, not time-slot appointment scheduling.

## Limitations
Demo credentials are intentionally known and must never be used for real care. This prototype has role checks and password hashing but does not include production privacy/compliance audit, MFA, password recovery, rate limiting, notification delivery, emergency triage or medical decision support. Shared demo accounts can see each other's demo records. Queue updates use polling, not WebSockets. Overnight appointments are not automatically rolled over.
