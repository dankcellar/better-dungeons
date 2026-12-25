# Skill: Release And Compatibility

## Use This Skill When

- Modifying exports, package metadata, or repository distribution files.
- Preparing changes that affect downstream consumers.

## Public Surface To Protect

- Default export: createDungeon.
- Named export: createDungeonSteps.
- Output object shape used by consumers:
  - grid
  - rooms
  - roomNames
  - roomThemes
  - roomIndexes
  - roomCenters
  - connectedRooms
  - paths
  - mainPath

## Packaging Constraints

- Keep package.json exports and files list aligned with actual shipped files.
- Keep module type and entry points unchanged unless explicitly requested.
- Do not raise the Node engine constraint without need. npm silently installs the broken 3.1.1 on Node versions that a newer release excludes.
- Keep better-dungeons.d.ts aligned with the exports and the output object.

## Release Safety Checklist

- No accidental breaking rename in exported symbols.
- README usage imports still valid.
- LICENSE and metadata remain intact.
- Docs references still point to existing behavior.

## Versioning Guidance

- Patch: internal behavior fixes with same API.
- Minor: additive behavior or new options with backward compatibility.
- Major: breaking API or output contract changes.
