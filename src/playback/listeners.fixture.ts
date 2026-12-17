/**
 * Watches the listeners added to and removed from a document and its window, for the specs that
 * check what a part leaves listening: `now()` lists the ones still there ("document pointerdown
 * capture", "window resize"), `stop()` stops watching.
 */
export function listeners(doc: Document): { now(): string[]; stop(): void } {
    const live: { name: string; fn: unknown }[] = []
    const targets: [string, EventTarget][] = [['document', doc]]
    if (doc.defaultView) targets.push(['window', doc.defaultView])
    const capture = (options?: boolean | EventListenerOptions) =>
        (typeof options === 'boolean' ? options : options?.capture) ? ' capture' : ''
    const restore = targets.map(([name, target]) => {
        const own = Object.hasOwn(target, 'addEventListener')
        const add = target.addEventListener.bind(target)
        const remove = target.removeEventListener.bind(target)
        target.addEventListener = function (
            type: string,
            fn: EventListenerOrEventListenerObject | null,
            options?: boolean | AddEventListenerOptions
        ) {
            const id = `${name} ${type}${capture(options)}`
            if (!live.some((l) => l.name === id && l.fn === fn)) live.push({ name: id, fn })
            add(type, fn, options)
        }
        target.removeEventListener = function (
            type: string,
            fn: EventListenerOrEventListenerObject | null,
            options?: boolean | EventListenerOptions
        ) {
            const id = `${name} ${type}${capture(options)}`
            const at = live.findIndex((l) => l.name === id && l.fn === fn)
            if (at >= 0) live.splice(at, 1)
            remove(type, fn, options)
        }
        return () => {
            if (own) {
                target.addEventListener = add
                target.removeEventListener = remove
                return
            }
            // The prototype's methods: taking the patches away gives them back.
            delete (target as Partial<EventTarget>).addEventListener
            delete (target as Partial<EventTarget>).removeEventListener
        }
    })
    return {
        now: () => live.map((l) => l.name),
        stop: () => {
            for (const undo of restore) undo()
        }
    }
}
