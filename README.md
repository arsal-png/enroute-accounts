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
