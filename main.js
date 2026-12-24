// Happenboard: things, each with its own events, on one board. Shows what any program writes into a folder: Items/, Types/ and Kinds/ (one note each, data in the properties) and
// Events.md (one table). Which types, steps, kinds and sections exist, and all wording, comes from there. Reads only, but
// for one button: it moves old events to a second table, Events Archive.md, which is read only when "All" is chosen.
const { Plugin, BasesView, Modal, Notice, Setting, TFolder, getIcon, debounce, stringifyYaml } = require("obsidian");

const COLOURS = ["blue", "green", "red", "amber", "pink", "grey"];
const SHAPES = {
  question:'<path class="line" d="M5.2 5.4a1.8 1.8 0 1 1 2.6 1.7c-.6.3-.8.6-.8 1.2M7 10.3v.01"/>', play:'<path class="solid" d="M5 3.7 10.6 7 5 10.3z"/>',
  pause:'<path class="line" d="M5.5 4.8v4.4M8.5 4.8v4.4"/>', diamond:'<path class="solid" d="M7 3.2 10.8 7 7 10.8 3.2 7z"/>',
  dot:'<circle class="solid" cx="7" cy="7" r="2.6"/>', triangle:'<path class="solid" d="M7 3.4 10.4 9.2H3.6z"/>',
  check:'<path class="line" d="M4.3 7.3 6.2 9.2 9.8 5.2"/>', cross:'<path class="line" d="M4.9 4.9 9.1 9.1M9.1 4.9 4.9 9.1"/>'};
const COLUMNS = ["Time", "Item", "Kind", "What happened", "Settled"];           // any other column is shown in the timeline
const OWN = ["type", "step", "closed", "tags", "aliases", "cssclasses", "position"];   // any other property is shown as it is
const REST = "Other";
const HOUR = 36e5, DAY = 24 * HOUR, COIN = 11, STEP = 5.5, MOST = 4;          // stacks: half a coin apart, four at most
const RANGES = ["Today", "7 days", "All"];

const esc = t => String(t ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const list = v => (Array.isArray(v) ? v : v == null || v === "" ? [] : [v]).map(String);
const plain = v => list(v).join(", ").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
const at = s => new Date(s.length > 10 ? s.replace(" ", "T") : s + "T12:00").getTime();
const when = v => {                                                           // "2026-01-31" or "2026-01-31 09:30", or null
  const s = String(v ?? "").trim().replace("T", " ").slice(0, 16), d = /^\d{4}-\d\d-\d\d( \d\d:\d\d)?$/.test(s) ? new Date(at(s)) : null;
  return d && !isNaN(d) && d.getDate() === +s.slice(8, 10) ? s : null;
};
const dayOnly = s => s.length <= 10;
const dm = t => new Date(t).toLocaleDateString("en-GB", {day: "numeric", month: "short"});
const icon = name => SHAPES[name] ?? (name && getIcon(name) ? `<g class="line drawn" transform="translate(2.6 2.6) scale(.367)">${getIcon(name).innerHTML}</g>` : "");
const mark = (p, size, style = "", tip = "") => `<svg data-tip="${esc(tip)}" class="${p.kind.colour} ${p.open ? "open" : "past"}" style="${style}" width="${size}" height="${size}" viewBox="0 0 14 14"><circle class="ring" cx="7" cy="7" r="8.4"/><circle class="coin" cx="7" cy="7" r="${p.open ? 7 : 6.4}"/>${p.kind.icon}</svg>`;

// A Markdown table: its columns, and each row with its line and its cells by column; a "|" inside a cell is written "\|".
function readTable(text) {
  const lines = text.split("\n").filter(l => l.trim().startsWith("|"));
  const [head = [], , ...body] = lines.map(l => l.trim().replace(/^\||(?<!\\)\|$/g, "").split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, "|")));
  return {head, rows: body.map((r, i) => ({line: lines[i + 2], cells: Object.fromEntries(head.map((h, j) => [h, r[j] ?? ""]))}))};
}
const tableRow = cells => `| ${cells.map(c => String(c ?? "").replace(/\|/g, "\\|")).join(" | ")} |`;
// The archive's text with these lines added. A line it has already isn't added twice; a column it lacks is added.
function addRows(text, head, lines) {
  const old = readTable(text), has = new Set(old.rows.map(r => r.line)), add = lines.filter(l => !has.has(l));
  if (old.head.join("|") === head.join("|")) return [text.trimEnd(), ...add].join("\n") + "\n";
  const all = [...new Set([...old.head, ...head])], top = [tableRow(all), "|" + "---|".repeat(all.length)];
  const rows = [...old.rows, ...readTable([tableRow(head), "|---|", ...add].join("\n")).rows];
  return [...top, ...rows.map(r => tableRow(all.map(h => r.cells[h])))].join("\n") + "\n";
}

