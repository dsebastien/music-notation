/**
 * Just enough of the OpenType file format to rename a font (#164): read and write the table
 * directory, build a `name` table, and rename a CFF font (its Name INDEX and the strings its Top
 * DICT points at). The subset of Bravura must not carry Bravura's name, a Reserved Font Name.
 */

/** An OpenType font as its tables, by tag. */
export interface Sfnt {
    /** `OTTO` (CFF outlines) or 0x00010000 (TrueType outlines), as 4 bytes. */
    version: Uint8Array
    tables: Map<string, Uint8Array>
}

const ascii = (bytes: Uint8Array) => String.fromCharCode(...bytes)
const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

export function readSfnt(font: Uint8Array): Sfnt {
    const dv = view(font)
    const count = dv.getUint16(4)
    const tables = new Map<string, Uint8Array>()
    for (let i = 0; i < count; i++) {
        const at = 12 + i * 16
        const offset = dv.getUint32(at + 8)
        tables.set(
            ascii(font.subarray(at, at + 4)),
            font.slice(offset, offset + dv.getUint32(at + 12))
        )
    }
    return { version: font.slice(0, 4), tables }
}

const checksum = (bytes: Uint8Array): number => {
    const padded = new Uint8Array((bytes.length + 3) & ~3)
    padded.set(bytes)
    const dv = view(padded)
    let sum = 0
    for (let i = 0; i < padded.length; i += 4) sum = (sum + dv.getUint32(i)) >>> 0
    return sum
}

/** The font file: tables sorted by tag, 4-byte aligned, checksums and `head`'s adjustment set. */
export function writeSfnt({ version, tables }: Sfnt): Uint8Array {
    const tags = [...tables.keys()].sort()
    const head = tables.get('head')
    if (head) view(head).setUint32(8, 0)
    const dirSize = 12 + tags.length * 16
    let size = dirSize
    for (const tag of tags) size += (tables.get(tag)!.length + 3) & ~3
    const out = new Uint8Array(size)
    const dv = view(out)
    out.set(version, 0)
    const power = 2 ** Math.floor(Math.log2(tags.length))
    dv.setUint16(4, tags.length)
    dv.setUint16(6, power * 16)
    dv.setUint16(8, Math.log2(power))
    dv.setUint16(10, tags.length * 16 - power * 16)
    let offset = dirSize
    tags.forEach((tag, i) => {
        const data = tables.get(tag)!
        const at = 12 + i * 16
        for (let c = 0; c < 4; c++) out[at + c] = tag.charCodeAt(c)
        dv.setUint32(at + 4, checksum(data))
        dv.setUint32(at + 8, offset)
        dv.setUint32(at + 12, data.length)
        out.set(data, offset)
        offset += (data.length + 3) & ~3
    })
    if (head) {
        const at = 12 + tags.indexOf('head') * 16
        dv.setUint32(dv.getUint32(at + 8) + 8, (0xb1b0afba - checksum(out)) >>> 0)
    }
    return out
}

/** One record of a `name` table, its string decoded. */
export interface NameRecord {
    platformId: number
    encodingId: number
    languageId: number
    nameId: number
    value: string
}

/** Mac Roman agrees with Latin-1 on ASCII; © (0xA9) is the one other character Bravura uses. */
const macRoman = (bytes: Uint8Array) =>
    [...bytes].map((b) => (b < 0x80 || b === 0xa9 ? String.fromCharCode(b) : '?')).join('')

const isUtf16 = (platformId: number) => platformId === 0 || platformId === 3

export function readNames(table: Uint8Array): NameRecord[] {
    const dv = view(table)
    const count = dv.getUint16(2)
    const strings = dv.getUint16(4)
    const records: NameRecord[] = []
    for (let i = 0; i < count; i++) {
        const at = 6 + i * 12
        const platformId = dv.getUint16(at)
        const length = dv.getUint16(at + 8)
        const start = strings + dv.getUint16(at + 10)
        const bytes = table.subarray(start, start + length)
        let value = ''
        if (isUtf16(platformId))
            for (let c = 0; c + 1 < bytes.length; c += 2)
                value += String.fromCharCode((bytes[c]! << 8) | bytes[c + 1]!)
        else value = macRoman(bytes)
        records.push({
            platformId,
            encodingId: dv.getUint16(at + 2),
            languageId: dv.getUint16(at + 4),
            nameId: dv.getUint16(at + 6),
            value
        })
    }
    return records
}

