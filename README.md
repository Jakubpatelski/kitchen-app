# 🧽 Kitchen app

> 🚧 **Work in progress.** This app is still being built. Features and design may change. See the [to-do list](TODO.md) for what's done and what's next.

![Cleaning schedule](docs/screenshots/schedule.jpg)

A small web app for a shared dorm kitchen:

- **Login**: email + password. New people need the **kitchen code** to join, so randoms with the link see nothing.
- **Schedule**: 12-week periods in Danish (ISO) week numbers. Every week is a poster: grey when nobody has it, in colour once someone does. Tap *Take week* and your name goes on it; *Mark as done* when you've cleaned. A short checklist and an optional photo when it's done. Swap weeks with someone, add yours to your calendar, and see whose turn it is under *All*. Admins can post a reminder to Discord.
- **Cleaning guide**: sections with steps and photos.
- **Payments**: pay the collector or a shared MobilePay Box, tap *I've paid*, and the collector confirms. Everyone sees their own history and who has paid this month. Also a shopping list, purchases with receipts, and what's left of the kitchen money.
- **Kitchen**: your profile, who lives in which room, and a QR code that new people scan to join (admins). Print it for the fridge.
- **Admin**: the first person to join becomes admin *and* collector. Admins manage accounts and set the collector, the MobilePay number, the usual amount and the kitchen code.

React + Vite + TypeScript on the frontend; Supabase (Postgres + Auth + Storage) on the backend.

## Screenshots

Taken with made-up people.

| Log in | Payments |
|---|---|
| ![Log in](docs/screenshots/login.jpg) | ![Payments](docs/screenshots/payments.jpg) |

| All weeks | Kitchen |
|---|---|
| ![All weeks](docs/screenshots/weeks.jpg) | ![Kitchen and rooms](docs/screenshots/kitchen.jpg) |

**On a phone**

<img src="docs/screenshots/login-phone.jpg" alt="Log in on a phone" width="250"> <img src="docs/screenshots/schedule-phone.jpg" alt="Schedule on a phone" width="250"> <img src="docs/screenshots/payments-phone.jpg" alt="Payments on a phone" width="250">

---

## 1. Install

```bash
npm install
```

## 2. Connect Supabase (real shared data + real logins)

1. Create a free project at https://supabase.com (region: an EU one, e.g. Frankfurt).
2. Open `supabase/schema.sql` and edit two things at the top:
   - the **invite code** (`'change-me-123'` → your own secret)
   - the **room names** (11 rooms, `Room 1`…`Room 11` by default)
3. In Supabase: **SQL Editor → New query**, paste the whole file and click **Run**.
4. **Authentication → URL Configuration**:
   - **Site URL**: `http://localhost:5173` for now (later: your real web address)
   - **Redirect URLs**: add `http://localhost:5173` (and later your real address too)
5. **Project Settings → API**: copy the **Project URL** and the **anon public** key.
6. In this folder: copy `.env.example` to `.env.local` (or add to the one you have) and paste both values in.
7. Start the app with `npm run dev` and open http://localhost:5173.
8. Create your account and join first: **you become the admin and the collector**.
9. Go to **Admin → Payments & access** and enter your MobilePay number.

### Swaps, photos and kitchen money (optional)

Run `supabase/swaps.sql` and `supabase/money.sql` in the **SQL Editor**, after `schema.sql`. The app hides these features until you do.

### Phone reminders (optional)

1. Run `supabase/reminders.sql`.
2. Run `npx web-push generate-vapid-keys`. In Vercel, add `VITE_PUSH_PUBLIC_KEY`, `PUSH_PRIVATE_KEY` and `PUSH_SECRET` (random, at least 32 characters), then redeploy.
3. In the SQL Editor: `select push_connect('https://your-address/api/push', 'your PUSH_SECRET');`
4. Turn reminders on under *Kitchen*. On an iPhone, add the app to the Home Screen first.

### Discord reminders (optional)

1. Run `supabase/discord.sql` in the Supabase **SQL Editor**, after `schema.sql`.
2. In Discord: channel settings → **Integrations → Webhooks → New Webhook → Copy Webhook URL**.
3. In the app: **Admin → Discord reminders**, paste the link and click **Connect**.

It posts who has the kitchen every Monday at 9:00, and a reminder on Sunday at 17:00 if the week isn't marked as done (Danish time). Admins can also click **Post to Discord** on the Schedule page.

Keep the webhook link private: anyone who has it can post in your channel. It is stored in your database, the app can't read it back, and it must never be put in the code.

### How payments work

MobilePay doesn't let small private groups detect payments automatically (that needs a business agreement with a CVR number), so the app uses a simple honest-but-checked flow:

1. Someone sends money in MobilePay to the collector's number, with their room in the comment.
2. They tap **I've paid** in the app → it shows as *Waiting*.
3. The collector sees it under **Waiting for you to confirm** (there's a badge in the menu), checks MobilePay, and taps **Confirm** or **Not received**.

Rules enforced by the database: a new payment always starts as *Waiting*, only the collector or an admin can confirm it, and nobody can edit an amount after reporting it.

### Good to know

- **Email confirmation** is on by default. To skip it for a closed group: *Authentication → Sign In / Providers → Email → turn off "Confirm email"*. The kitchen code still keeps outsiders out.
- Supabase's built-in email sender only sends a **few emails per hour**. If many people join at once and some don't get mails, wait an hour or turn off confirmation.
- **Someone moved out?** Admin → Remove, then change the kitchen code on the same page.
- **Change rooms later**: Supabase → Table Editor → `rooms`.
- Free Supabase projects pause after a week with no activity. A weekly schedule keeps it awake; if it does pause, open the project in the dashboard to restore it.

## 3. Customize

Set `VITE_KITCHEN_NAME` and `VITE_KITCHEN_SUBTITLE` in `.env.local` to show your own kitchen's name.

`src/config.ts`: `PERIOD_ANCHOR` (the Monday the first 12-week period starts), `PERIOD_WEEKS`.

## Project layout

```
supabase/schema.sql          database tables + security rules (run once)
supabase/discord.sql         Discord reminders (optional)
supabase/swaps.sql, money.sql, reminders.sql   optional features
api/                         calendar files and phone reminders, run on Vercel
src/config.ts                kitchen name, period settings
src/App.tsx                  login → join → app
src/index.css                colors, buttons, form basics, popup
src/app.css                  layout and styles for every screen
src/components/
  AuthScreen, JoinScreen     log in / join with kitchen code
  EntryScreen                shared layout for log in, join and new password
  Layout                     menu and name helpers
  Poster                     the big poster, small posters and top bar
  Schedule, Guides,
  Payments, Kitchen, Admin   the pages
  ui.tsx                     icons, shared helpers
  ConfirmDialog              the app's own popup
src/lib/posters.ts           which object and colours each week or room gets
src/lib/halftone.ts          prints the objects as dots
src/lib/turns.ts             counts whose turn it is
src/lib/invite.ts            the invite link behind the QR code
src/lib/weeks.ts             Danish/ISO week + 12-week period math
src/lib/supabaseApi.ts       talks to Supabase
```

## Hosting (later)

Push to GitHub → import the repo on Vercel or Netlify → add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as environment variables → deploy. Then add the new address to Supabase's Site URL / Redirect URLs.
