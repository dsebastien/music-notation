/**
 * The structure of a stylesheet as CSS Syntax Level 3 reads it, for the minifier's guard
 * (`minify-css.spec.ts`): its own tokenizer and parser, written apart from scripts/minify-css.ts.
 *
 * `cssStructure(css)` gives one line per rule and per declaration, in order, with its depth: an
 * at-rule (`@name` and its prelude), a qualified rule (its prelude) or a declaration (name and
 * value). Each prelude and value is its list of tokens, each token's text as written, comments
 * out, white space as one space and none at the two ends; in a qualified rule's prelude, none next
 * to a comma or a `;`. Two stylesheets with the same lines have the same rules and declarations made of
 * the same tokens: nothing was joined, split, swallowed or dropped.
 *
 * What it does not know: which rules and declarations a browser keeps (no grammar of selectors,
 * properties or at-rules), and the white space a browser keeps as written in a value (`cssText`).
 * That is what `scripts/check-css-rules.ts` checks in Chrome.
 */

interface Token {
    type: string
    /** The token's text as written (escapes not decoded). */
    text: string
    /** The decoded name of an ident, function, at-keyword or hash. */
    name?: string
}

type Value = Token | Block
interface Block {
    type: 'block'
    open: Token
    values: Value[]
    close?: Token
}

const isDigit = (c: string | undefined): boolean => c !== undefined && c >= '0' && c <= '9'
const isHex = (c: string | undefined): boolean => c !== undefined && /^[0-9a-fA-F]$/.test(c)
const isWhite = (c: string | undefined): boolean => c === ' ' || c === '\t' || c === '\n'
const isNameStart = (c: string | undefined): boolean =>
    c !== undefined && (/^[a-zA-Z_]$/.test(c) || c.charCodeAt(0) >= 0x80)
const isName = (c: string | undefined): boolean => isNameStart(c) || isDigit(c) || c === '-'
const isEscape = (a: string | undefined, b: string | undefined): boolean => a === '\\' && b !== '\n'
const startsIdent = (a?: string, b?: string, c?: string): boolean =>
    a === '-' ? isNameStart(b) || b === '-' || isEscape(b, c) : isNameStart(a) || isEscape(a, b)
const startsNumber = (a?: string, b?: string, c?: string): boolean =>
    a === '+' || a === '-'
        ? isDigit(b) || (b === '.' && isDigit(c))
        : a === '.'
          ? isDigit(b)
          : isDigit(a)

