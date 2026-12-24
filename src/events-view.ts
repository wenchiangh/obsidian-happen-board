import { Notice, setTooltip } from 'obsidian';
import type { BoardEvent } from './board.ts';
import { drawMark } from './marks.ts';
import { addLines, readTable, removeLines } from './table.ts';
import { at, fullDay, isDay } from './time.ts';
import { HappenView } from './view.ts';

/** The events themselves, newest first, one block per day. */
export class EventsView extends HappenView {
	type = 'happenboard-events';
	private openOnly = false;

	protected rangeChosen() {
		this.openOnly = false;
	}

	protected draw(inner: HTMLElement) {
		this.el.toggleClass('all-open', this.openOnly);
		this.drawHeader(inner);
		this.drawWarnings(inner);
		const events = this.items.flatMap((item) => (this.openOnly ? item.events.filter((e) => e.open) : this.inRange(item)).map((event) => ({ event, path: item.path })));
		const days = new Map<string, typeof events>();
		for (const entry of events.sort((a, b) => at(b.event.time) - at(a.event.time))) {
			const day = entry.event.time.slice(0, 10);
			const others = days.get(day);
			if (others) others.push(entry);
			else days.set(day, [entry]);
		}
		for (const [day, entries] of days) {
			const section = inner.createEl('section');
			section.createEl('h2', { text: fullDay(day, this.now) }).createSpan({ cls: 'count', text: String(entries.length) });
			for (const { event, path } of entries) this.drawEvent(section, event, path);
		}
		if (!events.length) inner.createEl('p', { cls: 'none', text: 'Nothing here.' });
	}

	private drawHeader(inner: HTMLElement) {
		const header = inner.createEl('header', { cls: 'bar' });
		header.createEl('h1', { text: this.config.name });
		const open = header.createEl('button', { cls: 'toggle', text: 'Still open', attr: { 'aria-pressed': this.openOnly } });
		setTooltip(open, 'Everything not settled yet, however old');
		open.addEventListener('click', () => {
			this.openOnly = !this.openOnly;
			this.redraw();
		});
		header.createSpan({ cls: 'gap' });
		if (this.old.length) {
			const archive = header.createEl('button', { cls: 'toggle archive', text: `Archive ${this.old.length} old` });
			setTooltip(archive, `Moves events older than ${this.archiveAfter} days to the Events Archive table.\nWhat is still open stays, and so does what the board shows for each unfinished item.`, { classes: ['happenboard-tip'] });
			archive.addEventListener('click', () => void this.archive());
		}
		this.drawRanges(header);
	}

	private drawEvent(section: HTMLElement, event: BoardEvent, path: string) {
		const row = section.createDiv({ cls: 'event' });
		row.createEl('time', { text: isDay(event.time) ? '' : event.time.slice(11) });
		const kind = row.createSpan({ cls: 'kind' });
		drawMark(kind, event, 12);
		kind.appendText(event.kind.name);
		if (event.kind.meaning) setTooltip(kind, event.kind.meaning);
		row.createEl('button', { cls: 'name', text: event.item }).addEventListener('click', () => this.openNote(path));
		row.createSpan({ cls: 'what', text: event.text });
		row.createSpan({ cls: 'last r', text: this.state(event) });
	}

	/** Added to the archive first, then taken out: if it stops halfway an event is there twice, never lost, and archiving again puts it right. */
	private async archive() {
		const { vault } = this.app;
		const old = this.old.map((e) => e.line);
		this.old = [];
		this.redraw();
		try {
			const current = vault.getFileByPath(`${this.folder}/Events.md`);
			if (!current) throw new Error('Events.md is gone.');
			const { columns, rows } = readTable(await vault.read(current));
			const now = new Set(rows.map((r) => r.line));
			const lines = old.filter((l) => now.has(l)); // a program may have changed some since
			const archive = vault.getFileByPath(this.archivePath);
			if (archive) await vault.process(archive, (text) => addLines(text, columns, lines));
			else await vault.create(this.archivePath, addLines('', columns, lines));
			await vault.process(current, (text) => removeLines(text, lines));
			new Notice(`${lines.length} event${lines.length > 1 ? 's' : ''} moved to Events Archive. "All" still shows them.`);
		} catch (e) {
			new Notice(`Archiving failed: ${e instanceof Error ? e.message : String(e)}`);
		}
		this.refresh();
	}
}
