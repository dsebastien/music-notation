---
title: Websites and apps
nav_order: 7
---

# Websites and apps

The blocks draw without Obsidian, on any web page and in any JavaScript app. On a website, two scripts from jsDelivr find the blocks on the page and draw them. In an app, the npm package draws a block where your code asks for it. This page shows both ways and points to the pages that have the details. For a site on Obsidian Publish, see [Obsidian Publish](publish.md).

## On a website

A blog, a docs site or a static site: any page works. This guide is one of them. It is a Jekyll site, and every page loads the two bundles in its head.

### Load the bundles

The npm package has two browser bundles in its `dist` folder, and jsDelivr serves them:

| Bundle                          | What it draws                                                                                                                                                         |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `music-notation.publish.min.js` | `chord`, `chords`, `keyboard`, `fretboard`, `strum`, `picking`, `progression` and `circle` blocks. It also gives your own scripts the API, as `window.MusicNotation`. |
| `music-notation.tab.min.js`     | `tab` and `score` blocks. On a page that has one, it loads alphaTab from jsDelivr, with its music font and its soundfont.                                             |

Load them from a script that your pages load (a file of your site, or your page template):

```js
;(() => {
    const VERSION = '0.27.0'
    const CDN = `https://cdn.jsdelivr.net/npm/@dsebastien/music-notation@${VERSION}/dist`
    for (const file of ['music-notation.publish.min.js', 'music-notation.tab.min.js']) {
        const script = document.createElement('script')
        script.src = `${CDN}/${file}`
        document.head.appendChild(script)
    }
})()
```

- Each bundle works alone. A site without tabs or scores can leave out the tab bundle.
- Both bundles add the library's stylesheet to the page. You don't have to link a stylesheet.
- The loader of [Obsidian Publish](publish.md) downloads each bundle only on the pages that have its blocks. It works on any site. It watches `document.body`, so load it with `defer` or at the end of the page.
- Pin `VERSION`: a release never changes your site until you change it.
- If your site sets a Content Security Policy, allow `https://cdn.jsdelivr.net`: the bundles come from there, and so do alphaTab and its files for tabs. For a strict policy, see [A strict Content Security Policy](#a-strict-content-security-policy).

### What the page must have

A block is a `<code>` element directly inside a `<pre>`, with the class `language-` followed by the block's language. Its text is the block's source, as you write it in a note:

```html
<pre><code class="language-chord">A x02220 x01230</code></pre>
<pre><code class="language-keyboard">C major</code></pre>
```

- In raw HTML, write `&` and `<` in a source as `&amp;` and `&lt;`. The bundles read the text, as the browser shows it.
- A CommonMark Markdown renderer writes a fenced code block in this form: a fence with the info string `chord` becomes `<pre><code class="language-chord">`.
- Other renderers write other markup, and then the bundles find nothing. Jekyll's default, kramdown with Rouge, puts the language on a `<div>` around the `<pre>` and gives the `<code>` no class. A syntax highlighter can change the markup too. Look at the HTML of one of your pages.
- The library has no option for other markup. This guide writes each live example as raw HTML in its Markdown, in a `<div markdown="0">`, which kramdown leaves as it is.
- The bundles draw every block that is on the page when it loads, and every block added or changed after that (content loaded later, a single-page app). Each drawing goes right after its `<pre>`.
- The `<pre>` is hidden only once its block is drawn. A block with a mistake keeps its source and shows what to write instead.

### Page options

Set `window.musicNotationOptions` before the bundles load: at the top of the same script, before the loader. A block's own line (`orientation:`, `naming:`, `engine:`) wins over the page's option.

```js
window.musicNotationOptions = {
    language: 'fr',
    naming: 'solfege',
    hand: 'left',
    orientation: { chord: 'vertical', fretboard: 'vertical', keyboard: 'horizontal' },
    play: {
        instruments:
            'https://cdn.jsdelivr.net/npm/@dsebastien/music-notation-sounds@0.1.1/generaluser'
    },
    fullScreen: false
}
```

