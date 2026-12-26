# Skill: Hallway And Connectivity

## Use This Skill When

- Editing src/routes.js, src/places.js, the loops and rings in src/planner.js, or the doors in src/draw.js.

## Rules For Hallways

- A hallway leads from entrance to entrance. It is straight or has one corner when it leads to a new room, and up to two corners when it closes a ring or a loop.
- It is 2 or 3 tiles wide, and lies in the middle of its entrances where the widths allow it.
- It never crosses a room or another hallway. A side room can open to the side of a hallway instead.
- Two rooms of kinds that belong together can share a wall with a doorway. Such a hallway has no parts, only an opening.
- An entrance stays a wall until something leads to it.

## Layouts

- path: every hallway leads to a new room, so there is only one way.
- loops: some side rooms get a second hallway to another room.
- ring: the last room of the main path gets a second hallway to the first one.

A second hallway may cost a little more after every plan that failed, so there is always a way in the end.

## Doors

- A door is left out when another room has one close by at the same hallway, because that looks like an airlock. Doors deeper inside a room do not count.
- A door belongs to a room in `tiles` and `roomIndexes`. An opening without a door is a hallway tile.
