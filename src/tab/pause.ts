/**
 * A pause in a later pass of a repeat (#241): on a pause, alphaTab 1.9.0 goes to the start of its
 * cursor's beat, but it looks that beat up in the first pass of its bar (`getBeatStart`; guard spec
 * in `pause.spec.ts`). The next Play then went on from there, outside a loop of the second pass.
 */
import type * as AT from '@coderline/alphatab'
import { drawnTracks } from './before-play.js'

/**
 * How far (ticks) the music may be past the cursor's beat: alphaTab moves its cursor once a frame
 * (at 120 BPM this is a quarter of a second).
 */
const BEHIND = 480
/** How far (ticks) alphaTab may say it is from the start of a beat (rounding). */
export const SLACK = 2

/**
 * Where a pause belongs, when alphaTab went elsewhere (else null): the beat it went to
 * (`api.tickPosition`), the last time it plays at or before `last`, the last position of the music.
 * When that beat is not near `last`, alphaTab's cursor stood still (a hidden page, no frame since a
 * seek): the beat that played last. Inside the range: never before its start, nor at its end.
 */
export function pausedAt(api: AT.AlphaTabApi, last: number): number | null {
    try {
        const at = api.tickPosition
        const there = (tick: number) => Math.abs(tick - at) <= SLACK
        const lookup = api.tickCache!
        const tracks = drawnTracks(api)
        const beatAt = (tick: number) => {
            const found = lookup.findBeat(tracks, tick)
            if (found) return found
            // After the last beat of a bar with fewer beats than its time, or of the song: that beat.
            const bar = lookup.masterBars.findLast((b) => b.start <= tick)
            const end = bar?.lastBeat ? bar.start + bar.lastBeat.end : Infinity
            return end <= tick ? lookup.findBeat(tracks, end - 1) : null
        }
        const range = api.playbackRange
        const from = range?.startTick ?? -Infinity
        // A range set ahead of the music just before alphaTab said the pause: its start, where a Loop
        // pressed later goes.
        let tick = range ? Math.max(from, Math.min(last, range.endTick - 1)) : last
        const back = Math.max(from - 1, tick - BEHIND - 1)
        // Just before the last position, or there: alphaTab is right, whatever its lookup says.
        if (at <= tick && at > back) return null
        let to: number | null = null
        while (tick > back) {
            const found = beatAt(tick)
            // Each step goes back, whatever the lookup says: a first bar of one very short note before
            // a grace note gives its beat for the ticks before it too.
            if (!found || !(found.start <= tick)) break
            // A range that starts inside a beat: the range's start.
            const start = Math.max(found.start, from)
            to ??= start
            // Its first time, or this time (an alphaTab that stays in the pass by itself).
            if (there(lookup.getBeatStart(found.beat)) || there(found.start)) {
                to = start
                break
            }
            tick = found.start - 1
        }
        // Not a number (another alphaTab): no seek.
        return to !== null && Math.abs(to - at) > SLACK ? to : null
    } catch {
        // Another alphaTab: it plays from where it is.
        return null
    }
}
