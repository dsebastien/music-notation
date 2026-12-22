/** alphaTab's sound through the room (#103): the hook, and the alphaTab fields it relies on. */
import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { outputFor } from '../playback/effects.js'
import { outputNodeOf, throughRoom } from './room.js'

const node = () => {
    const calls: string[] = []
    return {
        calls,
        connect(to: { name?: string }) {
            calls.push(`connect:${to.name ?? '?'}`)
        },
        disconnect() {
            calls.push('disconnect')
        }
    }
}

/**
 * A context with what the chain needs, enough to see where a node ends up. Its nodes are named
 * in the order they are made: the chain's entry is the first gain.
 */
function context(frozen = false) {
    let made = 0
    const links: string[] = []
    const make = (kind: string) => {
        const name = `${kind}${++made}`
        return {
            name,
            connect(to: { name?: string }) {
                links.push(`${name}>${to.name ?? '?'}`)
            },
            disconnect() {
                links.push(`${name} x`)
            },
            gain: { value: 1, setTargetAtTime() {} },
            threshold: { value: 0 },
            knee: { value: 0 },
            ratio: { value: 0 },
            attack: { value: 0 },
            release: { value: 0 },
            frequency: { value: 0 },
            Q: { value: 0 },
            type: '',
            curve: null,
            oversample: 'none',
            normalize: true,
            buffer: null
        }
    }
    // The browser's `destination` is its class's, not the object's own.
    const ctx = Object.assign(Object.create({ destination: { name: 'destination' } }) as object, {
        links,
        sampleRate: 8000,
        currentTime: 0,
        createGain: () => make('gain'),
        createConvolver: () => make('room'),
        createDynamicsCompressor: () => make('limiter'),
        createBiquadFilter: () => make('filter'),
        createWaveShaper: () => make('shaper'),
        createBuffer: (_c: number, length: number) => ({
            getChannelData: () => new Float32Array(length)
        })
    })
    // A context that takes no property of its own: the node is moved, as in the first version.
    return (frozen ? Object.freeze(ctx) : ctx) as unknown as BaseAudioContext & {
        links: string[]
    }
}

/** An alphaTab api as the hook sees it, and timers a test runs by hand. */
function setup(output: object | null) {
    let listener: ((e: { state: unknown }) => void) | null = null
    let ready: (() => void) | null = null
    const api = {
        player: output ? { output } : null,
        playerReady: { on: (f: () => void) => (ready = f) },
        playerStateChanged: { on: (f: (e: { state: unknown }) => void) => (listener = f) }
    }
    const timers: (() => void)[] = []
    const win = {
        setTimeout: (f: () => void) => timers.push(f),
        clearTimeout: () => {}
    } as unknown as Pick<Window, 'setTimeout' | 'clearTimeout' | 'closed'>
    return {
        api: api as never,
        win,
        say: (state: unknown) => listener?.({ state }),
        ready: () => ready?.(),
        run: () => timers.splice(0).forEach((f) => f())
    }
}

