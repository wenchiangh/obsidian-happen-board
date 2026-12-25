import { setTooltip } from 'obsidian';
import { sectionNames, type BoardEvent, type Colour, type Item, type Kind } from './board.ts';
import { drawMark, drawSteps } from './marks.ts';
import { at, readTime } from './time.ts';
import { HappenView } from './view.ts';

const COIN = 11;
const STEP = 5.5; // stacked coins are half a coin apart,
const MOST = 4; // four at most
const RECENT = 5; // events in an open timeline
const STRIP = { wide: 268, mid: 200, narrow: 200, small: 188 }; // the timeline's width, as in styles.css

const tip = (el: HTMLElement, text: string) => {
	if (text) setTooltip(el, text, { classes: ['happenboard-tip'], delay: 100 });
};

export class BoardView extends HappenView {
	type = 'happenboard';
	private openItem = '';
	private readonly full = new Set<string>();
	private legendOpen = false;

	protected rangeChosen() {
		this.full.clear();
	}

	protected draw(inner: HTMLElement) {
		this.drawHeader(inner);
		this.drawWarnings(inner);
		const first = [...this.kinds.values()][0];
		sectionNames(this.kinds).forEach((name, i) => {
			const items = this.items.filter((item) => item.section === name);
			if (!items.length) return;
			const section = inner.createEl('section', { cls: i === 0 && first ? ['first', first.colour] : [] });
			section.createEl('h2', { text: name }).createSpan({ cls: 'count', text: String(items.length) });
			for (const item of items) this.drawItem(section, item);
		});
		if (!this.items.length) inner.createEl('p', { cls: 'none', text: 'No items yet.' });
		this.drawLegend(inner);
	}

	private drawHeader(inner: HTMLElement) {
		const header = inner.createEl('header', { cls: 'grid' });
		header.createEl('h1', { text: this.config.name });
		header.createSpan({ cls: 'asof', text: this.checked ? `Checked ${this.label(this.checked)}` : '' });
		this.drawRanges(header);
		const scale = header.createDiv({ cls: 'scale' });
		const axis = scale.createDiv({ cls: 'axis' });
		axis.createSpan({ cls: 'earlier', text: 'Earlier' });
		for (const { time, label } of this.axis.ticks) {
			// Shifted by the same share of its own width, so a label at the edge stays inside the axis.
			const place = this.place(time) * 100;
			axis.createSpan({ text: label }).setCssStyles({ left: `${place}%`, transform: `translateX(-${place}%)` });
		}
		scale.createSpan({ cls: 'r', text: 'Changed' });
	}

	private drawItem(section: HTMLElement, item: Item) {
		const open = item.path === this.openItem;
		const details = section.createEl('details', { attr: { 'data-path': item.path, ...(open && { open: '' }) } });
		const row = details.createEl('summary', { cls: 'grid' });
		row.addEventListener('click', (e) => {
			e.preventDefault();
			this.openItem = open ? '' : item.path;
			this.redraw();
		});
		row.createSpan({ cls: 'name', text: item.name });
		const stage = row.createSpan({ cls: 'stage' });
		if (item.reached >= 0) drawSteps(stage, item.colour, item.steps.length, item.reached);
		stage.appendText(item.step);
		tip(stage, item.reached < 0 ? item.type : `${item.type}, step ${item.reached + 1} of ${item.steps.length}: ${item.steps.join(', ')}`);
		const text = row.createSpan({ cls: 'text', text: item.speaks?.text ?? 'No events yet.' });
		if (item.alsoOpen) {
			text.appendText(' ');
			tip(text.createSpan({ cls: 'plus', text: `+${item.alsoOpen} open` }), 'Open it to see everything that is still open');
		}
		this.drawStrip(row, item);
		const latest = item.events[item.events.length - 1];
		row.createSpan({ cls: 'last r', text: latest ? this.label(latest.time) : '' });
		if (open) this.drawBody(details, item);
	}

	/** The last event before the period stands left of the timeline. Coins that would touch become a stack: the newest in front and in its true place, each older one half behind it. */
	private drawStrip(row: HTMLElement, item: Item) {
		const strip = row.createDiv({ cls: 'strip' });
		const width = STRIP[this.size];
		const { placed, earlier } = this.onTimeline(item);
		if (earlier) {
			const before = strip.createSpan({ cls: 'earlier' });
			drawMark(before, earlier, COIN);
			this.tipEvents(before, [earlier]);
		}
		if (item.waiting) {
			const left = Math.min(1, Math.max(0, this.place(at(item.waiting.time))));
			strip.createDiv({ cls: ['wait', item.waiting.kind.colour] }).setCssStyles({ left: `${left * 100}%` });
		}
		const stacks: { x: number; events: BoardEvent[] }[] = [];
		for (const event of placed.reverse()) {
			const x = this.place(Math.min(at(event.time), this.now)) * width; // a day alone counts as noon, also before noon
			const stack = stacks[stacks.length - 1];
			if (stack && stack.x - STEP * (Math.min(stack.events.length, MOST) - 1) - x < COIN + 1) stack.events.push(event);
			else stacks.push({ x, events: [event] });
		}
		for (const { x, events } of stacks) {
			const shown = events.slice(0, MOST).reverse();
			const stack = strip.createSpan({ cls: 'stack' });
			const reach = STEP * (shown.length - 1); // to the left, but not over the event from earlier
			stack.setCssStyles({ left: `${Math.max(x, reach)}px`, width: `${COIN + 2 + reach}px` });
			shown.forEach((event, i) => {
				const coin = drawMark(stack, event, COIN);
				coin.setCssStyles({ left: `${1 + STEP * i}px` });
				if (i === 0 && events.length > MOST) coin.addClass('faded');
			});
			this.tipEvents(stack, [...events].reverse());
		}
	}
	private tipEvents(el: HTMLElement, events: BoardEvent[]) {
		tip(el, events.map((e) => `${this.label(e.time)}  ${e.kind.name}: ${e.text}`).join('\n'));
	}

