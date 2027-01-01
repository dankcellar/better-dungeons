# Changelog

## 6.0.0

The generator and the way to call it are new.

- You choose the number of rooms and how large they can be. The map gets the size that they need, so there is no grid size to set.
- One options object replaces the six arguments, and every option has a default.
- There are over 1,200 pre-made rooms in 8 themes, with doors, columns and inner walls. The `theme` option mixes them, uses a single theme or draws plain rooms.
- Every pre-made room is furnished for its purpose, with 74 types of furniture from stools and barrels to thrones, organs and dragon nests. One tile is a square of 5 by 5 feet.
- The grid says everything that is on a tile with values of the enum `TILES`. A tile with a treasure chest is `[TILES.ROOM, TILES.CHEST]`, so it is both floor and chest. `room.furniture` lists whole pieces with their size and the way they face.
- Hallways beside the main path end at a room worth the way, such as a bedroom, a shrine or a treasure vault.
- The `layout` option chooses how the dungeon leads: from a start to an end, the same with loops, or all the way round in a ring.
- Every hallway leads from entrance to entrance with at most two corners, and never crosses a room or another hallway.
- `createDungeonSteps` shows how a dungeon grows room by room.
- The dungeon is plain data. All facts about a room are together in `dungeon.rooms`, and `dungeon.options` creates the same dungeon again.
- TypeScript types are included.
- The package is an ES module for Node.js 18 or newer and for browsers, and has no dependencies.
- The cave that was grown before the rooms is gone.
- The license is MIT instead of Apache-2.0.

### Upgrading from version 5

```js
// Version 5
const createDungeon = require("better-dungeons");
const dungeon = await createDungeon(100, 100, 0.3, 5, 5, "my seed");

// Version 6
import { createDungeon } from "better-dungeons";
const dungeon = createDungeon({ rooms: 60, theme: "plain", seed: "my seed" });
```

60 rooms need a map of about 100 by 100 tiles. The same seed gives another dungeon than before.

| Version 5 | Version 6 |
| --- | --- |
| `require("better-dungeons")` | `import { createDungeon } from "better-dungeons"` |
| A promise of a dungeon | The dungeon itself, without `await` |
| `gridWidth`, `gridLength` | `rooms`. The dungeon has its size in `width` and `height` |
| `percentWalls` | Gone |
| `minRoomWidth`, `minRoomLength` | `minRoomSize` for both, 5 or more, and `maxRoomSize` |
| `seed` | `seed`. It is also in `dungeon.options` |
| Tile `0` for open and `1` for wall | A list of everything on the tile, such as `[TILES.WALL]` or `[TILES.ROOM, TILES.CHEST]`. The README has all values |
| `dungeon.rooms[i]` as a list of tiles | `dungeon.rooms[i].tiles` |
| `dungeon.paths` as lists of tiles, from every room to the middle | `dungeon.hallways[i].tiles`, from room to room. `dungeon.hallways[i].rooms` says which |
| `dungeon.walkableCells` | Gone. All rooms are always connected |