describe("alphaTab's output node (#103)", () => {
    it('is found by what it is, whatever alphaTab names its field', () => {
        const ctx = context()
        const worklet = node()
        const script = node()
        // The readable build, the minified build (a shortened name), the older script output.
        expect(outputNodeOf({ output: { context: ctx, _worklet: worklet } })?.node).toBe(
            worklet as never
        )
        expect(outputNodeOf({ output: { context: ctx, ip: worklet } })?.node).toBe(worklet as never)
        expect(outputNodeOf({ output: { context: ctx, _audioNode: script } })?.node).toBe(
            script as never
        )
        // Never its silent source, which also connects.
        const source = { ...node(), start() {} }
        expect(
            outputNodeOf({ output: { context: ctx, buffer: {}, source, Xq: null, ip: worklet } })
                ?.node
        ).toBe(worklet as never)
        expect(outputNodeOf({ output: { context: ctx, source } })).toBeNull()
        for (const none of [
            null,
            {},
            { output: {} },
            { output: { context: ctx } },
            { output: { _worklet: worklet } },
            { output: { context: ctx, _worklet: {} } }
        ])
            expect(outputNodeOf(none)).toBeNull()
    })

    it('goes to the chain each time alphaTab starts to play, once per node', () => {
        const worklet = node()
        const output = { context: context(true), _worklet: worklet }
        const { api, win, say, run } = setup(output)
        throughRoom(api, (state) => state === 'playing', { effects: () => null }, win)
        say('paused')
        run()
        expect(worklet.calls).toEqual([])
        say('playing')
        run()
        expect(worklet.calls).toEqual(['disconnect', 'connect:gain1'])
        // The next play makes a new node: it is taken too; the old one is left alone.
        const next = node()
        output._worklet = next
        say('playing')
        run()
        expect(next.calls).toEqual(['disconnect', 'connect:gain1'])
        expect(worklet.calls).toHaveLength(2)
    })

    it('waits for a node that alphaTab makes a little later', () => {
        const output: { context: BaseAudioContext; _worklet: ReturnType<typeof node> | null } = {
            context: context(true),
            _worklet: null
        }
        const { api, win, say } = setup(output)
        const timers: (() => void)[] = []
        const late = { ...win, setTimeout: (f: () => void) => timers.push(f) } as never
        throughRoom(api, () => true, { effects: () => null }, late)
        say('playing')
        expect(timers.length).toBeGreaterThan(3)
        timers[0]!()
        const worklet = node()
        output._worklet = worklet
        timers[1]!()
        timers[2]!()
        expect(worklet.calls).toEqual(['disconnect', 'connect:gain1'])
    })

    it("leaves alphaTab's own connection for dry, without a node, and once it is stopped", () => {
        const dry = node()
        const first = setup({ context: context(true), _worklet: dry })
        throughRoom(first.api, () => true, { effects: () => ({ dry: true }) }, first.win)
        first.say('playing')
        first.run()
        expect(dry.calls).toEqual([])
        const none = setup(null)
        throughRoom(none.api, () => true, { effects: () => null }, none.win)
        none.say('playing')
        none.run()
        const stopped = node()
        const last = setup({ context: context(true), _worklet: stopped })
        const room = throughRoom(last.api, () => true, { effects: () => null }, last.win)
        room.stop()
        last.say('playing')
        room.look()
        last.run()
        expect(stopped.calls).toEqual([])
    })

    it('looks when asked, for a play alphaTab starts without saying so', () => {
        const worklet = node()
        const { api, win, run } = setup({ context: context(true), _worklet: worklet })
        const room = throughRoom(api, () => false, { effects: () => null }, win)
        room.look()
        run()
        expect(worklet.calls).toEqual(['disconnect', 'connect:gain1'])
    })
})

