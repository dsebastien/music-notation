/**
 * Minifies a stylesheet for the bundles (scripts/build.ts): its comments and its needless white
 * space go, nothing else changes. The browser reads the same rules: `scripts/check-css-rules.ts`
 * compares them in Chrome.
 *
 * The stylesheet is read as a list of preludes (what comes before a `{`) and declarations:
 *
 * - Between them, comments and white space go, and the last `;` of a block.
 * - A selector loses its comments; its runs of white space become one space, and the space next
 *   to `,` goes. A descendant combinator stays (`.a .b`, `.a :hover`).
 * - A declaration loses the space around its colon. A value's runs of white space become one
 *   space (`0   auto` gives `0 auto`; `calc(100% + 4px)` keeps its spaces).
 * - What a browser keeps as it was written is copied as it is, only its ends trimmed: a value with
 *   `var()`, a custom property's value (`--x: …`) and an at-rule's prelude (`@supports …`).
 * - Strings and escaped characters are copied as they are.
 */
export function minifyCss(css: string): string {
    let out = ''
    let i = 0
    while ((i = skipBlank(css, i)) < css.length) {
        const c = css[i]!
        if (c === '}') {
            if (out.endsWith(';')) out = out.slice(0, -1)
            out += '}'
            i++
            continue
        }
        if (c === ';') {
            // An empty declaration.
            if (out !== '' && !/[{;]$/.test(out)) out += ';'
            i++
            continue
        }
        const end = endOfSegment(css, i)
        const text = css.slice(i, end)
        if (css[end] === '{') out += (c === '@' ? trimBlank(text) : compact(text, true)) + '{'
        else {
            const colon = topLevelColon(text)
            if (colon < 0) out += compact(text, false)
            else {
                const name = compact(text.slice(0, colon), false)
                const value = text.slice(colon + 1)
                const kept = name.startsWith('--') || /var\(/i.test(value)
                out += `${name}:${kept ? trimBlank(value) : compact(value, false)}`
            }
            if (css[end] === ';') out += ';'
        }
        i = css[end] === '}' ? end : end + 1
    }
    return out
}

/** The index of the first character that is neither white space nor in a comment. */
function skipBlank(css: string, from: number): number {
    let i = from
    for (;;) {
        if (i < css.length && /\s/.test(css[i]!)) i++
        else if (css.startsWith('/*', i)) {
            const end = css.indexOf('*/', i + 2)
            i = end < 0 ? css.length : end + 2
        } else return i
    }
}

/** The text without the white space and the comments at its two ends. */
function trimBlank(text: string): string {
    let end = text.length
    for (;;) {
        const trimmed = text.slice(0, end).trimEnd()
        if (trimmed.endsWith('*/')) {
            const start = trimmed.lastIndexOf('/*')
            if (start < 0) break
            end = start
        } else {
            end = trimmed.length
            break
        }
    }
    return text.slice(skipBlank(text, 0), end)
}

/** The end of a string token that starts at `from` (its closing quote's index plus one). */
function endOfString(css: string, from: number): number {
    const quote = css[from]
    let j = from + 1
    while (j < css.length && css[j] !== quote) j += css[j] === '\\' ? 2 : 1
    return j + 1
}

/**
 * Where the prelude or declaration starting at `from` ends: the index of its `{`, `;` or `}` at
 * paren depth 0, or the stylesheet's length.
 */
function endOfSegment(css: string, from: number): number {
    let depth = 0
    let i = from
    while (i < css.length) {
        const c = css[i]!
        if (css.startsWith('/*', i)) {
            const end = css.indexOf('*/', i + 2)
            i = end < 0 ? css.length : end + 2
            continue
        }
        if (c === '"' || c === "'") {
            i = endOfString(css, i)
            continue
        }
        if (c === '\\') i++
        else if (c === '(') depth++
        else if (c === ')') depth--
        else if (depth === 0 && (c === '{' || c === ';' || c === '}')) return i
        i++
    }
    return css.length
}

/** The index of a declaration's colon (outside strings, comments and parens), or -1. */
function topLevelColon(text: string): number {
    let depth = 0
    let i = 0
    while (i < text.length) {
        const c = text[i]!
        if (text.startsWith('/*', i)) {
            const end = text.indexOf('*/', i + 2)
            i = end < 0 ? text.length : end + 2
            continue
        }
        if (c === '"' || c === "'") {
            i = endOfString(text, i)
            continue
        }
        if (c === '\\') i++
        else if (c === '(') depth++
        else if (c === ')') depth--
        else if (depth === 0 && c === ':') return i
        i++
    }
    return -1
}

/**
 * The text without its comments, each run of white space one space, its ends trimmed; in a
 * selector, without the space next to its commas.
 */
function compact(text: string, selector: boolean): string {
    let out = ''
    let space = false
    let i = 0
    while (i < text.length) {
        const c = text[i]!
        if (text.startsWith('/*', i)) {
            const end = text.indexOf('*/', i + 2)
            i = end < 0 ? text.length : end + 2
            continue
        }
        if (/\s/.test(c)) {
            space = true
            i++
            continue
        }
        const tight = selector && (c === ',' || out.endsWith(','))
        if (space && out !== '' && !tight) out += ' '
        space = false
        const next = c === '"' || c === "'" ? endOfString(text, i) : c === '\\' ? i + 2 : i + 1
        out += text.slice(i, next)
        i = next
    }
    return out
}
