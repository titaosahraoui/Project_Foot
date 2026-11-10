import type { Messages } from "./en";

/**
 * French copy (default language). DRAFT: every line is to be reviewed by the repository owner before launch.
 * Glossary terms in French: Team = Équipe, Pitch = Terrain, Booking = Réservation de terrain is avoided in
 * favour of "réserver un terrain" as a verb; Game Option = Formule, Format = Format, Captain = Capitaine,
 * Pitch Owner = Propriétaire de terrain.
 */
export const fr: Messages = {
  meta: {
    homeTitle: "FootConnect : trouvez une équipe à battre",
    pitchOwnersTitle: "FootConnect pour les propriétaires de terrain",
    notFoundTitle: "Page introuvable | FootConnect",
  },
  nav: {
    home: "Joueurs",
    pitchOwners: "Propriétaires",
    languageSwitch: "Langue",
    homeAria: "Accueil FootConnect",
  },
  home: {
    overline: "Football amateur compétitif · Alger",
    headline: "Trouvez une équipe à battre.",
    lead: "FootConnect trouve à votre équipe un adversaire à son niveau, réserve le terrain et garantit un score honnête.",
    comingSoon: "Bientôt à Alger",
    ownerPrompt: "Vous avez un terrain ?",
    ownerLink: "Découvrir FootConnect pour les propriétaires",
  },
  pitchOwners: {
    overline: "Pour les propriétaires de terrain",
    headline: "Remplissez votre terrain avec des équipes qui viennent.",
    lead: "Des formules à prix fixe, votre journée en un coup d'œil et la fiabilité de chaque équipe avant de confirmer. Le paiement reste sur place.",
    access: "FootConnect crée votre compte. Contactez-nous pour demander un accès.",
    backLink: "FootConnect pour les joueurs",
  },
  notFound: {
    headline: "Hors du terrain.",
    lead: "Cette page n'existe pas.",
    homeLink: "Retour à l'accueil",
  },
  footer: {
    tagline: "Réservez. Jouez. Grimpez.",
    underConstruction: "Site en construction",
  },
};
