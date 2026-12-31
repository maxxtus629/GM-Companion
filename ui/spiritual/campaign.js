// The game master's notes: one flat list of entries, each of which may sit inside another.
// Entries are shared between dragons, so a city added under Locations is also where its NPCs are
// listed. Sessions are looser: each can be attached to any number of storylines and locations.

/**
 * What each kind of entry is called, what its page holds, and which kinds it can sit inside.
 * `loose` is the heading for entries that aren't inside anything, and `home` labels the picker
 * that moves an entry. `related` lists the kinds shown on its page, with their headings.
 */
export const KINDS = {
  plot: {
    one: "storyline",
    many: "Storylines",
    inside: ["plot"],
    home: { label: "Inside", none: "Nothing (top level)" },
    text: "What happens",
    related: { session: "Sessions" },
  },
  session: {
    one: "session",
    many: "Sessions",
    loose: "Sessions without a storyline",
    inside: [],
    text: "Notes",
    related: { plot: "Storylines", place: "Locations" },
  },
  player: {
    one: "player character",
    many: "Player characters",
    inside: [],
    text: "Lore",
    stats: true,
    playedBy: true,
    related: { item: "Items" },
  },
  item: {
    one: "item",
    many: "Items",
    loose: "Items without an owner",
    inside: ["player", "npc"],
    home: { label: "Belongs to", none: "No one" },
    text: "Description",
    stats: true,
    related: {},
  },
  npc: {
    one: "person",
    many: "People",
    loose: "People without a place",
    inside: ["place"],
    home: { label: "Found in", none: "No place" },
    text: "Lore",
    stats: true,
    related: { item: "Items" },
  },
  place: {
    one: "place",
    many: "Places",
    inside: ["place"],
    home: { label: "Inside", none: "Nothing (top level)" },
    text: "Description",
    maps: true,
    related: { npc: "People here", session: "Sessions here" },
  },
};

/** What a dragon's first column lists. Dragons not named here list only their own kind. */
const FIRST_COLUMN = {
  session: ["plot", "session"],
  item: ["player", "item", "npc"],
  npc: ["place", "npc"],
};

const nests = (kind) => KINDS[kind].inside.includes(kind);

/** Whether two kinds are attached to each other, rather than one sitting inside the other. */
export const attaches = (one, other) =>
  (one === "session" && ["plot", "place"].includes(other)) || (other === "session" && ["plot", "place"].includes(one));

export const COSMERE_STATS = [
  ...["Strength", "Speed", "Intellect", "Willpower", "Awareness", "Presence"],
  ...["Physical defense", "Cognitive defense", "Spiritual defense"],
  ...["Health", "Focus", "Investiture", "Deflect", "Movement"],
];

