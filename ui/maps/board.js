import { button, make } from "../elements.js";
import { cornerOf, OBSTACLES, squareAt } from "./atlas.js";

const percent = (fraction) => `${fraction * 100}%`;
const within = (value, low, high) => Math.min(Math.max(value, low), high);
const DROP_REACH = 60; // How close to a point, in pixels, the party has to be let go to land on it.

/**
 * Draws one map with everything on it, and lets points, tokens and the party be moved. Both
 * windows use it. The Spiritual window also sets a `tool`, which is what makes a map editable:
 * "points", "paths", "tokens", "obstacles" or "grid".
 *
 * `people` looks up places and characters by id. `save` is called after a change made here, and
 * `on` can have: point (one was clicked), token (likewise), path (likewise), and spot (an empty
 * part of the map was clicked).
 */
export class Board {
  tool = null;
  selected = null; // The id of the point or token being edited.
  ghost = null; // Where a new point is about to go.
  brush = "wall"; // What the obstacles tool paints, or null to erase.
  ratio = 1;

  constructor({ element, atlas, people, save, on = {} }) {
    Object.assign(this, { element, atlas, people, save, on });
    this.picture = make("img", { className: "board-picture", alt: "", draggable: false });
    this.lines = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    this.lines.setAttribute("class", "board-lines");
    this.lines.setAttribute("viewBox", "0 0 1 1");
    this.lines.setAttribute("preserveAspectRatio", "none");
    this.obstacles = make("div", { className: "board-layer" });
    this.pieces = make("div", { className: "board-layer" });
    this.sheet = make("div", { className: "board-sheet" }, this.picture, this.obstacles, this.lines, this.pieces);
    this.tray = make("div", { className: "board-tray" });
    element.classList.add("board");
    element.replaceChildren(this.sheet, this.tray);
    this.sheet.addEventListener("pointerdown", (event) => this.#press(event));
  }

  /** Puts a map on the board. The picture is only changed if `url` is a new one. */
  async show(map, url) {
    this.map = map;
    if (this.picture.getAttribute("src") !== url) {
      this.sheet.hidden = true;
      this.picture.src = url;
      await this.picture.decode();
      this.ratio = this.picture.naturalHeight / this.picture.naturalWidth;
      this.sheet.style.setProperty("--shape", this.picture.naturalWidth / this.picture.naturalHeight);
      this.sheet.hidden = false;
    }
    this.draw();
  }

  clear() {
    this.map = null;
    this.picture.removeAttribute("src");
    this.sheet.hidden = true;
    this.tray.replaceChildren();
  }

  draw() {
    const { map } = this;
    if (!map) return;
    const focused = this.element.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    this.sheet.dataset.tool = this.tool ?? "";
    this.lines.replaceChildren();
    this.obstacles.replaceChildren();
    this.pieces.replaceChildren();
    this.tray.replaceChildren();
    if (map.label === "point") this.#drawPoints();
    if (map.label === "battle") this.#drawBattle();
    if (focused) this.element.querySelector(`[data-id="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }

  // Point crawls

  #drawPoints() {
    const { map, atlas } = this;
    for (const path of map.paths) {
      const [from, to] = path.map((id) => map.points.find((point) => point.id === id));
      const ends = { x1: from.x, y1: from.y, x2: to.x, y2: to.y };
      this.#line("path-edge", ends);
      this.#line("path", ends);
      if (this.tool === "paths") this.#line("path-target", ends).addEventListener("click", () => this.on.path?.(from, to));
    }
    for (const point of map.points) this.pieces.append(this.#point(point));
    if (this.ghost) {
      const ghost = make("div", { className: "point ghost" }, make("span", { className: "dot" }));
      this.#put(ghost, this.ghost.x, this.ghost.y);
      this.pieces.append(ghost);
    }

    const party = button("Party", null, { className: "party", title: "Drag the party to a point", data: { id: "party" } });
    const at = atlas.partyPoint(map, (id) => this.people.path(id));
    if (at) {
      this.#put(party, at.x, at.y);
      this.pieces.append(party);
    } else {
      const place = this.people.get(atlas.party);
      this.tray.append(party, make("span", { textContent: place ? `At ${place.name}` : "Drag to a point" }));
    }
    this.#drag(party, {
      move: (x, y, dx, dy) => (party.style.transform = `translate(${dx}px, ${dy}px)`),
      drop: (x, y) => {
        const point = this.#nearest(x, y);
        if (point) {
          atlas.party = point.place;
          this.save();
        }
        this.draw();
      },
    });
  }

  #point(point) {
    const place = this.people.get(point.place);
    const map = this.atlas.mainOf(point.place);
    const piece = button("", () => this.on.point?.(point), { className: "point", data: { id: point.id } });
    piece.classList.toggle("leads", Boolean(map) && map !== this.map);
    piece.classList.toggle("selected", point.id === this.selected);
    piece.append(make("span", { className: "dot" }), make("span", { className: "tag", textContent: place?.name ?? "" }));
    this.#put(piece, point.x, point.y);
    if (this.tool === "points") {
      this.#drag(piece, {
        move: (x, y) => this.#put(piece, within(x, 0, 1), within(y, 0, 1)),
        drop: (x, y) => {
          Object.assign(point, { x: within(x, 0, 1), y: within(y, 0, 1) });
          this.save();
          this.draw();
        },
      });
    }
    return piece;
  }

  #nearest(x, y) {
    const { width, height } = this.sheet.getBoundingClientRect();
    const away = (point) => Math.hypot((point.x - x) * width, (point.y - y) * height);
    const [nearest] = [...this.map.points].sort((a, b) => away(a) - away(b));
    return nearest && away(nearest) <= DROP_REACH ? nearest : null;
  }

  // Battle maps

  #drawBattle() {
    const { grid, tokens } = this.map;
    this.sheet.style.setProperty("--square", 100 / grid.across);
    this.#drawObstacles();
    if (grid.shown || this.tool === "grid") this.#drawGrid();
    for (const token of tokens) this.pieces.append(this.#token(token));
  }

  #drawGrid() {
    const { ratio } = this;
    const { across, x, y } = this.map.grid;
    const start = (shift) => Math.ceil(-shift * across);
    let lines = "";
    for (let n = start(x); x + n / across <= 1; n++) lines += `M${x + n / across} 0V1`;
    for (let n = start(y); y + n / across <= ratio; n++) lines += `M0 ${(y + n / across) / ratio}H1`;
    for (const className of ["grid-edge", "grid"]) {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("class", className);
      path.setAttribute("d", lines);
      this.lines.append(path);
    }
  }

  #drawObstacles() {
    this.obstacles.replaceChildren(
      ...Object.entries(this.map.obstacles).map(([square, kind]) => {
        const [column, row] = square.split(",").map(Number);
        const piece = make("div", { className: "obstacle", data: { kind }, title: OBSTACLES[kind] });
        this.#putOnSquare(piece, column, row);
        return piece;
      }),
    );
  }

  #token(token) {
    const who = this.people.get(token.who);
    const name = token.name || who?.name || "";
    const initials = name.split(/\s+/).map((word) => word[0]).slice(0, 2).join("");
    const piece = button("", () => this.on.token?.(token), {
      className: "token",
      ariaLabel: name,
      data: { id: token.id, kind: who?.kind ?? "enemy" },
    });
    piece.append(make("span", { className: "face", textContent: initials }), make("span", { className: "tag", textContent: name }));
    piece.classList.toggle("selected", token.id === this.selected);
    piece.style.setProperty("--size", token.size);
    this.#putOnSquare(piece, token.column, token.row);

    const moveTo = (column, row) => {
      // Keep the token's middle on the picture, so it can't be lost off the edge.
      const half = token.size / 2;
      const { left, top } = cornerOf(this.map.grid, column + half, row + half, this.ratio);
      if (left < 0 || left > 1 || top < 0 || top > 1) return;
      Object.assign(token, { column, row });
      this.save();
    };
    this.#drag(piece, {
      move: (x, y, dx, dy) => (piece.style.transform = `translate(${dx}px, ${dy}px)`),
      drop: (x, y, dx, dy) => {
        const { width } = this.sheet.getBoundingClientRect();
        const squares = (pixels) => Math.round((pixels / width) * this.map.grid.across);
        moveTo(token.column + squares(dx), token.row + squares(dy));
        this.draw();
      },
    });
    piece.addEventListener("keydown", (event) => {
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!step) return;
      event.preventDefault();
      moveTo(token.column + step[0], token.row + step[1]);
      this.draw();
    });
    return piece;
  }

  // Pressing on the map itself

  #press(event) {
    if (event.button !== 0 || !this.map || !this.tool || event.target.closest("button, .path-target")) return;
    const { map } = this;
    const [x, y] = this.#at(event);
    if (this.tool === "grid") {
      const { grid } = map;
      const from = { x: grid.x, y: grid.y };
      this.#follow(event, {
        move: (toX, toY) => {
          Object.assign(grid, { x: from.x + toX - x, y: from.y + (toY - y) * this.ratio });
          this.draw();
        },
        drop: () => this.save(),
      });
    } else if (this.tool === "obstacles") {
      const paint = this.brush && map.obstacles[this.#square(x, y)] !== this.brush;
      const dab = (atX, atY) => {
        if (atX < 0 || atX >= 1 || atY < 0 || atY >= 1) return;
        if (paint) map.obstacles[this.#square(atX, atY)] = this.brush;
        else delete map.obstacles[this.#square(atX, atY)];
      };
      // A quick drag skips squares, so fill in everything between one report and the next.
      let last = [x, y];
      const stroke = (toX, toY) => {
        const steps = Math.ceil(Math.hypot(toX - last[0], (toY - last[1]) * this.ratio) * map.grid.across * 4) || 1;
        for (let n = 1; n <= steps; n++) {
          dab(last[0] + ((toX - last[0]) * n) / steps, last[1] + ((toY - last[1]) * n) / steps);
        }
        last = [toX, toY];
        this.#drawObstacles();
      };
      stroke(x, y);
      this.#follow(event, { move: stroke, drop: () => this.save(), still: () => this.save() });
    } else {
      this.#follow(event, { still: () => this.on.spot?.(x, y) });
    }
  }

  #square(x, y) {
    const { column, row } = squareAt(this.map.grid, x, y, this.ratio);
    return `${column},${row}`;
  }

  /** Lets a piece be dragged. A press that doesn't move stays an ordinary click. */
  #drag(piece, handlers) {
    let moved = false;
    piece.addEventListener("pointerdown", (event) => {
      moved = false;
      if (event.button !== 0) return;
      this.#follow(event, {
        ...handlers,
        move: (...to) => {
          moved = true;
          piece.classList.add("dragging");
          handlers.move(...to);
        },
      });
    });
    piece.addEventListener("click", (event) => moved && event.stopImmediatePropagation(), { capture: true });
  }

  /** Follows the pointer until it is let go: `drop` if it moved, `still` if it didn't. */
  #follow(start, { move, drop, still }) {
    const target = start.currentTarget;
    let moving = false;
    const report = (handler, event) =>
      handler?.(...this.#at(event), event.clientX - start.clientX, event.clientY - start.clientY);
    const onMove = (event) => {
      moving ||= Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > 4;
      if (moving) report(move, event);
    };
    const onEnd = (event) => {
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerup", onEnd);
      target.removeEventListener("pointercancel", onEnd);
      if (event.type === "pointercancel") this.draw();
      else report(moving ? drop : still, event);
    };
    target.setPointerCapture(start.pointerId);
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerup", onEnd);
    target.addEventListener("pointercancel", onEnd);
  }

  /** Where the pointer is, as fractions of the picture. */
  #at(event) {
    const { left, top, width, height } = this.sheet.getBoundingClientRect();
    return [(event.clientX - left) / width, (event.clientY - top) / height];
  }

  #put(piece, x, y) {
    piece.style.left = percent(x);
    piece.style.top = percent(y);
  }

  #putOnSquare(piece, column, row) {
    const { left, top } = cornerOf(this.map.grid, column, row, this.ratio);
    this.#put(piece, left, top);
  }

  #line(className, ends) {
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("class", className);
    for (const [name, value] of Object.entries(ends)) line.setAttribute(name, value);
    this.lines.append(line);
    return line;
  }
}
