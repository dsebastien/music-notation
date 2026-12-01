/**
 * alphaTab's synthesizer worker (#164). alphaTab's UMD build (the classic script the tab bundle
 * loads) makes the worker from a blob URL (`importScripts('<scriptFile>')`) and starts
 * `new Worker(scriptFile)` only when that constructor throws. A Content Security Policy without
 * `blob:` in `worker-src` doesn't make it throw: Chrome blocks the blob worker later (an `error`
 * event), so the fallback never runs and nothing plays.
 *
 * While alphaTab makes its player (`run`), `withAlphaTabWorker`:
 * - with `sameOrigin`, starts a classic blob worker from the file the blob would import (alphaTab's
 *   own `scriptFile`, so the worker runs the same alphaTab as the page), when that file is on the
 *   document's own origin: `worker-src 'self'` is then enough;
 * - reports an `error` event of a worker made then (`onError`), so Play can say it can't play.
 * alphaTab's ES module builds make their workers otherwise and are not affected.
 */

export interface AlphaTabWorkerWatch {
    /** Start a classic blob worker from `scriptFile` when it is on the document's origin. */
    sameOrigin?: boolean
    /** The URL alphaTab's blob imports: its `settings.core.scriptFile`. */
    scriptFile?: string | null
    /** Called once when a worker made during the call fails (an `error` event). */
    onError?: () => void
}

/** True when `url` (read against the window's address) is on the window's own origin. */
export function onOwnOrigin(win: Window, url: string): boolean {
    try {
        const origin = win.location.origin
        return origin !== 'null' && new URL(url, win.location.href).origin === origin
    } catch {
        return false
    }
}

/** Runs `run` with `win.Worker` watched as `watch` says; as it was after, even after a throw. */
export function withAlphaTabWorker<T>(
    win: (Window & typeof globalThis) | null | undefined,
    watch: AlphaTabWorkerWatch,
    run: () => T
): T {
    const Original = win?.Worker
    if (!win || typeof Original !== 'function') return run()
    const file =
        watch.sameOrigin && watch.scriptFile && onOwnOrigin(win, watch.scriptFile)
            ? watch.scriptFile
            : undefined
    if (!file && !watch.onError) return run()
    const onError = watch.onError
    class AlphaTabWorker extends Original {
        constructor(url: string | URL, options?: WorkerOptions) {
            const blob = String(url).startsWith('blob:') && options?.type !== 'module'
            super(blob && file ? file : url, options)
            if (onError) this.addEventListener('error', () => onError(), { once: true })
        }
    }
    win.Worker = AlphaTabWorker
    try {
        return run()
    } finally {
        if (win.Worker === AlphaTabWorker) win.Worker = Original
    }
}
