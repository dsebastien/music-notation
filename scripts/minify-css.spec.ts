import { describe, expect, it } from 'bun:test'
import { cssStructure } from './css-structure.ts'
import { MINIFY_CASES, MINIFY_REFUSED } from './minify-css.cases.ts'
import { minifyCss } from './minify-css.ts'

describe('minifyCss', () => {
    it('drops comments, the white space around braces and semicolons, and the last semicolon', () => {
        expect(
            minifyCss(`/* head */
.a,
.b {
    color: red; /* why */
    margin: 0   auto;
}
`)
        ).toBe('.a,.b{color:red;margin:0 auto}')
    })

    it('keeps the white space that means something: descendants, calc', () => {
        expect(minifyCss('.a .b {\n    width: calc(100%   +  4px);\n}')).toBe(
            '.a .b{width:calc(100% + 4px)}'
        )
        expect(minifyCss('.a :focus-visible { outline: 2px solid red }')).toBe(
            '.a :focus-visible{outline:2px solid red}'
        )
    })

    it('copies an at-rule prelude as it is, its ends trimmed', () => {
        expect(minifyCss('@container mn-tab (max-width: 520px) {\n    .a { gap: 2px }\n}')).toBe(
            '@container mn-tab (max-width: 520px){.a{gap:2px}}'
        )
        expect(
            minifyCss(
                '@supports (color: color-mix(in srgb, red 50%, blue)) /* x */ {\n.a { b: c }\n}'
            )
        ).toBe('@supports (color: color-mix(in srgb, red 50%, blue)){.a{b:c}}')
        expect(minifyCss('@keyframes spin {\n    to { rotate: 1turn; }\n}')).toBe(
            '@keyframes spin{to{rotate:1turn}}'
        )
    })

    it('copies a value with env() or attr() as it is, as Chrome keeps it', () => {
        expect(minifyCss('.a { padding: env(safe-area-inset-top,  20px) }')).toBe(
            '.a{padding:env(safe-area-inset-top,  20px)}'
        )
        expect(minifyCss('.a { width: attr(data-w  type(<length>), 10px) }')).toBe(
            '.a{width:attr(data-w  type(<length>), 10px)}'
        )
    })

    it('copies a block in a custom property value as it is', () => {
        expect(minifyCss('.a { --y: { a: b;  c: d }; color: red }')).toBe(
            '.a{--y:{ a: b;  c: d };color:red}'
        )
        expect(minifyCss('.a { --c: {"a": [1, 2]} } .b { color: red }')).toBe(
            '.a{--c:{"a": [1, 2]}}.b{color:red}'
        )
    })

    it('copies a custom property and a value with var() as they are, their ends trimmed', () => {
        expect(minifyCss('.a {\n    --x:  var(--y, #fff) ;\n    --z: 1px   2px;\n}')).toBe(
            '.a{--x:var(--y, #fff);--z:1px   2px}'
        )
        expect(minifyCss('.a { grid: repeat(\n    auto-fill,\n    var(--w)\n); color: red }')).toBe(
            '.a{grid:repeat(\n    auto-fill,\n    var(--w)\n);color:red}'
        )
    })

    it('copies strings as they are, comment marks and spaces included', () => {
        expect(minifyCss(".a::after { content: ' ·  /* not a comment */ ;' }")).toBe(
            ".a::after{content:' ·  /* not a comment */ ;'}"
        )
        expect(minifyCss('.a[title="x , y"] { content: "it\\"s  {" }')).toBe(
            '.a[title="x , y"]{content:"it\\"s  {"}'
        )
    })

    it('keeps an escaped character and the space after it', () => {
        expect(minifyCss('.a\\ b  .c { color: red }')).toBe('.a\\ b .c{color:red}')
    })

    it('keeps an empty comment where a comment alone separated two tokens', () => {
        // A comment separates tokens: `1px/**/2px` is two numbers, `1px2px` one.
        expect(minifyCss('.a { margin: 1px/* c */2px }')).toBe('.a{margin:1px/**/2px}')
        expect(minifyCss('.a { border: solid/**/red; margin: 0/* x *//* y */auto }')).toBe(
            '.a{border:solid/**/red;margin:0/**/auto}'
        )
        expect(minifyCss('div/**/span, .a/* x */.b { color: red }')).toBe(
            'div/**/span,.a/**/.b{color:red}'
        )
        expect(minifyCss('.a { --n: 1e/**/+2; color: rgb/**/(1 2 3) }')).toBe(
            '.a{--n:1e/**/+2;color:rgb/**/(1 2 3)}'
        )
        // Next to a comma, a colon, a semicolon, a bracket or a string, nothing can join.
        expect(minifyCss('.a,/* b */.c { color/**/: red/**/; content: "a"/**/"b" }')).toBe(
            '.a,.c{color:red;content:"a""b"}'
        )
    })

    it('ends a block after an escaped character with its semicolon kept', () => {
        expect(minifyCss('.a { --x: a\\; } .b { color: red }')).toBe('.a{--x:a\\;}.b{color:red}')
        expect(minifyCss('.a { --x: a\\  } .b { color: red }')).toBe('.a{--x:a\\ }.b{color:red}')
        expect(minifyCss('.a\\  { color: red }')).toBe('.a\\ {color:red}')
    })

    it('copies an unquoted url() as it is, comment marks included', () => {
        expect(minifyCss('.a { mask: url(icons/*/x.svg) } .b { color: red } /* c */')).toBe(
            '.a{mask:url(icons/*/x.svg)}.b{color:red}'
        )
        expect(minifyCss('.a { b: \\75 rl(x/*y) } .c { d: e }')).toBe('.a{b:\\75 rl(x/*y)}.c{d:e}')
        expect(minifyCss('.a { b: url( "x" ) }')).toBe('.a{b:url( "x" )}')
    })

    it('keeps the white space that ends a hex escape, and one more space', () => {
        expect(minifyCss('.\\31  .b { color: red }')).toBe('.\\31  .b{color:red}')
        expect(minifyCss('.a { font-family: \\5FAE\\8F6F  Foo }')).toBe(
            '.a{font-family:\\5FAE\\8F6F  Foo}'
        )
        expect(minifyCss('.\\31 0 { color: red }')).toBe('.\\31 0{color:red}')
    })

    it('keeps the space after an escaped comma', () => {
        expect(minifyCss('.a\\, .b { color: red }')).toBe('.a\\, .b{color:red}')
    })

    it('takes only CSS white space as white space (not U+00A0)', () => {
        expect(minifyCss('.a { font-family: Foo\u00a0Bar }')).toBe('.a{font-family:Foo\u00a0Bar}')
        expect(minifyCss('.a\u00a0b, .c\u00a0 { color: red }')).toBe(
            '.a\u00a0b,.c\u00a0{color:red}'
        )
        expect(minifyCss('.a {\tcolor:\r\n\fred }')).toBe('.a{color:red}')
    })

    it('keeps stray semicolons where they change the rules', () => {
        // At the top level and in an at-rule's block, a stray `;` starts the next rule's prelude.
        expect(minifyCss('@layer a;; .b { c: d }')).toBe('@layer a;;.b{c:d}')
        expect(minifyCss('@media x { .a { b: c } ; .d { e: f } }')).toBe(
            '@media x{.a{b:c};.d{e:f}}'
        )
        // In a style rule's block, it goes.
        expect(minifyCss('.a { ; b: c;; ; d: e; }')).toBe('.a{b:c;d:e}')
    })

    it('refuses what it cannot copy safely, and says where', () => {
        expect(() => minifyCss('.a { content: "a\nb" }', 'x.css')).toThrow(
            'x.css: a line break in a string at line 1, column 17'
        )
        expect(() => minifyCss('.a {\n  --x: a\\\n}')).toThrow(
            'a backslash before a line break at line 2, column 9'
        )
    })

    it('tells a nested rule with a pseudo-class from a declaration', () => {
        expect(minifyCss('@media (x: 1) {\n    .a:hover,\n    .b { c: d }\n}')).toBe(
            '@media (x: 1){.a:hover,.b{c:d}}'
        )
    })

    it('leaves a minified stylesheet as it is', () => {
        const once = minifyCss('.a, .b { color: red; }\n@media (x: 1) { .c { --v: a, b } }')
        expect(once).toBe('.a,.b{color:red}@media (x: 1){.c{--v:a, b}}')
        expect(minifyCss(once)).toBe(once)
    })

    it('makes the library stylesheet shorter, with its comments gone', async () => {
        const source = await Bun.file(new URL('../src/styles.css', import.meta.url)).text()
        const minified = minifyCss(source)
        expect(minified.length).toBeLessThan(source.length * 0.6)
        // Only the empty comments that keep two tokens apart may stay.
        expect(minified.replaceAll('/**/', '')).not.toContain('/*')
    })
})

