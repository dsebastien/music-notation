/**
 * The named tunings (#54, #188): open strings lowest first, with octaves. Each one was checked
 * against two tuning references or more; where players give one name two meanings, the more
 * common one is kept and the guide's tuning table says so. A name never changes its notes: blocks
 * written with it must draw the same.
 */

/** How tunings are grouped in lists. */
export type TuningFamily = 'standard' | 'lowered' | 'drop' | 'open' | 'modal' | 'regular' | 'other'

export type TuningInstrument = 'guitar' | 'bass' | 'ukulele'

/**
 * `[id, English name, French name, notes, family, English aliases, French aliases, instrument]`;
 * aliases are separated by `|`, the instrument is guitar unless given. Every name and alias works
 * in `tuning:` in any language, in any case, with or without spaces and hyphens, a sharp or a flat
 * written either way (`drop db` is `drop c#`).
 */
export type TuningRow = readonly [
    id: string,
    en: string,
    fr: string,
    notes: string,
    family: TuningFamily,
    enAliases?: string,
    frAliases?: string,
    instrument?: TuningInstrument
]

export const TUNING_ROWS: readonly TuningRow[] = [
    // Standard tunings of each instrument and number of strings.
    [
        'standard',
        'Standard',
        'Standard',
        'E2 A2 D3 G3 B3 E4',
        'standard',
        'E standard|EADGBE',
        'accordage standard|accordage en mi'
    ],
    [
        'seven-string',
        '7-string standard',
        '7 cordes standard',
        'B1 E2 A2 D3 G3 B3 E4',
        'standard',
        '7 strings|7-string|seven-string|seven strings',
        '7 cordes|guitare 7 cordes'
    ],
    [
        'eight-string',
        '8-string standard',
        '8 cordes standard',
        'F#1 B1 E2 A2 D3 G3 B3 E4',
        'standard',
        '8 strings|8-string|eight-string|eight strings',
        '8 cordes|guitare 8 cordes'
    ],
    ['bass', 'Bass', 'Basse', 'E1 A1 D2 G2', 'standard', 'bass guitar|4-string bass', '', 'bass'],
    ['ukulele', 'Ukulele', 'Ukulélé', 'G4 C4 E4 A4', 'standard', 'uke', '', 'ukulele'],
    [
        'baritone-ukulele',
        'Baritone ukulele',
        'Ukulélé baryton',
        'D3 G3 B3 E4',
        'standard',
        'baritone uke',
        '',
        'ukulele'
    ],
    // Every string lowered by the same step.
    [
        'half-step-down',
        'Half step down',
        'Un demi-ton plus bas',
        'Eb2 Ab2 Db3 Gb3 Bb3 Eb4',
        'lowered',
        'Eb standard|E flat standard|half-step down|down a half step',
        'accordage en mi bémol|mi bémol|demi-ton plus bas'
    ],
    [
        'whole-step-down',
        'Whole step down',
        'Un ton plus bas',
        'D2 G2 C3 F3 A3 D4',
        'lowered',
        'D standard|whole-step down|full step down|down a whole step',
        'accordage en ré|ré standard|ton plus bas'
    ],
    [
        'c-sharp-standard',
        'C# standard',
        'Do# standard',
        'C#2 F#2 B2 E3 G#3 C#4',
        'lowered',
        '',
        'accordage en do#'
    ],
    [
        'c-standard',
        'C standard',
        'Do standard',
        'C2 F2 Bb2 Eb3 G3 C4',
        'lowered',
        '',
        'accordage en do'
    ],
    [
        'b-standard',
        'B standard',
        'Si standard',
        'B1 E2 A2 D3 F#3 B3',
        'lowered',
        'baritone|baritone B',
        'accordage en si|baryton'
    ],
    [
        'a-standard',
        'A standard',
        'La standard',
        'A1 D2 G2 C3 E3 A3',
        'lowered',
        'baritone A',
        'accordage en la'
    ],
    // The lowest string a whole step below the next one's octave (two strings for double drops).
    ['drop-d', 'Drop D', 'Drop D', 'D2 A2 D3 G3 B3 E4', 'drop', 'dropped D', 'drop ré'],
    ['drop-c-sharp', 'Drop C#', 'Drop C#', 'C#2 G#2 C#3 F#3 A#3 D#4', 'drop', '', 'drop do#'],
    ['drop-c', 'Drop C', 'Drop C', 'C2 G2 C3 F3 A3 D4', 'drop', 'dropped C', 'drop do'],
    ['drop-b', 'Drop B', 'Drop B', 'B1 F#2 B2 E3 G#3 C#4', 'drop', 'dropped B', 'drop si'],
    ['drop-b-flat', 'Drop Bb', 'Drop Bb', 'Bb1 F2 Bb2 Eb3 G3 C4', 'drop', '', 'drop sib'],
    ['drop-a', 'Drop A', 'Drop A', 'A1 E2 A2 D3 F#3 B3', 'drop', 'dropped A', 'drop la'],
    ['drop-e-flat', 'Drop Eb', 'Drop Eb', 'Eb2 Bb2 Eb3 Ab3 C4 F4', 'drop', '', 'drop mib'],
    [
        'double-drop-d',
        'Double drop D',
        'Double drop D',
        'D2 A2 D3 G3 B3 D4',
        'drop',
        'double dropped D',
        'double drop ré'
    ],
    ['double-drop-c', 'Double drop C', 'Double drop C', 'C2 G2 C3 F3 A3 C4', 'drop', '', ''],
    ['double-drop-b', 'Double drop B', 'Double drop B', 'B1 F#2 B2 E3 G#3 B3', 'drop', '', ''],
    ['double-drop-a', 'Double drop A', 'Double drop A', 'A1 E2 A2 D3 F#3 A3', 'drop', '', ''],
    // The open strings play a chord.
    [
        'open-g',
        'Open G',
        'Open de sol',
        'D2 G2 D3 G3 B3 D4',
        'open',
        '',
        'sol ouvert|accord ouvert de sol|open sol'
    ],
    [
        'open-d',
        'Open D',
        'Open de ré',
        'D2 A2 D3 F#3 A3 D4',
        'open',
        'Vestapol',
        'ré ouvert|accord ouvert de ré|open ré'
    ],
    [
        'open-e',
        'Open E',
        'Open de mi',
        'E2 B2 E3 G#3 B3 E4',
        'open',
        '',
        'mi ouvert|accord ouvert de mi|open mi'
    ],
    [
        'open-c',
        'Open C',
        'Open de do',
        'C2 G2 C3 G3 C4 E4',
        'open',
        '',
        'do ouvert|accord ouvert de do|open do'
    ],
    [
        'open-a',
        'Open A',
        'Open de la',
        'E2 A2 E3 A3 C#4 E4',
        'open',
        'slide open A',
        'la ouvert|accord ouvert de la|open la'
    ],
    [
        'open-a-low-third',
        'Open A, low third',
        'Open de la, tierce grave',
        'E2 A2 C#3 E3 A3 E4',
        'open',
        'EAC#EAE',
        ''
    ],
    ['open-f', 'Open F', 'Open de fa', 'F2 A2 C3 F3 C4 F4', 'open', 'FACFCF', 'fa ouvert|open fa'],
    [
        'open-f-low-c',
        'Open F, low C',
        'Open de fa, do grave',
        'C2 F2 C3 F3 A3 C4',
        'open',
        'CFCFAC',
        ''
    ],
    ['open-c-sharp', 'Open C#', 'Open de do#', 'C#2 G#2 C#3 F3 G#3 C#4', 'open', '', 'open do#'],
    ['open-e-flat', 'Open Eb', 'Open de mib', 'Eb2 Bb2 Eb3 G3 Bb3 Eb4', 'open', '', 'open mib'],
    ['open-d5', 'Open D5', 'Open de ré5', 'D2 A2 D3 D3 A3 D4', 'open', 'Papa-Papa', ''],
    [
        'open-e-minor',
        'Open E minor',
        'Open de mi mineur',
        'E2 B2 E3 G3 B3 E4',
        'open',
        'open Em|cross-note E',
        'open mi mineur'
    ],
    [
        'open-d-minor',
        'Open D minor',
        'Open de ré mineur',
        'D2 A2 D3 F3 A3 D4',
        'open',
        'open Dm|cross-note D',
        'open ré mineur'
    ],
    [
        'open-g-minor',
        'Open G minor',
        'Open de sol mineur',
        'D2 G2 D3 G3 Bb3 D4',
        'open',
        'open Gm|cross-note G',
        'open sol mineur'
    ],
    [
        'open-a-minor',
        'Open A minor',
        'Open de la mineur',
        'E2 A2 E3 A3 C4 E4',
        'open',
        'open Am|cross-note A',
        'open la mineur'
    ],
    [
        'open-f-minor',
        'Open F minor',
        'Open de fa mineur',
        'F2 C3 F3 Ab3 C4 F4',
        'open',
        'open Fm',
        'open fa mineur'
    ],
    // The open strings play a chord without its third.
    [
        'dadgad',
        'DADGAD',
        'DADGAD',
        'D2 A2 D3 G3 A3 D4',
        'modal',
        'Dsus4|open Dsus4|D modal|Celtic',
        'ré modal|accordage celte|celte'
    ],
    ['gsus4', 'Gsus4', 'Gsus4', 'D2 G2 D3 G3 C4 D4', 'modal', 'DGDGCD|open Gsus4|sawmill', ''],
    ['csus2', 'Open Csus2', 'Open Csus2', 'C2 G2 C3 G3 C4 D4', 'modal', 'Csus2|CGCGCD', ''],
    ['dsus2', 'Open Dsus2', 'Open Dsus2', 'D2 A2 D3 E3 A3 D4', 'modal', 'Dsus2|DADEAD', ''],
    ['esus2', 'Open Esus2', 'Open Esus2', 'E2 B2 E3 F#3 B3 E4', 'modal', 'Esus2', ''],
    ['c6', 'C6', 'C6', 'C2 A2 C3 G3 C4 E4', 'modal', 'modal C6|open C6', ''],
    // The same interval between every pair of strings, or nearly (new standard: fifths).
    [
        'all-fourths',
        'All fourths',
        'Accordage en quartes',
        'E2 A2 D3 G3 C4 F4',
        'regular',
        'fourths|perfect fourths|EADGCF',
        'quartes'
    ],
    [
        'major-thirds',
        'Major thirds',
        'Tierces majeures',
        'E2 G#2 C3 E3 G#3 C4',
        'regular',
        'all major thirds',
        'accordage en tierces majeures'
    ],
    [
        'minor-thirds',
        'Minor thirds',
        'Tierces mineures',
        'C2 Eb2 Gb2 A2 C3 Eb3',
        'regular',
        'all minor thirds',
        'accordage en tierces mineures'
    ],
    [
        'new-standard',
        'New standard',
        'New standard',
        'C2 G2 D3 A3 E4 G4',
        'regular',
        'new standard tuning|NST|CGDAEG',
        'nouvel accordage standard'
    ],
    // Strings of another octave.
    [
        'nashville',
        'Nashville',
        'Accordage Nashville',
        'E3 A3 D4 G4 B3 E4',
        'other',
        'high strung|high-strung',
        'Nashville'
    ]
]
