# Accounts hold exactly one Role, and only Admins create Pitch Owners

> **Note:** ADR 0004 replaced the Next.js web dashboard with a Windows Tauri desktop app (cutover: Spec 12, #131). In this ADR, "web dashboard" means that desktop app. The Role gate is unchanged.

Every account has exactly one Role: Player, Pitch Owner or Admin. A Pitch Owner is never also a Player, and someone who does both uses two accounts. Mobile registration is open but only creates Players. Pitch Owners are created only by an Admin, who gets a one-time temporary password that the owner must change at first login. The first Admin is bootstrapped by a command-line script. The web dashboard rejects Player accounts and the mobile app rejects Pitch Owner accounts. The API's role checks remain the real enforcement.

We chose this so that FootConnect vets every pitch on the platform during the Algiers pilot, and so that each app serves one audience. The `roles` column is still an array. That is deliberate headroom, not an invitation to allow multiple Roles: allowing more than one Role per account would need a new decision.

## Considered Options

- **Open self-signup for Pitch Owners on the web**: rejected because unvetted pitches would erode trust in Bookings during the pilot.
- **Emailed invite links**: deferred because no email delivery exists yet. The temporary password can be replaced by an invite flow later.