describe("alphaTab's context: its destination is the chain (#103)", () => {
    const name = (n: unknown) => (n as { name: string }).name

    it('gives the chain to alphaTab before it connects its node: nothing to move', () => {
        const ctx = context()
        const worklet = node()
        const { api, win, say, run } = setup({ context: ctx, _worklet: worklet })
        throughRoom(api, () => true, { effects: () => null }, win)
        // What alphaTab does at each start: `worklet.connect(ctx.destination)`.
        expect(name(ctx.destination)).toBe('gain1')
        expect(ctx.links[ctx.links.length - 1]).toBe('shaper6>destination')
        say('playing')
        run()
        expect(worklet.calls).toEqual([])
    })

    it('says when alphaTab connects a node, with the entry it gets (#212)', () => {
        const ctx = context()
        const entries: string[] = []
        const { api, win } = setup({ context: ctx })
        throughRoom(
            api,
            () => true,
            {
                effects: () => null,
                connected: (entry) => {
                    entries.push(name(entry))
                    throw new Error('a hook that throws changes nothing')
                }
            },
            win
        )
        expect(name(ctx.destination)).toBe('gain1')
        expect(entries).toEqual(['gain1'])
    })

    it('reads the effects at each start: the speakers for dry, the chain again after', () => {
        const ctx = context()
        let dry = true
        const { api, win } = setup({ context: ctx })
        throughRoom(api, () => true, { effects: () => (dry ? { dry: true } : null) }, win)
        expect(name(ctx.destination)).toBe('destination')
        expect(ctx.links).toEqual([])
        dry = false
        expect(name(ctx.destination)).toBe('gain1')
        dry = true
        expect(name(ctx.destination)).toBe('destination')
    })

    it("puts an electric guitar's amplifier before the chain, and none for other guitars", () => {
        const ctx = context()
        let guitar: 'steel' | 'overdrive' = 'overdrive'
        const { api, win } = setup({ context: ctx })
        throughRoom(
            api,
            () => true,
            { effects: () => ({ amp: { cabinet: true } }), guitar: () => guitar },
            win
        )
        // The chain is made first (6 nodes), then the amplifier: its entry, 4 filters, a level.
        expect(name(ctx.destination)).toBe('gain7')
        expect(ctx.links[ctx.links.length - 1]).toBe('gain12>gain1')
        guitar = 'steel'
        expect(name(ctx.destination)).toBe('gain1')
    })

    it('keeps one amplifier from play to play, and lets it go when another is asked for', () => {
        const ctx = context()
        let amp: { cabinet?: boolean; drive?: number } = { cabinet: true }
        let guitar: 'steel' | 'clean' = 'clean'
        const { api, win, run } = setup({ context: ctx })
        const room = throughRoom(
            api,
            () => true,
            { effects: () => ({ amp }), guitar: () => guitar },
            win
        )
        // Three starts: the same amplifier, nothing new made or connected.
        expect(name(ctx.destination)).toBe('gain7')
        const made = ctx.links.length
        expect(name(ctx.destination)).toBe('gain7')
        expect(name(ctx.destination)).toBe('gain7')
        expect(ctx.links).toHaveLength(made)
        // Another amplifier: a new one, and the old one leaves the chain a little later.
        amp = { cabinet: true, drive: 0.5 }
        expect(name(ctx.destination)).toBe('gain13')
        expect(ctx.links).not.toContain('gain12 x')
        run()
        expect(ctx.links).toContain('gain12 x')
        // No amplifier for an acoustic guitar: the last one leaves too.
        guitar = 'steel'
        expect(name(ctx.destination)).toBe('gain1')
        run()
        const last = ctx.links.filter((l) => l.endsWith(' x'))
        expect(last).toHaveLength(2)
        // Stopped with one in use: it leaves at once.
        guitar = 'clean'
        const entry = name(ctx.destination)
        expect(entry).not.toBe('gain1')
        const before = ctx.links.length
        room.stop()
        run()
        expect(ctx.links[before]).toMatch(/^gain\d+ x$/)
        // The chain goes with it: this was the context's last player.
        expect(ctx.links.slice(before)).toHaveLength(7)
        expect(ctx.links.slice(before)).toContain('gain1 x')
    })

    it('takes the context when the player is ready, and gives it back when stopped', () => {
        const output: { context: BaseAudioContext | null } = { context: null }
        const { api, win, ready } = setup(output)
        const room = throughRoom(api, () => true, { effects: () => null }, win)
        const ctx = context()
        output.context = ctx
        expect(name(ctx.destination)).toBe('destination')
        ready()
        expect(name(ctx.destination)).toBe('gain1')
        room.stop()
        expect(name(ctx.destination)).toBe('destination')
    })

    it('moves the node of a play that began before the context was taken, and only that one', () => {
        const output: { context: BaseAudioContext | null; _worklet: ReturnType<typeof node> } = {
            context: null,
            _worklet: node()
        }
        const { api, win, say, run } = setup(output)
        throughRoom(api, () => true, { effects: () => null }, win)
        // alphaTab made its context and connected its node to the speakers, then said it plays.
        const ctx = context()
        output.context = ctx
        const first = output._worklet
        say('playing')
        run()
        expect(first.calls).toEqual(['disconnect', 'connect:gain1'])
        // The next start asks the context: its node is in the chain, nothing is moved.
        const next = node()
        output._worklet = next
        expect(name(ctx.destination)).toBe('gain1')
        say('playing')
        run()
        expect(next.calls).toEqual([])
    })

    it('leaves a node alone when alphaTab asked the context after it was taken', () => {
        const output: { context: BaseAudioContext | null; _worklet: ReturnType<typeof node> } = {
            context: null,
            _worklet: node()
        }
        const { api, win, say, run } = setup(output)
        throughRoom(api, () => true, { effects: () => null }, win)
        const ctx = context()
        output.context = ctx
        say('playing')
        // alphaTab connects its node after it said it plays (the worklet loads first).
        expect(name(ctx.destination)).toBe('gain1')
        run()
        expect(output._worklet.calls).toEqual([])
    })

    it('answers for the last player to play when two share a context', () => {
        const ctx = context()
        const one = setup({ context: ctx })
        const two = setup({ context: ctx })
        const first = throughRoom(one.api, () => true, { effects: () => ({ dry: true }) }, one.win)
        throughRoom(two.api, () => true, { effects: () => null }, two.win)
        expect(name(ctx.destination)).toBe('gain1')
        one.say('playing')
        expect(name(ctx.destination)).toBe('destination')
        two.say('playing')
        expect(name(ctx.destination)).toBe('gain1')
        // The first one stops: the context is still the second's.
        first.stop()
        expect(name(ctx.destination)).toBe('gain1')
    })
})

