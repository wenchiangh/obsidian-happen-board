// What a board's notes mean. Nothing here is stored: which event speaks for an item, its section, its colour and the
// warnings are all worked out from the notes each time. No Obsidian in this file, so the tests can run it.
import type { Table } from './table.ts';
import { at, DAY, HOUR, isDay, label, past, readTime, type Axis, type Range } from './time.ts';

export const COLOURS = ['blue', 'green', 'red', 'amber', 'pink', 'grey'] as const;
export type Colour = (typeof COLOURS)[number];

/** The columns with a meaning here. Any other column is shown in the timeline as it is. */
export const COLUMNS = ['Time', 'Item', 'Kind', 'What happened', 'Settled'];
/** Properties of an item that are used, or are Obsidian's own. Any other property is shown as it is. */
const NOT_SHOWN = ['type', 'step', 'closed', 'tags', 'aliases', 'cssclasses'];
/** Clocks differ a little, so an event may be this far ahead. */
const AHEAD = HOUR / 4;
/** The section for whatever says nothing about where it belongs. */
export const REST = 'Other';

export type Properties = Record<string, unknown>;
export interface Note {
	name: string;
	path: string;
	properties: Properties;
	/** It has properties, but with a mistake in them, so none of them could be read. */
	unreadable?: boolean;
}

export interface Kind {
	name: string;
	order: number;
	/** An event of this kind stays open until it is settled. */
	open: boolean;
	section: string;
	colour: Colour;
	icon: string;
	meaning: string;
}

export interface BoardEvent {
	time: string;
	item: string;
	kind: Kind;
	text: string;
	settled: string | null;
	open: boolean;
	more: { name: string; value: string }[];
	/** Its line in the events table, and whether that is the current table or the archive. */
	line: string;
	archived: boolean;
	/** Its row has too many cells, so it can't be read for certain and stays where it is. */
	unsure: boolean;
}

export interface Item {
	name: string;
	path: string;
	type: string;
	step: string;
	steps: string[];
	/** The step's place in `steps`, or -1. */
	reached: number;
	colour: Colour;
	facts: { name: string; value: string }[];
	events: BoardEvent[];
	/** The open event that matters most, and how many more are open. */
	waiting: BoardEvent | undefined;
	alsoOpen: number;
	/** The event whose sentence and section stand for the item. */
	speaks: BoardEvent | undefined;
	section: string;
	trouble: boolean;
}

/** Any property as text: lists joined, links and web links by what they show. */
export function plain(value: unknown): string {
	if (value === null || value === undefined) return '';
	if (Array.isArray(value)) return value.map(plain).filter(Boolean).join(', ');
	if (typeof value === 'object') return JSON.stringify(value);
	if (typeof value !== 'string') return typeof value === 'number' || typeof value === 'boolean' ? String(value) : '';
	return value
		.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
}