// What both views share: loading, the period, the width and the tooltip.
class View extends BasesView {
  constructor(type, controller, parent) {
    super(controller);
    this.type = type;
    Object.assign(this, {items: [], range: "Today", run: 0, width: 320, tip: null});
    this.el = parent.createDiv({cls: "happenboard"});
    this.registerDomEvent(this.el, "click", e => this.click(e));
    this.registerDomEvent(this.el, "mousemove", e => this.hover(e));
    this.registerDomEvent(this.el, "mouseleave", () => this.hideTip());
    const soon = debounce(() => this.onDataUpdated(), 150, true), mine = f => f.path.startsWith(this.folder + "/") && soon();
    for (const change of ["create", "modify", "delete", "rename"]) this.registerEvent(this.app.vault.on(change, mine));
    this.registerEvent(this.app.metadataCache.on("changed", mine));
    this.registerInterval(window.setInterval(() => { if (!this.tip && this.el.ownerDocument.getSelection()?.isCollapsed !== false) this.onDataUpdated(); }, 6e4));
    this.sizes = new ResizeObserver(() => requestAnimationFrame(() => this.resize()));
    this.sizes.observe(this.el);
    this.register(() => { this.sizes.disconnect(); this.hideTip(); });
  }

  async onDataUpdated() {
    const run = ++this.run, {vault, metadataCache} = this.app;
    this.folder = String(this.config?.get("folder") ?? "").replace(/\/+$/, "");
    const file = vault.getFileByPath(`${this.folder}/Events.md`), cold = this.range === "All" && vault.getFileByPath(this.archivePath());
    const rows = file ? readTable(await vault.cachedRead(file)).rows : [], archived = cold ? readTable(await vault.cachedRead(cold)).rows : [];
    if (run !== this.run) return;                                             // a newer update is on its way
    if (!file) return this.el.setText(`No Events.md in the folder "${this.folder}". The view's "folder" setting says where the data is.`);
    const props = f => metadataCache.getFileCache(f)?.frontmatter ?? {};
    const notes = name => (vault.getFolderByPath(`${this.folder}/${name}`)?.children ?? []).filter(f => f.extension === "md").map(f => [f.basename, props(f)]);
    this.now = at(when(this.config.get("now")) ?? "") || Date.now();           // "now" stops the clock, for examples
    this.checked = when(props(file).checked); this.next = when(props(file).next_check);
    this.warnings = [];
    this.types = new Map(notes("Types").map(([n, p]) => [n, list(p.steps)]));
    this.kinds = new Map(notes("Kinds").map(([n, p]) => [n, {name: n, order: p.order ?? 1e6, open: p.open === true, section: p.section || REST,
      colour: COLOURS.includes(p.colour) ? p.colour : "grey", icon: icon(p.icon), meaning: p.meaning ?? ""}]).sort((a, b) => a[1].order - b[1].order));
    const known = new Map(notes("Items")), events = this.events([...archived, ...rows.map(r => ({...r, hot: true}))], known);
    this.old = this.archivable(events, known);
    this.items = this.data.groupedData.flatMap(g => g.entries).map(e => this.item(e.file, props(e.file), events.get(e.file.basename) ?? []))
      .sort((a, b) => b.trouble - a.trouble || (a.line ? at(a.line.t) : Infinity) - (b.line ? at(b.line.t) : Infinity));
    this.draw();
  }

