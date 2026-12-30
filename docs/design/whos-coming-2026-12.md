# Spec 22: Who's coming?

> **Status:** approved by the owner on 28 December 2026. Tracked in #312. Vocabulary: `GLOSSARY.md`.
>
> **Built** in slices #322 to #325. This is the spec as it was approved; `docs/design.md` has the current rules.

## Why

A no-show costs a Team its reliability, but nothing helps a Captain prevent one.

- Only the two Captains are told about a match. Other Players find out in a group chat.
- The Captain can't see who will turn up without asking each Player.
- Player Elo moves for everyone in the kept Lineup. When the match keeps the saved Lineup, a Player who said they couldn't come is rated anyway.

## Goals

- Every Player of both Teams learns about a match, and answers in one tap.
- The Captain sees who is in, who is out and who hasn't answered, early enough to act.
- A Player who said they're out isn't rated because the Captain forgot the Lineup.

## Non-goals

- Finding a Player from outside the Team.
- Asking for replies before a match exists.
- Points, penalties or a history of who answers. Reliability stays a Team's record.
- Checking who really turned up, or changing a Lineup after kick-off.
- Reasons for being out, comments or chat.

## What would make this a failure

- The other Team can see who is missing.
- A Player changes their reply after kick-off to avoid losing Elo.
- Players switch notifications off because we ask too often.
- A Captain who doesn't use this has more work than today.

## The word

For `GLOSSARY.md`:

