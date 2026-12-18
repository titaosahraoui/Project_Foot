# Research: distributing and auto-updating a Tauri 2 app on Windows

Ticket: #108 (map #105). Researched 2026-12-04. Facts only. **Whether to sign, and how, is decided in a later grilling ticket.**

Sources are linked inline. "Inference" marks a conclusion drawn from the sources rather than stated by them.

## 1. Tauri updater + GitHub Releases

### How `tauri-plugin-updater` works ([Tauri: Updater](https://v2.tauri.app/plugin/updater/))

- The app checks one or more `endpoints`, downloads the new installer and runs it (`check()` then `downloadAndInstall()` from JS, or `app.updater().check()` from Rust). Needs the `updater:default` capability.
- **Update signatures are mandatory and cannot be disabled.** This is a minisign-style key pair separate from Windows Authenticode code signing:
  - Generate: `tauri signer generate -w ~/.tauri/footconnect.key`.
  - Public key goes inline in `tauri.conf.json` → `plugins.updater.pubkey` (cannot be a file path).
  - Private key is supplied at build time via `TAURI_SIGNING_PRIVATE_KEY` (content or path) and optional `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. `.env` files are not read.
  - **Losing the private key means installed apps can never be updated again** (users would need to reinstall manually).
- `bundle.createUpdaterArtifacts: true` makes the bundler emit a `.sig` next to each installer. In the v2 format the Windows installers themselves are the update payload: `FootConnect_x.y.z_x64-setup.exe` + `.sig` (NSIS) and `FootConnect_x.y.z_x64_en-US.msi` + `.sig` (MSI). (`"v1Compatible"` zips them instead; it is only for migrating Tauri 1 apps and is removed in v3.)
- Endpoints: TLS enforced in production; the next URL is tried only on a non-2xx. Variables `{{current_version}}`, `{{target}}`, `{{arch}}` are allowed. A GitHub Releases static endpoint looks like:
  `https://github.com/titaosahraoui/Project_Foot/releases/latest/download/latest.json`
- Static `latest.json` format:

  ```json
  {
    "version": "1.2.0",
    "notes": "optional",
    "pub_date": "2026-12-04T10:00:00Z",
    "platforms": {
      "windows-x86_64": {
        "url": "https://github.com/.../FootConnect_1.2.0_x64-setup.exe",
        "signature": "<contents of the .sig file, not a path>"
      }
    }
  }
  ```

  `version` (SemVer) and every listed platform's `url` + `signature` are required; the whole file is validated before the version compare, so a half-filled platform breaks updates for everyone.
- Alternative: a **dynamic update server** (returns `204` for no update or `200` with `version/url/signature`). Allows rollbacks via a custom `version_comparator`. Not needed for a GitHub-Releases setup.
- Windows `plugins.updater.windows.installMode`:
  - `passive` (default, recommended): small progress window, no interaction.
  - `basicUi`: installer UI requiring user clicks.
  - `quiet`: no feedback; only works for per-user installs or if the app already has admin rights.
  - The app **exits automatically** when the installer runs (hook: `on_before_exit`).

### NSIS vs MSI ([Tauri: Windows Installer](https://v2.tauri.app/distribute/windows-installer/))

| | NSIS (`-setup.exe`) | MSI (WiX v3) |
|---|---|---|
| Build host | Windows; cross-compile from Linux/macOS possible but "less tested" | Windows only (needs VBSCRIPT feature) |
| Default install | `perUser` to `%LOCALAPPDATA%`, **no admin** (`perMachine` / `both` need admin) | per-machine (inference: MSI updates trigger UAC) |
| Updater | Works with `quiet`/`passive` without elevation when per-user | Works; `quiet` needs admin |
| Silent switch | `/S` | `/quiet` |

`tauri-action`'s `updaterJsonPreferNsis` (default `false`) picks which installer `latest.json` points at when both are built, so the default favours MSI. Inference: for a per-user, no-UAC updater flow, building only NSIS (`bundle.targets: ["nsis"]`) or setting `updaterJsonPreferNsis: true` is the simpler path.

### What `tauri-action` automates ([tauri-apps/tauri-action](https://github.com/tauri-apps/tauri-action), [Tauri: GitHub pipeline](https://v2.tauri.app/distribute/pipelines/github/))

Current major is `tauri-apps/tauri-action@v1`. On a `windows-latest` runner it:

