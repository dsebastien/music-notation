/**
 * Minifies a stylesheet for the bundles (scripts/build.ts): its comments and its needless white
 * space go, nothing else changes. The browser reads the same rules: `minify-css.spec.ts` checks
 * the tokens and the rules without a browser (scripts/css-structure.ts), and
 * `scripts/check-css-rules.ts` compares the rules in Chrome.
 *
 * The text is read as units that are copied whole: white space, a comment, a string, an unquoted
 * `url(…)`, a name (letters, digits, `-`, `_`, non-ASCII characters and escapes: up to six hex
 * digits and the one white space after them) or one other character. White space is CSS white
 * space only (space, tab, line breaks, form feed; not U+00A0). Then the stylesheet is a list of
 * preludes (what comes before a `{`) and declarations:
 *
 * - Between them, comments and white space go, and the `;` before a `}`. A stray `;` goes in a
 *   style rule's block; at the top level and in an at-rule's block it stays, because there it
 *   starts the next rule's prelude.
 * - Every comment goes, `/*! … *\/` ones too. A comment that alone separates two units becomes an
 *   empty comment (`1px/* x *\/2px` gives `1px/**\/2px`: two numbers, not `1px2px`), unless a `,`,
 *   `:`, `;`, `=`, a bracket or a string stands on one side.
 * - A selector's runs of white space become one space, and the space next to a `,` goes. A
 *   descendant combinator stays (`.a .b`, `.a :hover`).
 * - A declaration loses the space around its colon. A value's runs of white space become one
 *   space (`0   auto` gives `0 auto`; `calc(100% + 4px)` keeps its spaces).
 * - What a browser keeps as it was written is copied as it is, only its ends trimmed: a value with
 *   `var()`, `env()`, `attr()`, `if()`, `inherit()` or a `--name()` function, a custom property's
 *   value (`--x: …`, a `{…}` in it included) and an at-rule's prelude (`@supports …`).
 *
 * It throws, with the line and column, on what it cannot copy safely: a line break in a string
 * (the browser ends the string there) and a backslash before a line break outside a string. The
 * build then fails: write the stylesheet another way.
 */
export function minifyCss(css: string, name = 'the stylesheet'): string {
    const units = unitsOf(css, name)
    let out = ''
    /** The open blocks: true for a style rule's, false for an at-rule's. */
    const blocks: boolean[] = []
    /** A declaration's `;`, written before what comes next in the block, never before `}`. */
    let owed = false
    let afterBlock = false
    let i = 0
    while ((i = skipBlank(units, i)) < units.length) {
        const unit = units[i]!
        if (isChar(unit, '}')) {
            blocks.pop()
            owed = false
            out += '}'
            afterBlock = true
            i++
            continue
        }
        if (isChar(unit, ';')) {
            // A stray `;`: in a style rule's block the browser skips it (after a nested rule, it
            // is kept: there it ends what the browser first reads as a declaration).
            if (blocks.at(-1) !== true || afterBlock) {
                if (owed) out += ';'
                out += ';'
                owed = false
            }
            afterBlock = false
            i++
            continue
        }
        if (owed) out += ';'
        owed = false
        afterBlock = false
        const end = endOfSegment(units, i)
        const segment = units.slice(i, end)
        const atRule = isChar(unit, '@')
        const closing = units[end]
        if (closing !== undefined && isChar(closing, '{')) {
            out += (atRule ? verbatim(segment) : compact(segment, true)) + '{'
            blocks.push(!atRule)
            i = end + 1
            continue
        }
        const colon = atRule ? -1 : topLevelColon(segment)
        if (atRule) out += verbatim(segment)
        else if (colon < 0) out += compact(segment, false)
        else {
            const property = compact(segment.slice(0, colon), false)
            const value = segment.slice(colon + 1)
            const kept = property.startsWith('--') || KEPT.test(textOf(value))
            out += `${property}:${kept ? verbatim(value) : compact(value, false)}`
        }
        if (closing !== undefined && isChar(closing, ';')) {
            // At the top level, a `;` is written at once: nothing there drops it.
            if (blocks.length) owed = true
            else out += ';'
            i = end + 1
        } else i = end
    }
    return out
}