	private drawBody(details: HTMLElement, item: Item) {
		const body = details.createDiv({ cls: 'body' });
		this.drawTimeline(body.createDiv(), item);
		const facts = body.createDiv({ cls: 'facts' });
		for (const { name, value } of item.facts) {
			facts.createEl('h3', { text: name });
			facts.createEl('p', { text: value });
		}
		if (item.type) {
			facts.createEl('h3', { text: 'Type' });
			facts.createEl('p', { text: [item.type, item.steps.join(', ')].filter(Boolean).join(': ') });
		}
		facts.createEl('button', { cls: 'open-note', text: 'Open note' }).addEventListener('click', () => this.openNote(item.path));
	}

	/** The latest few in the period, the last one before it, and whatever is still open, however old. */
	private drawTimeline(parent: HTMLElement, item: Item) {
		parent.createEl('h3', { text: 'Timeline' });
		const recent = this.inRange(item).slice(-RECENT);
		const { earlier } = this.onTimeline(item);
		const short = item.events.filter((e) => e.open || e === earlier || recent.includes(e));
		const rest = item.events.length - short.length;
		const full = rest > 0 && this.full.has(item.path);
		const shown = full ? item.events : short;
		if (!shown.length) parent.createEl('p', { cls: 'none', text: 'No events yet.' });
		const list = parent.createEl('ol');
		for (const event of [...shown].reverse()) {
			const row = list.createEl('li');
			row.createEl('time', { text: this.label(event.time) });
			const what = row.createSpan();
			what.createEl('em', { text: `${event.kind.name}:` });
			what.appendText(` ${event.text} `);
			const more = event.more.map(({ name, value }) => `${name}: ${this.dateOr(value)}`);
			what.createEl('small', { text: [this.state(event), ...more].filter(Boolean).join(' · ') });
			const icon = row.createSpan({ cls: 'icon' });
			drawMark(icon, event, 12);
			tip(icon, event.kind.meaning);
		}
		if (!rest) return;
		parent.createEl('button', { cls: 'more', text: full ? 'Show fewer' : `Show ${rest} earlier`, attr: { 'aria-expanded': full } }).addEventListener('click', () => {
			if (full) this.full.delete(item.path);
			else this.full.add(item.path);
			this.redraw();
			if (full) this.backTo('[data-path][open] > summary');
		});
	}
	private dateOr(value: string) {
		const time = readTime(value);
		return time ? this.label(time) : value;
	}

	private drawLegend(inner: HTMLElement) {
		const legend = inner.createEl('details', { cls: 'legend', attr: this.legendOpen ? { open: '' } : {} });
		legend.addEventListener('toggle', () => (this.legendOpen = legend.open));
		legend.createEl('summary', { text: 'What the icons mean' });
		const footer = legend.createEl('footer');
		const group = (title: string) => {
			const box = footer.createDiv();
			box.createEl('strong', { text: title });
			return box;
		};
		const key = (box: HTMLElement, kind: Kind) => {
			const entry = box.createSpan();
			drawMark(entry, { kind, open: kind.open }, 12);
			entry.createSpan({ text: [kind.name, kind.meaning].filter(Boolean).join(': ') });
		};
		const kinds = [...this.kinds.values()];
		const open = group('Open until settled');
		for (const kind of kinds.filter((k) => k.open)) key(open, kind);
		const happened = group('Happened');
		for (const kind of kinds.filter((k) => !k.open)) key(happened, kind);
		const reading = footer.createDiv();
		reading.createSpan({ text: 'Solid: still open. Outlined: settled, or simply happened.' });
		reading.createSpan({ text: 'Left of the timeline: the last event before the period.' });
		const squares = group('Squares');
		const step = (colour: Colour, text: string) => {
			const entry = squares.createSpan();
			drawSteps(entry, colour, 1, 0);
			entry.createSpan({ text });
		};
		step('blue', 'On the way');
		step('green', 'Last step reached');
		step('red', 'Something red is still open');
	}
}
