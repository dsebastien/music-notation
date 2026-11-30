/**
 * alphaTab's styles without `<style>` elements (#164), for pages with a strict Content Security
 * Policy (`style-src` without 'unsafe-inline'), which blocks them.
 *
 * `new AlphaTabApi(...)` adds two kinds of `<style>` elements while it runs (alphaTab 1.9): the
 * shared one (`alphaTabStyleShared`: cursor and SVG text rules), appended to the head of the
 * global `document`, and one per music font (`alphaTabStyle<suffix>`: its `@font-face` and font
 * size), appended to the head of the block's document. Both go through the head's `appendChild`.
 * While an alphaTab call runs, `withAlphaTabSheets` gives those heads an own `appendChild` that
 * turns these elements into constructed stylesheets (`adoptedStyleSheets`): the element is never
 * inserted, so the policy has nothing to block. alphaTab is used unmodified (its methods and
 * classes stay as they are); alphaTab's later `element.remove()` (the last block of a font gone)
 * takes the sheet out.
 */
import { adoptedSheet, adoptSheet, adoptsSheets, dropSheet } from '../styles.js'

/** The ids alphaTab gives its style elements: `alphaTabStyleShared`, `alphaTabStyle<suffix>`. */
const ALPHATAB_STYLE = 'alphaTabStyle'
const SHARED = 'alphaTabStyleShared'

type Append = <T extends Node>(node: T) => T

/** A head being watched: its own `appendChild`'s state. */
interface Watch {
    /** The prototype's `appendChild` bound to the head, for every other node. */
    real: Append
    /** The block documents of the calls watching it, the innermost last. */
    blocks: Document[]
    /** The head's own `appendChild` before (someone else's), put back at the end; none mostly. */
    before: PropertyDescriptor | undefined
}

const watched = new WeakMap<HTMLHeadElement, Watch>()

/** The global document: alphaTab appends its shared style there, whatever the block's document. */
function globalDocument(): Document | undefined {
    return (globalThis as { document?: Document }).document
}

function isAlphaTabStyle(node: Node): node is HTMLStyleElement {
    // By name, not `instanceof`: a popout window's elements come from another window.
    return (
        node.nodeName === 'STYLE' &&
        typeof (node as Element).id === 'string' &&
        (node as Element).id.startsWith(ALPHATAB_STYLE)
    )
}

/**
 * Adopts an alphaTab style as a sheet; false when the document can't take one. The shared style
 * goes to the block's own document (alphaTab puts it in the global one, so an Obsidian popout
 * window got it in the main window), once per document.
 */
function adopt(node: HTMLStyleElement, head: HTMLHeadElement, block: Document): boolean {
    const shared = node.id === SHARED
    const target = shared ? block : head.ownerDocument
    if (!adoptsSheets(target)) return false
    if (shared)
        return Boolean(adoptedSheet(target, SHARED) ?? adoptSheet(target, SHARED, css(node)))
    const sheet = adoptSheet(target, node.id, css(node))
    if (!sheet) return false
    // alphaTab removes the element when the last block using the font goes.
    Object.defineProperty(node, 'remove', {
        configurable: true,
        writable: true,
        value: () => dropSheet(target, sheet)
    })
    return true
}

function css(node: HTMLStyleElement): string {
    return node.textContent ?? ''
}

function watch(head: HTMLHeadElement, block: Document): void {
    const known = watched.get(head)
    if (known) {
        known.blocks.push(block)
        return
    }
    const state: Watch = {
        real: head.appendChild.bind(head),
        blocks: [block],
        before: Object.getOwnPropertyDescriptor(head, 'appendChild')
    }
    watched.set(head, state)
    Object.defineProperty(head, 'appendChild', {
        configurable: true,
        writable: true,
        value: <T extends Node>(node: T): T => {
            const current = state.blocks[state.blocks.length - 1]!
            if (isAlphaTabStyle(node) && adopt(node, head, current)) return node
            return state.real(node)
        }
    })
}

function unwatch(head: HTMLHeadElement): void {
    const state = watched.get(head)
    if (!state) return
    state.blocks.pop()
    if (state.blocks.length) return
    watched.delete(head)
    if (state.before) Object.defineProperty(head, 'appendChild', state.before)
    else delete (head as { appendChild?: unknown }).appendChild
}

/**
 * Runs an alphaTab call that may add its styles (`new AlphaTabApi(...)`) with them adopted as
 * constructed stylesheets on `doc` (the block's document) instead of `<style>` elements. Where the
 * document can't take constructed stylesheets, alphaTab adds its elements as before.
 */
export function withAlphaTabSheets<T>(doc: Document, call: () => T): T {
    const heads = new Set<HTMLHeadElement>()
    if (doc.head) heads.add(doc.head)
    const global = globalDocument()?.head
    if (global) heads.add(global)
    for (const head of heads) watch(head, doc)
    try {
        return call()
    } finally {
        for (const head of heads) unwatch(head)
    }
}
