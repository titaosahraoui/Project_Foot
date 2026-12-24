import type { Messages } from "./en";

/**
 * French copy (default language). DRAFT: every line is to be reviewed by the repository owner before launch.
 * Glossary terms in French: Team = Équipe, Pitch = Terrain, Booking = Réservation de terrain is avoided in
 * favour of "réserver un terrain" as a verb ("demande" for a Booking request); Game Option = Formule,
 * Format = Format, Slot = Créneau, Captain = Capitaine, Pitch Owner = Propriétaire de terrain,
 * reliability = fiabilité, Strength = niveau, Lineup = composition, Unranked = Non classée,
 * Operating Hours = horaires d'ouverture, Duration = durée, Admin = administrateur FootConnect.
 */
export const fr: Messages = {
  meta: {
    homeTitle: "FootConnect : trouvez une équipe à battre",
    pitchOwnersTitle: "FootConnect pour les propriétaires de terrain",
    notFoundTitle: "Page introuvable | FootConnect",
    homeDescription:
      "Football amateur compétitif à Alger. FootConnect trouve à votre équipe un adversaire à son niveau, vous permet de réserver le terrain et veille à l'honnêteté du score.",
    pitchOwnersDescription:
      "Des demandes d'équipes qui ont déjà convenu d'un match, des formules à prix fixe et un paiement sur votre terrain. FootConnect crée votre compte.",
    notFoundDescription: "Cette page n'existe pas. Revenez à l'accueil de FootConnect.",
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
          body: "FootConnect recommande des équipes près de chez vous, d'un niveau proche. Un capitaine lance le défi, l'autre l'accepte.",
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
          body: "Un résultat vérifié fait évoluer l'Elo et le bilan des deux équipes, ainsi que l'Elo des joueurs de leurs compositions. Puis vous cherchez le prochain adversaire.",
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
          body: "Chaque recommandation affiche le niveau de l'équipe, la distance et sa fiabilité. Le niveau est l'Elo moyen des meilleurs joueurs d'une équipe.",
          title: "Adversaires",
          challenge: "Défier",
          teams: [
            { name: "Atlas Hydra", detail: "Niveau 1\u00a0040 · 2\u00a0km · Fiabilité\u00a096\u00a0%" },
            { name: "Kouba Nord", detail: "Niveau 985 · 4\u00a0km · Fiabilité\u00a091\u00a0%" },
            { name: "Bab Ezzouar Sept", detail: "Niveau 1\u00a0012 · 6\u00a0km · Nouvelle" },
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
          title: "Les équipes et les joueurs ont un Elo",
          body: "Chaque équipe et chaque joueur a un Elo, et seul un résultat vérifié le fait évoluer. Une équipe reste «\u00a0Non classée\u00a0» jusqu'à son premier match vérifié.",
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
    hero: {
      overline: "Pour les propriétaires de terrain",
      headline: "Remplissez votre terrain avec des équipes qui viennent.",
      lead: "FootConnect vous envoie les demandes d'équipes qui ont déjà convenu d'un match. Vous confirmez, elles jouent, et elles paient sur votre terrain.",
      benefitsLink: "Voir ce que vous obtenez",
    },
    preview: {
      note: "Écrans illustratifs, avec des données d'exemple.",
      title: "Aujourd'hui · vendredi",
      matches: [
        {
          time: "18:00",
          teams: "Atlas Hydra · Kouba Nord",
          gameOption: "5v5 · 60 min · 4 000 DZD",
          status: "Confirmé",
        },
        {
          time: "19:30",
          teams: "Casbah Cinq · Hussein Dey",
          gameOption: "5v5 · 60 min · 4 000 DZD",
          status: "Confirmé",
        },
      ],
      request: {
        label: "Demandes",
        slot: "21:00 · 7v7 · 60 min · 6 000 DZD",
        teams: [
          { name: "Bab Ezzouar Sept", reliability: "Fiable · 94 %" },
          { name: "El Biar Nord", reliability: "Fiable · 88 %" },
        ],
        confirm: "Confirmer",
        decline: "Refuser",
      },
    },
    benefits: {
      overline: "Ce que vous obtenez",
      headline: "Un tableau de bord pensé pour votre journée.",
      items: [
        {
          title: "Des formules à prix fixe",
          body: "Vous définissez chaque formule une fois : un format, une durée et un prix. Les équipes voient le prix avant d'envoyer leur demande.",
        },
        {
          title: "Votre journée en un coup d'œil",
          body: "La page Aujourd'hui réunit les créneaux réservés sur vos terrains, dans l'ordre, avec les demandes qui attendent encore votre réponse.",
        },
        {
          title: "La fiabilité avant de confirmer",
          body: "Chaque demande affiche la fiabilité des deux équipes, qui indique si elles honorent les terrains qu'elles réservent. Vous confirmez, ou vous refusez en donnant un motif.",
        },
        {
          title: "Le paiement reste sur votre terrain",
          body: "FootConnect n'encaisse aucun paiement en ligne. Les équipes vous paient sur place, comme aujourd'hui.",
        },
      ],
    },
    access: {
      overline: "Comment obtenir un accès",
      headline: "FootConnect crée votre compte.",
      lead: "Il n'y a pas d'inscription publique. Nous prenons le temps de connaître chaque terrain avant son entrée dans le pilote d'Alger.",
      steps: [
        {
          title: "Contactez-nous",
          body: "Écrivez-nous sur WhatsApp ou par e-mail et parlez-nous de votre terrain.",
        },
        {
          title: "Nous créons votre compte",
          body: "Un administrateur FootConnect crée votre compte de propriétaire de terrain et vous remet un mot de passe temporaire.",
        },
        {
          title: "Configurez votre terrain",
          body: "Connectez-vous au tableau de bord, choisissez votre mot de passe, puis ajoutez votre terrain, ses horaires d'ouverture et ses formules.",
        },
      ],
    },
    contact: {
      headline: "Demandez votre accès.",
      lead: "Dites-nous où se trouve votre terrain et quels formats il accueille. Nous nous occupons du reste.",
      whatsapp: "Écrire sur WhatsApp",
      email: "Envoyer un e-mail",
      message:
        "Bonjour FootConnect, j'ai un terrain à Alger et je souhaite un compte de propriétaire de terrain.",
      subject: "Demande de compte propriétaire de terrain",
      unavailable: "Coordonnées bientôt disponibles",
    },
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
