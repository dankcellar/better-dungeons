# Skill: Performance And Determinism

## Use This Skill When

- Optimizing the planner.
- Changing the order or number of random calls.

## Determinism Requirements

- The same options and seed must always give the same dungeon.
- All random numbers of a dungeon come from its own Random. Only a missing seed uses Math.random().
- Sort with a clear order. Array.prototype.sort() is stable, so ties keep the order of the list.
- Do not depend on state that is kept between dungeons. The layouts in drawings.js are only a cache.

## Performance Guidance

- Space in rectangles.js sorts everything on the map into squares, so a new room is only compared with what is near.
- addSideRooms() remembers spots without a place for a size, and forgets them when the map grows.
- getLayouts() turns a drawing when it is used for the first time, which keeps loading the package fast.
- Most time goes into listing places and routes. Check cheap conditions first.

## Regression Signals

- 60 rooms take much longer than 0.3 seconds, or many plans fail. Small rooms of the theme crypt are the hardest, because half of them are dead ends.
- A seed gives another dungeon although no behavior should change.
