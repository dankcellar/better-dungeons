# Skill: Dungeon Generation Core

## Use This Skill When

- Changing how rooms are chosen or placed.
- Adding or changing drawings, kinds, themes or sizes.

## How A Dungeon Is Planned

1. planMainPath() picks a curve and gives each room of the main path a role, a theme, a size and a target on the curve.
2. Planner.addPathRoom() places them one after another. getSuitableRooms() leaves out drawings that do not suit the role, and rateRoom() gives points to the others. The room takes the place with the most points where the path can still go on.
3. Planner.addLoops() adds the rooms that close a loop, and Planner.addSideRooms() all others from the largest to the smallest.
4. When a room has no place, createPlan() starts again with the next random numbers.

## Invariants

- The number of rooms is exact, and every room has sides from minRoomSize to maxRoomSize.
- Every room is attached to something that is on the map already, so all rooms are connected.
- There is at least one tile of wall between any two rooms or hallways, apart from the openings.
- No room is further out than the first one, see halfPlane in planner.js.
- Gates and final rooms are only at the start and the end, and a room with entrances on one side is never on the way. Only a size without any other drawing makes an exception.
- Only one hallway leads into the final room, apart from a ring.
- Side rooms stay within bounds, which only grow when nothing fits. This keeps the map compact.

## Drawings

- They are in src/rooms, one file per theme. README.md lists the rules for a drawing.
- They show architecture only: walls that enclose something or are attached, columns, piers and doorways. Furniture and other objects are left out.
- Every theme needs drawings of every size in src/sizes.js, and some of each size need entrances on two sides. Otherwise the main path cannot lead on.
- Every room should have exactly one kind in src/room-kinds.js.
- Adding, removing or reordering drawings changes the maps of every seed.
