import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { onOwnOrigin, withAlphaTabWorker } from './worker.js'

const SCRIPT = 'https://example.com/assets/alphatab/alphaTab.min.js'

/** A window at `href` whose Worker records the URL and options each worker starts from. */
function fakeWindow(href = 'https://example.com/notes/page.html') {
    const made: { url: string; options: WorkerOptions | undefined }[] = []
    const workers: EventTarget[] = []
    class FakeWorker extends EventTarget {
        constructor(url: string | URL, options?: WorkerOptions) {
            super()
            made.push({ url: String(url), options })
            workers.push(this)
        }
    }
    const location = { href, origin: new URL(href).origin }
    const win = { Worker: FakeWorker, location } as unknown as Window & typeof globalThis
    return { win, made, workers, FakeWorker }
}

describe("alphaTab's synthesizer worker (#164)", () => {
    it("starts a classic blob worker from alphaTab's own file on the document's origin", () => {
        const { win, made, FakeWorker } = fakeWindow()
        const worker = withAlphaTabWorker(
            win,
            { sameOrigin: true, scriptFile: SCRIPT },
            () => new win.Worker('blob:x/1')
        )
        expect(made).toEqual([{ url: SCRIPT, options: undefined }])
        expect(worker).toBeInstanceOf(FakeWorker)
        expect(win.Worker).toBe(FakeWorker as unknown as typeof Worker)
    })

    it('starts the file the blob would import, whatever the folder (the same alphaTab)', () => {
        // The page had its own alphaTab: alphaTab's scriptFile is that one, not the folder's.
        const { win, made } = fakeWindow()
        const own = 'https://example.com/vendor/alphaTab.js'
        withAlphaTabWorker(
            win,
            { sameOrigin: true, scriptFile: own },
            () => new win.Worker('blob:x')
        )
        expect(made[0]!.url).toBe(own)
    })

    it("keeps the blob worker when alphaTab's file is on another origin", () => {
        const { win, made } = fakeWindow()
        for (const scriptFile of [
            'https://cdn.example.org/at/alphaTab.min.js',
            'http://example.com/assets/alphatab/alphaTab.min.js',
            'https://example.com:8443/assets/alphatab/alphaTab.min.js'
        ])
            withAlphaTabWorker(
                win,
                { sameOrigin: true, scriptFile },
                () => new win.Worker('blob:x')
            )
        expect(made.map(({ url }) => url)).toEqual(['blob:x', 'blob:x', 'blob:x'])
    })

    it("compares with the document's real origin, not a <base href> elsewhere", () => {
        // A <base href="https://cdn.example.org/"> reads the folder there: the worker can't start
        // from that origin, whatever the base says.
        const { win, made } = fakeWindow('https://example.com/page.html')
        withAlphaTabWorker(
            win,
            { sameOrigin: true, scriptFile: 'https://cdn.example.org/assets/alphaTab.min.js' },
            () => new win.Worker('blob:x')
        )
        expect(made[0]!.url).toBe('blob:x')
        expect(onOwnOrigin(win, '/assets/alphaTab.min.js')).toBe(true)
        expect(onOwnOrigin(win, 'https://cdn.example.org/assets/alphaTab.min.js')).toBe(false)
        const opaque = fakeWindow('https://example.com/').win
        ;(opaque.location as { origin: string }).origin = 'null'
        expect(onOwnOrigin(opaque, 'https://example.com/a.js')).toBe(false)
    })

    it('leaves other workers as they are asked for, and everything without the switch', () => {
        const { win, made } = fakeWindow()
        withAlphaTabWorker(win, { sameOrigin: true, scriptFile: SCRIPT }, () => {
            new win.Worker('https://example.com/other.js')
            new win.Worker('blob:x/2', { type: 'module' })
            new win.Worker(new URL('https://example.com/third.js'), { name: 'n' })
        })
        withAlphaTabWorker(win, { scriptFile: SCRIPT }, () => new win.Worker('blob:x/3'))
        withAlphaTabWorker(
            win,
            { sameOrigin: true, scriptFile: null },
            () => new win.Worker('blob:x/4')
        )
        expect(made).toEqual([
            { url: 'https://example.com/other.js', options: undefined },
            { url: 'blob:x/2', options: { type: 'module' } },
            { url: 'https://example.com/third.js', options: { name: 'n' } },
            { url: 'blob:x/3', options: undefined },
            { url: 'blob:x/4', options: undefined }
        ])
        expect(withAlphaTabWorker(null, { sameOrigin: true, scriptFile: SCRIPT }, () => 7)).toBe(7)
    })

    it('reports a worker that fails, once, also without the switch', () => {
        const { win, workers } = fakeWindow()
        let errors = 0
        withAlphaTabWorker(win, { onError: () => errors++ }, () => new win.Worker('blob:x'))
        workers[0]!.dispatchEvent(new Event('error'))
        workers[0]!.dispatchEvent(new Event('error'))
        expect(errors).toBe(1)
        // Workers made after the call aren't watched.
        new win.Worker('blob:y')
        workers[1]!.dispatchEvent(new Event('error'))
        expect(errors).toBe(1)
    })

    it('puts the Worker back after a throw', () => {
        const { win, FakeWorker } = fakeWindow()
        expect(() =>
            withAlphaTabWorker(win, { sameOrigin: true, scriptFile: SCRIPT }, () => {
                throw new Error('boom')
            })
        ).toThrow('boom')
        expect(win.Worker).toBe(FakeWorker as unknown as typeof Worker)
    })

    it("still fits alphaTab's UMD build: where and when it makes its synthesizer worker", () => {
        // When this fails after an alphaTab update, read how its UMD build makes its workers and
        // its player again: the library wraps only the calls that make the player.
        const umd = readFileSync(
            new URL('../../node_modules/@coderline/alphatab/dist/alphaTab.js', import.meta.url),
            'utf8'
        )
        // A blob worker first; the file only when that constructor throws (a policy without
        // blob: in worker-src blocks the blob worker later, with an error event, not a throw).
        expect(umd).toMatch(
            /const script = `importScripts\('\$\{settings\.core\.scriptFile\}'\)`;\s*const blob = new Blob\(\[script\], \{ type: "application\/javascript" \}\);\s*return new Worker\(URL\.createObjectURL\(blob\)\);\s*\} catch \{[^}]*return new Worker\(settings\.core\.scriptFile\);/
        )
        expect(umd).toContain(
            'BrowserUiFacade.createAlphaSynthWebWorker = (s) => createWebWorker(s, "alphaSynth Worker");'
        )
        expect(umd).toContain('return context.audioWorklet.addModule(settings.core.scriptFile);')
        // The default scriptFile is the running script, as Settings gives it.
        expect(umd).toContain('this.scriptFile = Environment.scriptFile;')
        // A new player only when the player mode changes...
        expect(umd).toMatch(
            /_setupOrDestroyPlayer\(\) \{[\s\S]{0,300}if \(mode !== this\._actualPlayerMode\) \{[\s\S]{0,200}case 2:\s*newPlayer = this\.uiFacade\.createWorkerPlayer\(\);/
        )
        // ...made in three places: the constructor (player on), updateSettings, a score loaded
        // (automatic mode only: the library sets the synthesizer mode, so never there first).
        expect(umd.match(/this\._setupOrDestroyPlayer\(\)/g)).toHaveLength(3)
        expect(umd).toContain(
            'if (this.settings.player.playerMode !== 0) this._setupOrDestroyPlayer();'
        )
        expect(umd).toMatch(
            /updateSettings\(\) \{[^}]*this\._renderer\.updateSettings\(this\.settings\);\s*this\._setupOrDestroyPlayer\(\);/
        )
        expect(umd).toMatch(
            /_onScoreLoaded\(score\) \{[^}]*return !this\._setupOrDestroyPlayer\(\);/
        )
        expect(umd.match(/createWorkerPlayer\(\)/g)).toHaveLength(3)
    })
})
