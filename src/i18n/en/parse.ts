/** English texts: blocks, theory, chord, chords, voicings. */
export const enParse = {
    'blocks.source.expected': 'Expected "key: value", got "{line}"',
    'blocks.source.strings':
        'strings: use string numbers from 1 (the highest) to {count}, e.g. 1-4',
    'blocks.caption.fingeringChordOnly':
        'caption: fingering is for chord blocks: use {choices} here',
    'blocks.caption.or': '{head} or {last}',
    'blocks.caption.formulaNeedsNotes':
        'caption: formula needs notes: add "scale:", "chord:" or "notes:", or use caption: tuning (a fretboard with only a tuning has no chord or scale)',
    'blocks.caption.useTuning':
        'caption: a fretboard with only a tuning takes tuning (what to change from standard) or none, got "{written}"',
    'blocks.caption.useAll':
        'caption: use fingering (the fingering in words), formula (notes and intervals), fingering, formula (both) or none, got "{written}"',
    'blocks.caption.useFormula':
        'caption: use formula (notes and intervals) or none, got "{written}"',
    'blocks.caption.useFretboard':
        'caption: use formula (notes and intervals), tuning (what to change from standard), formula, tuning (both) or none, got "{written}"',
    'blocks.noteSet.chordOrArpeggio': 'Use chord or arpeggio, not both',
    'blocks.noteSet.invalidRoot': 'Invalid root "{root}": use a note name, e.g. root: C',
    'blocks.noteSet.notAList': '"{head}" is not a list of notes: use e.g. notes: C Eb G',
    'blocks.noteSet.addNotesForRoot': 'Add the notes for the root: e.g. notes: C Eb G',
    'blocks.noteSet.addRoot': 'Add a root note: C {scale}',
    'blocks.noteSet.addSource': 'Add "scale:", "chord:" or "notes:"',
    'blocks.noteSet.rootListsOnlyScale':
        'root only applies to lists of notes (notes: C E G): a scale has its own root',
    'blocks.noteSet.rootListsOnlyChord':
        'root only applies to lists of notes (notes: C E G): a chord has its own root',
    'blocks.noteSet.unknownLabelsFingers':
        'Unknown labels "{value}": use notes, degrees, intervals, fingers or none',
    'blocks.noteSet.unknownLabels':
        'Unknown labels "{value}": use notes, degrees, intervals or none',
    'blocks.noteSet.invalidNotes': 'Invalid notes "{notes}"',
    'blocks.noteSet.unknownScale': 'Unknown scale "{scale}"',
    'blocks.noteSet.unknownChord': 'Unknown chord "{chord}"',
    'blocks.noteSet.notAScaleChordOrList': '"{head}" is not a scale, chord or list of notes',
    'blocks.noteSet.highlightNeedsIntervals':
        'highlight needs a scale, a chord or a root: a list of notes has no intervals (add e.g. root: C)',
    'blocks.noteSet.notInSet': '"{label}" isn\'t in {title}: use its intervals (R, b3, 5…)',
    'theory.key.needsSharps': '{name} needs {count} sharps: write {write}',
    'theory.key.needsFlats': '{name} needs {count} flats: write {write}',
    'theory.key.noSignature': 'no ♯ or ♭',
    'theory.harmonize.unknownScale':
        'Unknown scale "{text}": use e.g. key: G major, key: A harmonic minor or key: D dorian',
    'theory.harmonize.sevenNotes': 'harmonize needs a scale of 7 notes: {name} has {count}',
    'theory.harmonize.noNamedChord': 'not a named chord',
    'theory.harmonize.noFifth': 'no perfect fifth',
    'theory.harmonize.noFourthOrSecond': 'no perfect fourth or major second',
    'blocks.progression.yesNo': '{key} must be yes or no, got "{text}"',
    'blocks.progression.majorMinorKeys':
        'Progression keys are major or minor: write key: {tonic} major or key: {tonic} minor, got "{text}"',
    'blocks.progression.unknownKey':
        'Unknown key "{text}": use e.g. key: G, key: Em or key: F# minor',
    'blocks.progression.unread':
        'Didn\'t read "{token}": write roman numerals (I V vi IV, bVII, V7, V/V, I6, V65), Nashville numbers (1 5 6m 4) or chords (G D Em C)',
    'blocks.progression.harmonizeKind':
        'harmonize: write triads, sevenths, sus or power, got "{kind}"',
    'blocks.progression.harmonizeNothing':
        'harmonize: write triads, sevenths, sus or power, got nothing',
    'blocks.progression.harmonizeNoChords':
        'harmonize draws the chords of the scale: leave out the chords ({written})',
    'blocks.progression.addScale': 'Add the scale: e.g. key: A harmonic minor',
    'blocks.progression.transposeWhole':
        'transpose must be a whole number of semitones, e.g. transpose: -2',
    'blocks.progression.addChords':
        'Add the chords: e.g. I V vi IV with key: G, 1 5 6m 4, or G D Em C',
    'blocks.progression.addKey': 'Add the key: e.g. key: G or key: E minor',
    'blocks.progression.tempo': 'tempo: write beats a minute from {min} to {max}, got "{text}"',
    'blocks.progression.strum':
        'strum: write beats, bar, arpeggio or a strumming pattern (D DU UDU): {reason}',
    'blocks.progression.key': 'Key: {name}',
    'blocks.progression.blues': '(blues)',
    'blocks.progression.orKeys': '(or {list})',
    'blocks.progression.leftOut': 'Left out: {list}',
    'blocks.progression.leftOutDegree': 'degree {degree} ({note}), {reason}',
    'blocks.progression.unknownInstrument':
        'Unknown instrument "{instrument}": use guitar or piano',
    'blocks.progression.numerals': 'numerals: use roman, nashville or none, got "{style}"',
    'blocks.progression.voiceLeadingPiano': 'voice-leading is for piano: add instrument: piano',
    'blocks.progression.pianoOnly': '{key} is for piano chords: add instrument: piano',
    'blocks.progression.voiceLeadingHands':
        'voice-leading goes with hands: left+right (a left-hand bass under each chord), not left or right alone',
    'blocks.progression.voiceLeadingOrKey': 'Use voice-leading or {key}, not both',
    'blocks.progression.addChordsAfterShared':
        'Add the chords after the shared settings, after a "---" line',
    'blocks.progression.maxChords': 'At most {max} chords per block, found {count}',
    'theory.chord.suggest': '{root}, {root}m, {root}7 or {spelled} {quality}',
    'blocks.render.maxStrings': 'At most {max} strings',
    'blocks.render.invalidRange': 'Invalid range "{text}": use e.g. C3-B4',
    'blocks.render.maxKeys': 'At most {max} keys: give a smaller range, e.g. range: C3-B5',
    'blocks.render.wholeFrom1': '{what} must be a whole number from 1, got "{text}"',
    'blocks.render.unrecognized': 'Didn\'t recognize "{written}": try {suggestions}',
    'blocks.render.rootForListsOnly':
        'root only applies to lists of notes on fretboards and keyboards (notes: C E G with root: C): a chord has its own root',
    'blocks.chord.capoNotPiano': 'capo is for guitar and other fretted instruments, not piano',
    'blocks.chord.pitchesGivenKeys':
        '{given} goes with a chord symbol: pitches are already the keys to play',
    'blocks.chord.autoNeedsSymbol':
        'fingering: auto goes with a chord symbol: write the fingers, e.g. 1 3 5',
    'blocks.chord.invalidPitches': 'Invalid pitches "{text}"',
    'blocks.chord.autoCovers':
        'fingering: auto covers triads and four-note chords (sevenths, sixths) in close position, and rootless and shell voicings one hand can reach: write the fingers, e.g. fingering: 1 2 3 4 5',
    'blocks.chord.addSymbolOrPitches': 'Add a chord symbol or "pitches:"',
    'blocks.chord.unknownInstrument':
        'Unknown instrument "{instrument}": use guitar or piano, or give a tuning',
    'blocks.chord.invalidFrets': 'Invalid frets "{text}": use e.g. x02220',
    'blocks.chord.nutAtCapo':
        'With frets-from: nut, every sounding fret is at the capo ({capo}) or above: write x for strings behind it',
    'blocks.chord.capoMaxFret': 'With capo {capo}, frets go up to {max}',
    'blocks.chord.fingersCount': '"{text}" has {fingers} fingers for {strings} strings',
    'blocks.chord.noVoicing': 'No voicing {n} found for "{symbol}": add "frets:"',
    'blocks.chord.addFretsFor': 'Add "frets:" for {symbol} (e.g. frets: x02220)',
    'blocks.chord.addSymbolAndFrets': 'Add a chord symbol and "frets:"',
    'blocks.chord.positionAboveLowest':
        'position {base} is above the lowest fretted note (fret {fret})',
    'blocks.chord.tuningStrings': 'The tuning has {tuning} strings, the frets {frets}',
    'blocks.chord.soundsTitle': '{sounding} ({shape} shape)',
    'blocks.chord.captionFormulaChord':
        'caption: formula needs a chord the library knows: add its symbol (e.g. symbol: A)',
    'blocks.chord.captionFormulaSet':
        'caption: formula needs a chord or a scale the library knows: add chord: or scale:',
    'blocks.chord.soundsTitleNeedsChord':
        'sounds: title needs a chord the library knows: add its symbol (e.g. symbol: A)',
    'blocks.chord.soundsNeedsCapo': 'sounds goes with a capo: add e.g. capo: 2',
    'blocks.chord.soundsYesNeedsChord':
        'sounds: yes needs a chord the library knows: add its symbol (e.g. symbol: A), or write the chord: sounds: B',
    'blocks.chord.soundsMismatch':
        'With capo {capo}, {shape} sounds {sounding}, not {value}: write sounds: {sounding} (or sounds: yes)',
    'blocks.chord.unknownLabels': 'Unknown labels "{text}": use fingers, intervals, notes or none',
    'blocks.chord.labelsNeedChord': 'labels: {value} needs a chord the library knows',
    'blocks.keyboard.autoBothAlone':
        'fingering: auto both draws two keyboards: put it in a block of its own, not in a --- row',
    'blocks.keyboard.fingersCount':
        'fingering has {fingers} fingers: {title} needs {needed}, one per note from the root up to the root above',
    'blocks.keyboard.fingersForNotes':
        'fingering has {fingers} fingers for {notes} notes: one finger per note, in the order written',
    'blocks.keyboard.keyTwice': 'A key is listed twice: one finger per key',
    'blocks.keyboard.pastRange':
        'The fingered notes go past the range: widen range: or leave it out',
    'blocks.keyboard.handTitleLeft': '{title}, left hand',
    'blocks.keyboard.handTitleRight': '{title}, right hand',
    'blocks.fretboard.invalidFrets': 'Invalid frets "{text}": use e.g. 5-8',
    'blocks.fretboard.tuningOnlyKey':
        '{key} needs notes: add "scale:", "chord:" or "notes:" (a fretboard with only a tuning draws its open strings)',
    'blocks.fretboard.maxFret': 'Frets go up to {max}',
    'blocks.fretboard.tuningOnlyFrets':
        'frets: a fretboard with only a tuning draws its open strings at fret {from}: start the frets there, e.g. frets: {from}-{to}',
    'blocks.fretboard.nutStartsAtCapo':
        'With frets-from: nut, frets start at the capo ({capo}) or above: e.g. frets: {capo}-{example}',
    'blocks.fretboard.numberingNeedsPosition':
        'numbering goes with a position: e.g. position: 1 or positions: all',
    'blocks.fretboard.positionsNeedSet':
        'Positions need a scale or a chord: e.g. scale: A minor or arpeggio: Am7',
    'blocks.fretboard.arpeggioCaged':
        'Arpeggios use CAGED shapes: position 1 to 5, or shape: E, D, C, A or G (not 3nps)',
    'blocks.fretboard.positionCount':
        '{title} has {count} {named} positions: use position 1 to {count}',
    'blocks.fretboard.positionNotFit':
        "{title}, position {n} doesn't fit in frets {from}-{to}: widen frets: or leave it out",
    'blocks.fretboard.rhythmNeedsExercise': 'rhythm goes with exercise: e.g. exercise: up-down',
    'blocks.fretboard.exerciseNeedsPosition':
        'exercise plays one position: add position: 1 (or shape: E)',
    'blocks.fretboard.invalidTempo':
        'Invalid tempo "{text}": use beats a minute from 20 to 240, e.g. tempo: 80',
    'blocks.fretboard.arpeggioTitle': '{name} arpeggio',
    'blocks.fretboard.fromMinor': ' (from {minor}m)',
    'blocks.fretboard.shapeTitle': '{name}, {shape} shape',
    'blocks.fretboard.threeNpsTitle': '{name}, 3nps {n}{from}',
    'blocks.fretboard.boxTitle': '{name}, box {n}{from}',
    'blocks.scalesFor.both': 'Use scales-for (chords) or scales-for-notes, not both',
    'blocks.scalesFor.findsItself': '{key} finds the scale itself: remove "{what}"',
    'blocks.scalesFor.addChords': 'Add the chords: e.g. scales-for: G D Em C',
    'blocks.scalesFor.addNotes': 'Add the notes: e.g. scales-for-notes: C D E G A',
    'blocks.scalesFor.unreadChords':
        'Didn\'t read the chords "{text}": use chord symbols, e.g. scales-for: G D Em C',
    'blocks.scalesFor.unreadNotes':
        'Didn\'t read the notes "{text}": use note names, e.g. scales-for-notes: C D E G A',
    'blocks.scalesFor.outside': ', {notes} outside',
    'blocks.scalesFor.bluesTitle':
        '{tonic} blues scale for {listed} (or {pentatonic}, {mixolydian})',
    'blocks.scalesFor.title': '{name} for {listed}{outside}',
    'chord.capo.fret': 'capo: use a fret from 1 to {max}, got "{text}"',
    'chord.capo.fretsFrom': 'frets-from: use capo (the default) or nut, got "{text}"',
    'theory.naming.write': 'naming: write letters, solfege or german',
    'theory.naming.writeDirective': 'naming: write {letters}, {solfege} or {german}',
    'chord.words.ordinalFirst': '1st',
    'chord.words.ordinalSt': '{n}st',
    'chord.words.ordinalNd': '{n}nd',
    'chord.words.ordinalRd': '{n}rd',
    'chord.words.ordinalTh': '{n}th',
    'chord.words.listAnd': '{head} and {last}',
    'chord.words.guitarIndex': 'Index',
    'chord.words.guitarMiddle': 'Middle',
    'chord.words.guitarRing': 'Ring',
    'chord.words.guitarPinky': 'Pinky',
    'chord.words.guitarThumb': 'Thumb',
    'chord.words.guitarFinger': 'Finger {finger}',
    'chord.words.pianoThumb': 'thumb',
    'chord.words.pianoIndex': 'index finger',
    'chord.words.pianoMiddle': 'middle finger',
    'chord.words.pianoRing': 'ring finger',
    'chord.words.pianoLittle': 'little finger',
    'chord.words.pianoFinger': 'finger {finger}',
    'chord.words.lowName': 'low {name}',
    'chord.words.highName': 'high {name}',
    'chord.words.stringNamed': 'the {name} string',
    'chord.words.stringsNamed': 'the {names} strings',
    'chord.words.stringNumberedNote': 'the {n} string ({note})',
    'chord.words.stringNumbered': 'the {n} string',
    'chord.words.capoFrom': 'Capo on the {fret} fret: frets count from the capo.',
    'chord.words.capoNut': 'Capo on the {fret} fret.',
    'chord.words.allMuted': 'Every string is muted: no note sounds.',
    'chord.words.strumSix': 'Strum all six strings.',
    'chord.words.strumAll': 'Strum every string.',
    'chord.words.strumFrom': 'Strum from {from}.',
    'chord.words.strumFromTo': 'Strum from {from} to {to}.',
    'chord.words.press': 'Press {string} at the {fret} fret.',
    'chord.words.fingerOn': '{finger} on {strings}, {fret} fret.',
    'chord.words.fingerBars': '{finger} bars the {fret} fret, strings {from} to {to}.',
    'chord.words.fingerAlsoOn': '{finger} also on {string}, {fret} fret.',
    'chord.words.muteOne': 'Mute {list}: let a fretting finger touch it lightly.',
    'chord.words.mutePlural': 'Mute {list}: let a fretting finger touch them lightly.',
    'chord.words.groupRingOpenOne': 'The {list} string rings open.',
    'chord.words.groupRingOpenPlural': 'The {list} strings ring open.',
    'chord.words.groupRingCapoOne': 'The {list} string rings at the capo.',
    'chord.words.groupRingCapoPlural': 'The {list} strings ring at the capo.',
    'chord.words.ringOpenOne': '{list} rings open.',
    'chord.words.ringOpenPlural': '{list} ring open.',
    'chord.words.ringCapoOne': '{list} rings at the capo.',
    'chord.words.ringCapoPlural': '{list} ring at the capo.',
    'chord.words.pianoFingerOn': '{finger} on {key}',
    'chord.words.pianoAlsoPlay': '{fingered}, and also play {list}',
    'chord.words.sentence': '{text}.',
    'chord.words.play': 'Play {list}.',
    'chord.words.leftHand': 'Left hand: {part}.',
    'chord.words.rightHand': 'Right hand: {part}.',
    'chord.transition.fingerIndex': 'index finger',
    'chord.transition.fingerMiddle': 'middle finger',
    'chord.transition.fingerRing': 'ring finger',
    'chord.transition.fingerPinky': 'pinky',
    'chord.transition.fingerThumb': 'thumb',
    'chord.transition.fingerOther': 'finger',
    'chord.transition.keep': "Keep your {finger} on {string}'s {fret} fret.",
    'chord.transition.slide': 'Slide your {finger} along {string} from fret {from} to {to}.',
    'chord.transition.moveUp': 'Move your hand up {shift} frets.',
    'chord.transition.moveDown': 'Move your hand down {shift} frets.',
    'chord.transition.lift': 'Lift all your fingers together and place them as one shape.',
    'chord.guitar.capoCaption': 'Capo {capo}',
    'chord.guitar.capoCaptionSounds': 'Capo {capo}, sounds {sounds}',
    'chord.guitar.diagram': 'Chord diagram',
    'chord.guitar.diagramTitled': '{title} chord diagram',
    'chord.guitar.rootOnString': 'The root is on string {list}.',
    'chord.guitar.rootOnStrings': 'The root is on strings {list}.',
    'chord.triads.rootPosition': 'root position',
    'chord.triads.firstInversion': '1st inversion',
    'chord.triads.secondInversion': '2nd inversion',
    'theory.formula.chord': '{written} ({root} {words}{bass}): {notes}.',
    'theory.formula.inTheBass': ', {bass} in the bass',
    'theory.formula.formula': 'Formula {formula}.',
    'theory.formula.alsoWritten': 'Also written {list}.',
    'theory.formula.scale': '{title}: {notes}.',
    'theory.formula.steps': 'Steps {steps}.',
    'chords.chart.chorus': 'Chorus',
    'chords.chart.bridge': 'Bridge',
    'chords.chart.tab': 'Tab',
    'chords.chart.grid': 'Grid',
    'chords.chart.key': 'Key {key}',
    'chords.chart.capo': 'Capo {capo}',
    'chords.chart.tempo': '{bpm} BPM',
    'chords.chart.transposed': 'Transposed {amount}',
    'chords.chart.simplified': 'Easier chords',
    'chords.chart.sounds': '{title} (sounds {sounding})',
    'chords.chart.moreNotDrawn': '{count} more chords not drawn (at most {max})',
    'chords.chart.missing': 'No diagram for {names}: give the shape with {how}',
    'chords.chart.howPiano': '{syntax} (semitones above the root, e.g. keys 0 4 7)',
    'chords.chart.howGuitar': '{syntax} (one fret per string, x for a muted one)',
    'chords.define.needsName': '{syntax} needs a chord name: e.g. {example}',
    'chords.define.baseFret':
        '{at}: base-fret takes one whole number from 1 to 24, e.g. base-fret 3',
    'chords.define.frets':
        '{at}: frets takes one value per string (2 to {max}): a fret from 0 to 24, or x for a muted string, e.g. frets x 0 2 2 1 0',
    'chords.define.keys':
        '{at}: keys takes semitones above the root, from 0 to {max}, e.g. keys 0 4 7',
    'chords.define.copy': '{at}: {word} takes the name of one chord, e.g. {word} Am',
    'chords.define.unknown':
        '{at}: unknown "{word}": use base-fret, frets, fingers, keys, copy, display or diagram',
    'chords.define.fingersCount':
        '{at}: fingers has {fingers} values for {strings} strings: give one per string (0 for none)',
    'chords.define.reaches': '{at}: the shape reaches fret {top}: frets go up to {max}',
    'chords.directive.diagrams': '{at}: use on, off, top or bottom',
    'chords.directive.simplify': '{at}: use yes or no',
    'chord.shape.open': 'Open',
    'chord.shape.caged': '{letter} shape',
    'chord.shape.cagedStrings': '{letter} shape (strings {strings})',
    'chord.shape.power': 'Power chord',
    'chord.shape.triad': 'Triad',
    'chord.shape.shell': 'Shell',
    'chord.shape.drop': 'Drop {n} (strings {strings})',
    'chord.shape.hendrix': 'Hendrix chord',
    'chord.shape.openBass': 'Open bass',
    'chord.shape.openStrings': 'Open strings',
    'chord.shape.strings': 'Strings {strings}',
    'blocks.function.tonic': 'tonic',
    'blocks.function.subdominant': 'subdominant',
    'blocks.function.dominant': 'dominant',
    'blocks.function.secondaryDominant': 'secondary dominant',
    'blocks.function.neapolitan': 'neapolitan',
    'blocks.function.borrowed': 'borrowed',
    'blocks.function.chromatic': 'chromatic',
    'blocks.function.tonicization': 'tonicization',
    'blocks.function.passing': 'passing',
    'theory.marks.characteristic': ', characteristic notes: {notes}',
    'theory.marks.different': ', different from the compared scale: {notes}',
    'theory.marks.chordTones': ', chord tones: {notes}'
} as const
