interface Base {
	views?: { type?: unknown; folder?: unknown; filters?: unknown }[];
	filters?: unknown;
}

/**
 * Changes a folder's path in a Base that has a board, and says if anything changed: in the boards' `folder`, and in the filters
 * inside `inFolder("…")`, whole or as the start of a longer path. Nothing else, such as a view or a tag with the folder's name.
 */
export function movePaths(base: Base | null, old: string, now: string): boolean {
	const boards = base?.views?.filter((v) => typeof v.type === 'string' && v.type.startsWith('happenboard')) ?? [];
	if (!base || !boards.length) return false;
	let changed = false;
	const move = (path: string) => {
		if (path !== old && !path.startsWith(`${old}/`)) return path;
		changed = true;
		return now + path.slice(old.length);
	};
	const inFilter = (filter: unknown): unknown => {
		if (typeof filter === 'string') return filter.replace(/(inFolder\(\s*)("|')(.*?)\2/g, (_, start: string, quote: string, path: string) => start + quote + move(path) + quote);
		if (Array.isArray(filter)) return filter.map(inFilter);
		if (filter && typeof filter === 'object') return Object.fromEntries(Object.entries(filter).map(([key, value]) => [key, inFilter(value)]));
		return filter;
	};
	for (const view of boards) if (typeof view.folder === 'string') view.folder = move(view.folder);
	for (const holder of [base, ...(base.views ?? [])]) if (holder.filters) holder.filters = inFilter(holder.filters);
	return changed;
}
