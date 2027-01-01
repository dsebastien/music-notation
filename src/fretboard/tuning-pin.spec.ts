/**
 * No block drawn with a tuning name of origin/main draws differently (#188): each block below was
 * drawn on origin/main (0.28.1), without the ids a page makes unique, and its hash kept here.
 */
import { afterEach, describe, expect, it, setDefaultTimeout } from 'bun:test'
import { HEAVY_TIMEOUT } from '../test-setup.js'
import { renderBlock } from '../render/render-block.js'
import type { NotationLanguage } from '../blocks/renderers.js'
import { parseTuning } from './tuning.js'

// Nine blocks drawn in each test.
setDefaultTimeout(HEAVY_TIMEOUT)

const OLD_NAMES = [
    'standard',
    'drop d',
    'drop c',
    'drop b',
    'drop a',
    'double drop d',
    'dadgad',
    'open g',
    'open d',
    'open e',
    'open c',
    'open a',
    'half step down',
    'whole step down',
    'modal c6',
    'c6',
    'bass',
    'ukulele'
]

function pinSources(name: string, strings: number): [NotationLanguage, string][] {
    const open = '0'.repeat(strings)
    const fretted = `2${'0'.repeat(strings - 1)}`
    return [
        ['fretboard', `scale: G major\ntuning: ${name}`],
        ['fretboard', `notes: E G B\ntuning: ${name}\nfrets: 0-5`],
        ['chord', `frets: ${open}\ntuning: ${name}`],
        ['chord', `frets: ${fretted}\ntuning: ${name}\ncaption: fingering\nlabels: notes`],
        ['chord', `G\nvoicings: 2\ntuning: ${name}`],
        ['chord', `C\ntriads: 1-3\ntuning: ${name}`],
        ['strum', `tuning: ${name}\nchord: G\nD D U U D U`],
        ['picking', `tuning: ${name}\nchord: G\np i m a p' i m a`],
        ['progression', `G C D G\ntuning: ${name}`]
    ]
}

const normalized = (html: string) =>
    html.replace(/\b(id|aria-labelledby|aria-describedby|href|for|aria-controls)="[^"]*"/g, '$1=""')

