/**
 * alphaTab's synthesizer worker from a same-origin file (#164). alphaTab's UMD build makes the
 * worker from a blob URL (`importScripts('<scriptFile>')`) and starts `new Worker(scriptFile)`
 * only when that constructor throws. A Content Security Policy without `blob:` in `worker-src`
 * doesn't make it throw: Chrome blocks the blob worker later (an `error` event), so the fallback
 * never runs and nothing plays. While `run` makes alphaTab's player, a classic worker asked for
 * from a blob URL starts from `script` instead: the same file the blob would import, on the
 * page's own origin, so `worker-src 'self'` is enough.
 */

/** Runs `run` with `win.Worker` making blob workers from `script`; as it was when undefined. */
export function withSameOriginWorker<T>(
    win: (Window & typeof globalThis) | null | undefined,
    script: string | undefined,
    run: () => T
): T {
    const Original = win?.Worker
    if (!win || !script || typeof Original !== 'function') return run()
    class SameOriginWorker extends Original {
        constructor(url: string | URL, options?: WorkerOptions) {
            const blob = String(url).startsWith('blob:') && options?.type !== 'module'
            if (blob) super(script!, options)
            else super(url, options)
        }
    }
    win.Worker = SameOriginWorker
    try {
        return run()
    } finally {
        if (win.Worker === SameOriginWorker) win.Worker = Original
    }
}
