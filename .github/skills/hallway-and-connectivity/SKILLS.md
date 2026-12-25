# Skill: Hallway And Connectivity

## Use This Skill When

- Editing createHallways(), findPathBetweenPoints(), carveWideHallway(), createDoors(), splitRooms(), or connectivity helpers.
- Changing how rooms are connected or which rooms are considered reachable.

## Connectivity Contract

- If two or more rooms exist, hallway generation should create a spanning connection strategy.
- Hallways are tile value 3.
- Hallway carving must not remove border walls.
- connectedRooms should represent rooms reachable in the current carved grid.

## Pathfinding Rules

- Hallways must never walk through walls or cut corners.
- Search in order: routes where the full 2-wide hallway fits, then any open route (narrow spots get widened), then a dug tunnel only when no open route exists.
- Keep acceptable tile list aligned with tile constants.
- Build finder from current grid snapshot used for carving.

## Hallway Width Rules

- Carve paths at minimum width 2 cells where possible.
- Hallways do not overwrite room tiles in the final grid.
- No two room or hallway tiles may touch only at a corner (see openCornerGaps()).
- For diagonal motion, stamp orthogonal companion cells to avoid thin diagonal cuts.
- Deduplicate carved cells using coordinate-key sets.

## Door Rules

- Doors are off by default and use no random numbers, so they never change the rooms of a seed.
- A door stands on the edge between two tiles. With doors, every other edge between a room and a tile outside it counts as a wall.
- Every hallway route must cross room borders only at doors or along a border that has one, so all rooms stay reachable.
- A straight border between the same two areas has one door at most.

## Split Room Rules

- Splits are off by default. They need doors, and they are made after the hallways are carved, so the other rooms and the hallway routes stay the same as with only doors. Doors can differ, and in rare cases a few hallway tiles.
- The wall between the two parts is one straight piece with exactly one door. Being in one piece is also what keeps each part connected.
- Each part fits the minimum room size, where a minimum below 3 counts as 3. The first part keeps the room index and the second part is added to the end of rooms.
- Random choices come from a separate generator, not from dungeon.prng.

## Typical Pitfalls

- Reusing stale room centers after room edits.
- Computing connectivity from a different grid than the one just carved.
- Failing to guard out-of-bounds in stamp expansion.
- Updating paths without also updating connectedRooms.

## Minimal Verification Pass

- Zero rooms: connectedRooms and paths should both be empty.
- One room: connectedRooms should include only index 0 and paths should be empty.
- Multiple rooms: connectedRooms length should monotonically increase after hallway carving.
