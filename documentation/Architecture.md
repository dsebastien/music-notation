# Architecture

```
src/
  theory/      pitch classes, chord symbols and names in words, chord detection, scales and modes, transposition, note sets (tonal)
  blocks/      block source parsing, one renderer per language (RENDERERS), blocks from note properties
  chord/       guitar diagram (SVG); voicing generator, fingering and shape names (generate.ts)
  keyboard/    piano keyboard (SVG)
  fretboard/   fretboard (SVG), tunings, scale positions
  chords/      ChordPro parser, chart (HTML)
  convert/     text tabs → alphaTex, chord sheets → ChordPro
  playback/    note sequences, the light synthesizer, the playback bar
  tab/         tab and score blocks through alphaTab (passed in), soundfont player, imports and exports; own entry point; auto.ts = the tab bundle
  voicings/    guitar voicing lookup (chords-db), own entry point
  render/      DOM helpers, layout (orientation, hand, neck frame), renderBlock (never throws; rows)
  publish/     renderAll / autoRender; auto.ts = the browser bundle
  cli/         the music-notation command (check): Markdown fences, describe, main.ts = the bin with linkedom
  styles.css   one stylesheet, CSS variables defaulting to Obsidian's
```

- **Entry points**: `.` (everything but the voicing data), `./voicings`, `./publish`, `./tab` (alphaTab types only: the app passes alphaTab's module); `dist/music-notation.publish.min.js` (IIFE: styles, voicings, auto-render, `window.MusicNotation`); `dist/music-notation.css`; `dist/music-notation.tab.min.js` (IIFE: tab and score blocks on web pages; loads alphaTab, its font and soundfont from jsDelivr when a page has such blocks); `dist/cli.js` (the `bin`: Node ESM with a shebang, linkedom bundled, imports the built `./index.js`, `./voicings/index.js` and `./tab/index.js`; no types).
- **Build** (`scripts/build.ts`): Bun.build ESM with dependencies external and no code splitting (each entry self-contained; `scripts/check-dist.ts` imports every entry in Node after the build); a minified IIFE bundle for Publish; declarations from `tsc -p tsconfig.build.json`. The stylesheet text the entries and both browser bundles carry (`STYLES`, imported as text by `src/styles.ts`) is minified at build by a Bun plugin (`scripts/minify-css.ts`: comments and needless white space go; it reads the text as whole units, so strings, unquoted `url()`, escapes and names are copied as written; a comment that alone separates two units becomes `/**/`; values with `var()`, `env()`, `attr()` and the like, custom properties (a `{…}` in them included) and at-rule preludes keep their text, as Chrome keeps them; it throws, and the build fails, on a line break in a string or a backslash before a line break); `dist/music-notation.css` stays the readable `src/styles.css`. `scripts/check-dist.ts` checks that split. Two guards check that the rules stay the same. Without a browser, in `bun run test`: `scripts/css-structure.ts`, its own tokenizer and parser of CSS Syntax 3, must give the same rules and declarations, made of the same tokens, for `src/styles.css` and its minified text, and for the minifier's hard inputs (`scripts/minify-css.cases.ts`). In Chrome, after a build: `bun scripts/check-css-rules.ts` compares the `cssText` of every rule, in order, for every copy of the stylesheet and for the hard inputs; CI runs it in the job `css-rules` (`ubuntu-24.04`, which has Chrome). Specs read the source through `src/styles.ts`, not the minified text.
- **Voicings**: `generateVoicings` searches string by string (each string's chord tones within the hand's span, pruned when a voicing can't be finished), then checks the bass, fingers it (`fingerVoicing`: a search over notes and barres per fret), names the shape (CAGED by sliding the voicing to the nut) and scores it. No data: the chord's notes come from tonal. `voicings:` blocks expand into a row in `render-block.ts`, with the last 32 lists cached.
- **Rendering**: renderers build SVG/HTML with `doc.createElement(NS)` from the host's document; classes prefixed `mn-`; no inline colors, so themes apply.
- **Tests**: `bun test` with happy-dom (`src/test-setup.ts`).