/** A format 0 `name` table. Mac Roman records take ASCII and ©; others are UTF-16BE. */
export function writeNames(records: NameRecord[]): Uint8Array {
    const sorted = [...records].sort(
        (a, b) =>
            a.platformId - b.platformId ||
            a.encodingId - b.encodingId ||
            a.languageId - b.languageId ||
            a.nameId - b.nameId
    )
    const encoded = sorted.map(({ platformId, value }) => {
        if (!isUtf16(platformId))
            return Uint8Array.from(value, (c) => {
                const code = c.charCodeAt(0)
                if (code >= 0x80 && code !== 0xa9) throw new Error(`Not Mac Roman: ${c}`)
                return code
            })
        const bytes = new Uint8Array(value.length * 2)
        for (let i = 0; i < value.length; i++) {
            bytes[i * 2] = value.charCodeAt(i) >> 8
            bytes[i * 2 + 1] = value.charCodeAt(i) & 0xff
        }
        return bytes
    })
    const strings = 6 + sorted.length * 12
    const out = new Uint8Array(strings + encoded.reduce((n, b) => n + b.length, 0))
    const dv = view(out)
    dv.setUint16(2, sorted.length)
    dv.setUint16(4, strings)
    let offset = 0
    sorted.forEach((record, i) => {
        const at = 6 + i * 12
        dv.setUint16(at, record.platformId)
        dv.setUint16(at + 2, record.encodingId)
        dv.setUint16(at + 4, record.languageId)
        dv.setUint16(at + 6, record.nameId)
        dv.setUint16(at + 8, encoded[i]!.length)
        dv.setUint16(at + 10, offset)
        out.set(encoded[i]!, strings + offset)
        offset += encoded[i]!.length
    })
    return out
}

// CFF (Compact Font Format 1): INDEX and DICT structures.

interface CffIndex {
    items: Uint8Array[]
    end: number
}

function readIndex(cff: Uint8Array, start: number): CffIndex {
    const dv = view(cff)
    const count = dv.getUint16(start)
    if (count === 0) return { items: [], end: start + 2 }
    const offSize = cff[start + 2]!
    const offsetAt = (i: number) => {
        let v = 0
        for (let b = 0; b < offSize; b++) v = v * 256 + cff[start + 3 + i * offSize + b]!
        return v
    }
    const data = start + 3 + (count + 1) * offSize - 1
    const items: Uint8Array[] = []
    for (let i = 0; i < count; i++)
        items.push(cff.slice(data + offsetAt(i), data + offsetAt(i + 1)))
    return { items, end: data + offsetAt(count) }
}

function writeIndex(items: Uint8Array[]): Uint8Array {
    if (!items.length) return new Uint8Array(2)
    const total = items.reduce((n, item) => n + item.length, 0) + 1
    const offSize = total < 0x100 ? 1 : total < 0x10000 ? 2 : total < 0x1000000 ? 3 : 4
    const out = new Uint8Array(3 + (items.length + 1) * offSize + total - 1)
    out[0] = items.length >> 8
    out[1] = items.length & 0xff
    out[2] = offSize
    let offset = 1
    const put = (i: number, v: number) => {
        for (let b = offSize - 1; b >= 0; b--, v = Math.floor(v / 256))
            out[3 + i * offSize + b] = v & 0xff
    }
    let data = 3 + (items.length + 1) * offSize
    items.forEach((item, i) => {
        put(i, offset)
        out.set(item, data)
        data += item.length
        offset += item.length
    })
    put(items.length, offset)
    return out
}

/** A DICT entry: its operator (12 x as 1200 + x) and its operands, numbers or raw reals. */
interface DictEntry {
    op: number
    operands: (number | Uint8Array)[]
}

function readDict(dict: Uint8Array): DictEntry[] {
    const entries: DictEntry[] = []
    let operands: (number | Uint8Array)[] = []
    for (let i = 0; i < dict.length;) {
        const b = dict[i]!
        if (b <= 21) {
            const op = b === 12 ? 1200 + dict[i + 1]! : b
            i += b === 12 ? 2 : 1
            entries.push({ op, operands })
            operands = []
        } else if (b === 28) {
            operands.push(view(dict).getInt16(i + 1))
            i += 3
        } else if (b === 29) {
            operands.push(view(dict).getInt32(i + 1))
            i += 5
        } else if (b === 30) {
            const start = i
            i++
            while ((dict[i]! & 0x0f) !== 0x0f && (dict[i]! & 0xf0) !== 0xf0) i++
            operands.push(dict.slice(start, ++i))
        } else if (b <= 246) {
            operands.push(b - 139)
            i++
        } else if (b <= 250) {
            operands.push((b - 247) * 256 + dict[i + 1]! + 108)
            i += 2
        } else {
            operands.push(-(b - 251) * 256 - dict[i + 1]! - 108)
            i += 2
        }
    }
    return entries
}

/** charset and Encoding values up to these name predefined sets, not offsets. */
const PREDEFINED: Record<number, number> = { 15: 2, 16: 1 }

/** Operators whose operands are offsets from the start of the CFF table. */
const OFFSET_OPS = new Set([15, 16, 17, 1236, 1237])

