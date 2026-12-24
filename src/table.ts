// A Markdown table in a note, read and written line by line. Every line of it starts with "|"; one inside a cell is "\|".
export interface Row {
	line: string;
	cells: Record<string, string>;
	/** It has more cells than the table has columns, probably because of a "|" that isn't written "\|". */
	tooLong: boolean;
}

export interface Table {
	columns: string[];
	rows: Row[];
	/** Lines below the start of the table that look like rows, but don't start with "|". */
	stray: string[];
}

const isRow = (line: string) => line.trim().startsWith('|');
const isRule = (line: string | undefined) => line !== undefined && /^\s*\|[\s:|-]+$/.test(line);

function splitCells(line: string): string[] {
	const cells = [''];
	for (const part of line.trim().slice(1).split('|')) {
		const last = cells.length - 1;
		const before = cells[last] ?? '';
		if (before.endsWith('\\')) cells[last] = `${before.slice(0, -1)}|${part}`;
		else cells.push(part);
	}
	cells.shift();
	if (cells[cells.length - 1]?.trim() === '') cells.pop(); // after the closing "|"
	return cells.map((c) => c.trim());
}

export function readTable(text: string): Table {
	const all = text.split('\n');
	const below = all.slice(Math.max(0, all.findIndex(isRow)));
	const [head = '', ...lines] = below.filter(isRow);
	const columns = splitCells(head);
	const rows = lines.slice(isRule(lines[0]) ? 1 : 0).map((line) => {
		const cells = splitCells(line);
		return { line, cells: Object.fromEntries(columns.map((name, i) => [name, cells[i] ?? ''])), tooLong: cells.length > columns.length };
	});
	return { columns, rows, stray: head ? below.filter((l) => !isRow(l) && l.replace(/\[\[.*?\]\]/g, '').includes('|')) : [] };
}

export const writeRow = (cells: string[]) => `| ${cells.map((c) => c.replace(/\|/g, '\\|')).join(' | ')} |`;
export const writeHead = (columns: string[]) => `${writeRow(columns)}\n|${'---|'.repeat(columns.length)}\n`;

/**
 * The text with these lines added at the end of its table. A line that is there already isn't added again. Columns the table
 * lacks are added after its own, so its rows stay as they are, and so does everything around the table. Two columns with one
 * name can't be told apart, so that is an error, before anything is changed.
 */
export function addLines(text: string, columns: string[], lines: string[]): string {
	const all = text.split('\n');
	const start = all.findIndex(isRow);
	const old = splitCells(start < 0 ? '' : (all[start] ?? ''));
	for (const names of [old, columns]) if (new Set(names).size < names.length) throw new Error('A table has two columns with one name.');
	if (start < 0) return `${text.trim() ? `${text.trimEnd()}\n\n` : ''}${writeHead(columns)}${lines.map((l) => `${l}\n`).join('')}`;
	const length = all.slice(start).findIndex((l) => !isRow(l));
	const end = length < 0 ? all.length : start + length;
	let added = lines;
	if (old.join('|') !== columns.join('|')) {
		const wider = [...new Set([...old, ...columns])];
		added = readTable(writeHead(columns) + lines.join('\n')).rows.map((r) => writeRow(wider.map((c) => r.cells[c] ?? '')));
		if (wider.length > old.length) all.splice(start, isRule(all[start + 1]) ? 2 : 1, ...writeHead(wider).trimEnd().split('\n'));
	}
	const has = new Set(all.slice(start, end));
	all.splice(end, 0, ...added.filter((l) => !has.has(l)));
	return length < 0 ? `${all.join('\n')}\n` : all.join('\n');
}

/** The text without these lines, each taken out as often as it is given. */
export function removeLines(text: string, lines: string[]): string {
	const left = new Map<string, number>();
	for (const line of lines) left.set(line, (left.get(line) ?? 0) + 1);
	return text.split('\n').filter((line) => {
		const count = left.get(line) ?? 0;
		if (count) left.set(line, count - 1);
		return !count;
	}).join('\n');
}
