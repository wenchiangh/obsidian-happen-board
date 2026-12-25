---
name: happenboard
description: "How to read and update a Happenboard: a folder of notes in an Obsidian vault with items, events, types and kinds, shown as a board. Read this before you change any note in a folder that holds Events.md next to Items/ and Kinds/, or a .base file with a view of type happenboard, even if nobody mentions a board. Use it to see what is open, to add or settle an event, to add, move on or finish an item, or to set up a new board."
---

# Happenboard

A board shows a person what is happening and what needs them. The person only looks at
it. You keep it up to date by changing the notes behind it. They are plain Markdown
files, so use whatever you have for notes or files; Obsidian doesn't need to be open.

## What a board is

A board is a folder:

```
Errands/
  Errands.base          the views. Leave it alone, except when you set up a board
  Items/                one note for each thing that is followed
  Events.md             one table with everything that happened
  Events Archive.md     old events, if any were archived. Same table
  Types/                one note for each type of item, with its steps
  Kinds/                one note for each kind of event
```

An **item** is something that is followed until it is finished, such as a repair or a
trip. The name of the note is the name of the item. `Items/Garden fence.md`:

```
---
type: Task
step: Doing
due: 2026-02-01
---
```

An **event** happened to one item at one moment. It is a row in `Events.md`:

```
| Time | Item | Kind | What happened | Settled |
|---|---|---|---|---|
| 2026-01-10 09:00 | [[Garden fence]] | Waiting for you | Wood or metal? |  |
```

If it can be finished on its own, it is an item. If it just happened, it is an event.

A **type** lists the `steps` of its items in order. A **kind** says what an event means:
`meaning` tells you when to use it, and with `open: true` its events stay open until
they are settled. Both differ from board to board, so read them before you write.

What the person sees follows from this; you never write it down:

- An item stands in the section of its open event, and shows that event's sentence. If
  several are open, the kind with the lowest `order` counts. If none is open, the latest
  event that simply happened counts.
- An open event of a red kind marks the item as in trouble.
- The squares show how far `step` is among the steps of its type.

## How to do it

### Find the board

Use the folder you were given. Otherwise look for `.base` files that contain
`type: happenboard`; `folder` in that view is the board, as a path from the root of the
vault: the folder that contains `.obsidian`, which may be hidden. If several boards could
be meant, ask.

### See where things stand

1. Read `Kinds/`. Note which kinds have `open: true`, and whom they wait for.
2. In `Events.md`, an event of such a kind is open unless Settled holds a time. An event
   whose kind isn't defined counts as open too.
3. Leave out items that have a value in `closed`.

The history of an item is every row that links to it, in `Events.md` and in
`Events Archive.md`.

### Add an event

Add a row on a line of its own, directly below the last one, or below `|---|` if the table
is empty. If the file doesn't end with a line break, add one first; leave no empty line
between rows. Every row starts and ends with `|`. Fill the cells in the order of the
table's own header: a board can have more columns than these five.

```
| 2026-01-10 14:30 | [[Garden fence]] | Progress | The old fence is gone. |  |
```

- **Time:** when it happened, in local time: `2026-01-10 14:30`. For what you are told or
  do now, look up the current time. Write the day alone only if nobody knows more: it
  counts as noon, so the order within the day can be wrong. Never a time in the future; a
  date to come goes into the sentence.
- **Item:** a link to one item that exists. If two items are concerned, write two rows.
- **Kind:** the name of a note in `Kinds/`. If none fits, take the closest one and say so
  to whoever asked you; for something that needs an answer, one with `open: true`. Don't
  invent one.
- **What happened:** one short sentence that makes sense by itself, in the language of the
  board. Write `|` as `\|`.
- **Settled:** empty.

### Change an open event

If a question or problem stays the same but its details change, reword it in its row, and
correct its kind if needed. Keep the time: it says since when it has been open.

It is a different question as soon as a "yes" to the old wording would mean something
else, because the person may answer what they read earlier: "Paint the fence?" and "Leave
the fence unpainted?" are two. Then settle the old event and add a new one.

### Settle an event

When a question is answered, a problem is solved, or either no longer matters, put the
time into Settled in that row, written the same way, and change nothing else in it. Only a
time settles an event, not "yes" or "done".

```
before: | 2026-01-10 09:00 | [[Garden fence]] | Waiting for you | Wood or metal? |  |
after:  | 2026-01-10 09:00 | [[Garden fence]] | Waiting for you | Wood or metal? | 2026-01-10 14:30 |
```

Then add an event with the answer, unless another row already says it:

```
| 2026-01-10 14:30 | [[Garden fence]] | Progress | It will be wood. |  |
```

### Add an item

1. Check that it isn't there already, under another name or closed.
2. Create a note in `Items/`. Its name must be new on this board, subfolders of `Items/`
   included, and contain none of `# ^ | [ ] / \ : * ? " < >`.
3. Set `type` to the name of a note in `Types/`, and `step` to one of its steps: the
   first, unless work has begun.
4. Add its first event, or nobody can see why it is there.

Any other property is shown when the person opens the item: a due date, where it stands, a
link. Use the names that the board's other items use. Only Obsidian's own `tags`,
`aliases` and `cssclasses` aren't shown.

### Move an item on

Change `step` to another step of its type, spelled exactly the same. If it matters to the
person, add an event for it.

### Finish an item

1. Settle its open events.
2. Add an event that says how it ended.
3. Set `step` to the last step if it got there, and `closed` to the day: `closed: 2026-01-20`.

Only `closed` takes the item off the board. Nothing is deleted. To take it up again,
remove `closed`, set `step` to where it stands now, and add an event.

### Correct a mistake

Change the wrong cell or property. Apart from that, only open events are reworded, and none
is ever deleted, because they are the history. If you rename an item, change the links in
all its rows too, also in the archive.

### Show that the board is current

Only if you look after the whole board. The properties at the top of `Events.md` say when
you last checked everything, and when you will again:

```
---
checked: 2026-01-10 14:30
next_check: 2026-01-10 15:00
---
```

Once `next_check` has passed, the board warns that it may be out of date. So set it only
if something really will check again by then; otherwise leave it out.

### Archive

Leave this to the person: a button in the Events view moves old events to `Events Archive.md`.
Never move them back.

### Set up a board, or change its types and kinds

Read [references/setting-up.md](references/setting-up.md).

## Don't lose what others wrote

Other programs may write to the same board. Read a note again right before you change it.
Then change only the row or property you mean, whoever wrote it, and leave everything else
as it is. Never write a whole note back from a copy you read earlier: that deletes what was
added since.

## Check what you wrote

Read it again. The board shows a warning for many mistakes, but the person sees it, not
you, and **these give no warning at all**:

- a `type` or `step` that doesn't exist
- a time in the wrong column, on a board with extra columns
- an event that simply happened, on an item that is already closed

Also check that:

- your row stands directly below the others and has as many cells as the header
- its item and its kind exist, spelled the same
- a property is in single quotes if its text contains a colon, `#` or a quotation mark, or
  starts with a special character. A `'` inside is written twice:
  `next: 'Bob''s shop: call again'`. Without quotes, the text is cut off, or none of that
  note's properties can be read