/** `language|source`: the hash of the block as origin/main drew it. */
const ON_MAIN: Record<string, string> = {
    'fretboard|scale: G major\ntuning: standard': '2hmj65eo00pzv',
    'fretboard|notes: E G B\ntuning: standard\nfrets: 0-5': '6tksl79ciaqj',
    'chord|frets: 000000\ntuning: standard': '1i4hmfyjzi7mr',
    'chord|frets: 200000\ntuning: standard\ncaption: fingering\nlabels: notes': '368p0wy0nqmv',
    'chord|G\nvoicings: 2\ntuning: standard': '1fzo9jfno7xu0',
    'chord|C\ntriads: 1-3\ntuning: standard': '3tp82812fkh8x',
    'strum|tuning: standard\nchord: G\nD D U U D U': '3lgp2rrsawtvo',
    "picking|tuning: standard\nchord: G\np i m a p' i m a": '1ee94ai3p6o7q',
    'progression|G C D G\ntuning: standard': '2q40f9qzeyctx',
    'fretboard|scale: G major\ntuning: drop d': '3d7yz82pkot3f',
    'fretboard|notes: E G B\ntuning: drop d\nfrets: 0-5': '1p3axtuzllivm',
    'chord|frets: 000000\ntuning: drop d': '22evsq56k8w42',
    'chord|frets: 200000\ntuning: drop d\ncaption: fingering\nlabels: notes': '100yoqm42oati',
    'chord|G\nvoicings: 2\ntuning: drop d': '3tvy45rbmv3df',
    'chord|C\ntriads: 1-3\ntuning: drop d': '1ypl8gn8uc194',
    'strum|tuning: drop d\nchord: G\nD D U U D U': '1q7vnxseeitau',
    "picking|tuning: drop d\nchord: G\np i m a p' i m a": '26pv8qtzobzay',
    'progression|G C D G\ntuning: drop d': 'oe89rv3of850',
    'fretboard|scale: G major\ntuning: drop c': 'si85tz7460jv',
    'fretboard|notes: E G B\ntuning: drop c\nfrets: 0-5': '24sxhq80owj9e',
    'chord|frets: 000000\ntuning: drop c': '1wqjpu2d7w4hr',
    'chord|frets: 200000\ntuning: drop c\ncaption: fingering\nlabels: notes': '1cajolvno8qy7',
    'chord|G\nvoicings: 2\ntuning: drop c': '3289mdbhjhee7',
    'chord|C\ntriads: 1-3\ntuning: drop c': 'ae19akjmzcie',
    'strum|tuning: drop c\nchord: G\nD D U U D U': '2tvuvuhhvcl2x',
    "picking|tuning: drop c\nchord: G\np i m a p' i m a": '24tv1ta5hbzty',
    'progression|G C D G\ntuning: drop c': 'h3zboicvis3w',
    'fretboard|scale: G major\ntuning: drop b': '70tkz0yf12bz',
    'fretboard|notes: E G B\ntuning: drop b\nfrets: 0-5': '3ghr6ai0if1uj',
    'chord|frets: 000000\ntuning: drop b': '15uejog0djc4q',
    'chord|frets: 200000\ntuning: drop b\ncaption: fingering\nlabels: notes': 'ck078xwaslia',
    'chord|G\nvoicings: 2\ntuning: drop b': '3p62yxwvpnakf',
    'chord|C\ntriads: 1-3\ntuning: drop b': '19u2vhn63rnmq',
    'strum|tuning: drop b\nchord: G\nD D U U D U': '1q7vnxseeitau',
    "picking|tuning: drop b\nchord: G\np i m a p' i m a": '2xkflg3z80uy4',
    'progression|G C D G\ntuning: drop b': '2h8u39o781tkm',
    'fretboard|scale: G major\ntuning: drop a': '2zcct22wiw6be',
    'fretboard|notes: E G B\ntuning: drop a\nfrets: 0-5': '3r46b7cjbzhpb',
    'chord|frets: 000000\ntuning: drop a': '2lzczdv7ldjdq',
    'chord|frets: 200000\ntuning: drop a\ncaption: fingering\nlabels: notes': '34s1ekpmc2wnz',
    'chord|G\nvoicings: 2\ntuning: drop a': '17k1baon5syzu',
    'chord|C\ntriads: 1-3\ntuning: drop a': '1bjowlt8h69kt',
    'strum|tuning: drop a\nchord: G\nD D U U D U': 'p7spxdwebud9',
    "picking|tuning: drop a\nchord: G\np i m a p' i m a": 'ynfihoook7k4',
    'progression|G C D G\ntuning: drop a': '26smrpvvrbxt3',
    'fretboard|scale: G major\ntuning: double drop d': 'mnn792mskv4y',
    'fretboard|notes: E G B\ntuning: double drop d\nfrets: 0-5': '1pdm0oi753dvj',
    'chord|frets: 000000\ntuning: double drop d': '2mpzxt16cfums',
    'chord|frets: 200000\ntuning: double drop d\ncaption: fingering\nlabels: notes': 'heql68kbgxzy',
    'chord|G\nvoicings: 2\ntuning: double drop d': '1g6o9z28k6s6y',
    'chord|C\ntriads: 1-3\ntuning: double drop d': '1kylzyd38sb80',
    'strum|tuning: double drop d\nchord: G\nD D U U D U': 'eb5lsb3enawv',
    "picking|tuning: double drop d\nchord: G\np i m a p' i m a": '1zx295qdhzw4b',
    'progression|G C D G\ntuning: double drop d': '22xo1flj1zb69',
    'fretboard|scale: G major\ntuning: dadgad': '3bbvfcuzkjjyi',
    'fretboard|notes: E G B\ntuning: dadgad\nfrets: 0-5': '1kmgxj4hs6lwm',
    'chord|frets: 000000\ntuning: dadgad': '27a3y2tuvy69w',
    'chord|frets: 200000\ntuning: dadgad\ncaption: fingering\nlabels: notes': '3p5nz6uni8z9l',
    'chord|G\nvoicings: 2\ntuning: dadgad': '2g357eaq9ag1d',
    'chord|C\ntriads: 1-3\ntuning: dadgad': '4g4jwtv6r11i',
    'strum|tuning: dadgad\nchord: G\nD D U U D U': '2tvuvuhhvcl2x',
    "picking|tuning: dadgad\nchord: G\np i m a p' i m a": '3dz4unmpajxg5',
    'progression|G C D G\ntuning: dadgad': '3avkv3wdqirib',
    'fretboard|scale: G major\ntuning: open g': '392gs0gu1s6l4',
    'fretboard|notes: E G B\ntuning: open g\nfrets: 0-5': '2b1hptiaylbqe',
    'chord|frets: 000000\ntuning: open g': 'lil2tm83vmc4',
    'chord|frets: 200000\ntuning: open g\ncaption: fingering\nlabels: notes': 'u21li9vk1coy',
    'chord|G\nvoicings: 2\ntuning: open g': '2785e513770f0',
    'chord|C\ntriads: 1-3\ntuning: open g': '1kylzyd38sb80',
    'strum|tuning: open g\nchord: G\nD D U U D U': '2tvuvuhhvcl2x',
    "picking|tuning: open g\nchord: G\np i m a p' i m a": '2958r8ybiwi74',
    'progression|G C D G\ntuning: open g': '7ikkja4keqlv',
    'fretboard|scale: G major\ntuning: open d': '1bvsidlcerb8n',
    'fretboard|notes: E G B\ntuning: open d\nfrets: 0-5': '293kwntatlgfc',
    'chord|frets: 000000\ntuning: open d': '1zgl6sb2qu4g',
    'chord|frets: 200000\ntuning: open d\ncaption: fingering\nlabels: notes': '1npkpiunsk8uz',
    'chord|G\nvoicings: 2\ntuning: open d': '1lzu73d6jk9l9',
    'chord|C\ntriads: 1-3\ntuning: open d': '4sxcd0woxevu',
    'strum|tuning: open d\nchord: G\nD D U U D U': '1q7vnxseeitau',
    "picking|tuning: open d\nchord: G\np i m a p' i m a": '35ju79zn3uug5',
    'progression|G C D G\ntuning: open d': '3124idmhhtzxt',
    'fretboard|scale: G major\ntuning: open e': '35lkzsnpr5jzh',
    'fretboard|notes: E G B\ntuning: open e\nfrets: 0-5': 'cy3kxp373a3m',
    'chord|frets: 000000\ntuning: open e': '311ne9oavvst5',
    'chord|frets: 200000\ntuning: open e\ncaption: fingering\nlabels: notes': '39i4gt91tf8ky',
    'chord|G\nvoicings: 2\ntuning: open e': 'hbfiq2cpj1kd',
    'chord|C\ntriads: 1-3\ntuning: open e': '2wtkvbg12t0re',
    'strum|tuning: open e\nchord: G\nD D U U D U': '1q7vnxseeitau',
    "picking|tuning: open e\nchord: G\np i m a p' i m a": 'h9qs0wujmcbq',
    'progression|G C D G\ntuning: open e': 'oooqjiavlbnp',
    'fretboard|scale: G major\ntuning: open c': '3tzeeijsdrg2v',
    'fretboard|notes: E G B\ntuning: open c\nfrets: 0-5': 'm3j56eejt509',
    'chord|frets: 000000\ntuning: open c': '18wiv0e0mti39',
    'chord|frets: 200000\ntuning: open c\ncaption: fingering\nlabels: notes': '1h2stroyxkej4',
    'chord|G\nvoicings: 2\ntuning: open c': '1bxcbani2uth1',
    'chord|C\ntriads: 1-3\ntuning: open c': '4k7mrhk3c5pc',
    'strum|tuning: open c\nchord: G\nD D U U D U': '2rk2x4b3jzx2t',
    "picking|tuning: open c\nchord: G\np i m a p' i m a": '22jt3i18catsj',
    'progression|G C D G\ntuning: open c': 'iod8i2yec6m1',
    'fretboard|scale: G major\ntuning: open a': '1xb323efvfkc7',
    'fretboard|notes: E G B\ntuning: open a\nfrets: 0-5': '1t8mnly22nfl',
    'chord|frets: 000000\ntuning: open a': '5ju29nrbnyob',
    'chord|frets: 200000\ntuning: open a\ncaption: fingering\nlabels: notes': '20qig4yvcnu6q',
    'chord|G\nvoicings: 2\ntuning: open a': '35h1trlmcrrnb',
    'chord|C\ntriads: 1-3\ntuning: open a': '1vty056ond2td',
    'strum|tuning: open a\nchord: G\nD D U U D U': '2xval1u2e74p1',
    "picking|tuning: open a\nchord: G\np i m a p' i m a": 'aedm4xdlc433',
    'progression|G C D G\ntuning: open a': '1smoaxv4h01ib',
    'fretboard|scale: G major\ntuning: half step down': '3q5fvw4rkwtfk',
    'fretboard|notes: E G B\ntuning: half step down\nfrets: 0-5': '3dxgmmvsps1zd',
    'chord|frets: 000000\ntuning: half step down': '34h76tyhxh9ii',
    'chord|frets: 200000\ntuning: half step down\ncaption: fingering\nlabels: notes':
        '2j24oyklp7pzd',
    'chord|G\nvoicings: 2\ntuning: half step down': 'diu1dglgq9el',
    'chord|C\ntriads: 1-3\ntuning: half step down': '23r6boxqxumog',
    'strum|tuning: half step down\nchord: G\nD D U U D U': '2rlw67x9b5i6u',
    "picking|tuning: half step down\nchord: G\np i m a p' i m a": 'sr3gghnr49ne',
    'progression|G C D G\ntuning: half step down': '1ina5lfixgpi2',
    'fretboard|scale: G major\ntuning: whole step down': '25x36gjrqm6a9',
    'fretboard|notes: E G B\ntuning: whole step down\nfrets: 0-5': '17fa50srcimoi',
    'chord|frets: 000000\ntuning: whole step down': '2wam1uzq7ikoo',
    'chord|frets: 200000\ntuning: whole step down\ncaption: fingering\nlabels: notes':
        '2h2ecikf23olw',
    'chord|G\nvoicings: 2\ntuning: whole step down': '3lv0afymll3kw',
    'chord|C\ntriads: 1-3\ntuning: whole step down': '1p73djfxaxk9m',
    'strum|tuning: whole step down\nchord: G\nD D U U D U': '2tvuvuhhvcl2x',
    "picking|tuning: whole step down\nchord: G\np i m a p' i m a": '24tv1ta5hbzty',
    'progression|G C D G\ntuning: whole step down': 'ii8g2f06fzs2',
    'fretboard|scale: G major\ntuning: modal c6': '3t673j6g53kvp',
    'fretboard|notes: E G B\ntuning: modal c6\nfrets: 0-5': '3q548m2g7gbgq',
    'chord|frets: 000000\ntuning: modal c6': '2lzftqtm2vhpp',
    'chord|frets: 200000\ntuning: modal c6\ncaption: fingering\nlabels: notes': '1jfj5frgie9u6',
    'chord|G\nvoicings: 2\ntuning: modal c6': '5yev1rwqm3gz',
    'chord|C\ntriads: 1-3\ntuning: modal c6': '4k7mrhk3c5pc',
    'strum|tuning: modal c6\nchord: G\nD D U U D U': '2m34plcr9ie3y',
    "picking|tuning: modal c6\nchord: G\np i m a p' i m a": 'q14di4zkhihj',
    'progression|G C D G\ntuning: modal c6': '1vpit5g5vz4js',
    'fretboard|scale: G major\ntuning: c6': '3t673j6g53kvp',
    'fretboard|notes: E G B\ntuning: c6\nfrets: 0-5': '3q548m2g7gbgq',
    'chord|frets: 000000\ntuning: c6': '2lzftqtm2vhpp',
    'chord|frets: 200000\ntuning: c6\ncaption: fingering\nlabels: notes': '1jfj5frgie9u6',
    'chord|G\nvoicings: 2\ntuning: c6': '5yev1rwqm3gz',
    'chord|C\ntriads: 1-3\ntuning: c6': '4k7mrhk3c5pc',
    'strum|tuning: c6\nchord: G\nD D U U D U': '2m34plcr9ie3y',
    "picking|tuning: c6\nchord: G\np i m a p' i m a": 'q14di4zkhihj',
    'progression|G C D G\ntuning: c6': '1vpit5g5vz4js',
    'fretboard|scale: G major\ntuning: bass': '3e6egkkvdcqop',
    'fretboard|notes: E G B\ntuning: bass\nfrets: 0-5': '3s58a4l4osltp',
    'chord|frets: 0000\ntuning: bass': '12xorh8at8k0d',
    'chord|frets: 2000\ntuning: bass\ncaption: fingering\nlabels: notes': '3od4fh9cpl9a5',
    'chord|G\nvoicings: 2\ntuning: bass': '27biey3gbxfg8',
    'chord|C\ntriads: 1-3\ntuning: bass': 'qrmyv3diektx',
    'strum|tuning: bass\nchord: G\nD D U U D U': '1nrn68luwgubb',
    "picking|tuning: bass\nchord: G\np i m a p' i m a": '2ki3gxavjkqs0',
    'progression|G C D G\ntuning: bass': '8o5zmo9n4l86',
    'fretboard|scale: G major\ntuning: ukulele': '18cywf4u4uxer',
    'fretboard|notes: E G B\ntuning: ukulele\nfrets: 0-5': '1obovi4ghyufa',
    'chord|frets: 0000\ntuning: ukulele': '2mm7jsz4xsqs1',
    'chord|frets: 2000\ntuning: ukulele\ncaption: fingering\nlabels: notes': 'cu2o0j2mifyv',
    'chord|G\nvoicings: 2\ntuning: ukulele': '2r2xszajbmu91',
    'chord|C\ntriads: 1-3\ntuning: ukulele': '1fcwrdt0kwc36',
    'strum|tuning: ukulele\nchord: G\nD D U U D U': '32zqgg7dmpqp9',
    "picking|tuning: ukulele\nchord: G\np i m a p' i m a": '12zyoeohe6rj6',
    'progression|G C D G\ntuning: ukulele': '2ioy9ns782bxr'
}

afterEach(() => {
    document.body.innerHTML = ''
})

describe('the tunings of origin/main', () => {
    const blocksOf = (name: string) => pinSources(name, parseTuning(name)!.length)

    it.each(OLD_NAMES)('draw every block as before: %s', (name) => {
        for (const [language, source] of blocksOf(name)) {
            const host = document.body.appendChild(document.createElement('div'))
            const { el } = renderBlock(language, source, host)
            const key = `${language}|${source}`
            const hash = Bun.hash(normalized(el.outerHTML)).toString(36)
            expect([key, hash]).toEqual([key, ON_MAIN[key]!])
            document.body.innerHTML = ''
        }
    })

    it('are all drawn above, each block that has a hash', () => {
        expect(OLD_NAMES.flatMap(blocksOf)).toHaveLength(Object.keys(ON_MAIN).length)
    })
})
