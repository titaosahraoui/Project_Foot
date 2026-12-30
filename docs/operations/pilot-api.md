# Pilot API

For the maintainer. The pilot API is what the Dashboard on venue PCs signs in to (Spec 13, #156). It runs entirely on free plans, with no card on file anywhere.

## What runs where

| Piece                      | Where                                                            | Notes                                                                      |
| -------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------- |
| API + lifecycle worker     | Render web service `footconnect-api`, free plan, Frankfurt       | One process (`RUN_WORKER_IN_PROCESS=true`). Its URL is `VITE_API_URL`      |
| Redis (BullMQ, rate limit) | Render Key Value `footconnect-pilot-redis`, free plan, Frankfurt | In-memory, internal only, `noeviction`                                     |
| PostgreSQL                 | Supabase project `FootConnect`, free plan, Ireland (`eu-west-1`) | **Shared with local development**: see [Shared database](#shared-database) |
| Keep-alive                 | GitHub Actions `pilot-keepalive.yml`, asked for every 5 minutes  | Pings `$VITE_API_URL/health`. [Runs far less often](#what-the-free-plans-mean) |

Everything on Render is described by `render.yaml` at the repository root and built from `apps/api/Dockerfile`. `NODE_ENV=production` makes the API refuse to start with the development JWT secrets or the shared test Redis, and makes the seed refuse to run.

## Shared database

The pilot first had its own Supabase project, `footconnect-pilot`. It was deleted in December 2026, and since 2026-12-22 the pilot uses `FootConnect`, the project the maintainer's `.env` points at. So, from any machine whose `.env` points at Supabase:

- `prisma:seed` refuses to run, even with `--confirm`: it accepts only a database and Redis on the same computer. Use `pnpm local-world` for a private seeded world.
- `prisma:migrate` applies migrations to the live pilot, including ones not merged yet.
- A local API or worker reads and writes the pilot's data.
- The database holds the seeded accounts, Admin included, and their shared password is in `docs/seed-accounts.md`. Remove them, or change their passwords, before real venues sign in.

To separate them again, create a new Supabase project and follow [Changing the database](#changing-the-database).

## What the free plans mean

- **Sleep.** Render stops a free web service after 15 minutes without traffic and takes about a minute to wake it. The keep-alive ping is meant to prevent that, and one service running all month fits: it uses 744 of the 750 free hours. **But GitHub delays scheduled runs.** In December 2026 the ping ran 1 to 6 times a day, so the API was asleep most of the time. The worker sleeps with it: expiries wait until it wakes, and a reminder whose deadline has passed by then is never sent. GitHub also disables the workflow after 60 days without a commit, so if a venue reports a slow first sign-in, check it first.
- **Actions minutes.** The repository is private, so every keep-alive run uses the GitHub plan's monthly Actions minutes, rounded up to a whole minute. If CI stops for lack of minutes, look here first.
- **Restarts.** Render may restart a free service at any time, and the Key Value keeps nothing across restarts. This is safe: PostgreSQL owns every lifecycle state, and the worker rebuilds its jobs from it on start (`reconcileLifecycleDeadlines`).
- **Size.** 0.1 CPU and 512 MB. A sign-in (password hashing) takes about a second.
- **Supabase** pauses a free project after 7 days without activity. The keep-alive's `/health` query counts as activity.

## First setup

1. **Supabase.** The project `FootConnect`. Keep its database password in the password manager. From **Connect**, take the transaction pooler URI (port 6543, add `?pgbouncer=true&sslmode=require`) and the session pooler URI (port 5432, add `?sslmode=require`).
2. **Render.** Sign in to <https://dashboard.render.com> with GitHub (no card), then **New → Blueprint**, pick this repository and branch `main`. Render reads `render.yaml`, creates the web service and the Key Value, generates the JWT secrets, and asks for `DATABASE_URL` and `DIRECT_URL`: paste the two URIs from step 1. The first deploy applies any pending migrations.
3. **Check.** `curl https://<service>.onrender.com/health` reports `postgres`, `redis` and `worker` all `ok`.
4. **First Admin.** Free services have no shell, so run `create-admin` from your machine against the pilot database (it only needs `DATABASE_URL`):

   ```bash
   DATABASE_URL='<transaction pooler URI>' DIRECT_URL='<session pooler URI>' \
     pnpm --filter @footconnect/api create-admin --email <email> --name "<name>" --password '<password>'
   ```

   The variables you set win over `.env`. Keep the password in the password manager.

5. **Desktop URL.** `gh variable set VITE_API_URL --body https://<service>.onrender.com`. The release workflow builds it into the installer and the keep-alive starts pinging it.

## Deploy

A merge to `main` deploys, normally once CI passes (`autoDeployTrigger: checksPass`). [A merge that changes `render.yaml` may not wait](#when-renderyaml-changes). Merging to `dev` deploys nothing.

1. The merge starts CI on `main`. If a check fails, or none runs, Render doesn't deploy.
2. Once CI passes, Render builds `apps/api/Dockerfile` from that commit.
3. The container runs `prisma migrate deploy`, which applies only the migrations the database doesn't have yet, then starts the API.
4. Render sends traffic to the new version once `/health` answers. If a migration fails, the new version never starts and the old one keeps serving.

The old version runs against the migrated database until step 4, so migrations must stay backwards compatible for one deploy.

To deploy without a merge: Render dashboard → `footconnect-api` → **Manual Deploy → Deploy latest commit**.

### When `render.yaml` changes

**A merge to `main` that changes `render.yaml` can deploy before CI finishes.** The Blueprint `footconnect-pilot` syncs on every push that changes the file, and the sync deploys the services it affects from that commit, code and migrations included. The v1.1.0 release went live this way: its deploy started 7 seconds after the merge, while CI was still running.

- Before merging, check that CI passed on the release pull request and that it's up to date with `main`. Nothing else stops a bad commit from deploying, except a failed build, migration or `/health` check.
- To make it wait, set **Auto Sync** to **No** in the Blueprint's **Settings** before merging. Once CI passes on `main`, click **Manual sync** on the Blueprint's page.

## Health and logs

- `GET /health` reports `postgres`, `redis` and the worker heartbeat. `degraded` (Redis or worker) still returns 200; only `down` returns 503, which is what Render's health check acts on.
- Logs: Render dashboard → `footconnect-api` → **Logs**.

## Secrets

- `DATABASE_URL` and `DIRECT_URL` are set in the Render dashboard (service → **Environment**). `REDIS_URL` comes from the Key Value. The JWT secrets were generated by Render.
- **Changing `JWT_ACCESS_SECRET` or `JWT_REFRESH_SECRET` signs everyone out**: every Pitch Owner signs in again on their next launch.

## Opening a city

Without `OPEN_CITIES`, the API opens Algiers only, and `render.yaml` doesn't set it. A city that isn't open shows "Coming soon" in the app. **Only the product owner decides to open one.**

### What must be true first

- [ ] The pilot runs a release with Spec 19 (#282), and Players have an app from that release. After that, opening a city needs no new build.
- [ ] The city has at least one active Pitch that Teams can book, or matched Teams have nowhere to play. It needs:
  - a Pitch Owner who signs in to the dashboard and answers requests. An Admin creates the account
  - a position inside the city's starting radius: 15 km around Blida's centre, 20 km around Oran's
  - an active Game Option for the Format its Teams play, usually 5-a-side
  - Operating Hours that cover the evenings

This lists the Pitches a challenge in the city would offer. The first line is for Oran, the second for Blida:

```bash
curl "https://<service>.onrender.com/api/v1/pitches?format=FIVE_A_SIDE&lat=35.70&lng=-0.63&radiusKm=20"
curl "https://<service>.onrender.com/api/v1/pitches?format=FIVE_A_SIDE&lat=36.47&lng=2.83&radiusKm=15"
```

`[]` means don't open it. A Pitch with no Operating Hours is listed too, and so is one whose Pitch Owner never answers, so check both.

### Open it

1. In Render: `footconnect-api` → **Environment**, set `OPEN_CITIES` to every open city, Algiers included, for example `ALGIERS,ORAN`. Save and deploy. The API refuses to start with a name it doesn't know, and the old version keeps serving.
2. Check `/health`, then open Edit profile in the app: the city no longer says "Coming soon".

### Close it again

Take the city out of `OPEN_CITIES` and deploy. Nobody can choose it any more, for a profile, a new Team or a window. What already exists stays: its Teams, open windows, challenges and Bookings carry on. A Player who had chosen the city keeps it, but has to remove it before they can change their cities.

## Switching on Google or Apple sign-in

Both are off until these variables are set, and `render.yaml` doesn't set them. The app then shows the button greyed out, with "Coming soon". Each is switched on per platform. **Only switch on a button that has worked on a real phone** (#303).

In Render: `footconnect-api` → **Environment**. Save and deploy. The API refuses to start with a setting missing or malformed, and the old version keeps serving.

### Google

| Variable                   | Value                                                                                          |
| -------------------------- | ---------------------------------------------------------------------------------------------- |
| `GOOGLE_CLIENT_IDS`        | The OAuth client IDs a token may be made for, comma-separated. From the Google Cloud project   |
| `GOOGLE_SIGN_IN_PLATFORMS` | `android`, `ios` or `android,ios`                                                              |

An Android token is made for the **web** client ID the app is configured with, not for the Android one.

The app needs a build that includes Google's library. Set these as EAS environment variables for that build:

| Variable                           | Value                                                    |
| ---------------------------------- | -------------------------------------------------------- |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | The web client ID. Without it, no build has the library  |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | The iOS client ID. Needed as well, for iPhone            |

Builds without them, and Expo Go, keep the button greyed out even when the API says Google is on.

### Apple

Needs the Apple Developer membership. iPhone only.

| Variable                     | Value                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------- |
| `APPLE_BUNDLE_ID`            | `com.footconnect.mobile`                                                                    |
| `APPLE_TEAM_ID`              | The team's 10 characters, under Membership details                                          |
| `APPLE_KEY_ID`               | The ID of a key with Sign in with Apple enabled                                             |
| `APPLE_PRIVATE_KEY`          | The contents of that key's `.p8` file. Line breaks may be written as `\n`                   |
| `APPLE_TOKEN_ENCRYPTION_KEY` | 32 random bytes: `openssl rand -base64 32`. Keep it in the password manager                 |
| `APPLE_SIGN_IN_PLATFORMS`    | `ios`                                                                                       |

- The key disconnects FootConnect from a Player's Apple account when they delete theirs or remove Apple from it. The worker does it within a minute or so, and tries again, at most a day apart, for as long as Apple refuses. The log says `Could not revoke an Apple token`.
- **Don't change `APPLE_TOKEN_ENCRYPTION_KEY`.** Tokens saved with the old one can't be read any more, so those accounts can't be disconnected.
- Never set `APPLE_ACCEPT_EXPO_GO`. It's for the local world, and the API refuses to start with it in production or with a database that isn't on the same computer.

### Check

`curl https://<service>.onrender.com/api/v1/auth/methods` says what is on.

### Switch it off again

Empty the method's `…_PLATFORMS` variable and deploy. Players who have no password can't sign in again, or delete their account in the app, until it's back on; sessions they have keep working. Leave the other Apple variables set, or pending disconnections wait.

## Switching on push notifications

Off until two variables are set in Render, and `render.yaml` doesn't set them. Each platform is switched on by itself. **Only leave a platform on once it has worked on a real phone** (#321).

### What must be true first

- [ ] The pilot runs a release with Spec 21 (#311), and the privacy policy's lines about notifications are on the live site.
- [ ] **The API stays awake.** Asleep, it sends no reminders, and a push more than 2 hours late is dropped. In December 2026, GitHub ran the keep-alive 1 to 6 times a day instead of every 5 minutes, so something else has to ping `/health`: an uptime service, or a paid Render plan.

### 1. Keys and builds

Run the commands in `apps/mobile`. Keys are stored at Expo, never in this repository.

First, on expo.dev, in the project's **Environment variables**, set `EXPO_PUBLIC_SITE_URL` to the marketing site's address for `preview` and `production`. A build made without it shows no link to the privacy policy, and Captains can share only their Team code, with no link or QR code.

**Android**

1. In the [Firebase console](https://console.firebase.google.com), create a project and add an Android app named `com.footconnect.mobile`. Download its `google-services.json`.
2. Give the file to the builds: in the same **Environment variables**, add `GOOGLE_SERVICES_JSON` as a file, for `development`, `preview` and `production`.
3. In Firebase, **Project settings → Service accounts → Generate new private key**. Upload that file with `eas credentials`: **Android → Google Service Account → Push Notifications (FCM V1)**. Then delete it from your computer.
4. `eas build --platform android --profile preview`, and open its link on the phone.

**iPhone** (needs the Apple Developer membership)

1. `eas device:create`, and open its link on the iPhone.
2. `eas build --platform ios --profile preview`. Sign in to Apple when it asks, and answer yes to setting up push notifications: Expo then creates the key.
3. Open the build's link on the iPhone.

`preview` builds use the pilot API. A `development` build gets its code from this computer instead, for debugging: `pnpm exec expo start --dev-client`. With `pnpm local-world` as its API, no push arrives.

### 2. Switch it on

In Render: `footconnect-api` → **Environment**. Save and deploy. The API refuses to start with push on and no token, and the old version keeps serving.

| Variable            | Value                                                                                                     |
| ------------------- | --------------------------------------------------------------------------------------------------------- |
| `EXPO_ACCESS_TOKEN` | An access token of the Expo account that owns the app, from <https://expo.dev/settings/access-tokens>      |
| `PUSH_PLATFORMS`    | `ios`, `android` or `ios,android`                                                                         |

On the same Expo page, turn on enhanced push security: Expo then refuses a push without the token, even from someone who has a phone's address.

- **Set these on the pilot only.** A local worker that shares the pilot's database writes what there is to send and leaves it for the pilot. With the variables set, it would send too.
- Never set `PUSH_LOG_ONLY`. It's for the local world, and the API refuses to start with it in production or with a database that isn't on the same computer.

### 3. Check on a real phone

Do this for each platform before anyone else has a build for it. Take the platform out again if a check fails.

- [ ] In Profile → Notifications, **Turn on notifications** shows the phone's prompt, and the page then says **On**.
- [ ] Have another Team challenge yours, three times: with the app open, in the background, and closed. Decline each one before the next, because only one can wait between the same two windows. Open, only the bell's count changes. In the other two, the push arrives and a tap opens the challenge.
- [ ] Refuse the prompt on a fresh install. Android may let the app ask a second time: refuse again. **Open settings** then opens the phone's settings, and after allowing there, the page says **On** and a push arrives.
- [ ] Sign out. Nothing arrives any more.

From 23:00 to 08:00 in Algiers, a push arrives without sound.

`/health` doesn't cover Expo. The logs say:

| Log                                                    | Meaning                                                                                                  |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `Could not reach Expo; trying these pushes again later` | Expo is down, or answered with an error, such as `UNAUTHORIZED` for a wrong token. Tried for up to 2 hours |
| `A push failed` with `InvalidCredentials` or `MismatchSenderId` | Apple's or Firebase's key at Expo is wrong or expired. Nobody on that platform receives anything |
| `Expo refused a push`                                   | One message was wrong. The others in the same request were sent                                          |

### Switch it off again

Take the platform out of `PUSH_PLATFORMS` and deploy. The Inbox carries on. When it's switched on again, only the last 2 hours are sent.

## Switching on links that open the app directly

A Team link then opens the Team in the app, without the Join page in between. Off until the site names the app and the app names the site. **Until then, and on a phone without the app, the link opens the page.** Tracked in #333.

### What must be true first

- [ ] The marketing site is live at the address you'll keep. The address is built into the app, so changing it later takes a new build.
- [ ] For iPhone, the Apple Developer membership.

Use the address that doesn't redirect. With both `footconnect.example` and `www.footconnect.example` in Vercel, one redirects to the other, and a phone doesn't follow it.

### 1. The address

- In the site's Vercel project, set `VITE_SITE_URL` to it, in lower case, for example `https://footconnect.example`.
- On expo.dev, in **Environment variables**, set `EXPO_PUBLIC_SITE_URL` to exactly the same, for `preview` and `production`. Its visibility must not be **Secret**: `eas build` can't read a secret when it registers the domain with Apple.

### 2. The files on the site

In the site's Vercel project, for Production, then deploy it again. The build stops on a value of the wrong shape, and the old version keeps serving.

| Variable                    | Value                                                                                                    |
| --------------------------- | -------------------------------------------------------------------------------------------------------- |
| `VITE_APPLE_TEAM_ID`        | The team's 10 characters, under Membership details                                                       |
| `VITE_ANDROID_FINGERPRINTS` | The SHA-256 fingerprint of each key that signs the app, comma-separated. Not the SHA-1 shown next to it   |

`eas credentials --platform android`, run in `apps/mobile`, shows the fingerprint of our own builds: choose the `preview` profile, and let it create a key if there is none. **Google Play signs the app again with its own key:** once the app is there, add the one from Play Console, under **App signing**.

Check that both answer `200` with `content-type: application/json`, and no redirect:

```bash
curl -i https://footconnect.example/.well-known/apple-app-site-association
curl -i https://footconnect.example/.well-known/assetlinks.json
```

iPhones read Apple's copy, which can be a day behind: `https://app-site-association.cdn-apple.com/a/v1/footconnect.example`. Wait until it shows the file.

### 3. A build for each phone

Only now, because a phone checks the site when it installs the app. The commands are in "Switching on push notifications", under **Keys and builds**. For iPhone, sign in to Apple when it asks, so the domain is added to the app's identifier. Delete an older build from the phone first.

### 4. Check on real phones

On an iPhone and an Android phone, with a link sent by WhatsApp:

- [ ] With the app installed and closed, it opens the Team. The same with the app in the background.
- [ ] Signed out, the Team shows after signing in.
- [ ] Without the app, it opens the page, with the code.

If the page opens instead of the app:

- **Android:** `adb shell pm get-app-links com.footconnect.mobile` should say `verified` beside the address. Otherwise the fingerprint is usually wrong.
- **iPhone:** hold the link in Notes. If the menu offers FootConnect, the phone knows the link: choosing it there makes the next ones open the app.

### Switch it off again

Remove the two variables and deploy the site. It isn't immediate:

- **iPhone:** a new install can still read Apple's copy for a day. Phones that already have the app check about once a week.
- **Android:** up to Android 14, a phone that already has the app keeps opening the links in it until the app is updated or installed again. From Android 15, it may take a week.

## Changing the database

1. In Supabase, open the project → **Connect** and copy the transaction pooler URI (port 6543, add `?pgbouncer=true&sslmode=require`) and the session pooler URI (port 5432, add `?sslmode=require`). Don't use the direct `db.<ref>.supabase.co` host: it's IPv6 only.
2. In Render: `footconnect-api` → **Environment**, set `DATABASE_URL` to the first and `DIRECT_URL` to the second, then save and deploy.
3. Check `/health`.

Do the same after changing the database password, and update `.env` too. If the logs say `(ENOTFOUND) tenant/user postgres.<ref> not found`, the project these variables name was deleted or paused.

## Rebuilding Player ratings

Results verified before Players were rated moved Team Elo only. `rebuild-player-ratings` replays every Verified Result and works out each Player's Elo, Division and history from it. It never changes Team ratings, and running it again gives the same numbers.

```bash
DATABASE_URL='<session pooler URI>' DIRECT_URL='<session pooler URI>' \
  pnpm --filter @footconnect/api rebuild-player-ratings
```

That only prints the database host and how many Players and Verified Results it would cover. Adding `--confirm` replaces every Player rating in that database, in one transaction: results verified meanwhile wait for it. Every match then counts as seen, so a Promotion a Player hasn't opened the app for is never shown, and nobody is notified.

**Only the owner decides to run it with `--confirm` against the pilot database.** Deploy the version that rates Players first.

## Deleting a Player's account

For a Player who no longer has the app and writes to the contact address. It does what **Delete account** does in the app, and can't be undone.

1. **Check who is asking.** The request has to come from the account's own email address. Reply to it and wait for an answer, because a sender's address can be faked.
2. Run it without `--confirm`. It prints the database host, the Player's name and what happens to each of their Teams, and changes nothing:

   ```bash
   DATABASE_URL='<session pooler URI>' DIRECT_URL='<session pooler URI>' \
     pnpm --filter @footconnect/api delete-player --email <email>
   ```

3. If a Team needs a new Captain, ask the Player who takes over. Add the `--captain <team id>=<player id>` it prints for that person, once for each Team.
4. Run it again with `--confirm`, then tell the Player it's done.

It refuses Pitch Owners and Admins.

## Changing the URL or the host

The API URL is built into each desktop installer. To move: bring up the new URL, set `VITE_API_URL`, ship a desktop release, and **keep the old URL working** until every venue has launched the Dashboard and taken the update.

## Never

- Never point the integration tests at the pilot database, or work around the seed's refusal to run against it.
- Never commit its credentials. They belong in Render, the password manager and your own `.env`, which git ignores.
