# IPO Lens

Mobile-first web app for Indian IPO dates, subscription and grey market premium (GMP). The full spec is in `../PROJECT.md`.

## Try it without Atlas

```powershell
npm install
npm run dev:local
```

Open http://localhost:3000. This uses a temporary database that is erased when you stop it, plus live InvestorGain data and one invented DEMO IPO. Login codes appear in the terminal.

## Use MongoDB Atlas

1. In Atlas, create a free M0 cluster, a database user, and a Network Access entry for your current IP address.
2. Choose Connect > Drivers and copy the connection string.
3. Run `copy .env.example .env.local` and fill in `MONGODB_URI`. Login stays off until `BETTER_AUTH_SECRET` is set. Never share this file.
4. Run `npm run sync` to load the first data, then `npm run dev`.

If you see `querySrv ECONNREFUSED`, your network's DNS is blocking the lookup. Try another DNS server, or the older `mongodb://` string from Atlas.

## Commands

| Command | What it does |
|---|---|
| `npm run sync` | Fetches the feed once, now. Also clears a blocked state if the source responds |
| `npm run seed:demo` | Adds the DEMO IPO (`npm run seed:demo -- --remove` deletes it) |
| `npm run lint`, `npm run typecheck`, `npm test` | Checks |
| `npm run build`, then `npm run e2e` | Browser tests in Edge, on made-up data |

## How data updates

| Data | Source | Refresh |
|---|---|---|
| GMP, prices, dates, live subscription by category | InvestorGain feeds 331 and 333 | 15 minutes, 2 requests for all IPOs |
| Reservation, total applications, sellers, registrar, financials, KPIs | Chittorgarh IPO pages | 3 pages per 15 minutes; open IPOs rechecked after 3 hours, upcoming after 24 |

Opening a page triggers a refresh when one is due, shared by all visitors. `npm run sync` loads everything that is due in one go. With no visitors there are no updates, so GMP history has gaps. If the source returns 403, 429 or a CAPTCHA, automatic updates stop until `npm run sync` works.

## Limits and rules

- InvestorGain's feed is undocumented and could stop at any time. Its pages no longer show GMP; the app reads a hidden percentage and works out the rupee value. A real zero looks the same as "not quoted".
- Applications per category are not published. The app knows the total and the shares bid, and each NII bid has a minimum size, so it shows a range ("15–16%") or a lower limit ("3.1% or more"). See `src/lib/allotment.ts`.
- Application totals on Chittorgarh can be several hours old. The app shows their time and scales them by the newer subscription figures.
- SME chances cover individual investors only.
- Chittorgarh's terms bar public or commercial use of its content without written permission. Get that permission before a public launch.
- Not used: NSE (its terms ban scraping), Upstox (bans showing its market data to other users) and InvestorGain IPO pages (they ask for a bot check).
- SEBI's Nov and Dec 2026 advisories told registered firms and market participants to stop publishing GMP. Get legal advice, and check InvestorGain's terms, before opening the app to the public.
- In production, only `ALLOWED_EMAILS` can sign in (`*` = anyone), and `SMTP_URL` is required. The IPO pages themselves are visible to anyone with the address.

## Login and PANs

- Login needs `BETTER_AUTH_SECRET`, and saving PANs needs `PAN_KEY`. To email login codes, set `GMAIL_USER` and `GMAIL_APP_PASSWORD` (or `SMTP_URL` for another service). Otherwise codes appear in the terminal running `npm run dev`.
- `npm run check` tests the database and email settings without showing them.
- PANs are encrypted with AES-256-GCM before they reach the database. **Keep a safe copy of `PAN_KEY`. If it is lost or changed, saved PANs can never be read again.**
- There is no automatic allotment check. Users open the registrar's or BSE's page, copy the PAN, and save the result. Do not add anything that gets around a CAPTCHA.
- `logging.serverFunctions` must stay `false` in `next.config.ts`, or Next.js prints PANs in the development terminal.
- History starts from what users record. It can only include IPOs the app has saved.

## Admin, alerts and phone install

- `/admin` (emails in `ADMIN_EMAILS`) shows source health and failed login emails, refreshes a source, and corrects a GMP by hand. A correction stays until it is removed. The GMP trend keeps showing the feed's values.
- `/alerts` is worked out from saved data when a page opens. Nothing is sent to phones or by email yet.
- `/api/cron` lets a scheduler refresh data. It is off until `CRON_SECRET` is set.
- The app can be installed on a phone once it is online with `https`. See `DEPLOY.md`.