**Reply**: A Player's answer to whether they'll play in a match: In or Out. Until they answer, they have no Reply.
_Avoid_: Attendance, RSVP, availability (a Team's window), Appearance (counted after the match)

## Approaches considered

| Approach                                                 | Trade-off                                                                |
| -------------------------------------------------------- | ------------------------------------------------------------------------ |
| **In or Out for each match, beside the Lineup (chosen)** | The Captain still sets the Lineup. A Team that ignores it plays as today |
| Players take a position themselves                       | Fewer steps, but the Captain loses the Lineup                            |
| Everyone counts as In unless they say Out                | Fewer taps, but silence looks like a yes, which is today's problem       |

## Rules

1. A match takes Replies from when it's scheduled until kick-off. After that they can only be read.
2. Every active member of either Team can reply, the Captain included, and can change it until kick-off.
3. The Captain can set a Player's Reply, for someone who answered by phone. The Player sees "Set by your Captain" and can change it.
4. A Player in both Teams can be In for one only. Saying In for one makes the other Out.
5. Only the Player's own Team sees Replies. The other Team and the Pitch Owner see nothing.
6. A Player who leaves the Team no longer counts. A Player who joins can reply.

### Replies and the Lineup

- **A Lineup the Captain sets always wins,** even with a Player who said Out. The app warns first.
- **When the match keeps the saved Lineup,** Players who are Out are dropped and their positions stay empty, as happens today for Players who have left. They get no Appearance and aren't rated.
- **No Reply changes nothing.** Those Players stay in the saved Lineup, so a Team that ignores Replies sees no difference.

This changes the kick-off rule from Spec 17. A Player could say Out to avoid a match they expect to lose, then play. We accept it: they also give up any gain and the Appearance, and nobody knows the result at that point.

## Who is told, and when

| When                            | Who                                                                   | Message                                                |
| ------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------ |
| The match is scheduled          | Every Player except the Captain, who already gets "Booking confirmed" | "Casbah United, Tue 20:00 at Hydra Arena. Are you in?" |
| 24 hours before                 | Players with no Reply                                                 | The same question                                      |
| 24 hours before                 | Each Captain                                                          | "5 in, 1 out, 2 no reply for Tuesday"                  |
| 2 hours before                  | Everyone except Players who are Out                                   | "Kick-off at 20:00, Hydra Arena"                       |
| A Player in the Lineup says Out | Their Captain                                                         | "Yacine B. is out. They were in your Lineup."          |

- "In the Lineup" means the one set for this match, or the saved one if none is set.
- The 24-hour messages are skipped when the match was scheduled less than 30 hours before kick-off.
- If the match is cancelled, every Player who was asked and isn't Out is told. The Captains already are.
- Before kick-off, a Player who isn't the Captain gets at most three messages about a match that goes ahead.

They arrive in the Inbox now, and as pushes in the "Match day" group once Spec 21 is switched on.

## What Players see

**Home's next match and the match page, before kick-off**

```
ATLAS HYDRA  v  CASBAH UTD
Tue 20:00 · Hydra Arena

Are you in?
[ ✓ In ]   [ Out ]
```

- The choice is shown by a white fill, a check and the word, never by colour alone and never lime.
- It changes at once, and goes back with a message if saving fails.

**Who's coming, a panel on the match page (own Team only)**

```
Who's coming        5 in · 1 out · 2 no reply

IN          Amine K. · Sofiane M. · …
OUT         Yacine B.
NO REPLY    Karim T. · Walid H.
```

- The Captain can tap a name to set In or Out.
- When fewer Players are In than the Format needs, the Captain sees "One short for 5v5".

**Setting the match's Lineup**

- Each Player shows In, Out or No reply. Players who are In come first, and Out last.
- A saved Lineup with someone Out opens with that position empty.
- Saving with someone Out asks once: "Yacine B. said Out. Keep them in the Lineup?"

## How it fits the code

- **New `MatchReply`:** match, Team, Player, In or Out, who set it, when. Unique per match, Team and Player. No row means no Reply. The `matches` module owns it, in a nested folder, `modules/matches/replies/`.
- **Endpoints:** read a Team's Replies for a match; set your own; as Captain, set a Player's. The match summary gains the viewer's own Reply and their Team's counts, as optional fields. The API never sends the other Team's.
- **Kick-off:** `keepLineupsAtKickOff` drops Out Players from the saved Lineup. Saving a Reply takes the same lock on the match, so one can't slip in after the Lineup is kept.
- **A saved Lineup with everyone Out** counts as no Lineup, as an empty one does today.
- **Jobs:** `match-reminder` at 2 hours stays and reaches more people. A new job runs at 24 hours. Both are rebuilt at startup. Recipients are worked out when the message is sent, so a Player who has just left gets none.
- **Notification types** start with `MATCH_`, so an installed app already shows them properly and opens the match.
- **Deleting an account** removes the Player's Replies explicitly.
- **Local world:** one coming match with a mix of Replies, and one where a Player in the saved Lineup is Out.

## Documents to update

`GLOSSARY.md` (Reply, and the Lineup entry's kick-off rule) and `docs/design.md` (match reminder, kick-off Lineup, Player Elo, Home and Match).

## Slices

### [22.1] API: Replies and the kept Lineup

- [ ] A Reply after kick-off is refused, also when it races the kick-off job
- [ ] The other Team's Players, both Captains included, can't read or infer a Team's Replies
- [ ] An Out Player in the saved Lineup isn't kept, gets no Appearance and isn't rated; with a Lineup the Captain set, they are
- [ ] A match without Replies keeps exactly the Lineup it keeps today

### [22.2] API: who is told

- [ ] Each message in the table goes once to the right people, also after a restart
- [ ] A match cancelled between two messages sends no later reminder
- [ ] A match scheduled 6 hours ahead sends no 24-hour message

### [22.3] App: In or Out, and Who's coming

- [ ] Replying takes one tap from Home
- [ ] The Captain can set a Reply, and the Player sees who set it
- [ ] Against an API without Replies, the panel and the question don't appear

### [22.4] App: Replies while setting the Lineup

- [ ] Out Players start outside the Lineup, and keeping one asks first
- [ ] **On the owner's iPhone,** in the local world: reply, set the Lineup around someone who is Out, and read the match page at a large text size

Every slice also passes `pnpm typecheck && pnpm lint && pnpm test`, and the API integration tests or `pnpm gate:client` where it touches them.

## Release

One new table. Installed apps get the new messages in their Inbox but can't answer until they're updated, which is why no Reply changes nothing.
