# MediQueue — Online Clinic Token Booking & Queue Management System

A college minor-project prototype, not production medical software. Use only fictional data. 
The project is a React (Vinext/Next-compatible) web frontend with TypeScript server API and Cloudflare D1 (SQLite-compatible) database. It is built for a Cloudflare Worker deployment rather than a separate Express server.

## Live Demo

[**Open MediQueue — Live Website**](https://mediqueue-clinic-demo.biglatte512.chatgpt.site)

The public educational demo uses a separate database workspace per browser. It contains only fictional records; never enter real medical or personal information. Log out and switch roles in the same browser so that the same queue is available. Workspaces expire after seven days.

## Screenshots

Actual public demo screens captured on 25 December 2026 using a fictional appointment.

| Patient | Doctor | Admin |
| --- | --- | --- |
| ![Token booked](docs/screenshots/MediQueue_03_Patient_Token.jpg) | ![Doctor waiting queue](docs/screenshots/MediQueue_04_Doctor_Queue.jpg) | ![Clinic overview](docs/screenshots/MediQueue_07_Admin_Dashboard.jpg) |

[Homepage](docs/screenshots/MediQueue_01_Home.jpg) · [Doctor search](docs/screenshots/MediQueue_02_Find_Doctor.jpg) · [Consultation form](docs/screenshots/MediQueue_05_Consultation.jpg) · [Prescription](docs/screenshots/MediQueue_06_Prescription.jpg)

### Scan the live demo

[![Scan QR code to open MediQueue live demo](docs/MediQueue_Live_Demo_QR.png)](https://mediqueue-clinic-demo.biglatte512.chatgpt.site)

## Verification

- Live public browser check (25 December 2026): landing page, patient token T-001, doctor queue, call-next, completed consultation, patient prescription display and admin totals all verified using fictional data in one browser.
- Automated Node 24 / SQLite-backed API test: PASS (legacy privacy, separate browser workspaces, role switching, duplicate prevention, cross-workspace rejection, FIFO consultation, prescription, admin isolation and fictional email restrictions).
- The print control was visible; physical printing and independent phone testing were not part of this final check. This is an educational prototype, not production medical software.

## Demo accounts

All demo accounts use password **Demo1234!**. The known passwords are intentionally for isolated demo accounts only. Do not enter real medical or personal information. Register fictional accounts using @example.test or @mediqueue.demo.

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
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_serious_chat.sql
npm run start
```
Use the local URL printed by Wrangler (usually http://127.0.0.1:8787). Apply both migrations only once for each local DB, in filename order. Run the second migration using the same command with its filename. Local database is separate from hosted database. Browser cookies are Secure; localhost/127.0.0.1 are generally treated as trustworthy origins. For GitHub, initialize a new repository or add these source files to an existing repository; do not commit node_modules, local DB, secrets or build artifacts. 

## Demonstration sequence
1. Sign in as patient, select Dr. Aditi Sharma, enter a fictional reason and book a token.
2. In the same browser, log out and sign in as doctor and click Call next patient.
3. Log out and return to patient in the same browser; queue status refreshes automatically every 5 seconds.
4. Switch back to the doctor in the same browser, enter fictional consultation details and complete consultation.
5. Switch back to patient and open Prescriptions, selects the completed token, then prints.
6. Admin can see today's appointment counts, patient accounts, doctor availability, and add doctors.

## Test browser isolation

Run `node scripts/test-demo-isolation.mjs` with Node.js 24. It tests separate workspaces, cross-workspace access rejection, booking, consultation, prescription, and admin isolation against the SQLite migration.

## Implementation
- `app/page.tsx`: responsive patient, doctor and admin views, authentication, booking, search, queue polling, prescription printing.
- `app/api/clinic/route.ts`: server-side role checks, salted PBKDF2 password hashing, opaque hashed sessions, booking and consultation logic.
- `db/schema.ts` and `drizzle/`: SQLite schema and versioned migration.
- `app/globals.css`: responsive teal/blue design and print layout.
- `worker/index.ts`: hosted Worker entrypoint.

Tokens increment per doctor per India calendar day, with FIFO consultation order. Database partial unique indexes prevent more than one active consultation per doctor per day and more than one live booking per patient per day. The estimated wait is patients ahead × average consultation time; actual times vary. This is token-based queue booking, not time-slot appointment scheduling.

## Limitations
Demo credentials are intentionally known and must never be used for real care. This prototype has role checks and password hashing but does not include production privacy/compliance audit, MFA, password recovery, rate limiting, notification delivery, emergency triage or medical decision support. Demo records are isolated per browser workspace using a random HttpOnly cookie, scoped sessions and database queries. Expired workspaces are cleaned up in bounded batches when a new workspace is created. Legacy private-demo records are not exposed or deleted. No cross-browser workspace sharing is provided. Queue updates use polling, not WebSockets. Overnight appointments are not automatically rolled over.
