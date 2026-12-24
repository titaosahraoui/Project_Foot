/**
 * English copy. This file defines the shape every other language must match.
 * Use GLOSSARY.md terms: Team, Pitch, Booking, Game Option, Format, Slot, Captain, Pitch Owner, Strength.
 * Content rules (ADR 0003): shipped behaviour only, which includes Player Elo, Strength and Divisions. No
 * invented totals or testimonials. Numbers appear only as interface examples, and are labelled as examples.
 */
export const en = {
  meta: {
    homeTitle: "FootConnect: find a Team to beat",
    pitchOwnersTitle: "FootConnect for Pitch Owners",
    notFoundTitle: "Page not found | FootConnect",
    /** Descriptions show under the title in search results and link previews: about 150 characters. */
    homeDescription:
      "Competitive amateur football in Algiers. FootConnect finds your Team a fair opponent, lets you book the Pitch and keeps the score honest.",
    pitchOwnersDescription:
      "Booking requests from Teams that have already agreed a match, fixed-price Game Options, and payment at your Pitch. FootConnect creates your account.",
    notFoundDescription: "This page doesn't exist. Go back to the FootConnect home page.",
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
          body: "FootConnect recommends nearby Teams with a close Strength. One Captain sends a challenge, the other accepts.",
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
          body: "A verified result moves both Teams' Elo and records, and the Elo of the Players in their Lineups. Then you find the next opponent.",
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
          body: "Each recommendation shows the Team's Strength, the distance and its reliability. Strength is the average Elo of a Team's best Players.",
          title: "Opponents",
          challenge: "Challenge",
          teams: [
            { name: "Atlas Hydra", detail: "Strength 1\u00a0040 · 2\u00a0km · Reliability\u00a096%" },
            { name: "Kouba Nord", detail: "Strength 985 · 4\u00a0km · Reliability\u00a091%" },
            { name: "Bab Ezzouar Sept", detail: "Strength 1\u00a0012 · 6\u00a0km · New" },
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
          title: "Teams and Players are rated",
          body: "Each Team and each Player has an Elo, and only a verified result moves it. A Team shows as Unranked until its first verified match.",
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
    hero: {
      overline: "For Pitch Owners",
      headline: "Fill your Pitch with Teams that turn up.",
      lead: "FootConnect brings you Booking requests from Teams that have already agreed a match. You confirm, they play, and they pay at your Pitch.",
      benefitsLink: "See what you get",
    },
    preview: {
      note: "Illustrative screens with example data.",
      title: "Today · Friday",
      matches: [
        {
          time: "18:00",
          teams: "Atlas Hydra · Kouba Nord",
          gameOption: "5v5 · 60 min · 4 000 DZD",
          status: "Confirmed",
        },
        {
          time: "19:30",
          teams: "Casbah Cinq · Hussein Dey",
          gameOption: "5v5 · 60 min · 4 000 DZD",
          status: "Confirmed",
        },
      ],
      request: {
        label: "Requests",
        slot: "21:00 · 7v7 · 60 min · 6 000 DZD",
        teams: [
          { name: "Bab Ezzouar Sept", reliability: "Reliable · 94%" },
          { name: "El Biar Nord", reliability: "Reliable · 88%" },
        ],
        confirm: "Confirm",
        decline: "Decline",
      },
    },
    benefits: {
      overline: "What you get",
      headline: "A dashboard built around your day.",
      items: [
        {
          title: "Fixed-price Game Options",
          body: "You set each Game Option once: a Format, a Duration and a Price. Teams see the price before they send a Booking request.",
        },
        {
          title: "Your day at a glance",
          body: "Today lists the day's Bookings across your Pitches in order, with the Booking requests still waiting for your answer.",
        },
        {
          title: "Reliability before you confirm",
          body: "Every Booking request shows both Teams' reliability, which says whether they honour their Bookings. You confirm, or decline with a reason.",
        },
        {
          title: "Payment stays at your Pitch",
          body: "FootConnect takes no online payment. Teams pay you on site, the way they do now.",
        },
      ],
    },
    access: {
      overline: "How you get access",
      headline: "FootConnect creates your account.",
      lead: "There is no public sign-up. We get to know every Pitch before it joins the Algiers pilot.",
      steps: [
        {
          title: "Get in touch",
          body: "Write to us on WhatsApp or by email and tell us about your Pitch.",
        },
        {
          title: "We create your account",
          body: "A FootConnect Admin creates your Pitch Owner account and gives you a temporary password.",
        },
        {
          title: "Set up your Pitch",
          body: "Sign in to the dashboard, choose your own password, then add your Pitch, its Operating Hours and its Game Options.",
        },
      ],
    },
    contact: {
      headline: "Request access.",
      lead: "Tell us where your Pitch is and which Formats it hosts. We'll take it from there.",
      whatsapp: "Write on WhatsApp",
      email: "Send an email",
      /** `message` prefills the WhatsApp chat; `subject` prefills the email subject. */
      message: "Hello FootConnect, I have a Pitch in Algiers and I'd like a Pitch Owner account.",
      subject: "Pitch Owner account request",
      unavailable: "Contact details coming soon",
    },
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
