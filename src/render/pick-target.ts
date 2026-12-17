/**
 * The drawing part of the pick layer (Music Practice #73): the group and the targets a renderer
 * draws with its `pick` option. Nothing here plays or listens: `attachPick` (`pick.ts`) makes the
 * layer live. Apart, so a drawing that is never picked (a tab's neck, #100) doesn't bring the
 * player with it.
 */
import { svg } from './dom.js'

export interface PickTargetData {
    pitch: number
    note: string
    /** 1 is the highest string (fretboards). */
    string?: number
    fret?: number
    /** The place, for screen readers ("String 5, fret 3"): never the note, so it gives no answer away. */
    name: string
    /** Where a mark goes, and its radius. */
    mark: [number, number]
    radius: number
}

/** The layer's group, drawn last (above the dots and labels). */
export function pickGroup(doc: Document): SVGElement {
    return svg(doc, 'g', { class: 'mn-picks' })
}

/** One target: a transparent rectangle that takes clicks, without the stylesheet too. */
export function pickTarget(
    doc: Document,
    area: { x: number; y: number; width: number; height: number },
    data: PickTargetData
): SVGElement {
    return svg(doc, 'rect', {
        'class': 'mn-pick',
        'x': area.x,
        'y': area.y,
        'width': area.width,
        'height': area.height,
        'fill': 'transparent',
        'pointer-events': 'all',
        'data-mn-pitch': data.pitch,
        'data-mn-note': data.note,
        'data-mn-string': data.string,
        'data-mn-fret': data.fret,
        'data-mn-pick-name': data.name,
        'data-mn-mark-x': data.mark[0],
        'data-mn-mark-y': data.mark[1],
        'data-mn-mark-r': data.radius
    })
}