/** The tokens of a stylesheet, comments out (CSS Syntax 3, 4.3). */
export function cssTokens(source: string): Token[] {
    // Preprocessing: CR LF, CR and FF are LF; NUL is U+FFFD.
    const css = source.replace(/\r\n?|\f/g, '\n').replace(/\0/g, '\uFFFD')
    const tokens: Token[] = []
    let i = 0
    const at = (k = 0): string | undefined => css[i + k]

    const escape = (): string => {
        // After the backslash.
        if (isHex(at())) {
            let hex = ''
            while (hex.length < 6 && isHex(at())) hex += css[i++]
            if (isWhite(at())) i++
            const code = parseInt(hex, 16)
            return code === 0 || (code >= 0xd800 && code <= 0xdfff) || code > 0x10ffff
                ? '\uFFFD'
                : String.fromCodePoint(code)
        }
        if (i >= css.length) return '\uFFFD'
        const code = css.codePointAt(i)!
        const char = String.fromCodePoint(code)
        i += char.length
        return char
    }
    const name = (): string => {
        let out = ''
        for (;;) {
            if (isName(at())) out += css[i++]
            else if (isEscape(at(), at(1))) {
                i++
                out += escape()
            } else return out
        }
    }
    const number = (): void => {
        if (at() === '+' || at() === '-') i++
        while (isDigit(at())) i++
        if (at() === '.' && isDigit(at(1))) {
            i++
            while (isDigit(at())) i++
        }
        if (
            (at() === 'e' || at() === 'E') &&
            (isDigit(at(1)) || ((at(1) === '+' || at(1) === '-') && isDigit(at(2))))
        ) {
            i += 2
            while (isDigit(at())) i++
        }
    }
    const badUrlRest = (): void => {
        while (i < css.length) {
            if (at() === ')') {
                i++
                return
            }
            if (isEscape(at(), at(1))) {
                i++
                escape()
            } else i++
        }
    }
    const url = (): string => {
        while (isWhite(at())) i++
        for (;;) {
            const c = at()
            if (c === undefined) return 'url'
            if (c === ')') {
                i++
                return 'url'
            }
            if (isWhite(c)) {
                while (isWhite(at())) i++
                if (at() === ')' || at() === undefined) {
                    if (at() === ')') i++
                    return 'url'
                }
                badUrlRest()
                return 'bad-url'
            }
            const code = c.charCodeAt(0)
            // A quote, a paren or a non-printable character (U+0000-0008, 000B, 000E-001F, 007F).
            const nonPrintable =
                code <= 8 || code === 11 || (code >= 14 && code <= 31) || code === 127
            if (c === '"' || c === "'" || c === '(' || nonPrintable) {
                badUrlRest()
                return 'bad-url'
            }
            if (c === '\\') {
                if (!isEscape(c, at(1))) {
                    badUrlRest()
                    return 'bad-url'
                }
                i++
                escape()
            } else i++
        }
    }

    while (i < css.length) {
        if (css.startsWith('/*', i)) {
            const end = css.indexOf('*/', i + 2)
            i = end < 0 ? css.length : end + 2
            continue
        }
        const start = i
        const c = css[i]!
        let type: string
        let tokenName: string | undefined
        if (isWhite(c)) {
            while (isWhite(at())) i++
            type = 'ws'
        } else if (c === '"' || c === "'") {
            i++
            type = 'string'
            for (;;) {
                const d = at()
                if (d === undefined) break
                if (d === c) {
                    i++
                    break
                }
                if (d === '\n') {
                    type = 'bad-string'
                    break
                }
                if (d === '\\') i += at(1) === undefined ? 1 : 2
                else i++
            }
        } else if (c === '#' && (isName(at(1)) || isEscape(at(1), at(2)))) {
            i++
            tokenName = name()
            type = 'hash'
        } else if (c === '@' && startsIdent(at(1), at(2), at(3))) {
            i++
            tokenName = name()
            type = 'at-keyword'
        } else if (startsNumber(c, at(1), at(2))) {
            number()
            if (startsIdent(at(), at(1), at(2))) {
                name()
                type = 'dimension'
            } else if (at() === '%') {
                i++
                type = 'percentage'
            } else type = 'number'
        } else if (c === '-' && at(1) === '-' && at(2) === '>') {
            i += 3
            type = 'cdc'
        } else if (c === '<' && css.startsWith('!--', i + 1)) {
            i += 4
            type = 'cdo'
        } else if (startsIdent(c, at(1), at(2))) {
            tokenName = name()
            if (tokenName.toLowerCase() === 'url' && at() === '(') {
                i++
                let j = i
                while (isWhite(css[j]) && isWhite(css[j + 1])) j++
                const next = isWhite(css[j]) ? css[j + 1] : css[j]
                // Before a quote, `url(` is a function; its white space is a token of its own here.
                type = next === '"' || next === "'" ? 'function' : url()
            } else if (at() === '(') {
                i++
                type = 'function'
            } else type = 'ident'
        } else {
            i++
            type = '(){}[],:;'.includes(c) ? c : 'delim'
        }
        tokens.push({
            type,
            text: css.slice(start, i),
            ...(tokenName === undefined ? {} : { name: tokenName })
        })
    }
    return tokens
}

