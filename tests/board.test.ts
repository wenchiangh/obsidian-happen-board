import assert from 'node:assert/strict';
import { test } from 'node:test';
import { archivable, byName, COLUMNS, onTimeline, plain, readChecks, readEvents, readItem, readKinds, readTypes, sectionNames, sortItems, type Note, type Properties } from '../src/board.ts';
import { readTable } from '../src/table.ts';
import { at, axis, type Range } from '../src/time.ts';

const NOW = at('2026-01-10 21:40');
const note = (name: string, properties: Properties = {}): Note => ({ name, path: `Items/${name}.md`, properties });
const { kinds: KINDS } = readKinds([
	note('Note', { order: 9, section: 'Quiet', colour: 'blue' }),
	note('Your turn', { order: 1, open: true, section: 'Do soon', colour: 'amber' }),
	note('Problem', { order: 2, open: true, section: 'In trouble', colour: 'red' }),
	note('Bare'),
]);
const TYPES = readTypes([note('Task', { steps: ['To do', 'Doing', 'Done'] })]);

function board(items: Note[], lines: string[]) {
	const known = new Map(items.map((n) => [n.name, n]));
	const table = readTable(['| Time | Item | Kind | What happened | Settled | Source |', '|---|---|---|---|---|---|', ...lines].join('\n'));
	const { events, warnings } = readEvents([{ ...table, archived: false }], KINDS, known, NOW);
	const read = sortItems(items.map((n) => readItem(n, events.get(n.name) ?? [], KINDS, TYPES, (key) => key)));
	const archived = (days: number) => archivable(events, known, days, NOW).map((e) => e.text);
	return { items: read, warnings, archived };
}

test('the open event with the lowest order speaks for the item, and red is trouble', () => {
	const { items: [item], warnings } = board([note('A', { type: 'Task', step: 'Doing', due: '2026-02-01' })], [
		'| 2026-01-10 09:00 | [[A]] | Your turn | Choose. |  | chat |',
		'| 2026-01-10 10:00 | [[Items/A\\|the first]] | Problem | It broke. |  |  |',
		'| 2026-01-10 11:00 | [[A]] | Note | Looked at it. |  |  |',
	]);
	assert.deepEqual(warnings, []);
	assert.equal(item?.alsoOpen, 1);
	assert.equal(item?.speaks?.text, 'Choose.');
	assert.equal(item?.section, 'Do soon');
	assert.deepEqual(item?.facts, [{ name: 'due', value: '2026-02-01' }]);
	assert.deepEqual(item?.speaks?.more, [{ name: 'Source', value: 'chat' }]);
	assert.equal(item?.reached, 1);
	assert.equal(item?.colour, 'red');
	const red = board([note('A'), note('B')], ['| 2026-01-01 | [[A]] | Your turn | Old. |  |  |', '| 2026-01-10 10:00 | B | Problem | It broke. |  |  |']);
	assert.deepEqual(red.items.map((i) => [i.name, i.section, i.colour]), [['B', 'In trouble', 'red'], ['A', 'Do soon', 'blue']]);
});

test('settled events are closed, and then the latest event speaks', () => {
	const { items: [item] } = board([note('A')], ['| 2026-01-10 09:00 | [[A]] | Your turn | Choose. | 2026-01-10 10:00 |  |', '| 2026-01-10 11:00 | [[A]] | Note | Chosen. |  |  |']);
	assert.equal(item?.speaks?.text, 'Chosen.');
	assert.equal(item?.section, 'Quiet');
	assert.equal(item?.waiting, undefined);
});

test('a settled question leaves its section, even when nothing happened after it', () => {
	const { items: [item] } = board([note('A')], ['| 2026-01-10 08:00 | [[A]] | Note | Started. |  |  |', '| 2026-01-10 09:00 | [[A]] | Your turn | Choose. | 2026-01-10 10:00 |  |']);
	assert.equal(item?.speaks?.text, 'Started.');
	assert.equal(item?.section, 'Quiet');
	const { items: [only] } = board([note('B')], ['| 2026-01-10 09:00 | [[B]] | Your turn | Choose. | 2026-01-10 10:00 |  |']);
	assert.equal(only?.speaks?.text, 'Choose.');
	assert.equal(only?.section, 'Quiet');
});

