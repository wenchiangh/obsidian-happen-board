# Happenboard

The things in your life and work, each with its own events, on one board in
Obsidian that shows what is happening and what needs you.

Any program can fill a board: it writes notes, and Happenboard only shows them.
Which types, steps, kinds and sections exist is up to that program.

## A board is a folder

| In the folder | What it holds |
|---|---|
| `<name>.base` | the views: the board, Events, Items, Types, Kinds |
| `Items/` | one note per item. Properties: `type`, `step`, `closed` (a date takes it off the board), and any others, shown as they are |
| `Types/` | one note per type of item. Property: `steps`, a list in order |
| `Kinds/` | one note per kind of event. Properties: `order`, `open` (stays open until settled), `section`, `colour`, `icon`, `meaning` |
| `Events.md` | one table: Time, Item, Kind, What happened, Settled, and any other columns |
| `Events Archive.md` | old events, moved there with the Archive button, shown under "All" |

- Times are `2026-01-31` or `2026-01-31 09:30`. Items are links, `[[Item name]]`.
- Colours: blue, green, red, amber, pink, grey. An open red event turns the item's steps red.
- Icons: question, play, pause, diamond, dot, triangle, check, cross, or the name of any
  [Lucide](https://lucide.dev) icon. An unknown one becomes a plain dot.
- `checked` and `next_check` in the properties of `Events.md` say when the program last
  looked and when it will look again. The board warns when that is overdue.
- View settings in the `.base` file: `folder`, and `archive_after` in days (30 if not set).

A program that writes events reads `Events.md` again right before each change: the
Archive button may have moved rows since.

## Use

Copy `main.js`, `manifest.json` and `styles.css` to `.obsidian/plugins/happenboard/` in
the vault and turn the plugin on. Then right-click a folder and choose "New happenboard".
