/**
 * A music font subset (#164, slice 2): Bravura cut to the glyphs alphaTab can draw.
 *
 *   bun scripts/font/subset.ts [out-folder]   (default: dist/font)
 *
 * Writes `MusicNotationGlyphs.woff2`, `MusicNotationGlyphs-OFL.txt` and
 * `MusicNotationGlyphs-FONTLOG.txt`, and prints both sizes. The source is the `Bravura.woff2` of
 * the installed alphaTab, the file its CDN serves; the code points are the values of alphaTab's
 * `MusicFontSymbol`, read from the installed module, plus the ones alphaTab computes (see
 * `computedCodePoints`).
 *
 * Bravura's license (SIL OFL 1.1) reserves the name "Bravura", and a subset is a Modified Version:
 * every font name inside the file (the `name` table and the CFF names) becomes MusicNotationGlyphs.
 * The copyright notice, which declares that reserved name, stays as it is (the OFL forbids removing
 * it). alphaTab names the font itself in its `@font-face`, so the names inside don't change the
 * drawing.
 *
 * Tools: harfbuzzjs (HarfBuzz's subsetter, MIT) and wawoff2 (Google's WOFF2, MIT), both WebAssembly:
 * the same bytes on every machine.
 */
import * as at from '@coderline/alphatab'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { readNames, readSfnt, renameCff, writeNames, writeSfnt } from './sfnt.ts'

const require = createRequire(import.meta.url)
const ALPHATAB_FONT = 'node_modules/@coderline/alphatab/dist/font'

export const FAMILY = 'MusicNotationGlyphs'

/** The installed alphaTab's version. */
const alphaTabVersion = () =>
    (require('@coderline/alphatab/package.json') as { version: string }).version

/** The values of alphaTab's `MusicFontSymbol` (its `None`, -1, left out). */
export function musicFontSymbols(): number[] {
    const values = Object.values(
        at.model.MusicFontSymbol as unknown as Record<string, string | number>
    ).filter((v): v is number => typeof v === 'number' && v >= 0)
    return [...new Set(values)].sort((a, b) => a - b)
}

/**
 * Code points alphaTab draws with the music font that are not values of `MusicFontSymbol`: the
 * string numbers of a tuning (`TuningGlyph`, `StringNumberContainerGlyph`) are `GuitarString0 + n`.
 * SMuFL's numbers stop at `GuitarString9`: for more than 9 strings alphaTab draws the code points
 * after it (pedal and golpe symbols, and two that are not in the enum). Kept up to 16 strings, so
 * such a tab draws what it draws with the full font.
 */
export function computedCodePoints(): number[] {
    const first = at.model.MusicFontSymbol.GuitarString0 as number
    return Array.from({ length: 17 }, (_, n) => first + n)
}

interface Wasm {
    memory: WebAssembly.Memory
    malloc(size: number): number
    free(ptr: number): void
    hb_blob_create(
        data: number,
        length: number,
        mode: number,
        user: number,
        destroy: number
    ): number
    hb_blob_destroy(blob: number): void
    hb_blob_get_length(blob: number): number
    hb_blob_get_data(blob: number, length: number): number
    hb_face_create(blob: number, index: number): number
    hb_face_destroy(face: number): void
    hb_face_reference_blob(face: number): number
    hb_set_add(set: number, value: number): void
    hb_subset_input_create_or_fail(): number
    hb_subset_input_destroy(input: number): void
    hb_subset_input_unicode_set(input: number): number
    hb_subset_input_set(input: number, which: number): number
    hb_subset_or_fail(face: number, input: number): number
}

/** HarfBuzz's subsetter (the WebAssembly build that harfbuzzjs ships: no imports). */
async function harfbuzzSubset(): Promise<Wasm> {
    const file = require.resolve('harfbuzzjs/dist/harfbuzz-subset.wasm')
    const { instance } = await WebAssembly.instantiate(await Bun.file(file).arrayBuffer())
    const exports = instance.exports as unknown as Wasm & { _initialize?: () => void }
    exports._initialize?.()
    return exports
}

/** The font cut to `codePoints` (with what HarfBuzz keeps by default: kerning, `.notdef`). */
async function cut(font: Uint8Array, codePoints: number[]): Promise<Uint8Array> {
    const hb = await harfbuzzSubset()
    const ptr = hb.malloc(font.length)
    new Uint8Array(hb.memory.buffer).set(font, ptr)
    const blob = hb.hb_blob_create(ptr, font.length, 0 /* HB_MEMORY_MODE_DUPLICATE */, 0, 0)
    hb.free(ptr)
    const face = hb.hb_face_create(blob, 0)
    hb.hb_blob_destroy(blob)
    const input = hb.hb_subset_input_create_or_fail()
    const unicodes = hb.hb_subset_input_unicode_set(input)
    for (const cp of codePoints) hb.hb_set_add(unicodes, cp)
    // HarfBuzz keeps names 0 to 6 by default: keep the manufacturer, designer, description, URLs
    // and the license (8 to 14) too.
    const nameIds = hb.hb_subset_input_set(input, 4 /* HB_SUBSET_SETS_NAME_ID */)
    for (let id = 0; id <= 14; id++) hb.hb_set_add(nameIds, id)
    const subset = hb.hb_subset_or_fail(face, input)
    hb.hb_subset_input_destroy(input)
    hb.hb_face_destroy(face)
    if (!subset) throw new Error('HarfBuzz could not cut the font')
    const result = hb.hb_face_reference_blob(subset)
    const length = hb.hb_blob_get_length(result)
    const data = hb.hb_blob_get_data(result, 0)
    const out = new Uint8Array(hb.memory.buffer, data, length).slice()
    hb.hb_blob_destroy(result)
    hb.hb_face_destroy(subset)
    return out
}

