# AGENTS.md

`@dsebastien/music-notation`: parsers and renderers for music notation blocks (chord diagrams, keyboards, fretboards, ChordPro charts; tabs and scores with alphaTab in 0.5). Consumed through npm by the Music Practice Obsidian plugin (`github.com/dsebastien/obsidian-music-practice`) and by the notes website (`github.com/dsebastien/dsebastien-website`, notes.dsebastien.net), and by Obsidian Publish sites through the browser bundle on jsDelivr.

## Session-start checklist

1. `documentation/Business Rules.md`: invariants. Never break one without the user's approval.
2. The latest `documentation/history/yyyy-mm-dd.md`.
3. Active plans in `documentation/plans/`.

## Documentation surfaces

- `README.md`: npm and GitHub landing page.
- `docs/`: user guide on GitHub Pages (block syntax, examples, playground, Publish, API). Keep in sync with every syntax change. Examples are live: after editing a ````markdown example, run `bun scripts/live-examples.ts docs/blocks.md docs/examples.md` to regenerate the raw-HTML twins the bundle draws. Never put inline scripts in docs pages: the theme compresses HTML (newlines collapse); use files under `docs/assets/js/`.
- `documentation/`: technical docs (business rules, architecture, plans, history). Plans never contain timing.

## Definition of done

- `bun run tsc`, `bun run lint` (zero warnings), `bun run test`, `bun run build` pass; new logic has `.spec.ts` coverage next to it.
- `docs/` and `README.md` reflect any change to block syntax or the API.
- Today's history file is updated.
- Visual changes are checked in a real Obsidian window (render through the bundle or the plugin's dev build) with a clipped screenshot; agents state when that check wasn't done.

## Rules

- No framework, no Obsidian dependency. Renderers take a `Document` (or a host element) and never touch the global `document` (lint enforces it): Obsidian popout windows and Publish need that.
- `renderBlock` never throws; user mistakes become an inline message saying what to write instead.
- Dependencies must be MIT-compatible, except alphaTab (MPL-2.0), which is used unmodified as a dependency. GPL packages (chordsheetjs, chordpro-parser) are excluded.
- Keep the core light: heavy data or engines (voicings, alphaTab) live behind their own entry points so consumers opt in.
- Commits: Conventional Commits, scopes `all`, `build`, `deps`, `docs`, `lib`, `release`. Never bypass hooks. End agent commits with the session line the harness provides.
- Hooks: `bun run setup` once per clone (config-based Git hooks: Prettier on staged files, commitlint).

## Releasing

1. Write the version's section in `CHANGELOG.md` (`## X.Y.Z (yyyy-mm-dd)`, plain language for users), commit, push, wait for CI to be green.
2. `gh workflow run release.yml -f version=X.Y.Z`: bumps `package.json`, commits `chore(release): X.Y.Z` and tags locally, publishes to npm with provenance (trusted publishing, no token), then pushes the commit and tag and creates the GitHub release with the browser bundle. A failed publish leaves nothing on GitHub: fix and re-run.
3. Roll out to the consumers once npm has the version: the notes website pins the exact version in `apps/site/package.json` of `dsebastien/dsebastien-website` (bump it with its lockfile on a branch, so that its CI runs the music pages before the merge), and an Obsidian Publish site pins it in its `publish.js`.
4. Bump this repo's own pins once npm has the version: the docs site (`docs/_includes/head_custom.html`, the exact `@X.Y.Z`: a range such as `@0.19` reached browsers late, through jsDelivr's and the browser's caches) and the loader examples (`VERSION` in `docs/publish.md`, `docs/websites-and-apps.md` and `README.md`). The site stayed on 0.14 through 0.15 and 0.16.
5. Purge jsDelivr's cache of the range files (`@X.Y`, for sites that load a range), or browsers get the old release for up to 12 hours: jsDelivr keeps a compressed copy apart, and a plain `curl` sees the new version while browsers don't. `curl -s https://purge.jsdelivr.net/npm/@dsebastien/music-notation@X.Y/dist/<file>` for `music-notation.publish.min.js`, `music-notation.tab.min.js` and `music-notation.css`; check with `curl -sI -H 'Accept-Encoding: br' …` (`x-jsd-version`). Readers' browsers may keep a file 7 days (`max-age`).

0.1.0 was published by hand (`npm publish --access public`): trusted publishing needs the package to exist. The npmjs.com trusted publisher is GitHub Actions, repo `dsebastien/music-notation`, workflow `release.yml`, with "npm publish" allowed (not dist-tag). `prepublishOnly` validates and builds.
