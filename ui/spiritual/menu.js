import { button, make } from "../elements.js";
import { attaches, columnsFor, COSMERE_STATS, followable, KINDS, stepInto, trailTo } from "./campaign.js";
import { PICTURE } from "./dragons.js";
import { labelPicker } from "./map-editor.js";

/** The menu that opens for a dragon: a row of columns, each opened by a choice in the last. */
export class Menu {
  #dragon = null;
  #trails = new Map(); // Where you left off in each dragon, until the window closes.
  #adding = null; // The column and kind of the entry being named, if any.
  #mapUrls = [];

  constructor({ element, editor, stage, campaign, save, maps, onProblem, onToggle }) {
    Object.assign(this, { element, editor, stage, campaign, save, maps, onProblem, onToggle });
    window.addEventListener("resize", () => {
      if (!this.#dragon) return;
      this.#place();
      this.#showNewestColumn();
    });
    window.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !this.#dragon || editor.open) return;
      event.preventDefault();
      if (this.#adding) this.#stopAdding();
      else this.close();
    });
  }

  open(dragon) {
    this.#dragon = dragon;
    this.#adding = null;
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
    // If that page is already open further left, go back to it instead of opening it twice.
    const [step] = steps;
    const open = step?.page ? this.#trail.slice(0, column).findIndex(({ id, page }) => page && id === step.id) : -1;
    if (open !== -1) [column, steps] = [open, [step]];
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
    const shown = [...this.element.querySelectorAll(".column")].map((column) => column.dataset.shows);
    this.#forgetMaps();

    // Something along the way may have been moved, detached or deleted.
    const { kind } = this.#dragon;
    this.#trails.set(kind, followable(this.campaign, kind, this.#trail));

    const columns = columnsFor(this.campaign, kind, this.#trail).map((column, index) =>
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
      if (column.dataset.shows === shown[index]) column.scrollTop = scrolls[index];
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

  /** Puts the menu at the left of the window, below the dragon's head if there is room. */
  #place() {
    const gap = 16;
    const picture = this.stage.getBoundingClientRect();
    const { style } = this.element;
    const bottom = picture.bottom - picture.height * 0.036 - 32; // Leaves the artist's credit in view.
    const wantedTop = picture.top + (this.#dragon.menuTop / PICTURE.height) * picture.height;
    const top = Math.max(gap, Math.min(wantedTop, bottom - 320));
    style.top = `${top}px`;
    style.height = `${Math.min(bottom - top, 620)}px`;
    style.maxWidth = `${window.innerWidth - gap * 2}px`;
    style.left = `${gap}px`;
  }

  #list({ parent, groups }, index) {
    const tab = this.#dragon.kind;
    const column = make("div", { className: "column", data: { column: index, shows: `list ${parent}` } });

    const entry = this.campaign.get(parent);
    if (entry?.kind === tab) {
      column.append(
        button(`About ${entry.name}`, () => this.#go(index, { id: parent, page: true }), {
          className: "row about",
          ariaCurrent: this.#trail[index]?.id === parent ? "true" : null,
        }),
      );
    }
    for (const { kind, heading, entries } of groups) {
      column.append(
        make(
          "section",
          {},
          make("h2", { textContent: heading }),
          ...entries.map((entry) => this.#row(entry, stepInto(this.campaign, tab, entry), index)),
          this.#isAdding(index, kind) || entries.length ? null : this.#none(),
          this.#adder(kind, parent, index),
        ),
      );
    }
    return column;
  }

  #none() {
    return make("p", { className: "empty", textContent: "None yet" });
  }