test('nothing is left out without a warning', () => {
	const { items, warnings } = board([note('A'), note('Gone', { closed: '2026-01-09' }), note('Empty')], [
		'| 2026-01-10 09:00 | [[A]] | Yuor turn | Misspelled. |  |  |',
		'| 2026-13-45 | [[A]] | Note | No such day. |  |  |',
		'| 2026-01-10 09:00 | [[Nobody]] | Note | No such item. |  |  |',
		'| 2026-01-20 | [[A]] | Note | Not yet. |  |  |',
		'| 2026-01-08 | [[Gone]] | Your turn | Still open. |  |  |',
	]);
	assert.equal(warnings.length, 5);
	assert.ok(items.find((i) => i.name === 'A')?.waiting);
	assert.equal(items.find((i) => i.name === 'Empty')?.section, 'Other');
});

test('sections follow the order of the kinds', () => {
	assert.deepEqual(sectionNames(KINDS), ['Do soon', 'In trouble', 'Quiet', 'Other']);
});

test('the archive leaves what is still in use', () => {
	const { archived } = board([note('A'), note('Gone', { closed: '2026-01-09' })], [
		'| 2025-11-01 | [[A]] | Note | Old. |  |  |',
		'| 2025-11-02 | [[A]] | Your turn | Old but open. |  |  |',
		'| 2025-11-03 | [[A]] | Your turn | Settled lately. | 2026-01-08 |  |',
		'| 2025-11-04 | [[A]] | Your turn | Settled long ago. | 2025-11-05 |  |',
		'| 2025-11-06 | [[A]] | Note | What happened last. |  |  |',
		'| 2025-11-07 | [[A]] | Your turn | The latest, settled. | 2025-11-08 |  |',
		'| 2025-11-06 | [[Gone]] | Note | The latest of a closed item. |  |  |',
		'| 2025-11-06 | [[Nobody]] | Note | No such item. |  |  |',
	]);
	assert.deepEqual(archived(30), ['Old.', 'Settled long ago.', 'The latest of a closed item.']);
	assert.deepEqual(archived(90), []);
	const quiet = board([note('B')], [
		'| 2025-10-31 | [[B]] | Note | Older. |  |  |',
		'| 2025-11-01 | [[B]] | Note | The last one before this period. |  |  |',
		'| 2026-01-10 09:00 | [[B]] | Note | Today. |  |  |',
	]);
	assert.deepEqual(quiet.archived(30), ['Older.']);
});

test('properties become plain text', () => {
	assert.equal(plain(['[[Folder/Note|a note]]', '[a page](https://example.com)', 3, null]), 'a note, a page, 3');
});

test('only a time settles an event', () => {
	const { items: [item], warnings, archived } = board([note('A')], [
		'| 2025-11-01 | [[A]] | Your turn | Pick [[Doc|this]] now. |  |  |',
		'| 2025-11-02 | [[A]] | Your turn | Pick one. | - |  |',
		'| 2025-11-03 | [[A]] | Your turn | Pick two. | 2025-11-04 |  |',
	]);
	assert.equal(item?.alsoOpen, 1);
	assert.equal(warnings.length, 2);
	assert.deepEqual(archived(30), []);
});

test('a row with too many cells stays out of the archive, and text in Settled is not hidden', () => {
	const { archived, warnings } = board([note('A')], [
		'| 2025-11-01 | [[A]] | Note | left|right |  | | tail |',
		'| 2025-11-02 | [[A]] | Note | Fine. | - |  |',
		'| 2025-11-03 | [[A]] | Note | The latest. | done by Bob |  |',
	]);
	assert.deepEqual(archived(30), ['Fine.']);
	assert.equal(warnings.length, 2);
});

test('a table that cannot be read as one gets a warning', () => {
	const warnings = (text: string, archived = false) => readEvents([{ ...readTable(text), archived }], KINDS, new Map(), NOW).warnings.length;
	const head = (columns: string[]) => `| ${columns.join(' | ')} |\n|${'---|'.repeat(columns.length)}`;
	assert.equal(warnings(head(COLUMNS)), 0);
	assert.equal(warnings(head([...COLUMNS, 'Source'])), 0);
	assert.equal(warnings(head([...COLUMNS, 'Note', 'Note'])), 1);
	for (const column of COLUMNS) assert.equal(warnings(head(COLUMNS.map((c) => (c === column ? `${c}s` : c)))), 1);
	assert.equal(warnings(head(COLUMNS).replace(/^\|/gm, '')), 1);
	assert.equal(warnings('Time | Item', true), 1);
	assert.equal(warnings(''), 1);
});

