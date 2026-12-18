/**
 * Proof that the minified stylesheet the build ships gives a browser the same rules as
 * src/styles.css. In headless Chrome (through the DevTools protocol), every copy is parsed and
 * its full list of rules compared with the source's: the `cssText` of every rule, nested rules
 * and at-rules included, in order.
 *
 * The copies: STYLES of dist/index.js (dist/tab/index.js and both bundles must carry the same
 * text), the sheet each browser bundle adopts on a page, and dist/music-notation.css. Then the
 * minifier's hard inputs (scripts/minify-css.cases.ts): each one and its minified text must give
 * the same rules. Run after `bun run build` (CI runs it, job `css-rules`):
 *
 *   bun scripts/check-css-rules.ts
 *
 * Chrome: the CHROME_PATH environment variable, else the usual places on Windows, macOS and Linux.
 * In CI (`CI` set), Chrome runs without its sandbox: the runner's Ubuntu does not let it make one,
 * and the pages are the build's own files.
 */
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { MINIFY_CASES } from './minify-css.cases.ts'
import { minifyCss } from './minify-css.ts'

const CHROMES = [
    process.env['CHROME_PATH'],
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ...['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome'].map(
        (name) => Bun.which(name) ?? undefined
    )
]

/** The rules of a stylesheet's text as the page's browser parses it, one line per rule. */
const RULES_OF = `(text) => {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(text)
    return LIST(sheet)
}`
/** Every rule of a sheet, depth first: depth, kind and cssText. */
const LIST = `function LIST(sheet) {
    const out = []
    const walk = (rules, depth) => {
        for (const rule of rules) {
            out.push(depth + ' ' + rule.constructor.name + ' ' + rule.cssText)
            if (rule.cssRules) walk(rule.cssRules, depth + 1)
        }
    }
    walk(sheet.cssRules, 0)
    return out
}`
/** The sheet a bundle adopted on the page, under the library's name. */
const ADOPTED = `[...document.adoptedStyleSheets].find((s) => s[Symbol.for('music-notation.sheet')] === 'music-notation-styles')`

async function chrome(): Promise<{
    evaluate: <T>(expression: string) => Promise<T>
    close: () => Promise<void>
}> {
    const path = await (async () => {
        for (const candidate of CHROMES)
            if (candidate && (await Bun.file(candidate).exists())) return candidate
        throw new Error('No Chrome found: set CHROME_PATH')
    })()
    const profile = await mkdtemp(join(tmpdir(), 'mn-css-rules-'))
    const child = Bun.spawn(
        [
            path,
            '--headless=new',
            '--remote-debugging-port=0',
            `--user-data-dir=${profile}`,
            '--no-first-run',
            ...(process.env['CI'] ? ['--no-sandbox'] : []),
            'about:blank'
        ],
        { stdout: 'ignore', stderr: 'pipe' }
    )
    // Chrome writes its DevTools address on stderr.
    let port = ''
    const reader = child.stderr.getReader()
    let seen = ''
    while (!port) {
        const { value, done } = await reader.read()
        if (done) throw new Error(`Chrome exited: ${seen}`)
        seen += new TextDecoder().decode(value)
        port = /DevTools listening on ws:\/\/[^:]+:(\d+)\//.exec(seen)?.[1] ?? ''
    }
    reader.releaseLock()
    const targets = (await (
        await fetch(`http://127.0.0.1:${port}/json`, { verbose: false })
    ).json()) as {
        type: string
        webSocketDebuggerUrl: string
    }[]
    const ws = new WebSocket(targets.find((t) => t.type === 'page')!.webSocketDebuggerUrl)
    await new Promise((done) => (ws.onopen = done))
    let id = 0
    const pending = new Map<number, (message: unknown) => void>()
    ws.onmessage = (m) => {
        const message = JSON.parse(String(m.data)) as { id?: number }
        if (message.id) pending.get(message.id)?.(message)
    }
    const evaluate = async <T>(expression: string): Promise<T> => {
        const n = ++id
        const reply = new Promise<unknown>((done) => pending.set(n, done))
        ws.send(
            JSON.stringify({
                id: n,
                method: 'Runtime.evaluate',
                params: { expression, awaitPromise: true, returnByValue: true }
            })
        )
        const { result } = (await reply) as {
            result: { result?: { value?: T }; exceptionDetails?: unknown }
        }
        if (result.exceptionDetails)
            throw new Error(`In Chrome: ${JSON.stringify(result.exceptionDetails).slice(0, 500)}`)
        return result.result?.value as T
    }
    const close = async () => {
        ws.close()
        child.kill()
        await child.exited
        await rm(profile, { recursive: true, force: true }).catch(() => undefined)
    }
    return { evaluate, close }
}

