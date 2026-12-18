import { describe, expect, it } from 'bun:test'
import { cssStructure, cssTokens } from './css-structure.ts'

const types = (css: string) => cssTokens(css).map((token) => `${token.type} ${token.text}`)

describe('cssTokens', () => {
    it('drops comments: they separate tokens but are none', () => {
        expect(types('1px/**/2px')).toEqual(['dimension 1px', 'dimension 2px'])
        expect(types('1px2px')).toEqual(['dimension 1px2px'])
        expect(types('div/**/span')).toEqual(['ident div', 'ident span'])
    })

    it('reads numbers, signs and exponents as CSS does', () => {
        expect(types('1e+2')).toEqual(['number 1e+2'])
        expect(types('1e/**/+2')).toEqual(['dimension 1e', 'number +2'])
        expect(types('-.5e-1 +.5 10%')).toEqual([
            'number -.5e-1',
            'ws  ',
            'number +.5',
            'ws  ',
            'percentage 10%'
        ])
    })

    it('reads escapes: up to six hex digits and one white space', () => {
        expect(types('.\\31  .b')).toEqual(['delim .', 'ident \\31 ', 'ws  ', 'delim .', 'ident b'])
        expect(types('.a\\, .b')).toEqual(['delim .', 'ident a\\,', 'ws  ', 'delim .', 'ident b'])
        expect(types('a\\\nb')).toEqual(['ident a', 'delim \\', 'ws \n', 'ident b'])
    })

    it('reads an unquoted url as one token, comment marks included', () => {
        expect(types('url(x/*.png) a')).toEqual(['url url(x/*.png)', 'ws  ', 'ident a'])
        expect(types('\\75 rl(x/*y)')).toEqual(['url \\75 rl(x/*y)'])
        expect(types('url( "a")')).toEqual(['function url(', 'ws  ', 'string "a"', ') )'])
        expect(types('@url(x)')).toEqual(['at-keyword @url', '( (', 'ident x', ') )'])
        expect(types('url(a b)')).toEqual(['bad-url url(a b)'])
    })

    it('ends a string at a line break (a bad string)', () => {
        expect(types('"a\nb"')).toEqual(['bad-string "a', 'ws \n', 'ident b', 'string "'])
    })

    it('takes U+00A0 as a name character, not white space', () => {
        expect(types('Foo\u00a0Bar')).toEqual(['ident Foo\u00a0Bar'])
    })
})

describe('cssStructure', () => {
    it('lists rules and declarations with their depth', () => {
        expect(
            cssStructure('.a, .b { color: red; & .c { margin: 0  auto } }\n@media (x: 1) { .d {} }')
        ).toEqual([
            '0 R [".","a",",",".","b"]',
            '1 D color: ["red"]',
            '1 R ["&"," ",".","c"]',
            '2 D margin: ["0"," ","auto"]',
            '0 @media ["(","x",":"," ","1",")"] {',
            '1 R [".","d"]'
        ])
    })

    it('ignores the white space a browser ignores, and keeps the rest', () => {
        expect(cssStructure('.a  ,  .b{color :  red ;}')).toEqual(cssStructure('.a,.b{color:red}'))
        expect(cssStructure('.a .b{}')).not.toEqual(cssStructure('.a.b{}'))
        expect(cssStructure('.a{margin:0 auto}')).not.toEqual(cssStructure('.a{margin:0auto}'))
    })

    it('tells a nested rule from a declaration as CSS Syntax 3 does', () => {
        expect(cssStructure('.a { a:hover { color: red } color: blue }')).toEqual([
            '0 R [".","a"]',
            '1 R ["a",":","hover"]',
            '2 D color: ["red"]',
            '1 D color: ["blue"]'
        ])
    })

    it('keeps a block in a custom property value, and drops a custom-looking rule', () => {
        expect(cssStructure('.a { --y: { b: c }; color: red }')).toEqual([
            '0 R [".","a"]',
            '1 D --y: ["{"," ","b",":"," ","c"," ","}"]',
            '1 D color: ["red"]'
        ])
        expect(cssStructure('--x: a { b: c } .d {}')).toEqual(['0 R [".","d"]'])
    })

    it('sees what an escape before a closing brace swallows', () => {
        expect(cssStructure('.a { --x: a\\; } .b { c: d }')).toHaveLength(4)
        expect(cssStructure('.a { --x: a\\} .b { c: d }')).toHaveLength(2)
    })

    it('keeps a stray semicolon at the top level in the next prelude', () => {
        expect(cssStructure('@layer a;; .b { c: d }')).toEqual([
            '0 @layer ["a"];',
            '0 R [";",".","b"]',
            '1 D c: ["d"]'
        ])
    })
})
