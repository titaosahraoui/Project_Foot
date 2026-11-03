# Pitches are priced by fixed-price Game Options, not an hourly rate

A Pitch Owner prices a Pitch as a list of Game Options. Each one is a Format, a Duration and a fixed Price, for example `5v5 · 60 min · 4 000 DZD`. A Booking picks exactly one Game Option and snapshots its Format, Duration and Price. We chose this over an hourly rate because pitch owners in Algiers quote a price per match ("a 5v5 costs X"), not per hour, and fixed prices need no rounding. This replaces the earlier single `hourlyRate` per Pitch, prorated by minute over a free 30–180 minute booking range, which the clients labelled inconsistently ("/hr" in one place, "per slot" in another).

## Consequences

- Slots are always calculated for a specific Game Option, because a Slot only exists where that option's Duration fits.
- Each Format offered in a Game Option must be one of the Pitch's Supported Formats.
- Existing Pitches need their `hourlyRate` migrated into at least one Game Option.
