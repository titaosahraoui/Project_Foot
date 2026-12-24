# The marketing site is a separate static app that never calls the API

> **Note:** `apps/web` was replaced by the desktop app `apps/desktop` (ADR 0004, Spec 12). This record is kept as written.

> **Amended on 24 December 2026 (Spec 17, #241):** Player Elo and Divisions have shipped ([ADR 0007](0007-a-team-has-two-visible-numbers.md)), so the site may describe them. This replaces the ban below on individual player ratings and tiers. Invented totals and testimonials stay ruled out, and the numbers in an example stay labelled as examples.

The public site that presents FootConnect to Players and Pitch Owners lives in its own workspace app, `apps/landing`. It builds to static files, is deployed as its own project, and never imports `@footconnect/api-client` or `@footconnect/shared`. Its only shared dependency is `@footconnect/ui`, so it looks like the product. Anything a visitor submits (a "coming soon" email, a Pitch Owner enquiry) goes to a hosted form service, WhatsApp or email, not to the FootConnect API.

The site promotes only behaviour that has shipped, in `GLOSSARY.md` terms. It doesn't show individual player ratings, tiers, invented totals or testimonials.

We chose this so that a site deploy can never break the dashboard or the API, so the site stays fast and cacheable for visitors on mobile data in Algiers, and so that what the site promises is what the app does. The API's CORS allow-list and rate limits stay scoped to the two real clients.

## Considered Options

- **Pages inside the Next.js dashboard (`apps/web`)**: rejected because the dashboard serves signed-in Pitch Owners and Admins. Mixing in a public, animation-heavy site would couple their deploys and bundle budgets.
- **Email capture through a new API module**: rejected for now. Supabase is a test environment that gets reseeded, so real sign-ups would be at risk, and a public unauthenticated write endpoint adds abuse surface for little gain.
- **A hosted site builder (Framer, Webflow)**: rejected because the design tokens would be copied by hand and drift from `@footconnect/ui`.

## Consequences

- If the site ever needs live data (for example a real count of Teams in Algiers), that is a new decision: it would replace this ADR, not extend it.
- An ESLint rule in `apps/landing` blocks imports of the API client and shared contracts.