export class Campaign {
  atlas = null; // The maps, which say how places connect. See maps/atlas.js.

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
    return this.#inOrder(kind, (entry) => entry.parent === parent);
  }

  /** Every entry of one kind, wherever it is. */
  all(kind) {
    return this.#inOrder(kind, () => true);
  }

  #inOrder(kind, matches) {
    const found = this.entries.filter((entry) => entry.kind === kind && matches(entry));
    // Storylines and sessions keep the order they were added in; the rest read best by name.
    if (kind === "plot" || kind === "session") return found;
    return found.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }

  /** Adds an entry, inside or attached to `parent` if that is given. */
  add(kind, name, parent = null) {
    const entry = { id: crypto.randomUUID(), kind, parent: null, name, text: "" };
    if (KINDS[kind].stats) entry.stats = [];
    this.entries.push(entry);
    const other = this.get(parent);
    if (other && attaches(kind, other.kind)) this.attach(entry, other);
    else entry.parent = parent;
    return entry;
  }

  /** Removes one entry. Whatever it held moves up a level, if it can go there. */
  remove(id) {
    const removed = this.get(id);
    const above = this.get(removed.parent);
    this.entries = this.entries.filter((entry) => entry !== removed);
    for (const entry of this.entries) {
      if (entry.parent === id) entry.parent = KINDS[entry.kind].inside.includes(above?.kind) ? above.id : null;
      if (!entry.attached?.includes(id)) continue;
      this.detach(entry, removed);
      if (above && removed.kind === "plot") this.attach(entry, above);
    }
  }

  /** Attaches a session to a storyline or location. They can be given in either order. */
  attach(one, other) {
    const [session, to] = one.kind === "session" ? [one, other] : [other, one];
    this.detach(session, to);
    session.attached.push(to.id);
  }

  detach(one, other) {
    const [session, from] = one.kind === "session" ? [one, other] : [other, one];
    session.attached = (session.attached ?? []).filter((id) => id !== from.id);
  }

  /** The entries of one kind that are inside this one or attached to it. */
  related(entry, kind) {
    if (!attaches(entry.kind, kind)) return this.inside(entry.id, kind);
    if (kind === "session") return this.#inOrder(kind, (session) => session.attached?.includes(entry.id));
    return this.#inOrder(kind, ({ id }) => entry.attached?.includes(id));
  }

  /** Places joined to this one by a path on a point crawl. */
  neighbors(entry) {
    const found = entry.kind === "place" ? (this.atlas?.neighbors(entry.id) ?? []) : [];
    return this.#inOrder("place", ({ id }) => found.includes(id));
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
      .filter((home) => KINDS[entry.kind].inside.includes(home.kind) && !this.path(home.id).includes(entry))
      .map((home) => ({ id: home.id, name: this.pathName(home) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  pathName(entry) {
    return this.path(entry.id)
      .map((step) => step.name)
      .join(" › ");
  }
}

/**
 * Works out the columns for a dragon. `trail` lists what has been chosen, one step per column:
 * a step opens the list of what is inside an entry, or the entry's own page if `page` is true.
 * From a page, the next step is the page of something connected to it.
 */
export function columnsFor(campaign, tab, trail) {
  const columns = [{ parent: null, groups: firstGroups(campaign, tab) }];
  for (const { id, page } of trail) {
    columns.push(page ? { page: id } : { parent: id, groups: groupsInside(campaign, tab, campaign.get(id)) });
  }
  return columns;
}

/** The step for choosing an entry: its page if it is the end of the line, otherwise a list. */
export function stepInto(campaign, tab, entry) {
  const holdsMore = nests(tab) && campaign.inside(entry.id, tab).length > 0;
  return { id: entry.id, page: entry.kind === tab && !holdsMore };
}

/** The part of a trail that can still be followed, after things were moved or deleted. */
export function followable(campaign, tab, trail) {
  const end = trail.findIndex(({ id, page }, index) => {
    const entry = campaign.get(id);
    if (!entry) return true;
    const previous = trail[index - 1];
    if (previous?.page) {
      const from = campaign.get(previous.id);
      const related = Object.keys(KINDS[from.kind].related).some((kind) => campaign.related(from, kind).includes(entry));
      return !related && !campaign.neighbors(from).includes(entry);
    }
    if (previous?.id === id) return !page;
    const column = columnsFor(campaign, tab, trail.slice(0, index)).at(-1);
    return !column.groups.some((group) => group.entries.includes(entry));
  });
  return end === -1 ? trail : trail.slice(0, end);
}

/** The steps that lead to an entry's page in its own dragon. */
export function trailTo(campaign, entry) {
  const tab = entry.kind;
  const shown = new Set([tab, ...(FIRST_COLUMN[tab] ?? [])]);
  // A session on several storylines is shown under the first.
  const [storyline] = tab === "session" ? campaign.related(entry, "plot") : [];
  const steps = [...(storyline ? campaign.path(storyline.id) : []), ...campaign.path(entry.id)]
    .filter((step) => shown.has(step.kind))
    .map(({ id }) => ({ id, page: false }));
  const last = stepInto(campaign, tab, entry);
  return [...steps.slice(0, -1), last, ...(last.page ? [] : [{ id: entry.id, page: true }])];
}

function firstGroups(campaign, tab) {
  return (FIRST_COLUMN[tab] ?? [tab]).map((kind) => {
    // An owner is listed under Items wherever they are, not only if they have no place.
    const isOwner = tab === "item" && kind !== "item";
    const entries = isOwner ? campaign.all(kind) : campaign.inside(null, kind);
    return {
      kind,
      heading: (kind === tab && KINDS[kind].loose) || KINDS[kind].many,
      entries: kind === "session" ? entries.filter((entry) => !campaign.related(entry, "plot").length) : entries,
    };
  });
}

function groupsInside(campaign, tab, parent) {
  const kinds = parent.kind !== tab && nests(parent.kind) ? [tab, parent.kind] : [tab];
  return kinds.map((kind) => ({
    kind,
    heading: kind === "item" ? `Items of ${parent.name}` : `${KINDS[kind].many} in ${parent.name}`,
    entries: campaign.related(parent, kind),
  }));
}