/** The name of the note a link points to, whatever the link shows. */
const linked = (cell: string) => (/\[\[([^\]|#]+)/.exec(cell)?.[1] ?? cell).split('/').pop()?.trim() ?? '';

/** The kinds in their order. A value that isn't understood gets a warning and the reading that hides least. */
export function readKinds(notes: Note[]) {
	const warnings: string[] = [];
	const kinds = notes.map(({ name, properties: p, unreadable }): Kind => {
		const given = (key: string) => p[key] !== undefined && p[key] !== null && p[key] !== '';
		const colour = COLOURS.find((c) => c === p.colour);
		if (given('order') && typeof p.order !== 'number') warnings.push(`The kind "${name}" needs a number as its order.`);
		if (given('open') && typeof p.open !== 'boolean') warnings.push(`The kind "${name}" needs true or false for open. Until then its events count as open until settled.`);
		if (given('colour') && !colour) warnings.push(`The kind "${name}" has a colour that doesn't exist. There are ${COLOURS.join(', ')}.`);
		return {
			name,
			order: typeof p.order === 'number' ? p.order : 1e6,
			open: unreadable || (given('open') && p.open !== false),
			section: plain(p.section) || REST,
			colour: colour ?? 'grey',
			icon: plain(p.icon),
			meaning: plain(p.meaning),
		};
	});
	return { kinds: new Map(kinds.sort((a, b) => a.order - b.order).map((k) => [k.name, k])), warnings };
}

const unread = (path: string) => `The properties of "${path}" have a mistake in them, so none of them can be read. A text with a colon, for example, needs quotes.`;

/** Events, items and kinds are found by name, so two notes with one name can't be told apart. */
export function byName(what: string, notes: Note[]) {
	const named = new Map<string, Note>();
	const warnings: string[] = [];
	for (const note of notes) {
		if (note.unreadable) warnings.push(unread(note.path));
		if (named.has(note.name)) warnings.push(`There are two ${what} called "${note.name}", and they can't be told apart.`);
		named.set(note.name, note);
	}
	return { named, warnings };
}

export function readTypes(notes: Note[]): Map<string, string[]> {
	return new Map(notes.map(({ name, properties: { steps } }) => [name, (Array.isArray(steps) ? steps : [steps]).map(plain).filter(Boolean)]));
}

/** The events by item, oldest first, and what is wrong with them. */
export function readEvents(tables: (Table & { archived: boolean })[], kinds: Map<string, Kind>, items: Map<string, Note>, now: number) {
	const events = new Map<string, BoardEvent[]>();
	const warnings: string[] = [];
	const unknown = new Set<string>();
	const rows = tables.flatMap(({ rows, archived }) => rows.map((row) => ({ ...row, archived })));
	for (const { columns, archived } of tables) {
		const table = `The events table${archived ? ' in the archive' : ''}`;
		const missing = COLUMNS.filter((c) => !columns.includes(c));
		if (missing.length) warnings.push(`${table} has no column ${missing.join(', ')}. Every line of it has to start with "|".`);
		if (new Set(columns).size < columns.length) warnings.push(`${table} has two columns with one name, so only the last of them is shown.`);
	}
	for (const line of tables.flatMap((t) => t.stray)) warnings.push(`This looks like an event, but doesn't start with "|": ${line}`);
	for (const { line, cells, tooLong, archived } of rows) {
		const time = readTime(cells.Time);
		const item = linked(cells.Item ?? '');
		if (!time || !item) {
			warnings.push(`Can't read this event: ${line}`);
			continue;
		}
		const name = cells.Kind || 'No kind';
		let kind = kinds.get(name);
		if (!kind) {
			// Open, so that a misspelled kind can't quietly take something off the list.
			kind = { name, order: 1e7, open: true, section: REST, colour: 'grey', icon: '', meaning: "This kind isn't defined." };
			unknown.add(name);
		}
		// Only a time settles an event, so that a slip can't quietly take something off the list.
		const settled = tooLong ? null : readTime(cells.Settled);
		if (tooLong) warnings.push(`This event of "${item}" has too many cells. A "|" in a text is written "\\|": ${line}`);
		else if (cells.Settled && !settled && (kind.open || cells.Settled !== '-')) warnings.push(`"${cells.Settled}" isn't a time, so this event of "${item}" isn't settled: ${plain(cells['What happened'])}`);
		if ((cells.Item?.match(/\[\[/g)?.length ?? 0) > 1) warnings.push(`An event belongs to one item, so this one is only shown for "${item}": ${plain(cells['What happened'])}`);
		const event: BoardEvent = {
			time, item, kind, settled, line, archived,
			unsure: tooLong,
			text: plain(cells['What happened']),
			open: kind.open && !settled,
			more: Object.entries(cells).filter(([column, value]) => value && !COLUMNS.includes(column)).map(([column, value]) => ({ name: column, value: plain(value) })),
		};
		const note = items.get(item);
		if (!note) warnings.push(`No item "${item}" for: ${event.text}`);
		else if (note.properties.closed && event.open) warnings.push(`"${item}" is closed, but this is still open: ${event.text}`);
		if (past(time, now) < -AHEAD) warnings.push(`This event of "${item}" is in the future: ${event.text}`);
		const others = events.get(item);
		if (others) others.push(event);
		else events.set(item, [event]);
	}
	for (const name of unknown) warnings.push(`The kind "${name}" isn't defined. Its events count as open until settled.`);
	for (const list of events.values()) list.sort((a, b) => at(a.time) - at(b.time));
	return { events, warnings };
}

/** The open events, what matters most first. */
const openFirst = (events: BoardEvent[]) => events.filter((e) => e.open).sort((a, b) => a.kind.order - b.kind.order || at(b.time) - at(a.time));

const latestHappened = (events: BoardEvent[]) => events.filter((e) => !e.kind.open).pop();
/** What stands for an item: what is open, or else the latest thing that happened. A settled question only if there is nothing else. */
const speaker = (events: BoardEvent[]) => openFirst(events)[0] ?? latestHappened(events) ?? events[events.length - 1];

export function readItem(note: Note, events: BoardEvent[], kinds: Map<string, Kind>, types: Map<string, string[]>, nameOf: (property: string) => string): Item {
	const { type, step } = note.properties;
	const steps = types.get(plain(type)) ?? [];
	const reached = steps.indexOf(plain(step));
	const open = openFirst(events);
	const trouble = open.some((e) => e.kind.colour === 'red');
	const speaks = speaker(events);
	// Once settled, a question no longer belongs in its own section, but where things that happened go.
	const settled = speaks?.kind.open && !speaks.open;
	const kind = settled ? [...kinds.values()].find((k) => !k.open) : speaks?.kind;
	return {
		name: note.name,
		path: note.path,
		type: plain(type),
		step: plain(step),
		steps,
		reached,
		colour: trouble ? 'red' : reached >= 0 && reached === steps.length - 1 ? 'green' : 'blue',
		facts: Object.entries(note.properties).filter(([key, value]) => !NOT_SHOWN.includes(key) && plain(value)).map(([key, value]) => ({ name: nameOf(key), value: plain(value) })),
		events,
		waiting: open[0],
		alsoOpen: Math.max(0, open.length - 1),
		speaks,
		section: kind?.section ?? REST,
		trouble,
	};
}

/**
 * The events with a place on the timeline, and the latest one if it has none there. So the latest event of an item can
 * always be seen. An event of today without a clock time has no place among today's hours.
 */
export function onTimeline(events: BoardEvent[], { start }: Axis, range: Range, now: number): { placed: BoardEvent[]; earlier: BoardEvent | undefined } {
	const happened = events.filter((e) => past(e.time, now) >= -AHEAD);
	const placed = happened.filter((e) => at(e.time) >= start && !(range === 'Today' && isDay(e.time)));
	const latest = happened[happened.length - 1];
	return { placed, earlier: latest && !placed.includes(latest) ? latest : undefined };
}

/** Trouble first, then the longest waiting. */
export function sortItems(items: Item[]): Item[] {
	const since = (i: Item) => (i.speaks ? at(i.speaks.time) : Number.MAX_VALUE);
	return items.sort((a, b) => Number(b.trouble) - Number(a.trouble) || since(a) - since(b));
}

/** The sections in the order of their first kind, the rest last. */
export function sectionNames(kinds: Map<string, Kind>): string[] {
	return [...new Set([...[...kinds.values()].map((k) => k.section).filter((s) => s !== REST), REST])];
}

/**
 * What can go to the archive: older than this many days, counted from when it was settled. What is still open stays, and so
 * do the latest event and the latest thing that happened of an item that isn't closed, because the board shows them.
 */
export function archivable(events: Map<string, BoardEvent[]>, items: Map<string, Note>, days: number, now: number): BoardEvent[] {
	const last = (e: BoardEvent) => Math.max(at(e.time), at(e.settled ?? e.time));
	return [...events].flatMap(([name, list]) => {
		const note = items.get(name);
		if (!note) return [];
		const shown = note.properties.closed ? [] : [latestHappened(list), list[list.length - 1]];
		return list.filter((e) => !e.archived && !e.open && !e.unsure && last(e) < now - days * DAY && !shown.includes(e));
	});
}

/** When the program last looked, and a warning if it should have looked again by now. */
export function readChecks({ path, unreadable, properties: { checked, next_check: next } }: Note, now: number) {
	const due = readTime(next);
	const warnings = unreadable ? [unread(path)] : [];
	if (due && past(due, now) > HOUR / 12) warnings.push(`This may be out of date: the next check was due ${label(due, now)}.`);
	for (const [name, value] of Object.entries({ checked, next_check: next })) if (plain(value) && !readTime(value)) warnings.push(`"${plain(value)}" isn't a time, in the property ${name} of Events.`);
	return { checked: readTime(checked), warnings };
}
