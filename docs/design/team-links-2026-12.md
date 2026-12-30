# Spec 24: Team invite links

> **Status:** approved by the owner on 28 December 2026. Tracked in #314. Vocabulary: `GLOSSARY.md`.
>
> **Built** in slices #330 to #333. This is the spec as it was approved; `docs/design.md` has the current rules. Links that open the app directly stay off until there is a domain (#333).

## Why

Getting a Team together is the first step of the loop, and the slowest.

- A Captain invites one Player at a time, by email or Player code.
- Each Player needs an account first, so the Captain has to explain the app, wait, then ask for the code.
- The Player isn't told about the invitation. It waits in the Team tab until they look.

A Team already has a group chat. One message there should be enough.

## Goals

- A Captain invites the whole Team with one message or one QR code.
- It works for someone who has never heard of FootConnect, and the Team is still waiting after they sign up.
- A Player is told when a Captain invites them personally.

## Non-goals

- Asking to join a Team without a link, or a public list of Teams.
- Links that invite to a match, or as a guest for one evening.
- Rewards for inviting.
- A QR scanner in the app. The phone's camera already does it.
- Sending the message for the Captain, or reading the phone's contacts.

## What would make this a failure

- A new Player installs the app and the invitation is lost.
- A link that leaked months ago still lets strangers in.
- Someone the Captain removed walks back in with the same link.
- A person joins a Team by opening a link, without agreeing.

## The word

For `GLOSSARY.md`:

**Team link**: A link that lets any Player join one Team until it expires. It carries the Team's **Team code**, which can also be typed.
_Avoid_: Invitation (which is for one Player), Player code, invite code

## Approaches considered

| Approach                                                | Trade-off                                                                                             |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **One Team link, and whoever has it can join (chosen)** | One tap for a group of friends. A leak is limited by the expiry, a reset and a message to the Captain |
| The same, but the Captain approves each Player          | Safer, but the whole Team waits on one person, ten times                                              |
| A link for each Player                                  | Nothing to leak, but it's the work we want to remove                                                  |

## Rules

1. Only the Captain can create, share or reset a Team link. A Team has one at a time.
2. It lasts 7 days. **New link** replaces it at once, and the old one stops working.
3. Its code has 8 characters, from the same set as Player codes and with no look-alikes: `K7M4-QX9P`. It's random and says nothing about the Team.
4. Opening a link or typing a code shows the Team first. The Player joins only by tapping **Join**.
5. Joining is immediate, as a member. The Captain is told.
6. An archived Team can't be joined. Someone already in the Team goes to its page.
7. When the Captain removes a Player, the link is reset. The Captain can still invite them personally.
8. A new Captain takes over the same link.
9. Joining also accepts a personal invitation to that Team, if one was waiting.

## What people see

**The Captain,** in the Team tab, above "Invite a Player"

```
Invite your Team
Anyone with this link can join.
Expires Sunday.

[ QR code ]     K7M4-QX9P

[ Share link ]
  Copy   ·   New link
```

**Share link** opens the phone's share sheet with "Join Atlas Hydra FC on FootConnect: https://…/en/join#K7M4QX9P. Or type the code K7M4-QX9P in the app."

A Captain whose Team has no other Player sees this first, right after creating the Team.

**The web page,** `/join` in French and `/en/join` in English

```
You're invited to a Team

      K7M4-QX9P      [ Copy ]

[ Open FootConnect ]

Don't have the app yet?
[ App Store ]  [ Google Play ]
After signing up, enter this code
in the Team tab.
```

- It doesn't name the Team, because the site never calls the API (ADR 0003). The message around the link does.
- The code is after a `#`, so it isn't sent to the web server or its logs.
- The stores show as today: badges once the app is live, "coming soon" until then.
- Without a code, it explains where to get one. It's left out of search engines and the sitemap.

**The Player**

```
        [ crest ]
     ATLAS HYDRA FC
  Algiers · 7 Players · Gold
     Captain: Amine K.

[ Join this Team ]
  Not now
```

- **Have a Team code?** is on the Team tab when the Player has no Team, and in Your Teams.
- **Signed out:** the app keeps the code while they sign in or create an account, for up to an hour, then shows the Team. "Where do you play?" comes first when it's due.
- **Not installed:** the phone can't carry the code through the store. The page shows it, and the empty Team tab asks for it.

