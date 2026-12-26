# Changelog

## 6.0.0

The generator and the way to call it are new.

- One options object replaces the seven arguments.
- You choose the number of rooms and how large they can be. The map gets the size that they need, so there is no grid size to set.
- The `layout` option chooses how the dungeon leads: from a start to an end, the same with loops, or all the way round in a ring.
- Every hallway leads from entrance to entrance with at most two corners, and never crosses a room or another hallway.
- The dungeon is plain data. All facts about a room are together in `dungeon.rooms`, and `dungeon.options` creates the same dungeon again.
- The cave that was grown before the rooms is gone, because nothing of it was left in the finished dungeon.
- Every seed gives a new map.

### Upgrading from version 5

```js
// Version 5
import createDungeon from "better-dungeons";
const dungeon = createDungeon(100, 100, 0.3, 5, 5, "my seed", { premadeRooms: true, theme: "crypt" });

// Version 6
import { createDungeon } from "better-dungeons";
const dungeon = createDungeon({ rooms: 60, seed: "my seed", theme: "crypt" });
```

A map of 100 by 100 tiles had about 60 pre-made rooms.

| Version 5 | Version 6 |
| --- | --- |
| Default import | `import { createDungeon } from "better-dungeons"` |
| `gridWidth`, `gridLength` | `rooms`. The dungeon has its size in `width` and `height` |
| `percentWalls` | Gone |
| `minRoomWidth`, `minRoomLength` | `minRoomSize` for both, and `maxRoomSize` |
| `premadeRooms: true` | The default. Use `theme: "plain"` for simple rooms |
| `theme: null` | `theme: "mixed"`, the default |
| No seed | A random seed, which is in `dungeon.options.seed`. It was always the same one before |
| Numbers as strings, such as `"100"` | Only numbers |
| `dungeon.rooms[i]` as a list of tiles | `dungeon.rooms[i].tiles` |
| `dungeon.roomNames[i]`, `roomThemes[i]`, `roomCenters[i]` | `dungeon.rooms[i].name`, `.theme`, `.center` |
| `dungeon.paths` | `dungeon.hallways` |
| `dungeon.connectedRooms` | Gone. All rooms are always connected |
| Tile `0` in the steps | Gone |
| `createDungeonSteps` yields the cave and returns the finished dungeon | It yields a dungeon for every room, and the last one is finished, so a `for...of` loop sees it |
