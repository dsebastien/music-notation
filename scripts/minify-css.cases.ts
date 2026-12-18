/**
 * Hard inputs for scripts/minify-css.ts, each a label and a stylesheet. For each one, the minifier
 * must give text with the same rules, or throw. Two checks read them: `minify-css.spec.ts`
 * (without a browser: the same tokens and the same rules for scripts/css-structure.ts) and
 * `scripts/check-css-rules.ts` (headless Chrome: the same `cssText` of every rule).
 */
const R = String.raw

export const MINIFY_CASES: readonly (readonly [label: string, css: string])[] = [
    // calc and math
    [
        'calc + -',
        '.a { width: calc(100% - 4px); height: calc( 1px + 2px * 3 ); margin: calc(-1 * 2px) }'
    ],
    ['calc newline', '.a { width: calc(100%\n    - 4px) }'],
    ['calc with var', '.a { width: calc(100% - var(--w)  -  2px) }'],
    ['clamp/min/max', '.a { width: clamp(1rem, 2vw + 1rem, 3rem); height: max(10px, 1em - 2px) }'],
    ['calc nested parens', '.a { width: calc((100% - 2 * 4px) / 3) }'],
    // strings and content
    ['content braces ; comment', `.a::before { content: "a  { } ; /* x */ b"; color: red }`],
    ['content single quote', `.a::before { content: 'it''s  ;{}' ; }`],
    ['content escaped quote', R`.a::before { content: "\"  \"" }`],
    ['content unicode escapes', R`.a::after { content: "\201C  \A  \00a0" ; white-space: pre }`],
    ['content counter and string', `.a::before { content: counter(item) ".  " attr(title) }`],
    ['content strings adjacent with comment', `.a::before { content: "a"/* x */"b" }`],
    ['string with newline escape', '.a::before { content: "a\\\nb" }'],
    // url
    ['url unquoted', '.a { background: url(img/a.png) no-repeat }'],
    ['url unquoted inner spaces', '.a { background-image: url(  a.png  ) }'],
    ['url quoted with spaces', `.a { background: url("a b.png"), url('c;d{e}.png') }`],
    [
        'url data uri unquoted',
        '.a { background: url(data:image/svg+xml;utf8,%3Csvg%20x=%271%27%3E) }'
    ],
    [
        'url unquoted with /*',
        '.a { background: url(x/*.png) } .b { color: red } /* c */ .d { color: blue }'
    ],
    ['url unquoted with //', '.a { background: url(https://example.com/a.png) }'],
    ['url unquoted with escaped paren', R`.a { background: url(a\(b\).png) }`],
    // attribute selectors
    ['attr quoted spaces', '.a[data-x="a  b"] .c, [title=\'x , y\'] > .d { color: red }'],
    ['attr brace in value', '[data-x="}"] { color: red } [data-y="{"] { color: blue }'],
    ['attr flags', 'a[href$=".pdf" i], [ data-x = "v" s ] { color: red }'],
    ['attr unquoted', '[data-x=a] [data-y|=b] { color: red }'],
    // logical pseudo-classes and descendants
    ['descendant :is', '.a :is(.b, .c) .d { color: red }'],
    ['not/where descendant', '.a:not(.b .c) :where(.d , .e) { color: red }'],
    ['has relative', '.a :has(> .b), .c:has( + .d ), .e:has(~ .f) { color: red }'],
    ['is then not', ':is(.a, .b) :not(.c) { color: red }'],
    [
        'nth-child spaces',
        'li:nth-child( 2n + 1 ), li:nth-child(2n - 1 of .x), li:nth-last-child(-n+3) { color: red }'
    ],
    ['pseudo-element args', '::part(foo  bar), :lang(en, fr), ::highlight(x) { color: red }'],
    ['universal', '.a * .b, .a *.c, * { color: red }'],
    // combinators
    ['combinators', '.a > .b + .c ~ .d, .e>.f, .g\n>\n.h { color: red }'],
    // nesting
    [
        'nesting',
        '.a {\n  color: red;\n  & .b { color: blue }\n  &:hover { color: green }\n  > .c { color: x }\n  .d & { color: y }\n  &.e { color: z }\n  + .f {}\n  ~ .g {}\n  color: purple;\n}'
    ],
    [
        'nesting with media',
        '.a { color: red; @media (min-width: 10px) { color: blue; & .b { color: c } } }'
    ],
    [
        'nesting type selector with colon',
        '.a { div:hover { color: red } color: blue; a:not(.x) { c: d } }'
    ],
    [
        'nesting declarations after rules',
        '.a { .b { color: red } color: blue; .c { color: x } margin: 0 }'
    ],
    // !important
    [
        'important',
        '.a { color: red !important; margin: 0 ! important; --x: 1 !important; padding: var(--p) !important }'
    ],
    // at-rules
    [
        'media and/or/not',
        '@media not screen and (min-width: 100px), print and (orientation:landscape) { .a { color: red } }'
    ],
    ['media range', '@media (width >= 600px) and (not (hover: none)) { .a { color: red } }'],
    ['media or', '@media (min-width: 1px) or (max-width:  2px) { .a { color: red } }'],
    [
        'media comment in prelude',
        '@media /* c */ screen   and (min-width: 1px) { .a { color: red } }'
    ],
    [
        'container',
        '@container card (min-width: 400px) and (not (max-width: 800px)) { .a { color: red } }'
    ],
    [
        'container or style',
        '@container (inline-size > 30em) or (orientation: portrait) { .a { color: red } } @container style(--x: 1) { .b { color: red } }'
    ],
    [
        'supports',
        '@supports not (display: grid) { .a { float: left } } @supports (display: grid) and selector(:has(a)) { .b { color: red } } @supports selector(.a  .b) { .c { color: red } }'
    ],
    [
        'layer statement and block',
        '@layer base, components;\n@layer base { .a { color: red } }\n@layer { .b { color: blue } }'
    ],
    ['layer nested in rule', '.a { @layer x { color: red } }'],
    ['statement at-rule at block end', '@media screen { @layer a, b; }\n@layer c { @layer d; }'],
    ['statement at-rule last in block no ;', '@layer c { @layer d }'],
    [
        'property',
        '@property --x { syntax: \'<length>\'; inherits: false; initial-value: 0px; }\n@property --c { syntax: "<color> | none"; inherits: true; initial-value: red }'
    ],
    [
        'font-face',
        '@font-face { font-family: "My Font"; src: url("a.woff2") format("woff2"), url(b.woff) format(\'woff\'); unicode-range: U+0000-00FF, U+0131, U+4??; font-display: swap }'
    ],
    [
        'keyframes percentages',
        '@keyframes k { 0% { opacity: 0 } 33.3% , 66% { opacity: .5 } from , to { opacity: 1 } }'
    ],
    ['keyframes with var', '@keyframes k2 { 50% { transform: translateX( var(--x , 2px) ) } }'],
    ['scope', '@scope (.a) to (.b) { .c { color: red } :scope > .d { color: blue } }'],
    ['starting-style', '.a { transition: opacity 1s; @starting-style { opacity: 0 } }'],
    ['page with margin box', '@page :first { margin: 1in; @top-center { content: "x  y" } }'],
    ['counter-style', '@counter-style x { system: cyclic; symbols: "*" "\u2020"; suffix: " "; }'],
    [
        'charset and namespace',
        '@namespace svg url(http://www.w3.org/2000/svg);\nsvg|a { color: red }'
    ],
    // custom properties
    ['custom empty with space', '.a { --x: ; color: red }'],
    ['custom empty no space', '.a { --x:; color: red }'],
    ['custom empty last', '.a { color: red; --x: ; }'],
    ['custom empty last no ;', '.a { color: red; --x: }'],
    ['custom JSON-like', '.a { --c: {"a": [1, 2], "b": "x;y"}; color: red }'],
    ['custom block value', '.a { --y: { a: b; c: d }; color: red }'],
    ['custom brackets', '.a { --d: [ 1 , 2 ]; --e:   a    b  ; }'],
    ['custom with comment', '.a { --h: /* c */ x; --i: a /* c */ b }'],
    ['custom escaped semicolon at end', R`.a { --x: a\; }`],
    ['custom escaped semicolon not at end', R`.a { --x: a\;; color: red }`],
    // grid
    [
        'grid-template-areas',
        '.a { grid-template-areas: "a a  b"\n    "c . d"; grid-template-columns: [full-start] 1fr [main-start] minmax(0,  60ch) [main-end] }'
    ],
    // unicode escapes in selectors and idents
    ['escape class one space', R`.\31 0 { color: red }`],
    ['escape class two spaces (descendant)', R`.\31  .b { color: red }`],
    ['escape class two spaces then type', R`.\31  a { color: red }`],
    ['escape class newline', '.\\31\n.b { color: red }'],
    ['escape colon class', R`.a\:hover, .\@x { color: red }`],
    ['escaped comma then space', R`.a\, .b { color: red }`],
    ['escape in value ident two spaces', R`.a { font-family: \5FAE\8F6F  Foo, sans-serif }`],
    ['escape icon content', R`.a::before { content: "\f101" }`],
    // comments in odd places
    ['comment between value tokens no space', '.a { margin: 1px/* c */2px }'],
    ['comment between value tokens with space', '.a { margin: 1px /* c */ 2px }'],
    ['comment before ;', '.a { color: red/**/; margin: 0/**/auto }'],
    ['comment between idents in value', '.a { border: solid/**/red }'],
    ['comment between type selectors', 'div/**/span { color: red }'],
    ['comment between class and type', '.a/**/span { color: red }'],
    ['comment in property name', '.a { color/**/: red }'],
    ['kept comment', '/*! kept */ .a { color: red }'],
    ['unterminated comment', '.a { color: red } /* open'],
    // numbers
    [
        'numbers',
        '.a { opacity: 0.5; opacity: +.5; width: 1e3px; z-index: +1; line-height: -.5e-1; margin: -0.0px }'
    ],
    ['unit after space', '.a { width: 10 px; margin: 1 em }'],
    ['minus spaced', '.a { margin: - 1px; width: calc(1px -2px) }'],
    ['plus after ident', '.a { animation: x 1s infinite +1 }'],
    // white space kinds
    ['tabs and CRLF', '.a,\r\n\t.b\t{\r\n\tcolor:\tred;\r\n\tmargin:\t0\t\tauto;\r\n}\r\n'],
    ['nbsp in ident', '.a { font-family: Foo\u00a0Bar }'],
    ['nbsp in selector', '.a\u00a0b { color: red }'],
    ['form feed', '.a\f.b { color: red }'],
    // values Chrome keeps as written
    ['env fallback', '.a { padding: env(safe-area-inset-top,  20px) }'],
    ['attr typed', '.a { width: attr(data-w  type(<length>), 10px) }'],
    [
        'color-mix',
        '.a { color: color-mix(in srgb, red  50%, blue); background: rgb( 0  0 0 / 50% ) }'
    ],
    ['font shorthand', '.a { font: italic  12px/1.5  "Helvetica Neue",  sans-serif }'],
    ['if()', '.a { color: if(style(--x: 1): red; else: blue) }'],
    // structure
    ['empty rules', '.a {} .b { ; ; } .c { /* x */ }'],
    ['stray semicolons', '.a { color: red;; ; margin: 0;; }'],
    ['top-level stray ;', '.a { color: red }; .b { color: blue }'],
    ['missing last brace', '.a { color: red'],
    ['value with braces in normal property', '.a { color: {red}; margin: 0 }'],
    // split variants of cases whose source was invalid as a whole
    ['attr flag i', 'a[href$=".pdf" i] { color: red }'],
    ['attr spaces inside brackets', '[ data-x = "v" ] .b { color: red }'],
    ['part', ':host::part(foo  bar) { color: red }'],
    ['lang list', ':lang(en, fr) .a { color: red }'],
    ['highlight', '::highlight(x) { color: red }'],
    // impact on what follows
    ['escaped ; at end, then a rule', R`.a { --x: a\; } .b { color: red } .c { color: blue }`],
    ['escaped ; at end of var() value, then a rule', R`.a { --x: var(--y, \;) } .b { color: red }`],
    [
        'comment glued in a real-looking rule',
        '.mn-a {\n    margin: 0 auto/* centred */;\n    padding: 4px/* top */8px;\n    grid-template-columns: 1fr/* 2fr */auto;\n}'
    ],
    ['comment glued in a selector list', '.mn-a,/* b */.mn-c .d/* e */span { color: red }'],
    [
        'url unquoted /* then more rules',
        '.a { mask: url(icons/*/x.svg) } .b { color: red } .c { color: blue } /* end */ .d { color: green }'
    ],
    ['hex escape then one space then ident in value', R`.a { font-family: \31 23 }`],
    ['hex escape CRLF', '.\\31\r\n.b { color: red }'],
    // added with the fixes of the review
    ['escaped space at the end of a value', R`.a { --x: a\  } .b { color: red }`],
    ['escaped space at the end of a selector', R`.a\  { color: red } .b { color: blue }`],
    ['comment between a number and a sign', '.a { --n: 1e/**/+2; margin: 1e/**/+2px }'],
    ['comment between an ident and a paren', '.a { color: rgb/**/(1 2 3) }'],
    ['comment between a dash and a greater-than', '.a { --x: --/**/> }'],
    ['url written with an escape', R`.a { background: \75 rl(x/*y.png) } .b { color: red }`],
    ['at-keyword before url', '@url(x/*y) { .a { color: red } } .b { color: blue }'],
    ['hash before url', '.a { --x: #url(x/*y) } .b { color: red }'],
    ['stray ; at the top, then a rule', '@layer a;; .b { color: red } .c { color: blue }'],
    ['stray ; at the start', '; .a { color: red } .b { color: blue }'],
    ['stray ; in @media', '@media screen { .a { color: red } ; .b { color: blue } }'],
    ['custom property with a block then a rule', '.a { --y: { b: c } d; } .e { color: red }'],
    ['nested rule with a custom-looking selector', '.a { --x:hover { color: red } color: blue }'],
    ['statement at-rule with a colon', '@import url(x.css) supports(display: grid) screen;'],
    ['dashed function kept', '.a { color: --my-fn( 1 ,  2 ) }'],
    ['nbsp around a comma in a selector', '.a\u00a0, .b { color: red }'],
    ['comment glued to a combinator', '.a/**/>/**/.b, .c/**/~/**/.d { color: red }']
]

/** Inputs the minifier must refuse (an error that names where), each a label and a stylesheet. */
export const MINIFY_REFUSED: readonly (readonly [label: string, css: string])[] = [
    ['a line break in a string', '.a::before { content: "a\nb" } .b { color: red }'],
    ['a backslash before a line break', '.a { --x: a\\\n} .b { color: red }']
]
