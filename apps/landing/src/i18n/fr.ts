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
    privacyTitle: "Politique de confidentialité | FootConnect",
    deleteAccountTitle: "Supprimer votre compte | FootConnect",
    joinTitle: "On vous invite dans une équipe | FootConnect",
    notFoundTitle: "Page introuvable | FootConnect",
    homeDescription:
      "Football amateur compétitif à Alger. FootConnect trouve à votre équipe un adversaire à son niveau, vous permet de réserver le terrain et veille à l'honnêteté du score.",
    pitchOwnersDescription:
      "Des demandes d'équipes qui ont déjà convenu d'un match, des formules à prix fixe et un paiement sur votre terrain. FootConnect crée votre compte.",
    privacyDescription:
      "Ce que FootConnect conserve sur les joueurs et les propriétaires de terrain, pourquoi, qui le voit, et ce que la suppression d'un compte efface et conserve.",
    deleteAccountDescription:
      "Comment supprimer votre compte FootConnect, dans l'application ou en nous écrivant, ce qui est effacé et ce qui reste.",
    joinDescription:
      "Ouvrez ce lien pour rejoindre votre équipe sur FootConnect, l'application de football amateur compétitif à Alger.",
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
  privacy: {
    headline: "Politique de confidentialité",
    lead: "Ce que FootConnect conserve sur vous, pourquoi, qui le voit, et ce qui se passe quand vous supprimez votre compte.",
    updated: "Dernière mise à jour\u00a0: 29 décembre 2026",
    sections: [
      {
        title: "Ce que vous nous donnez",
        body: "L'essentiel de ce que nous conservons vient de vous\u00a0:",
        points: [
          "Votre nom, votre e-mail et votre mot de passe. Le mot de passe est enregistré sous une forme qui ne permet pas de le relire.",
          "Votre profil, si vous le remplissez\u00a0: un lien vers une photo, une bio, votre poste, votre niveau de jeu et les villes où vous jouez.",
          "Votre position approximative, si vous appuyez sur «\u00a0Use my location\u00a0». Nous l'arrondissons à environ un kilomètre avant de l'enregistrer, et nous ne conservons jamais votre position exacte. Vous pouvez la supprimer à tout moment.",
          "Vos équipes\u00a0: leur nom, leur logo et leur ville, leurs joueurs, leurs compositions enregistrées et les invitations envoyées.",
          "Ce que vous écrivez\u00a0: les messages qui accompagnent vos disponibilités et vos défis, et les motifs que vous donnez pour annuler un terrain réservé, remplacer une composition ou contester un score ou un bilan de match.",
        ],
      },
      {
        title: "Ce que nous enregistrons quand vous jouez",
        body: "L'application garde l'historique qui rend un match et son résultat fiables\u00a0:",
        points: [
          "Les disponibilités de votre équipe, la zone où elle cherche, ses défis et les terrains qu'elle réserve, avec leur prix et l'indication du paiement par le propriétaire. Vous payez sur place\u00a0: nous ne voyons jamais de carte ni de compte bancaire.",
          "Vos matchs, compositions, scores saisis et résultats, votre Elo et votre division, ainsi que l'Elo et la fiabilité de vos équipes.",
          "Votre code joueur\u00a0: six caractères que nous vous attribuons, pour qu'un capitaine puisse vous inviter.",
          "Les notifications que nous vous avons envoyées, et si vous les avez lues.",
          "Si vous activez les notifications\u00a0: l'adresse de votre téléphone pour les recevoir, et les types que vous avez choisis.",
          "Vos connexions\u00a0: quelle application, quand elles ont commencé et quand elles ont servi pour la dernière fois.",
          "Une copie de notre réponse à certaines de vos demandes, pour qu'une demande envoyée deux fois ne soit traitée qu'une fois.",
          "Les journaux techniques des requêtes envoyées à notre service\u00a0: l'heure, la page ou l'action, votre adresse IP et le type d'appareil ou d'application. Notre hébergeur les supprime au bout de 7 jours.",
          "Pendant environ une minute, pour empêcher de deviner les mots de passe\u00a0: votre adresse IP et votre e-mail quand vous vous inscrivez ou vous connectez, votre adresse IP quand l'application renouvelle votre connexion, et votre numéro de compte quand vous donnez votre mot de passe ou invitez un joueur.",
        ],
      },
      {
        title: "Pourquoi nous les utilisons",
        body: "Vos données servent à faire fonctionner FootConnect, et à rien d'autre. Nous ne les vendons pas et nous n'affichons aucune publicité.",
        points: [
          "Pour vous connecter et protéger votre compte.",
          "Pour trouver des adversaires près de votre équipe, d'un niveau proche.",
          "Pour réserver un terrain et prévenir les personnes concernées de ce qui change.",
          "Pour établir un score, classer les équipes et les joueurs, et régler les litiges.",
        ],
      },
      {
        title: "Qui voit quoi",
        body: "Les autres ne voient que ce qu'il faut pour jouer avec vous\u00a0:",
        points: [
          "Les joueurs connectés à l'application peuvent voir votre nom, votre photo, votre poste, vos équipes, votre Elo et les compositions où vous avez joué.",
          "Les autres équipes voient la ville de votre équipe et une distance arrondie au kilomètre supérieur, jamais votre position.",
          "Quand vous demandez à réserver un terrain en tant que capitaine, le propriétaire du terrain et les joueurs des deux équipes peuvent voir votre nom et votre e-mail.",
          "Votre équipe peut lire le message de ses disponibilités. Les deux équipes peuvent lire les messages de vos défis et les motifs que vous donnez, et le propriétaire du terrain peut lire les motifs liés à ses créneaux et à ses matchs.",
          "L'équipe de FootConnect peut voir vos données quand c'est nécessaire\u00a0: pour régler un litige, vous répondre ou corriger un problème.",
          "Seuls vous et l'équipe de FootConnect pouvez voir votre bio, votre niveau de jeu, les villes choisies, votre position approximative et votre code joueur, sauf si vous partagez ce code vous-même.",
        ],
      },
      {
        title: "Où elles sont conservées",
        body: "Deux entreprises hébergent FootConnect pour nous. Elles conservent vos données pour fournir ce service, pas pour leur propre usage.",
        points: [
          "Supabase héberge la base de données, en Irlande.",
          "Render fait fonctionner le service, en Allemagne.",
          "Si vous activez les notifications, leur texte passe par Expo, puis par Apple ou Google, pour arriver sur votre téléphone.",
        ],
      },
      {
        title: "Ce site web",
        body: "Vous pouvez lire ce site sans compte, et il ne dépose aucun cookie.",
        points: [
          "Vercel l'héberge et compte les visites sans cookie\u00a0: la page, le site d'où vous venez, votre pays, votre région et votre ville, et votre type d'appareil et de navigateur.",
          "Si vous laissez votre e-mail pour être prévenu du lancement, un service de formulaire nous le transmet. Il ne sert qu'à ce message.",
          "Si vous nous écrivez par e-mail ou sur WhatsApp, ce que vous envoyez nous sert à vous répondre.",
        ],
      },
      {
        title: "Si vous êtes propriétaire de terrain",
        body: "Un administrateur FootConnect crée votre compte. Nous conservons\u00a0:",
        points: [
          "Votre nom, votre e-mail et votre mot de passe, ainsi que vos connexions.",
          "Vos terrains\u00a0: nom, adresse, position, photos, horaires d'ouverture, fermetures, formules et prix. Ces informations sont publiques, y compris le motif que vous donnez pour une fermeture.",
          "Vos réponses aux demandes, les bilans et les scores que vous saisissez, et vos notes.",
          "Pour fermer votre compte, écrivez-nous.",
        ],
      },
      {
        title: "Combien de temps",
        body: "Nous gardons vos données tant que vous avez un compte. Un joueur peut supprimer le sien à tout moment, dans l'application.",
        points: [],
      },
      {
        title: "Ce que la suppression du compte efface",
        body: "Ces données sont effacées immédiatement et définitivement\u00a0:",
        points: [
          "Votre nom, e-mail, mot de passe, photo, bio, poste, niveau de jeu, villes et position.",
          "Vos connexions, vos notifications, les invitations reçues et nos réponses enregistrées à vos demandes.",
          "Vos messages et les motifs que vous avez écrits. Si un litige est encore ouvert, son motif reste jusqu'à ce qu'un administrateur le règle, puis il est effacé.",
        ],
      },
      {
        title: "Ce que la suppression du compte conserve",
        body: "Certaines données appartiennent aussi à d'autres\u00a0: elles restent, sans votre nom. L'application affiche «\u00a0Deleted player\u00a0» à la place, et seul un numéro aléatoire les relie entre elles.",
        points: [
          "Les disponibilités et les défis, sans vos messages ni la zone où vous cherchiez.",
          "Les terrains réservés, les matchs, les compositions où vous étiez et les scores que vous avez saisis, car ce sont aussi les matchs des autres joueurs.",
          "L'historique de votre Elo, car l'Elo d'autres joueurs a été calculé à partir de lui.",
          "Vos équipes, avec leur nom, leur logo et les invitations que vous avez envoyées pour elles. Une équipe qui n'a plus aucun joueur est archivée, et ses invitations sans réponse sont supprimées.",
          "Une fiche de compte vide, avec ses dates de création et de suppression, et votre code joueur. Ce code ne permet plus de trouver personne, et nous le gardons pour qu'il ne soit attribué à personne d'autre.",
        ],
      },
      {
        title: "Vos choix",
        body: "Vous gardez la main sur vos données\u00a0:",
        points: [
          "Vous pouvez lire et modifier votre profil dans l'application.",
          "Vous pouvez refuser l'accès à la position. L'application cherche alors depuis le centre de votre ville.",
          "Vous pouvez nous écrire pour demander une copie de vos données, leur correction ou leur suppression.",
        ],
      },
      {
        title: "Modifications",
        body: "Quand ce que nous conservons change, nous mettons à jour cette page et la date indiquée en haut.",
        points: [],
      },
    ],
    contact: {
      title: "Nous contacter",
      body: "Pour toute question sur vos données, écrivez-nous.",
      subject: "Mes données sur FootConnect",
    },
  },
  deleteAccount: {
    headline: "Supprimer votre compte",
    lead: "Un joueur peut supprimer son compte FootConnect à tout moment. C'est immédiat et irréversible.",
    inApp: {
      title: "Dans l'application",
      steps: [
        "Ouvrez l'application FootConnect et connectez-vous.",
        "Ouvrez l'onglet «\u00a0Profile\u00a0».",
        "En bas de la page, appuyez sur «\u00a0Delete account\u00a0».",
        "Si vous êtes capitaine, choisissez qui prend la suite dans chaque équipe.",
        "Saisissez votre mot de passe, appuyez sur «\u00a0Delete account\u00a0», puis confirmez.",
      ],
      note: "Vous pourrez vous réinscrire avec le même e-mail, mais vous repartirez de zéro.",
    },
    withoutApp: {
      title: "Si vous n'avez plus l'application",
      body: "Écrivez-nous depuis l'adresse e-mail de votre compte, en indiquant que vous souhaitez le supprimer. Si vous êtes capitaine, dites-nous qui prend la suite dans chaque équipe.",
      subject: "Supprimer mon compte FootConnect",
    },
    sections: [
      {
        title: "Ce qui est effacé",
        body: "Votre nom, e-mail, mot de passe, photo, bio, poste, niveau de jeu, villes, position, connexions, notifications, invitations reçues, messages et les motifs que vous avez écrits. Le motif d'un litige encore ouvert est effacé quand un administrateur le règle. Les journaux techniques sont supprimés au bout de 7 jours.",
        points: [],
      },
      {
        title: "Ce qui reste, sans votre nom",
        body: "Les disponibilités, les défis, les terrains réservés, les matchs, les compositions, les scores saisis et l'historique d'Elo, car ils appartiennent aussi aux autres joueurs. L'application affiche «\u00a0Deleted player\u00a0» à la place de votre nom. Une fiche de compte vide reste aussi, avec votre code joueur, pour qu'il ne soit attribué à personne d'autre. Ce code ne permet plus de trouver personne.",
        points: [],
      },
      {
        title: "Vos équipes",
        body: "Si vous êtes capitaine et que votre équipe a d'autres joueurs, l'un d'eux devient capitaine. Une équipe où il n'y a personne d'autre est archivée, et ses défis ouverts et ses prochains créneaux réservés sont annulés.",
        points: [],
      },
    ],
  },
  join: {
    headline: "On vous invite dans une équipe",
    lead: "Ouvrez FootConnect pour voir l'équipe. Vous ne la rejoignez qu'en appuyant sur «\u00a0Join this Team\u00a0».",
    codeLabel: "Code d'équipe",
    copy: "Copier",
    copied: "Copié.",
    copyFailed: "Le code n'a pas pu être copié. Sélectionnez-le et copiez-le vous-même.",
    open: "Ouvrir FootConnect",
    withoutCode: {
      title: "Ce lien ne contient pas de code d'équipe",
      body: "Demandez le lien de l'équipe à votre capitaine. Il se trouve dans l'onglet «\u00a0Team\u00a0» de l'application, sous «\u00a0Invite your Team\u00a0». Un code d'équipe compte huit caractères, par exemple K7M4-QX9P.",
    },
    withoutJavaScript:
      "Votre code d'équipe, ce sont les huit caractères après le # dans l'adresse de cette page. Dans l'application FootConnect, ouvrez l'onglet «\u00a0Team\u00a0», appuyez sur «\u00a0Have a Team code?\u00a0» et saisissez-le. Si l'adresse ne contient pas de code, demandez le lien de l'équipe à votre capitaine.",
    noApp: {
      title: "Vous n'avez pas encore l'application\u00a0?",
      afterSigningUp:
        "Après votre inscription, ouvrez l'onglet «\u00a0Team\u00a0», appuyez sur «\u00a0Have a Team code?\u00a0» et saisissez votre code d'équipe.",
    },
  },
  contactPending: "Notre adresse de contact sera publiée ici avant l'ouverture de l'application.",
  notFound: {
    headline: "Hors du terrain.",
    lead: "Cette page n'existe pas.",
    homeLink: "Retour à l'accueil",
  },
  footer: {
    description: "Football amateur compétitif à Alger. Le paiement se fait sur place, au terrain.",
    navAria: "Pied de page",
    contact: "Contact",
    rights: "FootConnect · Alger",
  },
};