  events(rows, known) {
    const of = new Map(), strange = new Set();
    for (const {line, cells: r, hot} of rows) {
      const t = when(r.Time), n = plain(r.Item).split("/").pop(), text = plain(r["What happened"]);
      if (!t || !n) { this.warnings.push(`Can't read this event: ${Object.values(r).filter(Boolean).join(" | ")}`); continue; }
      if (!this.kinds.has(r.Kind)) strange.add(r.Kind || "(empty)");
      const kind = this.kinds.get(r.Kind) ?? {name: r.Kind || "No kind", order: 1e7, open: true, section: REST, colour: "grey", icon: "", meaning: "This kind isn't defined."};
      const p = {line, hot, t, n, kind, text, end: r.Settled ?? "", open: kind.open && !r.Settled, more: Object.entries(r).filter(([k, v]) => v && !COLUMNS.includes(k))};
      if (!known.has(n)) this.warnings.push(`No item "${n}" for: ${text}`);
      else if (known.get(n).closed && p.open) this.warnings.push(`"${n}" is closed, but this is still open: ${text}`);
      if (at(t) > this.now + HOUR / 4) this.warnings.push(`This event of "${n}" is in the future: ${text}`);
      of.has(n) ? of.get(n).push(p) : of.set(n, [p]);
    }
    for (const k of strange) this.warnings.push(`The kind "${k}" isn't defined. Its events count as open until settled.`);
    for (const l of of.values()) l.sort((a, b) => at(a.t) - at(b.t));
    return of;
  }

  // Older than the view's "archive_after" days (30 if not set), counted from when they were settled. What is still open stays,
  // and so does the latest event of an item that isn't closed: it is what the dashboard shows for it.
  archivePath() { return `${this.folder}/Events Archive.md`; }
  days() { return Number(this.config.get("archive_after")) || 30; }
  archivable(events, known) {
    const before = this.now - this.days() * DAY, last = p => Math.max(at(p.t), at(when(p.end) ?? "") || 0);
    return [...events].flatMap(([n, of]) => !known.has(n) ? [] : of.filter(p => p.hot && !p.open && last(p) < before && (known.get(n).closed || p !== of.at(-1))));
  }
  // Added to the archive first, then taken out: if it stops halfway, an event is there twice, never lost, and the next time puts it right.
  async archive() {
    const {vault} = this.app, lines = this.old.map(p => p.line), move = new Set(lines), hot = vault.getFileByPath(`${this.folder}/Events.md`);
    this.old = []; this.draw();
    try {
      const {head} = readTable(await vault.read(hot)), empty = tableRow(head) + "\n|" + "---|".repeat(head.length) + "\n";
      const cold = vault.getFileByPath(this.archivePath()) ?? await vault.create(this.archivePath(), empty);
      await vault.process(cold, text => addRows(text, head, lines));
      await vault.process(hot, text => text.split("\n").filter(l => !move.has(l)).join("\n"));
      new Notice(`${lines.length} event${lines.length > 1 ? "s" : ""} moved to Events Archive. "All" still shows them.`);
    } catch (e) { new Notice(`Archiving failed: ${e.message}`); }
    this.onDataUpdated();
  }

  item(file, f, p) {
    const m = {n: file.basename, path: file.path, p, type: plain(f.type), step: plain(f.step), steps: this.types.get(plain(f.type)) ?? []};
    m.facts = Object.entries(f).filter(([k, v]) => !OWN.includes(k) && plain(v)).map(([k, v]) => [this.config.getDisplayName(`note.${k}`) || k, plain(v)]);
    const open = p.filter(e => e.open).sort((a, b) => a.kind.order - b.kind.order || at(b.t) - at(a.t));
    m.why = open[0]; m.others = Math.max(0, open.length - 1);
    m.line = m.why ?? p.at(-1);
    m.section = m.line?.kind.section ?? REST;
    m.trouble = open.some(e => e.kind.colour === "red");
    m.k = m.steps.indexOf(m.step);
    m.c = m.trouble ? "red" : m.k === m.steps.length - 1 ? "green" : "blue";
    return m;
  }
  ranges() { return `<div class="range">${RANGES.map(r => `<button aria-pressed="${r === this.range}">${r}</button>`).join("")}</div>`; }
  warning() {
    const w = this.warnings, late = this.next && this.now > at(this.next) + HOUR / 12 ? [`This may be out of date: the next check was due ${this.label(this.next)}.`] : [];
    return [...late, ...w.slice(0, 3), ...(w.length > 3 ? [`And ${w.length - 3} more like these.`] : [])].map(t => `<p class="warn">${esc(t)}</p>`).join("");
  }

