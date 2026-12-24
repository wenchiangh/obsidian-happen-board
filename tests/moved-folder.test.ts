import assert from 'node:assert/strict';
import { test } from 'node:test';
import { movePaths } from '../src/moved-folder.ts';

const base = (folder: string) => ({
	properties: { 'note.type': { displayName: 'Board' } },
	views: [
		{ type: 'happenboard', name: 'Board', folder, filters: { and: [`file.inFolder("${folder}/Items")`, 'closed.isEmpty()', 'file.inFolder("My Board/Items")', 'area == "Board"', 'file.hasTag("Board")'] } },
		{ type: 'table', name: 'Types', filters: { or: [{ not: [`file.inFolder('${folder}/Types')`] }] }, order: ['file.name', 'Board', 'type'] },
	],
});

test('only the paths change, whatever else has the name of the folder', () => {
	const board = base('Board');
	assert.equal(movePaths(board, 'Board', 'Work #1/@Board'), true);
	const expected = base('Work #1/@Board');
	assert.deepEqual(board, expected);
});

test('a folder above the board, and one with a similar name', () => {
	const board = base('Life/Board');
	assert.equal(movePaths(board, 'Life/Boa', 'X'), false);
	assert.equal(movePaths(board, 'Board', 'X'), false);
	assert.deepEqual(board, base('Life/Board'));
	assert.equal(movePaths(board, 'Life', 'Work'), true);
	assert.deepEqual(board, base('Work/Board'));
});

test('a Base without a board is left alone', () => {
	const other = { views: [{ type: 'table', filters: 'file.inFolder("Board")' }] };
	assert.equal(movePaths(other, 'Board', 'X'), false);
	assert.equal(movePaths(null, 'Board', 'X'), false);
});
