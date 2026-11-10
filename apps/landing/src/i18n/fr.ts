import type { Messages } from "./en";

/**
 * French copy (default language). DRAFT: every line is to be reviewed by the repository owner before launch.
 * Glossary terms in French: Team = Équipe, Pitch = Terrain, Booking = Réservation de terrain is avoided in
 * favour of "réserver un terrain" as a verb ("demande" for a Booking request); Game Option = Formule,
 * Format = Format, Slot = Créneau, Captain = Capitaine, Pitch Owner = Propriétaire de terrain,
 * reliability = fiabilité, Unranked = Non classée.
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
    mainAria: "Principale",
    skipToContent: "Aller au contenu",
  },
  cta: {
    comingSoon: "Bientôt à Alger",
    emailLabel: "Votre e-mail",
    emailPlaceholder: "vous@exemple.com",
    submit: "Prévenez-moi",
    submitting: "Envoi…",
    note: "Un seul e-mail, à l'ouverture de l'application à Alger. Rien d'autre.",
    success: "C'est noté. Nous vous écrirons à l'ouverture de FootConnect à Alger.",
    invalid: "Cette adresse e-mail ne semble pas valide. Vérifiez-la et réessayez.",
    error: "Votre e-mail n'a pas pu être enregistré. Vérifiez votre connexion et réessayez.",
    storesLabel: "Télécharger l'application",
    appStore: "Télécharger dans l'App Store",
    playStore: "Disponible sur Google Play",
  },
  home: {
    hero: {
      overline: "Football amateur compétitif · Alger",
      headline: "Trouvez une équipe à battre.",
      lead: "FootConnect trouve à votre équipe un adversaire à son niveau, vous permet de réserver le terrain et veille à l'honnêteté du score.",
      howLink: "Voir comment ça marche",
    },
    loop: {
      overline: "Comment ça marche",
      headline: "Cinq étapes. Puis on rejoue.",
      steps: [
        {
          title: "Publiez vos disponibilités",
          body: "Votre capitaine indique quand votre équipe peut jouer, où, et dans quel format.",
        },
        {
          title: "Recevez des adversaires",
          body: "FootConnect recommande des équipes proches, à l'Elo voisin. Un capitaine lance le défi, l'autre l'accepte.",
        },
        {
          title: "Réservez un terrain",
          body: "Choisissez une formule et un créneau. Le propriétaire du terrain confirme, et vous payez sur place.",
        },
        {
          title: "Vérifiez le résultat",
          body: "Après le match, les deux capitaines et le propriétaire du terrain saisissent chacun le score.",
        },
        {
          title: "L'Elo est mis à jour",
          body: "Un résultat vérifié fait évoluer l'Elo et le bilan des deux équipes. Puis vous cherchez le prochain adversaire.",
        },
      ],
    },
    app: {
      overline: "L'application",
      headline: "Le jour du match, du début à la fin.",
      lead: "Une seule application pour votre équipe, du premier défi au score vérifié.",
      exampleNote: "Écrans illustratifs, avec des données d'exemple.",
      screens: {
        opponents: {
          caption: "Adversaires recommandés",
          body: "Chaque recommandation affiche l'Elo de l'équipe, la distance et sa fiabilité.",
          title: "Adversaires",
          challenge: "Défier",
          teams: [
            { name: "Atlas Hydra", detail: "Elo 1 040 · 2 km · Fiabilité 96 %" },
            { name: "Kouba Nord", detail: "Elo 985 · 4 km · Fiabilité 91 %" },
            { name: "Bab Ezzouar Sept", detail: "Elo 1 012 · 6 km · Nouvelle" },
          ],
        },
        booking: {
          caption: "Formules et créneaux",
          body: "Un prix fixe pour un format et une durée. Choisissez un créneau libre et envoyez votre demande.",
          title: "Réserver un terrain",
          gameOption: "5v5 · 60 min · 4 000 DZD",
          slotsLabel: "Créneaux · vendredi",
          slots: ["18:00", "18:30", "20:00", "21:30"],
          action: "Envoyer la demande",
        },
        result: {
          caption: "Résultats vérifiés",
          body: "Le score compte une fois vérifié. C'est seulement alors que l'Elo de votre équipe change.",
          title: "Résultat",
          status: "Vérifié",
          home: "Votre équipe",
          away: "Atlas Hydra",
          score: "3 – 2",
          parties: ["Capitaine", "Capitaine", "Propriétaire de terrain"],
          elo: "Elo +14",
        },
      },
    },
    fairPlay: {
      overline: "Fair-play",
      headline: "Un classement digne de confiance.",
      points: [
        {
          title: "Trois parties, un seul score",
          body: "Les deux capitaines et le propriétaire du terrain saisissent le score séparément, sans voir la saisie des autres. Si les scores restent inconciliables, un administrateur FootConnect examine le match.",
        },
        {
          title: "La fiabilité compte",
          body: "La fiabilité indique si une équipe honore les terrains qu'elle réserve. Jouer le match compte pour vous. Les annulations tardives et les absences comptent contre vous, et vos adversaires comme les propriétaires de terrain le voient.",
        },
        {
          title: "On classe les équipes, pas les individus",
          body: "L'Elo appartient à l'équipe. Une équipe reste « Non classée » jusqu'à son premier match vérifié.",
        },
      ],
    },
    formats: {
      overline: "Formats",
      headline: "Votre format est couvert.",
      exampleLabel: "Exemple de formule",
      note: "Chaque propriétaire de terrain fixe les formules et les prix de son terrain. Les montants affichés ici sont des exemples.",
      items: [
        { format: "5v5", name: "Cinq contre cinq", example: "5v5 · 60 min · 4 000 DZD" },
        { format: "7v7", name: "Sept contre sept", example: "7v7 · 60 min · 6 000 DZD" },
        { format: "11v11", name: "Onze contre onze", example: "11v11 · 90 min · 12 000 DZD" },
      ],
    },
    owners: {
      overline: "Vous avez un terrain ?",
      headline: "Remplissez votre terrain avec des équipes qui viennent.",
      points: [
        "Des formules à prix fixe pour chaque format",
        "La fiabilité de chaque équipe avant de confirmer",
        "Le paiement reste sur votre terrain",
      ],
      link: "FootConnect pour les propriétaires de terrain",
    },
    finalCta: {
      headline: "Réservez. Jouez. Grimpez.",
      lead: "Venez avec votre équipe. Nous trouvons l'adversaire.",
    },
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
    description: "Football amateur compétitif à Alger. Le paiement se fait sur place, au terrain.",
    navAria: "Pied de page",
    contact: "Contact",
    legal: "Conditions et politique de confidentialité : bientôt disponibles",
    rights: "FootConnect · Alger",
  },
};