  // --- time
  axis() {
    const d = new Date(this.now), midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), times = this.items.flatMap(m => m.p.filter(p => !dayOnly(p.t)).map(p => at(p.t)));
    if (this.range === "Today") {
      const first = Math.min(...times.filter(t => t >= midnight), this.now), from = Math.min(midnight + 8 * HOUR, midnight + Math.floor((first - midnight) / HOUR) * HOUR), ticks = [];
      for (let h = 0; h < 24; h += 3) if (midnight + h * HOUR > from && midnight + h * HOUR < this.now) ticks.push([midnight + h * HOUR, `${h}:00`]);
      return {start: midnight, from, ticks};
    }
    const first = Math.min(...this.items.flatMap(m => m.p.map(p => at(p.t))), this.now), week = midnight - 6 * DAY;
    const from = this.range === "7 days" ? week : Math.min(first - 2 * DAY, week), n = Math.max(1, Math.round((midnight - from) / DAY / 3.3));
    return {start: from, from, ticks: [0, 1, 2, 3].map(i => midnight - n * i * DAY).filter(t => t > from).map(t => [t, dm(t)])};
  }
  x(t) { return (t - this.a.from) / (this.now - this.a.from) * 100; }
  label(s) { return !dayOnly(s) && new Date(at(s)).toDateString() === new Date(this.now).toDateString() ? s.slice(11) : dm(at(s)); }
  lasted(from, to = this.now) {
    const h = Math.max(0, to - at(from)) / HOUR;
    return dayOnly(from) && h < 24 ? "less than a day" : h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} days`;
  }
  seen(m) { return m.p.filter(p => at(p.t) >= this.a.start); }
  state(p) { return p.open ? `${this.lasted(p.t)} so far` : !p.end ? "" : when(p.end) ? `settled ${this.label(when(p.end))}` : `settled: ${p.end}`; }

  resize() {
    const w = this.el.clientWidth, size = w > 1200 ? "" : w > 860 ? "mid" : w > 560 ? "narrow" : "small";
    if (!w || size === this.size) return;
    this.size = size;
    for (const s of ["mid", "narrow", "small"]) this.el.toggleClass(s, size === s);
    this.width = size ? 220 : 320;
    if (this.kinds) this.draw();
  }

  hover(e) {
    const text = e.target.closest?.("[data-tip]:not([data-tip=''])")?.dataset.tip;
    if (!text) return this.hideTip();
    const doc = this.el.ownerDocument, win = doc.defaultView;
    this.tip ??= doc.body.createDiv({cls: "happenboard-tip"});
    this.tip.setText(text);
    const {offsetWidth: w, offsetHeight: h} = this.tip;
    this.tip.style.left = Math.min(e.clientX + 12, win.innerWidth - w - 12) + "px";
    this.tip.style.top = (e.clientY + 18 + h > win.innerHeight ? e.clientY - h - 10 : e.clientY + 18) + "px";
  }
  hideTip() { this.tip?.remove(); this.tip = null; }
}

class Dashboard extends View {
  constructor(...a) { super("happenboard", ...a); Object.assign(this, {full: new Set(), openItem: null, legend: false}); }

  // --- drawing
  // Marks that would touch become a stack: the newest in front and in its true place, each older one half behind it.
  strip(m) {
    const groups = [], w = this.width / 100;
    for (const p of this.seen(m).reverse()) {
      if (at(p.t) > this.now || this.range === "Today" && dayOnly(p.t)) continue;   // no place on this axis
      const px = this.x(at(p.t)) * w, g = groups.at(-1);
      if (g && g.px - STEP * (Math.min(g.of.length, MOST) - 1) - px < COIN + 1) g.of.push(p); else groups.push({px, of: [p]});
    }
    const bar = m.why ? `<b class="${m.why.kind.colour}" style="left:${Math.min(100, Math.max(0, this.x(at(m.why.t))))}%;right:0"></b>` : "";
    return `<div class="strip">${bar}${groups.map(g => {
      const show = g.of.slice(0, MOST).reverse(), tip = [...g.of].reverse().map(p => `${this.label(p.t)}  ${p.kind.name}: ${p.text}`).join("\n");
      return `<span class="g" data-tip="${esc(tip)}" style="left:${g.px}px;width:${13 + STEP * (show.length - 1)}px">${show.map((p, i) =>
        mark(p, COIN, `left:${1 + STEP * i}px${g.of.length > MOST && !i ? ";opacity:.45" : ""}`)).join("")}</span>`; }).join("")}</div>`;
  }
  // The latest five in the period, and whatever is still open, however old.
  timeline(m) {
    const all = [...m.p].reverse(), last = this.seen(m).reverse().slice(0, 5);
    const show = this.full.has(m.path) ? all : all.filter(p => p.open || last.includes(p)), rest = all.length - show.length;
    const more = p => [this.state(p), ...p.more.map(([k, v]) => `${k}: ${when(v) ? this.label(when(v)) : plain(v)}`)].filter(Boolean).join(" · ");
    return (show.length ? `<ol>${show.map(p => `<li><time>${this.label(p.t)}</time><span><em>${esc(p.kind.name)}:</em> ${esc(p.text)} <small>${esc(more(p))}</small></span>${mark(p, 12, "", p.kind.meaning)}</li>`).join("")}</ol>`
      : `<p class="none">Nothing in this period.</p>`) + (rest ? `<button class="more" data-path="${esc(m.path)}">Show ${rest} earlier</button>` : "");
  }
  row(m) {
    const steps = m.k < 0 ? "" : `<span class="steps ${m.c}">${m.steps.map((_, j) => `<u class="${j <= m.k ? "on" : ""}"></u>`).join("")}</span>`;
    const tip = m.k < 0 ? m.type : `${m.type}, step ${m.k + 1} of ${m.steps.length}: ${m.steps.join(", ")}`;
    return `<details data-path="${esc(m.path)}" ${m.path === this.openItem ? "open" : ""}><summary class="grid"><span class="name">${esc(m.n)}</span>
