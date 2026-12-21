## What changes

<!-- What this does and why, in a few sentences. -->

Closes #

## How it was checked

<!-- What you ran and what you saw. Say what you didn't check. -->

- [ ] `pnpm typecheck && pnpm lint && pnpm test`
- [ ] API change: `pnpm --filter @footconnect/api test:integration`
- [ ] Client or shared package change: `pnpm gate:client`
- [ ] Player app change: checked in Expo Go on a real phone

## Before merging

- [ ] The base branch is `dev` (only a release goes into `main`)
- [ ] It uses the words in `GLOSSARY.md` and follows the ADRs, or says where it doesn't
- [ ] Docs are updated where behaviour, setup or vocabulary changed
- [ ] A migration, if there is one, works with the previous API version too
- [ ] There are no secrets or real people's data, including in screenshots

## Screenshots

<!-- Before and after, for anything visible. Delete this section if nothing is. -->
