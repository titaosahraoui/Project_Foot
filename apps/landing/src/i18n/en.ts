/** A headed part of a page that is read, such as the privacy policy. */
export type LegalSection = { title: string; body: string; points: string[] };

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
    privacyTitle: "Privacy policy | FootConnect",
    deleteAccountTitle: "Delete your account | FootConnect",
    joinTitle: "You're invited to a Team | FootConnect",
    notFoundTitle: "Page not found | FootConnect",
    /** Descriptions show under the title in search results and link previews: about 150 characters. */
    homeDescription:
      "Competitive amateur football in Algiers. FootConnect finds your Team a fair opponent, lets you book the Pitch and keeps the score honest.",
    pitchOwnersDescription:
      "Booking requests from Teams that have already agreed a match, fixed-price Game Options, and payment at your Pitch. FootConnect creates your account.",
    privacyDescription:
      "What FootConnect stores about Players and Pitch Owners, why, who sees it, and what deleting an account erases and keeps.",
    deleteAccountDescription:
      "How to delete your FootConnect account, in the app or by writing to us, and what is erased and what stays.",
    joinDescription:
      "Open this link to join your Team on FootConnect, the app for competitive amateur football in Algiers.",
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
  privacy: {
    headline: "Privacy policy",
    lead: "What FootConnect stores about you, why, who sees it, and what happens when you delete your account.",
    updated: "Last updated: 29 December 2026",
    sections: [
      {
        title: "What you give us",
        body: "You give us most of what we store:",
        points: [
          "Your name, email and password. We store the password in a form that can't be read back.",
          "Your profile, if you fill it in: a link to a picture, a bio, your position, your skill level and the cities you play in.",
          "Your approximate location, if you tap Use my location. We round it to about a kilometre before saving it, and never store your exact position. You can remove it at any time.",
          "Your Teams: their name, logo and city, their Players, their saved Lineups and the invitations sent.",
          "What you write: messages on your availability and challenges, and the reasons you give when you cancel a Booking, replace a Lineup or dispute a score or an outcome.",
        ],
      },
      {
        title: "What we record while you play",
        body: "The app keeps the history that makes a match and its result trustworthy:",
        points: [
          "Your Team's availability, the area it searches from, its challenges and its Bookings, with their price and whether the Pitch Owner marked them as paid. You pay at the Pitch, so we never see a card or a bank account.",
          "Your matches, Lineups, submitted scores and results, your Elo and Division, and your Teams' Elo and reliability.",
          "Your Player code: six characters we give you, so that a Captain can invite you.",
          "The notifications we sent you and whether you read them.",
          "If you turn on notifications: your phone's address for receiving them, and which kinds you chose.",
          "Your sign-ins: which app, when it started and when it was last used.",
          "A copy of our answer to some of your requests, so that a request sent twice is handled once.",
          "Technical logs of requests to our service: the time, the page or action, your IP address and the type of device or app. Our host deletes them after 7 days.",
          "For about a minute, to stop people from guessing passwords: your IP address and email when you register or sign in, your IP address when the app renews your sign-in, and your account number when you give your password or invite a Player.",
        ],
      },
      {
        title: "Why we use it",
        body: "We use your data to run FootConnect, and for nothing else. We don't sell it and we show no advertising.",
        points: [
          "To sign you in and protect your account.",
          "To find opponents near your Team at a close Strength.",
          "To book a Pitch and tell everyone concerned what changed.",
          "To agree on a score, rate Teams and Players, and settle disputes.",
        ],
      },
      {
        title: "Who sees what",
        body: "Other people see only what they need to play with you:",
        points: [
          "Players signed in to the app can see your name, picture, position, Teams, Elo and the Lineups you played in.",
          "Other Teams see your Team's city and a distance rounded up to a whole kilometre, never your location.",
          "When you request a Booking as Captain, the Pitch Owner and the Players of both Teams can see your name and email.",
          "Your Team can read the message on its availability. Both Teams can read your challenge messages and the reasons you give, and the Pitch Owner can read the reasons about their Bookings and matches.",
          "FootConnect staff can see your data when they need to: to settle a dispute, answer you or fix a problem.",
          "Only you and FootConnect staff can see your bio, skill level, chosen cities, approximate location and Player code, unless you share the code yourself.",
        ],
      },
      {
        title: "Where it is stored",
        body: "Two companies host FootConnect for us. They store your data to provide that service, not for their own use.",
        points: [
          "Supabase hosts the database, in Ireland.",
          "Render runs the service, in Germany.",
          "If you turn on notifications, their text passes through Expo, then Apple or Google, to reach your phone.",
        ],
      },
      {
        title: "This website",
        body: "You can read this website without an account, and it sets no cookies.",
        points: [
          "Vercel hosts it and counts visits without cookies: the page, the site you came from, your country, region and city, and your type of device and browser.",
          "If you leave your email to hear about the launch, a form service passes it on to us. We use it for that one message.",
          "If you write to us by email or WhatsApp, we use what you send to answer you.",
        ],
      },
      {
        title: "If you are a Pitch Owner",
        body: "A FootConnect Admin creates your account. We store:",
        points: [
          "Your name, email and password, and your sign-ins.",
          "Your Pitches: name, address, position, photos, opening hours, closures, Game Options and prices. They are public, including the reason you give for a closure.",
          "Your answers to Booking requests, the outcomes and scores you submit, and your notes.",
          "To close your account, write to us.",
        ],
      },
      {
        title: "How long we keep it",
        body: "We keep your data for as long as you have an account. A Player can delete theirs at any time, in the app.",
        points: [],
      },
      {
        title: "What deleting your account erases",
        body: "These are erased at once, for good:",
        points: [
          "Your name, email, password, picture, bio, position, skill level, cities and location.",
          "Your sign-ins, your notifications, the invitations you received and our saved answers to your requests.",
          "Your messages and the reasons you wrote. If a dispute is still open, its reason stays until an Admin resolves it, then it's erased.",
        ],
      },
      {
        title: "What deleting your account keeps",
        body: "Some things belong to other people too, so they stay without your name. They show Deleted player instead, and only a random number links them together.",
        points: [
          "Availability and challenges, without your messages or the area you searched from.",
          "Bookings, matches, the Lineups you were in and the scores you submitted, because they are also the other Players' matches.",
          "Your Elo history, because other Players' Elo was calculated from it.",
          "Your Teams, with their name, logo and the invitations you sent for them. A Team with nobody left in it is archived, and its unanswered invitations are deleted.",
          "An empty account record, with the dates it was created and deleted, and your Player code. The code no longer finds anyone, and we keep it so that nobody else is given it.",
        ],
      },
      {
        title: "Your choices",
        body: "You stay in control of your data:",
        points: [
          "You can read and change your profile in the app.",
          "You can refuse the location permission. The app then searches from the centre of your city.",
          "You can ask us for a copy of your data, a correction or its deletion, by writing to us.",
        ],
      },
      {
        title: "Changes to this policy",
        body: "When what we store changes, we update this page and the date at the top.",
        points: [],
      },
    ] as LegalSection[],
    contact: {
      title: "Contact us",
      body: "For any question about your data, write to us.",
      subject: "My data on FootConnect",
    },
  },
  deleteAccount: {
    headline: "Delete your account",
    lead: "A Player can delete their FootConnect account at any time. It happens at once and can't be undone.",
    inApp: {
      title: "In the app",
      steps: [
        "Open the FootConnect app and sign in.",
        "Open the Profile tab.",
        "At the bottom, tap Delete account.",
        "If you are a Captain, choose who takes over each Team.",
        "Enter your password, tap Delete account and confirm.",
      ],
      note: "You can register again with the same email, but you start from zero.",
    },
    withoutApp: {
      title: "If you no longer have the app",
      body: "Write to us from the email address of your account, and say that you want it deleted. If you are a Captain, tell us who takes over each Team.",
      subject: "Delete my FootConnect account",
    },
    sections: [
      {
        title: "What is erased",
        body: "Your name, email, password, picture, bio, position, skill level, cities, location, sign-ins, notifications, received invitations, messages and the reasons you wrote. The reason in a dispute that is still open goes once an Admin resolves it. Technical logs go after 7 days.",
        points: [],
      },
      {
        title: "What stays, without your name",
        body: "Availability, challenges, Availability, challenges, Bookings, matches, Lineups, submitted scores and Elo history, because they also belong to the other Players. They show Deleted player instead of your name. An empty account record stays too, with your Player code, so that nobody else is given it. The code no longer finds anyone. An empty account record stays too.",
        points: [],
      },
      {
        title: "Your Teams",
        body: "If you are a Captain and your Team has other Players, one of them takes over as Captain. A Team with nobody else in it is archived, and its open challenges and upcoming Bookings are cancelled.",
        points: [],
      },
    ] as LegalSection[],
  },
  /** Where a Team link leads. The app is in English, so every language quotes its labels in English. */
  join: {
    headline: "You're invited to a Team",
    lead: "Open FootConnect to see the Team. You join only when you tap “Join this Team”.",
    codeLabel: "Team code",
    copy: "Copy",
    copied: "Copied.",
    copyFailed: "The code couldn't be copied. Select it and copy it yourself.",
    open: "Open FootConnect",
    withoutCode: {
      title: "This link has no Team code",
      body: "Ask your Captain for the Team link. It's in the app's Team tab, under “Invite your Team”. A Team code has eight characters, like K7M4-QX9P.",
    },
    withoutJavaScript:
      "Your Team code is the eight characters after the # in this page's address. In the FootConnect app, open the Team tab, tap “Have a Team code?” and enter it. If the address has no code, ask your Captain for the Team link.",
    noApp: {
      title: "Don't have the app yet?",
      afterSigningUp:
        "After signing up, open the Team tab, tap “Have a Team code?” and enter your Team code.",
    },
  },
  /** In place of the contact address, until there is one (`VITE_CONTACT_EMAIL`). */
  contactPending: "Our contact address will be published here before the app opens.",
  notFound: {
    headline: "Off the pitch.",
    lead: "This page doesn't exist.",
    homeLink: "Back to the home page",
  },
  footer: {
    description: "Competitive amateur football in Algiers. Payment happens at the Pitch.",
    navAria: "Footer",
    contact: "Contact",
    rights: "FootConnect · Algiers",
  },
};

export type Messages = typeof en;
