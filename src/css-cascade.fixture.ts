/**
 * The cascade a stylesheet gives one element of a page, for the specs that must see every rule
 * that reaches it, not one selector's own declarations: a rule in an at-rule, a later rule or an
 * `!important` one that takes a value away is seen here.
 *
 * What it does: the style rules of the sheet (nested at-rules too), the at-rules that hold in the
 * case given (`when` lists their heads as the sheet writes them, `@media (pointer: coarse)`,
 * `@container mn-tab (max-width: 520px)`; `@supports` always holds, `@keyframes` never; `atRules`
 * gives every head, for a spec that must know them all), the selectors the element matches (its
 * states named in `states`: `focus-visible`, `focus`, `hover`, `active`; `hover` and `active` on
 * its ancestors too, `focus-within` on it and its ancestors with `focus`), then the winner of each
 * property by importance, specificity and order, the shorthands `all` and `outline` written out.
 *
 * What it does not: layers, `:host`, inline styles, inheritance, the forced colors' own colors.
 */

type Rule = { media: string[]; selectors: string[]; body: string; order: number }

const STATES = ['focus-visible', 'focus-within', 'focus', 'hover', 'active'] as const
type State = (typeof STATES)[number]

/** Splits on `sep` outside parentheses and brackets. */
function split(text: string, sep: string): string[] {
    const parts: string[] = []
    let depth = 0
    let start = 0
    for (let i = 0; i < text.length; i++) {
        const c = text[i]
        if (c === '(' || c === '[') depth++
        else if (c === ')' || c === ']') depth--
        else if (c === sep && depth === 0) {
            parts.push(text.slice(start, i))
            start = i + 1
        }
    }
    parts.push(text.slice(start))
    return parts.map((p) => p.trim()).filter(Boolean)
}

/** The style rules in order, each with its at-rules, outermost first. */
function rulesOf(css: string): Rule[] {
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, '')
    const rules: Rule[] = []
    const within: string[] = []
    let start = 0
    for (let i = 0; i < clean.length; i++) {
        const c = clean[i]
        if (c === '{') {
            const head = clean.slice(start, i).trim()
            if (head.startsWith('@')) {
                within.push(head)
                start = i + 1
                continue
            }
            const end = clean.indexOf('}', i)
            rules.push({
                media: [...within],
                selectors: split(head, ','),
                body: clean.slice(i + 1, end),
                order: rules.length
            })
            i = end
            start = end + 1
        } else if (c === '}') {
            within.pop()
            start = i + 1
        }
    }
    return rules
}

/** Whether an at-rule holds: its head, as the sheet writes it, is one of `when`. */
function holds(head: string, when: readonly string[]): boolean {
    return (
        head.startsWith('@supports') || (/^@(media|container)\s/.test(head) && when.includes(head))
    )
}

/**
 * Every `@media` and `@container` head of `css`, once each, as the sheet writes it: the cases a
 * spec must know, so that a rule under a new condition can't go unseen.
 */
export function atRules(css: string): string[] {
    const heads = rulesOf(css).flatMap((rule) => rule.media)
    return [...new Set(heads.filter((head) => /^@(media|container)\s/.test(head)))]
}

/** Specificity as one number (ids, classes, types: 1,000,000 / 1,000 / 1). */
function specificity(selector: string): number {
    let total = 0
    let rest = selector
    // Functional pseudo-classes: :where counts 0, the others the most specific argument.
    rest = rest.replace(/:(where|is|not|has)\(((?:[^()]|\([^()]*\))*)\)/g, (_, name, args) => {
        if (name !== 'where')
            total += Math.max(0, ...split(String(args), ',').map((a) => specificity(a)))
        return ' '
    })
    rest = rest.replace(/\[[^\]]*\]/g, () => ((total += 1000), ' '))
    rest = rest.replace(/::[\w-]+/g, () => ((total += 1), ' '))
    rest = rest.replace(/:[\w-]+/g, () => ((total += 1000), ' '))
    rest = rest.replace(/#[\w-]+/g, () => ((total += 1_000_000), ' '))
    rest = rest.replace(/\.[\w-]+/g, () => ((total += 1000), ' '))
    for (const word of rest.split(/[\s>+~*]+/)) if (/^[a-z][\w-]*$/i.test(word)) total += 1
    return total
}