| Problem                    | What it says                                                                   |
| -------------------------- | ------------------------------------------------------------------------------ |
| Expired, reset or mistyped | "This code doesn't work any more. Check it, or ask the Captain for a new one." |
| Archived Team              | The same words, so a code reveals nothing                                      |
| Too many tries             | "Too many tries. Wait a minute."                                               |

## New messages

| When                                    | Who                                                                  |
| --------------------------------------- | -------------------------------------------------------------------- |
| A Captain invites a Player personally   | That Player: "Atlas Hydra FC invited you" and it opens Invitations   |
| A Player joins, by link or by accepting | The Captain: "Yacine B. joined Atlas Hydra FC" and it opens the Team |

They go to the Inbox now, and as pushes once Spec 21 is switched on, in a fourth group, "Your Teams".

## How it fits the code

- **New `TeamLink`** in the `teams` module: Team (unique), code (unique), expiry. It doesn't record who made it, so deleting an account has nothing to erase.
- **Endpoints:** for the Captain, read, create and reset; for any signed-in Player, look up a code and join. The lookup sends the Team's name, city, Division, number of Players and its Captain's name.
- **Joining** locks the Team's row and reuses what accepting an invitation does, so someone who left can return, and two taps join once.
- **Rate limit:** 10 codes a minute for each Player, counted whether found or not.
- **QR code:** drawn in the app with `react-native-svg`, which is already installed. Dark on white, with a white edge, so cameras read it in the dark theme.
- **The site** gets one page in each language, like the others. It reads the code in the browser.
- **Strength** follows the roster, as today: a Player who joins counts from the next search.
- **Two ways to open the app:** a custom address, `footconnect://join`, works in any build of ours. A web link that opens the app directly needs a domain and signed builds, so it comes last.

## What can and can't be checked now

|                                          | Now                                               | Later, in [24.4]                    |
| ---------------------------------------- | ------------------------------------------------- | ----------------------------------- |
| Sharing, QR code, typing a code, joining | Expo Go on the owner's iPhone, in the local world |                                     |
| The web page                             | Any browser                                       |                                     |
| "Open FootConnect" on the page           | Not in Expo Go                                    | Needs our own build                 |
| A link that opens the app directly       |                                                   | Needs the domain and our own builds |

Typing the code always works, so the feature is complete without [24.4].

## Needed from the owner

- [ ] The marketing site's public address, set as `EXPO_PUBLIC_SITE_URL` in the app. Without it, the app shares only the code
- [ ] For [24.4]: a domain, the Apple Developer membership, and Android's signing fingerprint

## Documents to update

`GLOSSARY.md`, `docs/design.md` (Team and identity, the Team tab, notifications, security) and the privacy policy if its list of what others see changes.

## Slices

### [24.1] API: Team links and joining

- [ ] An expired, reset, wrong or archived Team's code gives the same answer
- [ ] Two joins at once make one membership, and a Player who left can return
- [ ] Removing a Player resets the link in the same transaction
- [ ] Joining while the Team is being archived never leaves an active member in it
- [ ] The invited Player and the Captain are each told once

### [24.2] App: share, enter a code, join

- [ ] Nobody joins without tapping Join
- [ ] A code survives creating an account, and the Team shows afterwards
- [ ] **On the owner's iPhone,** in the local world: share the link, read the QR code with the camera, and join from a second account by typing the code

### [24.3] Site: the Join page, and opening the app from it

- [ ] The page works in French and English, with and without a code, and without JavaScript it explains what to do
- [ ] The code appears in no request the page makes
- [ ] The app answers `footconnect://join` in its own builds

### [24.4] Links that open the app directly (for a human)

- [ ] On an iPhone and an Android phone, with the app installed, a link from WhatsApp opens the Team
- [ ] Without the app, it opens the page

Every slice also passes `pnpm typecheck && pnpm lint && pnpm test`, and the API integration tests or `pnpm gate:client` where it touches them.

## Release

One new table. Invitations by email and Player code stay as they are, and installed apps keep working.
