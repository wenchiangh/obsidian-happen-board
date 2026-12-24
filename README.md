# Happenboard

The things in your life and work, each with its own events, on one board in
Obsidian that shows what is happening and what needs you.

Any program can fill a board: it writes notes, and Happenboard only shows them.
Which types, steps, kinds and sections exist is up to that program.

## A board is a folder

| In the folder | What it holds |
|---|---|
| `<name>.base` | the views: the board, Events, Items, Types, Kinds |
| `Items/` | one note per item. Properties: `type`, `step`, `closed` (a date takes it off the board), and any others, shown as they are, except Obsidian's own `tags`, `aliases` and `cssclasses` |
| `Types/` | one note per type of item. Property: `steps`, a list in order |
| `Kinds/` | one note per kind of event. Properties: `order`, `open` (stays open until settled), `section`, `colour`, `icon`, `meaning` |
| `Events.md` | one table: Time, Item, Kind, What happened, Settled, and any other columns |
| `Events Archive.md` | old events, moved there with the Archive button, shown under "All" |

- Times are `2026-01-31` or `2026-01-31 09:30`, in local time. An event has one item, as a link,
  `[[Item name]]`, so no two items have the same name.
- Every row starts with `|`, and a `|` in a text is written `\|`. Only a time in Settled settles
  an event. What can't be read is shown as a warning.
- Colours: blue, green, red, amber, pink, grey. An open red event turns the item's steps red.
- Icons: question, play, pause, diamond, dot, triangle, check, cross, or the name of any
  [Lucide](https://lucide.dev) icon. An unknown one becomes a plain dot.
- `checked` and `next_check` in the properties of `Events.md` say when the program last
  looked and when it will look again. The board warns when that is overdue.
- The view's settings: the board's folder (`folder` in the `.base` file), and for Events after
  how many days an event can be archived (`archive_after`, 30 if not set). For examples, `now`
  in the `.base` file stops the board's clock at a time.

A program that writes events reads `Events.md` again right before each change: the
Archive button may have moved rows since.

## Use

Needs Obsidian 1.10.2. Build it, then put `main.js`, `manifest.json` and `styles.css` in
`.obsidian/plugins/happenboard/` in the vault, or link them there, and turn the plugin on.
Right-click a folder and choose "New happenboard".

## Develop

```bash
npm install
npm run dev     # builds again after each change; reload the plugin to see it
npm run check   # lint, tests, types and the final build
```

| In `src/` | What it does |
|---|---|
| `main.ts` | registers the two views and the folder menu, and follows moved folders |
| `board.ts` | what the notes mean: sections, what speaks for an item, warnings, what can be archived |
| `table.ts`, `time.ts` | the events table, and times |
| `view.ts` | what both views share: loading, refreshing, the period |
| `board-view.ts`, `events-view.ts`, `marks.ts` | drawing |
| `new-board.ts`, `moved-folder.ts` | creating a board, and correcting its paths when its folder moves |

`board.ts`, `table.ts`, `time.ts` and `moved-folder.ts` don't need Obsidian to run, so
`tests/` covers them directly.
