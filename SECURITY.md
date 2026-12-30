# Security

## Report a problem

Tell the maintainer, [@titaosahraoui](https://github.com/titaosahraoui), directly and privately. Don't open an issue or a pull request that describes the problem or contains a secret.

Say what you found, where it is, how to reproduce it, and whether anyone else could already have used it.

## If a secret leaks

A secret that reached a commit, a log, a screenshot or a chat is no longer secret. Deleting it isn't enough, because git history keeps it.

1. **Change it first** at the provider: Supabase, Upstash, Render or GitHub.
2. Update every place that uses it.
3. Tell the maintainer what leaked, when, and what it gave access to.

## Handle secrets

- Keep local secrets in `.env`, which git ignores. `.env.example` lists the names and never a real value.
- `apps/mobile/.env` **is** committed. Anything in it, and any `EXPO_PUBLIC_*` or `VITE_*` value, ends up inside an app that users can open. Never put a secret there.
- Keep the pilot's credentials in the password manager and the Render dashboard. The pilot shares its Supabase project with local development, so a `.env` that points there holds live credentials: use `pnpm local-world`, which needs none, unless your work needs the shared project.
- The dashboard's update-signing key has its own rules: see [updater key custody](apps/desktop/AGENTS.md#ci-releases-and-updates).

## Handle personal data

- Use seeded accounts for screenshots, tests and demos, never real people.
- A Direct Booking holds the name and phone number of someone without an account. Only the Pitch's owner may see them, so keep them out of logs, notifications, issues and screenshots.
- Don't copy pilot data to a laptop or to the test environment.

## Supported versions

Only the latest release on `main` gets fixes.
