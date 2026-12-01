import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { withSameOriginWorker } from './worker.js'

const SCRIPT = 'https://example.com/assets/alphatab/alphaTab.min.js'

/** A window whose Worker records the URL and options each worker starts from. */
function fakeWindow() {
    const made: { url: string; options: WorkerOptions | undefined }[] = []
    class FakeWorker {
        constructor(url: string | URL, options?: WorkerOptions) {
            made.push({ url: String(url), options })
        }
    }
    const win = { Worker: FakeWorker } as unknown as Window & typeof globalThis
    return { win, made, FakeWorker }
}

describe("alphaTab's synthesizer worker from a same-origin file (#164)", () => {
    it('starts a classic blob worker from the script while alphaTab makes its player', () => {
        const { win, made, FakeWorker } = fakeWindow()
        const worker = withSameOriginWorker(win, SCRIPT, () => new win.Worker('blob:x/1'))
        expect(made).toEqual([{ url: SCRIPT, options: undefined }])
        expect(worker).toBeInstanceOf(FakeWorker)
        expect(win.Worker).toBe(FakeWorker as unknown as typeof Worker)
    })

    it('leaves other workers as they are asked for', () => {
        const { win, made } = fakeWindow()
        withSameOriginWorker(win, SCRIPT, () => {
            new win.Worker('https://example.com/other.js')
            new win.Worker('blob:x/2', { type: 'module' })
            new win.Worker(new URL('https://example.com/third.js'), { name: 'n' })
        })
        expect(made).toEqual([
            { url: 'https://example.com/other.js', options: undefined },
            { url: 'blob:x/2', options: { type: 'module' } },
            { url: 'https://example.com/third.js', options: { name: 'n' } }
        ])
    })

    it('changes nothing without a script', () => {
        const { win, made, FakeWorker } = fakeWindow()
        withSameOriginWorker(win, undefined, () => {
            expect(win.Worker).toBe(FakeWorker as unknown as typeof Worker)
            new win.Worker('blob:x/3')
        })
        expect(made).toEqual([{ url: 'blob:x/3', options: undefined }])
        expect(withSameOriginWorker(null, SCRIPT, () => 7)).toBe(7)
    })

    it('puts the Worker back after a throw', () => {
        const { win, FakeWorker } = fakeWindow()
        expect(() =>
            withSameOriginWorker(win, SCRIPT, () => {
                throw new Error('boom')
            })
        ).toThrow('boom')
        expect(win.Worker).toBe(FakeWorker as unknown as typeof Worker)
    })

    it("still fits alphaTab's UMD build: a blob worker first, the file only when that throws", () => {
        // A policy without blob: in worker-src blocks the blob worker later (Chrome fires an error
        // event, the constructor doesn't throw), so alphaTab's fallback never runs. When this
        // fails after an alphaTab update, read how its UMD build makes its workers again.
        const umd = readFileSync(
            new URL('../../node_modules/@coderline/alphatab/dist/alphaTab.js', import.meta.url),
            'utf8'
        )
        expect(umd).toMatch(
            /const script = `importScripts\('\$\{settings\.core\.scriptFile\}'\)`;\s*const blob = new Blob\(\[script\], \{ type: "application\/javascript" \}\);\s*return new Worker\(URL\.createObjectURL\(blob\)\);\s*\} catch \{[^}]*return new Worker\(settings\.core\.scriptFile\);/
        )
        expect(umd).toContain(
            'BrowserUiFacade.createAlphaSynthWebWorker = (s) => createWebWorker(s, "alphaSynth Worker");'
        )
        expect(umd).toContain('return context.audioWorklet.addModule(settings.core.scriptFile);')
    })
})