const source = await readFile('src/styles.css', 'utf8')
const { STYLES } = (await import(pathToFileURL(resolve('dist/index.js')).href)) as {
    STYLES: string
}

let failed = false
const fail = (message: string) => {
    failed = true
    console.error(`✗ ${message}`)
}
// The other copies of the text: the same string literal as dist/index.js's.
for (const file of [
    'dist/tab/index.js',
    'dist/music-notation.publish.min.js',
    'dist/music-notation.tab.min.js'
])
    if (!(await readFile(file, 'utf8')).includes(JSON.stringify(STYLES)))
        fail(`${file} does not carry the text of dist/index.js's STYLES`)
if (STYLES.length >= source.length || STYLES.includes('/*'))
    fail(`STYLES is not minified (${STYLES.length} characters, ${source.length} in the source)`)

const browser = await chrome()
try {
    const rulesOf = (text: string) =>
        browser.evaluate<string[]>(
            `(() => { ${LIST}; return (${RULES_OF})(${JSON.stringify(text)}) })()`
        )
    const expected = await rulesOf(source)
    console.log(`src/styles.css: ${expected.length} rules, ${source.length} characters`)

    const compare = (name: string, got: string[], length?: number) => {
        const at = got.findIndex((rule, i) => rule !== expected[i])
        const size = length === undefined ? '' : `, ${length} characters`
        if (got.length === expected.length && at < 0)
            console.log(`✓ ${name}: the same ${got.length} rules${size}`)
        else {
            const i = at < 0 ? Math.min(got.length, expected.length) : at
            fail(
                `${name}: ${got.length} rules${size}; first difference at rule ${i}:\n  source: ${expected[i]}\n  copy:   ${got[i]}`
            )
        }
    }
    compare('dist/index.js STYLES', await rulesOf(STYLES), STYLES.length)
    const css = await readFile('dist/music-notation.css', 'utf8')
    compare('dist/music-notation.css', await rulesOf(css), css.length)
    for (const bundle of ['dist/music-notation.publish.min.js', 'dist/music-notation.tab.min.js']) {
        // A fresh page: the bundle starts there and adopts its sheet.
        await browser.evaluate('location.reload(), true')
        await Bun.sleep(300)
        await browser.evaluate(`(0, eval)(${JSON.stringify(await readFile(bundle, 'utf8'))}), true`)
        await Bun.sleep(100)
        compare(
            `${bundle} (adopted sheet)`,
            await browser.evaluate<string[]>(`(() => { ${LIST}; return LIST(${ADOPTED}) })()`)
        )
    }
    // The minifier's hard inputs: the same rules, or a thrown error (which the build would show).
    let same = 0
    for (const [label, css] of MINIFY_CASES) {
        let minified: string
        try {
            minified = minifyCss(css, label)
        } catch (error) {
            fail(`hard input "${label}": ${String(error)}`)
            continue
        }
        const [source, copy] = await Promise.all([rulesOf(css), rulesOf(minified)])
        const at = copy.findIndex((rule, i) => rule !== source[i])
        if (copy.length === source.length && at < 0) same++
        else {
            const i = at < 0 ? Math.min(copy.length, source.length) : at
            fail(
                `hard input "${label}": ${copy.length} rules, ${source.length} in the source; first difference at rule ${i}:\n  source: ${source[i]}\n  copy:   ${copy[i]}\n  minified: ${JSON.stringify(minified)}`
            )
        }
    }
    if (same === MINIFY_CASES.length)
        console.log(`✓ ${same} hard inputs of the minifier: the same rules once minified`)
} finally {
    await browser.close()
}
if (failed) process.exit(1)