describe('a player that is destroyed lets go of its context', () => {
    const name = (n: unknown) => (n as { name: string }).name
    const own = (ctx: object) => Object.getOwnPropertyDescriptor(ctx, 'destination')
    /** The nodes cut so far, by name. */
    const cuts = (ctx: { links: string[] }) =>
        ctx.links.filter((l) => l.endsWith(' x')).map((l) => l.slice(0, -2))

    it('gives the context back as alphaTab made it, the room disconnected', () => {
        const ctx = context()
        const { api, win, run } = setup({ context: ctx })
        const room = throughRoom(api, () => true, { effects: () => null }, win)
        expect(name(ctx.destination)).toBe('gain1')
        expect(own(ctx)).toBeDefined()
        room.stop()
        // Not yet: alphaTab lets go of its output, which still sounds, after its destroy returned.
        expect(cuts(ctx)).toEqual([])
        run()
        expect(own(ctx)).toBeUndefined()
        expect(name(ctx.destination)).toBe('destination')
        // Every node of the chain: its entry, the level, the room, the sum, the low cut, the ceiling.
        expect(cuts(ctx).sort()).toEqual(['filter5', 'gain1', 'gain2', 'gain4', 'room3', 'shaper6'])
        // Out of the map: another play in this context gets a chain of its own.
        expect(name(outputFor(ctx))).toBe('gain7')
    })

    it('is let go once: a second stop, a play or a ready player after it change nothing', () => {
        const ctx = context()
        const { api, win, say, ready, run } = setup({ context: ctx })
        const room = throughRoom(api, () => true, { effects: () => null }, win)
        void ctx.destination
        room.stop()
        run()
        const links = ctx.links.length
        room.stop()
        ready()
        say('playing')
        room.look()
        run()
        expect(own(ctx)).toBeUndefined()
        expect(ctx.links).toHaveLength(links)
    })

    it('can be taken again by another player, with a new room', () => {
        const ctx = context()
        const one = setup({ context: ctx })
        const first = throughRoom(one.api, () => true, { effects: () => null }, one.win)
        void ctx.destination
        first.stop()
        one.run()
        const two = setup({ context: ctx })
        throughRoom(two.api, () => true, { effects: () => null }, two.win)
        expect(name(ctx.destination)).toBe('gain7')
        // The first one's late stop is not the second's.
        first.stop()
        one.run()
        expect(name(ctx.destination)).toBe('gain7')
    })

    it('stays with a player made in it before the timer of the one that stopped runs', () => {
        const ctx = context()
        const one = setup({ context: ctx })
        const first = throughRoom(one.api, () => true, { effects: () => null }, one.win)
        void ctx.destination
        first.stop()
        // Nobody answers for it now: the speakers.
        expect(name(ctx.destination)).toBe('destination')
        const two = setup({ context: ctx })
        const second = throughRoom(two.api, () => true, { effects: () => null }, two.win)
        expect(name(ctx.destination)).toBe('gain1')
        one.run()
        expect(cuts(ctx)).toEqual([])
        expect(name(ctx.destination)).toBe('gain1')
        // Two that stop together let go of it once, and not of what a third one has there since.
        const three = setup({ context: ctx })
        const third = throughRoom(three.api, () => true, { effects: () => null }, three.win)
        second.stop()
        third.stop()
        two.run()
        expect(own(ctx)).toBeUndefined()
        const four = setup({ context: ctx })
        throughRoom(four.api, () => true, { effects: () => null }, four.win)
        expect(name(ctx.destination)).toBe('gain7')
        three.run()
        expect(name(ctx.destination)).toBe('gain7')
        expect(cuts(ctx)).toHaveLength(6)
    })

    it('lets go at once in a window that is closed: its timers never run', () => {
        const ctx = context()
        const { api, win } = setup({ context: ctx })
        const room = throughRoom(api, () => true, { effects: () => null }, win)
        void ctx.destination
        Object.assign(win, { closed: true })
        room.stop()
        expect(own(ctx)).toBeUndefined()
        expect(cuts(ctx)).toHaveLength(6)
    })

    it('keeps one chain from play to play: the room still rings from the play before', () => {
        const ctx = context()
        const { api, win, say, ready, run } = setup({ context: ctx })
        const room = throughRoom(api, () => true, { effects: () => null }, win)
        const entry = ctx.destination
        const links = ctx.links.length
        for (let play = 0; play < 2; play++) {
            ready()
            say('playing')
            room.look()
            run()
            expect(ctx.destination).toBe(entry)
        }
        // Nothing disconnected, nothing connected again.
        expect(ctx.links).toHaveLength(links)
        // It counts once: one stop lets go of the context.
        room.stop()
        run()
        expect(own(ctx)).toBeUndefined()
    })

    it('leaves no timer and no amplifier behind', () => {
        const ctx = context()
        const pending = new Map<number, () => void>()
        let id = 0
        const win = {
            setTimeout: (f: () => void) => {
                pending.set(++id, f)
                return id
            },
            clearTimeout: (one: number) => pending.delete(one)
        } as never
        const output: { context: BaseAudioContext | null } = { context: null }
        const { api, say } = setup(output)
        let drive = 0.5
        const room = throughRoom(
            api,
            () => true,
            { effects: () => ({ amp: { drive } }), guitar: () => 'overdrive' },
            win
        )
        output.context = ctx
        say('playing')
        void ctx.destination
        drive = 0.8
        void ctx.destination
        // The looks for a play already begun, and the first amplifier that leaves.
        expect(pending.size).toBeGreaterThan(1)
        room.stop()
        // One timer, which runs at once: what lets go of the context.
        expect(pending.size).toBe(1)
        // Both amplifiers' last nodes: what was connected to the chain's entry. They stay until
        // alphaTab has let go of its output: cut before, they change the end of the sound.
        const outs = ctx.links.filter((l) => l.endsWith('>gain1')).map((l) => l.split('>')[0]!)
        expect(outs).toHaveLength(2)
        for (const out of outs) expect(cuts(ctx)).not.toContain(out)
        for (const [one, f] of pending) {
            pending.delete(one)
            f()
        }
        expect(pending.size).toBe(0)
        room.stop()
        expect(pending.size).toBe(0)
        for (const out of outs) expect(cuts(ctx)).toContain(out)
    })

    it('stays with the player that plays on when two share it, until the last one stops', () => {
        const ctx = context()
        const one = setup({ context: ctx })
        const two = setup({ context: ctx })
        const a = throughRoom(one.api, () => true, { effects: () => ({ dry: true }) }, one.win)
        const b = throughRoom(two.api, () => true, { effects: () => null }, two.win)
        two.say('playing')
        expect(name(ctx.destination)).toBe('gain1')
        // The other one played last, then goes: nothing of the room is touched.
        one.say('playing')
        expect(name(ctx.destination)).toBe('destination')
        a.stop()
        one.run()
        expect(cuts(ctx)).toEqual([])
        // The one that stays answers, without a play of its own first.
        expect(name(ctx.destination)).toBe('gain1')
        // A second stop of the first doesn't count for the other.
        a.stop()
        expect(name(ctx.destination)).toBe('gain1')
        b.stop()
        two.run()
        expect(own(ctx)).toBeUndefined()
        expect(cuts(ctx)).toHaveLength(6)
    })

    it('lets go of the context alphaTab left for another one', () => {
        const old = context()
        const output: { context: BaseAudioContext } = { context: old }
        const { api, win, ready } = setup(output)
        throughRoom(api, () => true, { effects: () => null }, win)
        const next = context()
        output.context = next
        ready()
        expect(own(old)).toBeUndefined()
        expect(own(next)).toBeDefined()
    })
})

