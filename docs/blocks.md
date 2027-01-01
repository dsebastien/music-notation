---
title: Blocks
nav_order: 2
---

# Blocks

A block is a fenced code block. Its language picks what's drawn: `chord`, `keyboard`, `fretboard`, `chords`, `strum` ([strumming patterns](#strumming-patterns)), `picking` ([picking patterns](#picking-patterns)), `progression` ([progressions](#progressions)), `circle` ([circle of fifths](#circle-of-fifths)), or `tab` and `score` ([tabs and scores](#tabs-and-scores)). Inside, one `key: value` per line; most blocks also accept a short first line without a key. `chord`, `keyboard` and `fretboard` blocks can hold [several diagrams](#several-diagrams), drawn [vertically or horizontally](#orientation-and-left-handed-diagrams).

## Chord

A guitar diagram, or a piano chord.

````markdown
```chord
A x02220 x01230
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">A x02220 x01230</code></pre></div>

The short form is `chord frets fingers`, the chord as a symbol or in words (`A Major x02220 x01230`). The same chord with keys:

````markdown
```chord
symbol: A
frets: x02220
fingers: x01230
title: A (open)
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">symbol: A
frets: x02220
fingers: x01230
title: A (open)</code></pre></div>

| Key                 | Meaning                                                                                                                                                                                                                                                                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `symbol`            | Chord symbol (`A`, `F#m7`, `B♭`, `C/G`, `C6/9`) or name in words (`A Major`, `F Sharp Minor 7`, `C Major over G`). Spellings from chord sheets on the web work too: `C7(b9)`, `Cm(add9)`, `Cmaj7b5`, `C-5`. Its root notes are highlighted. Also the title, unless `title` is set. A symbol the library doesn't know still works with `frets`, without root marks. |
| `frets`             | One per string, lowest string first. `x` = muted, `0` = open. Above fret 9, separate them: `x-10-12-12-11-10`.                                                                                                                                                                                                                                                     |
| `fingers`           | One per string: `1`–`4`, `T` (thumb); `0` or `x` = none. The same finger on the same fret draws a barre, with its finger number once. Frets written without fingers still show a full barre (F `133211`).                                                                                                                                                          |
| `voicing`           | With only a symbol, the n-th voicing from the built-in database (1 = the most common: the shape a teacher would show first, with the root in the bass). A chord the database doesn't have gets the 4 easiest voicings the library finds from its notes, as in [all the ways to play a chord](#all-the-ways-to-play-a-chord).                                       |
| `position`          | The first fret shown; at most the lowest fretted note. Computed when absent.                                                                                                                                                                                                                                                                                       |
| `tuning`            | For other tunings or instruments: a name such as `Drop D`, `DADGAD`, `open G`, `whole step down`, `7 strings` or `ukulele` (see [tunings](#tunings)), or notes: `E2 A2 D3 G3`…                                                                                                                                                                                     |
| `instrument`        | `piano` draws a keyboard.                                                                                                                                                                                                                                                                                                                                          |
| `pitches`           | Piano: `A3 C#4 E4`, or `A C# E` (stacked upwards from middle C).                                                                                                                                                                                                                                                                                                   |
| `fingering`         | Piano: one finger per key, low to high: `5-3-1`. Shown on the keys (`labels: notes` shows note names instead).                                                                                                                                                                                                                                                     |
| `title`             | The title shown above.                                                                                                                                                                                                                                                                                                                                             |
| `name`              | Also the title; when it reads as a chord (`name: A`, `name: A Major`), its root notes are highlighted too.                                                                                                                                                                                                                                                         |
| `orientation`       | `vertical` (default for guitar) or `horizontal`; piano chords are `horizontal` by default. See [orientation](#orientation-and-left-handed-diagrams).                                                                                                                                                                                                               |
| `hand`              | `left` mirrors the diagram for left-handed players.                                                                                                                                                                                                                                                                                                                |
| `labels`            | Guitar: what the dots say, `fingers` (default), `intervals` (R, 3, 5, as triad charts show them), `notes` (G, not F##) or `none`. With `intervals` or `notes`, a full barre (F `133211`) keeps its bar with each label on it; a small one (two strings of a triad) is drawn only when its dots say the same thing.                                                 |
| `anchors`, `guides` | Guitar: strings (1 = the highest) whose finger stays on its fret (a ring) or slides along the string (a dashed ring), as [chord transitions](#chord-transitions) mark them.                                                                                                                                                                                        |
| `capo`              | Guitar: a capo on that fret; frets count from it. See [capo](#capo).                                                                                                                                                                                                                                                                                               |
| `frets-from`        | `nut`: the frets you write count from the nut. See [capo](#capo).                                                                                                                                                                                                                                                                                                  |
| `sounds`            | `yes`, or the chord: the chord the shape sounds with the capo, in the caption. `title`: in the title ("Gm (Em shape)").                                                                                                                                                                                                                                            |
| `caption`           | `fingering` writes the fingering in words under the diagram, for guitar and piano; `formula` the chord's notes and formula; `fingering, formula` both. See [fingering in words](#fingering-in-words) and [formula](#formula).                                                                                                                                      |
| `root-mark`         | `shape`: the root is a square too, not only a color. See [root marks](#root-marks-without-color).                                                                                                                                                                                                                                                                  |

Roots and basses can have double sharps and flats: `F##dim` (or `Fxdim`), `Ebb`.

Without a symbol or name, the chord is recognized from its `frets` (in the block's tuning) or `pitches`, and titled with what it found: `frets: x02220` draws an A diagram. Common chords come first, so `E4 G4 C5` reads as C/E. Shell voicings (root, 3rd and 7th, without the 5th) are named as if the 5th were there: `3x44xx` is Gmaj7. 13th grips that leave out the 5th, 9th and 11th are still 13th chords, so `020120` is E13. And a slash chord's bass is spelled the way the chord spells it: `x12010` is C7/Bb, not C7/A#. Five notes or more that only move by steps (half or whole steps) within an octave are a hand position, not a chord: `pitches: C4 D4 E4 F4 G4` gets no name and no root marks (it isn't Dm11/C). Chords with a step in them still get their names, such as Cadd9 (C D E G), Csus2 (C D G) and four-note jazz clusters like Cmaj9/B (B C D E). Keys written with flats or sharps name the chord the same way: `pitches: Db3 F4 B4 Eb5` is Db9 (C#9 when written C#), and `G3 B3 F4 Ab4 Eb5` is G7b9b13. With a symbol, the keys are spelled by the symbol: `symbol: Cdim7` over `pitches: C4 Eb4 Gb4 A4` labels the A as Bbb, as `Cdim7` alone does. A chord the library doesn't recognize says what to write instead.

A piano chord from its symbol is voiced in root position from middle C; a slash chord's bass goes an octave below. [Piano voicings](#piano-voicings) change that.

````markdown
```chord
C/G
instrument: piano
hands: left+right
fingering: 5 1 3 5
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">C/G
instrument: piano
hands: left+right
fingering: 5 1 3 5</code></pre></div>

### Fingering in words

`caption: fingering` writes the fingering in plain words under the diagram, for players who don't read diagrams yet. The text is a paragraph of the page, not part of the drawing, so it wraps on narrow screens and screen readers and search can read it.

````markdown
```chord
A x02220 x01230
caption: fingering
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">A x02220 x01230
caption: fingering</code></pre></div>

A guitar chord says, in this order:

1. The capo, when there is one. Frets count from the capo, as the diagram draws them (from the nut with `frets-from: nut`).
2. The strings to strum: "Strum all six strings.", "Strum from the 5th string (A).", or "Strum from the 5th string (A) to the 2nd string (B)." when the top strings don't sound.
3. Each finger, from the low string up: "Ring on the A string, 3rd fret." The thumb is "Thumb". A barre is said once, where it starts on the low side: "Index bars the 1st fret, strings 1 to 6." When an open string lies between the strings one finger holds, it isn't a barre, and the strings are listed: "Index on the A and G strings, 2nd fret."
4. Strings muted inside the strummed ones: "Mute the D string: let a fretting finger touch it lightly."
5. The open strings: "The A and high E strings ring open." With a capo, they ring at the capo.

In standard tuning, strings go by the names players use: the A string, the low E and the high E. In a tuning where two strings share a name, such as drop D, DADGAD or an open tuning, every string goes by its number and note, so no two read alike: "the 4th string (D)". Without a known tuning, every string goes by number. Names are spelled as the tuning is written: in `half step down`, the A string is the Ab string. Frets written without fingers get the fingers the library works out, as for the barre it draws. A left-handed diagram has the same words.

A piano chord says each finger on its key, the left hand first when the chord has two hands. When a note name comes twice, every key gets its octave (E3, C4, E4, G4). Without a fingering, the caption lists the keys.

````markdown
```chord
symbol: C
instrument: piano
inversion: first
hands: left+right
fingering: auto
caption: fingering
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">symbol: C
instrument: piano
inversion: first
hands: left+right
fingering: auto
caption: fingering</code></pre></div>

"Left hand: little finger on E3. Right hand: thumb on C4, middle finger on E4, little finger on G4."

`caption` can be a shared key in a [row of diagrams](#several-diagrams), and works in [voicing lists](#all-the-ways-to-play-a-chord), [triads](#triads-on-string-sets) and [chord transitions](#chord-transitions). `caption: none` writes nothing. Apps get the same sentences from `fingeringInWords` (see the [API](api.md)).

### Formula

`caption: formula` says what the chord is made of: its notes, its formula (the intervals from the root), its quality in words and the other ways to write it. With a capo, it is the chord you hear.

````markdown
```chord
Am7 x02010 x02010
caption: formula
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">Am7 x02010 x02010
caption: formula</code></pre></div>

"Am7 (A minor seventh): A C E G. Formula 1 b3 5 b7. Also written Amin7, Ami7, A-7."

Under a keyboard or a fretboard, a scale gets its notes, its formula and its steps (H a half step, W a whole step, W+H three half steps):

````markdown
```fretboard
A minor pentatonic
position: 1
caption: formula
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">A minor pentatonic
position: 1
caption: formula</code></pre></div>

"A minor pentatonic: A C D E G. Formula 1 b3 4 5 b7. Steps W+H W W W+H W."

`caption: fingering, formula` writes both, the fingering first. The formula needs a chord or a scale the library knows: a list of notes (`notes: C E G`) has none, and the block says what to add. It follows the block's [note names](#note-names-solfège-and-german), and it stays when the bar redraws the diagram for the other instrument (the notes are the same). Apps get the sentences from `chordFormula` and `scaleFormula` (see the [API](api.md)).

## Piano voicings

A piano chord from a symbol can be inverted, moved, voiced and split between the hands:

````markdown
```chord
C
instrument: piano
inversion: second
hands: left+right
fingering: auto
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">C
instrument: piano
inversion: second
hands: left+right
fingering: auto</code></pre></div>

| Key         | Meaning                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `inversion` | The chord's note in the bass: `root` (or `0`), `first` (`1`, the third), `second` (`2`, the fifth), `third` (`3`, the seventh). C first inversion is E4 G4 C5, titled C/E. A slash chord already has its bass.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `octave`    | The octave of the lowest right-hand note: `4` (middle C's) by default, `3` one octave lower. Rootless voicings start in octave `3`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `voicing`   | `close` (default: the notes stacked as close as they go), `open` (the note above the bass goes up an octave: C G E), `shell` (root, third, seventh: Cmaj7 is C E B), `shell R-7` (root, seventh, third: C B E), `rootless A` or `rootless B` (jazz).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `hands`     | `left+right`: the bass (the root, an inversion's note, or a slash chord's bass) in the left hand, an octave below the right hand. `left`: the whole chord in the left hand (octave 3 by default). A bracket under each hand's keys, marked LH or RH, says which hand plays them.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `fingering` | `auto`: the usual fingers for a three-note chord in close position (right hand 1 3 5, first inversion 1 2 5; left hand 5 3 1, second inversion 5 2 1). With both hands the bass gets 5 and the right hand's triad 1 3 5 (D/F#: 5, then 1 3 5). Seventh and sixth chords get fingers by their spacing: four notes 1 2 3 5, or 1 2 4 5 with a second on top (C7 first inversion E G Bb C); three notes 1 3 5 (C7/E with both hands: E, then C G Bb), or 1 3 4 when they fit in a fourth (C7 first inversion with both hands: E, then G Bb C). The left hand alone plays 5 3 2 1, or 5 4 2 1 with a second at the bottom. Rootless and shell voicings get fingers the same way, in the hand that plays them: the left hand below middle C (Dm7 rootless: 5 3 2 1), the right hand above it or with `hands: left+right` (the root 5). Otherwise, write the fingers. |

An inverted chord is titled with its slash name: C first inversion is C/E, second inversion C/G. A `title` replaces it.

Rootless voicings leave out the root, which a bass player or the left hand plays. Form A is 3 5 7 9, form B is 7 9 3 5. Dominant chords use the 13th instead of the 5th, and keep an altered 9th or 5th when the symbol has one. Half-diminished chords keep their b5 and take the natural 9th: Dm7b5 A is F Ab C E (b3 b5 b7 9), B is C E F Ab. A ii-V-I in C: Dm7 (A) F3 A3 C4 E4, G7 (B) F3 A3 B3 E4, Cmaj7 (A) E3 G3 B3 D4. The lowest note is in octave 3, so the chord stays between C3 and C5, where pianists comp. When the notes would sit too low to sound clear (the low interval limits: G7sus4 A would start C3 D3, a second under Eb3), the chord takes the other form (F3 A3 C4 D4), else goes up an octave; `octave` keeps it where you say. With `hands: left+right`, the right hand starts at F3 or above, clear of the left hand's root (C7 is C2 + Bb3 D4 E4 A4). They work for major, minor, dominant and half-diminished seventh chords and sixth chords. A major or minor triad gets the tonic jazz pianists play for it, its 6/9 chord: C is E G A D, Cm is Eb G A D, so a ii-V-I can end on I or i. Dominant sus chords put the 4th in place of the 3rd and keep the 5th (the 13th when the symbol has one): G7sus4 A is C D F A, B is F A C D. A shell takes the sus note for the third: G7sus4 is G C F. `labels: intervals` shows the added 9th and 13th.

**Rootless voicings in a key.** `key: C minor` makes the 9th and 13th of a dominant, and the 9th of a half-diminished chord, the notes of the key (natural when the key has neither): G7 in C minor is F Ab B Eb (b7 b9 3 b13), C7 in Eb major E Ab Bb D (9, b13), Bm7b5 in A minor D F A C. `resolves-to: Cm` says where a dominant goes: going to a minor chord a fifth below, it takes the b13 in any key. A progression sets both for you, from its key and the next chord. Other chords keep the natural 9th, and a 9th or 13th the symbol names stays.

Shell voicings come in two forms: R-3 (`shell`, the third right above the root: C E B) and R-7 (`shell R-7`, the seventh right above the root, the third on top: C B E).

The right hand doesn't double the bass when it is the third or the seventh: D/F# is F#3 + D4 A4, not F#3 + D4 F#4 A4. With `hands: left+right`, a triad is the exception, as method books write it: the left hand plays the bass and the right hand the whole triad in root position (C/E and C first inversion: E3 + C4 E4 G4; D/F#: F#3 + D4 F#4 A4). Seventh chords still leave out a third or seventh in the bass (C7/E: E3 + C4 G4 Bb4). With `hands: left+right`, shell, open and rootless voicings leave the root to the left hand: a Cmaj7 shell is C3 + E4 B4. A close voicing keeps a root or fifth in the bass doubled (C is C3 + C4 E4 G4), as pianists play a left-hand root under a right-hand triad.

`inversion` means something else in [all the ways to play a chord](#all-the-ways-to-play-a-chord): there it picks guitar voicings with that note in the bass. `hand: left` (singular) mirrors guitar diagrams; `hands` is for piano chords. These keys need a chord symbol: `pitches` already says which keys to play. Only `hands` works with `pitches`: `left+right` puts the lowest key in the left hand, `left` or `right` every key in that hand.

## Capo

`capo: 2` puts a capo on fret 2 of a `chord` or `fretboard` block. It is drawn as a bar across the strings, and a caption under the diagram says "Capo 2".

````markdown
```chord
A x02220 x01230
capo: 2
sounds: yes
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">A x02220 x01230
capo: 2
sounds: yes</code></pre></div>

- Frets count from the capo, the way players read them: an A shape is still `x02220`. The capo is drawn where the nut is, and an open string sounds at the capo.
- The chord is the shape you play (`A`). It sounds higher: an A shape with a capo on 2 sounds B. Root marks, `labels: notes` and playback use the notes that sound.
- `sounds: yes` adds the chord that sounds to the caption ("Capo 2, sounds B"). You can write the chord instead (`sounds: B`); if it isn't the chord the shape sounds, the block tells you which one it is.
- `sounds: title` names the diagram by the chord you hear, with the shape you play after it: an Em shape with `capo: 3` is titled "Gm (Em shape)", and the caption says "Capo 3". A `title:` you write stays as it is. The shape keeps its letters in solfège and German, as CAGED shapes do ("Sol m (Em shape)").
- `frets-from: nut` counts the frets you write from the nut: `frets: x24442` with `capo: 2` is the same A shape. The diagram then shows the real neck: the capo sits on its fret, and the strings it plays are rings on it. Every sounding fret must be at the capo or above.
- On a fretboard, `frets:` and positions count from the capo too, and the strings are named by what they sound. Positions are found from the capo, as if it were the nut. With `frets-from: nut`, the fretboard shows the real neck and nothing behind the capo.
- `capo`, `frets-from` and `sounds` can be shared by a row. `voicings:`, `triads:` and transitions draw the shapes as played from the capo.
- A capo goes from fret 1 to 12; `capo: 0` is no capo. Piano chords don't take one.

````markdown
```fretboard
A minor pentatonic
position: 1
capo: 2
labels: intervals
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">A minor pentatonic
position: 1
capo: 2
labels: intervals</code></pre></div>

## All the ways to play a chord

`voicings:` draws the ways to play a guitar chord, one diagram per shape: the easiest ones, put in a row up the neck. A shape with its highest strings muted is the same shape and is left out. The library finds them from the chord's notes, so it works for any chord, any tuning and up to 8 strings.

![A Major's easiest voicings, and G triads on the three highest strings](images/voicings.png)

````markdown
```chord
A Major
voicings: 6
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">A Major
voicings: 6</code></pre></div>

Narrow them down: C between frets 3 and 9, without open strings, four columns:

````markdown
```chord
C
voicings: all
area: 3-9
open: no
columns: 4
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">C
voicings: all
area: 3-9
open: no
columns: 4</code></pre></div>

| Key           | Meaning                                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `voicings`    | `all` (at most 32), or how many: the easiest shapes, drawn up the neck.                                                         |
| `area`        | The frets the fretted notes stay within: `5-9` (`0-3` starts at the nut), or `open` (frets 1–4).                                |
| `root-string` | The string the bass note is on, counted the way guitarists do: 1 is the highest string, 6 the lowest. `6` gives E-shape chords. |
| `strings`     | The strings that may sound: `1-3` (the three highest), `2-4`, or a list (`1 2 3`; strings apart, like `1 2 4`, need `gaps`).    |
| `inversion`   | The chord's note in the bass: `0` (root, the default), `1`, `2`, `3` (usually the third, fifth, seventh), or `any`.             |
| `stretch`     | `yes`: the hand may cover five frets instead of four.                                                                           |
| `open`        | `no`: no open strings.                                                                                                          |
| `gaps`        | `yes`: muted strings may sit between sounding ones (jazz shells).                                                               |

`tuning`, `orientation`, `hand`, `labels`, `columns` and `title` work as in any row (`title` replaces the chord in each diagram's title). A long name such as "F#m7b5, Drop 3 (strings 2-4, 6)" wraps onto two lines, and every diagram of the list keeps room for the longest title, so the necks stay in line. `frets`, `fingers`, `voicing`, `position` and piano keys can't be used with `voicings:`.

On a re-entrant tuning (a ukulele's high G string), any chord note may be lowest unless `inversion` says otherwise, so the usual shapes (F `2010`, G `0232`) come first. On 7 or 8 strings, use one of `gaps`, `stretch` and a wide `area` at a time, and `inversion: any` with six `strings` or fewer: there are many more combinations to go through.

Each voicing must sound the root, the third (or the sus note), the seventh or sixth, altered notes and the highest extension; the perfect fifth and lower extensions may be left out. A slash chord keeps its bass lowest. No pitch sounds on two strings at once (except on a ukulele's re-entrant tuning). Fingers are worked out: any finger can hold a note, the index or the ring finger can barre a few strings on one fret (the pinky never, in generated voicings), only the index can lie across strings fretted higher (a full barre), the finger numbers go up with the frets, and at most four fingers in all; the easiest way wins (a small index barre over the top strings, like F `xx3211`, counts as easy). Muted strings between sounding ones are left out unless `gaps: yes`, except the jazz grips players use that way: the Hendrix grip (C7#9 x3234x), m7b5 (F#m7b5 2x221x) and dim7 (Gdim7 3x232x) from the low E, and the 13 (G13 3x345x).

Easiest first means: the open chords guitarists learn first (C, A, G, E, D, Am, Em, Dm, their sevenths, sus and add9 shapes), then fewer fingers, a smaller span, no full barre, reach or awkward fingering, the usual shapes (E- and A-shape barres, the CAGED shapes), all strings sounding (a muted high string costs more than a muted low one), no open string ringing inside a shape up the neck, lower on the neck.

Each diagram is titled with the chord and its shape: Open (open strings and frets 1 to 4, on four strings or more, the top string sounding or not: Bb x1033x), C shape, A shape, G shape, E shape, D shape (with a barre or not), Power chord, Triad or Shell (three notes: the root lowest, then the third and the seventh or sixth, as x3x45x). Other voicings get a name too, the first that fits:

- Hendrix chord: the 7#9 grip with its root on the A string (C7#9 x3234x).
- The strings of a CAGED shape: F xx3211 is "E shape (strings 1-4)".
- Drop 2 or Drop 3: four notes, each note of the chord once. F#m7b5 2x221x is "Drop 3 (strings 2-4, 6)".
- Open bass: only the lowest string that sounds is open (D xx0775).
- Open strings: open strings ring with notes up the neck (Bdim 780707).
- Else the strings the voicing sounds: "Strings 3-6".

Dim, aug and sus2 triads on the four highest strings are "Strings 1-4": there is no open chord of these kinds to take a CAGED shape from. The names don't change the order of the list.

`voicing: 3` (singular) still picks the third voicing of the built-in database (see [Examples](examples.html)). In the database, the first voicing of a chord is one you can strum. A grip with a muted string inside the shape comes after the others (Bdim starts with x2343x, not x20x01), except the jazz grips that mute the A string under a root on the low E.

## Triads on string sets

![G triads on the top strings, and the easiest ways from C to Am](images/triads-transitions.png)

Triads on three strings next to each other, in their three inversions, are how guitarists learn the neck. `triads:` draws a chord's triads on a string set, up the neck, with R, 3 and 5 in the dots:

````markdown
```chord
G
triads: 1-3
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">G
triads: 1-3</code></pre></div>

`inversion: 0` (root position), `1` or `2` keeps only one inversion. With `key:`, the block draws the key's seven triads in one inversion, moving up the neck, titled with their numerals:

````markdown
```chord
key: C major
triads: 2-4
inversion: 1
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">key: C major
triads: 2-4
inversion: 1</code></pre></div>

| Key         | Meaning                                                                                      |
| ----------- | -------------------------------------------------------------------------------------------- |
| `triads`    | The string set: `1-3`, `2-4`, `3-5` or `4-6` (1 = the highest string).                       |
| `inversion` | `0` (root position), `1` or `2`. All of them by default; with a key, only the root position. |
| `key`       | `G major`, `E minor`: the key's seven triads instead of one chord's.                         |
| `labels`    | `intervals` by default here, or `fingers` or `notes`.                                        |

Triads need a three-note chord (major, minor, diminished, augmented, sus). The shapes stay within four frets. On a fretboard, `strings: 1-3` shows a chord's notes on those strings only.

## Chord transitions

Changing chords cleanly is mostly about which voicing you pick and which fingers can stay down. `from:` and `to:` draw the chord you hold, then the next chord's voicings the hand reaches most easily. Fingers that stay on their fret have a ring. Fingers that slide along their string (3 frets at most; past that, you lift the finger) have a dashed ring.

````markdown
```chord
from: C x32010
to: Am
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">from: C x32010
to: Am</code></pre></div>

`count: 5` shows more voicings. Without frets (`from: C`), the block starts from the chord's easiest voicing. For a whole progression, `progression:` picks the voicings that make it easiest overall, the shapes and the moves together. It prefers the standard shapes a teacher would write: open chords and barre chords near the nut, with the root in the bass:

````markdown
```chord
progression: G D Em C
columns: 4
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">progression: G D Em C
columns: 4</code></pre></div>

Separate the chords with spaces, or with commas or bars when they're written in words (`progression: C, A Minor, F`). The library also says what to do in plain words (`transition` in the [API](api.html)): "Keep your middle finger on the D string's 2nd fret", "Slide your ring finger along the B string from fret 2 to 3".

## Keyboard

A piano keyboard with the notes of a scale, a chord or a list.

````markdown
```keyboard
D dorian
labels: degrees
```
````

<div class="mn-live" markdown="0"><pre><code class="language-keyboard">D dorian
labels: degrees</code></pre></div>

| Key                    | Meaning                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scale`                | `C major`, `A minor pentatonic`, `D dorian`, `E harmonic minor`…                                                                                                                                                                                                                                                                                                                                                 |
| `chord`                | `Cmaj7`, `G7`, `F#m7b5`…                                                                                                                                                                                                                                                                                                                                                                                         |
| `notes`                | `C E G` (every octave), or `C4 E4 G4` (those keys only).                                                                                                                                                                                                                                                                                                                                                         |
| `root`                 | For `notes`: the note that `intervals` and `degrees` labels count from, `root: C`. It doesn't have to be in the list.                                                                                                                                                                                                                                                                                            |
| `range`                | Keys shown: `C3-B4`. By default, a scale shows two octaves from its tonic to the tonic (see below); chords and notes without octaves show two octaves from middle C; exact notes show the whole octaves around them.                                                                                                                                                                                             |
| `labels`               | `notes` (default), `degrees` (a chord's 1 3 5 7, a scale's 1–7), `intervals` (R, b3, 5…), `none`.                                                                                                                                                                                                                                                                                                                |
| `title`                | The title shown above.                                                                                                                                                                                                                                                                                                                                                                                           |
| `orientation`          | `horizontal` (default) or `vertical`: low notes at the bottom.                                                                                                                                                                                                                                                                                                                                                   |
| `highlight`, `compare` | See [scales and modes](#scales-and-modes).                                                                                                                                                                                                                                                                                                                                                                       |
| `caption`              | `formula`: the scale's or the chord's notes, formula and steps under the keyboard. See [formula](#formula).                                                                                                                                                                                                                                                                                                      |
| `root-mark`            | `shape`: a small square on the root keys. See [root marks](#root-marks-without-color).                                                                                                                                                                                                                                                                                                                           |
| `fingering`            | For a scale: one finger per note of one octave from the root, `1 2 3 1 2 3 4 5`, or `auto` (`auto left` for the left hand, `auto both` for both hands on two keyboards): the standard fingering of a major or minor (natural, harmonic, melodic) scale. Without a range, the fingers go on both octaves. For a list of notes: one finger per note, in the order written. It works with `labels` and `range` too. |
| `modes`                | `modes: C major`: every mode of the scale, side by side.                                                                                                                                                                                                                                                                                                                                                         |     |
| `scales-for`           | `scales-for: G D Em C`: the scale that fits these chords. See [which scale fits](#which-scale-fits).                                                                                                                                                                                                                                                                                                             |

The short first line is tried as a scale, then as notes with octaves (`C4` is that key), then as a chord, then as a list of notes. The root is drawn in a second color.

**Scales from tonic to tonic.** Without a `range`, a scale or a mode shows two octaves, from its tonic up to the tonic two octaves higher: C major from C4 to C6, D dorian from D4 to D6. The keyboard stays near middle C: a tonic from C to F# starts in middle C's octave, a tonic from G to B starts in the octave below (A minor pentatonic from A3 to A5). A tonic on a black key gets one unlit white key at each end, so the keyboard keeps a clean outline: F# major shows F4 to G6, with F#4 to F#6 lit. Playback runs the scale from the tonic up to the top tonic and back down. Give a `range` to show other keys: then every octave in it stays lit.

````markdown
```keyboard
F# major
```
````

<div class="mn-live" markdown="0"><pre><code class="language-keyboard">F# major</code></pre></div>

## Fretboard

A guitar (or any fretted instrument) neck with the notes of a scale, a chord or a list.

````markdown
```fretboard
scale: A minor pentatonic
frets: 5-8
labels: intervals
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">scale: A minor pentatonic
frets: 5-8
labels: intervals</code></pre></div>

| Key                                          | Meaning                                                                                                                                                                                                               |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scale`, `chord`, `notes`, `root`            | As for keyboards.                                                                                                                                                                                                     |
| `frets`                                      | Frets shown: `5-8`. `0-12` by default; from `0`, open strings are shown left of the nut.                                                                                                                              |
| `strings`                                    | Only the notes on these strings (1 = the highest): `1-3` shows triads on the top strings.                                                                                                                             |
| `tuning`                                     | `standard` (default), a name such as `Drop D`, `open G`, `DADGAD`, `half step down`, `7 strings`, `bass` or `ukulele` (see [tunings](#tunings)), or notes: `DADGAD`, `E1 A1 D2 G2`. Alone, it draws the open strings. |
| `labels`                                     | `notes` (default), `degrees`, `intervals`, `none`.                                                                                                                                                                    |
| `title`                                      | The title shown above.                                                                                                                                                                                                |
| `orientation`                                | `horizontal` (default, the high string on top, as in tabs) or `vertical` (the nut on top, as a chord diagram).                                                                                                        |
| `hand`                                       | `left` mirrors the neck for left-handed players.                                                                                                                                                                      |
| `position`, `shape`, `numbering`             | One position of a scale instead of every note. See [scales and modes](#scales-and-modes).                                                                                                                             |
| `highlight`, `compare`, `modes`, `positions` | See [scales and modes](#scales-and-modes).                                                                                                                                                                            |
| `caption`                                    | `formula`, as for keyboards; `tuning`: what to change from standard tuning (see [tunings](#tunings)); `formula, tuning` both.                                                                                         |
| `root-mark`                                  | `shape`: the root's dots are squares.                                                                                                                                                                                 |
| `capo`, `frets-from`                         | A capo; `frets` and positions count from it. See [capo](#capo).                                                                                                                                                       |
| `arpeggio`                                   | A chord's notes, labeled with intervals; with `position` or `positions`, its CAGED shapes. See [arpeggios](#arpeggios).                                                                                               |
| `exercise`, `rhythm`, `tempo`                | With one position: the run as a tab under the diagram. See [tab exercises](#tab-exercises).                                                                                                                           |

**A root for a list.** A list of notes has no root, so `labels: intervals` and `labels: degrees` show note names. Add `root:` and each note shows its interval from that root; with `degrees`, you get the interval's number (1, 3, 5). The root doesn't have to be in the list, and when it is, it gets the root color. Keyboards work the same way. Scales and chords already have a root, so `root:` is only for lists: in a `chord` block, it's an error that says so.

````markdown
```fretboard
notes: C Eb Gb A
root: C
frets: 0-5
labels: intervals
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">notes: C Eb Gb A
root: C
frets: 0-5
labels: intervals</code></pre></div>

### Tunings

`tuning:` takes a name from the table below, or the open strings, lowest first, with octaves (`D2 A2 D3 G3 B3 E4`) or letters only (`DADGBE`). A name reads in any case, with or without spaces and hyphens (`Drop-D`, `dropd`), with a sharp or a flat written `#`, `♯`, `b` or `♭`, and with either name of the note: `drop Db` is `Drop C#`, `D# standard` is `Eb standard`. The French names work in every block, and the other names in the table too. A name that doesn't read gets the nearest names in the message: "Unknown tuning "opne d". Did you mean Open D?"

A fretboard with only a tuning draws its open strings, titled with the tuning's name. Written as notes, the tuning gets its name from them: `C2 G2 D3 A3 E4 G4` is New standard. With playback on, the strings play one after the other from the lowest, a reference to tune by ear. `caption: tuning` says what to change from standard tuning (from the instrument's own standard on 7 or 8 strings, a bass or a ukulele):

````markdown
```fretboard
tuning: C2 G2 D3 A3 E4 G4
caption: tuning
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">tuning: C2 G2 D3 A3 E4 G4
caption: tuning</code></pre></div>

`frets`, `frets-from`, `capo`, `title`, `labels: notes` (or `none`), `orientation` and `hand` work as on any fretboard; `frets: 0-4` by default, and the frets start where the strings are played open (fret 0, or the capo with `frets-from: nut`). The other keys (`exercise`, `highlight`, `strings`, `intervals`, `degrees`, `labels: intervals`…) need notes: the block says to add `scale:`, `chord:` or `notes:`. A fretboard with only a tuning has no chord or scale, so its only caption is `caption: tuning`. On a fretboard with notes, `caption: tuning` works too, and `caption: formula, tuning` writes both. The caption follows the block's [note names](#note-names-solfège-and-german): with `naming: solfege`, "the low Mi string down 2 half steps to Ré".

Every named tuning, with its notes. The notes come from reference works (an encyclopedia, string and guitar makers' charts, a tuning book), listed for each tuning in the repository's [`documentation/Tuning references.md`](https://github.com/dsebastien/music-notation/blob/main/documentation/Tuning%20references.md). Many tunings have two references or more; some have one, and open Eb has none under its name: it is open E a half step down.

Some tunings take strings far from their standard pitch, and need other strings than a guitar's usual set (the Strings column): lighter gauges for open F and open F minor (strings tuned up), heavier gauges or a baritone for B standard, A standard, drop B, Bb and A, double drop B and A, and open D5 (its G string goes down to D), and a set made for the tuning for minor thirds (the top strings go down 10 half steps or more), new standard (the B string goes up 5) and Nashville (the octave strings of a 12-string set). Apps get the same from `tunings()` (`restring`).

| Name                | Family   | Open strings, lowest first | Other names                                         | French name                     | Strings      |
| ------------------- | -------- | -------------------------- | --------------------------------------------------- | ------------------------------- | ------------ |
| `Standard`          | Standard | E2 A2 D3 G3 B3 E4          | `E standard`                                        | `Standard`                      |              |
| `7-string standard` | Standard | B1 E2 A2 D3 G3 B3 E4       | `7 strings`, `7-string`, `seven strings`            | `7 cordes standard`             |              |
| `8-string standard` | Standard | F#1 B1 E2 A2 D3 G3 B3 E4   | `8 strings`, `8-string`, `eight strings`            | `8 cordes standard`             |              |
| `Bass`              | Standard | E1 A1 D2 G2                | `bass guitar`, `4-string bass`                      | `Basse`                         |              |
| `Ukulele`           | Standard | G4 C4 E4 A4                | `uke`                                               | `Ukulélé`                       |              |
| `Baritone ukulele`  | Standard | D3 G3 B3 E4                | `baritone uke`                                      | `Ukulélé baryton`               |              |
| `Half step down`    | Lowered  | Eb2 Ab2 Db3 Gb3 Bb3 Eb4    | `Eb standard`, `down a half step`                   | `Un demi-ton plus bas`          |              |
| `Whole step down`   | Lowered  | D2 G2 C3 F3 A3 D4          | `D standard`, `full step down`, `down a whole step` | `Un ton plus bas`               |              |
| `C# standard`       | Lowered  | C#2 F#2 B2 E3 G#3 C#4      |                                                     | `Do# standard`                  |              |
| `C standard`        | Lowered  | C2 F2 Bb2 Eb3 G3 C4        |                                                     | `Do standard`                   |              |
| `B standard`        | Lowered  | B1 E2 A2 D3 F#3 B3         | `baritone`, `baritone B`                            | `Si standard`                   | heavier      |
| `A standard`        | Lowered  | A1 D2 G2 C3 E3 A3          | `baritone A`                                        | `La standard`                   | heavier      |
| `Drop D`            | Drop     | D2 A2 D3 G3 B3 E4          | `dropped D`                                         | `Drop D`                        |              |
| `Drop C#`           | Drop     | C#2 G#2 C#3 F#3 A#3 D#4    |                                                     | `Drop C#`                       |              |
| `Drop C`            | Drop     | C2 G2 C3 F3 A3 D4          | `dropped C`                                         | `Drop C`                        |              |
| `Drop B`            | Drop     | B1 F#2 B2 E3 G#3 C#4       | `dropped B`                                         | `Drop B`                        | heavier      |
| `Drop Bb`           | Drop     | Bb1 F2 Bb2 Eb3 G3 C4       |                                                     | `Drop Bb`                       | heavier      |
| `Drop A`            | Drop     | A1 E2 A2 D3 F#3 B3         | `dropped A`                                         | `Drop A`                        | heavier      |
| `Drop Eb`           | Drop     | Eb2 Bb2 Eb3 Ab3 C4 F4      |                                                     | `Drop Eb`                       |              |
| `Double drop D`     | Drop     | D2 A2 D3 G3 B3 D4          | `double dropped D`                                  | `Double drop D`                 |              |
| `Double drop C`     | Drop     | C2 G2 C3 F3 A3 C4          |                                                     | `Double drop C`                 |              |
| `Double drop B`     | Drop     | B1 F#2 B2 E3 G#3 B3        |                                                     | `Double drop B`                 | heavier      |
| `Double drop A`     | Drop     | A1 E2 A2 D3 F#3 A3         |                                                     | `Double drop A`                 | heavier      |
| `Open G`            | Open     | D2 G2 D3 G3 B3 D4          |                                                     | `Open de sol`                   |              |
| `Open D`            | Open     | D2 A2 D3 F#3 A3 D4         | `Vestapol`                                          | `Open de ré`                    |              |
| `Open E`            | Open     | E2 B2 E3 G#3 B3 E4         |                                                     | `Open de mi`                    |              |
| `Open C`            | Open     | C2 G2 C3 G3 C4 E4          |                                                     | `Open de do`                    |              |
| `Open A`            | Open     | E2 A2 E3 A3 C#4 E4         | `slide open A`                                      | `Open de la`                    |              |
| `Open A, low third` | Open     | E2 A2 C#3 E3 A3 E4         |                                                     | `Open de la, tierce grave`      |              |
| `Open F`            | Open     | F2 A2 C3 F3 C4 F4          |                                                     | `Open de fa`                    | lighter      |
| `Open F, low C`     | Open     | C2 F2 C3 F3 A3 C4          |                                                     | `Open de fa, do grave`          |              |
| `Open C#`           | Open     | C#2 G#2 C#3 F3 G#3 C#4     |                                                     | `Open de do#`                   |              |
| `Open Eb`           | Open     | Eb2 Bb2 Eb3 G3 Bb3 Eb4     |                                                     | `Open de mib`                   |              |
| `Open D5`           | Open     | D2 A2 D3 D3 A3 D4          | `Papa-Papa`                                         | `Open D5`                       | heavier      |
| `Open E minor`      | Open     | E2 B2 E3 G3 B3 E4          | `open Em`, `cross-note E`                           | `Open de mi mineur`             |              |
| `Open D minor`      | Open     | D2 A2 D3 F3 A3 D4          | `open Dm`, `cross-note D`                           | `Open de ré mineur`             |              |
| `Open G minor`      | Open     | D2 G2 D3 G3 Bb3 D4         | `open Gm`, `cross-note G`                           | `Open de sol mineur`            |              |
| `Open A minor`      | Open     | E2 A2 E3 A3 C4 E4          | `open Am`, `cross-note A`                           | `Open de la mineur`             |              |
| `Open F minor`      | Open     | F2 C3 F3 Ab3 C4 F4         | `open Fm`                                           | `Open de fa mineur`             | lighter      |
| `DADGAD`            | Modal    | D2 A2 D3 G3 A3 D4          | `Dsus4`, `open Dsus4`, `D modal`, `Celtic`          | `DADGAD`                        |              |
| `Gsus4`             | Modal    | D2 G2 D3 G3 C4 D4          | `open Gsus4`, `sawmill`                             | `Gsus4`                         |              |
| `Open Csus2`        | Modal    | C2 G2 C3 G3 C4 D4          |                                                     | `Open Csus2`                    |              |
| `Open Dsus2`        | Modal    | D2 A2 D3 E3 A3 D4          |                                                     | `Open Dsus2`                    |              |
| `Open Esus2`        | Modal    | E2 B2 E3 F#3 B3 E4         |                                                     | `Open Esus2`                    |              |
| `C6`                | Modal    | C2 A2 C3 G3 C4 E4          | `modal C6`, `open C6`                               | `C6`                            |              |
| `All fourths`       | Regular  | E2 A2 D3 G3 C4 F4          | `fourths`, `perfect fourths`                        | `Accordage en quartes`          |              |
| `Major thirds`      | Regular  | E2 G#2 C3 E3 G#3 C4        | `all major thirds`                                  | `Accordage en tierces majeures` |              |
| `Minor thirds`      | Regular  | C2 Eb2 Gb2 A2 C3 Eb3       | `all minor thirds`                                  | `Accordage en tierces mineures` | a set for it |
| `New standard`      | Regular  | C2 G2 D3 A3 E4 G4          | `NST`                                               | `New standard`                  | a set for it |
| `Nashville`         | Other    | E3 A3 D4 G4 B3 E4          | `high strung`                                       | `Accordage Nashville`           | a set for it |

Where players give a name two meanings, the table keeps the more common one:

1. **Open A.** The library's `Open A` is E A E A C# E, open G a whole step up, as slide players tune it; it was the library's open A before, and stays. Many references call E A C# E A E open A: here it is `Open A, low third`.
2. **Open F.** References give F A C F C F (`Open F`, F on the lowest string, as the name reads) and C F C F A C, which needs no lighter strings and is called the more common one: here it is `Open F, low C`. A few lists write F on top of that one (C F C F A F).
3. **Drop Eb.** References mean drop D a half step higher: Eb Bb Eb Ab C F. Db Ab Db Gb Bb Eb, drop D a half step lower, is `Drop C#`.
4. **Open D5.** D A D D A D (the two D strings in unison), in most references; one gives D A D A D D under this name.
5. **Open F minor.** F C F Ab C F; the same reference gives F Ab C F C F as a rare form, and other lists C F C F Ab C.
6. **Nashville and high strung.** One reference uses both names for the same strings (the four lowest strings an octave up); another raises only the three lowest for high strung.
7. **Major and minor thirds.** Regular tunings can start on any note: the usual six-string start is E for major thirds and C for minor thirds.
8. **C6.** C A C G C E; one reference gives C E G A C E.
9. **Baritone.** A baritone guitar has no single tuning: `baritone` here is B standard; `A standard` is the other common one.
10. **Seven strings.** Some players tune the low B down to A.

The tunings by family, each fretboard with its open strings:

Standard:

````markdown
```fretboard
labels: notes
---
tuning: Standard
---
tuning: 7-string standard
---
tuning: 8-string standard
---
tuning: Bass
---
tuning: Ukulele
---
tuning: Baritone ukulele
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">labels: notes
---
tuning: Standard
---
tuning: 7-string standard
---
tuning: 8-string standard
---
tuning: Bass
---
tuning: Ukulele
---
tuning: Baritone ukulele</code></pre></div>

Lowered:

````markdown
```fretboard
labels: notes
---
tuning: Half step down
---
tuning: Whole step down
---
tuning: C# standard
---
tuning: C standard
---
tuning: B standard
---
tuning: A standard
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">labels: notes
---
tuning: Half step down
---
tuning: Whole step down
---
tuning: C# standard
---
tuning: C standard
---
tuning: B standard
---
tuning: A standard</code></pre></div>

Drop:

````markdown
```fretboard
labels: notes
---
tuning: Drop D
---
tuning: Drop C#
---
tuning: Drop C
---
tuning: Drop B
---
tuning: Drop Bb
---
tuning: Drop A
---
tuning: Drop Eb
---
tuning: Double drop D
---
tuning: Double drop C
---
tuning: Double drop B
---
tuning: Double drop A
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">labels: notes
---
tuning: Drop D
---
tuning: Drop C#
---
tuning: Drop C
---
tuning: Drop B
---
tuning: Drop Bb
---
tuning: Drop A
---
tuning: Drop Eb
---
tuning: Double drop D
---
tuning: Double drop C
---
tuning: Double drop B
---
tuning: Double drop A</code></pre></div>

Open:

````markdown
```fretboard
labels: notes
---
tuning: Open G
---
tuning: Open D
---
tuning: Open E
---
tuning: Open C
---
tuning: Open A
---
tuning: Open A, low third
---
tuning: Open F
---
tuning: Open F, low C
---
tuning: Open C#
---
tuning: Open Eb
---
tuning: Open D5
---
tuning: Open E minor
---
tuning: Open D minor
---
tuning: Open G minor
---
tuning: Open A minor
---
tuning: Open F minor
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">labels: notes
---
tuning: Open G
---
tuning: Open D
---
tuning: Open E
---
tuning: Open C
---
tuning: Open A
---
tuning: Open A, low third
---
tuning: Open F
---
tuning: Open F, low C
---
tuning: Open C#
---
tuning: Open Eb
---
tuning: Open D5
---
tuning: Open E minor
---
tuning: Open D minor
---
tuning: Open G minor
---
tuning: Open A minor
---
tuning: Open F minor</code></pre></div>

Modal:

````markdown
```fretboard
labels: notes
---
tuning: DADGAD
---
tuning: Gsus4
---
tuning: Open Csus2
---
tuning: Open Dsus2
---
tuning: Open Esus2
---
tuning: C6
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">labels: notes
---
tuning: DADGAD
---
tuning: Gsus4
---
tuning: Open Csus2
---
tuning: Open Dsus2
---
tuning: Open Esus2
---
tuning: C6</code></pre></div>

Regular:

````markdown
```fretboard
labels: notes
---
tuning: All fourths
---
tuning: Major thirds
---
tuning: Minor thirds
---
tuning: New standard
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">labels: notes
---
tuning: All fourths
---
tuning: Major thirds
---
tuning: Minor thirds
---
tuning: New standard</code></pre></div>

Other:

````markdown
```fretboard
labels: notes
---
tuning: Nashville
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">labels: notes
---
tuning: Nashville</code></pre></div>

## Scales and modes

Scales are written as a root and a name: `A minor pentatonic`, `D dorian`, `E phrygian dominant`. The usual names work as written too: `Natural minor`, `Major pentatonic`, `Blues`, `Whole tone`, in any case. A name without a root says so ("Add a root note: C lydian").

**Characteristic notes.** Modes and blues scales mark the notes that set them apart in a third color: lydian #4, dorian 6, mixolydian b7, phrygian b2, locrian b5, aeolian b6, the blues b5. `highlight: none` turns it off, `highlight: characteristic` turns it on for any scale (harmonic minor 7, melodic minor 6 and 7…), and `highlight: b5 7` marks the intervals you list.

````markdown
```keyboard
C lydian
range: C4-B4
compare: major
```
````

<div class="mn-live" markdown="0"><pre><code class="language-keyboard">C lydian
range: C4-B4
compare: major</code></pre></div>

**Compare.** `compare: major` (or `compare: C major`) outlines the notes that differ from the other scale and draws its notes missing here faint: above, C lydian against C major.

**Positions.** On a fretboard, `position:` draws one place on the neck instead of every note, and the frets shown follow it:

- 5-note scales: the five boxes, `position: 1` to `5` (box 1 starts on the root on the low string).
- 7-note scales: the five CAGED positions, by number (`position: 1` is the E shape) or by shape: `shape: E` (or `E shape`; the root on the low string), then up the neck `D`, `C`, `A`, `G`. Both E strings show the same notes.
- One position is drawn in the lowest octave where all its notes fit on the neck (box 5 of A minor pentatonic at frets 2–5; E major box 1 at 11–14). Add `frets:` to draw it higher up the neck: with `frets: 10-17`, `position: 4` is box 4 at frets 12–15. If no octave of the position fits inside those frets, the block says so and asks you to widen `frets:` or leave it out.
- `shape: 3nps` with `position: 1` to `7`: three notes per string, from that degree. Scales with no pentatonic inside (locrian, harmonic minor…) use it for their CAGED positions too.
- `positions: all` (or a list, `positions: 1 3`) draws the positions side by side in neck order, each one at or above the one before: A minor pentatonic's boxes sit at frets 5–8, 7–10, 9–13, 12–15 and 14–17. A position that would go past fret 36 drops back to its lowest octave. A list puts each position at the frets `all` gives it. With `shape: 3nps`, you get the 3NPS positions.
- A single position is titled like the diagrams of `positions: all`: `shape: E` on G major is "G major, E shape", `position: 2` on A minor pentatonic "A minor pentatonic, box 2".
- `numbering: minor` counts a major pentatonic's positions from its relative minor, as many courses do. A major pentatonic's position 1 is then box 1 of F# minor pentatonic, and the titles add "(from F#m)". It only works on major pentatonic scales.

````markdown
```fretboard
A minor pentatonic
positions: all
columns: 3
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">A minor pentatonic
positions: all
columns: 3</code></pre></div>

````markdown
```fretboard
A major pentatonic
positions: all
numbering: minor
columns: 3
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">A major pentatonic
positions: all
numbering: minor
columns: 3</code></pre></div>

````markdown
```fretboard
labels: intervals
---
A minor pentatonic
position: 1
---
C major
shape: E
---
G major
shape: 3nps
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">labels: intervals
---
A minor pentatonic
position: 1
---
C major
shape: E
---
G major
shape: 3nps</code></pre></div>

**All the modes of a key.** `modes: C major` draws C ionian, D dorian, E phrygian… side by side, each with its characteristic note. Other keys in the block apply to every mode. On a keyboard without a `range`, each mode goes from its own tonic to its tonic, so you see and hear where each one starts. With a `range` such as `C4-B4`, every mode lights the same seven white keys: only the root and the characteristic note show the difference, and each one still plays from its own tonic.

````markdown
```keyboard
modes: C major
columns: 4
```
````

<div class="mn-live" markdown="0"><pre><code class="language-keyboard">modes: C major
columns: 4</code></pre></div>

**Fingering** (keyboards): on a scale, `fingering: 1 2 3 1 2 3 4 5` puts one finger on each note of one octave, from the root up to the root above. The pattern repeats each octave, and the root where two octaves meet takes the finger that carries the pattern on, as method books write it: over two octaves, C major is 1 2 3 1 2 3 4 1 2 3 1 2 3 4 5, and Bb major written `2 1 2 3 1 2 3 4` puts 4 on the middle Bb, so the thumb can pass under to C. Without a `range`, the keyboard shows two octaves from the tonic, as for any scale, with fingers on both. Give it a `range` and every octave in the range stays lit, and every key gets its finger. `labels` works too: the labels stay on the keys, and the finger numbers get their own row under them. Fingers go from 1 (thumb) to 5 (little finger).

`fingering: auto` gives the standard fingering of a major, natural minor, harmonic minor or melodic minor scale (going up), as method books teach it, for the right hand. `fingering: auto left` gives the left hand's, an octave lower (C major from C3 to C5). The title says which hand, unless you give a `title`. Other scales need their fingers written.

````markdown
```keyboard
scale: Eb major
fingering: auto left
range: C3-B4
```
````

<div class="mn-live" markdown="0"><pre><code class="language-keyboard">scale: Eb major
fingering: auto left
range: C3-B4</code></pre></div>

`fingering: auto both` draws two keyboards, one above the other: the right hand's fingering, then the left hand's an octave lower, each as `auto` and `auto left` draw it, titled with its hand and played on its own. A `title` gets the hand after it ("Daily scale, right hand"), a `range` goes on both keyboards, and `columns: 2` puts them side by side. `both` and `both hands` work too. It needs a block of its own: in a `---` row, the block says so.

````markdown
```keyboard
scale: G major
fingering: auto both
```
````

<div class="mn-live" markdown="0"><pre><code class="language-keyboard">scale: G major
fingering: auto both</code></pre></div>

On a list of notes, `fingering:` puts one finger on each note, in the order you write them: a five-finger position, or any hand position. Notes with an octave are those exact keys (`notes: C4 D4 E4 F4 G4`). Notes without one each go to the octave nearest the note before, so `notes: C D E F G` is C4 to G4, `notes: G F E D C` is G4 down to C4, and the keyboard shows just those keys. With a `range`, the first note takes its first key inside the range, and every octave stays lit, as for scales. `labels` works as for scales too. When the fingers and the notes don't match, a key comes twice or a note falls past the range, the block says so.

A five-finger position in C:

````markdown
```keyboard
notes: C D E F G
fingering: 1 2 3 4 5
```
````

<div class="mn-live" markdown="0"><pre><code class="language-keyboard">notes: C D E F G
fingering: 1 2 3 4 5</code></pre></div>

The altered scale is spelled without double sharps. When its usual jazz spelling would need them, it takes the superlocrian spelling instead: G# altered is G# A B C D E F# (R b2 b3 b4 b5 b6 b7), not G# A A## B# C## E F#.

Known scales: altered, augmented, bebop (major, minor, locrian), blues (minor, major, composite), chromatic, diminished, dorian (and #4, b2), double harmonic major, egyptian, enigmatic, flamenco, harmonic major, harmonic minor, hirajoshi, hungarian major and minor, in-sen, iwato, kumoijoshi, locrian (and #2, 6, major), lydian (and #9, augmented, dominant, minor), major, major pentatonic, melodic minor, minor, minor pentatonic, mixolydian (and b6), neapolitan major, oriental, pelog, persian, phrygian, phrygian dominant, prometheus, scriabin, spanish heptatonic, ultralocrian, whole tone, and more: every scale [tonal](https://github.com/tonaljs/tonal) knows.

## Arpeggios

`arpeggio: Am7` draws a chord's notes on a fretboard, like `chord: Am7`, but labeled with intervals (R, b3, 5, b7) by default; the root has its own color. Add a position to learn it one shape at a time, as for scales:

- `position: 1` to `5`, or `shape: E`, `D`, `C`, `A`, `G`: the chord tones of that CAGED shape. Each shape is the CAGED position of the root's major scale (natural minor for chords with a minor third), keeping only the chord's notes. Chord notes outside that scale (G7's F, Caug's G#) are added on the string that keeps the hand in place.
- `positions: all` (or a list, `positions: 1 3`) draws the shapes side by side in neck order, each one at or above the one before; `frets:` with one position draws it in the lowest octave inside those frets. These are the same rules as for scale positions.
- A chord with a position is an arpeggio too (`chord: G7` with `shape: A`), unless the block also has a `scale:` (see [a chord over a scale](#which-scale-fits)). `labels:` works as usual. Arpeggios have no 3NPS positions.
- One arpeggio shape is titled with the chord and its shape ("G7 arpeggio, A shape"), like the diagrams of `positions:`; `title:` replaces it.
- On a keyboard, `arpeggio:` plays the notes one at a time. Without a `range`, it shows two octaves from the root to the root, as scales do: `arpeggio: Am7` goes from A3 to A5.
- Use `arpeggio:` or `chord:`, not both.

````markdown
```fretboard
arpeggio: Am7
positions: all
columns: 3
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">arpeggio: Am7
positions: all
columns: 3</code></pre></div>

## Tab exercises

Add `exercise:` to a fretboard with a scale or an arpeggio and one position, and the block draws the run as a tab under the diagram. Play it in time with the tab's player bar: metronome and tempo, and a count-in under **Settings**.

- `exercise: up`, `down` or `up-down`. `up-down` plays the notes in the order the diagram plays them: from the lowest root up to the highest note, down to the lowest note, and back up to the root.
- `rhythm: 8ths` (the default), `triplets` or `16ths`, in 4/4: the metronome clicks the quarters. The last bar ends with rests.
- `tempo: 80` (or `bpm:`), from 20 to 240. Without it, the app's tempo, else 60.
- A note the position has on two strings plays once, on the lower string.
- `strings:` and `frets:` work as usual. One position per block: `exercise:` doesn't go with `positions:` or `---`.
- With a [capo](#capo), the tab shows the frets the diagram shows. By default they count from the capo, and the tab marks the capo, so it sounds where the capo puts it. With `frets-from: nut`, the tab shows the real neck's frets instead. Both sound the same: A minor pentatonic `position: 1` with `capo: 2` is a tab on frets 3 to 6 from the capo, or 5 to 8 from the nut.

````markdown
```fretboard
scale: A minor pentatonic
position: 1
exercise: up-down
rhythm: 8ths
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">scale: A minor pentatonic
position: 1
exercise: up-down
rhythm: 8ths</code></pre></div>

Apps draw the tab with alphaTab (the `tab` option of the [JavaScript API](api.md)). On web pages, the [tab bundle](publish.md) draws it. Without either, the tab's alphaTex shows under the diagram, as a `tab` block holds it.

## Which scale fits

**Scales for chords.** On a keyboard or a fretboard, `scales-for:` with the chords of a song draws the scale that fits them best. The title names the scale, and any chord notes outside it. `scales-for-notes:` does the same for a list of notes. Other keys (`frets`, `labels`, `position`, `positions`, `range`…) work as for `scale:`.

````markdown
```fretboard
scales-for: G D Em C
frets: 0-5
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">scales-for: G D Em C
frets: 0-5</code></pre></div>

The best scale has the fewest notes outside the chords. A usual scale with exactly the notes given, no more, comes first: `scales-for-notes: C D E G A` is C major pentatonic, not C major with F and B missing. When several tie, major and minor come first, then their modes, then the pentatonic and blues scales, then the harmonic and melodic minor. The tonic comes from the first chord's root most, then from the last chord and a V → I move: for G D Em C that's G major; for Dm C G, D dorian; for Dm7 G7 Cmaj7, C major; for Am Dm E7, A harmonic minor. For a list of notes, the first note is the tonic: `scales-for-notes: D E F G A B C` is D dorian. A blues (dominant seventh chords on I and IV, as `A7 D7 E7 A7`) gets the blues scale, titled with the other usual choices: "A blues scale (or A minor pentatonic, A mixolydian)". A single letter in `scales-for:` is a major chord (`G C D` are three chords); in `scales-for-notes:` it's a note, and notes can have octaves (`C4 E4 G4`).

**A chord over a scale.** Give both `scale:` and `chord:` and the scale stays drawn, with the chord's notes solid and the scale's other notes hollow: the notes to aim for when you solo over that chord. A chord note that isn't in the scale is drawn faint. `arpeggio:` works like `chord:` here. With `position:` or `positions:`, you get the scale's positions with the chord tones marked; a chord or arpeggio without `scale:` draws its own [arpeggio positions](#arpeggios).

````markdown
```fretboard
scale: A minor pentatonic
chord: Am7
frets: 5-8
labels: intervals
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">scale: A minor pentatonic
chord: Am7
frets: 5-8
labels: intervals</code></pre></div>

## Progressions

A `progression` block writes a progression once and shows its chords in any key: roman numerals, Nashville numbers or chord names, each chord with its numeral and a diagram.

````markdown
```progression
I V vi IV
key: G
functions: yes
```
````

<div class="mn-live" markdown="0"><pre><code class="language-progression">I V vi IV
key: G
functions: yes</code></pre></div>

| Key                          | Meaning                                                                                                                                                                                                            |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| chords line                  | The chords: `I V vi IV`, `1 5 6m 4` or `G D Em C`. Spaces, commas or bar lines between them. Also `progression:`.                                                                                                  |
| `key`                        | `G`, `Em`, `F# minor`, `Bb major`. Needed for numerals; chord names without a key get the likeliest one (shown, with others).                                                                                      |
| `transpose`                  | Semitones up or down, `transpose: -2`: the key moves, and chords are spelled for the new key.                                                                                                                      |
| `numerals`                   | `roman`, `nashville` or `none`. By default, Nashville when you wrote Nashville numbers, else roman.                                                                                                                |
| `functions`                  | `yes` writes each chord's function under it: tonic, subdominant, dominant, secondary dominant, neapolitan, borrowed, chromatic, tonicization or passing.                                                           |
| `instrument`                 | `guitar` (default, or the note's instrument) or `piano`.                                                                                                                                                           |
| `diagrams`                   | `no` shows only the chord names.                                                                                                                                                                                   |
| `voice-leading`              | `yes` (piano): each chord in the inversion that moves least from the one before (close or open, with a left-hand bass with `hands: left+right`). On by default for shell and rootless voicings; `no` turns it off. |
| `voicing`, `octave`, `hands` | Piano voicings for every chord, as in [piano voicings](#piano-voicings): `voicing: rootless` or `voicing: shell` for a ii-V-I.                                                                                     |
| `tuning`                     | For guitar diagrams, as for chords.                                                                                                                                                                                |
| `title`                      | A title above the progression.                                                                                                                                                                                     |
| `harmonize`                  | `triads`, `sevenths`, `sus` or `power`: draws the chords of the scale in `key:`, one per degree, instead of a chords line. See [harmonize a scale](#harmonize-a-scale).                                            |
| `time`, `tempo`, `strum`     | How the progression plays in time. See [play a progression in time](#play-a-progression-in-time).                                                                                                                  |

The chords line can go before or after the keys, and a long progression can take several lines. Keys are major or minor (`key: D dorian` is refused, except with [`harmonize`](#harmonize-a-scale)). A key that would need more than 7 sharps or flats, such as `Gb minor`, is refused: write the other name, `F# minor`.

**Finding the key.** Chord names without a key get the likeliest one. The first chord counts most, then the last one, and a V7 → I move (also from the last chord back to the first: All of Me's C E7 A7 Dm7 E7 Am D7 G7 is in C major, its E7, A7 and D7 secondary dominants). The other keys shown hold as many of the chords as the first: `Am F C G` shows C major, not G major (no F). When the chords play in a mode, the block says so: `Dm C G` is in D dorian (i bVII IV), `C Bb F C` in C mixolydian. Every chord must fit the mode, and a C7 going to F is V7/IV: `C C7 F C` is in C major. A blues is in the key of its first chord: `A7 D7 E7 A7` shows "Key: A major (blues)" with I7 IV7 V7, as blues players read them, not V7/IV.

**Functions.** Secondary dominants include the diminished chords that lead to a chord of the key: `#iv°` and `vii°/V` (F#dim in C) both lead to G, and F#dim7 written as a chord name shows `vii°7/V`. `bII` (Db in C, Bb in A minor) is the Neapolitan. In a blues, I7 is the tonic and IV7 the subdominant. A dominant seventh going to a chord a fifth below is that chord's V7, even when the key has it: G7 to Cmaj7 in A minor is V7/bIII, not bVII7. A ii-V-I to a chord outside the key is a tonicization: in Blue Bossa (C minor), Ebm7 Ab7 Dbmaj7 reads ii7/bII V7/bII bIImaj7. The ii of a secondary dominant is a tonicization too: Gm7 C7 F in C reads ii7/IV V7/IV IV. A diminished chord that goes down a half step to the next chord is a passing chord: in C/E Ebdim7 Dm7, Ebdim7 reads biii°7, passing. In a minor key, VI is a subdominant and VII a dominant (VII to i is the aeolian cadence). In a mode that has its own bVII, such as mixolydian, bVII is a subdominant.

**Numerals.** Uppercase is major, lowercase minor: `I`, `ii`, `V`, `vi`. Add `°` (or `o`) for diminished, `ø` for half-diminished, `+` for augmented, and any chord ending: `V7`, `ii7`, `Imaj7`, `vii°7`, `IVadd9`. `b` and `#` move a chord off the scale: `bVII`, `bVI`, `#iv°`. `bb` and `##` move it two half steps, as a harmonized ultralocrian's `bbVII`. `V/V` and `V7/ii` are secondary dominants (the chord in the key of the numeral after the slash), and a number after the slash is the bass: `I/3` is C/E in C. Figured bass reads as an inversion, as theory books write it: `I6` is C/E (first inversion), `I64` C/G, `bII6` (or `N6`) the Neapolitan sixth Db/F, and `V65`, `V43`, `V42` the inversions of G7 (G7/B, G7/D, G7/F). For an added sixth, write `Iadd6` (C6) or the chord name. A bass after a slash works too (`V7/7` is G7/B in C). Nashville numbers don't take figures.

**Minor keys.** Write `i iv v` (or `V`), `bIII bVI bVII`. The plain `III`, `VI` and `VII` mean the same chords (C, F and G in A minor), and `vii°` is the chord on the raised seventh (G#dim in A minor). `#vi` raises the sixth (F#m in A minor).

**Nashville numbers.** `1 5 6m 4`: a plain number is a major chord, `m` or `-` makes it minor (`6m`, `2-7`), and `b7`, `5/3` (the bass) work as above. Every number after the degree is shown raised, `5⁷`, `2-⁷`, `1maj⁷`, `5⁷sus⁴`, so 57 doesn't read as fifty-seven; a bass after a slash stays as written (`5/3`). You can type `57` or `5⁷`.

**Key changes.** `---` starts a new section with its own `key:`. Settings before the first `---` apply to every section.

````markdown
```progression
diagrams: no
---
I IV V I
key: C
---
I IV V I
key: D
```
````

<div class="mn-live" markdown="0"><pre><code class="language-progression">diagrams: no
---
I IV V I
key: C
---
I IV V I
key: D</code></pre></div>

Guitar diagrams use the voicings that make the whole progression easiest to play, as `progression:` does in a `chord` block. Piano chords are in root position from middle C, unless you ask for `voice-leading`.

`caption: fingering` writes how to play each chord under its diagram, in the voicing the progression picked (voice-led piano voicings too), as in a [chord block](#fingering-in-words). Put it before the first `---` for every section. With `diagrams: no` there is nothing to caption.

**Voice leading** (piano) moves each note of a chord to its own note of the next one, as little as it can, and keeps common tones. With `voice-leading: yes`, each chord takes the close-position inversion that moves least: ii7 V7 Imaj7 in C is D F A C, D F G B, C E G B. The first chord is in root position near middle C, and the lowest note stays between F3 and G4. A slash chord's bass sounds below the chord; when it is the third or the seventh, the chord above doesn't play it again (G/B is B2 D4 G4). Add `hands: left+right` for the pop texture: the root in the left hand, the voice-led chords in the right (I vi IV V in G: G2 + G3 B3 D4, E2 + G3 B3 E4, C3 + G3 C4 E4, D3 + A3 D4 F#4). A bass line written with slash chords keeps its steps. Each slash chord's bass, and the bass of the chord right after it, takes the octave nearest the bass before it, and goes below C2 only when no other octave fits (C G/B Am C/G F: C3 B2 A2 G2 F2). Chords without a slash keep their root from octave 3 down. `voicing: open` voice-leads open voicings, the lowest note between C3 and C4. Without voice-leading, open voicings start between F3 and E4, so a progression doesn't climb.

Shell and rootless voicings do this by default. Rootless voicings switch between form A and form B, and shells between R-3 and R-7, so the chords stay around middle C: ii7 V7 Imaj7 with `voicing: rootless` is Dm7 (A) F3 A3 C4 E4, G7 (B) F3 A3 B3 E4, Cmaj7 (A) E3 G3 B3 D4. `voicing: rootless B` or `shell R-7` sets the first chord's form. Rootless voicings never blur in the low register, and after the first chord they start at D3 or above, so a long progression doesn't sink to C3. Shells move their third and seventh as little as they can, and keep the root low (F2 to G3). A shell never puts its third too close above a low root, where the two notes blur (the low interval limits: a minor third not below C3, a major third or a fourth not below Bb2): that chord takes the other form, so Am7 starts A2 G3 C4 (R-7), not A2 C3 G3, and the next chords go on alternating. With `hands: left+right` the third is a tenth above the root, so the R-3 form stays (A2 + C4 G4). After the first chord, the third and the seventh lead, and the left-hand root goes where they need it, from C2 to G3: iiø7 V7 i7 in A minor is B2 + D4 A4, E2 + D4 G#4, A2 + C4 G4. `octave` moves everything up or down by octaves (3 is the default). `voice-leading: no` gives every chord the same form and octave.

````markdown
```progression
iiø7 V7b9 i6
key: C minor
instrument: piano
voicing: rootless
```
````

<div class="mn-live" markdown="0"><pre><code class="language-progression">iiø7 V7b9 i6
key: C minor
instrument: piano
voicing: rootless</code></pre></div>

### Harmonize a scale

`harmonize:` draws the chords of a scale instead of a progression you write: the chord on each degree, with its numeral and a diagram. Leave out the chords line. `key:` takes any scale of 7 notes: major and minor keys, the modes (`D dorian`, `E phrygian`), `A harmonic minor`, `A melodic minor`, and other 7-note scales such as `C phrygian dominant`.

- `harmonize: triads` stacks three notes of the scale in thirds on each degree, `sevenths` four.
- `harmonize: sus` puts a sus4 on each degree whose fourth is perfect, else a sus2 (F in C major: Fsus2, because B is an augmented fourth above F).
- `harmonize: power` puts a power chord (root and fifth) on each degree.

A sus or power chord needs a perfect fifth, so a degree without one (the diminished degree, vii° in a major key) is left out, and a line under the key says so.

````markdown
```progression
key: A harmonic minor
harmonize: sevenths
```
````

<div class="mn-live" markdown="0"><pre><code class="language-progression">key: A harmonic minor
harmonize: sevenths</code></pre></div>

The numerals read back to the same chords in a progression. Major keys, minor keys and the modes write them as the rest of this block does: D dorian is i ii bIII IV v vi° bVII. Other scales write theirs in the major or minor key of their third, and a minor key marks the 6th and 7th it raises, so A melodic minor with sevenths is i(maj7) ii7 bIII+maj7 IV7 V7 #viø7 viiø7 (vii° is the leading tone, as in A minor). The minor-major seventh is written as method books write it, Am(maj7) and `i(maj7)` (lowercase for the minor third), and the augmented-major seventh C+maj7 and `bIII+maj7`. A progression reads these and the older spellings (`imaj7`, `imMaj7`, `bIIImaj7#5`).

`functions: yes` names each chord's function in the key the numerals are written in. A chord that the key reads as something else (D7 in A minor reads as V7/bVII) gets its function by degree instead (minor: tonic, subdominant, tonic, subdominant, dominant, subdominant, dominant), so the melodic minor's IV7 is a subdominant. `transpose`, `instrument`, `numerals: nashville`, the piano keys and the play bar work as for any progression. `harmonize:` alone in a first part (no `key:`) is shared by every section, each section with its own `key:`. A first part with both `harmonize:` and `key:` is a section of its own, so you can put two harmonized scales one after the other, or a harmonized scale before a progression. `harmonize: none` turns a shared `harmonize:` off in one section.

### Play a progression in time

With playback on, a `progression` block has a bar below its chords. It plays the progression in time, one chord a bar, so you can practice the changes or solo over them. The bar has Play, Loop, Count-in (one bar of clicks first), Click (a metronome click on each beat, on by default), the tempo, the strum (how each chord is played), the sound, Copy as image (the whole block as a picture) and Full screen. The chord that plays lights up. It is the block's only bar: click a chord diagram to hear that chord, on the sound the bar chose (the diagrams are not redrawn for the other instrument). The volume is the app's setting.

- `time:` the time signature, 4/4 by default. 6/8, 9/8 and 12/8 count dotted quarters.
- `tempo:` (or `bpm:`) the tempo, 20 to 240 beats a minute. Without it, the app's tempo.
- `strum:` how each chord is played: `beats` (a down strum on each beat, the default), `bar` (one strum that rings through the bar), `arpeggio` (eighth notes: the bass, then up the strings and back down), or a strumming pattern such as `D - D U - U D U` (played in every bar, in the block's time).

Every section plays in turn, and the first section's `time`, `tempo` and `strum` apply to all of them. A piano progression plays on piano.

````markdown
```progression
I vi IV V
key: G
time: 4/4
tempo: 80
strum: D - D U - U D U
```
````

<div class="mn-live" markdown="0"><pre><code class="language-progression">I vi IV V
key: G
time: 4/4
tempo: 80
strum: D - D U - U D U</code></pre></div>

## Circle of fifths

A `circle` block draws the circle of fifths: the 12 major keys, their relative minors and the diminished chords, with each key signature around the outside. The chosen key's chords are tinted, with their numerals; its tonic and its IV and V (iv and V in minor: the dominant of the harmonic minor, as cadences play it; `dominant: minor` marks v instead) stand out. A row of the key's chords sits under the wheel.

````markdown
```circle
key: G
```
````

<div class="mn-live" markdown="0"><pre><code class="language-circle">key: G</code></pre></div>

| Key          | Meaning                                                                                           |
| ------------ | ------------------------------------------------------------------------------------------------- |
| `key`        | `G`, `Em`, `F# minor`, `D dorian`, or a first line with the key alone. C major by default.        |
| `mode`       | `major`, `minor`, `dorian`, `phrygian`, `lydian`, `mixolydian`, `locrian`, `ionian` or `aeolian`. |
| `chords`     | `triads` (default) or `sevenths`.                                                                 |
| `neighbours` | `no` draws IV and V like the other chords.                                                        |
| `dominant`   | Minor keys: `major` (default) marks V, from the harmonic minor (B in E minor); `minor`, v.        |
| `title`      | A title above the wheel.                                                                          |

A key that would need more than 7 sharps or flats (`Gb minor`, `G# major`) is refused: write the other name (`F# minor`, `Ab major`).

With playback on, a click on a key or a chord plays it, and the play button plays the key's scale.

## From a note's properties

An empty `chord`, `fretboard`, `keyboard`, `strum` or `picking` block can draw what the note's properties say, so a note doesn't repeat its frets, its scale, its arpeggio or its strumming or picking pattern in the body. The kind of note comes from its type tag (`type/music/guitar/arpeggio`), as in Music Practice, so a note draws the same in Obsidian and on Publish. Apps pass the note's properties to the library (Music Practice does); on Obsidian Publish, see [Publish](publish.md). A block with content always draws its content.

| Properties                                                                     | Draws                                                                                                                                                                                       |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `chord_symbol`, `frets`, `fingers`, `position`                                 | A guitar chord (`position` from 1; 0 or empty: computed).                                                                                                                                   |
| `chord_symbol`, `pitches`, `fingering`                                         | A piano chord, when a tag has a `piano` segment (`type/music/piano/chord`).                                                                                                                 |
| `scale_root`, `scale_type`, `shape`                                            | A scale on a fretboard; `shape` `Box 2`, `CAGED E` or `3NPS` picks a position.                                                                                                              |
| `scale_root`, `scale_type`, `fingering_rh`                                     | A scale on a keyboard, with its fingering.                                                                                                                                                  |
| `chord_symbol`, `shape` (arpeggio note)                                        | An arpeggio on a fretboard (a keyboard on piano), when a tag is `type/music/<instrument>/arpeggio`. A CAGED `shape` (`E`, `CAGED E`, `E shape`) picks it; other shapes draw the whole neck. |
| `chord_symbol`, `shape` (guitar chord note)                                    | In an empty fretboard: the chord's arpeggio, in its CAGED `shape` when it has one.                                                                                                          |
| `strum_pattern`, `time_signature`, `strum_feel`, `chord_symbol`, `bpm_current` | A strumming pattern: one bar per list item. A feel of `swing` or `shuffle` swings, `60%` sets the ratio, and `bpm_current` from 20 to 240 is the tempo.                                     |
| `picking_pattern`, `time_signature`, `chord_symbol`, `bpm_current`             | A fingerpicking pattern in an empty `picking` block: a pattern name, or the pattern, one bar per list item. `bpm_current` from 20 to 240 is the tempo.                                      |

Wherever the table names `chord_symbol`, a note without one gets its chord from `chord_root` and `chord_quality`, the two properties the Obsidian Starter Kit's templates ask for: `A` and `Minor 7` give Am7, `A` and `5 (Power)` give A5, and a root alone gives its major chord. A `chord_symbol` always wins.

## Several diagrams

Separate diagrams with a line of three dashes (`---`) to draw them side by side: a song's chords, a progression, the positions of a scale. The row wraps on narrow screens.

````markdown
```chord
G 320003 210003
---
C x32010 x32010
---
D xx0232 xx0132
---
Em 022000 023000
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">G 320003 210003
---
C x32010 x32010
---
D xx0232 xx0132
---
Em 022000 023000</code></pre></div>

Settings for every diagram go in a first part, before the first `---`. It holds only shared keys: `orientation`, `hand` and `labels` for every block; `instrument`, `tuning`, `range`, `capo`, `frets-from`, `sounds`, and the piano keys `voicing`, `inversion`, `octave`, `hands` and `fingering` for chords; `range` for keyboards; `tuning`, `frets`, `capo` and `frets-from` for fretboards. A diagram's own keys win over them (an empty key, like `labels:` alone, keeps the shared value). `columns` draws a grid with at most that many columns (1 to 12); on narrow screens it wraps rather than shrinking the diagrams. With `columns`, any other key in that part is refused by name.

````markdown
```fretboard
frets: 5-8
labels: intervals
columns: 2
---
A minor pentatonic
---
title: A blues
scale: A blues
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">frets: 5-8
labels: intervals
columns: 2
---
A minor pentatonic
---
title: A blues
scale: A blues</code></pre></div>

A long title on a chord diagram or a fretboard wraps onto two or three lines. It never makes the diagram wider. The other diagrams of the block keep the same room above them, so their necks line up. Keyboards keep their title on one line.

A mistake in one diagram is shown in its place; the others still draw. A block holds at most 32 diagrams, each at most 12 strings or 88 keys. A block with only `---` lines draws nothing, like an empty one. Chord charts (`chords`) don't split: `---` is text there.

## Orientation and left-handed diagrams

`orientation: horizontal` turns a guitar chord sideways: the strings run across with the high string on top, as in tabs, and the nut is on the left.

````markdown
```chord
orientation: horizontal
---
A x02220 x01230
---
Bm x24432 x13421
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">orientation: horizontal
---
A x02220 x01230
---
Bm x24432 x13421</code></pre></div>

`orientation: vertical` stands a fretboard up, with the nut on top and the low string on the left, like a chord diagram, and draws a keyboard with its low notes at the bottom.

````markdown
```fretboard
A minor pentatonic
frets: 0-5
orientation: vertical
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">A minor pentatonic
frets: 0-5
orientation: vertical</code></pre></div>

`hand: left` mirrors guitar chords and fretboards for left-handed players: the low string on the right, the nut on the right. Keyboards are the same for both hands.

````markdown
```chord
hand: left
---
A x02220 x01230
---
E 022100 023100
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">hand: left
---
A x02220 x01230
---
E 022100 023100</code></pre></div>

Text always stays upright. Apps using the library can set the default orientation per block and the hand (Music Practice has settings for them); on Obsidian Publish, see [Publish](publish.md).

## Note names: solfège and German

`naming: solfege` shows the notes as Do Ré Mi Fa Sol La Si, with ♯ and ♭: the dot labels, the key labels, the string names, the titles and the chord symbols. A solfège chord has a space before its quality: `Ré m7`, `Sol 7`, `Do/Sol`.

````markdown
```fretboard
A minor pentatonic
frets: 5-8
naming: solfege
```
````

<div class="mn-live" markdown="0"><pre><code class="language-fretboard">A minor pentatonic
frets: 5-8
naming: solfege</code></pre></div>

`naming: german` writes H for B natural and B for B♭, as German-speaking musicians do: `H7`, `B` for B♭ major. The other notes keep their letters.

````markdown
```progression
key: F
I IV V
naming: german
```
````

<div class="mn-live" markdown="0"><pre><code class="language-progression">key: F
I IV V
naming: german</code></pre></div>

You can write the notes in any of the three systems: `chord: Rém`, `Sol7`, `scale: La mineur`, `notes: Do Mi Sol`, `key: Sol`, `range: Do3-Si4`, `H7`. Solfège names start with a capital (`la` and `do` stay words). Accents are optional (`Re` is Ré), and `Fa dièse` and `Si bémol` read as F♯ and B♭. The forms the library shows read back too: `Ré m7`, `Sol 7/Si`. Scale and mode words stay in English (`La minor pentatonic`), except `majeur` and `mineur`.

Letter names come first, so notes you already wrote never change:

- `Do` alone is D diminished (`Do7` is D°7), as before. It is C in a block with `naming: solfege`, and on a line with other solfège names (`Sol Rém Do`). In a solfège block, write `Ddim` or `D°` for D diminished.
- `H` is B natural in the values of keys (`chord: H7`, `key: H dorian`), where it was a mistake before. On a block's first line, in a progression line or a chart, `H` stays as written unless the block has a `naming:` line.
- A bare `B` (no ♯ or ♭) is B♭ only in a block that has its own `naming: german` line. Everywhere else it is B natural, as before; an app's default naming never changes it. In a German block, write `H` for B natural: `tuning: E A D G H E` (or `EADGHE`).
- A chart's brackets hold any text: a chart is read only when it has a `{naming: …}` directive.
- A word that only starts with a syllable stays a word: `[Solo]`, `Six`, `Lamentation`.

What you write by hand stays as you wrote it: titles (`title:`, `{title}`) and lyrics are never rewritten. CAGED shapes keep their letters (`E shape`). German note words (Fis, Es, Dur, Moll) and lowercase minor keys are not read.

The `naming:` line names the whole block, every diagram of a row. In a chart, write it as a directive: `{naming: solfege}`. Apps can set the default for showing (the `naming` render option); on Obsidian Publish, see [Publish](publish.md). `caption: fingering` sentences stay in letters; `caption: formula` and `caption: tuning` follow the naming. So do the [note names on tabs and scores](#note-names-on-the-notes), from the app's or the page's naming.

## Language of the texts

The texts a block shows or announces can be in French. English is the default, and the fallback. French is the first translation; there are no other languages yet.

What the language changes:

- The bars under the blocks: Play, Pause, Stop, Loop, Count-in, Metronome, the tempo, Copy as image, Full screen, the Settings panel of a tab (Follow the music, Note names, Count-in, Reset) and a chart's Simplify.
- The view switches (Tab / Score / Both, Guitar / Piano) and the playback choices (On the beats, Once a bar, Arpeggio).
- The labels of sliders and menus, and their values.
- What screen readers read: the names of buttons and diagrams ("Play G chord diagram"), the tooltips, and the descriptions of diagrams.
- The messages a block shows when its source has a mistake, while it loads, and when it can't play.

What stays as it is, on purpose:

- The block syntax: its keys and values (`chord:`, `labels: notes`, `instrument: piano`, `staves: both`). It is the same in every language, so a note draws in every app and on every site, whatever their language.
- What a message quotes from your text, or tells you to write. In `staves: utilisez tab, score ou both, reçu « piano »`, the words `staves`, `tab`, `score` and `both` stay: that's what you write.
- Note names in letters, chord symbols, and interval and degree labels (R, b3, 5).
- Scale and chord type names inside titles ("A minor pentatonic").
- The [`music-notation check`](check.md) command. It stays in English.
- alphaTab's own messages in tabs and scores: the detail after "ligne 3, colonne 8 :".

French note names (Do Ré Mi) are a separate choice: [`naming: solfege`](#note-names-solfège-and-german). The language doesn't change the naming.

Where the language comes from:

- On a web page and on Obsidian Publish: the page's own language. See [Obsidian Publish](publish.md).
- In apps: the app passes it (the `language` option, see [JavaScript API](api.md#language-of-the-texts)), else English. The Music Practice plugin passes Obsidian's language from its next release.

The language is read when a block is drawn. A block drawn again takes the new language; the blocks already on the page don't switch.

A French text that reads wrong or odd? Report it in the [GitHub issues](https://github.com/dsebastien/music-notation/issues).

## Root marks without color

The root is drawn in its own color. `root-mark: shape` makes it a shape too, for players who don't tell the colors apart: the root's dots are rounded squares (the finger or label still inside), an open root string is a square ring, and a root key gets a small square.

````markdown
```chord
G 320003 210003
root-mark: shape
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">G 320003 210003
root-mark: shape</code></pre></div>

The line names the whole block, every diagram of a row, and works in `chord`, `keyboard`, `fretboard` and `progression` blocks. `root-mark: color` is the default. Apps can make shapes the default (the `rootMark` render option, a setting in Music Practice); on Obsidian Publish, set `rootMark: 'shape'` in the page options (see [Publish](publish.md)).

Every diagram also has a description for screen readers, with no key to write: a chord diagram's fingering in words and the strings its root is on, a keyboard's keys from low to high, a fretboard's notes string by string.

## Hear the diagrams

Apps that turn playback on (Music Practice does, and Obsidian Publish pages through `publish.js`) make chord, keyboard and fretboard diagrams playable:

- Click a diagram to hear it. Click it again while it plays to stop it. With the keyboard, Tab moves to each diagram: Space or Enter plays or stops it, Escape stops it.
- Click a dot, an open string's circle or a key to hear only that note.
- Under the block, one bar plays its diagrams, also for a single diagram. Nothing covers the diagrams.
- Play is the first button of every bar (diagrams, strumming and picking patterns, progressions, charts, tabs): round, a little larger than the others, filled with the theme's accent color. Every button of a bar is at least 24 × 24 px. On a touch screen, the buttons are 44 px, with more room between them, so a finger doesn't press the one next to it.

In a block with several diagrams (`---`, `voicings:`, `positions: all`, modes, both hands), the diagram you clicked last is the selected one. It has a light outline, and the bar shows its name. At the start, the first diagram is selected. The bar has:

- **Play / stop**: plays the selected diagram. A guitar chord strums from the low string up (about 12 ms between strings), then rings. A piano chord is struck as a block. A keyboard with `chord:` lights the voicing it plays, not the chord's notes in every octave: root position from the lowest root, a slash chord's bass at the bottom, or its fingered keys (`chord: G7` lights and plays G4 B4 D5 F5); when the range is too narrow for every chord tone, it lights and plays every chord note in it. A scale, mode or arpeggio starts on its tonic: it goes up to the highest note drawn, down to the lowest, and back up to the tonic, so every note drawn plays. A list without a root goes from the lowest note up and back down. The run swells a little going up and eases coming down; the first note and the tonics lean a little, and with a chord over a scale, its notes are slightly louder than the passing notes. A list of notes with exact keys (`notes: C4 E4 G4`, or a list with a `fingering`) plays in the order written, then back: `notes: G F E D C` with `fingering: 5 4 3 2 1` plays G down to C and back up to G.
- **Play all in turn** (blocks with several diagrams): each diagram once, from the first, with a pause of one beat between two diagrams. The selection follows the diagram that plays. With Loop on, it starts again after the last one.
- **Loop**: plays the selected diagram again and again, or the whole row with Play all in turn.
- **Speed**, when the selected diagram plays several notes: the tempo of a scale ("90 BPM"), or the time between two strings of a strum ("12 ms"; 12 ms on guitar and 0 on piano by default; once you move it, it stays when you change the sound). The value shows next to the slider.
- **Sound**: what plays the block. Four guitars, then the piano: "Guitar (steel)", "Guitar (nylon)", "Guitar (clean)", "Guitar (overdrive)" and "Piano" ("Guitare (folk)", "Guitare (classique)", "Guitare (son clair)", "Guitare (son saturé)" and "Piano" in French). The menu shows what plays now: Piano on a keyboard or a piano chord, else the block's guitar (steel when nothing chooses one). A guitar you pick here plays for the whole block: see [which guitar plays](#which-guitar-plays).
- **Copy as image** (the picture button): copies the selected diagram, with its title and its caption, to the clipboard as a picture, to paste in a chat, a slide or a document. Shift+click copies the whole block. A block with one diagram copies the whole block. The picture has the colors of your theme, on the page's background, and leaves the bar out. "Copied" shows next to the button; if the browser refuses, it says what to do. With playback off, the button stays, alone on a small bar under the block, and copies the whole block.
- **Full screen** (the last button): the block fills the screen. It grows to the largest size that fits, both ways, centered, and fits again when the screen's size changes; the bar keeps its size at the bottom. It is the same drawing, larger: nothing is drawn again (a chart's text wraps again). A block that can't fit at any size, such as a long chord chart, is shown up to 1.5 times larger and scrolls. Escape, or the button again, goes back to the page, where it was. In full screen, the space bar plays and pauses, wherever the focus is (a text field keeps its space). Every block has it: diagrams, the circle of fifths, strumming and picking patterns, progressions and chord charts. With playback off, it sits next to Copy as image on the small bar.

The volume is not on the bar. It is a setting of the app: in Music Practice, Settings → Playback; on Obsidian Publish, `play: { volume }` in `window.musicNotationOptions` (see [Publish](publish.md)). The same goes for the room: every block, tabs and scores included, plays in a small room, light by default, and the page or the app sets its level and length. There's no block line for it: see [the room and the amplifier](sounds.md#the-room-and-the-amplifier).

Going from a guitar to the piano, or back, also stops what is playing, then redraws every diagram of the block for that instrument, with the same notes. A piano chord becomes a guitar chord diagram you can play, the easiest grip of that chord (C is x32010), with the same labels; a scale or a list becomes a fretboard. A title's "right hand" or "left hand" is dropped on guitar. A guitar chord or a fretboard becomes a keyboard with those exact keys. A keyboard becomes a fretboard, frets 0 to 12 (up to 24 for high notes); notes below the low E or past fret 24 are left out. The title and the root come along, and so do note, degree and interval labels; finger numbers turn into note names. Choose the diagram's own instrument to get its drawing back. A click on a note plays it on either drawing.

Each dot and circle can be clicked anywhere in its string's lane, a little above and below it, so you don't have to hit it exactly. On touch screens, chord diagrams and fretboards are drawn a third larger, so each string is easier to tap. They still fit the page. On web pages, the sound is a small synthesizer computed in the browser (nothing to download), or the soundfont once a page with tabs has loaded it. Music Practice plays a soundfont of recorded instruments. A block can ask for another engine: see [sound engine](#sound-engine). It can also choose the guitar: see [which guitar plays](#which-guitar-plays).

While it plays, each note lights up on the drawing when you hear it: the dot, the key, or the string's mark. A strummed chord lights its strings from the low one up. A clicked note lights only the dot or key you clicked. Stop or a new sound turns every light off.

The first Play of a sound may wait for its file. When that takes longer than a moment (a slow connection), the Play button turns into a small spinner that says "Loading the sounds…" ("Chargement des sons…" in French) until the music starts; screen readers also hear that a click cancels. A click on it then cancels: nothing starts late. If the sound can't load at all, the button goes back to Play. The bars of strumming and picking patterns, progressions and chord charts do the same, and so does the bar of a tab or a score. With reduced motion on in your system, the spinner doesn't turn.

## Sound engine

`engine: light` asks for the engine that plays the block: `generaluser` (GeneralUser GS samples), `sonivox` (alphaTab's small General MIDI bank) or `light` (the light synthesizer). Hear them side by side on [Sounds](sounds.md).

```text
Am
engine: light
```

The line works in `chord`, `keyboard`, `fretboard`, `strum`, `picking`, `progression` and `circle` blocks, and at the top of `tab` and `score` blocks. In a chart, write it as a directive: `{engine: light}`. A wrong value shows `engine: use generaluser, sonivox or light, got "loud"`.

It's a wish. When the page or the app can't give that engine, the next one plays, in the order `generaluser`, `sonivox`, `light`, and nothing breaks: the note stays portable. The block's wish comes before the page's or the app's choice. Use it for a demo, or to compare sounds.

- Tabs and scores can't play through the light synthesizer. With `engine: light`, they play the best sound there is: `generaluser` when the page has the instrument files, else `sonivox`.
- On a web page, `sonivox` needs alphaTab, which only pages with a `tab` or `score` block load. A diagram with `engine: sonivox` on a page without one falls back.

## Which guitar plays

`guitar: nylon` chooses which guitar plays the block's guitar sound: `steel` (a steel-string acoustic, the default), `nylon` (a classical guitar), `clean` (a clean electric guitar) or `overdrive` (an overdriven electric guitar). Play these four one after the other: the same open Am on the two acoustic guitars, the same A5 power chord on the two electric ones.

````markdown
```chord
Am x02210 x02310
title: Am (steel)
guitar: steel
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">Am x02210 x02310
title: Am (steel)
guitar: steel</code></pre></div>

````markdown
```chord
Am x02210 x02310
title: Am (nylon)
guitar: nylon
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">Am x02210 x02310
title: Am (nylon)
guitar: nylon</code></pre></div>

````markdown
```chord
A5 577xxx 134xxx
title: A5 (clean)
guitar: clean
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">A5 577xxx 134xxx
title: A5 (clean)
guitar: clean</code></pre></div>

````markdown
```chord
A5 577xxx 134xxx
title: A5 (overdrive)
guitar: overdrive
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chord">A5 577xxx 134xxx
title: A5 (overdrive)
guitar: overdrive</code></pre></div>

More music on each guitar: [four guitars](examples.md#four-guitars).

The line works in `chord`, `keyboard`, `fretboard`, `strum`, `picking`, `progression` and `circle` blocks. In a chart, write it as a directive: `{guitar: nylon}`. The line isn't drawn. Other words work too, in any case: `acoustic` (steel), `classical` (nylon), `electric` (clean) and `overdriven` (overdrive). A wrong value shows `guitar: use steel, nylon, clean or overdrive, got "banjo"`.

- It changes the guitar sound only. A keyboard or a piano chord still plays the piano, until the reader picks a guitar for it in the bar's **Sound** menu.
- Tabs and scores keep their own instruments: their tracks name them (alphaTex `\instrument`), so `tab` and `score` blocks don't read the line, and their bars have no **Sound** menu.
- A page chooses for all its blocks with `play: { guitar: 'nylon' }` in `window.musicNotationOptions` (see [Publish](publish.md)).
- The two electric guitars play their own sound, with no amplifier, unless the page or the app turns one on with `play: { amp }`: a drive and a speaker cabinet. The acoustic guitars and the piano never go through it. See [the room and the amplifier](sounds.md#the-room-and-the-amplifier).
- The reader can pick another guitar in the bar's **Sound** menu, on the bars of diagrams, strumming patterns, picking patterns, progressions and chord charts. That guitar plays for the whole block: every bar and every diagram in it. The menu shows the guitar in effect, so a block with `guitar: nylon` shows "Guitar (nylon)".
- Who chooses, first wins: the reader in the **Sound** menu, then the block's line, then the page's or the app's choice, else the steel string.
- The reader's choice lasts as long as the block is drawn, until the page or the note is drawn again. Nothing is stored, the source doesn't change, and other blocks keep their own guitar.
- Picking another guitar stops nothing and redraws nothing: you hear it at the next play, or at the next pass of a loop on a strumming pattern, a picking pattern, a progression or a chart.

## Tabs and scores

![A tab with its player](images/tab.png)

`tab` and `score` blocks are written in [alphaTex](https://alphatab.net/docs/alphatex/introduction), then drawn and played by [alphaTab](https://alphatab.net). They show tablature, standard notation, both, or a piano grand staff. A plain-text tab pasted from the web (`e|---0---|`) works too. The block draws its alphaTex conversion and keeps your text as you wrote it.

````markdown
```tab
\title "Riff"
\tempo 100
.
:8 0.6 3.6 5.6 0.6 3.6 6.6 5.6 r | 0.6 3.6 5.6 3.6 0.6 r r r
```
````

<div class="mn-live" markdown="0"><pre><code class="language-tab">\title "Riff"
\tempo 100
.
:8 0.6 3.6 5.6 0.6 3.6 6.6 5.6 r | 0.6 3.6 5.6 3.6 0.6 r r r</code></pre></div>

````markdown
```score
staves: both
:4 (0.1 1.2 0.3 2.4 3.5).2 (3.1 0.2 0.3 0.4 2.5 3.6).2
```
````

<div class="mn-live" markdown="0"><pre><code class="language-score">staves: both
:4 (0.1 1.2 0.3 2.4 3.5).2 (3.1 0.2 0.3 0.4 2.5 3.6).2</code></pre></div>

| Key      | Meaning                                                                                                                                                 |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `staves` | `tab`, `score` or `both`. `tab` blocks show tablature and `score` blocks notation by default.                                                           |
| `file`   | A Guitar Pro (3–8), MusicXML or Capella file instead of alphaTex: `file: [[Song.gp]]` (the app finds it).                                               |
| `tracks` | The tracks to show, from 1: `tracks: 1 3`. Without it, alphaTex shows every track and a file its first one.                                             |
| `engine` | The sound engine you wish for: `generaluser`, `sonivox` or `light`. See [sound engine](#sound-engine).                                                  |
| `layout` | `page` (default) or `line`: the music on one line that scrolls sideways. See [follow the music and one line](#follow-the-music-and-one-line).           |
| `names`  | `on` or `off`: the name of every note, above the tablature. See [note names on the notes](#note-names-on-the-notes).                                    |
| `mute`   | The tracks silent when the block is drawn, from 1: `mute: 2`. See [the track mixer](#the-track-mixer).                                                  |
| `solo`   | The tracks heard alone when the block is drawn, from 1: `solo: 1 3`. See [the track mixer](#the-track-mixer).                                           |
| `hand`   | `left` or `right`: the hand of the fretboard that follows the music. See [the fretboard that follows the music](#the-fretboard-that-follows-the-music). |
| `loop`   | A loop the block is drawn with: bars as printed (`loop: 5-8`, `loop: 5`) or a part's name (`loop: Chorus`). See the loop range below.                   |

These keys go on the first lines, and the alphaTex follows. Drums have no tablature: in a `tab` block, drum tracks (`\instrument percussion`, or drums in a file) and other tracks without strings show notation, and stringed tracks keep tablature only. `staves: both` adds tablature under the notation of stringed tracks. Under the music, a player bar with what you use while you play: play / pause, stop, loop, metronome, **Tracks** (when the music has more than one track), **Fretboard** or **Keyboard** (see [below](#the-fretboard-that-follows-the-music)), the tempo, the time, **Settings** and **Full screen**. Pause goes back to the start of the note that plays, and Play goes on from there, also the second time through a repeat. Above it, a piece of 8 bars or more (repeats counted as played) has a **position bar**: the time played on the left, the length on the right, and between them a line in proportion to time with the part played and a dot where the music is. Click it to go there, or drag the dot (the music moves when you let go); the time moves from the player bar to it. With the keyboard (Tab to it): Left and Right (or Down and Up) move one bar, with Shift one beat, Page Up and Page Down eight bars, Home and End the start and the last bar; a screen reader says the bar ("Bar 12 of 64"). Bars are numbered as the score prints them: a pickup bar is bar 0, and a score that starts at bar 10 (alphaTex `\barNumber 10`) counts from 10. Before the first Play it chooses where the music starts, as a click on a note does, and nothing loads. On a touch screen it is a finger high, and a drag on it doesn't scroll the page. When the music has parts (`\section "Verse 1"` in alphaTex, `\section "A" "Verse 1"` with a letter, or the markers of a Guitar Pro file), the line shows them in order, each as long as it plays, with its name above it: click a name to play that part from its start. The loop icon after a name loops that part (see the loop range below); press it again and the loop goes off. From a stop it counts in one bar first; while the music plays it jumps there at once, and while the sounds load it moves the start there, with no count-in. Pause during a count-in silences the rest of it, and Play then counts in again from the same part; Stop silences it too, and Play then starts from the beginning. A point you choose on the position bar, a click in the music, a change of the loop range (a handle, Loop, **×**) or a new speed, during a count-in takes effect when it ends; notes dragged over then play from the start of the range, as they do without a count-in. The part that plays is marked, a screen reader says it after the bar ("Bar 12 of 64, Verse 1"), and Page Up and Page Down go from part to part. A part played twice (a repeat) shows twice: a screen reader says which time ("Verse, pass 2 of 2") and the list numbers them ("Verse (2)"). On a phone the names don't fit: a **Parts** button opens the list of parts, each with its loop icon. The parts must start at the song's first bar: bar 1, or the number it starts from (bar 10 with `\barNumber 10`); a pickup bar before it can stay outside them. When the first one starts later, a line under the position bar says which one, and what to add. A shorter piece keeps the time on the player bar, unless it has parts; `layout: line` always has the position bar. **Settings** opens a small panel with the options you rarely change, each with its name in words:

- **View**: **Tab**, **Score** or **Both** (when a track has tablature). The view drawn is lit; a click draws the music again in another view, without changing the block (write `staves:` to keep it; the Music Practice plugin has **Keep this view** to write it).
- **Note names**: see [note names on the notes](#note-names-on-the-notes).
- **Follow the music**: see [below](#follow-the-music-and-one-line).
- **Count-in**: **Off**, **At the start** (one bar of clicks before the music, at Play) or **Every pass** (one bar of clicks before each pass of a loop, so your hands can go back to the start).
- **Lit notes**: **This beat** or **Whole bar**, for the fretboard that follows the music.
- **Loop**: the **Speed trainer** (see [below](#the-speed-trainer)).
- **Reset**: back to what the block and the app say.

A piece with a position bar has a **loop range**: a few bars you loop, tinted on the music and on the position bar, with a handle at each end of it, in both places. Press **Loop** with no range and the bar where the music is (or where it starts, before the first Play) becomes the range and loops. Drag over notes with a mouse to choose a range, or drag a handle: a handle snaps to bar lines, and to beats with Shift (on a touch screen, hold your finger still on the handle in the music for half a second, then drag), the time shows on the left while you drag, and the range changes when you let go. A handle in the music follows the bar under your mouse or finger, across lines and repeats; drag it near the top or the bottom of the screen (or of the score in full screen, or near the side of a score on one line) and the score scrolls, faster the closer you go; while you hold a handle in the music, nothing else scrolls it (Follow the music goes on when you let go). A tap on a handle in the music is a click on the music there, kept inside the loop while Loop is on; a tap or a click on a handle of the position bar without a move is a click on the position bar there, kept inside the loop while Loop is on (a tap just outside it goes to its start, or to its last beat, and the loop stays on). Change a loop while it plays and the music goes on where it is (the notes that ring stop, and it comes back at the next note); when the music is outside the new range, it goes to its start. With the keyboard (Tab to a handle of the position bar, "Loop start" or "Loop end"; the handles in the music are for the mouse and the finger): Left and Right (or Down and Up) move it one bar, with Shift one beat, Home and End as far as it goes; the end always stays at least a bar (or a beat) after the start. At the end of the position bar a chip says the bars ("Bars 5-8") with **×** to clear the range; on a phone it takes a line of its own above the bar, so the bar keeps its length. A range is a loop while Loop is pressed: Play plays it again and again, and Stop goes back to its start. Press Loop again and the range stays as a selection, drawn lighter and dashed: Play goes on past it, Stop goes back to the start of the song, and one press on Loop loops it again. A click on a note inside a loop plays from there; a click outside it (or on the position bar outside it) switches the loop off, keeps the range as a selection, and a screen reader hears "Loop off: bar 20 is outside bars 5 to 8". A range in the second time through a repeat plays that time, and a click on one of its notes goes there. To loop a part of the song, press the loop icon after its name ("Loop Verse 1"): its bars become the range and Loop is on; a part played twice has an icon for each time, and each loops its own time. There is one loop at a time: another part's icon moves it, and the same icon again turns it off (the range stays as a selection). The icon only loops: it doesn't start the music. With a loop on, a part's name that starts inside the loop plays there and the loop stays; a name outside it switches the loop off (a screen reader hears "Loop off: Solo is outside bars 5 to 12", or "Chorus (2)" for the second time of a part played twice) and plays that part, from a stop, while the music plays, and during a count-in (then when it ends). A part too short for its icon on a wide block (a fill of a bar or two) shows its name only: loop it with **Loop** and the handles. Before the first Play all of it works and nothing loads; the first Play starts in the loop. Each pass of a loop starts about 20 ms late, after a short silence: this is how the player loops. A piece under 8 bars with no parts loops whole when there is no range; without a position bar it keeps the loop it had: Loop loops it whole, or the notes dragged over with a mouse, and a click clears them.

```text
loop: 5-8
file: [[Song.gp]]
```

`loop:` keeps a loop in the note: the block is drawn with that range and Loop on, ready to play, and nothing loads until you press Play. Write bars as printed on the score, `loop: 5-8` or `loop: 5` for one bar (`loop: 0` for a pickup bar; the chip's own text, `loop: Bars 5-8`, works too), or the name of a part, `loop: Chorus` (any case; `loop: Verse 1` is enough for a part named "[A] Verse 1"). A part played twice loops its first time; write `loop: Chorus (2)` for the second, as the list of parts numbers them. Bars over a repeat go from the first time the first bar plays. A comment after the value is fine: `loop: 5-8 // the hard bit`. On top of a text tab pasted from the web, a line such as `Loop: x4`, `Loop: ×4`, `Loop: (x2)` or a bare `Loop:` stays a label of the tab, as `Solo:` does: a text tab has no parts, so only bars make a `loop:` line there. Bars typed wrong there (`loop: 8-5`, or another dash: `loop: 5—8`) still show their message. In a piece under 8 bars with no parts (no position bar), the bars loop as if you had dragged over them. A value that is neither shows a message above the music, which draws and plays as usual: `loop: write bars such as 5-8, or a part name, got "8-5"`. So does a bar the song doesn't have (`loop: this song has bars 1 to 16, got "20"`) or a part name it doesn't know (the message lists the names you can write). The value is the same in every language. An app can show **Keep** on the chip: it writes the loop you made into the block, as the part's name when you looped a part with its icon, else as bars. It shows only when a line can bring that very loop back: not for a range of beats, nor for a range that starts or ends in the second time through a repeat. Keep never removes the line: when you clear the loop, delete the `loop:` line yourself.

#### The speed trainer

Learn a hard passage the usual way: loop it slowly, then raise the speed step by step. Turn on **Speed trainer** in the **Loop** group of **Settings**: Loop goes on (the bar where the music is, when there was no range yet), and the trainer starts at the speed set on the bar. Four rows then show, each with − and +, in the unit the bar shows (BPM or percent):

- **Start**: the speed of the first passes (the speed set when you turned it on).
- **Step**: how much faster after each step (5 % at first). It keeps its size when you switch the unit: 5 % of a song at 90 BPM reads "4.5 BPM".
- **Passes per step**: how many passes of the loop before each step (2 at first).
- **Up to**: the speed it stops at (100 % at first).

After every pass the speed goes up by the step when it is time, and stays at **Up to**. The tempo control shows the speed reached, the chip shows the pass that plays ("Bars 5-8 · 3"), and a screen reader hears each step ("Speed 75 %"), not each pass. Set the speed yourself on the bar, or choose a new loop range, and the trainer starts again from there, at pass 1; **Pause** keeps where it is, **Stop** takes it back to its start. − and + are off at each row's limits. The trainer never slows down: a **Start** at or above **Up to** stays there. With **Count-in** on **Every pass**, a bar of clicks comes before each pass, at the speed of that pass. Each pass starts about 20 ms late, after a short silence, as the player loops. A count-in before a loop that starts on a tempo change counts at the tempo before it.

A dot on the Settings button shows that a setting differs from the block's own (its `staves:` and `names:` lines, `layout: line`, or what the app or the page sets). The panel opens over the music, inside the block (in full screen too), and works with the keyboard (Tab, Space or Enter, Escape closes it and puts you back on the button), a screen reader and a touch screen. A click outside closes it. In full screen, Escape works in two ways: when the browser gives the block the whole screen, the browser takes Escape for itself and leaves full screen, the panel closes with it, and you are back on the Full screen button; when the browser refuses (some embedded pages, an iPhone) and the block covers the window instead, Escape closes the panel only and full screen stays. In a narrow block (a phone, a narrow pane) the button shows its icon only. The tempo shows the BPM the music plays at, with the speed in percent next to it, dim ("− 60 BPM + · 71 %"): − and + step by 1 BPM, you can type a number (Enter) or step with the Up and Down arrow keys, the unit button switches to percent (− and + then step by 5%), and a click on the dim value goes back to 100%. Its range is 25 to 150% of the written tempo. When the score changes tempo, the BPM follows the bar that plays; a score without a tempo shows percent only. While the music plays, a line follows the beat and the notes that sound light up, in the player bar's accent color. The time shows the length of the music as soon as it is drawn, at the tempo set, before any Play. Click a note (or the position bar) to choose where the music starts, or drag over notes to choose a range: the first Play starts there (and plays only that range in a piece without a position bar, or loops it with Loop on), and the time says where it starts. The sound loads at the first Play, so a page full of tabs stays light. While it loads, Play shows a spinner ("Loading the sounds…"), and a click on it, or on Stop, cancels the start. If it can't load, the music stays and Play says why. A mistake in the alphaTex shows its line and column. alphaTab plays every note forte when no dynamic is written; that "f" isn't drawn unless the music has a dynamic (`{dy p}`, or `{dy f}` to show the forte).

**Full screen** makes the music fill the screen: it is drawn again at the screen's width (many more bars on a line on a wide screen), several lines show at once, and the bar stays at the bottom. The last line is stretched to the full width. A short score is drawn larger, step by step, as long as it still fits the screen: a one-bar score fills the width. A long score keeps its size, so a wide screen still shows more bars on a line. The music scrolls there, by hand (the wheel, Page Up, Page Down, Home, End) and by itself while it plays; a scroll by hand stops that until the next Play. There, [Follow the music](#follow-the-music-and-one-line) is on by default. The space bar plays and pauses, wherever the focus is (a text field, the Settings button and its panel keep their space). Escape, or the button again, goes back to the page, where it was.

On web pages, the [tab bundle](publish.html) loads alphaTab, its music font and its soundfont from jsDelivr, only on pages that have tab or score blocks.

### The track mixer

A song with several tracks (a guitar, a bass, drums) has a **Tracks** button on its bar, after the metronome. It opens a panel with a row for each track: its name and its instrument in words, then four buttons and a level.

- **Show** (the eye): draws the track or not. One track stays drawn. The sound doesn't change, and the music goes on where it is.
- **Mute** (the speaker): the track is silent. Its level keeps its value, so you get it back as it was.
- **Solo** (the headphones): only the tracks in solo are heard.
- **Play along** (the pick): this track is silent and every other one is heard. You play the part yourself, with the band. Press it again to get back the mutes and solos you had before. If you mute or solo a track by hand in between, the second press only brings this track back.
- The level, 0 to 100 % of the track's own volume: a quieter drum track, for example.
- A click on a track's name draws that track alone (a bass track draws as a 4-string tab). The other tracks still play.

You can set it all before the first Play: nothing loads until then, and the first Play starts with what you chose. A dot on the **Tracks** button shows that a track differs from the block's own, and **Reset** in the panel goes back to it. The **Reset** of **Settings** doesn't change the tracks. A track that is not heard (muted, or another track is in solo) says **Not heard** under its name and is dimmed; a screen reader hears it in the row's name. The panel works with the keyboard (Tab, Space or Enter, Escape closes it), a screen reader and a touch screen, as the Settings panel does.

`mute:` and `solo:` keep a start in the note: the tracks, from 1, as `tracks:` writes them. `tracks:` chooses the tracks drawn at the start.

```text
tracks: 1
mute: 1
file: [[Song.gp]]
```

This draws the guitar of track 1 and mutes it: you play it, the band plays the rest. A wrong value shows a message above the music, which is still drawn: `mute: use track numbers from 1, such as 2 3, got "bass"`, or `solo: this score has tracks 1 to 3, got "5"`. On top of a text tab pasted from the web, a line such as `Solo:` or `Solo: (bars 9-16)` stays the label of that part of the tab. A track muted or in solo in a Guitar Pro file starts that way too. When `mute:` and `solo:` name the same track, mute wins: that track is silent, with no message. It is still in solo, so the tracks that are not in solo stay silent too.

When two tracks of a file share their sound channels, a change to one changes the other too: the player can't tell them apart.

### The fretboard that follows the music

A tab is fast to read once you know it, slow when you begin. The **Fretboard** button on the bar shows a fretboard above the bar, at the bottom of the screen, that lights the notes as you hear them: the strings and frets of the tab, in the shape your hand knows. A track without tablature (a piano) gets a **Keyboard** button and a keyboard instead. Drums get neither.

- It follows the track picked in [the track mixer](#the-track-mixer) (a click on a track's name), also when that track is muted or not drawn: mute the guitar, play it yourself, and watch where the notes are. Without a pick, the first track drawn with strings. A bass shows its 4 strings, a 7-string guitar its 7, with the track's own tuning and capo (frets counted from the capo, as the tab writes them).
- It shows frets 0 to the highest fret the track plays (5 at least), so a song in the first position stays large on a phone. A song that goes past fret 24 (a 27-fret guitar) gets those frets too, and its notes light where they are.
- Each lit note shows its name, in the block's naming (letters, solfège or German), and the finger when the score has it (1 to 4, T for the thumb). An open string lights before the nut. A dead note shows an x on its string. A harmonic has a dashed ring. A bend shows the fret you press. A note struck again on the same fret flashes; the second note of a tie doesn't.
- A note with let ring stays lit while it rings: until the next note on its string, or a rest, for a bar at most (as the player sounds it). Other notes stay lit for their own beat, and so do dead, palm-muted and staccato notes, let ring or not: the player cuts them short. A rest lights nothing.
- **Settings**, **Lit notes**: **This beat** lights what sounds now; **Whole bar** also shows the other notes of the bar, with a thin dashed ring, so you see the hand's position before the notes come.
- Paused, stopped, and before the first Play, it shows the notes where the music is (or where you clicked to start), with a ring and no fill. After a jump into the middle of a note, the note there shows that way too, since you don't hear it again: the next note lights. With **Count-in** on, the first notes show that way during the count-in, and light when the music starts.
- It lights a note when you hear it, not when the computer makes it: it waits for the delay of the sound output as the browser reports it (about 70 ms on a computer's speakers; wireless headphones often have more), at any speed, in a loop, after a jump.

```text
hand: left
file: [[Song.gp]]
```

`hand: left` mirrors the fretboard for left-handed players (the nut on the right). The app or the page can set it for every block (`hand` in the options). Another value shows a message above the music (`hand: use left or right, got "…"`), and the music draws as usual. The fretboard draws nothing and costs nothing until you open it, and it loads no sound: before the first Play, the sound still loads only at Play. A screen reader hears what it shows once ("Fretboard of Lead guitar: lights the notes as they sound"), not each note: they change several times a second.

### Follow the music and one line

**Follow the music** (a switch under **Settings**) keeps the line of music that plays in view. It is off by default: the page never moves by itself unless you ask. With it on, while the music plays, the nearest area that scrolls (an app's reading pane, a box with its own height), else the page, moves by the smallest step that shows the line that plays and the one after it, so you can read ahead. The bar that stays at the bottom of the view never covers it, nor does the fretboard above it when it is open. Use it for a long tab you play along with, hands on the instrument.

- A scroll by hand (the wheel, touch, Page Up, Page Down, the arrow keys, Home, End) pauses it: your hand wins. The switch stays on, dim, and says "paused". It follows again at the next Play, or when you press the switch. A new pass of a loop is not a Play: it stays paused, also with **Count-in** on **Every pass**. Another press turns it off.
- In full screen, the score follows the music by default, as before, and only its own area scrolls. The same switch turns that off and on there, and that choice is separate from the one on the page. The dot on **Settings** counts both choices, and **Reset** sets both back.

`layout: line` draws the music on one line that scrolls sideways, in an area of its own. The default, `layout: page`, puts the lines of music one under the other. On one line, Follow the music is on by default: the music moves under the cursor (the line that follows the beat), which stays near the left edge, and only the block's own area scrolls, never the page. You can scroll it by hand too. Use it for a riff or an exercise you loop.

```text
layout: line
\title "Riff"
\tempo 100
.
:8 0.6 3.6 5.6 0.6 3.6 6.6 5.6 r | 0.6 3.6 5.6 3.6 0.6 r r r
```

It goes on the first lines, with `staves:`, `file:`, `tracks:`, `engine:` and `names:`. Another value shows an error in the block: `layout: use page or line, got "wide"`.

### Note names on the notes

`names: on` writes the name of every note on a tab or a score. It's for beginners who can't read a staff yet, and for tab readers who want to learn the notes.

```text
names: on
\title "Riff"
\tempo 100
.
:8 0.6 3.6 5.6 0.6 3.6 6.6 5.6 r | 0.6 3.6 5.6 3.6 0.6 r r r
```

- The names are drawn above the tablature, one per note. When the block shows both, they sit between the staff and the tablature.
- A chord's names are stacked, the highest note on top. On a tab, they are in the same order as the strings.
- Sharps by default, flats in a key with flats (the bar's key signature). No octave numbers.
- A rest, a tied note (it doesn't sound again) and a dead note (`x`) have no name. Drum staves have none.
- A score with lyrics of its own keeps them. There, the names are written on one line of text above the staff, so they don't mix with the verses.

The names follow the naming of the app or the page: letters (C D E, the default), solfège (Do Ré Mi) or German (H for B). On a web page, it's the same `naming` option as for the diagrams (see [Publish](publish.md)). A `naming:` line in a `tab` or `score` block is not read.

Under **Settings** on the bar under the block, the **Note names** switch turns the names on and off while you read. The block's text doesn't change.

It goes on the first lines, with `staves:`, `file:`, `tracks:`, `engine:` and `layout:`. A site or an app can show the names on every tab and score that has no `names:` line (on a web page: `tab: { names: true }` in `window.musicNotationOptions`). The block's own line wins: `names: off` hides them there. Another value shows an error in the block: `names: use on or off, got "maybe"`.

## Chords (ChordPro)

A chord chart: chords above the lyrics, in [ChordPro](https://www.chordpro.org/) format.

````markdown
```chords
{title: Example}
{artist: Someone}
{key: G}
{capo: 2}

[G]Hello [D/F#]little [Em]world

{start_of_chorus}
[C]La la [G]la
{end_of_chorus}
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chords">{title: Example}
{artist: Someone}
{key: G}
{capo: 2}

[G]Hello [D/F#]little [Em]world

{start_of_chorus}
[C]La la [G]la
{end_of_chorus}</code></pre></div>

Supported:

- Song details: `{title}` (`{t}`), `{subtitle}` (`{st}`), `{artist}`, `{key}`, `{capo}`, `{tempo}`, `{time}`.
- Sections: verse, chorus, bridge (`{start_of_verse}`, `{sov}`, `{soc}`, `{sob}`…), with an optional label (`{start_of_verse: Verse 2}`); tab and grid sections are shown as written.
- Comments: `{comment}` (`{c}`), and lines starting with `#` are skipped.
- `{transpose: 2}`: chords and key move by that many semitones, spelled for the new key. With `{key}`, chords keep their role in the new key: in G moved down to F#, C becomes B and D/F# becomes C#/E#. Without `{key}`, the key the chords are likeliest in is used, so every chord moves the same way: C F G7 Bb up 1 is Db Gb Ab7 Cb.
- `{simplify}` and `{capo: auto}` (not part of ChordPro, guitar charts only): easier chords and the best capo. See [easier charts](#easier-charts).
- Long lyric lines wrap on narrow screens.
- Chord shapes and the chords used row: see below.

Other directives are ignored.

With playback on, a chart has the same bar as a [progression](#play-a-progression-in-time), under the song. Each chord above the lyrics plays for one bar, in order, at the song's `{tempo}` and `{time}`. Bar lines in a line change that (see [how long each chord lasts](#how-long-each-chord-lasts)). A chord defined with `{define}` plays that shape, and with `{capo}` each shape sounds where the capo puts it. A chord the chart can't read (N.C.) is skipped, except a bar of N.C. between bar lines, which is a bar of silence. A piano chart (`{instrument: piano}`) plays on piano. `{engine: light}` asks for a [sound engine](#sound-engine), and `{guitar: nylon}` chooses the [guitar that plays](#which-guitar-plays). The chord that plays lights up in the lyrics. On a guitar chart with at least one chord that has an easier one, the bar also has **Simplify**: see [the Simplify switch](#the-simplify-switch).

### How long each chord lasts

A chart plays each chord above the lyrics for one bar. To hold a chord longer, or to put two chords in one bar, write bar lines `|` in the line:

- The chords between two bar lines share the bar evenly: `| [C] [G] |` in 4/4 is two beats each. With three chords, the first one gets the extra beat: `| [C] [F] [G] |` is 2, 1 and 1.
- Dots give each chord its beats, one dot a beat: `| [G5]. . [D5]. [A5]. |` is two beats of G5, then one of D5 and one of A5.
- Slashes add a beat to the chord before them: `| [C] / / [G] |` is three beats of C and one of G.
- Dots and slashes count only when they add up to the beats of the bar. Else the chords share the bar evenly. In 6/8, 9/8 and 12/8, a beat is a dotted quarter: `| [C]. [G]. |` in 6/8 is three eighths each.
- A bar with no chord holds the chord before it: `| [G] | | [Em] |` is two bars of G, then one of Em. A bar with only lyrics or `%` in it works the same, and so does an empty bar at the start of the next line.
- A bar with only N.C. is a bar of silence. It keeps its time, and the N.C. lights up while it lasts. In a bar with other chords, N.C. takes no time.
- A line without a bar line plays one chord a bar.

With the bar's strum on **On the beats**, each beat strums the chord that sounds then. **Once a bar** also strums at each chord change, and **Arpeggio** starts again on each new chord. The bar lines stay in the lyrics as you wrote them, so the chart looks the same. Other ChordPro apps show them as text.

````markdown
```chords
{title: Riff}
{time: 4/4}
| [E5]. . . . | [G5]. . [A5]. . |
| [E5]. . . . | [G5]. . [D5]. [A5]. |
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chords">{title: Riff}
{time: 4/4}
| [E5]. . . . | [G5]. . [A5]. . |
| [E5]. . . . | [G5]. . [D5]. [A5]. |</code></pre></div>

### Chord diagrams in a chart

`{diagrams}` draws every chord the chart uses, in the order they first appear, as a row of diagrams above the song. The row wraps on narrow screens.

````markdown
```chords
{title: Example}
{diagrams: on}
{define: F base-fret 1 frets 1 3 3 2 1 1 fingers 1 3 4 2 1 1}

[C]Hello [F]little [G]world, [C]hello
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chords">{title: Example}
{diagrams: on}
{define: F base-fret 1 frets 1 3 3 2 1 1 fingers 1 3 4 2 1 1}

[C]Hello [F]little [G]world, [C]hello</code></pre></div>

- `{diagrams}` or `{diagrams: on}` puts the row on top, `{diagrams: bottom}` under the song, `{diagrams: off}` hides it. The row is off by default; apps can turn it on for every chart (`chartDiagrams` option).
- Shapes: a chord's `{define}` first, then the voicing database (the same shape a `chord` block draws for that symbol).
- Guitar diagrams by default. Piano diagrams with `{instrument: piano}` (not part of ChordPro). Other instruments (`{instrument: ukulele}`) are ignored: the chart draws guitar diagrams.
- `{transpose}` changes the names in the row. A defined shape with no open string moves with the chord; a shape with open strings is replaced by the database's shape for the new chord. Keyboard keys move with the root.
- With `{capo: 2}`, guitar diagrams show the shapes you play (the names above the lyrics), with the capo drawn; `{chord}` diagrams too. With `{capo: auto}`, they show the shapes for the capo the chart found. The chart's top line already says "Capo 2", so a row on top doesn't repeat it; a row at the bottom says it again, since the top line is far away. A piano has no capo: piano diagrams show the chord that sounds, titled "G (sounds A)".
- Chords the chart can't draw are listed under the row, with what to write.
- `N.C.`, `%` and other text in brackets that isn't a chord is skipped.

`{define: name …}` gives a chord's shape (ChordPro 6 syntax):

- `base-fret 3`: the fret the shape starts on (1 by default). Frets count from it: with `base-fret 3`, fret 1 is the 3rd fret.
- `frets x 0 2 2 1 0`: one value per string, lowest string first. `0` is an open string; `x`, `N` or `-1` a muted one.
- `fingers 0 0 2 3 1 0`: one value per string, `1` to `9` or a letter (`T` for the thumb). Anything else (`0`, `-`, `x`) means no finger.
- `keys 0 3 7`: piano keys, in semitones above the root (0 is the root, 7 the fifth).
- `display "A flat"`: the name shown on the diagram.
- The older form without keywords also works: `{define: G 1 3 2 0 0 0 3}` is the base fret, then the frets. Six values alone, `{define: G 3 2 0 0 0 3}`, are the six frets of a guitar from the nut.
- `copy Am`: start from another chord's shape (an earlier `{define}`, or the database), then change it with the other keywords. `copyall` also copies the display name.
- `diagram off`: leave that chord out of the row.

`{chord: Am}` draws one chord where it is written: the chart's own `{define}` for it, else the database. `{chord: Bes base-fret 1 frets 1 1 3 3 3 1}` draws that shape without defining it for the rest of the song. As in ChordPro, the name is transposed only when written in brackets: `{chord: [Am]}`.

A `{define}` or `{chord}` with a mistake shows a message at the top of the chart (what to write instead); the rest of the chart still draws. A `{chord}` the chart can't draw (`{chord: Gzz}`) shows what to write where it is. Both count as mistakes for checks.

### Easier charts

Two directives make a guitar chart easier to play: `{simplify}` swaps hard chords for easier ones of the same family, and `{capo: auto}` finds the capo that turns the most chords into open shapes. Neither is part of ChordPro. A piano chart ignores both and is drawn as written: the difficulty the chart measures is a guitar's.

`{simplify}` draws an easier chord where there is one:

````markdown
```chords
{simplify}
{diagrams}

[Cmaj9]Hello [G5]world [Am7]again [E9]and [F#]end
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chords">{simplify}
{diagrams}

[Cmaj9]Hello [G5]world [Am7]again [E9]and [F#]end</code></pre></div>

The result shows Cmaj7, G, Am7, E7 and F#, above the lyrics and in the chords used row, and the chart's line says "Easier chords". Its bar's switch reads **Simplified**: click it to see the chords as written (see [the Simplify switch](#the-simplify-switch)). A chord changes only when a plainer chord of its family is easier to play than the chord itself. The family, the nearest first: the chord without its bass (D/F# becomes D), its seventh chord (Cmaj9 becomes Cmaj7, E9 becomes E7), the minor 7th of a half-diminished chord (Bm7b5 becomes Bm7), then its major or minor chord. A chord without a third goes to its major chord (G5 becomes G). Am7, F#, Dsus4 and C/G stay as they are: nothing plainer is easier. "Easier" is the difficulty of the easiest shape the library finds for the chord, the first one `generateVoicings` gives (see [JavaScript API](api.md#renderers-and-theory)).

- `{simplify: yes}` works too, and `{simplify: no}` turns it off. The last one wins. Another value shows a message at the top of the chart: `{simplify: maybe}: use yes or no`.
- The easier chords are everywhere: above the lyrics, in the chords used row and in what the bar plays.
- The chart's line under the title says "Easier chords" (in French: "Accords simplifiés"), when at least one chord changed.
- A chord the song gives a `{define}` keeps its name and its shape: its author gave it that shape.
- With `{transpose}`, the chord made easier is the one shown: with `{transpose: 2}`, Bbmaj9 shows as Cmaj9, so the chart draws Cmaj7.

`{capo: auto}` says the chords are written as they sound, without a capo, and lets the chart find the capo:

````markdown
```chords
{capo: auto}
{diagrams}

[Bb]One [Eb]two [F]three [Gm]four
```
````

<div class="mn-live" markdown="0"><pre><code class="language-chords">{capo: auto}
{diagrams}

[Bb]One [Eb]two [F]three [Gm]four</code></pre></div>

The result shows G, C, D and Em, the shapes to play, and the chart's line says "Capo 3". From there it's the same as a written `{capo: 3}`: the diagrams draw those shapes with the capo on the 3rd fret, and the bar plays the chords as they sound, Bb, Eb, F and Gm. A D E F#m gives G C D Em with a capo on 2. When no capo does better, as for G C D Em, nothing changes.

- The chart tries the frets 0 to 7 and takes the one with the most open shapes. Between two frets with as many, it takes the easier shapes, each fret of the capo counting as half a point of difficulty, so a capo near the nut wins over easier shapes far up the neck. Then the lower fret.
- A number means what it always meant: with `{capo: 2}`, the chords written are the shapes you play. The last `{capo}` wins.

The two go together: with `{simplify}` and `{capo: auto}`, the capo is found for the easier chords. Both work with `{transpose}`: G C D Em with `{transpose: 2}` sounds A D E F#m, so `{capo: auto}` puts a capo on 2 and draws G C D Em, and the chart's line says "Capo 2" and "Transposed +2". The source never changes: the chart draws a copy of the song with other chord names.

### The Simplify switch

On the bar of a guitar chart, **Simplify** shows the easier chords without changing the source. It's there only when at least one chord of the chart has an easier one.

- A click draws the easier chords above the lyrics and in the chords used row at once, and the switch reads **Simplified**. A second click brings the chords as written back.
- It stops what plays. What the bar is set to stays: the tempo, the loop, the sound. The next Play plays the chords now shown.
- A chart with `{simplify}` starts with the switch on: a click shows the chords as written.
- Nothing is stored and the source doesn't change. A chart drawn again starts as its source says.
- In French, the switch reads **Simplifier** and **Simplifié**.

## Strumming patterns

A `strum` block draws a strumming pattern on a beat grid: the counts (1 & 2 & …) under each slot, an arrow for each strum, accents, muted strums, and the chord changes above.

````markdown
```strum
[G]D - D U [C]- U D U
title: Old faithful
```
````

<div class="mn-live" markdown="0"><pre><code class="language-strum">[G]D - D U [C]- U D U
title: Old faithful</code></pre></div>

````markdown
```strum
D> (U) X U D> U X U
chord: Am
tempo: 100
```
````

<div class="mn-live" markdown="0"><pre><code class="language-strum">D&gt; (U) X U D&gt; U X U
chord: Am
tempo: 100</code></pre></div>

````markdown
```strum
D - D U - U
time: 6/8
chord: Em
```
````

<div class="mn-live" markdown="0"><pre><code class="language-strum">D - D U - U
time: 6/8
chord: Em</code></pre></div>

````markdown
```strum
D DU UDU
swing: yes
chord: E7
```
````

<div class="mn-live" markdown="0"><pre><code class="language-strum">D DU UDU
swing: yes
chord: E7</code></pre></div>

Write the pattern the way you find it on the web. Each slot is one subdivision of the beat (an 8th by default):

- One symbol a slot, with rests: `D - D U - U D U`, `D-DU-UDU`, `D . D U . U D U`.
- Strums only: `D DU UDU`, `DDUUDU`, `D D D D`. They are placed by the hand's motion: down strums on the beat, up strums between (`DDUUDU` is `D - D U - U D U`). Dashes between strums (`D-D-U-U-D-U`) read the same. An `X` written alone moves like a down strum (`D X D X` is `D - X - D - X -`); glued after a strum, it takes the next slot (`D DX UDU` is `D - D X - U D U`). When this leaves whole beats with no strum at the end of the bar, a note under the pattern says how it was read (`D U D U` in triplets is `D - U D - U`, then 2 empty beats): write a symbol for every slot to place the strums yourself.
- In triplets, strums only are a shuffle: down on the beat, up on the third triplet (`D U D U` is `D - U D - U`). To strum the middle triplet, write one symbol a slot (`D U D D U D D U D D U D`).
- Strums only that fill a bar one a slot are read that way (`DUDUDUDU`, `D D U D D U` in 6/8), unless that puts an up strum on a beat in 4/4, 3/4 and the like: then they are placed by the hand's motion.
- Arrows: `↓ ↓↑ ↑↓↑` reads as `D DU UDU`.

| Symbol      | Meaning                                                                    |
| ----------- | -------------------------------------------------------------------------- |
| `D` / `U`   | A down / up strum (any case). `↓` / `↑` work too.                          |
| `X`         | A muted strum (a percussive chuck).                                        |
| `-` `.` `_` | No strum: the hand moves but misses the strings.                           |
| `D>`        | An accent: played louder. `>D` works too.                                  |
| `(U)`       | A ghost strum: played softly, drawn small. `(D U)` makes both ghost.       |
| `[G]`       | A chord change on the next slot (a symbol, or words: `[A Minor]`).         |
| `\|`        | A bar line. Each line and each part between bar lines is one or more bars. |

A line of chords above a pattern line puts each chord on the slot under it (over a gap in `D DU UDU`, on the rest that the gap stands for). This draws the same as the first example:

```text
G   C
D DU UDU
```

A line of only `D`s reads as strums: write `[D]` in the pattern instead. A line of counts (`1 & 2 & 3 & 4 &`) is skipped.

| Key           | Meaning                                                                                                                                                                                  |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `time`        | The time signature: `4/4` (default), `3/4`, `6/8`, `12/8`, `C`, `cut`…                                                                                                                   |
| `subdivision` | `8ths` (default), `16ths` or `triplets` (in x/4). In 6/8, an 8th is one slot.                                                                                                            |
| `swing`       | `yes` swings the 8ths (a shuffle feel), `60%` a lighter swing. See below.                                                                                                                |
| `chord`       | The chord of the whole pattern (until a change). Without any chord, playback strums E minor.                                                                                             |
| `tempo`       | Beats a minute for playback, 20–240. 90 by default; 60 dotted quarters in 6/8, 9/8 and 12/8. See below.                                                                                  |
| `tuning`      | The open strings chords are played on: `standard` (default), a name such as `drop d`, `open g`, `whole step down` or `ukulele` (see [tunings](#tunings)), or notes: `D2 A2 D3 G3 B3 E4`… |
| `title`       | A title above the pattern.                                                                                                                                                               |
| `pattern`     | The pattern, as a key, when you prefer.                                                                                                                                                  |

A pattern holds up to 16 bars; long ones wrap, two bars of 8ths a row. When a bar doesn't fill up, the message says how many slots it needs and which time or subdivision would fit. Strums only that run past a bar and fill less than half of the next one are a mistake too (`D DU UDU` in 3/4 is a 4/4 pattern): the message says how many slots a bar has. Put a `|` where each bar ends to write a short last bar on purpose (`D DU UDU | D`).

The tempo counts the beat you tap your foot to: a quarter in 4/4 and 3/4, a dotted quarter in 6/8, 9/8 and 12/8 (three 8ths), an 8th in 3/8. Without `tempo:`, the app's tempo counts quarters, and the pattern keeps that speed in the beat it counts: 90 quarters a minute is 45 halves in 2/2, 180 8ths in 3/8, 60 dotted quarters in 6/8, 9/8 and 12/8. In 6/8, 9/8 and 12/8 the counts 1, 4 (7, 10) are drawn and played as the beats.

Swing and shuffle: `swing: yes` plays the second 8th of each beat on the third triplet, the way swing and blues are played; the pattern is still written in 8ths. A percentage from 50 (straight) to 75 sets how late it comes: `swing: 60%` is a light swing. With `subdivision: 16ths`, the 16ths swing. Swing doesn't go with 6/8 (it already has three 8ths a beat) or with triplets. `subdivision: triplets` with `D - U` on each beat is the same shuffle, written out.

In apps that turn playback on, a bar under the pattern plays it: play / stop, loop, count-in (a bar of clicks), tempo (BPM), sound, Copy as image (the pattern as a picture) and Full screen. The volume is the app's setting. Down strums sound the chord's strings from low to high, up strums the higher strings from high to low. Up strums are softer than down strums, the beats are stressed (beat 1 most; 1 and 4 in 6/8), and each strum varies a little, as a player's hand does. Accents are louder, ghost strums soft, muted strums a percussive chuck (dead strings). The count-in is a bar of clicks (each 8th in 6/8, 1 and 4 stronger). Strums before the first chord change take `chord:`, else the chord the pattern ends on (as when it repeats). Each chord is the guitar voicing chord diagrams show (or the easiest one for the tuning). The slot that plays is lit. A tempo change applies from the loop's next pass.

## Picking patterns

A `picking` block draws a fingerpicking pattern as a small tab: each note's fret on its string, the finger under each slot, and the counts. With playback on, a bar under the pattern plays it over its chord, or one chord a bar: play / stop, loop, count-in, click (a metronome click on each beat, off by default), tempo, sound, Copy as image and Full screen. The slot that plays is lit.

````markdown
```picking
pattern: travis
chords: C Am F G
tempo: 80
```
````

<div class="mn-live" markdown="0"><pre><code class="language-picking">pattern: travis
chords: C Am F G
tempo: 80</code></pre></div>

````markdown
```picking
p i m a p' i m a
chord: G
```
````

<div class="mn-live" markdown="0"><pre><code class="language-picking">p i m a p' i m a
chord: G</code></pre></div>

Write one token a slot:

- `p`: the thumb on the bass (the lowest string the chord sounds).
- `p'`: the thumb on the alternate bass: the chord's fifth, on a bass string next to the bass. C alternates with G on string 6 (fret 3), G with D on string 4, D with A on string 5, Am with E on string 4.
- `i`, `m`, `a`: the fingers, on strings 3, 2 and 1.
- A string number, from 1 (the highest): `5`, `3`.
- Notes picked together (a pinch): `p+a`, or letters glued together: `pa`.
- `-` (or `.`, `_`) for a rest, `|` for a bar line. A line of counts (`1 & 2 &`) is skipped.

Each bar has as many slots as the time and the subdivision give (8 in 4/4 with 8ths). A bar with another count is a mistake, and the message says how many slots to write. A pattern holds up to 16 bars.

Named patterns fill a bar for you: `pattern: travis` (`p m p' i p m p' i`), `pattern: alternate bass` (`p i m i p' i m i`) and `pattern: 1-2-3-4` (`p i m a p i m a`, also `arpeggio`).

| Key           | Meaning                                                                                             |
| ------------- | --------------------------------------------------------------------------------------------------- |
| `pattern`     | A named pattern, or the pattern as a key.                                                           |
| `chord`       | The chord picked. E minor when none (on a standard guitar).                                         |
| `chords`      | One chord a bar, the pattern repeating over them: `C Am F G`. Also `progression:`. Up to 32 chords. |
| `time`        | The time signature, `4/4` by default, as for strumming patterns.                                    |
| `subdivision` | `8ths` (default), `16ths` or `triplets`.                                                            |
| `swing`       | `yes` or `60%`, as for strumming patterns.                                                          |
| `tempo`       | Beats a minute for playback, 20–240 (or `bpm:`). Without it, the app's tempo.                       |
| `tuning`      | The open strings, as for strumming patterns.                                                        |
| `title`       | A title above the pattern. A named pattern is titled with its name.                                 |

An empty `picking` block in a fingerpicking pattern note draws the note's `picking_pattern` (see [from a note's properties](#from-a-notes-properties)).
