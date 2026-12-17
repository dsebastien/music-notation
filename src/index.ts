export {
    renderBlock,
    LANGUAGES,
    isNotationLanguage,
    MAX_DIAGRAMS,
    type RenderResult
} from './render/render-block.js'
export {
    parseOrientation,
    parseHand,
    layoutDefaults,
    alignTitleLines,
    titleLines,
    titleLineWidth,
    MAX_TITLE_LINES,
    TITLE_LINE,
    type TitleLine,
    type Orientation,
    type Hand,
    type LayoutDefaults
} from './render/layout.js'
export type { RenderOptions, NotationLanguage } from './blocks/renderers.js'
export { STYLES, injectStyles } from './styles.js'
export {
    renderGuitarDiagram,
    parseFrets,
    parseFingers,
    baseFretOf,
    barreKind,
    isBarreVoicing,
    STANDARD_TUNING,
    capoCaption,
    type FrettedVoicing,
    type GuitarDiagramOptions
} from './chord/guitar.js'
export {
    soundingChord,
    soundsLike,
    fretsFromCapo,
    capoTuning,
    parseCapo,
    parseFretsFrom,
    MAX_CAPO,
    type FretsFrom
} from './chord/capo.js'
export {
    generateVoicings,
    fingerVoicing,
    voicingShape,
    MAX_GENERATED_STRINGS,
    type GeneratedVoicing,
    type VoicingOptions,
    type VoicingShape
} from './chord/generate.js'
export {
    sequenceOf,
    scaleRun,
    lengthOf,
    lightPlayer,
    pluckedString,
    pianoTone,
    DEFAULT_SEQUENCE,
    DEFAULT_STRUM,
    type NoteEvent,
    type NotePlayer,
    type PluckOptions,
    type PlayHandle,
    type PlayKind,
    type Sound,
    type SequenceOptions
} from './playback/player.js'
export { sampledPlayer, type SampledOptions } from './playback/sampled.js'
export { type Click, type ClickKind, type ClickSound } from './playback/click.js'
export { pageInstruments, type InstrumentSource } from './tab/instruments.js'
export { attachPlayback, type PlayOptions, type TimedBar } from './playback/controls.js'
export {
    ENGINES,
    chooseEngine,
    engineOf,
    engineOrder,
    pageEngine,
    type Engine
} from './playback/engine.js'
export {
    DEFAULT_GUITAR_TONE,
    GUITAR_PROGRAMS,
    GUITAR_TONES,
    guitarToneOf,
    pageGuitar,
    type GuitarTone
} from './playback/guitar-tone.js'
export {
    DEFAULT_REVERB,
    pageEffects,
    outputFor,
    type PlayEffects,
    type AmpOptions
} from './playback/effects.js'
export { volumeChanged } from './playback/live-volume.js'
export { attachCopy } from './playback/copy-image.js'
export {
    toSvgString,
    toPng,
    type ExportTheme,
    type SvgExportOptions,
    type PngExportOptions
} from './export/image.js'
export {
    followNotes,
    noteTargets,
    PLAYING_CLASS,
    START_WAIT,
    type Follower
} from './playback/follow.js'
export {
    transition,
    smoothProgression,
    type TransitionStep,
    type TransitionOptions,
    type ProgressionStep,
    type ProgressionOptions
} from './chord/transitions.js'
export {
    simplifyChord,
    easierChord,
    capoChoices,
    bestCapo,
    type EasierOptions,
    type EasierChord,
    type CapoOptions,
    type CapoShape,
    type CapoChoice
} from './chord/simplify.js'
export {
    fingeringInWords,
    type GuitarFingering,
    type PianoFingering
} from './chord/fingering-words.js'
export {
    triadVoicings,
    keyTriads,
    parseKey,
    inversionName,
    type Triad,
    type TriadOptions,
    type KeyTriad
} from './chord/triads.js'
export {
    renderKeyboard,
    parseKeyRange,
    keyRangeOf,
    type KeyboardOptions
} from './keyboard/keyboard.js'
export {
    pianoVoicing,
    pianoPitches,
    triadFingering,
    type PianoVoicing,
    type PianoVoicingOptions,
    type PianoVoicingStyle,
    type PianoHands,
    type RootlessForm,
    type ShellForm
} from './keyboard/piano-chord.js'
export { standardScaleFingering, scaleFingers, type ScaleHand } from './keyboard/scale-fingering.js'
export { renderFretboard, type FretboardOptions } from './fretboard/fretboard.js'
// Translations (#136): the language of the library's own texts.
export { languageOf, LANGUAGES_OF_TEXTS, type Language } from './i18n/language.js'
export { withLanguage } from './i18n/translate.js'
export {
    NAMINGS,
    parseNaming,
    namingOf,
    toLetters,
    lettersInBlock,
    quoteAsWritten,
    noteInNaming,
    chordInNaming,
    shownText,
    withNaming,
    type Naming,
    type BlockReading
} from './theory/naming.js'
export {
    ROOT_MARKS,
    rootMarkOf,
    parseRootMark,
    withRootMark,
    type RootMark
} from './render/root-mark.js'
export { chordFormula, scaleFormula } from './theory/formula.js'
export { descriptionOf } from './render/dom.js'
export {
    attachPick,
    type Pick,
    type PickAt,
    type PickLayer,
    type PickOptions,
    type PickResult
} from './render/pick.js'
export {
    parseTuning,
    tuningNames,
    nameOfTuning,
    tunings,
    similarTunings,
    retuneSteps,
    type TuningInfo,
    type TuningFamily,
    type TuningInstrument,
    type TuningRestring,
    type TuningOptions,
    type TuningListOptions,
    type RetuneStep
} from './fretboard/tuning.js'
export { retuneInWords, type RetuneOptions } from './fretboard/retune.js'
export {
    parseChordPro,
    parseLyrics,
    type Song,
    type Section,
    type Line,
    type Segment,
    type ChordDefinition
} from './chords/chordpro.js'
export {
    renderChart,
    chartChords,
    easierChart,
    type ChartChords,
    type ChartOptions,
    type EasierChart
} from './chords/chart.js'
export { chordsUsed } from './chords/chart-diagrams.js'
export { parseDefinition } from './chords/defines.js'
export { parseChord, type ParsedChord } from './theory/chord-symbol.js'
export {
    chromaOf,
    midiOf,
    nameOf,
    noteOf,
    isFlat,
    SHARP_NAMES,
    FLAT_NAMES
} from './theory/pitch.js'
export { transposeChord, transposeKey, keyPrefersFlats, keyMove } from './theory/transpose.js'
export type { KeyMove } from './theory/transpose.js'
export {
    chordNoteSet,
    scaleNoteSet,
    listNoteSet,
    emptyNoteSet,
    memberOf,
    labelOf,
    intervalLabel,
    type NoteSet,
    type NoteSetMember,
    type NoteLabel
} from './theory/note-set.js'
export type { VoicingLookup } from './voicings/index.js'
export { parseChordName, readChord, suggestChords } from './theory/chord-name.js'
export {
    detectChordFromFrets,
    detectChordFromPitches,
    type DetectedChord
} from './theory/detect.js'
export {
    scaleName,
    modesOf,
    scaleTypes,
    characteristicIntervals,
    isScaleWithoutRoot
} from './theory/scales.js'
export {
    scalePosition,
    neckPositions,
    isArpeggio,
    positionCount,
    CAGED_SHAPES,
    MAX_FRET,
    type Cell,
    type Numbering,
    type PositionOptions,
    type PositionSystem
} from './fretboard/positions.js'
export {
    exerciseTab,
    exerciseRun,
    exerciseTex,
    exercisePosition,
    parseDirection,
    parseRhythm,
    DEFAULT_EXERCISE_TEMPO,
    type ExerciseDirection,
    type ExerciseRhythm,
    type ExerciseNotes,
    type ExerciseOptions
} from './fretboard/exercise.js'
export {
    blockFromProperties,
    instrumentOf,
    DEFAULT_PROPERTY_NAMES,
    type PropertyNames,
    type Instrument
} from './blocks/properties.js'
export { textTabToAlphaTex } from './convert/text-tab.js'
export { chordSheetToChordPro } from './convert/chord-sheet.js'
export {
    parseStrum,
    formatStrum,
    countOf,
    parseTime,
    parseSubdivision,
    parseSwing,
    isCompound,
    MAX_STRUM_BARS,
    type StrumPattern,
    type StrumSlot,
    type Stroke,
    type Subdivision
} from './strum/pattern.js'
export { renderStrum, type StrumOptions } from './strum/render.js'
export { strumVoicing, DEFAULT_STRUM_CHORD } from './strum/voicing.js'
export {
    playStrum,
    runPasses,
    strumEvents,
    scoreOf,
    STRUM_VELOCITY,
    STRUM_STRESS,
    strumVelocity,
    tempoOf,
    type Pass,
    type PassMaker,
    type PlayStrumOptions,
    type StrumEventOptions,
    type StrumFollower,
    type StrumSettings,
    type StrumTiming,
    type StrumScore
} from './strum/play.js'
export {
    playProgression,
    progressionEvents,
    progressionPitches,
    runProgression,
    followTimes,
    PROGRESSION_STRUMS,
    MAX_PROGRESSION_BARS,
    type PlayProgressionOptions,
    type ProgressionBar,
    type ProgressionChanges,
    type ProgressionChordInput,
    type ProgressionEventOptions,
    type ProgressionHandle,
    type ProgressionSettings,
    type ProgressionStrum
} from './playback/progression.js'
export {
    findScales,
    findKey,
    inKey,
    scalesForChord,
    chordsInScale,
    bluesTonic,
    BLUES_SCALES,
    type ScaleMatch,
    type FindScalesOptions,
    type KeyCandidate,
    type FoundKey,
    type ScaleChord
} from './theory/find.js'
export {
    readKey,
    keyNotes,
    keySignature,
    keyChords,
    parentMajor,
    signatureText,
    keyProblem,
    MAX_SIGNATURE,
    MODES,
    type Mode,
    type MusicalKey,
    type KeySignature,
    type KeyChord
} from './theory/keys.js'
export {
    progressionChords,
    progressionChord,
    readNumeral,
    numeralOf,
    harmonicFunction,
    isBluesIn,
    withTonicizations,
    type NumeralOptions,
    type ProgressionChord,
    type HarmonicFunction
} from './theory/numerals.js'
export {
    harmonize,
    readHarmonyScale,
    HARMONIZE_KINDS,
    type HarmonizeKind,
    type HarmonizeOptions,
    type HarmonyScale,
    type HarmonizedChord,
    type Harmonized
} from './theory/harmonize.js'
export {
    voiceLead,
    voiceLeadVoicings,
    voiceMotion,
    type VoiceLeadOptions,
    type LedVoicing
} from './keyboard/voice-leading.js'
export { renderCircle, type CircleOptions } from './circle/circle.js'
export {
    parsePicking,
    formatPicking,
    namedPicking,
    pluckText,
    PICKING_PATTERNS,
    MAX_PICKING_BARS,
    type PickingPattern,
    type PickingSlot,
    type Pluck
} from './picking/pattern.js'
export { pickingFrets, pluckNote, type PickedNote } from './picking/voicing.js'
export {
    playPicking,
    pickingEvents,
    pickingScore,
    PICKING_VELOCITY,
    type PickingEventOptions,
    type PickingScore,
    type PickingScoreOptions,
    type PlayPickingOptions
} from './picking/play.js'
export { renderPicking, type PickingOptions } from './picking/render.js'
