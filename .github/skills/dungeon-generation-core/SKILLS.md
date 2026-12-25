# Skill: Dungeon Generation Core

## Use This Skill When

- Editing fillRandom(), smoothStep(), smoothStepAroundRooms(), createRooms(), or fillWalkable().
- Changing room shape rules, room candidate selection, or smoothing behavior.

## Project-Specific Invariants

- Border cells must remain walls.
- createRooms() must produce non-overlapping room cell arrays.
- Every room must stay one connected area that fits the minimum room size, including after a cutout.
- fillRooms() projects room cells into grid tile value 2 and refreshes roomIndexes.
- smoothStepAroundRooms() should operate on wall and walkable cells without destroying room intent.
- Final createDungeonSteps() return uses fillWalkable() to normalize leftover walkable noise.

## Pre-made Rooms

- Pre-made rooms are off by default. Without the option, the maps of a seed must stay the same.
- createPremadeRooms() replaces createRooms(), fillRooms() and createHallways(). When no pre-made room fits, the normal steps run instead.
- utils/premade-map.js builds the map: it places the main rooms, plans how they are joined, chooses their drawings, and adds side rooms and hallways.
- utils/map-plan.js plans the main path, the areas with their themes and the loops. utils/room-chooser.js rates how well a room suits a place.
- utils/room-kinds.js tells what each room is for. Every room should have exactly one kind.
- The drawings are in the rooms folder, one file per theme. README.md lists the rules for a drawing.
- The drawings show architecture only: walls that enclose something or are attached, columns, piers and doorways. Furniture and other objects are left out.
- The floor sides are Fibonacci numbers. Every theme should have drawings of every size in PREMADE_ROOM_SIZES. A map with a single theme leaves out the sizes that its theme does not have.
- Adding, removing or reordering drawings changes the maps of every seed that uses pre-made rooms.

## Design Guidance

- Prefer clear rectangular-room rules over heuristic complexity.
- Keep room candidate ordering deterministic when area ties occur.
- Keep row and column loops explicit for readability in this codebase.
- Store temporary computation in local const bindings.

## Common Failure Modes

- Forgetting to reset roomCenters after room topology changes.
- Accidentally treating room or hallway cells as plain walkable during smoothing.
- Introducing out-of-bounds checks too late in nested loops.
- Breaking tie behavior in room sorting, causing seed drift.

## Safe Refactor Pattern

1. Compute candidates from current grid snapshot.
2. Resolve overlap with an occupied set.
3. Replace this.rooms in one assignment at the end.
4. Recompute derived room metadata only after final room list is set.
