import { columnsFor, COSMERE_STATS, KINDS, stepInto } from "./campaign.js";
import { PICTURE } from "./dragons.js";

/** Makes an element. Text always goes in as text, never as HTML. */
function make(tag, { data, on, ...properties } = {}, ...children) {
  const element = Object.assign(document.createElement(tag), properties);
  Object.assign(element.dataset, data);
  for (const [event, handler] of Object.entries(on ?? {})) element.addEventListener(event, handler);
  element.append(...children.filter((child) => child != null));
  return element;
}

const button = (label, onClick, properties) =>
  make("button", { type: "button", textContent: label, on: { click: onClick }, ...properties });

/** The menu that opens over a dragon: a row of columns, each opened by a choice in the last. */
export class Menu {
  #dragon = null;
  #trails = new Map(); // Where you left off in each dragon, until the window closes.
  #adding = null; // The column and kind of the entry being named, if any.
  #mapUrls = [];

  constructor({ element, viewer, stage, campaign, save, maps, onProblem, onToggle }) {
    Object.assign(this, { element, viewer, stage, campaign, save, maps, onProblem, onToggle });
    window.addEventListener("resize", () => {
      if (!this.#dragon) return;
      this.#place();
      this.#showNewestColumn();
    });
    window.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !this.#dragon || viewer.open) return;
      event.preventDefault();
      if (this.#adding) this.#stopAdding();
      else this.close();
    });
  }

  open(dragon) {
    this.#dragon = dragon;
    this.#adding = null;
    // Something on the way there may have been moved or deleted from another dragon.
    const trail = this.#trails.get(dragon.kind) ?? [];
    const intact = trail.every(({ id }, index) => {
      const entry = this.campaign.get(id);
      if (!entry) return false;
      const previous = trail[index - 1];
      return previous?.id === id || entry.parent === (previous?.id ?? null);
    });
    if (!intact) this.#trails.delete(dragon.kind);
    this.element.replaceChildren();
    this.element.style.setProperty("--tint", dragon.tint);
    this.element.hidden = false;
    this.#render();
    this.element.querySelector(".close").focus({ focusVisible: false });
    this.onToggle(dragon);
  }

  close() {
    const kind = this.#dragon.kind;
    this.#dragon = null;
    this.element.hidden = true;
    this.element.replaceChildren();
    this.#forgetMaps();
    this.onToggle(null);
    document.querySelector(`#dragons button[data-kind="${kind}"]`).focus({ focusVisible: false });
  }

