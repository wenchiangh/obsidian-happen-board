process.env.TZ = 'Europe/Berlin'; // it has clock changes
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { at, axis, isDay, label, lasted, readTime } from '../src/time.ts';

const NOW = at('2026-01-10 21:40');

test('reads days and times, and nothing else', () => {
	assert.equal(readTime('2026-01-31'), '2026-01-31');
	assert.equal(readTime('2026-01-31T09:30:00'), '2026-01-31 09:30');
	for (const wrong of ['2026-13-45', '2026-02-30', '2026-01-31T23:30:00Z', '2026-01-31 9:00', 'yesterday', '', null, 5]) assert.equal(readTime(wrong), null);
	assert.ok(isDay('2026-01-31'));
});

test('says when and how long', () => {
	assert.equal(label('2026-01-10 09:05', NOW), '09:05');
	assert.equal(label('2026-01-10', NOW), '10 Jan');
	assert.equal(label('2025-01-10 09:05', NOW), '10 Jan 25');
	assert.equal(lasted('2026-01-10', NOW), 'less than a day');
	assert.equal(lasted('2026-01-10 21:14', NOW), '26 min');
	assert.equal(lasted('2026-01-09 21:40', NOW), '24 h');
	assert.equal(lasted('2026-01-01 21:40', NOW), '9 days');
});

test('today starts at 8:00, or earlier if something happened earlier', () => {
	const hour = (times: string[]) => new Date(axis('Today', times, NOW).from).getHours();
	assert.equal(hour(['2026-01-10 11:00']), 8);
	assert.equal(hour(['2026-01-10 06:20', '2026-01-09 03:00']), 6);
	assert.equal(axis('Today', [], NOW).start, new Date(NOW).setHours(0, 0, 0, 0));
	assert.equal(axis('All', ['2026-02-01'], at('2026-03-31 12:00')).ticks.length, 3);
	assert.equal(axis('All', ['2025-11-01'], NOW).ticks.length, 2, 'fewer if they need a year');
	const hours = (now: string, first: string) => axis('Today', [first], at(now)).ticks.map((t) => t.label).join(' ');
	assert.equal(hours('2026-01-10 19:40', '2026-01-10 09:00'), '9:00 12:00 15:00 18:00');
	assert.equal(hours('2026-01-10 21:40', '2026-01-10 00:21'), '6:00 12:00 18:00', 'fewer on a long day');
});

test('days stay whole when the clock changes', () => {
	const { start, ticks } = axis('7 days', [], at('2026-03-31 12:00'));
	assert.equal(new Date(start).toString().slice(0, 21), 'Wed Mar 25 2026 00:00');
	assert.deepEqual(ticks.map((t) => t.label), ['31 Mar', '29 Mar', '27 Mar']);
});
