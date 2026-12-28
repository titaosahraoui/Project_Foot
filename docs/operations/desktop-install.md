# Installing the FootConnect Dashboard on a venue PC

For the install team. The Dashboard is the Windows app a Pitch Owner uses to confirm Bookings and manage Pitches. It takes about ten minutes and needs internet.

> **Draft wording.** The screen names below come from Windows 11 and the unsigned installer. Walk through one real install of the current release and correct any wording that differs before relying on this guide (#136).

> **The repository is private.** The download page in step 2 opens only for people with access to it, so the maintainer must hand the installer to anyone else. In-app updates (step 7) can't download from a private repository either: they need a public download location before the first installer ships.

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

## 6. Show the Pitch Owner the tray

A signed-in Pitch Owner's Dashboard keeps running when its window is closed, so it can tell them about new requests. Show them:

1. Close the window. The first time, a Windows alert says FootConnect is still running. The FootConnect icon stays next to the clock. If it isn't there, click the **^** arrow and drag the icon onto the taskbar, so it's always in view.
2. Click the icon, or start FootConnect again, to open the window.
3. To stop the app completely, right-click the icon and choose **Quit**. Nothing arrives after that, or while the PC is off.

Two choices are in the account menu at the bottom left, under **Settings**:

- **Keep running when I close the window** is on. When it's off, closing the window quits the app.
- **Start with Windows** is off. Turn it on for a PC that is switched off at night, so nobody has to remember to open the app.

Signed out, or for an Admin, closing the window always quits.

## 7. Updates

Each time the app starts, or its window is opened again from the tray, it checks for a new version. If there is one, a banner says **"Version x.y.z is ready"**.

- **Restart to update** installs it in a few seconds and reopens the app. No password and no reinstall.
- **Later** hides the banner until the next check.
- If the update fails, the banner says so and offers **Try again**. The app keeps working on the current version.

No banner means the app is up to date, or the PC was offline at the last check.

---

## For the maintainer

- Releases: bump the version, push a `desktop-v<version>` tag, check the draft release, publish it. See `apps/desktop/AGENTS.md`.
- **Updater key custody.** The private key and its password live in the GitHub secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, in the maintainer's password manager, and in an encrypted offline copy. Never commit them. If all copies are lost, installed apps can no longer verify updates, and the app has to be reinstalled at every venue.
