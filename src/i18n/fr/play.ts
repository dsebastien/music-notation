/** French texts: the play bars, the copy and full screen controls, tabs and scores. */
export const frPlay = {
    // playback/block-bar.ts: the bar of a block's diagrams
    'playback.bar': 'Lecture',
    'playback.diagram': 'Diagramme',
    'playback.place': '({n} sur {total})',
    'playback.playItem': 'Lire : {name}',
    'playback.playAll': 'Tout lire à la suite',
    'playback.play': 'Lecture',
    'playback.stop': 'Arrêter',
    'playback.loading': 'Chargement des sons…',
    'playback.loading.name': 'Chargement des sons… Cliquer pour annuler',
    'playback.loop': 'Boucle',
    'playback.countIn': 'Décompte',
    'playback.click': 'Clic',
    'playback.sound': 'Son',
    'playback.guitar': 'Guitare',
    'playback.guitar.steel': 'Guitare (folk)',
    'playback.guitar.nylon': 'Guitare (classique)',
    'playback.guitar.clean': 'Guitare (son clair)',
    'playback.guitar.overdrive': 'Guitare (son saturé)',
    'playback.piano': 'Piano',
    'playback.simplify': 'Simplifier',
    'playback.simplified': 'Simplifié',
    'playback.simplify.hint': 'Afficher des accords plus faciles',
    'playback.simplified.hint': 'Afficher les accords écrits',
    'playback.tempo': 'Tempo (BPM)',
    'playback.unit.bpm': 'BPM',
    'playback.unit.ms': 'ms',
    'playback.strum': 'Grattage (ms entre les cordes)',
    'playback.dotted': 'compte des noires pointées',

    // playback/strum-bar.ts, picking-bar.ts, progression-bar.ts: the bars in time
    'playback.strumPattern.bar': 'Lire le motif de grattage',
    'playback.picking.bar': 'Lire le motif de picking',
    'playback.progression.bar': 'Lire les accords en rythme',
    'playback.progression.play': 'Lire en rythme',
    'playback.strumChoice': 'Grattage',
    'playback.strum.beats': 'À chaque temps',
    'playback.strum.bar': 'Une fois par mesure',
    'playback.strum.arpeggio': 'Arpège',
    'playback.strum.pattern': 'Motif',

    // playback/copy-image.ts
    'playback.copy.button': 'Copier comme image',
    'playback.copy.hint': 'Maj+clic copie tout le bloc',
    'playback.copy.bar': 'Image',
    'playback.copy.copied': 'Copié',
    'playback.copy.refused': "Autorisez l'accès au presse-papiers pour cette page, puis réessayez.",
    'playback.copy.unsupported':
        "Ce navigateur ne peut pas copier d'images : utilisez une version récente de Chrome, Edge, Safari ou Firefox.",
    'playback.copy.failed': "L'image n'a pas pu être créée.",

    // playback/full-screen.ts
    'playback.full.enter': 'Plein écran',
    'playback.full.exit': 'Quitter le plein écran',

    // playback/settings-panel.ts: the options you rarely change (#185)
    'playback.settings': 'Réglages',
    'playback.settings.changed': 'Réglages (certains diffèrent de ceux du bloc)',
    'playback.settings.reset': 'Réinitialiser',
    'playback.settings.resetTitle': "Revenir à ce que disent le bloc et l'application",

    // playback/controls.ts: a diagram redrawn for the other instrument
    'playback.redraw.sounds': '{heading} (sonne {chord})',
    'playback.redraw.guitar': '{name}, dessiné pour la guitare',
    'playback.redraw.piano': '{name}, dessiné pour le piano',

    // playback/engine.ts, tab/index.ts: the `engine:` line
    'playback.engine.invalid': 'engine: utilisez generaluser, sonivox ou light, reçu « {value} »',
    'playback.guitar.invalid':
        'guitar: utilisez steel, nylon, clean ou overdrive, reçu « {value} »',

    // tab/index.ts: the lines at the top of a tab or score block
    'tab.source.staves': 'staves: utilisez tab, score ou both, reçu « {value} »',
    'tab.source.layout': 'layout: utilisez page ou line, reçu « {value} »',
    'tab.source.hand': 'hand: utilisez left ou right, reçu « {value} »',
    'tab.source.names': 'names: utilisez on ou off, reçu « {value} »',
    'tab.source.tracks': 'tracks: utilisez des numéros de piste à partir de 1, reçu « {value} »',
    'tab.source.empty': 'Écrivez la musique en alphaTex, ou indiquez un fichier : {example}',

    // tab/index.ts: messages
    'tab.sound.loadFailed': 'Impossible de charger la banque de sons ({url})',
    'tab.error.at': 'ligne {line}, colonne {column} : ',
    'tab.error.textTab': 'Impossible de dessiner cette tablature en texte : {message}',
    'tab.error.fileRead': 'Impossible de lire « {file} » : {message}',
    'tab.error.fileMissing': 'Fichier « {file} » introuvable',
    'tab.error.fileUnknown':
        "Impossible de lire « {file} » : ce n'est pas un fichier de partition connu d'alphaTab",

    // tab/index.ts: the player bar
    'tab.player.cantPlay': 'Lecture impossible : {message}',
    'tab.player.workerBlocked': "la page a bloqué le moteur de sons d'alphaTab (son worker)",
    'tab.player.metronome': 'Métronome',
    'tab.player.pause': 'Pause',
    'tab.names': 'Noms des notes',
    'tab.follow': 'Suivre la musique',
    'tab.followPaused':
        'Suivre la musique (en pause pendant que vous faites défiler : lancez la lecture ou cliquez pour suivre de nouveau)',
    'tab.followPausedNote': 'en pause',

    // tab/position-bar.ts: the position bar (#99)
    'tab.position.label': 'Position dans le morceau',
    'tab.position.bar': 'Mesure {n} sur {count}',
    // tab/sections.ts: the parts of a song on the position bar (#99)
    'tab.parts.label': 'Parties',
    'tab.parts.part': '{name}, mesures {from} à {to}',
    'tab.parts.partBar': '{name}, mesure {n}',
    'tab.parts.pass': '{name}, passage {k} sur {count}',
    'tab.parts.from': '{name}, à partir de la mesure {n}',
    'tab.parts.gap':
        'Les parties ne couvrent pas le morceau : « {name} » commence à la mesure {n}. Ajoutez un \\section à la mesure 1.',
    'tab.parts.loop': 'Boucler {name}',

    // tab/range.ts: la plage de boucle (#98)
    'tab.range.bars': 'Mes. {from}-{to}',
    'tab.range.bar': 'Mes. {n}',
    'tab.range.many': 'mesures {from} à {to}',
    'tab.range.one': 'mesure {n}',
    'tab.range.loop': 'Boucle : {bars}',
    'tab.range.selection': 'Sélection : {bars}',
    'tab.range.clear': 'Effacer la boucle',
    'tab.range.start': 'Début de la boucle',
    'tab.range.end': 'Fin de la boucle',
    'tab.range.at': 'Mesure {n}, temps {beat}',
    'tab.range.off': 'Boucle coupée : la mesure {n} est hors de la boucle, {bars}',
    'tab.range.offPart': 'Boucle coupée : {name} est hors de la boucle, {bars}',
    'tab.source.loop': 'loop: écrivez des mesures comme 5-8, ou un nom de partie, reçu « {value} »',
    'tab.source.loopBars': 'loop: ce morceau a les mesures 1 à {count}, reçu « {value} »',
    'tab.source.loopPart':
        "loop: aucune partie ne s'appelle « {value} » (les parties : {names}) ; écrivez l'une d'elles, ou des mesures comme 5-8",
    'tab.source.loopNoPart':
        "loop: ce morceau n'a pas de parties, écrivez des mesures comme 5-8, reçu « {value} »",
    'tab.range.keep': 'Garder',
    'tab.range.keepName': 'Garder cette boucle',
    'tab.range.keepTitle': 'Écrire loop: {value} en haut du bloc',

    // tab/index.ts: the view switch
    'tab.view.group': 'Vue',
    'tab.view.tab': 'Tablature',
    'tab.view.score': 'Partition',
    'tab.view.both': 'Les deux',
    'tab.view.whatTab': 'tablature',
    'tab.view.whatScore': 'notation standard',
    'tab.view.whatBoth': 'notation standard et tablature',
    'tab.view.drawAs': 'Afficher en {what}',
    'tab.view.drawAsWritten': 'Afficher en {what} (la ligne staves: du bloc)',
    'tab.view.drawAsDefault':
        "Afficher en {what} (valeur par défaut : le bloc n'a pas de ligne staves:)",
    'tab.view.keep': 'Conserver cette vue',
    'tab.view.keepTitle': 'Écrire staves: {staves} en haut du bloc',

    // tab/tempo.ts
    'tab.tempo.group': 'Tempo',
    'tab.tempo.slower': 'Plus lent',
    'tab.tempo.faster': 'Plus rapide',
    'tab.tempo.toPercent': 'Afficher la vitesse en pourcentage',
    'tab.tempo.toBpm': 'Afficher la vitesse en BPM',
    'tab.tempo.reset': 'Revenir à 100 %',
    'tab.tempo.inBpm': 'Tempo en BPM',
    'tab.tempo.inPercent': 'Vitesse en pourcentage',
    'tab.tempo.title': 'Tempo : {bpm} BPM, {percent} % de {tempo} BPM',
    'tab.tempo.speedTitle': 'Vitesse : {percent} %',

    // tab/mixer.ts: the track mixer (#96)
    'tab.source.trackList':
        '{key}: utilisez des numéros de piste à partir de 1, comme {example}, reçu « {value} »',
    'tab.source.trackRange': '{key}: cette partition a les pistes 1 à {count}, reçu « {value} »',
    'tab.mixer.tracks': 'Pistes',
    'tab.mixer.changed': 'Pistes (certaines diffèrent de celles du bloc)',
    'tab.mixer.resetTitle':
        'Revenir aux pistes du bloc : affichées comme le dit sa ligne tracks:, ses lignes mute: et solo:, volumes au maximum',
    'tab.mixer.track': 'Piste {n}',
    'tab.mixer.row': '{name}, {instrument}',
    'tab.mixer.pick': 'Afficher {name} seule',
    'tab.mixer.show': 'Afficher {name}',
    'tab.mixer.showLast': 'Afficher {name} (une piste reste affichée)',
    'tab.mixer.mute': 'Couper le son de {name}',
    'tab.mixer.solo': '{name} en solo',
    'tab.mixer.along': 'Jouer par-dessus : couper {name}, entendre le reste du groupe',
    'tab.mixer.alongBack': 'Arrêter de jouer par-dessus : {name} et le reste du groupe comme avant',
    'tab.mixer.alongOff': 'Arrêter de jouer par-dessus : entendre à nouveau {name}',
    'tab.mixer.notHeard': 'Inaudible',
    'tab.mixer.rowNotHeard': '{row}, inaudible',
    'tab.mixer.level': 'Volume de {name}',
    // tab/neck.ts : un manche ou un clavier qui suit la musique (#100)
    'tab.neck.fretboard': 'Manche',
    'tab.neck.keyboard': 'Clavier',
    'tab.neck.what': 'Manche de {name} : allume les notes quand elles sonnent',
    'tab.neck.whatKeys': 'Clavier de {name} : allume les notes quand elles sonnent',
    'tab.neck.left': ', pour gaucher',
    'tab.neck.mode': 'Notes allumées',
    'tab.neck.beat': 'Ce temps',
    'tab.neck.bar': 'Toute la mesure',
    'tab.instrument.drums': 'Batterie',
    'tab.instrument.voice': 'Voix',
    'tab.instrument.piano': 'Piano',
    'tab.instrument.chromatic': 'Percussions mélodiques',
    'tab.instrument.organ': 'Orgue',
    'tab.instrument.guitar': 'Guitare',
    'tab.instrument.bass': 'Basse',
    'tab.instrument.strings': 'Cordes',
    'tab.instrument.ensemble': 'Ensemble',
    'tab.instrument.brass': 'Cuivres',
    'tab.instrument.reed': 'Anches',
    'tab.instrument.pipe': 'Flûtes',
    'tab.instrument.lead': 'Synthé lead',
    'tab.instrument.pad': 'Nappe de synthé',
    'tab.instrument.effects': 'Effets de synthé',
    'tab.instrument.ethnic': 'Instrument du monde',
    'tab.instrument.percussive': 'Percussions',
    'tab.instrument.sound': 'Bruitages',
    'tab.instrument.nylon': 'Guitare classique',
    'tab.instrument.steel': 'Guitare folk',
    'tab.instrument.jazz': 'Guitare jazz',
    'tab.instrument.clean': 'Guitare électrique, son clair',
    'tab.instrument.muted': 'Guitare électrique, étouffée',
    'tab.instrument.overdrive': 'Guitare électrique, crunch',
    'tab.instrument.distortion': 'Guitare électrique, saturée',
    'tab.instrument.harmonics': 'Harmoniques de guitare',
    'tab.instrument.acousticBass': 'Basse acoustique',
    'tab.instrument.fingerBass': 'Basse électrique, aux doigts',
    'tab.instrument.pickBass': 'Basse électrique, au médiator',
    'tab.instrument.fretless': 'Basse fretless',
    'tab.instrument.slap': 'Basse slap',
    'tab.instrument.synthBass': 'Basse synthé'
} as const
