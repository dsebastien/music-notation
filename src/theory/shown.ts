/**
 * The naming of the drawing in progress (#12): what `shown` gives a renderer's texts. `withNaming`
 * (naming.ts) draws with the library's full reading of texts (chords and notes in sentences,
 * which reads chord symbols with tonal); a drawing that shows note names only (a tab's neck, #100)
 * passes its own, lighter, way here. Apart from naming.ts, so the renderers don't bring the chord
 * reading (and tonal) into a bundle that never asks for it (the tab bundle).
 */

/** How the drawing in progress shows a text; null: as written (letters). */
let convert: ((text: string) => string) | null = null
let verbatim: readonly string[] = []

/**
 * Draws with `how` showing its texts (null: as written). `titles` written by hand are never
 * rewritten (nor a name that starts with one). As before after, even on a throw.
 */
export function drawShown<T>(
    how: ((text: string) => string) | null,
    draw: () => T,
    titles: readonly string[] = []
): T {
    const before = [convert, verbatim] as const
    convert = how
    verbatim = titles.filter(Boolean)
    try {
        return draw()
    } finally {
        ;[convert, verbatim] = before
    }
}

/**
 * A text as the drawing in progress shows it (letters outside `withNaming`). A title written by
 * hand, or the start of a name that is one, stays as written.
 */
export function shown(text: string): string {
    if (!convert || !text) return text
    for (const title of verbatim) {
        if (text === title) return text
        if (text.startsWith(`${title},`)) return title + convert(text.slice(title.length))
    }
    return convert(text)
}