const OWN_NAMES: Record<number, string> = {
    1: FAMILY,
    3: `${FAMILY};music-notation`,
    4: FAMILY,
    6: FAMILY
}

/**
 * The font's names without Bravura's: the family, full, unique and PostScript names become
 * MusicNotationGlyphs; the trademark notice (Bravura's) goes; copyright, license, version,
 * manufacturer, designer and URLs stay. The copyright notice and the license description (0, 13)
 * keep their text, which names "Bravura" only as a Reserved Font Name.
 */
function rename(font: Uint8Array): Uint8Array {
    const sfnt = readSfnt(font)
    const names = readNames(sfnt.tables.get('name')!)
        .filter((r) => r.nameId !== 7)
        .map((r) => (OWN_NAMES[r.nameId] ? { ...r, value: OWN_NAMES[r.nameId]! } : r))
    sfnt.tables.set('name', writeNames(names))
    const cff = sfnt.tables.get('CFF ')
    if (cff)
        sfnt.tables.set(
            'CFF ',
            renameCff(cff, FAMILY, { fullName: FAMILY, familyName: FAMILY, notice: null })
        )
    return writeSfnt(sfnt)
}

interface Woff2 {
    compress(font: Uint8Array): Promise<Uint8Array>
    decompress(font: Uint8Array): Promise<Uint8Array>
}
const woff2 = require('wawoff2') as Woff2

/** Bravura's bytes as alphaTab ships them (decompressed). */
export async function bravura(): Promise<Uint8Array> {
    return woff2.decompress(
        new Uint8Array(await Bun.file(`${ALPHATAB_FONT}/Bravura.woff2`).arrayBuffer())
    )
}

/** The subset and what went into it. */
export interface Glyphs {
    /** The subset as an OpenType font (CFF outlines, not compressed). */
    otf: Uint8Array
    woff2: Uint8Array
    /** The code points asked for: `MusicFontSymbol`'s and the computed ones. */
    codePoints: number[]
    /** Bravura's version, from its `name` table. */
    version: string
}

export async function musicNotationGlyphs(): Promise<Glyphs> {
    const codePoints = [...new Set([...musicFontSymbols(), ...computedCodePoints()])].sort(
        (a, b) => a - b
    )
    const source = await bravura()
    const version =
        readNames(readSfnt(source).tables.get('name')!).find((r) => r.nameId === 5)?.value ?? '?'
    const otf = rename(await cut(source, codePoints))
    return { otf, woff2: await woff2.compress(otf), codePoints, version }
}

/** What the FONTLOG adds to Bravura's: what was cut, how, and the names. */
function fontlogEntry({ codePoints, version }: Glyphs): string {
    const symbols = musicFontSymbols().length
    return `MusicNotationGlyphs: a Modified Version of Bravura
==================================================

MusicNotationGlyphs is Bravura (${version}, the font/Bravura.woff2 of alphaTab
${alphaTabVersion()}) cut to the glyphs that alphaTab draws, for the npm package
@dsebastien/music-notation (https://github.com/dsebastien/music-notation).

What was cut
- Kept: ${codePoints.length} code points. ${symbols} are the values of alphaTab's MusicFontSymbol;
  the other ${codePoints.length - symbols} are code points that alphaTab computes as GuitarString0 + n
  for tunings of 10 to 16 strings. HarfBuzz also keeps .notdef and the
  kerning between the kept glyphs. Every other glyph is removed. No outline,
  advance, metric or hint is changed.
- Renamed: "Bravura" is a Reserved Font Name, so the family, full, unique and
  PostScript names (name IDs 1, 3, 4 and 6, and the CFF FontName, FullName and
  FamilyName) are MusicNotationGlyphs. The trademark notice (name ID 7) and
  the CFF Notice entry, which name Bravura, are removed (the Notice text stays,
  unreferenced, in the CFF String INDEX). The copyright notice and the
  license (name IDs 0 and 13, the CFF Copyright) are unchanged.

How
- scripts/font/subset.ts in the repository above: HarfBuzz's subsetter
  (harfbuzzjs), the renaming, then WOFF2 compression (wawoff2). The package's
  build cuts the font again from the alphaTab it is built with.

Bravura's own FONTLOG follows.

`
}

/** Writes the font, its license and its FONTLOG to `folder`; gives a line with the sizes. */
export async function writeMusicNotationGlyphs(folder: string, glyphs: Glyphs): Promise<string> {
    await mkdir(folder, { recursive: true })
    await Bun.write(`${folder}/${FAMILY}.woff2`, glyphs.woff2)
    await Bun.write(`${folder}/${FAMILY}-OFL.txt`, Bun.file(`${ALPHATAB_FONT}/Bravura-OFL.txt`))
    await Bun.write(
        `${folder}/${FAMILY}-FONTLOG.txt`,
        fontlogEntry(glyphs) + (await Bun.file(`${ALPHATAB_FONT}/Bravura-FONTLOG.txt`).text())
    )
    const full = Bun.file(`${ALPHATAB_FONT}/Bravura.woff2`).size
    const size = glyphs.woff2.length
    return `Music font subset: ${size} bytes, ${Math.round((100 * size) / full)}% of Bravura's ${full}`
}

if (import.meta.main)
    console.log(
        await writeMusicNotationGlyphs(process.argv[2] ?? 'dist/font', await musicNotationGlyphs())
    )
