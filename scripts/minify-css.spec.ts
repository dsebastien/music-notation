import { describe, expect, it } from 'bun:test'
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

    it('joins what a comment alone separated, as the browser does', () => {
        expect(minifyCss('.a/* x */.b { color: red }')).toBe('.a.b{color:red}')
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

    it('makes the library stylesheet shorter without a comment left', async () => {
        const source = await Bun.file(new URL('../src/styles.css', import.meta.url)).text()
        const minified = minifyCss(source)
        expect(minified.length).toBeLessThan(source.length * 0.6)
        expect(minified).not.toContain('/*')
        expect(minified.match(/\{/g)?.length).toBe(
            source.replace(/\/\*[\s\S]*?\*\//g, '').match(/\{/g)?.length
        )
    })
})
