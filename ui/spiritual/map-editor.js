import { button, make } from "../elements.js";
import { LABELS, numbered, OBSTACLES } from "../maps/atlas.js";
import { Board } from "../maps/board.js";

const TOOLS = {
  point: { points: "Points", paths: "Paths" },
  battle: { tokens: "Tokens", obstacles: "Obstacles", grid: "Grid" },
};

/** The picker for a map's label, used here and on a location's page. */
export function labelPicker(map, onChange) {
  const picker = make(
    "select",
    { ariaLabel: "Map label" },
    ...Object.entries(LABELS).map(([value, textContent]) => make("option", { value, textContent })),
  );
  picker.value = map.label;
  picker.addEventListener("change", () => onChange(picker.value));
  return picker;
}

/** Fills the Spiritual window with one map and the tools for setting it up. */
export class MapEditor {
  #id = null;

  constructor({ element, campaign, atlas, saveNotes, saveMaps, onView, onClose }) {
    Object.assign(this, { element, campaign, atlas, saveNotes, saveMaps, onView });
    this.frame = make("div", { className: "editor-board" });
    this.side = make("aside");
    this.bar = make("header");
    element.replaceChildren(this.bar, this.frame, this.side);
    this.board = new Board({
      element: this.frame,
      atlas,
      people: campaign,
      save: () => {
        saveMaps();
        this.#drawSide();
      },
      on: {
        point: (point) => this.#choosePoint(point),
        path: (one, other) => this.#change(() => atlas.togglePath(this.#map, one, other)),
        token: (token) => this.#select(token.id),
        spot: (x, y) => this.#pressSpot(x, y),
      },
    });
    element.addEventListener("close", () => {
      this.#id = null;
      this.board.clear();
      onClose();
    });
  }

  get #map() {
    return this.atlas.get(this.#id);
  }

  async open(map, url) {
    this.#id = map.id;
    this.#useTool(null);
    this.#drawBar();
    this.element.showModal();
    this.#drawSide();
    await this.board.show(map, url);
  }

  /** Draws again after the other window changed something. */
  refresh() {
    if (!this.#id) return;
    if (!this.#map) return this.element.close();
    this.board.map = this.#map;
    this.#draw();
  }

  #draw() {
    this.board.draw();
    this.#drawSide();
  }

  #change(action) {
    action();
    this.saveMaps();
    this.#draw();
  }

