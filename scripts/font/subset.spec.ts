import { beforeAll, describe, expect, it, setDefaultTimeout } from 'bun:test'
import { HEAVY_TIMEOUT } from '../../src/test-setup.ts'
import * as hb from 'harfbuzzjs'
import {
    bravura,
    computedCodePoints,
    FAMILY,
    musicFontSymbols,
    musicNotationGlyphs,
    type Glyphs
} from './subset.ts'
import { readCffNames, readNames, readSfnt } from './sfnt.ts'

// The WOFF2 compression of the font, in the hook and for the second cut the last test compares.
setDefaultTimeout(HEAVY_TIMEOUT)

/** A HarfBuzz font of the bytes, and its code points. */
const fontOf = (bytes: Uint8Array) => {
    const face = new hb.Face(new hb.Blob(bytes))
    return { face, font: new hb.Font(face), unicodes: new Set(face.collectUnicodes()) }
}

describe('the music font subset, MusicNotationGlyphs (#164)', () => {
    let glyphs: Glyphs
    let full: ReturnType<typeof fontOf>
    let subset: ReturnType<typeof fontOf>
    let original: Uint8Array
    beforeAll(async () => {
        glyphs = await musicNotationGlyphs()
        original = await bravura()
        full = fontOf(original)
        subset = fontOf(glyphs.otf)
    })

    // The build cuts the subset from the installed alphaTab, so a symbol that a new alphaTab adds is
    // in it; this fails when Bravura or the cut lacks one.
    it('has every glyph alphaTab can draw', () => {
        expect(musicFontSymbols().filter((cp) => !full.unicodes.has(cp))).toEqual([])
        expect(musicFontSymbols().filter((cp) => !subset.unicodes.has(cp))).toEqual([])
        expect(computedCodePoints().filter((cp) => !subset.unicodes.has(cp))).toEqual([])
        expect([...subset.unicodes].sort((a, b) => a - b)).toEqual(glyphs.codePoints)
        expect(musicFontSymbols().length).toBeGreaterThan(200)
    })

    it('draws each glyph as Bravura does: same outline, same advance, same kerning', () => {
        for (const cp of glyphs.codePoints) {
            const a = full.font.nominalGlyph(cp)!
            const b = subset.font.nominalGlyph(cp)!
            expect(subset.font.glyphToPath(b)).toBe(full.font.glyphToPath(a))
            expect(subset.font.glyphHAdvance(b)).toBe(full.font.glyphHAdvance(a))
        }
        const shape = (font: hb.Font) => {
            const buffer = new hb.Buffer()
            buffer.addText(String.fromCodePoint(...glyphs.codePoints))
            buffer.guessSegmentProperties()
            hb.shape(font, buffer)
            return buffer.getGlyphPositions()
        }
        expect(shape(subset.font)).toEqual(shape(full.font))
        expect(subset.font.hExtents()).toEqual(full.font.hExtents())
    })

    it('is far smaller than Bravura', () => {
        const bravuraWoff2 = Bun.file(
            'node_modules/@coderline/alphatab/dist/font/Bravura.woff2'
        ).size
        expect(glyphs.woff2.length).toBeLessThan(bravuraWoff2 / 4)
    })

    it('has no name of Bravura: the name is reserved (SIL OFL 1.1)', () => {
        const sfnt = readSfnt(glyphs.otf)
        const names = readNames(sfnt.tables.get('name')!)
        for (const id of [1, 4, 6]) expect(names.find((r) => r.nameId === id)?.value).toBe(FAMILY)
        // Only the copyright notice and the license name Bravura: as a Reserved Font Name.
        for (const record of names.filter((r) => r.value.includes('Bravura'))) {
            expect([0, 13]).toContain(record.nameId)
            expect(record.value).toContain('with Reserved Font Name "Bravura"')
        }
        const cff = readCffNames(sfnt.tables.get('CFF ')!)
        expect(cff.fontName).toBe(FAMILY)
        expect(cff.strings['fullName']).toBe(FAMILY)
        expect(cff.strings['familyName']).toBe(FAMILY)
        expect(cff.strings['notice']).toBeUndefined()
        expect(cff.strings['copyright']).toContain('Reserved Font Name "Bravura"')
    })

    it('keeps the copyright notice and the license (SIL OFL 1.1, condition 2)', () => {
        const names = readNames(readSfnt(glyphs.otf).tables.get('name')!)
        const before = readNames(readSfnt(original).tables.get('name')!)
        for (const id of [0, 13, 14])
            expect(names.find((r) => r.nameId === id)?.value).toBe(
                before.find((r) => r.nameId === id)?.value
            )
    })

    it('is the same bytes at each cut', async () => {
        expect((await musicNotationGlyphs()).woff2).toEqual(glyphs.woff2)
    })
})
