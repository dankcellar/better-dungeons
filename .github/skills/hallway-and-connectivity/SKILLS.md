# Skill: Hallway And Connectivity

## Use This Skill When

- Editing createHallways(), findPathBetweenPoints(), carveWideHallway(), utils/premade-map.js, utils/route-finder.js, utils/corner-gaps.js, or connectivity helpers.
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
- No two room or hallway tiles may touch only at a corner (see utils/corner-gaps.js).
- For diagonal motion, stamp orthogonal companion cells to avoid thin diagonal cuts.
- Deduplicate carved cells using coordinate-key sets.

## Pre-made Room Hallways

- Hallways between pre-made rooms use RouteFinder instead of the A* pathfinders. A route is a list of square blocks, 3x3 along the main path and 2x2 elsewhere. It may dig through rock, which only costs more than open cave.
- They never open a room, except at an entrance. The spacing between main rooms always leaves space for a hallway, so every room can be reached. A side room that is added before the hallways leaves space for a hallway that is 2 tiles wide.
- A hallway of the main path keeps away from other hallways, so it leads from room to room. It only joins them when a room has no free entrance or when there is no other short route. Loops can still offer a way around some rooms.
- An entrance stays a wall until something leads to it.
- A door to a hallway is left out when another room has a door at an entrance close by, because that looks like an airlock. Doors deeper inside a room do not count.

## Typical Pitfalls

- Reusing stale room centers after room edits.
- Computing connectivity from a different grid than the one just carved.
- Failing to guard out-of-bounds in stamp expansion.
- Updating paths without also updating connectedRooms.

## Minimal Verification Pass

- Zero rooms: connectedRooms and paths should both be empty.
- One room: connectedRooms should include only index 0 and paths should be empty.
- Multiple rooms: connectedRooms length should monotonically increase after hallway carving.
