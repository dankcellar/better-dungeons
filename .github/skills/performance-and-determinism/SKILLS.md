# Skill: Performance And Determinism

## Use This Skill When

- Optimizing the planner.
- Changing the order or number of random calls.

## Determinism Requirements

- The same options and seed must always give the same dungeon.
- All random numbers of a dungeon come from its own Random. Only a missing seed uses Math.random().
- Math.sin(), Math.hypot() and similar functions differ in the last digits between engines. planMainPath() rounds its results, so every engine gives the same map.
- Sort with a clear order. Array.prototype.sort() is stable, so ties keep the order of the list.
- Do not depend on state that is kept between dungeons. The layouts in drawings.js and the routes in routes.js are only caches.

## Performance Guidance

- Space in rectangles.js sorts everything on the map into squares, so a new room is only compared with what is near.
- addSideRooms() remembers spots without a place for a size, and forgets them when the map grows.
- getLayouts() turns a drawing when it is used for the first time, which keeps loading the package fast.
- Most time goes into listing places and routes. Check cheap conditions first, such as the space right in front of an entrance.

## Regression Signals

- 60 rooms take much longer than 0.2 seconds, 1,000 rooms take much longer than 10 seconds, or many plans fail. Many large rooms of a single theme are the hardest, for example 60 rooms of the theme crypt with a minRoomSize of 13.
- A seed gives another dungeon although no behavior should change.