/** The states as attributes (same specificity), so that `matches` can test them. */
const marked = (selector: string) =>
    STATES.reduce((s, state) => s.replaceAll(`:${state}`, `[data-cascade-${state}]`), selector)

/** The longhands a declaration sets, and their values. */
function longhands(property: string, value: string): [string, string][] {
    if (property === 'all') return OUTLINE.map((p) => [p, value])
    if (property !== 'outline') return [[property, value]]
    if (['none', 'unset', 'initial', 'inherit', 'revert'].includes(value))
        return value === 'none'
            ? [
                  ['outline-style', 'none'],
                  ['outline-width', 'medium'],
                  ['outline-color', 'auto']
              ]
            : OUTLINE.filter((p) => p !== 'outline-offset').map((p) => [p, value])
    const out: Record<string, string> = {
        'outline-style': 'none',
        'outline-width': 'medium',
        'outline-color': 'auto'
    }
    const colors: string[] = []
    for (const token of split(value, ' ')) {
        if (STYLE_WORDS.includes(token)) out['outline-style'] = token
        else if (/^(thin|medium|thick|-?[\d.]+(px|em|rem)?)$/.test(token))
            out['outline-width'] = token
        else colors.push(token)
    }
    if (colors.length) out['outline-color'] = colors.join(' ')
    return Object.entries(out)
}

const OUTLINE = ['outline-color', 'outline-style', 'outline-width', 'outline-offset']
const STYLE_WORDS = [
    'none',
    'auto',
    'solid',
    'dashed',
    'dotted',
    'double',
    'groove',
    'ridge',
    'inset',
    'outset'
]

/** A rule that sets the winning value: where it is, for a message. */
export type Winner = { value: string; selector: string; media: string[]; important: boolean }

/**
 * The values `css` gives `element` for `properties` (longhands; `outline-*` written out of the
 * shorthands), in the case `when` (the at-rule conditions that hold) with the element's `states`.
 * A property no rule sets is absent.
 */
export function cascade(
    css: string,
    element: Element,
    properties: readonly string[],
    when: readonly string[] = [],
    states: readonly State[] = []
): Record<string, Winner> {
    const marks: [Element, string][] = []
    const mark = (el: Element, state: string) => {
        el.setAttribute(`data-cascade-${state}`, '')
        marks.push([el, state])
    }
    // As a browser does: an element hovered or pressed makes its ancestors so too.
    for (let el: Element | null = element; el; el = el.parentElement) {
        for (const state of states)
            if (el === element || state === 'hover' || state === 'active') mark(el, state)
        if (states.includes('focus')) mark(el, 'focus-within')
    }
    try {
        const best: Record<string, Winner & { rank: number[] }> = {}
        for (const rule of rulesOf(css)) {
            if (!rule.media.every((head) => holds(head, when))) continue
            let weight = -1
            for (const selector of rule.selectors) {
                if (selector.includes('::')) continue
                let fits = false
                try {
                    fits = element.matches(marked(selector))
                } catch {
                    fits = false
                }
                if (fits) weight = Math.max(weight, specificity(selector))
            }
            if (weight < 0) continue
            const selector = rule.selectors.join(', ')
            for (const declaration of split(rule.body, ';')) {
                const colon = declaration.indexOf(':')
                if (colon <= 0) continue
                const property = declaration.slice(0, colon).trim()
                let value = declaration.slice(colon + 1).trim()
                const important = /!\s*important$/i.test(value)
                if (important) value = value.replace(/!\s*important$/i, '').trim()
                for (const [longhand, v] of longhands(property, value)) {
                    if (!properties.includes(longhand)) continue
                    const rank = [important ? 1 : 0, weight, rule.order]
                    const now = best[longhand]
                    const wins =
                        !now ||
                        rank[0]! > now.rank[0]! ||
                        (rank[0] === now.rank[0] &&
                            (rank[1]! > now.rank[1]! ||
                                (rank[1] === now.rank[1] && rank[2]! >= now.rank[2]!)))
                    if (wins)
                        best[longhand] = { value: v, selector, media: rule.media, important, rank }
                }
            }
        }
        return Object.fromEntries(
            Object.entries(best).map(([p, { value, selector, media, important }]) => [
                p,
                { value, selector, media, important }
            ])
        )
    } finally {
        for (const [el, state] of marks) el.removeAttribute(`data-cascade-${state}`)
    }
}