<span class="stage" data-tip="${esc(tip)}">${steps}${esc(m.step)}</span>
<span class="text">${esc(m.line?.text ?? "No events yet.")}${m.others ? ` <small class="plus" data-tip="Open it to see everything that is still open">+${m.others} open</small>` : ""}</span>${this.strip(m)}<span class="last r">${m.p.length ? this.label(m.p.at(-1).t) : ""}</span></summary>
<div class="body"><div><h3>Timeline</h3>${this.timeline(m)}</div><div class="facts">${m.facts.map(([k, v]) => `<h3>${esc(k)}</h3><p>${esc(v)}</p>`).join("")}<button class="open-note" data-path="${esc(m.path)}">Open note</button></div></div></details>`;
  }
  draw() {
    this.a = this.axis();
    const kinds = [...this.kinds.values()], sections = [...new Set([...kinds.map(k => k.section).filter(s => s !== REST), REST])];
    const key = open => kinds.filter(k => k.open === open).map(k => `<span data-tip="${esc(k.meaning)}">${mark({kind: k, open}, 12)}${esc(k.name)}</span>`).join("");
    const step = (c, n) => `<span class="${c}"><span class="steps"><u class="on"></u></span>${n}</span>`;
    this.el.innerHTML = `<div class="inner"><header class="grid"><h1>${esc(this.config.name)}</h1><span class="asof">${this.checked ? `Checked ${this.label(this.checked)}` : ""}</span>