  get #trail() {
    return this.#trails.get(this.#dragon.kind) ?? [];
  }

  /** Replaces everything to the right of a column with the given steps. */
  #go(column, ...steps) {
    this.#adding = null;
    this.#trails.set(this.#dragon.kind, [...this.#trail.slice(0, column), ...steps]);
    this.#render();
    this.element.querySelector(`[data-column="${column}"] [aria-current]`)?.focus({ focusVisible: false });
  }

  #startAdding(column, kind) {
    this.#adding = { column, kind };
    this.#render();
    this.element.querySelector(".new-name").focus();
  }

  #stopAdding() {
    const { column, kind } = this.#adding;
    this.#adding = null;
    this.#render();
    this.element.querySelector(`[data-column="${column}"] [data-add="${kind}"]`)?.focus();
  }

  #render() {
    const scrolls = [...this.element.querySelectorAll(".column")].map((column) => column.scrollTop);
    const before = this.element.querySelector(".columns")?.scrollLeft ?? 0;
    this.#forgetMaps();

    const columns = columnsFor(this.campaign, this.#dragon.kind, this.#trail).map((column, index) =>
      column.page ? this.#page(this.campaign.get(column.page), index) : this.#list(column, index),
    );
    this.element.replaceChildren(
      make(
        "header",
        {},
        button("", () => this.close(), { className: "close", ariaLabel: "Close", title: "Close" }),
        make("h1", { id: "menu-title", textContent: this.#dragon.title }),
      ),
      make("div", { className: "columns" }, ...columns),
    );
    this.#place();

    columns.forEach((column, index) => {
      // The newest column starts at its top, since it may be showing something else now.
      if (index < columns.length - 1 || this.#adding) column.scrollTop = scrolls[index] ?? 0;
    });
    const row = this.element.querySelector(".columns");
    row.scrollLeft = before;
    if (this.#adding) columns[this.#adding.column].scrollIntoView({ block: "nearest", inline: "nearest" });
    else this.#showNewestColumn();
  }

  #showNewestColumn() {
    const row = this.element.querySelector(".columns");
    row.scrollLeft = row.scrollWidth;
  }

  /** Puts the menu over its dragon, moving it only as far as it must to stay in the window. */
  #place() {
    const gap = 16;
    const picture = this.stage.getBoundingClientRect();
    const [x, y] = this.#dragon.menu;
    const { style } = this.element;
    const bottom = picture.bottom - picture.height * 0.036 - 32; // Leaves the artist's credit in view.
    const wantedTop = picture.top + (y / PICTURE.height) * picture.height;
    const top = Math.max(gap, Math.min(wantedTop, bottom - 320));
    style.top = `${top}px`;
    style.height = `${Math.min(bottom - top, 620)}px`;
    style.maxWidth = `${window.innerWidth - gap * 2}px`;
    style.left = "0"; // Measured from the edge, so that its own width isn't squeezed.
    const wantedLeft = picture.left + (x / PICTURE.width) * picture.width;
    style.left = `${Math.max(gap, Math.min(wantedLeft, window.innerWidth - gap - this.element.offsetWidth))}px`;
  }

  #list({ parent, kinds }, index) {
    const tab = this.#dragon.kind;
    const chosen = this.#trail[index];
    const column = make("div", { className: "column", data: { column: index } });

    if (parent !== null && tab !== "npc") {
      const { name } = this.campaign.get(parent);
      column.append(
        button(`About ${name}`, () => this.#go(index, { id: parent, page: true }), {
          className: "row about",
          ariaCurrent: chosen?.id === parent ? "true" : null,
        }),
      );
    }
    for (const kind of kinds) {
      const entries = this.campaign.inside(parent, kind);
      const { one, many } = KINDS[kind];
      const adding = this.#adding?.column === index && this.#adding.kind === kind;
      let heading = many;
      if (tab === "npc" && kind === "npc" && parent === null) heading = "People without a place";
      else if (parent !== null) heading = `${many} in ${this.campaign.get(parent).name}`;

      column.append(
        make(
          "section",
          {},
          make("h2", { textContent: heading }),
          ...entries.map((entry) => {
            const step = stepInto(this.campaign, tab, entry);
            return button(entry.name, () => this.#go(index, step), {
              className: step.page ? "row" : "row leads-on",
              ariaCurrent: chosen?.id === entry.id ? "true" : null,
              data: { id: entry.id },
            });
          }),
          entries.length || adding ? null : make("p", { className: "empty", textContent: "None yet" }),
          adding
            ? this.#nameField(kind, parent, index)
            : button(`Add ${one}`, () => this.#startAdding(index, kind), { className: "add", data: { add: kind } }),
        ),
      );
    }
    return column;
  }

  #nameField(kind, parent, index) {
    const add = (event) => {
      event.preventDefault();
      const name = event.target.elements.name.value.trim();
      if (!name) return this.#stopAdding();
      const entry = this.campaign.add(kind, name, parent);
      this.save();
      this.#go(index, stepInto(this.campaign, this.#dragon.kind, entry));
    };
    const label = `Name of the new ${KINDS[kind].one}`;
    return make(
      "form",
      { on: { submit: add } },
      make("input", { className: "new-name", name: "name", ariaLabel: label, placeholder: "Name", autocomplete: "off" }),
      make("button", { type: "submit", textContent: "Add" }),
    );
  }

  /** The last column: everything about one entry. */
  #page(entry, index) {
    const kind = KINDS[entry.kind];
    const page = make("article", { className: "column page", data: { column: index } });

    const name = make("input", { className: "name", ariaLabel: "Name", value: entry.name, autocomplete: "off" });
    name.addEventListener("input", () => {
      if (!name.value.trim()) return;
      entry.name = name.value.trim();
      for (const row of this.element.querySelectorAll(`.row[data-id="${entry.id}"]`)) row.textContent = entry.name;
      this.save();
    });
    // An entry can't be nameless, so clearing the name brings the last one back.
    name.addEventListener("change", () => (name.value = entry.name));
    page.append(name);

    if (kind.playedBy) page.append(this.#field("Played by", entry, "playedBy", "input"));
    if (kind.map) page.append(this.#map(entry));
    page.append(this.#field(kind.text, entry, "text", "textarea"));
    if (kind.stats) page.append(this.#stats(entry));
    if (kind.inside) page.append(this.#homePicker(entry));

    const actions = make("footer");
    if (kind.inside === entry.kind && !this.campaign.inside(entry.id, entry.kind).length) {
      const label = entry.kind === "place" ? `Add a place inside ${entry.name}` : `Add a storyline inside ${entry.name}`;
      actions.append(
        button(label, () => {
          this.#go(index - 1, { id: entry.id, page: false });
          this.#startAdding(index, entry.kind);
        }),
      );
    }
    actions.append(this.#deleteButton(entry));
    page.append(actions);
    return page;
  }

  #field(label, entry, key, tag) {
    const field = make(tag, { value: entry[key] ?? "", autocomplete: "off" });
    field.addEventListener("input", () => {
      entry[key] = field.value;
      this.save();
    });
    return make("label", {}, make("span", { textContent: label }), field);
  }

  #homePicker(entry) {
    const picker = make(
      "select",
      {},
      make("option", { value: "", textContent: entry.kind === "npc" ? "No place" : "Nothing (top level)" }),
      ...this.campaign.homesFor(entry).map(({ id, name }) => make("option", { value: id, textContent: name })),
    );
    picker.value = entry.parent ?? "";
    picker.addEventListener("change", () => {
      entry.parent = picker.value || null;
      this.save();
      this.#showWhereItIs(entry);
    });
    return make("label", {}, make("span", { textContent: entry.kind === "npc" ? "Found in" : "Inside" }), picker);
  }

  /** Follows an entry to its new home, with its page still open. */
  #showWhereItIs(entry) {
    const steps = this.campaign.path(entry.id).map(({ id }) => ({ id, page: false }));
    const tab = this.#dragon.kind;
    const last = stepInto(this.campaign, tab, entry);
    this.#go(0, ...steps.slice(0, -1), last, ...(last.page ? [] : [{ id: entry.id, page: true }]));
  }

  #stats(entry) {
    const list = make("div", { className: "stats" });
    const draw = (focusLast) => {
      const rows = entry.stats.map((stat, index) => {
        const input = (key, label) =>
          make("input", {
            className: `stat-${key}`,
            value: stat[key],
            ariaLabel: label,
            placeholder: label,
            autocomplete: "off",
            on: {
              input: (event) => {
                stat[key] = event.target.value;
                this.save();
              },
            },
          });
        const remove = () => {
          entry.stats.splice(index, 1);
          this.save();
          draw();
        };
        const label = `Remove ${stat.name || "this stat"}`;
        return make(
          "div",
          { className: "stat" },
          input("name", "Stat"),
          input("value", "Value"),
          button("×", remove, { className: "remove", ariaLabel: label, title: label }),
        );
      });
      const add = (names, focus) => () => {
        entry.stats.push(...names.map((name) => ({ name, value: "" })));
        this.save();
        draw(focus);
      };
      const adders = make("div", { className: "adders" }, button("Add stat", add([""], true)));
      if (!entry.stats.length && entry.kind !== "item") {
        adders.append(button("Add Cosmere RPG stats", add(COSMERE_STATS)));
      }
      list.replaceChildren(...rows, adders);
      if (focusLast) rows.at(-1).querySelector("input").focus();
    };
    draw();
    return make("section", {}, make("h2", { textContent: "Stats" }), list);
  }

  #map(entry) {
    const frame = make("div", { className: "map" });
    const redraw = () => {
      entry.hasMap = true;
      this.save();
      draw();
    };
    const choose = (label) => button(label, () => this.maps.choose(entry.id, redraw));
    const draw = async () => {
      if (!entry.hasMap) return frame.replaceChildren(choose("Add map picture…"));
      let url = null;
      try {
        url = await this.maps.load(entry.id);
      } catch (error) {
        this.onProblem(`The map couldn't be opened: ${error}`);
      }
      if (!url) return frame.replaceChildren(make("p", { textContent: "The map is missing." }), choose("Add map picture…"));
      this.#mapUrls.push(url);
      const label = `Open the map of ${entry.name}`;
      const remove = async () => {
        try {
          await this.maps.remove(entry.id);
        } catch (error) {
          return this.onProblem(`The map couldn't be removed: ${error}`);
        }
        entry.hasMap = false;
        this.save();
        draw();
      };
      frame.replaceChildren(
        make(
          "button",
          { type: "button", className: "map-preview", ariaLabel: label, on: { click: () => this.#viewMap(entry, url) } },
          make("img", { src: url, alt: "" }),
        ),
        make("div", { className: "adders" }, choose("Replace map…"), button("Remove map", remove)),
      );
    };
    draw();
    return make("section", {}, make("h2", { textContent: "Map" }), frame);
  }

  #viewMap(entry, url) {
    this.viewer.replaceChildren(
      button("", () => this.viewer.close(), { className: "close", ariaLabel: "Close", title: "Close" }),
      make("img", { src: url, alt: `Map of ${entry.name}` }),
    );
    this.viewer.showModal();
  }

  #forgetMaps() {
    for (const url of this.#mapUrls.splice(0)) URL.revokeObjectURL(url);
  }

  #deleteButton(entry) {
    const place = make("div", { className: "delete" });
    const ask = () => {
      const holds = this.campaign.entries.some((other) => other.parent === entry.id);
      const question = `Delete ${entry.name}?${holds ? " Whatever is inside it moves up a level." : ""}`;
      const keep = button("Keep", reset);
      place.replaceChildren(
        make("p", { textContent: question }),
        button("Delete", () => this.#delete(entry), { className: "danger" }),
        keep,
      );
      place.scrollIntoView({ block: "nearest" });
      keep.focus();
    };
    const reset = () => place.replaceChildren(button("Delete…", ask));
    reset();
    return place;
  }

  async #delete(entry) {
    if (entry.hasMap) {
      try {
        await this.maps.remove(entry.id);
      } catch (error) {
        return this.onProblem(`The map couldn't be removed: ${error}`);
      }
    }
    const column = this.#trail.findIndex(({ id }) => id === entry.id);
    this.campaign.remove(entry.id);
    this.save();
    this.#go(column);
  }
}
