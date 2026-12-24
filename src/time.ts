// Times are written "2026-01-31" or "2026-01-31 09:30", in local time. If only the day is known, it is placed at noon.
export const HOUR = 36e5;
export const DAY = 24 * HOUR;

export const RANGES = ['Today', '7 days', 'All'] as const;
export type Range = (typeof RANGES)[number];

/** What the board's time axis covers: events count from `start`, the axis is drawn from `from`. */
export interface Axis {
	start: number;
	from: number;
	ticks: { time: number; label: string }[];
}

export const isDay = (when: string) => when.length <= 10;
export const at = (when: string) => new Date(isDay(when) ? `${when}T12:00` : when.replace(' ', 'T')).getTime();

/** The value as a time in the board's form, or null if it isn't one. Seconds are left out; a time zone isn't understood. */
export function readTime(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const when = value.trim();
	if (!/^\d{4}-\d\d-\d\d([ T]\d\d:\d\d(:\d\d)?)?$/.test(when)) return null;
	return new Date(at(when)).getDate() === Number(when.slice(8, 10)) ? when.replace('T', ' ').slice(0, 16) : null;
}

/** How far `now` is past a time, below zero if it is still to come. For a day, from its end or its beginning. */
export function past(when: string, now: number): number {
	if (!isDay(when)) return now - at(when);
	const begin = new Date(`${when}T00:00`).getTime();
	const end = addDays(begin, 1);
	return now < begin ? now - begin : Math.max(0, now - end);
}

/** A day is not always 24 hours long. */
function addDays(midnight: number, days: number): number {
	const date = new Date(midnight);
	return date.setDate(date.getDate() + days);
}

/** "24 Dec", and "24 Dec 25" when it isn't this year. */
export function dayAndMonth(time: number, now: number): string {
	const year = new Date(time).getFullYear() === new Date(now).getFullYear() ? undefined : '2-digit';
	return new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year });
}
export const fullDay = (when: string, now: number) =>
	new Date(at(when)).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: new Date(now).getFullYear() === Number(when.slice(0, 4)) ? undefined : 'numeric' });

/** The clock time for today, the date for any other day. */
export function label(when: string, now: number): string {
	const today = new Date(at(when)).toDateString() === new Date(now).toDateString();
	return today && !isDay(when) ? when.slice(11) : dayAndMonth(at(when), now);
}

export function lasted(from: string, to: number): string {
	const hours = Math.max(0, to - at(from)) / HOUR;
	if (isDay(from) && hours < 24) return 'less than a day';
	if (hours < 1) return `${Math.round(hours * 60)} min`;
	return hours < 48 ? `${Math.round(hours)} h` : `${Math.round(hours / 24)} days`;
}

export function axis(range: Range, times: string[], now: number): Axis {
	const midnight = new Date(now).setHours(0, 0, 0, 0);
	if (range === 'Today') {
		// From 8:00, or earlier if something happened earlier.
		const hour = (h: number) => new Date(midnight).setHours(h);
		const first = times.reduce((least, t) => (isDay(t) || at(t) < midnight ? least : Math.min(least, at(t))), now);
		const hours = [0, 3, 6, 9, 12, 15, 18, 21].map((h) => ({ time: hour(h), label: `${h}:00` }));
		const from = hour(Math.min(8, new Date(first).getHours()));
		// Every three hours, or every six on a long day, so that the labels stay apart.
		const step = now - from > 12 * HOUR ? 2 : 1;
		return { start: midnight, from, ticks: hours.filter((t, i) => i % step === 0 && t.time > from && t.time < now) };
	}
	const week = addDays(midnight, -6);
	const first = times.reduce((least, t) => Math.min(least, at(t)), now);
	const from = range === '7 days' ? week : Math.min(first - 2 * DAY, week);
	// Three dates at most, or two if they need a year, so that the labels stay apart.
	const most = new Date(from).getFullYear() === new Date(now).getFullYear() ? 3 : 2;
	const step = Math.ceil((midnight - from) / DAY / most);
	const days = [0, 1, 2].map((i) => addDays(midnight, -i * step)).filter((t) => t > from);
	return { start: from, from, ticks: days.map((time) => ({ time, label: dayAndMonth(time, now) })) };
}