| Option                                   | What it sets                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `language`                               | The language of the bars, the messages and what screen readers read: `'en'` or `'fr'`. Without it, the page's `<html lang>`, else English.                                                                                                                                                                                                                  |
| `naming`                                 | How note names show: `'letters'` (the default), `'solfege'` or `'german'`.                                                                                                                                                                                                                                                                                  |
| `rootMark`                               | How diagrams mark the root: `'color'` (the default) or `'shape'`.                                                                                                                                                                                                                                                                                           |
| `orientation`, `hand`                    | The layout of diagrams. `orientation` is `{ chord, keyboard, fretboard }`, each `'vertical'` or `'horizontal'`. `hand: 'left'` mirrors guitar chords and fretboards.                                                                                                                                                                                        |
| `play`                                   | `false` turns playback off. `{ volume, bpm, strum, sound, tempoUnit }` sets its defaults.                                                                                                                                                                                                                                                                   |
| `play.instruments`                       | The URL of a folder of instrument files, so GeneralUser GS plays, one small file per instrument.                                                                                                                                                                                                                                                            |
| `play.engine`                            | The engine to try first: `'generaluser'`, `'sonivox'` or `'light'`.                                                                                                                                                                                                                                                                                         |
| `play.reverb`, `play.room`               | The room every block plays in: its level, 0 (off) to 1 (0.125 by default), and how long it rings, 0.2 to 3 seconds (1.2 by default).                                                                                                                                                                                                                        |
| `play.amp`                               | An amplifier for the two electric guitars, `{ drive, cabinet }`. Off by default.                                                                                                                                                                                                                                                                            |
| `play.dry`                               | `true` leaves out the room, the ceiling and the amplifier.                                                                                                                                                                                                                                                                                                  |
| `copy: false`, `fullScreen: false`       | Leave out the **Copy as image** and **Full screen** buttons.                                                                                                                                                                                                                                                                                                |
| `tab: { names: true }`                   | The name of every note on the tabs and scores that have no `names:` line.                                                                                                                                                                                                                                                                                   |
| `tab: { font: 'subset' }`                | The music font subset (MusicNotationGlyphs, 12% of the full font's size) for tabs and scores, from jsDelivr; a URL instead uses that file. alphaTab's full Bravura by default. See [The smaller music font](#the-smaller-music-font).                                                                                                                       |
| `tab: { alphaTab: '/assets/alphatab/' }` | A folder on your site with alphaTab's `alphaTab.min.js`, `font/Bravura.woff2` and `soundfont/sonivox.sf3`: the tab bundle loads alphaTab, its font and its soundfont from there, not from jsDelivr, and playback needs no `blob:` in `worker-src`. `tab: { font }` still chooses the font. See [alphaTab from your own site](#alphatab-from-your-own-site). |
| `properties`                             | A function that returns the page's properties, so empty blocks draw from them.                                                                                                                                                                                                                                                                              |

These are the same page options as on Obsidian Publish, and [Obsidian Publish](publish.md) explains each one. The sounds and the engines are on [Sounds](sounds.md#which-one-plays-on-your-pages).

### A strict Content Security Policy

A strict policy allows files from your own site only (`'self'`), and no `'unsafe-inline'`. The blocks draw and play under such a policy, with one exception for tabs and scores. This section goes through what each piece of the library needs, and ends with a policy to copy.

#### Styles

In current browsers, `style-src 'self'` doesn't block the styles. The bundles add the library's stylesheet and alphaTab's styles (its cursor, its music font) as constructed stylesheets, not as `<style>` elements, and the policy doesn't apply to those. You have nothing to do.

Older browsers have no constructed stylesheets. There, the bundles add a `<style>` element, which the policy blocks. For them, link the stylesheet file: `music-notation.css`, in the same `dist` folder as the bundles. The bundles add no `<style>` element when the page already has an element with the id `music-notation-styles`. Add these lines to the loader, right after the `CDN` line, so they run before the bundles load, and allow the file's origin in `style-src`:

```js
const link = document.createElement('link')
link.id = 'music-notation-styles'
link.rel = 'stylesheet'
link.href = `${CDN}/music-notation.css`
document.head.appendChild(link)
```

The stylesheet then comes from the same `VERSION` as the bundles. This covers every block of the main bundle. In those browsers, tabs and scores still need `'unsafe-inline'` in `style-src`: alphaTab adds style elements of its own, its music font among them.

#### Style attributes in tabs and scores

alphaTab writes `style` attributes into the SVG of each tab and score (`stroke: none`, the font of each text). A strict `style-src` blocks them, and the fret numbers, the title and the tempo disappear. Allow these attributes, and only them:

```text
style-src-attr 'unsafe-inline'
```

The risk is small: this allows inline `style` attributes, not `<style>` elements and not scripts, so markup injected into your page can change how it looks but can't run code. A site without tabs and scores doesn't need this line.

#### The smaller music font

Tabs and scores draw their symbols with a music font. alphaTab's full Bravura is 313,348 bytes. The library ships a subset, MusicNotationGlyphs: Bravura cut to the glyphs alphaTab draws, 37,772 bytes. The drawing is the same.

```js
window.musicNotationOptions = {
    tab: { font: 'subset' }
}
```

- `'subset'` loads the file from jsDelivr, at the version of the tab bundle. Your policy then needs `https://cdn.jsdelivr.net` in `font-src`.
- To serve it from your site, copy `MusicNotationGlyphs.woff2` from the `dist/font` folder of the `@dsebastien/music-notation` package, with its license (`MusicNotationGlyphs-OFL.txt`), and give its URL: `tab: { font: '/assets/fonts/MusicNotationGlyphs.woff2' }`.
- The subset holds the glyphs of alphaTab 1.9.0, the version the tab bundle loads. With another version of alphaTab, use its full font: symbols added since 1.9.0 may be missing.

#### alphaTab from your own site

By default, the tab bundle loads alphaTab from jsDelivr. alphaTab then makes its sound engine (a worker) from a `blob:` address, so the policy needs `worker-src blob:`. Without it, the browser blocks the worker, and Play on a tab says "Can't play: the page blocked alphaTab's sound engine (its worker)". Diagrams that play through alphaTab's soundfont fall back to the light synthesizer.

To drop `blob:`, serve alphaTab from a folder of your site:

1. Copy three files from the `dist` folder of the `@coderline/alphatab` package, version 1.9.0, into that folder. Keep their paths:

    ```bash
    npm install --no-save @coderline/alphatab@1.9.0
    DIST=node_modules/@coderline/alphatab/dist
    DEST=public/assets/alphatab # the folder your site serves as /assets/alphatab/
    mkdir -p "$DEST/font" "$DEST/soundfont"
    cp "$DIST/alphaTab.min.js" "$DEST/"
    cp "$DIST/font/Bravura.woff2" "$DEST/font/"
    cp "$DIST/soundfont/sonivox.sf3" "$DEST/soundfont/"
    ```

2. Name the folder in the page options:

    ```js
    window.musicNotationOptions = {
        tab: { alphaTab: '/assets/alphatab/' }
    }
    ```

- The tab bundle loads alphaTab's script, its font and its soundfont from the folder, not from jsDelivr. A relative path reads against the page's address.
- `tab: { font }` still chooses the font. With it, the folder doesn't need `font/Bravura.woff2`.
- The sound engine starts from the folder's `alphaTab.min.js`, so `worker-src 'self'` is enough. The sound then plays through the audio worklet, the browser's current audio output, with no `blob:` worker.
- The audio worklet needs a secure context: HTTPS, or `localhost`. On plain HTTP, alphaTab uses the older script processor output.
- The folder must be on the page's origin. On another origin, the sound engine comes from a `blob:` address again.
- This is for the tab bundle, which loads alphaTab's UMD build. Apps that bundle alphaTab's ES modules make their workers another way.

#### The policy

With the bundles, alphaTab and the music font all on your site (copy the two bundles from the `dist` folder of `@dsebastien/music-notation`, and set `CDN` in the loader to their folder), the policy is:

```text
Content-Security-Policy: default-src 'self'; script-src 'self'; worker-src 'self'; connect-src 'self'; font-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'
```

| Directive                        | Why                                                                                                                                                         |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `script-src 'self'`              | The bundles, and alphaTab's `alphaTab.min.js`: the script, the file its sound engine starts from, and the module of the audio worklet.                      |
| `worker-src 'self'`              | alphaTab's sound engine, a worker started from `alphaTab.min.js`.                                                                                           |
| `connect-src 'self'`             | The soundfont, and the instrument files of `play.instruments`.                                                                                              |
| `font-src 'self'`                | The music font of tabs and scores.                                                                                                                          |
| `style-src 'self'`               | Your own stylesheets, and `music-notation.css` for older browsers. The library's and alphaTab's styles are constructed stylesheets, which it doesn't check. |
| `style-src-attr 'unsafe-inline'` | The `style` attributes in alphaTab's SVG. Only for tabs and scores.                                                                                         |

- If the bundles stay on jsDelivr, add `https://cdn.jsdelivr.net` to `script-src`.
- With `tab: { font: 'subset' }`, add `https://cdn.jsdelivr.net` to `font-src`. With `play.instruments` on jsDelivr, add it to `connect-src`.

When alphaTab stays on jsDelivr, its script, the module of the audio worklet, the font and the soundfont come from there, and its sound engine is a `blob:` worker:

```text
Content-Security-Policy: default-src 'self'; script-src 'self' https://cdn.jsdelivr.net; worker-src blob:; connect-src 'self' https://cdn.jsdelivr.net; font-src 'self' https://cdn.jsdelivr.net; style-src 'self'; style-src-attr 'unsafe-inline'
```

#### Not covered

alphaTab's print preview (`printTab`, for apps) still adds its own `<style>` elements, which a strict `style-src` blocks.

### Light and dark

The stylesheet reads Obsidian's theme variables. Other sites don't set them, so the library uses its own colors there:

- Lines and text take the page's text color, so they follow a dark page too.
- Dots and marks are purple (`#8250df`), which can be read on white and on a dark page. The root (orange), the notes that sound (yellow) and the piano keys keep their colors in every theme.
- The background is white (`#fff`): the bars under the blocks, hollow dots, capo rings, the cells of the circle of fifths and the gaps of picking patterns. On a dark page, they stay white, and the text of the bars takes the page's light text color.
- The font is the system's (`system-ui`), not your site's.

Set the variables that Obsidian's themes set, in your site's CSS, and the blocks take your colors. For a site that follows the reader's system theme:

```css
@media (prefers-color-scheme: dark) {
    :root {
        --background-primary: #1e1e1e;
        --background-modifier-border: #444;
    }
}
```

| Variable                       | What it colors                                     | Without it              |
| ------------------------------ | -------------------------------------------------- | ----------------------- |
| `--background-primary`         | The background: bars, hollow dots, rings and cells | `#fff`                  |
| `--text-normal`                | Text and lines                                     | The page's text color   |
| `--text-muted`                 | Strings, frets and other light marks               | `#8a8a8a`               |
| `--background-modifier-border` | Borders and faint marks                            | `#d0d0d0`               |
| `--interactive-accent`         | Dots, marks and the Play button                    | `#8250df`               |
| `--text-on-accent`             | Labels on the dots                                 | `#fff`                  |
| `--font-interface`             | The font                                           | `system-ui, sans-serif` |

- Set them on `:root` or `body`. A value set on `.mn-block` doesn't reach the drawings: each drawing sets the library's colors again.
- To change one of the library's own colors (`--mn-accent`, `--mn-root`, `--mn-playing`), set it on `.mn-block, .mn-svg, .mn-chart`, with a selector stronger than the library's, such as `body .mn-block, body .mn-svg, body .mn-chart`.
- A site with a dark mode switch puts the same variables under the selector its dark mode uses.
- The Play button of the bars is the accent a little darker: more in a light theme, less in a dark one, so it stands out from the bar and its icon stays readable. It knows the theme from `color-scheme`: a dark mode sets `color-scheme: dark` on the same selector (Obsidian does).

## In an app

```bash
npm install @dsebastien/music-notation
```

The package is ESM, with types, for bundlers and Node 20 or later. It has no framework and no Obsidian dependency. The [JavaScript API](api.md) has every function and option; this part shows where to start.

### Draw a block

```ts
import { injectStyles, renderBlock } from '@dsebastien/music-notation'
import { lookupGuitarVoicing } from '@dsebastien/music-notation/voicings'

injectStyles(document)
const result = renderBlock('chord', 'Am', container, { voicings: lookupGuitarVoicing, play: true })
if (!result.ok) console.warn(result.error)
// When the view closes:
result.destroy()
```

- `renderBlock` never throws, and draws in the document of `container`, so popout windows work. Its options are in [Render a block](api.md#render-a-block).
- The styles: `injectStyles(document)` adds the stylesheet once to a document. Or import `@dsebastien/music-notation/music-notation.css` with your bundler, or take `STYLES`, the same stylesheet as text, for a host that adds it itself. The colors work as on a website (see [Light and dark](#light-and-dark)).
- `@dsebastien/music-notation/voicings` holds about 1,800 guitar voicings (about 230 KB). Import it only if your chord blocks give a chord symbol without frets.
- An app that turns Markdown into HTML can use the finder of the bundles. `autoRender(document, options)` from `@dsebastien/music-notation/publish` draws every `pre > code.language-…` block of the document, now and as it changes, and returns a function that stops it. It draws the blocks of the main bundle, not `tab` and `score` blocks. It reads no page options and adds no stylesheet: pass the render options, and call `injectStyles`.
- Node has no `document`. Give `renderBlock` a host from a DOM library: the library's `check` command uses linkedom.

### Tabs and scores

`@dsebastien/music-notation/tab` draws `tab` and `score` blocks with alphaTab. The package doesn't bundle alphaTab: install it as your app's own dependency (it is an optional peer dependency, `^1.9.0`), and pass the module, the music font and the soundfont.

```bash
npm install @coderline/alphatab
```

```ts
import * as alphaTab from '@coderline/alphatab'
import { alphaTabCdn, renderTab } from '@dsebastien/music-notation/tab'

const { font, soundFont } = alphaTabCdn()
const result = renderTab('tab', source, container, {
    alphaTab,
    assets: { scriptFile: null, font, soundFont }
})
const { ok, error } = await result.ready
```

- `alphaTabCdn()` gives the jsDelivr URLs of the files of alphaTab 1.9.0. For an app that works offline, serve `dist/font/Bravura.woff2` and `dist/soundfont/sonivox.sf3` of the alphaTab package yourself and pass their URLs. `soundFont` can also be the file's bytes.
- A smaller music font: `musicFontSubsetCdn()` gives the jsDelivr URL of `MusicNotationGlyphs.woff2` (Bravura cut to the glyphs alphaTab draws, 12% of its size), at the library's own version. It is in the package at `dist/font/` (export `@dsebastien/music-notation/font/MusicNotationGlyphs.woff2`), with its license: serve it from there to pass your own URL. On a web page, `tab: { font: 'subset' }` (or a URL). The subset holds the glyphs of alphaTab `ALPHATAB_VERSION` (1.9.0): with a newer alphaTab, use its full font, or symbols added since then may be missing.
- `scriptFile: null` draws and plays on the main thread.
- Every option of `renderTab` is in [Tabs and scores](api.md#tabs-and-scores).

### Sounds

With `play: true`, diagrams play through the light synthesizer, which is part of the library. For better sounds, `@dsebastien/music-notation-sounds` (an optional peer dependency) has GeneralUser GS, one small file per instrument. The library has no address of its own for these files: your app gives them.

```bash
npm install @dsebastien/music-notation-sounds
```

- In the browser, serve the package's `generaluser` folder with your app, and give its URL.
- On Node, Bun or Electron, the package reads its own files from the disk: `import { generaluser } from '@dsebastien/music-notation-sounds/node'`, and give `generaluser`.
- For tabs and scores, give it as `assets.instruments` to `renderTab`. For diagrams, give it to a player (below).

Your app tells the library which engines it has with `play.engines`, and which one it prefers with `play.engine`:

```ts
import { lightPlayer, renderBlock, sampledPlayer } from '@dsebastien/music-notation'
import { generaluser } from '@dsebastien/music-notation-sounds/node'

const light = lightPlayer(window)
renderBlock('chord', 'Am', container, {
    play: {
        engines: { generaluser: sampledPlayer(window, generaluser, light), light },
        engine: 'generaluser'
    }
})
```

| Engine        | The player your app gives                                                                                                                                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `generaluser` | `sampledPlayer(window, instruments, fallback)` plays the instrument files without alphaTab. `createSoundfontPlayer(alphaTab, assets, document, fallback)` from `/tab`, with `assets.instruments`, plays them through alphaTab. |
| `sonivox`     | `createSoundfontPlayer` with alphaTab's soundfont and no `instruments`.                                                                                                                                                        |
| `light`       | `lightPlayer(window)`. Leave it out, and the library's own light synthesizer plays.                                                                                                                                            |

- A block plays through the first engine your app has, in this order: the block's `engine:` line, `play.engine`, then `generaluser`, `sonivox` and `light`. See [Sound engine](blocks.md#sound-engine).
- `renderTab` takes `engine` and `assets.instruments` in its options. A score never plays through the light synthesizer.
- The bars have no volume control: the volume is your app's setting, `play.volume`. See [Render a block](api.md#render-a-block) for `volumeChanged()`.
- Every player plays in the library's room, light by default, and through its ceiling. `play.reverb`, `play.room`, `play.dry` and `play.amp` set them, each a value or a function read at each play, so a setting changed in your app is heard at the next Play. `renderTab` takes the room's options as `effects`. A player of your own sends its notes to `outputFor(ctx, effects)` to share the room. See [the room and the amplifier](sounds.md#the-room-and-the-amplifier).