${this.ranges()}
<div class="axis">${this.a.ticks.map(([t, l]) => `<span style="left:${this.x(t)}%">${l}</span>`).join("")}</div><span class="r">Changed</span></header>${this.warning()}
${sections.map((name, i) => { const of = this.items.filter(m => m.section === name); return of.length ? `<section class="${!i && kinds.length ? `first ${kinds[0].colour}` : ""}"><h2>${esc(name)}<i>${of.length}</i></h2>${of.map(m => this.row(m)).join("")}</section>` : ""; }).join("") || `<p class="none">No items yet.</p>`}
<details class="legend" ${this.legend ? "open" : ""}><summary>What the icons mean</summary><footer><div><strong>Open until settled</strong>${key(true)}</div><div><strong>Happened</strong>${key(false)}</div><div>Solid: still open. Outlined: settled, or simply happened.</div>
<div><strong>Squares</strong>${step("blue", "On the way")}${step("green", "Last step reached")}${step("red", "Something red is still open")}</div></footer></details></div>`;
  }
  // --- interaction
  click(e) {
    const t = e.target, range = t.closest(".range button"), more = t.closest(".more"), note = t.closest(".open-note"), row = t.closest("summary")?.parentElement;
    if (range) { this.range = range.textContent; this.full.clear(); this.onDataUpdated(); }
    else if (more) { this.full.add(more.dataset.path); this.draw(); }
    else if (note) this.app.workspace.openLinkText(note.dataset.path, "", "tab");
    else if (row) {
      e.preventDefault(); this.hideTip();
      if (row.hasClass("legend")) this.legend = !this.legend; else this.openItem = this.openItem === row.dataset.path ? null : row.dataset.path;
      this.draw();
    }
  }
}

// The events themselves, newest first, one block per day.
class Events extends View {
  constructor(...a) { super("happenboard-events", ...a); this.openOnly = false; }

  draw() {
    this.a = this.axis();
    const rows = this.items.flatMap(m => (this.openOnly ? m.p.filter(p => p.open) : this.seen(m)).map(p => ({...p, path: m.path})))
      .sort((a, b) => at(b.t) - at(a.t)), days = Map.groupBy(rows, p => p.t.slice(0, 10));
    const row = p => `<div class="event"><time>${dayOnly(p.t) ? "" : p.t.slice(11)}</time><span class="kind" data-tip="${esc(p.kind.meaning)}">${mark(p, 12)}${esc(p.kind.name)}</span>
<a class="name" data-path="${esc(p.path)}">${esc(p.n)}</a><span class="what">${esc(p.text)}</span><span class="last r">${esc(this.state(p))}</span></div>`;
    this.el.innerHTML = `<div class="inner"><header class="bar"><h1>${esc(this.config.name)}</h1><button class="toggle" aria-pressed="${this.openOnly}" data-tip="Everything not settled yet, however old">Still open</button><span class="gap"></span>${this.old.length ? `<button class="toggle archive" data-tip="Moves events older than ${this.days()} days to the Events Archive table.\nWhat is still open stays, and so does the latest event of each unfinished item.">Archive ${this.old.length} old</button>` : ""}${this.ranges()}</header>${this.warning()}
