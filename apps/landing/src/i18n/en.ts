/**
 * English copy. This file defines the shape every other language must match.
 * Use GLOSSARY.md terms: Team, Pitch, Booking, Game Option, Format, Slot, Captain, Pitch Owner.
 * Content rules (ADR 0003): shipped behaviour only. No individual player ratings, tiers, invented totals
 * or testimonials. Numbers appear only as interface examples, and are labelled as examples.
 */
export const en = {
  meta: {
    homeTitle: "FootConnect: find a Team to beat",
    pitchOwnersTitle: "FootConnect for Pitch Owners",
    notFoundTitle: "Page not found | FootConnect",
  },
  nav: {
    home: "Players",
    pitchOwners: "Pitch Owners",
    languageSwitch: "Language",
    homeAria: "FootConnect home",
    mainAria: "Main",
    skipToContent: "Skip to content",
  },
  cta: {
    comingSoon: "Coming soon to Algiers",
    emailLabel: "Your email",
    emailPlaceholder: "you@example.com",
    submit: "Tell me at launch",
    submitting: "Sending…",
    note: "One email when the app opens in Algiers. Nothing else.",
    success: "You're on the list. We'll write when FootConnect opens in Algiers.",
    invalid: "That doesn't look like an email address. Check it and try again.",
    error: "We couldn't save your email. Check your connection and try again.",
    storesLabel: "Get the app",
    appStore: "Download on the App Store",
    playStore: "Get it on Google Play",
  },
  home: {
    hero: {
      overline: "Competitive amateur football · Algiers",
      headline: "Find a Team to beat.",
      lead: "FootConnect finds your Team a fair opponent, lets you book the Pitch and keeps the score honest.",
      howLink: "See how it works",
    },
    loop: {
      overline: "How it works",
      headline: "Five steps. Then you go again.",
      steps: [
        {
          title: "Publish availability",
          body: "Your Captain says when your Team can play, where, and at which Format.",
        },
        {
          title: "Get opponents",
          body: "FootConnect recommends nearby Teams with a close Elo. One Captain sends a challenge, the other accepts.",
        },
        {
          title: "Book a Pitch",
          body: "Pick a Game Option and a Slot. The Pitch Owner confirms the Booking, and you pay at the Pitch.",
        },
        {
          title: "Verify the result",
          body: "After the match, both Captains and the Pitch Owner each submit the score.",
        },
        {
          title: "Elo updates",
          body: "A verified result moves both Teams' Elo and records. Then you find the next opponent.",
        },
      ],
    },
    app: {
      overline: "The app",
      headline: "Match day, start to finish.",
      lead: "One app for your Team, from the first challenge to the verified score.",
      exampleNote: "Illustrative screens with example data.",
      screens: {
        opponents: {
          caption: "Recommended opponents",
          body: "Each recommendation shows the Team's Elo, the distance and its reliability.",
          title: "Opponents",
          challenge: "Challenge",
          teams: [
            { name: "Atlas Hydra", detail: "Elo 1 040 · 2 km · Reliability 96%" },
            { name: "Kouba Nord", detail: "Elo 985 · 4 km · Reliability 91%" },
            { name: "Bab Ezzouar Sept", detail: "Elo 1 012 · 6 km · New" },
          ],
        },
        booking: {
          caption: "Game Options and Slots",
          body: "A fixed price for a Format and a Duration. Choose a free Slot and send the Booking request.",
          title: "Book a Pitch",
          gameOption: "5v5 · 60 min · 4 000 DZD",
          slotsLabel: "Slots · Friday",
          slots: ["18:00", "18:30", "20:00", "21:30"],
          action: "Request Booking",
        },
        result: {
          caption: "Verified results",
          body: "The score counts once it is verified. Only then does your Team's Elo change.",
          title: "Result",
          status: "Verified",
          home: "Your Team",
          away: "Atlas Hydra",
          score: "3 – 2",
          parties: ["Captain", "Captain", "Pitch Owner"],
          elo: "Elo +14",
        },
      },
    },
    fairPlay: {
      overline: "Fair play",
      headline: "A rating you can trust.",
      points: [
        {
          title: "Three parties, one score",
          body: "Both Captains and the Pitch Owner submit the score separately, without seeing the others' entry. If the scores can't be reconciled, a FootConnect Admin reviews the match.",
        },
        {
          title: "Reliability counts",
          body: "Reliability shows whether a Team honours its Bookings. Playing the match counts for you. Late cancellations and no-shows count against you, and opponents and Pitch Owners see it.",
        },
        {
          title: "Teams are rated, not individuals",
          body: "Elo belongs to the Team. A Team shows as Unranked until its first verified match.",
        },
      ],
    },
    formats: {
      overline: "Formats",
      headline: "Your Format is covered.",
      exampleLabel: "Example Game Option",
      note: "Each Pitch Owner sets the Game Options and prices for their Pitch. The figures here are examples.",
      items: [
        { format: "5v5", name: "Five a side", example: "5v5 · 60 min · 4 000 DZD" },
        { format: "7v7", name: "Seven a side", example: "7v7 · 60 min · 6 000 DZD" },
        { format: "11v11", name: "Eleven a side", example: "11v11 · 90 min · 12 000 DZD" },
      ],
    },
    owners: {
      overline: "Own a Pitch?",
      headline: "Fill your Pitch with Teams that turn up.",
      points: [
        "Fixed-price Game Options for each Format",
        "Each Team's reliability before you confirm a Booking",
        "Payment stays at your Pitch",
      ],
      link: "FootConnect for Pitch Owners",
    },
    finalCta: {
      headline: "Book. Play. Rank up.",
      lead: "Bring your Team. We'll find the opponent.",
    },
  },
  pitchOwners: {
    overline: "For Pitch Owners",
    headline: "Fill your Pitch with Teams that turn up.",
    lead: "Fixed-price Game Options, your day at a glance, and each Team's reliability before you confirm. Payment stays on site.",
    access: "FootConnect creates your account. Get in touch to request access.",
    backLink: "FootConnect for Players",
  },
  notFound: {
    headline: "Off the pitch.",
    lead: "This page doesn't exist.",
    homeLink: "Back to the home page",
  },
  footer: {
    description: "Competitive amateur football in Algiers. Payment happens at the Pitch.",
    navAria: "Footer",
    contact: "Contact",
    legal: "Terms and privacy policy: coming soon",
    rights: "FootConnect · Algiers",
  },
};

export type Messages = typeof en;
