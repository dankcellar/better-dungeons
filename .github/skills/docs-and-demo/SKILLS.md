# Skill: Docs And Demo Sync

## Use This Skill When

- Options, output or rules of the generator change.
- The demo in docs/ is updated.

## Sync Targets

- index.d.ts and README.md: options, properties of a dungeon and rules.
- CHANGELOG.md: every change that a user of the package can notice.
- docs/index.html: the demo page with its controls and its script.
- docs/demo-entry.js: gives the page the whole package as window.betterDungeons.

docs/bundle.js is built from docs/demo-entry.js with `npm run build:docs` and is not committed. GitHub Pages builds it on every push to master.

## Documentation Rules

- Keep terminology consistent: room, hallway, entrance, wall, main path, start, end.
- Keep tile values aligned with src/tiles.js.
- Prefer short practical examples over long conceptual text.

## Demo Change Protocol

1. Run `npm run build:docs`.
2. Open docs/index.html in a browser, also at the width of a phone.
3. Try every layout, the theme plain, one room, and an option with a wrong value.