${[...days].map(([d, of]) => `<section><h2>${new Date(at(d)).toLocaleDateString("en-GB", {weekday: "long", day: "numeric", month: "long"})}<i>${of.length}</i></h2>${of.map(row).join("")}</section>`).join("") || `<p class="none">Nothing here.</p>`}</div>`;
    this.el.toggleClass("all-open", this.openOnly);
  }
  click(e) {
    const range = e.target.closest(".range button"), name = e.target.closest("a.name");
    if (name) return this.app.workspace.openLinkText(name.dataset.path, "", "tab");
    if (e.target.closest(".archive")) { this.hideTip(); return this.archive(); }
    if (range) { this.range = range.textContent; this.openOnly = false; this.hideTip(); return this.onDataUpdated(); }
    if (e.target.closest(".toggle")) this.openOnly = !this.openOnly; else return;
    this.hideTip(); this.draw();
  }
}

// --- a new board: a first example to change or delete; from then on only what is in the folder counts
function newBoard(folder, name) {
  const note = p => `---\n${stringifyYaml(p)}---\n`, head = tableRow(COLUMNS) + "\n|" + "---|".repeat(COLUMNS.length) + "\n";
  const view = (type, name, sub, more = {}, ...filters) => ({type, name, filters: {and: [`file.inFolder(${JSON.stringify(`${folder}/${sub}`)})`, ...filters]}, ...more});
  const kind = (order, open, section, colour, icon, meaning) => note({order, open, section, colour, icon, meaning});
  return {
    "Types/Task.md": note({steps: ["To do", "Doing", "Done"]}),
    "Kinds/Waiting for you.md": kind(1, true, "Needs you", "amber", "question", "Open until you answer or act."),
    "Kinds/Waiting for others.md": kind(2, true, "Waiting for others", "pink", "play", "Open until someone else acts."),
    "Kinds/Progress.md": kind(3, false, "Good to know", "blue", "dot", "A step forward."),
    "Events.md": head,
    [`${name}.base`]: stringifyYaml({views: [
      view("happenboard", name, "Items", {folder}, "closed.isEmpty()"), view("happenboard-events", "Events", "Items", {folder}),
      view("table", "Items", "Items", {order: ["file.name", "type", "step", "closed"]}), view("table", "Types", "Types", {order: ["file.name", "steps"]}),
      view("table", "Kinds", "Kinds", {order: ["file.name", "order", "open", "section", "colour", "icon", "meaning"], sort: [{property: "order", direction: "ASC"}]})]})};
}

class AskName extends Modal {
  constructor(app, done) { super(app); this.done = done; }
  onOpen() {
    let name = "";
    const go = async () => { if (await this.done(name.trim())) this.close(); };
    this.setTitle("New happenboard");
    new Setting(this.contentEl).setName("Name").addText(t => { t.onChange(v => { name = v; }); t.inputEl.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) go(); }); });
    new Setting(this.contentEl).addButton(b => b.setButtonText("Create").setCta().onClick(go));
  }
}

module.exports = class extends Plugin {
  onload() {
    this.registerBasesView("happenboard", {name: "Happenboard", icon: "lucide-layout-list", factory: (c, el) => new Dashboard(c, el)});
    this.registerBasesView("happenboard-events", {name: "Happenboard events", icon: "lucide-history", factory: (c, el) => new Events(c, el)});
    this.registerEvent(this.app.workspace.on("file-menu", (menu, file) => {
      if (file instanceof TFolder) menu.addItem(i => i.setTitle("New happenboard").setIcon("lucide-layout-list").onClick(() => new AskName(this.app, name => this.create(file, name)).open()));
    }));
    let last = Promise.resolve();                                             // one at a time: a move reports every subfolder too
    this.registerEvent(this.app.vault.on("rename", (file, old) => { if (file instanceof TFolder) last = last.then(() => this.moved(old, file.path)).catch(e => new Notice(`Happenboard couldn't follow the moved folder: ${e.message}`)); }));
  }

  // True when done; false, with a notice, when the name can't be used.
  async create(parent, name) {
    const {vault, workspace} = this.app, folder = parent.isRoot() ? name : `${parent.path}/${name}`;
    const wrong = !name ? "Give it a name." : /[\\/:*?"<>|#^[\]]|^\.|\.$/.test(name) ? 'A name can\'t contain \\ / : * ? " < > | # ^ [ ] or start or end with a dot.'
      : await vault.adapter.exists(folder) ? `"${name}" already exists here.` : "";
    if (wrong) { new Notice(wrong); return false; }
    try {
      for (const sub of ["", "/Items", "/Types", "/Kinds"]) await vault.createFolder(folder + sub);
      for (const [path, text] of Object.entries(newBoard(folder, name))) await vault.create(`${folder}/${path}`, text);
      await workspace.getLeaf("tab").openFile(vault.getFileByPath(`${folder}/${name}.base`));
    } catch (e) { new Notice(`Creating the board failed: ${e.message}`); }
    return true;
  }

  // A board's Base names its folder by path, so the path follows when that folder, or one above it, is moved or renamed.
  async moved(old, now) {
    const {vault} = this.app, path = new RegExp(`(^|[\\s"'])${old.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=[/"']|\\s*$)`, "gm");
    for (const f of vault.getFiles().filter(f => f.extension === "base")) {
      const text = await vault.read(f);
      if (/type: happenboard/.test(text) && text.search(path) >= 0) await vault.process(f, t => t.replace(path, (_, before) => before + now));
    }
  }
};
