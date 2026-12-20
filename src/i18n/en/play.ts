/** English texts: the play bars, the copy and full screen controls, tabs and scores. */
export const enPlay = {
    // playback/block-bar.ts: the bar of a block's diagrams
    'playback.bar': 'Playback',
    'playback.diagram': 'Diagram',
    'playback.place': '({n} of {total})',
    'playback.playItem': 'Play {name}',
    'playback.playAll': 'Play all in turn',
    'playback.play': 'Play',
    'playback.stop': 'Stop',
    // playback/loading.ts: a first Play waits for its sounds (#183)
    'playback.loading': 'Loading the sounds…',
    'playback.loading.name': 'Loading the sounds… Click to cancel',
    'playback.loop': 'Loop',
    'playback.countIn': 'Count-in',
    'playback.click': 'Click',
    'playback.sound': 'Sound',
    'playback.guitar': 'Guitar',
    'playback.guitar.steel': 'Guitar (steel)',
    'playback.guitar.nylon': 'Guitar (nylon)',
    'playback.guitar.clean': 'Guitar (clean)',
    'playback.guitar.overdrive': 'Guitar (overdrive)',
    'playback.piano': 'Piano',
    'playback.simplify': 'Simplify',
    'playback.simplified': 'Simplified',
    'playback.simplify.hint': 'Show easier chords',
    'playback.simplified.hint': 'Show the chords as written',
    'playback.tempo': 'Tempo (BPM)',
    'playback.unit.bpm': 'BPM',
    'playback.unit.ms': 'ms',
    'playback.strum': 'Strum (ms between strings)',
    'playback.dotted': 'counts dotted quarters',

    // playback/strum-bar.ts, picking-bar.ts, progression-bar.ts: the bars in time
    'playback.strumPattern.bar': 'Play the strumming pattern',
    'playback.picking.bar': 'Play the picking pattern',
    'playback.progression.bar': 'Play the chords in time',
    'playback.progression.play': 'Play in time',
    'playback.strumChoice': 'Strum',
    'playback.strum.beats': 'On the beats',
    'playback.strum.bar': 'Once a bar',
    'playback.strum.arpeggio': 'Arpeggio',
    'playback.strum.pattern': 'Pattern',

    // playback/copy-image.ts
    'playback.copy.button': 'Copy as image',
    'playback.copy.hint': 'Shift+click copies the whole block',
    'playback.copy.bar': 'Image',
    'playback.copy.copied': 'Copied',
    'playback.copy.refused': 'Allow clipboard access for this page, then try again.',
    'playback.copy.unsupported':
        "This browser can't copy images: use a recent Chrome, Edge, Safari or Firefox.",
    'playback.copy.failed': "The image couldn't be made.",

    // playback/full-screen.ts
    'playback.full.enter': 'Full screen',
    'playback.full.exit': 'Exit full screen',

    // playback/settings-panel.ts: the options you rarely change (#185)
    'playback.settings': 'Settings',
    'playback.settings.changed': "Settings (some differ from the block's own)",
    'playback.settings.reset': 'Reset',
    'playback.settings.resetTitle': 'Back to what the block and the app say',

    // playback/controls.ts: a diagram redrawn for the other instrument
    'playback.redraw.sounds': '{heading} (sounds {chord})',
    'playback.redraw.guitar': '{name}, drawn for guitar',
    'playback.redraw.piano': '{name}, drawn for piano',

    // playback/engine.ts, tab/index.ts: the `engine:` line
    'playback.engine.invalid': 'engine: use generaluser, sonivox or light, got "{value}"',
    'playback.guitar.invalid': 'guitar: use steel, nylon, clean or overdrive, got "{value}"',

    // tab/index.ts: the lines at the top of a tab or score block
    'tab.source.staves': 'staves: use tab, score or both, got "{value}"',
    'tab.source.layout': 'layout: use page or line, got "{value}"',
    'tab.source.hand': 'hand: use left or right, got "{value}"',
    'tab.source.names': 'names: use on or off, got "{value}"',
    'tab.source.tracks': 'tracks: use track numbers from 1, got "{value}"',
    'tab.source.empty': 'Write the music in alphaTex, or give a file: {example}',

    // tab/index.ts: messages
    'tab.sound.loadFailed': "Couldn't load the soundfont ({url})",
    'tab.error.at': 'line {line}, column {column}: ',
    'tab.error.textTab': "Couldn't draw this text tab: {message}",
    'tab.error.fileRead': 'Couldn\'t read "{file}": {message}',
    'tab.error.fileMissing': 'Couldn\'t find the file "{file}"',
    'tab.error.fileUnknown': 'Couldn\'t read "{file}": not a score file alphaTab knows',

    // tab/index.ts: the player bar
    'tab.player.cantPlay': "Can't play: {message}",
    'tab.player.workerBlocked': "the page blocked alphaTab's sound engine (its worker)",
    'tab.player.metronome': 'Metronome',
    'tab.player.pause': 'Pause',
    'tab.names': 'Note names',
    'tab.follow': 'Follow the music',
    'tab.followPaused': 'Follow the music (paused while you scroll: Play or click to follow again)',
    'tab.followPausedNote': 'paused',

    // tab/position-bar.ts: the position bar (#99)
    'tab.position.label': 'Position in the song',
    'tab.position.bar': 'Bar {n} of {count}',
    // tab/sections.ts: the parts of a song on the position bar (#99)
    'tab.parts.label': 'Parts',
    'tab.parts.part': '{name}, bars {from} to {to}',
    'tab.parts.partBar': '{name}, bar {n}',
    // A part played twice: which pass; a pass that skips bars (alternate endings): its first.
    'tab.parts.pass': '{name}, pass {k} of {count}',
    'tab.parts.from': '{name}, from bar {n}',
    'tab.parts.gap':
        'The parts do not cover the song: "{name}" starts at bar {n}. Add a \\section at bar {first}.',
    // A part's loop icon (slice 4); a pass of a part played twice: "Loop Verse (2)".
    'tab.parts.loop': 'Loop {name}',

    // tab/range.ts: the loop range (#98)
    'tab.range.bars': 'Bars {from}-{to}',
    'tab.range.bar': 'Bar {n}',
    'tab.range.many': 'bars {from} to {to}',
    'tab.range.one': 'bar {n}',
    'tab.range.loop': 'Loop: {bars}',
    'tab.range.selection': 'Selection: {bars}',
    'tab.range.clear': 'Clear the loop',
    'tab.range.start': 'Loop start',
    'tab.range.end': 'Loop end',
    'tab.range.at': 'Bar {n}, beat {beat}',
    'tab.range.off': 'Loop off: bar {n} is outside {bars}',
    // The jump rule (slice 4): a part's name, as the list shows it ("Chorus (2)").
    'tab.range.offPart': 'Loop off: {name} is outside {bars}',
    // tab/loop-line.ts: the `loop:` line (slice 7); its values are never translated
    'tab.source.loop': 'loop: write bars such as 5-8, or a part name, got "{value}"',
    // Bars as printed: a pickup bar is bar 0.
    'tab.source.loopBars': 'loop: this song has bars {from} to {to}, got "{value}"',
    // The names a line can give, "–" when there are none.
    'tab.source.loopPart':
        'loop: no part is named "{value}" (parts: {names}); write bars such as 5-8, or a part name',
    'tab.range.keep': 'Keep',
    'tab.range.keepName': 'Keep loop: {value}',
    'tab.range.kept': 'Loop kept',

    // tab/trainer.ts and the count-in row: the speed trainer of a loop (#98)
    'tab.trainer': 'Speed trainer',
    'tab.trainer.start': 'Start',
    'tab.trainer.step': 'Step',
    'tab.trainer.every': 'Passes per step',
    'tab.trainer.target': 'Up to',
    'tab.trainer.less': 'Less',
    'tab.trainer.more': 'More',
    'tab.trainer.speed': 'Speed {value}',
    'tab.count.off': 'Off',
    'tab.count.start': 'At the start',
    'tab.count.pass': 'Every pass',

    // tab/index.ts: the view switch
    'tab.view.group': 'View',
    'tab.view.tab': 'Tab',
    'tab.view.score': 'Score',
    'tab.view.both': 'Both',
    'tab.view.whatTab': 'tablature',
    'tab.view.whatScore': 'standard notation',
    'tab.view.whatBoth': 'standard notation and tablature',
    'tab.view.drawAs': 'Draw as {what}',
    'tab.view.drawAsWritten': "Draw as {what} (this block's staves: line)",
    'tab.view.drawAsDefault': 'Draw as {what} (the default: the block has no staves: line)',
    'tab.view.keep': 'Keep this view',
    'tab.view.keepTitle': 'Write staves: {staves} at the top of the block',

    // tab/tempo.ts
    'tab.tempo.group': 'Tempo',
    'tab.tempo.slower': 'Slower',
    'tab.tempo.faster': 'Faster',
    'tab.tempo.toPercent': 'Show the speed in percent',
    'tab.tempo.toBpm': 'Show the speed in BPM',
    'tab.tempo.reset': 'Back to 100 %',
    'tab.tempo.inBpm': 'Tempo in BPM',
    'tab.tempo.inPercent': 'Speed in percent',
    'tab.tempo.title': 'Tempo: {bpm} BPM, {percent} % of {tempo} BPM',
    'tab.tempo.speedTitle': 'Speed: {percent} %',

    // tab/mixer.ts: the track mixer (#96)
    'tab.source.trackList': '{key}: use track numbers from 1, such as {example}, got "{value}"',
    'tab.source.trackRange': '{key}: this score has tracks 1 to {count}, got "{value}"',
    'tab.mixer.tracks': 'Tracks',
    'tab.mixer.changed': "Tracks (some differ from the block's own)",
    'tab.mixer.resetTitle':
        "Back to the block's own tracks: drawn as its tracks: line says, its mute: and solo: lines, full levels",
    'tab.mixer.track': 'Track {n}',
    'tab.mixer.row': '{name}, {instrument}',
    'tab.mixer.pick': 'Draw {name} alone',
    'tab.mixer.show': 'Draw {name}',
    'tab.mixer.showLast': 'Draw {name} (one track stays drawn)',
    'tab.mixer.mute': 'Mute {name}',
    'tab.mixer.solo': 'Solo {name}',
    'tab.mixer.along': 'Play along: mute {name}, hear the others',
    'tab.mixer.alongBack': 'Stop playing along: {name} and the others back as before',
    'tab.mixer.alongOff': 'Stop playing along: hear {name} again',
    'tab.mixer.notHeard': 'Not heard',
    'tab.mixer.rowNotHeard': '{row}, not heard',
    'tab.mixer.level': 'Level of {name}',
    // tab/neck.ts: a fretboard or a keyboard that follows the music (#100)
    'tab.neck.fretboard': 'Fretboard',
    'tab.neck.keyboard': 'Keyboard',
    'tab.neck.what': 'Fretboard of {name}: lights the notes as they sound',
    'tab.neck.whatKeys': 'Keyboard of {name}: lights the notes as they sound',
    'tab.neck.left': ', left-handed',
    'tab.neck.mode': 'Lit notes',
    'tab.neck.beat': 'This beat',
    'tab.neck.bar': 'Whole bar',
    'tab.instrument.drums': 'Drums',
    'tab.instrument.voice': 'Voice',
    'tab.instrument.piano': 'Piano',
    'tab.instrument.chromatic': 'Chromatic percussion',
    'tab.instrument.organ': 'Organ',
    'tab.instrument.guitar': 'Guitar',
    'tab.instrument.bass': 'Bass',
    'tab.instrument.strings': 'Strings',
    'tab.instrument.ensemble': 'Ensemble',
    'tab.instrument.brass': 'Brass',
    'tab.instrument.reed': 'Reeds',
    'tab.instrument.pipe': 'Flutes',
    'tab.instrument.lead': 'Synth lead',
    'tab.instrument.pad': 'Synth pad',
    'tab.instrument.effects': 'Synth effects',
    'tab.instrument.ethnic': 'World instrument',
    'tab.instrument.percussive': 'Percussion',
    'tab.instrument.sound': 'Sound effects',
    'tab.instrument.nylon': 'Nylon-string guitar',
    'tab.instrument.steel': 'Steel-string guitar',
    'tab.instrument.jazz': 'Jazz guitar',
    'tab.instrument.clean': 'Electric guitar, clean',
    'tab.instrument.muted': 'Electric guitar, muted',
    'tab.instrument.overdrive': 'Electric guitar, overdrive',
    'tab.instrument.distortion': 'Electric guitar, distortion',
    'tab.instrument.harmonics': 'Guitar harmonics',
    'tab.instrument.acousticBass': 'Acoustic bass',
    'tab.instrument.fingerBass': 'Electric bass, finger',
    'tab.instrument.pickBass': 'Electric bass, pick',
    'tab.instrument.fretless': 'Fretless bass',
    'tab.instrument.slap': 'Slap bass',
    'tab.instrument.synthBass': 'Synth bass'
} as const