/** The structure of a stylesheet, one line per rule and declaration (see the file's comment). */
export function cssStructure(css: string): string[] {
    const tokens = cssTokens(css)
    let i = 0
    const lines: string[] = []
    const peek = (): Token | undefined => tokens[i]

    const componentValue = (): Value => {
        const token = tokens[i++]!
        const close =
            token.type === '{'
                ? '}'
                : token.type === '['
                  ? ']'
                  : token.type === '(' || token.type === 'function'
                    ? ')'
                    : undefined
        if (close === undefined) return token
        const values: Value[] = []
        for (;;) {
            const next = peek()
            if (next === undefined) return { type: 'block', open: token, values }
            if (next.type === close) {
                i++
                return { type: 'block', open: token, values, close: next }
            }
            values.push(componentValue())
        }
    }
    const isBlock = (value: Value | undefined): value is Block => value?.type === 'block'

    /** Tokens as text: comments out, white space as one space, none at the ends. */
    const text = (values: Value[], selector = false): string => {
        const flat: Token[] = []
        const walk = (list: Value[]): void => {
            for (const value of list)
                if (isBlock(value)) {
                    flat.push(value.open)
                    walk(value.values)
                    if (value.close) flat.push(value.close)
                } else flat.push(value)
        }
        walk(values)
        const merged = flat.filter((token, k) => token.type !== 'ws' || flat[k - 1]?.type !== 'ws')
        const kept = merged.filter((token, k) => {
            if (token.type !== 'ws') return true
            const before = merged[k - 1]
            const after = merged[k + 1]
            if (before === undefined || after === undefined) return false
            // In a qualified rule's prelude, white space next to a comma means nothing, and a `;`
            // (a stray one at the top level) makes the rule invalid with or without it.
            const loose = (token: Token) => token.type === ',' || token.type === ';'
            return !(selector && (loose(before) || loose(after)))
        })
        return JSON.stringify(kept.map((token) => (token.type === 'ws' ? ' ' : token.text)))
    }

    const blockContents = (depth: number): void => {
        for (;;) {
            const token = peek()
            if (token === undefined || token.type === '}') return
            if (token.type === 'ws' || token.type === ';') i++
            else if (token.type === 'at-keyword') atRule(depth, true)
            else {
                const mark = i
                if (!declaration(depth)) {
                    i = mark
                    qualifiedRule(depth, true)
                }
            }
        }
    }
    const block = (depth: number): void => {
        i++ // {
        blockContents(depth + 1)
        if (peek()?.type === '}') i++
    }
    const atRule = (depth: number, nested: boolean): void => {
        const name = tokens[i++]!.name!
        const prelude: Value[] = []
        for (;;) {
            const token = peek()
            if (token === undefined || token.type === ';') {
                i++
                lines.push(`${depth} @${name} ${text(prelude)};`)
                return
            }
            if (token.type === '}' && nested) {
                lines.push(`${depth} @${name} ${text(prelude)};`)
                return
            }
            if (token.type === '{') {
                lines.push(`${depth} @${name} ${text(prelude)} {`)
                block(depth)
                return
            }
            if (token.type === '}') prelude.push(tokens[i++]!)
            else prelude.push(componentValue())
        }
    }
    const qualifiedRule = (depth: number, nested: boolean): void => {
        const prelude: Value[] = []
        for (;;) {
            const token = peek()
            if (token === undefined || (nested && token.type === ';')) {
                if (token) i++
                return
            }
            if (token.type === '}') {
                if (nested) return
                prelude.push(tokens[i++]!)
                continue
            }
            if (token.type === '{') {
                const [first, second] = prelude.filter((v) => v.type !== 'ws')
                if (
                    first?.type === 'ident' &&
                    first.text.startsWith('--') &&
                    second?.type === ':'
                ) {
                    if (nested) badDeclaration(nested)
                    else componentValue()
                    return
                }
                lines.push(`${depth} R ${text(prelude, true)}`)
                block(depth)
                return
            }
            prelude.push(componentValue())
        }
    }
    const badDeclaration = (nested: boolean): void => {
        for (;;) {
            const token = peek()
            if (token === undefined) return
            if (token.type === ';') {
                i++
                return
            }
            if (token.type === '}') {
                if (nested) return
                i++
                continue
            }
            componentValue()
        }
    }
    /** A declaration, or false (the input is then where the caller marked it). */
    const declaration = (depth: number): boolean => {
        const name = peek()
        if (name?.type !== 'ident') return false
        i++
        while (peek()?.type === 'ws') i++
        if (peek()?.type !== ':') return false
        i++
        const value: Value[] = []
        for (;;) {
            const token = peek()
            if (token === undefined || token.type === ';' || token.type === '}') break
            value.push(componentValue())
        }
        const custom = name.text.startsWith('--')
        const solid = value.filter((v) => v.type !== 'ws')
        if (!custom && solid.some((v) => isBlock(v) && v.open.type === '{') && solid.length > 1)
            return false
        if (peek()?.type === ';') i++
        lines.push(`${depth} D ${name.text}: ${text(value)}`)
        return true
    }

    for (;;) {
        const token = peek()
        if (token === undefined) return lines
        if (token.type === 'ws' || token.type === 'cdo' || token.type === 'cdc') i++
        else if (token.type === 'at-keyword') atRule(0, false)
        else qualifiedRule(0, false)
    }
}
