import css from './styles.css' with { type: 'text' }

/** The library's stylesheet, for hosts that inject it themselves. */
export const STYLES: string = css

const STYLE_ID = 'music-notation-styles'

/**
 * The name a sheet adopted here carries (a property under a shared symbol): two copies of the
 * library on one page (the Publish bundle and the tab bundle) each have their own module state,
 * but see the same symbol, so the second copy finds the first one's sheet.
 */
const SHEET_NAME = Symbol.for('music-notation.sheet')

type Named = CSSStyleSheet & { [SHEET_NAME]?: string }

/** The documents whose library stylesheet this copy of the library adopted. */
const styled = new WeakMap<Document, CSSStyleSheet>()

/**
 * The window's `CSSStyleSheet` constructor when the document takes constructed stylesheets
 * (`adoptedStyleSheets`), else null. Always the document's own window: a sheet made by another
 * window (an Obsidian popout's opener) can't be adopted.
 */
function sheetMaker(doc: Document): (new () => CSSStyleSheet) | null {
    if (!('adoptedStyleSheets' in doc)) return null
    const made = (doc.defaultView as (Window & { CSSStyleSheet?: typeof CSSStyleSheet }) | null)
        ?.CSSStyleSheet
    return typeof made?.prototype?.replaceSync === 'function' ? made : null
}

/** Whether the document takes constructed stylesheets. */
export function adoptsSheets(doc: Document): boolean {
    return sheetMaker(doc) !== null
}

/** The sheet adopted on the document under a name (by any copy of the library), if any. */
export function adoptedSheet(doc: Document, name: string): CSSStyleSheet | null {
    return (doc.adoptedStyleSheets as Named[]).find((sheet) => sheet[SHEET_NAME] === name) ?? null
}

/**
 * Adds CSS to the document as a constructed stylesheet, under a name, and returns the sheet; null
 * when the document can't take one. A Content Security Policy (`style-src` without
 * 'unsafe-inline') blocks `<style>` elements but not the CSS object model.
 */
export function adoptSheet(doc: Document, name: string, cssText: string): CSSStyleSheet | null {
    const Sheet = sheetMaker(doc)
    if (!Sheet) return null
    const sheet: Named = new Sheet()
    sheet.replaceSync(cssText)
    sheet[SHEET_NAME] = name
    doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet]
    return sheet
}

/** Takes a sheet out of the document's adopted stylesheets. */
export function dropSheet(doc: Document, sheet: CSSStyleSheet): void {
    doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((s) => s !== sheet)
}

/**
 * Add the stylesheet to a document once: a constructed stylesheet when the document takes one
 * (no `<style>` element, so a strict Content Security Policy has nothing to block), else a
 * `<style>` element. Nothing when the page has an element with the id `music-notation-styles`
 * (its own `<link>` to the stylesheet).
 */
export function injectStyles(doc: Document): void {
    if (styled.has(doc) || doc.getElementById(STYLE_ID)) return
    if (adoptsSheets(doc)) {
        const sheet = adoptedSheet(doc, STYLE_ID) ?? adoptSheet(doc, STYLE_ID, STYLES)
        if (sheet) styled.set(doc, sheet)
        return
    }
    const style = doc.createElement('style')
    style.id = STYLE_ID
    style.textContent = STYLES
    doc.head.appendChild(style)
}
