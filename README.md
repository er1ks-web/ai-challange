# AI Influencer Challenge

> **Single-player mode.** `main` tracks one player's 30-day growth across TikTok, Instagram and
> YouTube. The start date can be in the past (Setup step 3 or Admin), and starting follower counts
> can be typed in on Admin. Resetting the challenge never removes connected accounts.
> The original two-player version is on the **`two-player`** branch.

A password-protected site for a 30-day views race between two AI influencers.
It pulls views, likes, comments and followers from **TikTok, Instagram and YouTube**
automatically, scores them, and shows a head-to-head leaderboard, a profile page per
player with daily charts and top posts, and a shared setup to-do list.

## How the players use it

1. Log in with the shared password, then pick **"Who are you?"** (Player 1 or 2).
2. **My setup** has 4 short steps each player does themselves:
   1. Profile: influencer name, photo, colour
   2. Create the TikTok, Instagram (Creator) and YouTube accounts (instructions on the page)
   3. Connect the 3 accounts
   4. Read what's needed for the challenge and press **Ready**
3. The challenge starts **automatically the moment both players are Ready** and runs for exactly
   30 × 24 hours from then. Until then the leaderboard shows both players' setup progress
   (plus sample numbers).

The host only does the one-time **Site setup** (Railway + developer apps, listed on the Admin page).

## Scoring

Only posts published during the challenge count.

| Action | Points (default "Balanced") |
|---|---|
| View | 1 |
| Like | 5 |
| Comment | 20 |
| New follower (gained since day 1) | 100 |

You can change the weights on the Admin page; the whole challenge is recalculated.
After the last day the numbers are frozen.

## Run it locally

```powershell
npm install
npm run dev -- -p 3400
```

Open http://localhost:3400 and log in with the `APP_PASSWORD` from `.env.local`.
Without `DATABASE_URL` the app uses a built-in local database in `.data/` and starts with
sample data, so every page works before any account is connected.

Instagram and TikTok only allow **https** redirect URLs, so connect those accounts from the
deployed Railway site. YouTube works locally once `YOUTUBE_API_KEY` is set.

## Deploy: GitHub + Railway

1. Push this folder to a **private** GitHub repo.
2. On railway.com: **New Project → Deploy from GitHub repo** → pick the repo.
3. In the project: **+ New → Database → PostgreSQL**.
4. In the app service **Variables**, add:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}`
   - `APP_PASSWORD` = the password you both use
   - `SESSION_SECRET` = a long random string (don't change it later: it encrypts saved logins)
   - `APP_URL` = your Railway https domain (Settings → Networking → Generate Domain), no trailing slash
   - `YOUTUBE_API_KEY`, `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, `INSTAGRAM_CONFIG_ID`, `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`
5. Redeploy. Railway rebuilds automatically on every push to GitHub.

The app updates every account every 3 hours from inside the web server (adjustable in Admin).
Optionally set `CRON_SECRET` and call `/api/cron/sync?key=<CRON_SECRET>` from any outside cron.

## Platform setup (short version)

The full step-by-step list is on the site's **To-do** page.

- **YouTube**: Google Cloud console → enable *YouTube Data API v3* → create an API key. Each player pastes their channel @handle on the Connect page.
- **Instagram**: both accounts must be **Creator** (or Business) accounts. Create a Meta app with the *Manage messaging & content on Instagram* use case. Under *API setup with Unified login*, create a configuration (token expiry **Never**, Instagram account asset, permissions `instagram_basic` + `instagram_manage_insights`), register the redirect URL from the Admin page, and copy its configuration ID. App ID + secret are in App settings > Basic. Add both accounts as *Instagram testers*, so no app review is needed.
- **TikTok**: create a TikTok for Developers app with Login Kit + Display API (scopes `user.info.basic`, `user.info.stats`, `video.list`), add the redirect URL, and add both accounts as **sandbox** target users.

## How it works

- `lib/platforms/*`: API clients for each platform
- `lib/sync.ts`: refreshes tokens, pulls posts and followers, writes one snapshot per account per day
- `lib/challenge.ts`: challenge window, scoring, daily series
- `lib/scheduler.ts`: in-process timer started from `instrumentation.ts`
- `middleware.ts`: password gate (cookie signed with `SESSION_SECRET`)
- Platform tokens are stored encrypted (AES-GCM) in Postgres.
