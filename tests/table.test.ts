import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addLines, readTable, removeLines, writeRow } from '../src/table.ts';

const TEXT = '---\nchecked: 2026-01-05\n---\n| Time | Item |\n|---|---|\n| 1 | x \\| y |\n| 2 |\n';

test('reads cells by column, with escaped bars and missing cells', () => {
	const { columns, rows } = readTable(TEXT);
	assert.deepEqual(columns, ['Time', 'Item']);
	assert.deepEqual(rows.map((r) => r.cells), [{ Time: '1', Item: 'x | y' }, { Time: '2', Item: '' }]);
	assert.deepEqual(readTable('| a | b | c |\n|---|---|---|\n| 1 | | |').rows[0]?.cells, { a: '1', b: '', c: '' });
	assert.equal(writeRow(['1', 'x | y']), '| 1 | x \\| y |');
});

test('adds only lines that are not there yet', () => {
	assert.equal(addLines(TEXT, ['Time', 'Item'], ['| 1 | x \\| y |', '| 3 | b |']), `${TEXT}| 3 | b |\n`);
});

test('sees rows that are written wrongly', () => {
	assert.equal(readTable('| a | b |\n|---|---|\n| 1 | x|y |').rows[0]?.tooLong, true);
	assert.equal(readTable('| a |\n| 1 |').rows.length, 1);
	assert.deepEqual(readTable('---\nx: a|b\n---\n| a | b |\n|---|---|\n1 | 2\nNo row, only [[A|a link]].').stray, ['1 | 2']);
	assert.deepEqual(readTable('No table, a|b.'), { columns: [], rows: [], stray: [] });
});

test('adds a missing column and leaves the old rows as they are', () => {
	const text = addLines('| Time | Item |\n|---|---|\n| 1 | a |\n', ['Item', 'Time', 'Source'], ['| b | 2 | c \\| d |']);
	assert.equal(text, '| Time | Item | Source |\n|---|---|---|\n| 1 | a |\n| 2 | b | c \\| d |\n');
	assert.deepEqual(readTable(text).rows.map((r) => r.cells.Source), ['', 'c | d']);
});

test('keeps everything around the table', () => {
	const around = (rows: string) => `---\nkeep: this\n---\nBefore.\n\n| Time |\n|---|\n${rows}\nAfter.\n`;
	assert.equal(addLines(around('| 1 |\n'), ['Time'], ['| 2 |']), around('| 1 |\n| 2 |\n'));
	assert.equal(addLines(around('| 1 | extra |\n'), ['Time', 'Item'], ['| 2 | a |']), around('| 1 | extra |\n| 2 | a |\n').replace('| Time |\n|---|', '| Time | Item |\n|---|---|'));
	assert.equal(addLines('Only text.\n', ['Time'], ['| 2 |']), 'Only text.\n\n| Time |\n|---|\n| 2 |\n');
	assert.equal(addLines('| Time |\n|---|', ['Time'], ['| 2 |']), '| Time |\n|---|\n| 2 |\n');
});

test('adds nothing when two columns have one name', () => {
	assert.throws(() => addLines('| a | a |\n|---|---|', ['a'], ['| 1 |']));
	assert.throws(() => addLines('', ['a', 'a'], ['| 1 | 2 |']));
});

test('takes a line out as often as it is given', () => {
	assert.equal(removeLines('x\n| 1 |\n| 1 |\n| 2 |\n', ['| 1 |', '| 2 |']), 'x\n| 1 |\n');
});
