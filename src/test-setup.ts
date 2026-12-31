import { expect } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'

GlobalRegistrator.register()

/*
 * The limits of the specs that guard speed, in one place. CI runs on one slow, shared CPU: a limit in
 * milliseconds fails there on the machine, not on the code. So the specs count the work
 * (`expectWork`), with a coarse net for what no count sees (`expectCoarse`), or compare its growth
 * (`expectLinear`). A time-out is no such limit: it ends a test that waits for ever, but code that
 * never waits runs to its end first, then fails. An endless loop there hangs the whole run.
 */

/**
 * How long a test or a hook with real, heavy work may take (ms): hundreds of drawings, a chord
 * search for every key, the compression of a font. On a busy CI runner such work takes ten times
 * what it takes on a free CPU, and passes the 5 s a test gets by default. First split such a test by
 * its cases (`it.each`). A file whose tests all run without waiting starts with
 * `setDefaultTimeout(HEAVY_TIMEOUT)` (Bun keeps that default for one file, so it can't be set here
 * for all). In a file with many tests that wait, only the heavy ones get it, as third argument: each
 * of the others would wait 30 s for what never comes.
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

/**
 * Work as a count (calls, reads, `countReads`): the same number on every machine, so no slow runner
 * fails it, and twice the counted work always does. It sees nothing else: a pass that reads and
 * calls nothing counted can get far slower (`expectCoarse` is for that). `usual` is what the code
 * does today. Less than half of it fails too: the code got quicker, or the spec no longer sees it.
 */
export function expectWork(count: number, usual: number): void {
    expect(
        count,
        'less than half the usual work: if the code got quicker, write the new count as the usual one'
    ).toBeGreaterThan(usual / 2)
    expect(count, 'half as much work again as usual').toBeLessThan(usual * 1.5)
}

/** A fixed amount of plain work (maps, spreads, sorts, strings): some 80 ms on a free CPU. */
function plainWork(): number {
    let length = 0
    for (let i = 0; i < 40_000; i++) {
        const strings = new Map<number, number[]>()
        for (let s = 0; s < 6; s++) {
            const fret = (i * 7 + s * 5) % 9
            strings.set(fret, [...(strings.get(fret) ?? []), s])
        }
        length += [...strings.keys()].sort((a, b) => a - b).join(',').length
    }
    return length
}

/**
 * A coarse net beside the counts, for slow code that they don't see: the run must take less than
 * `limit` times a fixed loop of plain work timed just before, so a slow machine slows both. It sees
 * code some twenty times slower, never twice. Give it work that takes as long as the loop or twice
 * that, and a limit at least five times the highest ratio measured on a free and on a shared CPU:
 * the clock's steps and a compiler that waits for its turn move the ratio by a factor of four.
 */
export function expectCoarse(run: () => void, limit: number): void {
    plainWork()
    const loop = Math.min(workTime(plainWork), workTime(plainWork), workTime(plainWork))
    let time = workTime(run)
    // The first run within the limit settles it: the best can only be lower.
    for (let i = 0; i < 2 && time >= limit * loop; i++) time = Math.min(time, workTime(run))
    expect(time / loop, 'times as slow as plain work').toBeLessThan(limit)
}

/** The array, and how often its elements were read: the work of the code it is given to. */
export function countReads<T>(array: readonly T[]): { array: T[]; reads: () => number } {
    let reads = 0
    const counted = new Proxy([...array], {
        get(target, key, receiver) {
            if (typeof key === 'string' && /^\d+$/.test(key)) reads++
            return Reflect.get(target, key, receiver) as unknown
        }
    })
    return { array: counted, reads: () => reads }
}
