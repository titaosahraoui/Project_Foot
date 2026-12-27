# A proven address beats an unverified password

> **Status:** accepted on 27 December 2026, for Spec 20 (#296).

FootConnect has never verified email addresses, so an account with a password doesn't prove that its owner has that address. Google does prove it, for the addresses it runs: Gmail and Google Workspace.

So when someone signs in with Google and the address already has a password account, we ask for the password. If they know it, Google is added and both work. If they don't, Google's proof wins: Google is added, the old password is removed, and every other session is signed out.

Without this, someone could register your address first, wait for you to arrive with Google, and keep a working password to your account. It also gives a Gmail user a way back in after forgetting their password.

## Rules that follow

- Google and Apple accounts are matched by their permanent identifier, never by address. The address only matters the first time.
- When Google's proof wins, any other Google or Apple account that was connected goes too. Otherwise it would be a way back in for whoever had the address before.
- What counts is that the address was typed in at registration, not whether the account has a password now. A Player can add and remove passwords, and neither may shut the address's owner out nor open a proven account to a takeover. An account first opened with Google or Apple, or already taken over, is never handed over.
- An address Google doesn't run, such as a Yahoo address on a Google account, only gets the password path.
- Pitch Owner and Admin accounts are never connected or changed this way. They sign in on the dashboard with a password (ADR 0002).

## Considered Options

- **Connect automatically when the address matches**: the simplest, and unsafe for the reason above.
- **Always ask for the password**: safe, but it shuts out the real owner of the address when someone else registered it first, and there is no password reset.
- **Verify every address by email first**: better in the long run. It needs an email provider, which FootConnect doesn't have yet.
