# Happenboard

The things in your life and work, each with its own events, on one board in
Obsidian that shows what is happening and what needs you.

People only look at a board; programs, such as AI agents, keep it up to date. They do
that by changing notes, and Happenboard shows them. Which types, steps, kinds and
sections exist is up to the board, not to the plugin.

## A board is a folder

| In the folder | What it holds |
|---|---|
| `<name>.base` | the views: the board, Events, Items, Types, Kinds |
| `Items/` | one note for each thing that is followed until it is finished |
| `Events.md` | one table with everything that happened to the items |
| `Types/`, `Kinds/` | the steps of an item, and the kinds of event |

An event either simply happened or stays open until it is settled. From that the board
works out what needs you, what waits for others and what is only good to know.

The format is described in the skill, [skills/happenboard](skills/happenboard/SKILL.md),
for agents and people alike.

## Use

**The plugin** needs Obsidian 1.10.3. Install it in Obsidian under Settings, Community
plugins. Or download `main.js`, `manifest.json` and `styles.css` from the
[latest release](https://github.com/wenchiangh/obsidian-happen-board/releases/latest), put
them in `.obsidian/plugins/happenboard/` in the vault, and turn the plugin on. Then
right-click a folder and choose "New happenboard".

- The board's folder is in the settings of each view. After how many days an event can be
  archived is in the settings of Events.
- In Events, a button moves old events to `Events Archive.md`. "All" still shows them.
- What can't be read is shown as a warning.

**The skill** teaches an agent how to use a board. It follows the open
[Agent Skills](https://agentskills.io) format: copy the folder `skills/happenboard` to
where your agent looks for skills. What goes on a board, and when, is up to you: tell your
agent, or write it into your own workflow.

Always name the board there, for example "keep my board `House/Repairs` up to date". Some
agents otherwise change its notes without reading the skill.

## Develop

```bash
npm install
npm run dev     # builds again after each change; reload the plugin to see it
npm run check   # lint, tests, types and the final build
```

To try a build, put the same three files, or links to them, in the vault. To publish one,
set the version in `manifest.json` and `package.json`, then push a tag with that version to
GitHub: `.github/workflows/release.yml` does the rest.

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

A change of the format changes the code, the skill and the tests together.

## License

Copyright 2026 Wen-Chiang HSIEH. Licensed under the [Apache License 2.0](LICENSE).
