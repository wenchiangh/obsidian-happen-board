# Setting up a board

If Obsidian is open, a person can right-click a folder and choose "New happenboard". It
creates the same files as below. You can also create them yourself.

The person needs the Happenboard plugin to see the board. The files can be written without
it.

## The files

Use a folder that doesn't exist yet. If it exists, never replace a file in it; ask first.

This is a complete board in the folder `Life/Errands`. Replace `Life/Errands` everywhere
with the path of your folder **from the root of the vault**, also in the filters. The root
is the folder that contains `.obsidian`, which may be hidden. `Errands` is also the name of
the board: replace it in the name of the `.base` file and in the first `name:`, which is
the title the person sees.

`Life/Errands/Errands.base`

```yaml
views:
  - type: happenboard
    name: Errands
    filters:
      and:
        - file.inFolder("Life/Errands/Items")
        - closed.isEmpty()
    folder: Life/Errands
  - type: happenboard-events
    name: Events
    filters:
      and:
        - file.inFolder("Life/Errands/Items")
    folder: Life/Errands
  - type: table
    name: Items
    filters:
      and:
        - file.inFolder("Life/Errands/Items")
    order:
      - file.name
      - type
      - step
      - closed
  - type: table
    name: Types
    filters:
      and:
        - file.inFolder("Life/Errands/Types")
    order:
      - file.name
      - steps
  - type: table
    name: Kinds
    filters:
      and:
        - file.inFolder("Life/Errands/Kinds")
    order:
      - file.name
      - order
      - open
      - section
      - colour
      - icon
      - meaning
    sort:
      - property: order
        direction: ASC
```

`Life/Errands/Events.md`

```
| Time | Item | Kind | What happened | Settled |
|---|---|---|---|---|
```

`Life/Errands/Types/Task.md`

```yaml
---
steps:
  - To do
  - Doing
  - Done
---
```

`Life/Errands/Kinds/Waiting for you.md`

```yaml
---
order: 1
open: true
section: Needs you
colour: amber
icon: question
meaning: Open until you answer or act.
---
```

`Life/Errands/Kinds/Waiting for others.md`

```yaml
---
order: 2
open: true
section: Waiting for others
colour: pink
icon: play
meaning: Open until someone else acts.
---
```

`Life/Errands/Kinds/Progress.md`

```yaml
---
order: 3
open: false
section: Good to know
colour: blue
icon: dot
meaning: A step forward.
---
```

The folder `Life/Errands/Items` starts empty. Each item is a note there, as `SKILL.md`
describes.

## Types

A type is a list of steps. The last one means finished.

- Start with one or two types. Add another only if its steps really are different.
- Two to five steps are easy to read at a glance.
- If you rename a step, change it in every item that stands at it. If you rename a type,
  change `type` in all its items.

## Kinds

| Property | What it does |
|---|---|
| `order` | a number. The lowest open kind decides where an item stands, and sections follow the same order |
| `open` | `true`: its events stay open until settled. `false`: they simply happened. Always set it: without it, they count as simply happened, and no warning appears |
| `section` | the heading under which its items stand. Several kinds can share one. Without it: "Other" |
| `colour` | `blue`, `green`, `red`, `amber`, `pink` or `grey`. Red means trouble: while its event is open, the item's squares are red and the item stands at the top of its section |
| `icon` | `question`, `play`, `pause`, `diamond`, `dot`, `triangle`, `check`, `cross`, or the name of any [Lucide](https://lucide.dev) icon. An unknown one becomes a plain dot |
| `meaning` | when to use this kind, in one sentence. The person sees it in the legend, and whoever writes to the board chooses by it |

- The section of the kind with the lowest `order` is highlighted. Keep it for what needs
  the person.
- Have at least one kind with `open: false`. Items with nothing open stand in its section.
- Few kinds are better than many. Every kind has to answer a question that no other does.
- If you rename a kind, change it in every row, also in the archive.

## Settings of a view

| In the `.base` file | What it does |
|---|---|
| `folder` | the board's folder, from the root of the vault |
| `archive_after` | in the view `happenboard-events`: after how many days an event can be archived, from 7 to 90; 30 if not set |
| `now` | stops the board's clock at a time, for examples. Leave it out on a real board |

If the folder is moved or renamed in Obsidian, the plugin corrects these paths. Outside
Obsidian, change them yourself.

`Events.md` can have more columns than the five. They are shown when the person opens an
item. Put them after Settled.

## More than one computer

If the notes are synced between computers, let only one of them write to a board at a
time. Two versions of the same table can't be merged safely.
