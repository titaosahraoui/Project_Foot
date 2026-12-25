# Contributing

How a change gets from an idea to a release. New to the project? Start with the [onboarding guide](docs/onboarding.md).

## Branches

```mermaid
gitGraph
  commit id: "v1.0.0" tag: "v1.0.0"
  branch dev
  checkout dev
  commit id: "start"
  branch feat/17.1-example
  checkout feat/17.1-example
  commit id: "work"
  checkout dev
  merge feat/17.1-example id: "pull request"
  checkout main
  merge dev id: "release" tag: "v1.1.0"
```

| Branch           | Holds                                        | How it changes                      |
| ---------------- | -------------------------------------------- | ----------------------------------- |
| `main`           | Released code. Every release is a tag on it. | A release pull request from `dev`   |
| `dev`            | The next release. The default branch.        | Pull requests from working branches |
| Working branches | One change                                   | Your commits, branched from `dev`   |

Name a working branch `<type>/<short-name>`, with the slice number when there is one: `feat/16.4-team-tab`, `fix/challenge-expiry`, `docs/onboarding`, `chore/update-prisma`.

### Rules for `main` and `dev`

- Every change goes through a pull request. Nobody pushes directly.
- The `build`, `changes` and `desktop` checks pass before merging. A skipped `desktop` counts as passed: see [What CI runs](#what-ci-runs).
- Every review conversation is resolved.
- No force pushes, and neither branch can be deleted.

The rules are in [`.github/rulesets/protected-branches.json`](.github/rulesets/protected-branches.json). **GitHub enforces rules on a private repository only on a paid plan.** Until then, following them is up to us. To apply the file once the plan allows it:

```bash
gh api -X POST repos/{owner}/{repo}/rulesets --input .github/rulesets/protected-branches.json
```

The file asks for no approvals, because one maintainer can't approve their own pull request. When a second engineer joins, raise `required_approving_review_count` to 1.

## Making a change

1. **Start from an issue.** New behaviour needs a spec issue before code. A clear bug needs only a bug report.
2. **Branch from `dev`** and build only what the issue asks for.
3. **Follow the structure** in [`CLAUDE.md`](CLAUDE.md) and the words in [`GLOSSARY.md`](GLOSSARY.md). If your change contradicts a [decision](docs/adr/), say so in the issue first.
4. **Add tests** next to the code: unit tests for rules, integration tests for anything that touches the database.
5. **Update the docs** in the same pull request when behaviour, setup or vocabulary changes.
6. **Run the checks**, then open a pull request into `dev`.

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm --filter @footconnect/api test:integration   # API changes; needs Docker
pnpm gate:client                                  # client or shared package changes
```

For a Player app change, also check it in Expo Go on a real phone. For a dashboard flow, run `pnpm --filter @footconnect/desktop test:e2e` on Windows.

## What CI runs

[`ci.yml`](.github/workflows/ci.yml) runs on every pull request, and on every push to `dev` and `main`. A new push to a pull request cancels the run it replaces.

| Job       | What it does                                      | When                                                                     | Time                                                       |
| --------- | ------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------- |
| `build`   | Typecheck, lint, unit tests and builds, on Ubuntu | Always                                                                   | About 1 minute if no package changed, 3 if all of them did |
| `changes` | Decides whether `desktop` runs                    | Always                                                                   | Seconds                                                    |
| `desktop` | Debug installer and Rust tests, on Windows        | `apps/desktop/src-tauri`, an `@tauri-apps/*` version or `ci.yml` changed | About 7 minutes without a cache                            |

What keeps it fast, and what to preserve when you edit it:

- **Runs on `dev` fill the caches.** A pull request can only read caches saved by its own runs, its base branch or the default branch. Without the `dev` trigger, every pull request starts from nothing.
- **Turbo skips unchanged packages.** Their typecheck, tests and build come from the cache. If a task starts reading a file outside its own package, declare it in the task's `inputs` in `turbo.json`, or CI can reuse an outdated result.
- **Windows runs only when it can find something new.** `build` already checks the dashboard's frontend.
- **Only `dev` saves the Rust cache.** It is large, and copies saved by pull requests would push the shared ones out of the repository's 10 GB. GitHub also deletes a cache after 7 days without use.

Pull requests never build the optimised installer. That happens in `desktop-release.yml`, on a `desktop-v*` tag, so a problem only in that version shows up there.

## Commits and pull requests

- Write the subject as an instruction that says what changes, and link the issue: `Fix the Request sent swipe (#219)`.
- Start a slice's pull request title with its number: `[16.7] Booking flow`.
- Keep a pull request to one change. Say what changed, why, and how you checked it. Add screenshots for anything visible.
- Never commit a secret. See [`SECURITY.md`](SECURITY.md).

## Releases

The platform and the dashboard installer have separate versions and tags.

| Release             | Tag              | What it is                                      |
| ------------------- | ---------------- | ----------------------------------------------- |
| Platform            | `v1.2.0`         | A named state of the whole repository on `main` |
| Dashboard installer | `desktop-v0.2.0` | Starts the build of the Windows installer       |

Versions follow [semantic versioning](https://semver.org): the first number for a breaking change, the second for a feature, the third for a fix.

**To release the platform:**

1. On `dev`, move the changes under a new version in [`CHANGELOG.md`](CHANGELOG.md) and set the same version in the root `package.json`.
2. Open a pull request from `dev` into `main` titled `Release v<version>`. Merge it with a **merge commit**, not a squash, so the two branches keep the same history.
3. Tag the merge and publish the release:

   ```bash
   git fetch origin
   git tag -a v<version> origin/main -m "FootConnect v<version>"
   git push origin v<version>
   gh release create v<version> --verify-tag --prerelease --title "FootConnect v<version>" --notes "See CHANGELOG.md"
   ```

**Always mark a platform release as a pre-release.** The dashboard looks for updates in whichever release GitHub calls "latest", so that must always be a dashboard release.

Tagging doesn't deploy anything. The merge into `main` does: Render deploys the pilot API and applies pending migrations once CI passes. See [`docs/operations/pilot-api.md`](docs/operations/pilot-api.md#deploy). For the dashboard, see [CI, releases and updates](apps/desktop/AGENTS.md#ci-releases-and-updates).