  #row(entry, step, index) {
    return button(entry.name, () => this.#go(index, step), {
      className: step.page ? "row" : "row leads-on",
      ariaCurrent: this.#trail[index]?.id === entry.id ? "true" : null,
      data: { id: entry.id },
    });
  }

  #isAdding(index, kind) {
    return this.#adding?.column === index && this.#adding.kind === kind;
  }

  /** The button for adding an entry, or the field for naming it once that has been pressed. */
  #adder(kind, parent, index, label = `Add ${KINDS[kind].one}`) {
    if (this.#isAdding(index, kind)) return this.#nameField(kind, parent, index);
    return button(label, () => this.#startAdding(index, kind), { className: "add", data: { add: kind } });
  }

  #nameField(kind, parent, index) {
    const add = (event) => {
      event.preventDefault();
      const name = event.target.elements.name.value.trim();
      if (!name) return this.#stopAdding();
      const entry = this.campaign.add(kind, name, parent);
      this.save();
      const onPage = this.#trail[index - 1]?.page;
      this.#go(index, onPage ? { id: entry.id, page: true } : stepInto(this.campaign, this.#dragon.kind, entry));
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
    const page = make("article", { className: "column page", data: { column: index, shows: `page ${entry.id}` } });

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
    if (kind.maps) page.append(this.#maps(entry, index));
    page.append(this.#field(kind.text, entry, "text", "textarea"));
    for (const [related, heading] of Object.entries(kind.related)) {
      page.append(this.#related(entry, related, heading, index));
    }
    const neighbors = this.campaign.neighbors(entry);
    if (neighbors.length) {
      const rows = neighbors.map((other) => this.#row(other, { id: other.id, page: true }, index));
      page.append(make("section", { className: "related" }, make("h2", { textContent: "Connected places" }), ...rows));
    }
    if (kind.stats) page.append(this.#stats(entry));
    if (kind.inside.length) page.append(this.#homePicker(entry, index));

    const actions = make("footer");
    if (entry.kind === this.#dragon.kind && kind.inside.includes(entry.kind) && !this.campaign.inside(entry.id, entry.kind).length) {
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

  /** Connected entries, listed on a page. Choosing one opens its page to the right. */
  #related(entry, kind, heading, index) {
    const entries = this.campaign.related(entry, kind);
    const attached = attaches(entry.kind, kind);
    const change = (action, other) => {
      this.campaign[action](entry, other);
      this.save();
      this.#showAgain(entry, index);
    };
    const rows = entries.map((other) => {
      const row = this.#row(other, { id: other.id, page: true }, index);
      if (!attached) return row;
      const label = `Detach ${other.name}`;
      const detach = button("×", () => change("detach", other), { className: "remove", ariaLabel: label, title: label });
      return make("div", { className: "attached" }, row, detach);
    });
    return make(
      "section",
      { className: "related" },
      make("h2", { textContent: heading }),
      ...rows,
      entries.length || this.#isAdding(index, kind) ? null : this.#none(),
      this.#adder(kind, entry.id, index, attached ? `Add new ${KINDS[kind].one}` : undefined),
      attached ? this.#attachPicker(entries, kind, (other) => change("attach", other)) : null,
    );
  }

  /** Redraws after an entry's connections change, following its page if it is now listed elsewhere. */
  #showAgain(entry, index) {
    const tab = this.#dragon.kind;
    const stillThere = followable(this.campaign, tab, this.#trail).length >= index;
    if (stillThere || entry.kind !== tab) this.#render();
    else this.#go(0, ...trailTo(this.campaign, entry));
  }

  #attachPicker(entries, kind, attach) {
    const { one } = KINDS[kind];
    const others = this.campaign.all(kind).filter((other) => !entries.includes(other));
    if (!others.length) return null;
    const label = `Attach ${one}…`;
    const picker = make(
      "select",
      { ariaLabel: label },
      make("option", { value: "", textContent: label }),
      ...others
        .map((other) => ({ id: other.id, name: this.campaign.pathName(other) }))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
        .map(({ id, name }) => make("option", { value: id, textContent: name })),
    );
    picker.addEventListener("change", () => picker.value && attach(this.campaign.get(picker.value)));
    return picker;
  }

  #homePicker(entry, index) {
    const picker = make(
      "select",
      {},
      make("option", { value: "", textContent: KINDS[entry.kind].home.none }),
      ...this.campaign.homesFor(entry).map(({ id, name }) => make("option", { value: id, textContent: name })),
    );
    picker.value = entry.parent ?? "";
    picker.addEventListener("change", () => {
      entry.parent = picker.value || null;
      this.save();
      this.#showAgain(entry, index);
    });
    return make("label", {}, make("span", { textContent: KINDS[entry.kind].home.label }), picker);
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

  #maps(entry, index) {
    const { atlas } = this.maps;
    const maps = atlas.of(entry.id);
    const add = () =>
      this.maps.choose(async (file) => {
        const map = atlas.add(entry.id, maps.length ? `Map ${maps.length + 1} of ${entry.name}` : `Map of ${entry.name}`);
        try {
          await this.maps.savePicture(map.id, file);
        } catch (error) {
          atlas.remove(map);
          throw error;
        }
        this.maps.save();
        this.#render();
      });
    return make(
      "section",
      { className: "maps" },
      make("h2", { textContent: maps.length > 1 ? "Maps" : "Map" }),
      atlas.party === entry.id ? make("p", { className: "party-here", textContent: "The party is here." }) : null,
      ...maps.map((map) => this.#mapCard(entry, map, maps.length > 1)),
      make("div", { className: "adders" }, button(maps.length ? "Add another map…" : "Add map picture…", add)),
    );
  }

  /** One map on a location's page. The other window can replace the map, so it is looked up each time. */
  #mapCard(entry, { id }, oneOfSeveral) {
    const { atlas } = this.maps;
    const map = () => atlas.get(id);
    const change = (action) => {
      action();
      this.maps.save();
      this.#render();
    };

    const name = make("input", { className: "map-name", ariaLabel: "Map name", value: map().name, autocomplete: "off" });
    name.addEventListener("input", () => {
      if (!name.value.trim()) return;
      map().name = name.value.trim();
      this.maps.save();
    });
    name.addEventListener("change", () => (name.value = map().name));

    const image = make("img", { alt: "" });
    const preview = make(
      "button",
      { type: "button", className: "map-preview", ariaLabel: `Set up ${map().name}`, disabled: true },
      image,
    );
    const setUp = button("Set up…", () => this.editor.edit(map(), image.src), { disabled: true });
    preview.addEventListener("click", () => this.editor.edit(map(), image.src));
    const missing = make("p", { textContent: "The picture is missing. Choose it again with Replace.", hidden: true });
    this.maps.load(id).then(
      (url) => {
        if (!url) return (missing.hidden = false);
        if (!preview.isConnected) return URL.revokeObjectURL(url);
        this.#mapUrls.push(url);
        image.src = url;
        preview.disabled = setUp.disabled = false;
      },
      (error) => this.onProblem(`The map couldn't be opened: ${error}`),
    );

    const replace = () =>
      this.maps.choose(async (file) => {
        await this.maps.savePicture(id, file);
        change(() => (map().revision = (map().revision ?? 0) + 1));
      });
    const remove = async () => {
      if (await this.#removeMap(map())) this.#render();
    };
    const actions = make("div", { className: "adders" });
    const reset = () =>
      actions.replaceChildren(
        button("View map", () => this.maps.view(map()), { className: "view" }),
        setUp,
        button("Replace…", replace),
        button("Remove…", ask),
      );
    const ask = () => {
      const keep = button("Keep", reset);
      actions.replaceChildren(
        make("p", { textContent: `Remove ${map().name} and everything placed on it?` }),
        button("Remove", remove, { className: "danger" }),
        keep,
      );
      keep.focus();
    };
    reset();

    let main = null;
    if (oneOfSeveral) {
      const isMain = atlas.mainOf(entry.id).id === id;
      const choice = make("input", { type: "radio", name: `main-${entry.id}`, checked: isMain });
      choice.addEventListener("change", () => change(() => atlas.setMain(map())));
      main = make("label", { className: "check" }, choice, "Opens when players click this location");
    }
    const label = labelPicker(map(), (value) => change(() => (map().label = value)));
    return make("div", { className: "map" }, name, label, preview, missing, actions, main);
  }

  /** Removes a map and its picture. Returns whether it worked. */
  async #removeMap(map) {
    try {
      await this.maps.removePicture(map.id);
    } catch (error) {
      this.onProblem(`The map couldn't be removed: ${error}`);
      return false;
    }
    this.maps.atlas.remove(map);
    this.maps.save();
    return true;
  }

  /** Draws the menu again after something else changed what it shows. */
  refresh() {
    if (this.#dragon) this.#render();
  }

  #forgetMaps() {
    for (const url of this.#mapUrls.splice(0)) URL.revokeObjectURL(url);
  }

  #deleteButton(entry) {
    const place = make("div", { className: "delete" });
    const ask = () => {
      const held = this.campaign.entries.filter((other) => other.parent === entry.id);
      const hasSessions = entry.kind === "plot" && this.campaign.related(entry, "session").length > 0;
      const hasMaps = this.maps.atlas.of(entry.id).length > 0;
      const isOwner = held.some((other) => other.kind === "item");
      const kept = isOwner ? " Their items are kept, without an owner." : " Whatever is inside it moves up a level.";
      const question = `Delete ${entry.name}?${held.length ? kept : ""}${hasSessions ? " Its sessions are kept." : ""}${hasMaps ? " Its maps are deleted too." : ""}`;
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
    for (const map of this.maps.atlas.of(entry.id)) {
      if (!(await this.#removeMap(map))) return;
    }
    this.maps.atlas.forget(entry);
    this.maps.save();
    const column = this.#trail.findIndex(({ id }) => id === entry.id);
    this.campaign.remove(entry.id);
    this.save();
    this.#go(column);
  }
}