/** Values that Chrome keeps as written (functions substituted when the style is computed). */
const KEPT = /(?:var|env|attr|if|inherit|--[\w-]*)\(/i

type Kind = 'space' | 'comment' | 'string' | 'url' | 'name' | 'char'
interface Unit {
    kind: Kind
    text: string
}

const isWhite = (c: string | undefined): boolean =>
    c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f'
const isLineBreak = (c: string | undefined): boolean => c === '\n' || c === '\r' || c === '\f'
const isHex = (c: string | undefined): boolean => c !== undefined && /^[0-9a-fA-F]$/.test(c)
const isNameChar = (c: string | undefined): boolean =>
    c !== undefined && (/^[\w-]$/.test(c) || c.charCodeAt(0) >= 0x80)
/** A backslash that starts an escape: not before a line break. */
const isEscape = (css: string, i: number): boolean => css[i] === '\\' && !isLineBreak(css[i + 1])
const isChar = (unit: Unit, char: string): boolean => unit.kind === 'char' && unit.text === char
const textOf = (units: Unit[]): string => units.map((unit) => unit.text).join('')

/** The stylesheet as units, in order; their texts joined give it back. */
function unitsOf(css: string, name: string): Unit[] {
    const units: Unit[] = []
    let i = 0
    while (i < css.length) {
        const start = i
        const c = css[i]!
        let kind: Kind
        if (isWhite(c)) {
            while (isWhite(css[i])) i++
            kind = 'space'
        } else if (css.startsWith('/*', i)) {
            const end = css.indexOf('*/', i + 2)
            i = end < 0 ? css.length : end + 2
            kind = 'comment'
        } else if (c === '"' || c === "'") {
            i = endOfString(css, i, name)
            kind = 'string'
        } else if (isNameChar(c) || isEscape(css, i)) {
            i = endOfName(css, i)
            const previous = units.at(-1)
            const url =
                css[i] === '(' &&
                /^url$/i.test(decodedName(css.slice(start, i))) &&
                !(previous && (isChar(previous, '@') || isChar(previous, '#')))
            const end = url ? endOfUrl(css, i + 1) : -1
            if (end < 0) kind = 'name'
            else {
                i = end
                kind = 'url'
            }
        } else if (c === '\\') throw refusal(css, i, name, 'a backslash before a line break')
        else {
            i += String.fromCodePoint(css.codePointAt(i)!).length
            kind = 'char'
        }
        units.push({ kind, text: css.slice(start, i) })
    }
    return units
}

/** Where a string that starts at `from` ends (after its closing quote, or the text's end). */
function endOfString(css: string, from: number, name: string): number {
    const quote = css[from]
    let j = from + 1
    while (j < css.length && css[j] !== quote) {
        if (isLineBreak(css[j])) throw refusal(css, j, name, 'a line break in a string')
        // An escape, or an escaped line break (CR LF as one).
        j += css[j] === '\\' ? (css[j + 1] === '\r' && css[j + 2] === '\n' ? 3 : 2) : 1
    }
    return Math.min(j + 1, css.length)
}

/** Where an escape that starts at `from` (its backslash) ends. */
function endOfEscape(css: string, from: number): number {
    let j = from + 1
    if (j >= css.length) return j
    if (!isHex(css[j])) return j + String.fromCodePoint(css.codePointAt(j)!).length
    while (j < from + 7 && isHex(css[j])) j++
    if (css[j] === '\r' && css[j + 1] === '\n') return j + 2
    return isWhite(css[j]) ? j + 1 : j
}

/** Where a name (name characters and escapes) that starts at `from` ends. */
function endOfName(css: string, from: number): number {
    let j = from
    while (j < css.length)
        if (isNameChar(css[j])) j++
        else if (isEscape(css, j)) j = endOfEscape(css, j)
        else break
    return j
}

/** A name with its escapes read: `\75 rl` is `url`. */
function decodedName(text: string): string {
    return text.replace(/\\([0-9a-fA-F]{1,6})(?:\r\n|[ \t\n\r\f])?|\\([\s\S])/g, (_, hex, char) =>
        hex === undefined
            ? (char as string)
            : String.fromCodePoint(Math.min(parseInt(hex as string, 16), 0x10ffff))
    )
}

/**
 * Where an unquoted `url(…)` ends, given the index after its `(`: after its `)` (an escaped one
 * does not count), or the text's end. -1 when the url is quoted: `url(` is then a function.
 */
function endOfUrl(css: string, from: number): number {
    let j = from
    while (isWhite(css[j])) j++
    if (css[j] === '"' || css[j] === "'") return -1
    while (j < css.length && css[j] !== ')') j = isEscape(css, j) ? endOfEscape(css, j) : j + 1
    return Math.min(j + 1, css.length)
}

function refusal(css: string, at: number, name: string, what: string): Error {
    const before = css.slice(0, at)
    const line = before.split(/\r\n|[\n\r\f]/).length
    const column =
        at - Math.max(before.lastIndexOf('\n'), before.lastIndexOf('\r'), before.lastIndexOf('\f'))
    const around = JSON.stringify(css.slice(Math.max(0, at - 30), at + 30))
    return new Error(
        `${name}: ${what} at line ${line}, column ${column} (${around}); minifyCss (scripts/minify-css.ts) cannot copy it safely: write it another way`
    )
}

/** The index of the first unit that is neither white space nor a comment. */
function skipBlank(units: Unit[], from: number): number {
    let i = from
    while (i < units.length && (units[i]!.kind === 'space' || units[i]!.kind === 'comment')) i++
    return i
}

/**
 * Where the prelude or declaration starting at `from` ends: the index of its `{`, `;` or `}` out
 * of brackets, or the number of units. A custom property's value takes a `{…}` in it whole.
 */
function endOfSegment(units: Unit[], from: number): number {
    const closers: string[] = []
    const first = units[from]!
    const colonAt = skipBlank(units, from + 1)
    const custom =
        first.kind === 'name' &&
        first.text.startsWith('--') &&
        colonAt < units.length &&
        isChar(units[colonAt]!, ':')
    for (let i = from; i < units.length; i++) {
        const unit = units[i]!
        if (unit.kind !== 'char') continue
        const c = unit.text
        if (c === '(') closers.push(')')
        else if (c === '[') closers.push(']')
        else if (closers.length) {
            if (c === '{') closers.push('}')
            else if (c === closers.at(-1)) closers.pop()
        } else if (c === '{') {
            if (custom && i > colonAt) closers.push('}')
            else return i
        } else if (c === ';' || c === '}') return i
    }
    return units.length
}

/** The index of a declaration's colon (out of brackets), or -1. */
function topLevelColon(units: Unit[]): number {
    let depth = 0
    for (let i = 0; i < units.length; i++) {
        const unit = units[i]!
        if (unit.kind !== 'char') continue
        if (unit.text === '(' || unit.text === '[') depth++
        else if (unit.text === ')' || unit.text === ']') depth--
        else if (depth === 0 && unit.text === ':') return i
    }
    return -1
}

/** The units as written, without the white space and the comments at their two ends. */
function verbatim(units: Unit[]): string {
    let start = 0
    let end = units.length
    while (start < end && isBlank(units[start]!)) start++
    while (end > start && isBlank(units[end - 1]!)) end--
    return textOf(units.slice(start, end))
}

const isBlank = (unit: Unit): boolean => unit.kind === 'space' || unit.kind === 'comment'

/** Next to these characters (before, after), a removed comment cannot join two units. */
const APART_AFTER = new Set([',', ':', ';', '=', '(', ')', '[', ']', '{', '}'])
const APART_BEFORE = new Set([',', ':', ';', '=', ')', '[', ']', '{', '}'])
const apart = (before: Unit, after: Unit): boolean =>
    before.kind === 'string' ||
    before.kind === 'url' ||
    (before.kind === 'char' && APART_AFTER.has(before.text)) ||
    after.kind === 'string' ||
    (after.kind === 'char' && APART_BEFORE.has(after.text))

/**
 * The units without their comments, each run of white space one space, the two ends trimmed; in a
 * selector, without the space next to its commas.
 */
function compact(units: Unit[], selector: boolean): string {
    let out = ''
    let space = false
    let comment = false
    let last: Unit | undefined
    for (const unit of units) {
        if (unit.kind === 'space') space = true
        else if (unit.kind === 'comment') comment = true
        else {
            if (last && space) {
                if (!(selector && (isChar(unit, ',') || isChar(last, ',')))) out += ' '
            } else if (last && comment && !apart(last, unit)) out += '/**/'
            out += unit.text
            last = unit
            space = false
            comment = false
        }
    }
    return out
}
