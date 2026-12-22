# Enroute Consultants · Accounts

Online accounting for Enroute Consultants: money in / money out, Bank Islami and cash-in-hand
balances, partner accounts (Arsal, Hamid, Sir Taufeeq), per-client deals (received, remaining,
spent), and reports (Profit & Loss, Balance Sheet, Cash Summary, Trial Balance, ledgers).

- **App**: React + Vite, hosted free on GitHub Pages (auto-deploys on every push to `main`).
- **Database & logins**: Supabase (free tier). Data is protected by row-level security
  (`supabase/schema.sql`); every change is recorded in an audit log.
- **No financial data lives in this repository.** Old Google Sheets data is imported once
  from `enroute-old-sheets-import.json` via *Settings → Import*.

## Roles
| Role | Can do |
|---|---|
| Admin | Everything, including approving users and settings |
| Accountant | Add / edit / delete entries, clients, accounts |
| Viewer | Read-only: dashboard, reports |
| Pending | Nothing until an admin approves |

The **first person to sign up becomes Admin**. Everyone else clicks *Request access* and waits for approval under *Users*.

## One-time setup
1. Supabase → new project → SQL Editor → paste `supabase/schema.sql` → Run.
2. Supabase → Project Settings → API → copy *Project URL* and *anon public key* into `src/config.js`.
3. Supabase → Authentication → URL Configuration → set Site URL to the GitHub Pages address.
4. Push to GitHub → repo Settings → Pages → Source: **GitHub Actions**.
5. Open the site, sign up (you become Admin), then Settings → Import old sheets data.

## Run locally
```
npm install
npm run dev
```
With `src/config.js` empty the app runs in demo mode (data stays in that browser only).

## Attendance
- Everyone checks in and out on the **Attendance** page. Times come from the server, not the phone or computer.
- Arriving after the start time (default 10:00, Pakistan time) marks the person late and records the fine automatically. Admins set the start time, grace, fine and days off under **Attendance → Rules & fine**.
- Everyone sees everyone's times. Fine amounts are visible to the person fined, admins and accountants.
- Admins create logins under **Users → Add team member**. Team members sign in with their name and cannot see the books.

Setup, in this order: run `supabase/attendance.sql` in the SQL editor, deploy `supabase/functions/team-accounts` as an Edge Function, then publish the site.

Checks: `npm run test:db` tests the database rules in a throwaway database. `npm run demo` opens the app without the live database.

## Students, slips and deleting
- The category is suggested from the description (`src/lib/categorize.js`). Salary is only chosen when the description says so.
- Every Money In has a printable receipt and every Money Out a payment slip, numbered automatically, two copies per A4 page.
- **Students & Clients** holds each student's details, stage, documents, follow-up notes and payments, with a printable profile.
- Accountants add and edit. Only admins delete, and the database enforces this. Deleted rows stay in `audit_log`.

Setup: run `supabase/students.sql` after `attendance.sql`, before publishing the site. `npm test` checks the category and amount-in-words rules.

## Commission and the student team login
- A student can have a commission and who it goes to. Paying it is a Money Out entry under Referral Commissions, linked to the student.
- Every entry has a code: RC (received), PV (paid out), TR (transfer).
- **Student team** logins see students and attendance only. They have no access to any table; the functions in `supabase/team.sql` send and accept only the listed student fields, never deals, payments or commission.

Setup: run `supabase/team.sql` after `students.sql`, before publishing the site.

Team members sign in with their email (or their name when no email was given). Admins create logins, change the email and set new passwords on the Users page. After changing `supabase/functions/team-accounts`, deploy it again.

## Android app
`android/` is a small app that opens the live site full screen, so publishing the website also updates the app. The team installs it from `/app.html`.
It only needs rebuilding to change its name, icon or address: raise `versionCode`, push a feature branch (GitHub builds it into the `android-build` branch), then
`git fetch origin android-build && git show FETCH_HEAD:unsigned.apk > /tmp/unsigned.apk && node android/sign.mjs /tmp/unsigned.apk public/enroute.apk`.
The signing key is in `private-data/android-signing`. It is not in this repository, so keep a backup: without it an updated app can't be installed over the old one.