  #select(id) {
    this.board.ghost = null;
    this.board.selected = id;
    this.#draw();
  }

  /** Switches tool, or to the first one for this kind of map if none is given. */
  #useTool(tool) {
    this.board.tool = tool ?? Object.keys(TOOLS[this.#map.label] ?? {})[0] ?? null;
    this.board.selected = null;
    this.board.ghost = null;
  }

  #drawBar() {
    const map = this.#map;
    const name = make("input", { ariaLabel: "Map name", value: map.name, autocomplete: "off" });
    name.addEventListener("input", () => {
      if (!name.value.trim()) return;
      this.#map.name = name.value.trim();
      this.saveMaps();
    });
    name.addEventListener("change", () => (name.value = this.#map.name));
    const label = labelPicker(map, (value) =>
      this.#change(() => {
        this.#map.label = value;
        this.#useTool(null);
      }),
    );
    this.bar.replaceChildren(
      button("", () => this.element.close(), { className: "close", ariaLabel: "Close", title: "Close" }),
      name,
      label,
      button("View map", () => this.onView(this.#map), { className: "view" }),
    );
  }

  #drawSide() {
    const map = this.#map;
    if (!map) return;
    const { tool } = this.board;
    const tools = Object.entries(TOOLS[map.label] ?? {}).map(([value, label]) =>
      button(
        label,
        () => {
          this.#useTool(value);
          this.#draw();
        },
        { ariaPressed: String(value === tool) },
      ),
    );
    const panels = {
      points: () => this.#pointsPanel(map),
      paths: () => this.#pathsPanel(map),
      tokens: () => this.#tokensPanel(map),
      obstacles: () => this.#obstaclesPanel(map),
      grid: () => this.#gridPanel(map),
    };
    const plain =
      map.label === "hex"
        ? "Hex crawls show as a plain picture for now."
        : "Label this a point crawl to add locations to it, or a battle map to add a grid and tokens.";
    this.side.replaceChildren(
      ...(tools.length ? [make("div", { className: "tools" }, ...tools)] : []),
      ...(tool ? panels[tool]() : [hint(plain)]),
    );
  }

  // Point crawls

  #choosePoint(point) {
    const { tool, selected } = this.board;
    const from = this.#map.points.find(({ id }) => id === selected);
    if (tool === "paths" && from && from !== point) this.#change(() => this.atlas.togglePath(this.#map, from, point));
    else this.#select(tool === "paths" && from ? null : point.id);
  }

  #pressSpot(x, y) {
    if (this.board.tool !== "points") return this.#select(null);
    this.#select(null);
    this.board.ghost = { x, y };
    this.#draw();
    this.side.querySelector("input, select")?.focus();
  }

  #pointsPanel(map) {
    const { ghost, selected } = this.board;
    if (ghost) return this.#newPoint(map, ghost);
    const point = map.points.find(({ id }) => id === selected);
    if (!point) return [hint("Click the map to add a point. Drag a point to move it, or click one to change it.")];

    const place = this.campaign.get(point.place);
    const main = this.atlas.mainOf(point.place);
    const joined = this.atlas.joinedTo(map, point).map((other) => this.campaign.get(other.place).name);
    const partyHere = this.atlas.party === point.place;
    return [
      make("h2", { textContent: place.name }),
      hint(main ? `Clicking it opens ${main.name}.` : "It has no map yet. Add one on its page under Locations."),
      hint(joined.length ? `Connected to ${joined.join(", ")}.` : "Not connected to anything yet. Use Paths to connect it."),
      make(
        "div",
        { className: "adders" },
        button("Put the party here", () => this.#change(() => (this.atlas.party = point.place)), { disabled: partyHere }),
        button("Remove point", () => {
          this.board.selected = null;
          this.#change(() => this.atlas.removePoint(map, point));
        }),
      ),
    ];
  }

  #newPoint(map, { x, y }) {
    const add = (place) => {
      const point = this.atlas.addPoint(map, place, x, y);
      this.saveMaps();
      this.#select(point.id);
    };
    const free = this.campaign.all("place").filter(({ id }) => !map.points.some((point) => point.place === id));
    const picker = this.#picker("Choose a location…", [["", free]], ({ id }) => add(id));
    const create = this.#nameForm("New location", "Add", (name) => {
      const place = this.campaign.add("place", name, map.place);
      this.saveNotes();
      add(place.id);
    });
    return [
      make("h2", { textContent: "Which location is this?" }),
      create,
      ...(free.length ? [hint("Or one you already have:"), picker] : []),
      make("div", { className: "adders" }, button("Cancel", () => this.#select(null))),
    ];
  }

  #pathsPanel(map) {
    const from = map.points.find(({ id }) => id === this.board.selected);
    if (!from) return [hint("Click a point to start from. To remove a path, click it.")];
    const name = this.campaign.get(from.place).name;
    return [
      make("h2", { textContent: `From ${name}` }),
      hint("Click each point it connects to. Click a connected point again to disconnect it."),
      make("div", { className: "adders" }, button("Done", () => this.#select(null))),
    ];
  }

  // Battle maps

  #tokensPanel(map) {
    const token = map.tokens.find(({ id }) => id === this.board.selected);
    const add = (tokens) => {
      const added = this.atlas.addTokens(map, tokens, this.board.ratio);
      this.saveMaps();
      this.#select(added.length === 1 ? added[0].id : null);
    };
    const unused = (kind) => this.campaign.all(kind).filter(({ id }) => !map.tokens.some(({ who }) => who === id));
    const groups = [
      ["Players", unused("player")],
      ["NPCs", unused("npc")],
    ];
    const count = make("input", { type: "number", min: 1, max: 30, value: 1, ariaLabel: "How many", className: "count" });
    const enemies = this.#nameForm(
      "Enemy name",
      "Add",
      (name) => add(numbered(name, Math.min(Math.max(count.valueAsNumber || 1, 1), 30), map.tokens).map((name) => ({ name }))),
      count,
    );
    const characters = this.#picker("Add a character…", groups, ({ id }) => add([{ who: id }]));
    return [
      token ? this.#tokenFields(map, token) : hint("Drag tokens to move them. Click one to change it."),
      make("h2", { textContent: "Players and NPCs" }),
      characters,
      make("h2", { textContent: "Enemies" }),
      enemies,
      this.#confirm("Combat finished…", "Take every token off this map? Obstacles stay.", "Combat finished", () => {
        this.board.selected = null;
        this.#change(() => this.atlas.finishCombat(map));
      }),
    ];
  }

  #tokenFields(map, token) {
    const who = this.campaign.get(token.who);
    const name = make("input", { value: token.name, placeholder: who?.name ?? "", autocomplete: "off" });
    name.addEventListener("input", () => {
      token.name = name.value.trim();
      this.saveMaps();
      this.board.draw();
    });
    const size = make(
      "select",
      {},
      ...[1, 2, 3, 4].map((n) => make("option", { value: n, textContent: `${n} × ${n} squares` })),
    );
    size.value = token.size;
    size.addEventListener("change", () => this.#change(() => (token.size = Number(size.value))));
    return make(
      "section",
      { className: "token-fields" },
      field("Name players see", name),
      field("Size", size),
      make(
        "div",
        { className: "adders" },
        button("Remove token", () => {
          this.board.selected = null;
          this.#change(() => this.atlas.removeToken(map, token));
        }),
        button("Done", () => this.#select(null)),
      ),
    );
  }

  #obstaclesPanel(map) {
    const brush = (value, label) =>
      button(
        label,
        () => {
          this.board.brush = value;
          this.#drawSide();
        },
        { className: "brush", ariaPressed: String(this.board.brush === value), data: { kind: value ?? "erase" } },
      );
    return [
      hint("Pick one, then click or drag across squares. Click a square again to clear it."),
      make(
        "div",
        { className: "brushes" },
        ...Object.entries(OBSTACLES).map(([kind, label]) => brush(kind, label)),
        brush(null, "Erase"),
      ),
      this.#confirm("Clear obstacles…", "Remove every obstacle from this map?", "Clear obstacles", () =>
        this.#change(() => (map.obstacles = {})),
      ),
    ];
  }

  #gridPanel(map) {
    const { grid } = map;
    const inputs = [
      make("input", { type: "range", min: 4, max: 80, step: 0.1, ariaLabel: "Squares across" }),
      make("input", { type: "number", min: 4, max: 80, step: 0.1, ariaLabel: "Squares across" }),
    ];
    for (const input of inputs) {
      input.value = grid.across;
      input.addEventListener("input", () => {
        const across = input.valueAsNumber;
        if (!(across >= 4 && across <= 80)) return;
        grid.across = across;
        for (const other of inputs) if (other !== input) other.value = across;
        this.saveMaps();
        this.board.draw();
      });
    }
    // A tenth of a square at a time.
    const nudge = (label, name, x, y) =>
      button(label, () => this.#change(() => {
        grid.x += x / grid.across / 10;
        grid.y += y / grid.across / 10;
      }), { ariaLabel: `Move the grid ${name}`, title: `Move the grid ${name}` });
    const shown = make("input", { type: "checkbox", checked: grid.shown });
    shown.addEventListener("change", () => this.#change(() => (grid.shown = shown.checked)));
    return [
      hint("Drag the map to slide the grid into place."),
      field("Squares across the picture", make("div", { className: "across" }, ...inputs)),
      make("h2", { textContent: "Fine position" }),
      make(
        "div",
        { className: "adders" },
        nudge("←", "left", -1, 0),
        nudge("→", "right", 1, 0),
        nudge("↑", "up", 0, -1),
        nudge("↓", "down", 0, 1),
      ),
      make("label", { className: "check" }, shown, "Show the grid to players"),
    ];
  }

  // Shared parts

  #picker(label, groups, choose) {
    const picker = make("select", { ariaLabel: label }, make("option", { value: "", textContent: label }));
    for (const [heading, entries] of groups) {
      const options = entries
        .map((entry) => ({ id: entry.id, name: this.campaign.pathName(entry) }))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
        .map(({ id, name }) => make("option", { value: id, textContent: name }));
      if (options.length) picker.append(...(heading ? [make("optgroup", { label: heading }, ...options)] : options));
    }
    picker.disabled = picker.options.length === 1;
    picker.addEventListener("change", () => picker.value && choose(this.campaign.get(picker.value)));
    return picker;
  }

  #nameForm(placeholder, action, use, extra) {
    const input = make("input", { name: "name", placeholder, ariaLabel: placeholder, autocomplete: "off" });
    const submit = (event) => {
      event.preventDefault();
      if (input.value.trim()) use(input.value.trim());
    };
    return make("form", { on: { submit } }, input, extra, make("button", { type: "submit", textContent: action }));
  }

  #confirm(label, question, action, run) {
    const place = make("div", { className: "delete" });
    const reset = () => place.replaceChildren(button(label, ask));
    const ask = () => {
      const keep = button("Cancel", reset);
      place.replaceChildren(make("p", { textContent: question }), button(action, run, { className: "danger" }), keep);
      keep.focus();
    };
    reset();
    return place;
  }
}

const hint = (textContent) => make("p", { className: "hint", textContent });
const field = (label, input) => make("label", {}, make("span", { textContent: label }), input);
