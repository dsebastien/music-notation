import { describe, expect, it } from 'bun:test'
import { cascade } from './css-cascade.fixture.js'

describe('the cascade fixture', () => {
    const page = () => {
        const doc = document.implementation.createHTMLDocument('page')
        doc.body.innerHTML = '<div class="a"><button class="b" id="c">x</button></div>'
        return doc.querySelector('button')!
    }
    const offset = (css: string, when: string[] = [], states: ('focus' | 'hover')[] = []) =>
        cascade(css, page(), ['outline-offset'], when, states)['outline-offset']?.value

    it('takes the most specific rule, then the last one, then an important one', () => {
        expect(offset('.a .b { outline-offset: 1px } .b { outline-offset: 2px }')).toBe('1px')
        expect(offset('.b { outline-offset: 1px } button.b { outline-offset: 2px }')).toBe('2px')
        expect(offset('.b { outline-offset: 1px } .b { outline-offset: 2px }')).toBe('2px')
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

    it('reads an at-rule only in the case it names, and @supports always', () => {
        const css =
            '.b { outline-offset: 1px } @media (pointer: coarse) { .b { outline-offset: 2px } }'
        expect(offset(css)).toBe('1px')
        expect(offset(css, ['(pointer: coarse)'])).toBe('2px')
        expect(offset('@supports (color: red) { .b { outline-offset: 3px } }')).toBe('3px')
        const nested =
            '@media (pointer: coarse) { @container t (max-width: 9px) { .b { outline-offset: 4px } } }'
        expect(offset(nested, ['(pointer: coarse)'])).toBeUndefined()
        expect(offset(nested, ['(pointer: coarse)', 't (max-width: 9px)'])).toBe('4px')
    })

    it('matches the states it is given, with their weight, on the element and focus-within above it', () => {
        const css = '.b:focus { outline-offset: 1px } .a:focus-within .b { outline-offset: 2px }'
        expect(offset(css)).toBeUndefined()
        expect(offset(css, [], ['focus'])).toBe('2px')
        expect(offset('.b:hover { outline-offset: 1px }', [], ['focus'])).toBeUndefined()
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
