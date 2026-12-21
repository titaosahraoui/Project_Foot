# Installing the FootConnect Dashboard on a venue PC

For the install team. The Dashboard is the Windows app a Pitch Owner uses to confirm Bookings and manage Pitches. It takes about ten minutes and needs internet.

> **Draft wording.** The screen names below come from Windows 11 and the unsigned installer. Walk through one real install of the current release and correct any wording that differs before relying on this guide (#136).

> **The repository is private.** The download page in step 2 opens only for people with access to it, so the maintainer must hand the installer to anyone else. In-app updates (step 6) can't download from a private repository either: they need a public download location before the first installer ships.

## Before you start

- A Windows 11 PC with internet.
- The Pitch Owner's email and the **temporary password** the Admin gave them.
- No Administrator account is needed: the app installs for the current Windows user only.

## 1. Check Smart App Control

1. Open **Settings → Privacy & security → Windows Security → App & browser control**.
2. Open **Smart App Control settings**.
3. If it says **Off**, continue.
4. If it says **On** or **Evaluation**, **stop**. The app is not signed yet, so Windows will refuse to run it. Turning Smart App Control off cannot be undone, so do not change it yourself. Do not install; tell the maintainer, because this is the trigger to buy code signing (#112).

## 2. Download the installer

1. Go to <https://github.com/titaosahraoui/Project_Foot/releases/latest>.
2. Under **Assets**, download the file ending in `-setup.exe`.

## 3. Get past SmartScreen

Windows shows a blue **"Windows protected your PC"** screen because the app is not signed yet. This is expected.

1. Click **More info**.
2. Click **Run anyway**.

If there is no "Run anyway" button, the file came from somewhere other than the release page. Download it again from step 2.

## 4. Install

1. Follow the installer. It installs for the current user, with no Administrator prompt.
2. If the PC does not have **WebView2** (Microsoft's web component), the installer downloads it. This needs internet and can take a minute.
3. Leave **Run FootConnect Dashboard** ticked and finish.

## 5. First sign-in

1. Sign in with the Pitch Owner's email and the **temporary password**.
2. The app then asks for a **new password**. Choose one the Pitch Owner will remember, and write nothing on the PC.
3. The Today page opens. The install is done.

If sign-in fails with "cannot reach the server", check the PC's internet and try again.

## 6. Updates

Each time the app starts, it checks for a new version. If there is one, a banner says **"Version x.y.z is ready"**.

- **Restart to update** installs it in a few seconds and reopens the app. No password and no reinstall.
- **Later** hides the banner until the next start.
- If the update fails, the banner says so and offers **Try again**. The app keeps working on the current version.

No banner means the app is up to date, or the PC was offline at start.

---

## For the maintainer

- Releases: bump the version, push a `desktop-v<version>` tag, check the draft release, publish it. See `apps/desktop/AGENTS.md`.
- **Updater key custody.** The private key and its password live in the GitHub secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, in the maintainer's password manager, and in an encrypted offline copy. Never commit them. If all copies are lost, installed apps can no longer verify updates, and the app has to be reinstalled at every venue.
