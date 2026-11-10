/**
 * English copy. This file defines the shape every other language must match.
 * Use GLOSSARY.md terms: Team, Pitch, Booking, Game Option, Format, Captain, Pitch Owner.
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
  },
  home: {
    overline: "Competitive amateur football · Algiers",
    headline: "Find a Team to beat.",
    lead: "FootConnect matches your Team with a fair opponent, books the Pitch and keeps the score honest.",
    comingSoon: "Coming soon to Algiers",
    ownerPrompt: "Own a Pitch?",
    ownerLink: "See FootConnect for Pitch Owners",
  },
  pitchOwners: {
    overline: "For Pitch Owners",
    headline: "Fill your Pitch with Teams that turn up.",
    lead: "Fixed-price Game Options, your day at a glance, and each Team's reliability before you confirm. Payment stays at your venue.",
    access: "FootConnect creates your account. Get in touch to request access.",
    backLink: "FootConnect for Players",
  },
  notFound: {
    headline: "Off the pitch.",
    lead: "This page doesn't exist.",
    homeLink: "Back to the home page",
  },
  footer: {
    tagline: "Book. Play. Rank up.",
    underConstruction: "Site under construction",
  },
};

export type Messages = typeof en;
