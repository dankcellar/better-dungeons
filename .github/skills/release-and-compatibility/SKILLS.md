# Skill: Release And Compatibility

## Use This Skill When

- Modifying exports, package metadata, or repository distribution files.
- Preparing changes that affect downstream consumers.

## Public Surface To Protect

- Named exports: createDungeon, createDungeonSteps, THEMES, LAYOUTS and TILES. There is no default export.
- The options and the properties of a dungeon in index.d.ts.
- A dungeon is plain data that survives JSON and structuredClone().

## Packaging Constraints

- Everything that is published is listed under files in package.json. Check it with `npm pack --dry-run`.
- types comes before default in exports.
- Do not raise the Node engine constraint without need. npm silently installs the broken 3.1.1 on Node versions that a newer release excludes.

## Release Safety Checklist

- The version in package.json and package-lock.json is one that is not on npm yet.
- CHANGELOG.md describes the version, with what to change for a major one.
- `npm test` passes. It also runs before every `npm publish`.

## Versioning Guidance

- Patch: fixes that keep the dungeon of every seed.
- Minor: new options or properties, or new dungeons for the same seeds.
- Major: breaking API or output contract changes.
