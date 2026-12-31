import { expect } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'

GlobalRegistrator.register()

/**
 * How long a test or a hook with real, heavy work may take (ms): hundreds of drawings, a chord
 * search for every key, the compression of a font. On a busy CI runner such work takes ten times
 * what it takes on a free CPU, and passes the 5 s a test gets by default. A spec file with such
 * tests starts with `setDefaultTimeout(HEAVY_TIMEOUT)` (Bun keeps that default for one file, so it
 * can't be set here for all).
 */
export const HEAVY_TIMEOUT = 30_000

/**
 * How long a growth check may take (ms): it runs its work up to seven times, some at four times the
 * size.
 */
export const LINEAR_TIMEOUT = HEAVY_TIMEOUT

/** The steps of a process's CPU clock (ms): 1/64 s on Windows, far less elsewhere. */
const CPU_CLOCK_STEP = 16

/**
 * The time of a run (ms) without the time other processes had the CPU: on a shared CPU a run of 60
 * ms may wait 200 ms for its turns, and the wait is not work.
 */
function workTime(run: () => void): number {
    const cpu = process.cpuUsage()
    const start = performance.now()
    run()
    const wall = performance.now() - start
    const { user, system } = process.cpuUsage(cpu)
    return Math.min(wall, (user + system) / 1000 + CPU_CLOCK_STEP)
}

/**
 * Linear time, measured as growth so a slow CI runner doesn't fail it: the work at four times the
 * size must take less than eight times as long (linear is about 4x, quadratic 16x), plus 50 ms of
 * timer noise. A first run at size 1 warms the code up. Choose a size 1 at which the slow code
 * this guards against would take 100 ms or more: below, the timer noise hides it.
 */
export function expectLinear(run: (scale: number) => void): void {
    const time = (k: number) => workTime(() => run(k))
    // The best of three runs at each size: a garbage collection or a busy CI runner slows one run,
    // rarely all three.
    time(1)
    const limit = 8 * Math.min(time(1), time(1), time(1)) + 50
    let four = time(4)
    // The first run within the limit settles it: the best can only be lower.
    for (let i = 0; i < 2 && four >= limit; i++) four = Math.min(four, time(4))
    expect(four).toBeLessThan(limit)
}
