// The game master's notes: one flat list of entries, each of which may sit inside another.
// Places are shared, so a city added under Locations is also where its NPCs are listed.

/** What each kind of entry is called, what it can sit inside, and what its page holds. */
export const KINDS = {
  plot: { one: "storyline", many: "Storylines", inside: "plot", text: "What happens" },
  session: { one: "session", many: "Sessions", text: "Notes" },
  player: { one: "player character", many: "Player characters", text: "Lore", stats: true, playedBy: true },
  item: { one: "item", many: "Items", text: "Description", stats: true },
  npc: { one: "person", many: "People", inside: "place", text: "Lore", stats: true },
  place: { one: "place", many: "Places", inside: "place", text: "Description", map: true },
};

export const COSMERE_STATS = [
  ...["Strength", "Speed", "Intellect", "Willpower", "Awareness", "Presence"],
  ...["Physical defense", "Cognitive defense", "Spiritual defense"],
  ...["Health", "Focus", "Investiture", "Deflect", "Movement"],
];

export class Campaign {
  constructor(entries = []) {
    this.entries = entries;
  }

  /** Reads saved notes. Throws if they are damaged, so they are never mistaken for empty ones. */
  static parse(text) {
    if (text === null) return new Campaign();
    const saved = JSON.parse(text);
    if (saved?.version !== 1 || !Array.isArray(saved.entries)) throw new Error("Unknown notes format");
    return new Campaign(saved.entries);
  }

  toString() {
    return JSON.stringify({ version: 1, entries: this.entries }, null, 2);
  }

  get(id) {
    return this.entries.find((entry) => entry.id === id);
  }

  /** Entries of one kind directly inside `parent`, or at the top level when it is null. */
  inside(parent, kind) {
    const found = this.entries.filter((entry) => entry.parent === parent && entry.kind === kind);
    // Storylines and sessions keep the order they were added in; the rest read best by name.
    if (kind === "plot" || kind === "session") return found;
    return found.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }

  add(kind, name, parent = null) {
    const entry = { id: crypto.randomUUID(), kind, parent, name, text: "" };
    if (KINDS[kind].stats) entry.stats = [];
    this.entries.push(entry);
    return entry;
  }

  /** Removes one entry. Whatever was inside it moves up a level. */
  remove(id) {
    const { parent } = this.get(id);
    for (const entry of this.entries) if (entry.parent === id) entry.parent = parent;
    this.entries = this.entries.filter((entry) => entry.id !== id);
  }

  /** The entry and everything it sits inside, outermost first. */
  path(id) {
    const path = [];
    for (let entry = this.get(id); entry; entry = this.get(entry.parent)) path.unshift(entry);
    return path;
  }

  /** Everywhere an entry could be moved to, which leaves out itself and what is inside it. */
  homesFor(entry) {
    return this.entries
      .filter((home) => home.kind === KINDS[entry.kind].inside && !this.path(home.id).includes(entry))
      .map((home) => ({ id: home.id, name: this.path(home.id).map((step) => step.name).join(" › ") }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
}

/**
 * Works out the columns for a dragon. `trail` lists what has been chosen, one step per column:
 * a step opens the list of what is inside an entry, or the entry's own page if `page` is true.
 */
export function columnsFor(campaign, tab, trail) {
  const columns = [{ parent: null, kinds: listed(campaign, tab, null) }];
  for (const { id, page } of trail) {
    columns.push(page ? { page: id } : { parent: id, kinds: listed(campaign, tab, id) });
  }
  return columns;
}

/** The step for choosing an entry: its page if it is the end of the line, otherwise a list. */
export function stepInto(campaign, tab, entry) {
  const isEnd = entry.kind !== tab || KINDS[tab].inside !== tab || !campaign.inside(entry.id, tab).length;
  const isPlaceOfPeople = tab === "npc" && entry.kind === "place";
  return { id: entry.id, page: isEnd && !isPlaceOfPeople };
}

function listed(campaign, tab, parent) {
  if (tab !== "npc") return [tab];
  // People come first inside a place. At the top, the places do.
  return parent === null ? ["place", "npc"] : ["npc", "place"];
}