function writeDict(entries: DictEntry[]): Uint8Array {
    const bytes: number[] = []
    for (const { op, operands } of entries) {
        operands.forEach((operand, i) => {
            if (operand instanceof Uint8Array) bytes.push(...operand)
            else if (OFFSET_OPS.has(op) || (op === 18 && i === 1))
                // Offsets as 5 bytes, so the DICT's size doesn't depend on them.
                bytes.push(
                    29,
                    (operand >>> 24) & 0xff,
                    (operand >> 16) & 0xff,
                    (operand >> 8) & 0xff,
                    operand & 0xff
                )
            else if (operand >= -107 && operand <= 107) bytes.push(operand + 139)
            else if (operand >= 108 && operand <= 1131)
                bytes.push(((operand - 108) >> 8) + 247, (operand - 108) & 0xff)
            else if (operand >= -1131 && operand <= -108)
                bytes.push(((-operand - 108) >> 8) + 251, (-operand - 108) & 0xff)
            else if (operand >= -32768 && operand <= 32767)
                bytes.push(28, (operand >> 8) & 0xff, operand & 0xff)
            else
                bytes.push(
                    29,
                    (operand >>> 24) & 0xff,
                    (operand >> 16) & 0xff,
                    (operand >> 8) & 0xff,
                    operand & 0xff
                )
        })
        bytes.push(...(op >= 1200 ? [12, op - 1200] : [op]))
    }
    return Uint8Array.from(bytes)
}

/** The Top DICT's string operators: version, Notice, FullName, FamilyName, Weight, Copyright. */
export const CFF_STRING_OPS = {
    version: 0,
    notice: 1,
    fullName: 2,
    familyName: 3,
    weight: 4,
    copyright: 1200
}

/** Standard strings come first: SIDs from 391 index the String INDEX. */
const STANDARD_STRINGS = 391

/** The PostScript name and the Top DICT's strings of a CFF table (a non-CID font). */
export function readCffNames(cff: Uint8Array): {
    fontName: string
    strings: Record<string, string>
} {
    const names = readIndex(cff, cff[2]!)
    const top = readIndex(cff, names.end)
    const strings = readIndex(cff, top.end)
    const dict = readDict(top.items[0]!)
    const out: Record<string, string> = {}
    for (const [key, op] of Object.entries(CFF_STRING_OPS)) {
        const sid = dict.find((e) => e.op === op)?.operands[0]
        if (typeof sid === 'number' && sid >= STANDARD_STRINGS)
            out[key] = ascii(strings.items[sid - STANDARD_STRINGS]!)
    }
    return { fontName: ascii(names.items[0]!), strings: out }
}

/**
 * A CFF table with another PostScript name and other Top DICT strings (by `CFF_STRING_OPS` key;
 * null drops the entry). Everything after the Global Subr INDEX is copied as is, and the Top
 * DICT's offsets move by the change in size before it.
 */
export function renameCff(
    cff: Uint8Array,
    fontName: string,
    replace: Partial<Record<keyof typeof CFF_STRING_OPS, string | null>>
): Uint8Array {
    const hdrSize = cff[2]!
    const names = readIndex(cff, hdrSize)
    if (names.items.length !== 1) throw new Error('One font per CFF table expected')
    const top = readIndex(cff, names.end)
    const strings = readIndex(cff, top.end)
    const globals = readIndex(cff, strings.end)
    let dict = readDict(top.items[0]!)
    if (dict.some((e) => e.op === 1230)) throw new Error('CID-keyed CFF fonts are not handled')
    const items = strings.items.map((s) => s.slice())
    const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0))
    for (const [key, value] of Object.entries(replace)) {
        const op = CFF_STRING_OPS[key as keyof typeof CFF_STRING_OPS]
        if (value === null) {
            dict = dict.filter((e) => e.op !== op)
            continue
        }
        if (value === undefined) continue
        const entry = dict.find((e) => e.op === op)
        if (entry) {
            const sid = entry.operands[0] as number
            if (sid < STANDARD_STRINGS) throw new Error(`A standard string for ${key}`)
            items[sid - STANDARD_STRINGS] = bytes(value)
        } else {
            items.push(bytes(value))
            dict.push({ op, operands: [STANDARD_STRINGS + items.length - 1] })
        }
    }
    const nameIndex = writeIndex([bytes(fontName)])
    const stringIndex = writeIndex(items)
    const globalIndex = cff.subarray(strings.end, globals.end)
    const topSize = writeIndex([writeDict(dict)]).length
    const delta =
        hdrSize + nameIndex.length + topSize + stringIndex.length + globalIndex.length - globals.end
    const moved = dict.map(({ op, operands }) => ({
        op,
        operands: operands.map((v, i) =>
            typeof v === 'number' &&
            (op === 18 ? i === 1 : OFFSET_OPS.has(op) && v > (PREDEFINED[op] ?? -1))
                ? v + delta
                : v
        )
    }))
    const topIndex = writeIndex([writeDict(moved)])
    const parts = [
        cff.subarray(0, hdrSize),
        nameIndex,
        topIndex,
        stringIndex,
        globalIndex,
        cff.subarray(globals.end)
    ]
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
    let at = 0
    for (const part of parts) {
        out.set(part, at)
        at += part.length
    }
    return out
}
