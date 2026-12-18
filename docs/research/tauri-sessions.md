# Research: sessions in a Tauri 2 (WebView2) app calling a cross-origin API

Ticket: [#106](https://github.com/titaosahraoui/Project_Foot/issues/106) (map [#105](https://github.com/titaosahraoui/Project_Foot/issues/105)). Throwaway research branch, never merged.

This note records facts and viable options. It does not pick one: the session-model ticket decides.

## How our sessions work today

- The dashboard keeps the access token (15 min) in memory and renews it every 10 min by calling `POST /api/v1/auth/refresh` (`apps/web/src/lib/auth-context.tsx`, `apps/web/src/lib/api.ts`).
- `@footconnect/api-client` uses the global `fetch` and sets `credentials: "include"` when `withCredentials` is on (`packages/api-client/src/index.ts`).
- The API sets the refresh cookie `fc_refresh` with `httpOnly: true`, `secure: env.COOKIE_SECURE` (default `false`), **`sameSite: "lax"`**, `path: /api/v1/auth` (`apps/api/src/modules/auth/auth.controller.ts`).
- `refreshHandler` and `logoutHandler` read the cookie first and **fall back to `refreshToken` in the JSON body**. Mobile already uses the body path and keeps the token in `expo-secure-store` (`apps/mobile/src/lib/token-storage.ts`).
- CORS (`apps/api/src/app.ts`): `credentials: true`; an origin passes if it is in `CORS_ORIGIN` (comma list, default `http://localhost:3000,http://localhost:8081`), or, in development only, if its hostname is `localhost`, a private IP or a tunnel host. Requests **without** an `Origin` are allowed. A refused origin gets no CORS headers; the `cors` package does not reject the request itself.
- Surprise: `login`, `register` and `refresh` return `res.json(result)` where `result` always contains `refreshToken`. So the web client already receives the refresh token in the JSON body as well as the cookie, despite the comment on `authResponseSchema` in `packages/shared/src/auth.ts` ("web receives it as an httpOnly cookie instead"). The integration tests rely on the body token (`auth.integration.test.ts`).

## 1. The page origin in Tauri 2 on Windows

- In production, Tauri 2 on Windows serves the frontend from `http://tauri.localhost` ([Tauri 2 migration guide](https://v2.tauri.app/start/migrate/from-tauri-1/)).
- `app > windows > useHttpsScheme` / `WebviewWindowBuilder::use_https_scheme` switches it to `https://tauri.localhost`. Default `false`. "Changing this value between releases will change the IndexedDB, cookies and localstorage location", and "Using a `https` scheme will NOT allow mixed content when trying to fetch `http` endpoints" ([config reference](https://v2.tauri.app/reference/config/), [docs.rs WebviewWindowBuilder](https://docs.rs/tauri/latest/tauri/webview/struct.WebviewWindowBuilder.html)).
- macOS/Linux use the `tauri://localhost` custom scheme (the HTTP plugin maps the `tauri` scheme to `tauri://localhost` when it builds an `Origin`, see section 3). Only Windows matters for the pilot.
- In development the page is whatever `devUrl` points to (for us, the Next.js dev server, for example `http://localhost:3000`).

## 2. Does the httpOnly refresh cookie work from the webview's own `fetch`?

**Origin header.** A `fetch` from the page sends the page origin: `http://tauri.localhost`, or `https://tauri.localhost` with `useHttpsScheme`. That exact string must be in `CORS_ORIGIN` for production; the development fallback already admits any `localhost` hostname but not `tauri.localhost` (the check is `host === "localhost"`).

**Same-site or cross-site.** `tauri.localhost` and the API's host (for example `api.<domain>`) are different sites, so every API call from the webview is a cross-site request.

**What `SameSite` allows** ([MDN Set-Cookie](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)):

- `Lax`: sent cross-site only for top-level navigations with a safe method. A `fetch` POST to `/auth/refresh` is neither, so **our current `fc_refresh` cookie (`SameSite=Lax`) is never sent from a Tauri page**. The session could not survive a reload or app restart.
- `None`: sent cross-site, but "The `Secure` attribute must also be set". The API would need `SameSite=None; Secure` and to be served over HTTPS (`COOKIE_SECURE=true`).
- `Partitioned` (CHIPS): needs `Secure`; the cookie is keyed to the top-level site (`tauri.localhost`), which is fine here because the app is always the top-level site.
- `Secure` is ignored for `localhost` but our API host in the test/production setup is not localhost.

**Third-party cookie and tracking-prevention rules in WebView2.**

- A `SameSite=None` cookie set by the API from inside the `tauri.localhost` page is a third-party cookie.
- WebView2 tracking prevention is on by default at level **Balanced**, stored per profile in the user data folder. It can be turned off with `CoreWebView2EnvironmentOptions.EnableTrackingPrevention = false` or `PreferredTrackingPreventionLevel = None` ([EnableTrackingPrevention](https://learn.microsoft.com/en-us/dotnet/api/microsoft.web.webview2.core.corewebview2environmentoptions.enabletrackingprevention), [PreferredTrackingPreventionLevel](https://learn.microsoft.com/en-us/dotnet/api/microsoft.web.webview2.core.corewebview2profile.preferredtrackingpreventionlevel), [tracking-prevention levels](https://learn.microsoft.com/en-us/microsoft-edge/webview2/reference/winrt/microsoft_web_webview2_core/corewebview2trackingpreventionlevel)). Balanced targets known trackers on sites the user does not engage with ([Edge tracking prevention](https://learn.microsoft.com/microsoft-edge/web-platform/tracking-prevention)); our API is not a known tracker.
- I found **no Microsoft primary source** stating whether WebView2 blocks all third-party cookies by default. Tauri does not expose a third-party-cookie or tracking-prevention setting; its only Windows hook is `additionalBrowserArgs` (Chromium flags), and setting it replaces wry's default `--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection`, which must then be repeated ([docs.rs WebviewWindowBuilder](https://docs.rs/tauri/latest/tauri/webview/struct.WebviewWindowBuilder.html)). Community reports describe cookies breaking because the Tauri origin is its own site ([hoppscotch#4037](https://github.com/hoppscotch/hoppscotch/issues/4037)), which is secondary evidence only.
- **Unverified, needs a spike:** whether a `SameSite=None; Secure` (optionally `Partitioned`) cookie set by the API is stored and sent by WebView2 from `http://tauri.localhost` and from `https://tauri.localhost`. Also whether `http://tauri.localhost` counts as a secure context for that purpose; `useHttpsScheme` removes that question.

**Conclusion for this path:** cookie sessions through the webview's own `fetch` need, at minimum, `SameSite=None; Secure` on an HTTPS API plus the Tauri origin in `CORS_ORIGIN`, and they rely on WebView2 not blocking third-party cookies, which is not documented either way.

## 3. What `tauri-plugin-http` changes

Source: [plugin docs](https://v2.tauri.app/plugin/http-client/), [`Cargo.toml`](https://github.com/tauri-apps/plugins-workspace/blob/v2/plugins/http/Cargo.toml), [`src/commands.rs`](https://github.com/tauri-apps/plugins-workspace/blob/v2/plugins/http/src/commands.rs), [`src/lib.rs`](https://github.com/tauri-apps/plugins-workspace/blob/v2/plugins/http/src/lib.rs).

- `fetch` from `@tauri-apps/plugin-http` mirrors the Web Fetch API but sends the request from Rust (reqwest) through the plugin's `fetch`/`fetch_send`/`fetch_read_body` commands. The browser's CORS and SameSite rules do not apply: Rust is the client.
- Every URL must be allowed in a capability (`http:default` plus an `allow` URL list); the default grants no URLs.
- **Cookies:** the `cookies` feature is **on by default**. The plugin keeps one reqwest cookie jar (`cookie_store`), loads it at setup from a `.cookies` file in the app cache directory (`app_cache_dir()`), and writes it back on `RunEvent::Exit`. An unreadable jar is replaced by an empty one. The code shows **no encryption**: the refresh cookie would sit in plain text on disk, readable by anything running as the user. The jar is invisible to JavaScript (no `document.cookie`), so `httpOnly` is effectively honoured. A crash or kill before exit loses cookies set since the last start.
- **Origin:** without the `unsafe-headers` feature, `Origin`, `Cookie`, `Set-Cookie`, `Host`, `Content-Length` and `proxy-*`/`sec-*` headers set by the caller are dropped, and the plugin **adds an `Origin` derived from the webview URL** (`http://tauri.localhost` on Windows, `tauri://localhost` for the `tauri` scheme). With `unsafe-headers` the caller's `Origin` is kept (an empty one removes it).
- Because the request comes from Rust, our API's CORS check does not block it either way: a refused origin only loses the `Access-Control-*` headers, which Rust ignores. `CORS_ORIGIN` still matters for any request made by the webview's own `fetch`.
- The `api-client` calls the global `fetch`. Using the plugin means passing its `fetch` in (the client has no fetch option today) or replacing `globalThis.fetch` in the Tauri build.

## 4. Storing a refresh token on Windows (body-token path)

The API already supports the mobile path: the client stores `refreshToken` from the JSON body and sends it back in the body of `/auth/refresh` and `/auth/logout`. In Tauri the question is where to store it.

| Option | Where it lives on Windows | Protection | Notes |
| --- | --- | --- | --- |
| OS credential manager via the `keyring` crate (own small Tauri command, or the third-party `tauri-plugin-keyring-store`) | Windows Credential Manager, generic credential | Encrypted by the OS per user; readable by any process running as the same user. With `CRED_PERSIST_LOCAL_MACHINE` it survives logoff on this machine only; `CRED_PERSIST_ENTERPRISE` may roam ([CREDENTIALW](https://learn.microsoft.com/en-us/windows/win32/api/wincred/ns-wincred-credentialw)) | Blob limit `CRED_MAX_CREDENTIAL_BLOB_SIZE` = 2,560 bytes; a JWT refresh token fits. No official Tauri plugin; `keyring` 4.x is a maintained Rust crate ([docs.rs](https://docs.rs/keyring/latest/keyring/)). `tauri-plugin-keyring-store` is maintained by an individual, not the Tauri team. Closest to `expo-secure-store` on mobile. |
| `tauri-plugin-stronghold` (official) | An encrypted snapshot file, for example `vault.hold` in the app data dir, plus a salt file | Encrypted with a key derived (argon2 by default) from a **password the app must supply** ([plugin docs](https://v2.tauri.app/plugin/stronghold/)) | For a silent session restore the app must hard-code or derive the password, which reduces it to obfuscation. A Tauri discussion says Stronghold is no longer recommended and will be deprecated and removed in v3 ([discussion #7846](https://github.com/orgs/tauri-apps/discussions/7846), not an official release note). Heavy dependency, Rust >= 1.94. |
| `tauri-plugin-store` (official) | A JSON file (for example `store.json`) persisted on demand | The docs mention **no encryption** ([plugin docs](https://v2.tauri.app/plugin/store/)) | Equivalent to plain-text on disk. Same exposure as the HTTP plugin's `.cookies` file. |
| `localStorage` in the webview | WebView2 user data folder | No encryption, readable by any script in the page (XSS) | What the mobile dev-preview fallback does; not a secure store. Moves if `useHttpsScheme` changes. |

## Viable options (no choice made)

1. **Keep cookies in the webview.** Change the cookie to `SameSite=None; Secure` (maybe `Partitioned`), serve the API over HTTPS, add `http(s)://tauri.localhost` to `CORS_ORIGIN`. Smallest client change; depends on undocumented WebView2 third-party-cookie behaviour (spike needed) and changes the cookie for the browser dashboard too, unless set per surface.
2. **Cookies through `tauri-plugin-http`.** Route API calls through the plugin's Rust `fetch`; the current `SameSite=Lax` cookie works because there is no browser. Needs a capability allow-list and a way to inject `fetch` into `api-client`. The refresh cookie persists in plain text in the cache dir and only on clean exit.
3. **Body token in the OS credential manager.** Use the existing mobile path (`surface` stays `"web"` or a new desktop surface), store the token with `keyring` via a Tauri command. No cookie or CORS dependency for refresh; access-token calls from the webview still need the Tauri origin in `CORS_ORIGIN`. Needs a small Rust command or a third-party plugin.
4. **Body token in Stronghold or Store.** Same flow as 3, with weaker protection (Store: plain text) or an awkward password plus a likely deprecation (Stronghold).

## Open questions for the session-model ticket

- Spike: does WebView2 send a `SameSite=None; Secure` cookie from `http://tauri.localhost` and `https://tauri.localhost` to an HTTPS API?
- Should the desktop app be its own `ClientSurface`, so refresh sessions and cookie settings can differ from the browser dashboard?
- Should the API stop returning `refreshToken` in the JSON body to the `web` surface, as `authResponseSchema`'s comment says it already does?
