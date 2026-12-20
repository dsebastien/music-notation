import { describe, expect, it } from 'bun:test'
import { atRules, cascade } from './css-cascade.fixture.js'

describe('the cascade fixture', () => {
    const page = () => {
        const doc = document.implementation.createHTMLDocument('page')
        doc.body.innerHTML = '<div class="a"><button class="b" id="c">x</button></div>'
        return doc.querySelector('button')!
    }
    const offset = (
        css: string,
        when: string[] = [],
        states: ('focus' | 'hover' | 'active')[] = []
    ) => cascade(css, page(), ['outline-offset'], when, states)['outline-offset']?.value

    it('takes the most specific rule, then the last one, then an important one', () => {
        expect(offset('.a .b { outline-offset: 1px } .b { outline-offset: 2px }')).toBe('1px')
        expect(offset('.b { outline-offset: 1px } button.b { outline-offset: 2px }')).toBe('2px')
        expect(offset('.b { outline-offset: 1px } .b { outline-offset: 2px }')).toBe('2px')
        // A class outweighs any number of types, even a later rule's.
        expect(offset('.b { outline-offset: 1px } div button { outline-offset: 2px }')).toBe('1px')
        expect(offset('#c { outline-offset: 1px } .a .b.b { outline-offset: 2px }')).toBe('1px')
        expect(offset('#c { outline-offset: 1px } .b { outline-offset: 2px !important }')).toBe(
            '2px'
        )
        expect(offset(':where(#c) { outline-offset: 1px } .b { outline-offset: 2px }')).toBe('2px')
        expect(offset('.b:not(#c) { outline-offset: 1px } .b { outline-offset: 2px }')).toBe('2px')
        // :is() weighs as its most specific argument, even one that doesn't match.
        expect(
            offset('.b:is(#x, button) { outline-offset: 1px } .b.b { outline-offset: 2px }')
        ).toBe('1px')
    })

    it('reads an at-rule only in the case that names its head, and @supports always', () => {
        const css =
            '.b { outline-offset: 1px } @media (pointer: coarse) { .b { outline-offset: 2px } }'
        expect(offset(css)).toBe('1px')
        expect(offset(css, ['@media (pointer: coarse)'])).toBe('2px')
        // The head as the sheet writes it: no other spacing, keyword or query.
        for (const other of [
            '(pointer: coarse)',
            '@media (pointer:coarse)',
            '@container (pointer: coarse)'
        ])
            expect(offset(css, [other])).toBe('1px')
        expect(offset('@supports (color: red) { .b { outline-offset: 3px } }')).toBe('3px')
        const nested =
            '@media (pointer: coarse) { @container t (max-width: 9px) { .b { outline-offset: 4px } } }'
        expect(offset(nested, ['@media (pointer: coarse)'])).toBeUndefined()
        expect(offset(nested, ['@media (pointer: coarse)', '@container t (max-width: 9px)'])).toBe(
            '4px'
        )
        // An unnamed container query is not a media query with the same condition.
        const unnamed = '@container (max-width: 9px) { .b { outline-offset: 5px } }'
        expect(offset(unnamed, ['@media (max-width: 9px)'])).toBeUndefined()
        expect(offset(unnamed, ['@container (max-width: 9px)'])).toBe('5px')
    })

    it('lists every @media and @container head of a sheet once, nested ones too, as written', () => {
        expect(
            atRules(
                '@media (pointer:coarse) { .b { color: red } } ' +
                    '@media not (forced-colors: active) { @container (max-width: 9px) { .b { color: red } } } ' +
                    '@supports (color: red) { .b { color: red } } @keyframes k { from { color: red } } ' +
                    '@media (pointer:coarse) { .a { color: red } }'
            )
        ).toEqual([
            '@media (pointer:coarse)',
            '@media not (forced-colors: active)',
            '@container (max-width: 9px)'
        ])
    })

    it('matches the states it is given, with their weight, on the element and focus-within above it', () => {
        const css = '.b:focus { outline-offset: 1px } .a:focus-within .b { outline-offset: 2px }'
        expect(offset(css)).toBeUndefined()
        expect(offset(css, [], ['focus'])).toBe('2px')
        expect(offset('.b:hover { outline-offset: 1px }', [], ['focus'])).toBeUndefined()
        // Hovered or pressed, its ancestors are too; focused, they are not.
        expect(offset('.a:hover .b { outline-offset: 1px }', [], ['hover'])).toBe('1px')
        expect(offset('.a:active .b { outline-offset: 1px }', [], ['active'])).toBe('1px')
        expect(offset('.a:focus .b { outline-offset: 1px }', [], ['focus'])).toBeUndefined()
        // Nothing stays marked on the page.
        const button = page()
        cascade('.b { outline-offset: 1px }', button, ['outline-offset'], [], ['focus'])
        expect(button.parentElement!.outerHTML).toBe(
            '<div class="a"><button class="b" id="c">x</button></div>'
        )
    })

    it('writes out `all` and `outline`', () => {
        const ring = (css: string) =>
            cascade(css, page(), [
                'outline-style',
                'outline-width',
                'outline-color',
                'outline-offset'
            ])
        const values = (css: string) =>
            Object.fromEntries(Object.entries(ring(css)).map(([p, w]) => [p, w.value]))
        expect(values('.b { outline: 2px solid red }')).toEqual({
            'outline-style': 'solid',
            'outline-width': '2px',
            'outline-color': 'red'
        })
        expect(
            values('.b { outline: 2px solid red; outline-offset: 1px } .b { all: unset }')
        ).toEqual({
            'outline-style': 'unset',
            'outline-width': 'unset',
            'outline-color': 'unset',
            'outline-offset': 'unset'
        })
        expect(values('.b { outline: 2px solid red } .b { outline: none }')['outline-style']).toBe(
            'none'
        )
    })
})