1. Runs `tauri build` (extra flags via `args`, project via `projectPath`).
2. Finds or creates a GitHub Release for `tagName` (`__VERSION__` is replaced by the app version), optionally as draft (`releaseDraft`) or prerelease.
3. Uploads installers and, by default, their `.sig` files (`uploadUpdaterSignatures: true`).
4. Generates and uploads `latest.json` pointing at that release (`uploadUpdaterJson: true`, `updaterJsonPreferNsis`).

Requirements and gotchas:

- Workflow needs `permissions: contents: write` (default `GITHUB_TOKEN` is read-only unless changed in repo settings).
- `TAURI_SIGNING_PRIVATE_KEY` / `_PASSWORD` must be passed as env (GitHub secrets) for the `.sig` files to exist.
- The `releases/latest/download/...` URL resolves only to the newest **published, non-prerelease** release. A draft release (the example workflow's `releaseDraft: true`) is invisible to the updater until someone publishes it, which doubles as a manual release gate (GitHub behaviour; inference about how it applies here).
- If `releaseId` is given without `tagName`, the generated `latest.json` URLs point at `releases/latest/download/<bundle>`, which breaks if a later release lacks updater bundles.
- Repo `titaosahraoui/Project_Foot` is **public**, so release assets are downloadable without auth (a private repo would not work with a plain static endpoint). The repo's other releases (if any, e.g. for mobile or API) would compete for "latest"; inference: either keep desktop as the only GitHub Release stream or point the endpoint at a fixed path rather than `releases/latest`.

## 2. What an unsigned installer does on Windows

From [Microsoft: SmartScreen reputation for Windows app developers](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation) (updated 2026-08) and [Tauri: Windows code signing](https://v2.tauri.app/distribute/sign/windows/):

- **Unsigned (or self-signed):** a browser-downloaded installer shows **"Windows protected your PC"**; the user must click *More info* → *Run anyway*. Enterprise policy can remove that option entirely.
- Unsigned files build reputation **per file hash**, starting from zero for every new version. Reputation cannot carry across versions unless both are signed with the same publisher identity.
- **Signed (OV or EV):** first downloads still show an "unrecognized app" warning, but with the verified publisher name; reputation then accrues to the certificate/publisher, so later versions can avoid the warning. Microsoft: "several weeks and hundreds of clean installs from a wide audience"; no threshold and no manual submission path for consumer endpoints.
- **EV no longer gives instant reputation** (since 2024). Microsoft: "Paying a premium for EV solely to avoid SmartScreen warnings is no longer justified."
- **Windows 11 Smart App Control** (when enabled) blocks unsigned executables that lack positive reputation, regardless of whether they came from a browser, and the user cannot allow a single app; only turn the feature off. This applies to the app's own `.exe`, not just the installer.
- Inference: updates downloaded by the Tauri updater (Rust HTTP client, not a browser) do not get Mark-of-the-Web, so the SmartScreen download prompt is mainly a first-install problem; Smart App Control still applies on every run.
- Pilot context: Pitch Owners installing a dashboard from a link would see the SmartScreen prompt on first install in any unsigned or newly signed scenario. Small install counts mean reputation may never accumulate for an unsigned app.

### WebView2

- Windows 10 (April 2018+) and Windows 11 ship WebView2, so most pilot machines need nothing.
- `bundle.windows.webviewInstallMode` options: `downloadBootstrapper` (default, +0 MB, needs internet), `embedBootstrapper` (+~1.8 MB), `offlineInstaller` (+~127 MB), `fixedVersion` (+~180 MB), `skip` (app won't run without the runtime).
- The bootstrapper/runtime is Microsoft-signed; signing our installer does not involve it. Default mode is fine unless offline venues matter.

## 3. Code-signing options (as of December 2026)

### Industry rules that shape every option

- Since June 2023 the CA/Browser Forum Code Signing Baseline Requirements require **OV and EV private keys to live in FIPS 140-2 L2+ / Common Criteria hardware** (token, HSM, or a CA cloud signing service). You can no longer download a `.pfx` for a new certificate. Tauri's OV guide (import `.pfx` in CI) applies only to certificates bought before 1 June 2023 ([Tauri](https://v2.tauri.app/distribute/sign/windows/)).
- **Max validity is 460 days for certificates issued from 1 March 2026** ([CA/B Forum ballot CSC-31](https://cabforum.org/2025/11/17/ballot-csc-31-maximum-validity-reduction); CAs issue at ~459 days). Multi-year purchases now mean annual reissue/re-verification.
- Always timestamp (`timestampUrl`) so signatures stay valid after the certificate expires.

### How each plugs into Tauri

Tauri signs the app `.exe` and the installers during `tauri build`, via either:

- `bundle.windows.certificateThumbprint` + `digestAlgorithm: "sha256"` + `timestampUrl` (cert in the Windows cert store, signtool used); or
- `bundle.windows.signCommand`: any command, with `%1` replaced by the file path. Required when cross-compiling, and the natural hook for cloud signing services.

### Option A: Microsoft Artifact Signing (formerly Azure Trusted Signing)

Sources: [overview](https://learn.microsoft.com/en-us/azure/artifact-signing/overview), [quickstart](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart), [FAQ](https://learn.microsoft.com/en-us/azure/artifact-signing/faq), [Azure retail prices API](https://prices.azure.com/api/retail/prices?$filter=serviceName%20eq%20'Trusted%20Signing').

- Price: **Basic $9.99/month** (5,000 signatures/month, 1 profile of each type); **Premium $99.99/month** (100,000 signatures, 10 profiles); overage **$0.005/signature**. Billed in full from account creation, not prorated. Requires a **paid** Azure subscription (no free/trial/sponsored).
- Keys in Microsoft-managed FIPS 140-3 L3 HSMs; short-lived certificates renewed automatically; no token, CI-friendly. OV-equivalent only: **no EV, ever**. No custom CN/O.
- Identity validation: 1–30 business days; organizations need a public business identifier, a domain-owned email, and recent (≤12 months) documents; individuals use Microsoft Verified ID (AU10TIX) with a government ID.
- **Eligibility (Public Trust): organizations in the US, Canada, EU, UK, Australia, New Zealand, Japan, South Korea, Singapore, Switzerland, Norway and Israel; individual developers in the US or Canada only.** **Algeria is not eligible** for Public Trust (the kind that matters for SmartScreen). Private Trust has no geographic limit but is only trusted by machines you configure (useless for public distribution).
  - Only route from Algeria: a legal entity (or an individual resident) in an eligible country. Facts only; no judgement here.
- Tauri integration ([Tauri docs](https://v2.tauri.app/distribute/sign/windows/)): `cargo install artifact-signing-cli`; needs signtool from Windows 11 SDK ≥ 10.0.26100.0 and .NET 8; env `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, `AZURE_TENANT_ID` (service principal with the *Artifact Signing Certificate Profile Signer* role):

  ```json
  "signCommand": "artifact-signing-cli -e https://weu.codesigning.azure.net -a <Account> -c <Profile> -d FootConnect %1"
  ```

### Option B: OV code-signing certificate from a commercial CA

OV certificates need a registered organization; some CAs also sell individual (IV/"natural person") certificates. EV and OV build SmartScreen reputation the same way today. No CA page reviewed lists Algeria as excluded; Algeria is not under comprehensive sanctions, so standard verification (business registry or notarised documents, phone/address checks) should apply. Unverified practical risks: Algerian companies registered with the CNRC may not appear in the registries CAs query, so expect manual document verification; paying in foreign currency may need a card that works abroad.

| CA / product | Price (as listed Dec 2026) | Key storage | CI / `signCommand` fit | Source |
|---|---|---|---|---|
| **Certum Standard Code Signing in the Cloud** (OV, natural person or organization data) | **from €209** (1 yr; 2–3 yr include free reissues at 459 days) | SimplySign cloud HSM, 5,000 signatures/month | Windows: SimplySign Desktop exposes a virtual smart card, then `certificateThumbprint` or signtool. Login uses OTP from the SimplySign mobile app, so unattended CI is awkward (inference) | [Certum shop](https://shop.certum.eu/standard-code-signing-in-the-cloud.html), [docs required](https://support.certum.eu/en/code-signing-required-documents/) |
| Certum Standard Code Signing, card/token set | from €169 (electronic code-only from €139, if you already own a reader/card) | Physical card + reader | Local signing only; no hosted CI | [Certum shop](https://shop.certum.eu/code-signing.html) |
| Certum Open Source Code Signing | €49 cloud / €69 set | as above | Only for open-source projects; the certificate names the developer as a natural person | [Certum shop](https://shop.certum.eu/code-signing.html) |
| **SSL.com OV Code Signing** | **$129/yr** (1 yr), $116.10/yr (2 yr), $109.65/yr (3 yr) | eSigner cloud **(+$20/month for 20 signings, $1 each beyond;** $85/month for 100**)**, or YubiKey token **+$379**, or own cloud HSM (Azure Key Vault attestation $75) | Best CI fit: `CodeSignTool sign -username=... -password=... -totp_secret=... -input_file_path=%1` is fully unattended | [SSL.com buy](https://www.ssl.com/certificates/code-signing/buy/), [eSigner pricing](https://www.ssl.com/guide/esigner-pricing-for-code-signing/), [CodeSignTool](https://www.ssl.com/guide/esigner-codesigntool-command-guide/) |
| SSL.com IV (individual) | not priced on the reviewed page | same options | same | [SSL.com](https://www.ssl.com/products/software-integrity/code-signing/) |
| DigiCert Code Signing | **$696/yr** (OV, inferred) / $972/yr (EV, inferred), 12-month subscription | KeyLocker cloud, token, or HSM | KeyLocker has a CLI (`smctl`) usable from `signCommand` | [DigiCert](https://www.digicert.com/signing/code-signing-certificates) |
| Sectigo Code Signing (direct) | "starts at $536.25/yr" on a 5-year term; token included | Token shipped yearly, or own HSM | Token = local signing; own HSM = custom | [Sectigo](https://www.sectigo.com/ssl-certificates-tls/code-signing) |

Note on SSL.com eSigner volume: each build signs several files (app `.exe`, NSIS installer, MSI if built, uninstaller). Inference: ~3–4 signings per release, so 20/month is about 5 releases.

Bring-your-own-HSM alternative: an OV cert issued into **Azure Key Vault Premium / Managed HSM** (CA attestation fee, e.g. SSL.com $75) and signed via `relic`:

```json
"signCommand": "relic sign --file %1 --key azure --config relic.conf"
```

with `AZURE_CLIENT_ID/SECRET/TENANT_ID` and the *Key Vault Certificate User* + *Key Vault Crypto User* roles ([Tauri docs](https://v2.tauri.app/distribute/sign/windows/)). Key Vault itself bills per key and operation (not priced here). Azure Key Vault has no Algeria restriction like Artifact Signing's; the certificate eligibility is the CA's.

### Option C: EV code-signing certificate

- Organizations only (SSL.com also offers EV for sole proprietors). Typically 2–4× OV (DigiCert ~$972/yr; Certum cloud from €379; SSL.com eSigner EV tiers from $100/month for 10 signings).
- **No SmartScreen advantage any more** (Microsoft and Tauri both say so). Still required for kernel drivers and sometimes enterprise procurement; irrelevant to this dashboard.

### Option D: ship unsigned

- Cost €0. Users see "Windows protected your PC" on each new version they download from a browser; Smart App Control machines block the app outright. The Tauri updater still works and its own signatures still protect update integrity (separate key, mandatory).

### Option E: Microsoft Store

- Individual developer accounts are free since Sept 2025 ([Windows blog](https://blogs.windows.com/windowsdeveloper/2025/09/10/free-developer-registration-for-individual-developers-on-microsoft-store/)); company account fee status is inconsistent across Microsoft pages. Store apps get no SmartScreen warnings.
- But Tauri's Store path lists an EXE/MSI hosted elsewhere and **the linked installer must still be code-signed**, use the WebView2 `offlineInstaller` and install silently; auto-update stays with our updater ([Tauri: Microsoft Store](https://v2.tauri.app/distribute/microsoft-store/)). So it does not remove the signing question. Algeria's eligibility for Partner Center was not verified.

## 4. Cost summary for one year (Windows, small volume)

| Option | Year-1 cost (approx.) | Algeria-eligible | Unattended CI |
|---|---|---|---|
| Unsigned | 0 | yes | yes |
| Artifact Signing Basic | $9.99 × 12 = **~$120** | **no** (needs entity/individual in listed countries) | yes |
| Certum Standard (cloud) | **~€209** | no listed restriction | awkward (OTP) |
| Certum Standard (card set) | ~€169 | no listed restriction | no (local machine) |
| SSL.com OV + eSigner tier 1 | $129 + $240 = **~$369** | no listed restriction | yes |
| SSL.com OV + YubiKey | $129 + $379 = ~$508 | no listed restriction | no (local machine) |
| DigiCert OV (KeyLocker) | ~$696 | not checked | yes |
| Any EV | ~$380 – $1,000+ | varies | varies |

Plus, for every signing option: identity verification lead time (Artifact Signing 1–30 business days; CAs typically days to weeks), and annual reissue under the 460-day rule.

## 5. Open questions for the decision ticket

- Will the pilot Pitch Owners install from a browser link (SmartScreen applies) or be installed in person?
- Does FootConnect have a registered legal entity (Algeria or elsewhere), and whose name should appear as publisher?
- Is signing done in CI (pushes toward Artifact Signing or SSL.com eSigner) or on one maintainer's machine (token or Certum cloud)?
- NSIS-only vs NSIS+MSI, and `perUser` install (no UAC on update).
- Where the updater private key and its password are stored and backed up (loss = no more updates).