describe('the alphaTab the library is built with (#103)', () => {
    it('still fits the alphaTab the library is built with, in both of its builds', () => {
        // The hook relies on how alphaTab's output is made: public `context` and `source`, and
        // one output node kept in a field and connected to the destination at each start. When
        // this fails after an alphaTab update, read its output classes again.
        const read = (file: string) =>
            readFileSync(
                new URL(`../../node_modules/@coderline/alphatab/dist/${file}`, import.meta.url),
                'utf8'
            )
        const readable = read('alphaTab.core.mjs')
        expect(readable).toContain('this._worklet = worklet;')
        expect(readable).toContain('worklet.connect(ctx.destination);')
        expect(readable).toContain('this._audioNode = ctx.createScriptProcessor(')
        expect(readable).toContain('this._audioNode.connect(ctx.destination, 0, 0);')
        expect(readable).toMatch(
            /class AlphaSynthWebAudioOutputBase \{[\s\S]{0,200}\bcontext = null;\s*buffer = null;\s*source = null;/
        )
        // The minified build shortens private names and keeps the public ones.
        const minified = read('alphaTab.core.min.mjs')
        expect(minified).not.toContain('_worklet')
        expect(minified).toContain('context=null;buffer=null;source=null;')
        expect(minified).toContain('get output()')
        // Both outputs ask their context for its destination at each start, in both builds.
        expect(minified.match(/\.connect\(\w+\.destination[,)]/g)?.length).toBeGreaterThanOrEqual(2)
    })
})
