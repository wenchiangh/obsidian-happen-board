import { BasesView, debounce, Platform, TFile, Vault, type BasesAllOptions, type QueryController } from 'obsidian';
import { archivable, byName, onTimeline, plain, readChecks, readEvents, readItem, readKinds, readTypes, sortItems, type BoardEvent, type Item, type Kind, type Note } from './board.ts';
import { readTable } from './table.ts';
import { at, axis, label, lasted, RANGES, readTime, type Axis, type Range } from './time.ts';

const ARCHIVE_AFTER = 30;
const WARNINGS = 4; // shown before the rest is asked for

export const folderOption: BasesAllOptions = { type: 'folder', key: 'folder', displayName: 'Board folder' };
export const archiveOption: BasesAllOptions = { type: 'slider', key: 'archive_after', displayName: 'Archive after (days)', default: ARCHIVE_AFTER, min: 7, max: 90, step: 1 };

/** What the board and its list of events share: loading, the period, the width and the warnings. */
export abstract class HappenView extends BasesView {
	protected readonly el: HTMLElement;
	protected range: Range = 'Today';
	/** From wide to small, by the width of the view. */
	protected size: 'wide' | 'mid' | 'narrow' | 'small' = 'wide';
	protected now = Date.now();
	protected checked: string | null = null;
	protected kinds = new Map<string, Kind>();
	protected items: Item[] = [];
	protected old: BoardEvent[] = [];
	protected axis: Axis = { start: 0, from: 0, ticks: [] };
	private warnings: string[] = [];
	private allWarnings = false;
	private loaded = false;
	private run = 0;

	constructor(controller: QueryController, parent: HTMLElement) {
		super(controller);
		this.el = parent.createDiv({ cls: 'happenboard' });
	}

	/** Draws everything anew into the empty `inner`. */
	protected abstract draw(inner: HTMLElement): void;

	onload() {
		const refresh = debounce(() => this.refresh(), 150, true);
		const changed = (file: { path: string }) => {
			if (file.path.startsWith(`${this.folder}/`)) refresh();
		};
		const { vault, metadataCache } = this.app;
		this.registerEvent(vault.on('create', changed));
		this.registerEvent(vault.on('modify', changed));
		this.registerEvent(vault.on('delete', changed));
		this.registerEvent(vault.on('rename', changed));
		this.registerEvent(metadataCache.on('changed', changed));
		// The clock moves on, but not under the user's pointer or selection.
		this.registerInterval(window.setInterval(() => {
			const selection = this.el.ownerDocument.getSelection();
			const selecting = selection?.isCollapsed === false && this.el.contains(selection.anchorNode);
			const pointing = !Platform.isMobile && this.el.querySelector('[aria-label]:hover'); // after a tap, a phone keeps :hover
			if (!selecting && !pointing) this.refresh();
		}, 6e4));
		const sizes = new ResizeObserver(() => this.el.win.requestAnimationFrame(() => this.resize()));
		sizes.observe(this.el);
		this.register(() => sizes.disconnect());
	}

	onDataUpdated() {
		this.refresh();
	}

	protected refresh() {
		const run = ++this.run;
		this.read(run).catch((e: unknown) => {
			if (run !== this.run) return;
			console.error(e);
			this.fail(`This board can't be shown: ${e instanceof Error ? e.message : String(e)}`);
		});
	}

	/** Instead of the board, so that an old one can't pass for the current one. */
	private fail(message: string) {
		this.loaded = false;
		this.hideTooltip();
		this.el.setText(message);
	}

	protected get folder(): string {
		return plain(this.config?.get('folder')).replace(/\/+$/, '');
	}
	protected get archivePath(): string {
		return `${this.folder}/Events Archive.md`;
	}
	protected get archiveAfter(): number {
		return Number(this.config.get('archive_after')) || ARCHIVE_AFTER;
	}

	private note(file: TFile): Note {
		const cache = this.app.metadataCache.getFileCache(file);
		const lines = cache?.sections?.find((s) => s.type === 'yaml')?.position;
		const unreadable = !cache?.frontmatter && !!lines && lines.end.line - lines.start.line > 1; // more than its two "---"
		return { name: file.basename, path: file.path, properties: cache?.frontmatter ?? {}, unreadable };
	}
	/** The notes in a folder of the board and its subfolders, as the Base's filter counts them too. */
	private notes(name: string): Note[] {
		const notes: Note[] = [];
		const folder = this.app.vault.getFolderByPath(`${this.folder}/${name}`);
		if (folder) Vault.recurseChildren(folder, (f) => {
			if (f instanceof TFile && f.extension === 'md') notes.push(this.note(f));
		});
		return notes;
	}
	private async table(file: TFile, archived: boolean) {
		return { ...readTable(await this.app.vault.cachedRead(file)), archived };
	}

