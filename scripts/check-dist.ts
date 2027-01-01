// Import every built entry in Node, as consumers do, and check its exports exist. Catches a
// broken bundle (0.1.2 shipped an index.js exporting names it never declared).
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { readdir, readFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { minifyCss } from './minify-css.ts'

const BROWSER_BUNDLES = ['dist/music-notation.publish.min.js', 'dist/music-notation.tab.min.js']

const expect: Record<string, string[]> = {
    'dist/index.js': [
        'renderBlock',
        'LANGUAGES',
        'parseChord',
        'chordNoteSet',
        'renderGuitarDiagram',
        'STYLES'
    ],
    'dist/voicings/index.js': ['lookupGuitarVoicing', 'voicingCount'],
    'dist/publish/index.js': ['renderAll', 'autoRender'],
    'dist/tab/index.js': [
        'renderTab',
        'parseTabSource',
        'soundfontPlayer',
        'createSoundfontPlayer',
        'scoreToAlphaTex',
        'exportGp7',
        'exportMidi',
        'textTabToAlphaTex',
        'chordSheetToChordPro',
        'ALPHATAB_VERSION',
        'MUSIC_NOTATION_VERSION',
        'musicFontSubsetCdn'
    ]
}

let failed = false
for (const [file, names] of Object.entries(expect)) {
    try {
        const mod = (await import(pathToFileURL(resolve(file)).href)) as Record<string, unknown>
        const missing = names.filter((n) => mod[n] === undefined)
        if (missing.length) throw new Error(`missing exports: ${missing.join(', ')}`)
        console.log(`✓ ${file}`)
    } catch (error) {
        failed = true
        console.error(`✗ ${file}: ${error instanceof Error ? error.message : String(error)}`)
    }
}
const voicings = (await import(pathToFileURL(resolve('dist/voicings/index.js')).href)) as {
    lookupGuitarVoicing: (symbol: string, index: number) => { frets: (number | null)[] } | null
}
if (JSON.stringify(voicings.lookupGuitarVoicing('A', 0)?.frets) !== '[null,0,2,2,2,0]') {
    failed = true
    console.error('✗ voicings: A did not resolve to x02220')
}
// The music font subset (#164): its files ship, and its jsDelivr URL names this version.
const tab = (await import(pathToFileURL(resolve('dist/tab/index.js')).href)) as {
    MUSIC_NOTATION_VERSION: string
    musicFontSubsetCdn: () => string
}
const pkg = JSON.parse(await readFile('package.json', 'utf8')) as { version: string }
const fonts = [
    'MusicNotationGlyphs.woff2',
    'MusicNotationGlyphs-OFL.txt',
    'MusicNotationGlyphs-FONTLOG.txt'
]
const fontSizes = await Promise.all(
    fonts.map((f) =>
        readFile(`dist/font/${f}`).then(
            (b) => b.length,
            () => 0
        )
    )
)
if (
    fontSizes.some((size) => size === 0) ||
    tab.MUSIC_NOTATION_VERSION !== pkg.version ||
    !tab.musicFontSubsetCdn().includes(`@dsebastien/music-notation@${pkg.version}/dist/font/`)
) {
    failed = true
    console.error(
        `✗ dist/font: ${fontSizes.join(', ')} bytes, version ${tab.MUSIC_NOTATION_VERSION}`
    )
} else console.log('✓ dist/font')
// The command line (bin): runs in Node on the fixture, reports its mistakes, exits with 1.
const cli = spawnSync(process.execPath, ['dist/cli.js', 'check', 'src/cli/fixtures/notes.md'], {
    encoding: 'utf8'
})
if (cli.status !== 1 || !cli.stdout.startsWith('src/cli/fixtures/notes.md:17: chord: ')) {
    failed = true
    console.error(`✗ dist/cli.js: exit ${cli.status}\n${cli.stdout}${cli.stderr}`)
} else console.log('✓ dist/cli.js')
// linkedom is the command line's alone: no other entry may load or bundle it. Its package name
// doesn't survive bundling, so look for its import and for code only linkedom brings (parseHTML,
// its CSSStyleDeclaration), and make sure those markers are in dist/cli.js, or the guard is blind.
const LINKEDOM = [/linkedom/, /\bparseHTML\b/, /\bCSSStyleDeclaration\b/]
const cliText = await readFile('dist/cli.js', 'utf8')
if (!LINKEDOM.slice(1).every((marker) => marker.test(cliText))) {
    failed = true
    console.error('✗ dist/cli.js: the linkedom markers are gone; update the guard in check-dist.ts')
}
for (const file of [...Object.keys(expect), ...BROWSER_BUNDLES]) {
    const text = await readFile(file, 'utf8')
    const found = LINKEDOM.find((marker) => marker.test(text))
    if (found) {
        failed = true
        console.error(`✗ ${file} includes linkedom (${found.source})`)
    }
}
// The tab entries stay light (#100: a neck brought the fretboard and keyboard renderers with their
// player, and tonal, into them; +27 % gzip). Gzip limits a little above the sizes at the last
// review: a change that passes one is a choice to state in its pull request, then raise the limit.
// The tab bundle has no tonal (alphaTab is its weight): tonal's chord data never shows in it. The
// markers must be in the Publish bundle, which bundles tonal, or the guard is blind.
// The named tunings (#188) add 4,272 bytes gzip to dist/tab/index.js (102,698 to 106,970 with
// the neck; 4,169 on main alone): its limit went from 104 to 108 KB, the table's weight, no more.
// The browser bundle stays under its limit with them (82,615 to 85,171).
// The app's click (#212: the click feeder, alphaTab's start read from its reports) adds 1,693
// bytes gzip to the browser bundle (85,179 to 86,872 over main at 6f992d9): its limit went from
// 84 to 85 KB, no more. dist/tab/index.js gets 2,602 (106,691 to 109,293), under its 108 KB.
// The position bar (#99, slice 1: its module, its styles, the start mark at a tick) adds 2,632
// bytes gzip to the browser bundle (86,828 to 89,460 over main at f4f1d25) and 3,248 to
// dist/tab/index.js (109,650 to 112,898): the limits went from 85 to 88.5 KB and from 108 to 112
// KB, the weight added and about 1 KB.
// Then three pull requests joined (sizes as this check measures them, over main at b01a0c0: the
// browser bundle 89,580 bytes gzip, dist/tab/index.js 113,029). The minified stylesheet
// (comments and needless white space out of the text the bundles carry, scripts/minify-css.ts)
// takes 7,491 off the browser bundle (to 82,089) and 7,431 off dist/tab/index.js (to 105,598):
// its limits were 81 and 104.5 KB, 855 and 1,410 bytes above. The parts of a song (#99, slice 2:
// its module, its styles, the catalogs, a name that plays) add 2,225 and 2,805 (to 84,314 and
// 108,403). The loop range (#98, slice 3: its module, its styles, its texts, with the chip's place
// in the parts' grid) adds 2,773 and 3,162 (to 87,087 and 111,565). The changes that need both
// slices (a tap on a handle, a point and a speed during a count-in) add 99 and 163 (to 87,186 and
// 111,728), the fixes of the join's review (the loop's end never sought, a click in the score and
// a range change during a count-in, its clicks kept) 304 and 382 (to 87,490 and 112,110). Each
// limit is that size plus the margin the minified stylesheet left (855 and 1,410), no more. Loop a
// part (#99, #98, slice 4: the parts' loop icons, the jump rule) adds 348 and 400 (to 87,838 and
// 112,510), the fixes of its review (the toolbar's keys, the part named, a press across a
// count-in's end) 243 and 358 (to 88,081 and 112,868), inside these limits. Then three pull
// requests joined, all built on one machine over main at 9d54a14 (0.30.0: 88,124 and 112,919).
// The ends of the loop range in the score (#98, slice 5: the grips, their drag, long press and edge
// scroll, their styles, and the fixes of its review) add 1,521 and 1,959 alone (to 89,645 and
// 114,878). The speed trainer and the count-in before each pass (#98, slice 6: its module, its
// rows, its texts, the count-in row, and the fixes of its review) add 1,447 and 2,038 alone (to
// 89,571 and 114,957). Joined they add 2,987 and 3,967 (to 91,111 and 116,886); the fix that join
// needed (a range grown during a count-in drawn with its grips) 26 and 40, the fixes of its review
// (a drag released on the same range sends nothing, a pass started by the library ends no pause of
// Follow) 55 and 62 (to 91,192 and 116,988). The `loop:` line (#98, slice 7: its module, Keep and
// its style, the texts, a short riff's marked range, bar numbers as printed, and the fixes of its
// review) adds 1,420 and 1,801 alone (to 89,544 and 114,720), and 1,398 and 1,740 on the join of
// slices 5 and 6 (to 92,590 and 118,728). Each limit is that size plus the margin main had (221
// and 601), no more. The fix that join needed (a message right after another joins it in the
// position bar's live region) adds 31 and 40 (to 92,621 and 118,768), and the fixes of its review
// (one node per message in that region, the first bar as printed in the parts' gap message, the
// clear button's ring inside it) 16 and 9 (to 92,637 and 118,777), inside these limits. The last
// checks before 0.31.0 (a pickup alone before the first part is no gap, read from alphaTab's
// `isAnacrusis`; the ring a pixel further in) add 65 and 87 (to 92,702 and 118,864), inside them too.
// What an app needs for Keep (#238: the setting keys, focusLoopClear, sayLoopKept, the `Loop:`
// label) adds 117 and 179 alone (over main at f0d4fdb: to 92,754 and 118,956), and 121 and 178
// on main at 48955f2 (to 92,823 and 119,042): 12 bytes above the browser bundle's limit. That limit
// is now this join's size plus the margin main had (221), no more; dist/tab/index.js stays inside
// its own. The fixes of its review (bars typed wrong keep their message above a text tab, "Loop
// kept" only with a range, on a shown block and once its live region is 500 ms old, an app that
// draws the block again takes the message, a CRLF settings line, a key with no branch) add 112 and
// 119 (to 92,935 and 119,161), inside these limits. The small fixes before 0.31.0 ("Loop kept" not
// on a block with `visibility: hidden`, once for two calls, never held by a clock set back; any
// value but bars a label above a text tab; a tap on the end grip of a loop in the second time
// through a repeat; the Settings panel's room inside the host's scroll area; the focus kept in the
// trainer's rows) add 208 and 263 (to 93,143 and 119,424): each limit grows by that, no more. The
// fixes of their review (bars typed with any dash keep their message, in linear time; the tempo
// control's focus at its limits) add 98 and 136 (to 93,241 and 119,560), inside these limits. A
// destroyed player gives its audio context back (the room, the click's clock): 184 and 246 (to
// 93,425 and 119,806); after alphaTab has let go of it: 42 and 71 (to 93,467 and 119,877). Each
// limit grows by that, no more. A pause that stays in its pass of a repeat (#241) adds 437 and 584
// (to 93,905 and 120,462): each limit grows by that, no more. What is asked after a pause, kept until
// the pause is answered, adds 42 to the second (to 120,504).
const GZIP_LIMITS: Record<string, number> = {
    'dist/music-notation.tab.min.js': 92_823 + 221 + 208 + 184 + 42 + 437,
    'dist/tab/index.js': 118_728 + 601 + 263 + 246 + 71 + 584 + 42
}
for (const [file, limit] of Object.entries(GZIP_LIMITS)) {
    const size = gzipSync(await readFile(file), { level: 9 }).length
    if (size > limit) {
        failed = true
        console.error(
            `✗ ${file}: ${(size / 1024).toFixed(1)} KB gzip, above its ${limit / 1024} KB limit`
        )
    } else console.log(`✓ ${file}: ${(size / 1024).toFixed(1)} KB gzip (limit ${limit / 1024})`)
}
// The stylesheet the entries and the bundles carry is the minified one (scripts/build.ts), and only
// that: dist/music-notation.css stays the readable source. scripts/check-css-rules.ts proves in
// Chrome that both give the same rules.
const source = await readFile('src/styles.css', 'utf8')
const { STYLES } = (await import(pathToFileURL(resolve('dist/index.js')).href)) as {
    STYLES: string
}
const minified = minifyCss(source, 'src/styles.css')
// The source's comments must be gone: none of their words (the first one's start) left.
const comment = /\/\*\s*([^\n*]{20})/.exec(source)?.[1] ?? ''
const styleErrors: string[] = []
if (!comment) styleErrors.push('src/styles.css: no comment to look for; update check-dist.ts')
if (STYLES !== minified)
    styleErrors.push('dist/index.js: STYLES is not the minified src/styles.css')
for (const file of ['dist/tab/index.js', ...BROWSER_BUNDLES]) {
    const text = await readFile(file, 'utf8')
    if (!text.includes(JSON.stringify(minified)) || text.includes(comment))
        styleErrors.push(`${file}: does not carry the minified stylesheet alone`)
}
if ((await readFile('dist/music-notation.css', 'utf8')) !== source)
    styleErrors.push('dist/music-notation.css: not the readable src/styles.css')
if (styleErrors.length) {
    failed = true
    for (const error of styleErrors) console.error(`✗ ${error}`)
} else console.log(`✓ STYLES: minified, ${minified.length} characters (${source.length} in source)`)
// Spec helpers stay out of the package: no `*.fixture.*` file (code or type declarations) in dist.
const fixtures = (await readdir('dist', { recursive: true })).filter((f) => /\.fixture\./.test(f))
if (fixtures.length) {
    failed = true
    for (const f of fixtures) console.error(`✗ dist/${f.replaceAll('\\', '/')}: a spec fixture`)
} else console.log('✓ no spec fixture in dist')
const TONAL = [/1P 3M 5P 7M/, /1P 3m 5P 7m/]
const publishText = await readFile('dist/music-notation.publish.min.js', 'utf8')
if (!TONAL.every((marker) => marker.test(publishText))) {
    failed = true
    console.error('✗ the tonal markers are gone from the Publish bundle; update check-dist.ts')
}
const tabText = await readFile('dist/music-notation.tab.min.js', 'utf8')
const tonalFound = TONAL.find((marker) => marker.test(tabText))
if (tonalFound) {
    failed = true
    console.error(`✗ dist/music-notation.tab.min.js includes tonal (${tonalFound.source})`)
}
if (failed) process.exit(1)
