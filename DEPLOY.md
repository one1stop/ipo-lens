# Putting IPO Lens online

Phones can only install the app from an `https` address, so this is needed before using it as a phone app.

## Before you start

1. **Set up email.** Online, login codes are never printed, so nobody can sign in without `GMAIL_USER` and `GMAIL_APP_PASSWORD` (or `SMTP_URL`). `npm run check` tests them.
2. **Keep it private.** Chittorgarh's terms bar public or commercial use without written permission, and SEBI has acted against showing GMP. Get permission and legal advice before a public launch. The IPO pages themselves need no login, so anyone with the address can see them. Pages ask search engines not to list them.
3. **Back up `PAN_KEY`.** Use the same key online as on your computer, or PANs you saved will be unreadable.

## Choose a host

| | Small server with a fixed IP | Vercel free plan |
|---|---|---|
| Atlas access | Allow only the server's IP | Its IPs change, so Atlas must allow `0.0.0.0/0` |
| Refresh when nobody visits | Any schedule | Check the current limits; free schedules have been once a day |
| Cost | Usually a small monthly fee | Free for personal use |

The server is safer for saved PANs. If you use `0.0.0.0/0`, give the database user a long random password and access to this database only.

InvestorGain or Chittorgarh may refuse requests from data centres. If so, the app shows "blocked" and stops. Do not work around it.

## Settings

Set everything from `.env.example`, with these differences:

- `BETTER_AUTH_URL`: the full `https://` address.
- `BETTER_AUTH_SECRET`: a new value, not the one from your computer.
- `ALLOWED_EMAILS`: required. `*` lets anyone sign in. When it is empty online, nobody can.
- `CRON_SECRET`: a new random value, if you use a schedule.

Then run `npm ci`, `npm run build` and `npm start`, behind a web server that provides `https`.

## Schedule

Call this every 15 minutes. It refreshes only what is due.

```
curl -fsS -H "Authorization: Bearer YOUR_CRON_SECRET" https://YOUR_ADDRESS/api/cron
```

## Security review, 23 Dec 2026

Checked by the developer (Claude), not by an outside auditor.

- PANs: encrypted with AES-256-GCM, tied to their owner, masked on screen, and tested to be absent from logs, pages and exports.
- Access: every account and admin action checks the login on the server. Tests confirm that users cannot reach each other's records.
- Browser: a strict Content Security Policy allows only our own scripts. Framing is blocked.
- Login: hashed codes that expire in 5 minutes, 3 attempts, rate limits, and an allow list (off when `ALLOWED_EMAILS` is `*`).
- Dependencies: `npm audit` found no known problems.
- Known limits: anyone with `.env.local` can read every PAN. There is no second login factor. Changing `PAN_KEY` while keeping PANs is not supported.
