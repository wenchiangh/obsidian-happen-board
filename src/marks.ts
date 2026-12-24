import { getIcon } from 'obsidian';
import type { BoardEvent, Colour } from './board.ts';

// Shapes made for a coin of 11 pixels, on a 14 by 14 grid. Filled or drawn as a line.
const SHAPES: Record<string, { cls: 'solid' | 'line'; d: string }> = {
	question: { cls: 'line', d: 'M5.2 5.4a1.8 1.8 0 1 1 2.6 1.7c-.6.3-.8.6-.8 1.2M7 10.3v.01' },
	play: { cls: 'solid', d: 'M5 3.7 10.6 7 5 10.3z' },
	pause: { cls: 'line', d: 'M5.5 4.8v4.4M8.5 4.8v4.4' },
	diamond: { cls: 'solid', d: 'M7 3.2 10.8 7 7 10.8 3.2 7z' },
	dot: { cls: 'solid', d: 'M4.4 7a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0-5.2 0z' },
	triangle: { cls: 'solid', d: 'M7 3.4 10.4 9.2H3.6z' },
	check: { cls: 'line', d: 'M4.3 7.3 6.2 9.2 9.8 5.2' },
	cross: { cls: 'line', d: 'M4.9 4.9 9.1 9.1M9.1 4.9 4.9 9.1' },
};

/** An event's coin: solid while open, outlined otherwise. An icon that isn't known leaves it plain. */
export function drawMark(parent: HTMLElement, { kind, open }: Pick<BoardEvent, 'kind' | 'open'>, size: number): SVGSVGElement {
	const svg = parent.createSvg('svg', { cls: [kind.colour, open ? 'open' : 'past'], attr: { width: size, height: size, viewBox: '0 0 14 14' } });
	svg.createSvg('circle', { cls: 'ring', attr: { cx: 7, cy: 7, r: 8.4 } });
	svg.createSvg('circle', { cls: 'coin', attr: { cx: 7, cy: 7, r: open ? 7 : 6.4 } });
	const shape = Object.hasOwn(SHAPES, kind.icon) ? SHAPES[kind.icon] : undefined;
	if (shape) svg.createSvg('path', { cls: shape.cls, attr: { d: shape.d } });
	else {
		const icon = kind.icon ? getIcon(kind.icon) : null;
		if (icon) svg.createSvg('g', { cls: ['line', 'drawn'], attr: { transform: 'translate(2.6 2.6) scale(.367)' } }).append(...Array.from(icon.childNodes));
	}
	return svg;
}

export function drawSteps(parent: HTMLElement, colour: Colour, count: number, reached: number) {
	const steps = parent.createSpan({ cls: ['steps', colour] });
	for (let i = 0; i < count; i++) steps.createSpan({ cls: i <= reached ? 'step on' : 'step' });
}