	private async read(run: number) {
		const { vault } = this.app;
		const file = vault.getFileByPath(`${this.folder}/Events.md`);
		if (!file) {
			this.fail(`No Events.md in the folder "${this.folder}". Choose the board's folder in this view's settings.`);
			return;
		}
		const archive = this.range === 'All' ? vault.getFileByPath(this.archivePath) : null;
		const tables = [...(archive ? [await this.table(archive, true)] : []), await this.table(file, false)];
		if (run !== this.run) return; // a newer refresh is on its way
		const stopped = readTime(this.config.get('now')); // a stopped clock, for examples
		this.now = stopped ? at(stopped) : Date.now();
		const checks = readChecks(this.note(file), this.now);
		this.checked = checks.checked;
		const kindNotes = byName('kinds', this.notes('Kinds'));
		const typeNotes = byName('types', this.notes('Types'));
		const itemNotes = byName('items', this.notes('Items'));
		const { kinds, warnings: ofKinds } = readKinds([...kindNotes.named.values()]);
		this.kinds = kinds;
		const types = readTypes([...typeNotes.named.values()]);
		const known = itemNotes.named;
		const { events, warnings } = readEvents(tables, kinds, known, this.now);
		this.warnings = [...checks.warnings, ...[kindNotes, typeNotes, itemNotes].flatMap((n) => n.warnings), ...ofKinds, ...warnings];
		this.old = archivable(events, known, this.archiveAfter, this.now);
		const shown = this.data.groupedData.flatMap((g) => g.entries).map((e) => this.note(e.file));
		this.items = sortItems(shown.map((n) => readItem(n, events.get(n.name) ?? [], kinds, types, (key) => this.config.getDisplayName(`note.${key}`) || key)));
		this.loaded = true;
		this.redraw();
	}

	protected redraw() {
		if (!this.loaded) return;
		this.axis = axis(this.range, this.items.flatMap((i) => i.events.map((e) => e.time)), this.now);
		this.hideTooltip();
		const focus = this.focused();
		this.el.empty();
		this.draw(this.el.createDiv({ cls: 'inner' }));
		focus();
	}

	/** Drawing makes every element anew. This finds the one with the keyboard focus again: the same text in the same item, or its button that shows more or fewer. */
	private focused(): () => void {
		const all = () => Array.from(this.el.querySelectorAll<HTMLElement>('summary, button'));
		const path = (e: Element) => e.closest('[data-path]')?.getAttribute('data-path');
		const old = all().find((e) => e === this.el.ownerDocument.activeElement);
		if (!old) return () => {};
		const item = path(old) ?? '';
		const same = (e: HTMLElement) => e.tagName === old.tagName && item === (path(e) ?? '') && (e.tagName === 'SUMMARY' || e.textContent === old.textContent || (e.ariaExpanded !== null && old.ariaExpanded !== null));
		const place = all().filter(same).indexOf(old);
		return () => (all().filter(same)[place] ?? all().find((e) => item && path(e) === item))?.focus({ preventScroll: true });
	}

	/** Obsidian hides a tooltip when the pointer leaves its element, not when the element goes. */
	private hideTooltip() {
		this.el.querySelectorAll('[aria-label]:hover').forEach((e) => e.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })));
	}

	private resize() {
		const width = this.el.clientWidth;
		const size = width > 1200 ? 'wide' : width > 860 ? 'mid' : width > 560 ? 'narrow' : 'small';
		if (!width || size === this.size) return;
		this.size = size;
		for (const s of ['mid', 'narrow', 'small']) this.el.toggleClass(s, s === size);
		this.redraw();
	}

	// --- pieces both views draw
	protected drawRanges(parent: HTMLElement) {
		const box = parent.createDiv({ cls: 'range' });
		for (const range of RANGES) {
			box.createEl('button', { text: range, attr: { 'aria-pressed': range === this.range } }).addEventListener('click', () => {
				this.range = range;
				this.rangeChosen();
				this.refresh();
			});
		}
	}
	protected rangeChosen() {}

	protected drawWarnings(parent: HTMLElement) {
		const shown = this.allWarnings ? this.warnings : this.warnings.slice(0, WARNINGS);
		for (const text of shown) parent.createEl('p', { cls: 'warn', text });
		if (this.warnings.length <= WARNINGS) return;
		const text = this.allWarnings ? 'Show fewer warnings' : `Show ${this.warnings.length - shown.length} more warnings`;
		parent.createEl('button', { cls: 'more-warnings', text, attr: { 'aria-expanded': this.allWarnings } }).addEventListener('click', () => {
			this.allWarnings = !this.allWarnings;
			this.redraw();
			if (!this.allWarnings) this.backTo('.warn');
		});
	}
	/** A list that gets shorter above its button can leave its beginning above the screen. */
	protected backTo(start: string) {
		this.el.querySelector(start)?.scrollIntoView({ block: 'nearest' });
	}

	protected openNote(path: string) {
		void this.app.workspace.openLinkText(path, '', 'tab');
	}

	// --- words and places in time
	protected label(when: string) {
		return label(when, this.now);
	}
	protected onTimeline(item: Item) {
		return onTimeline(item.events, this.axis, this.now);
	}
	protected inRange(item: Item): BoardEvent[] {
		return item.events.filter((e) => at(e.time) >= this.axis.start);
	}
	/** Where a time is on the axis, from 0 to 1. */
	protected place(time: number) {
		return (time - this.axis.from) / Math.max(1, this.now - this.axis.from); // never 0/0, exactly on the hour
	}
	protected state(event: BoardEvent): string {
		if (event.open) return `${lasted(event.time, this.now)} so far`;
		return event.settled ? `settled ${this.label(event.settled)}` : '';
	}
}