test('properties with a mistake in them get a warning, and such a kind stays open', () => {
	const bad = (name: string): Note => ({ ...note(name), unreadable: true });
	const { named, warnings } = byName('kinds', [bad('Your turn'), note('Note')]);
	assert.equal(warnings.length, 1);
	const { kinds } = readKinds([...named.values()]);
	assert.equal(kinds.get('Your turn')?.open, true);
	assert.equal(kinds.get('Note')?.open, false);
	assert.equal(readChecks(bad('Events'), NOW).warnings.length, 1);
});

test('a kind with a value that is not understood gets a warning and stays open', () => {
	const { kinds, warnings } = readKinds([note('Wrong', { order: '1', open: 'yes', colour: 'Red' }), note('Plain', { order: 2, open: false, colour: 'red', section: null })]);
	assert.equal(warnings.length, 3);
	assert.equal(kinds.get('Wrong')?.open, true);
	assert.equal(kinds.get('Plain')?.open, false);
});

test('an event of today without a clock time is not in the future', () => {
	const kinds = readKinds([note('Note')]).kinds;
	const items = byName('items', [note('A')]).named;
	const at8 = (line: string) => readEvents([{ ...readTable(`| Time | Item | Kind | What happened | Settled |\n|---|---|---|---|---|\n${line}`), archived: false }], kinds, items, at('2026-01-10 08:00')).warnings.length;
	assert.equal(at8('| 2026-01-10 | [[A]] | Note |'), 0);
	assert.equal(at8('| 2026-01-11 | [[A]] | Note |'), 1);
	assert.equal(at8('| 2026-01-10 08:10 | [[A]] | Note |'), 0);
	assert.equal(at8('| 2026-01-10 08:20 | [[A]] | Note |'), 1);
	assert.equal(at8('2026-01-10 | [[A]] | Note'), 1);
	assert.equal(at8('| 2026-01-10 | [[A]], [[B]] | Note |'), 1);
});

test('the timeline has the events of the period, and the last one before it stands left of it', () => {
	const seen = (range: Range, now: string, ...times: string[]) => {
		const items = new Map([['A', { name: 'A', path: 'A.md', properties: {} }]]);
		const rows = times.map((t) => `| ${t} | [[A]] | Note | ${t} |  |`).join('\n');
		const table = readTable(`| Time | Item | Kind | What happened | Settled |\n|---|---|---|---|---|\n${rows}`);
		const events = readEvents([{ ...table, archived: false }], KINDS, items, at(now)).events.get('A') ?? [];
		const { placed, earlier } = onTimeline(events, axis(range, times, at(now)), at(now));
		return [placed.map((e) => e.text), earlier?.text];
	};
	const [old, last, today] = ['2026-01-01 09:00', '2026-01-09 21:16', '2026-01-10 09:30'];
	assert.deepEqual(seen('Today', '2026-01-10 10:00', old, last), [[], last]);
	assert.deepEqual(seen('Today', '2026-01-10 10:00', old, last, today), [[today], last], 'whatever happened since');
	assert.deepEqual(seen('7 days', '2026-01-10 10:00', old, last), [[last], old]);
	assert.deepEqual(seen('All', '2026-01-10 10:00', old, last), [[old, last], undefined]);
	assert.deepEqual(seen('Today', '2026-01-10 08:00', last, '2026-01-10'), [['2026-01-10'], last], 'a day alone belongs to its day, also before noon');
	assert.deepEqual(seen('Today', '2026-01-10 10:00', last, '2026-01-10 11:00'), [[], last], 'what is still to come is a mistake');
	assert.deepEqual(seen('Today', '2026-01-10 10:00', last, '2026-01-10 10:05'), [['2026-01-10 10:05'], last], 'but clocks differ a little');
	assert.deepEqual(seen('Today', '2026-01-10 10:00'), [[], undefined]);
});

test('a late check gives a warning, and so does one that cannot be read', () => {
	const warnings = (properties: Properties) => readChecks(note('Events', properties), NOW).warnings.length;
	assert.equal(warnings({ checked: '2026-01-10 21:20', next_check: '2026-01-10 21:50' }), 0);
	assert.equal(warnings({ next_check: '2026-01-10 21:38' }), 0);
	assert.equal(warnings({ next_check: '2026-01-10 21:30' }), 1);
	assert.equal(warnings({ next_check: '2026-01-10' }), 0);
	assert.equal(warnings({ next_check: '2026-01-09' }), 1);
	assert.equal(warnings({ checked: 'just now', next_check: '2026-01-10 9:00' }), 2);
	assert.equal(warnings({}), 0);
});

test('two notes with one name get a warning', () => {
	assert.equal(byName('items', [note('A'), { ...note('A'), path: 'Items/Sub/A.md' }, note('B')]).warnings.length, 1);
});