/**
 * The guard without a browser: the minified text must have the same rules and declarations, made
 * of the same tokens, as the source (scripts/css-structure.ts, its own reading of CSS Syntax 3),
 * and minify to itself. What a browser keeps, and the `cssText` it gives, is checked in Chrome by
 * scripts/check-css-rules.ts.
 */
describe('minifyCss keeps the rules (structure guard)', () => {
    const same = (css: string) => {
        const minified = minifyCss(css)
        expect(cssStructure(minified)).toEqual(cssStructure(css))
        expect(minifyCss(minified)).toBe(minified)
    }

    it('on the library stylesheet', async () => {
        const source = await Bun.file(new URL('../src/styles.css', import.meta.url)).text()
        const structure = cssStructure(source)
        // The guard reads the whole sheet: rules and declarations at every depth.
        expect(structure.filter((line) => / R /.test(line)).length).toBeGreaterThan(300)
        expect(structure.filter((line) => / D /.test(line)).length).toBeGreaterThan(800)
        same(source)
    })

    for (const [label, css] of MINIFY_CASES) it(label, () => same(css))

    for (const [label, css] of MINIFY_REFUSED)
        it(`refuses ${label}`, () =>
            expect(() => minifyCss(css)).toThrow(/ at line \d+, column \d+/))
})
