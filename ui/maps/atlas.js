// Every map, what has been put on it, which one the Physical window is showing, and where the party is.
//
// Positions are fractions of the picture, so they survive a change of window or picture size.
// On a battle map, tokens and obstacles are placed by square instead, so they follow the grid.

export const LABELS = { "": "No label", point: "Point crawl", hex: "Hex crawl", battle: "Battle map" };

export const OBSTACLES = {
  wall: "Wall",
  rock: "Rock",
  tree: "Tree",
  water: "Water",
  rubble: "Rubble",
  fire: "Fire",
};

export class Atlas {
  constructor({ maps = [], party = null, showing = [] } = {}) {
    Object.assign(this, { maps, party, showing });
  }

  /** Reads saved maps. Throws if they are damaged, so they are never mistaken for none. */
  static parse(text) {
    if (text === null) return new Atlas();
    const saved = JSON.parse(text);
    if (saved?.version !== 1 || !Array.isArray(saved.maps)) throw new Error("Unknown maps format");
    return new Atlas(saved);
  }

  toString() {
    return JSON.stringify({ version: 1, maps: this.maps, party: this.party, showing: this.showing }, null, 2);
  }

  get(id) {
    return this.maps.find((map) => map.id === id);
  }

  /** The maps of one place, in the order they were added. */
  of(place) {
    return this.maps.filter((map) => map.place === place);
  }

  /** The map that opens when a place is clicked, if it has any. */
  mainOf(place) {
    const maps = this.of(place);
    return maps.find((map) => map.main) ?? maps[0];
  }

  setMain(map) {
    for (const other of this.of(map.place)) other.main = other === map;
  }

  add(place, name, id = crypto.randomUUID()) {
    const map = { id, place, name, label: "", points: [], paths: [], grid: newGrid(), tokens: [], obstacles: {} };
    this.maps.push(map);
    return map;
  }

  remove(map) {
    this.maps = this.maps.filter((other) => other !== map);
    this.showing = this.showing.filter((id) => id !== map.id);
  }

  /** Brings in the single map that each place could have before version 0.4.0. */
  adopt(places) {
    const old = places.filter((place) => place.hasMap);
    for (const place of old) {
      if (!this.get(place.id)) this.add(place.id, `Map of ${place.name}`, place.id);
      delete place.hasMap;
    }
    return old.length > 0;
  }

  /** Takes a deleted place or character off every map. Its own maps must be removed first. */
  forget({ id, name }) {
    if (this.party === id) this.party = null;
    for (const map of this.maps) {
      for (const point of map.points.filter((point) => point.place === id)) this.removePoint(map, point);
      for (const token of map.tokens.filter((token) => token.who === id)) {
        token.name ||= name;
        token.who = null;
      }
    }
  }

  // Point crawls

  addPoint(map, place, x, y) {
    const point = { id: crypto.randomUUID(), place, x, y };
    map.points.push(point);
    return point;
  }

  removePoint(map, point) {
    map.points = map.points.filter((other) => other !== point);
    map.paths = map.paths.filter((path) => !path.includes(point.id));
  }

  /** Joins two points, or separates them if they were joined. */
  togglePath(map, one, other) {
    if (one === other) return;
    const kept = map.paths.filter((path) => !(path.includes(one.id) && path.includes(other.id)));
    map.paths = kept.length < map.paths.length ? kept : [...kept, [one.id, other.id]];
  }

  joinedTo(map, point) {
    return map.points.filter(
      (other) => other !== point && map.paths.some((path) => path.includes(point.id) && path.includes(other.id)),
    );
  }

  /** The places joined to this one by a path on any point crawl. */
  neighbors(place) {
    const found = this.maps
      .filter((map) => map.label === "point")
      .flatMap((map) => map.points.filter((point) => point.place === place).flatMap((point) => this.joinedTo(map, point)));
    return [...new Set(found.map((point) => point.place))];
  }

  /**
   * The point the party is at. If they are somewhere inside a place on this map, such as an inn
   * in a city, that place's point counts. `path` gives a place and all it sits inside, outermost first.
   */
  partyPoint(map, path) {
    for (const { id } of path(this.party).reverse()) {
      const point = map.points.find((point) => point.place === id);
      if (point) return point;
    }
    return null;
  }

  // What the Physical window shows. The last map is on screen, and Back returns to the one before.

  get shown() {
    return this.get(this.showing.at(-1));
  }

  show(map) {
    this.showing = [map.id];
  }

  /** The map that clicking a place would open, or nothing if that leads nowhere new. */
  leadsTo(place) {
    const map = this.mainOf(place);
    return map === this.shown ? undefined : map;
  }

  open(place) {
    const map = this.leadsTo(place);
    if (!map) return;
    // Going round in a circle shouldn't leave a long way back.
    const before = this.showing.indexOf(map.id);
    this.showing = before === -1 ? [...this.showing, map.id] : this.showing.slice(0, before + 1);
  }

  /** The map Back leads to: the last one seen, or else a point crawl that this place is on. */
  get above() {
    if (!this.shown) return undefined;
    if (this.showing.length > 1) return this.get(this.showing.at(-2));
    const { place } = this.shown;
    return this.maps.find(
      (map) => map !== this.shown && map.label === "point" && map.place !== place && map.points.some((point) => point.place === place),
    );
  }

  back() {
    const { above } = this;
    if (above) this.showing = this.showing.length > 1 ? this.showing.slice(0, -1) : [above.id];
  }

  // Battle maps

  /** Adds tokens near the middle of the map, each on a square of its own. */
  addTokens(map, tokens, ratio) {
    const middle = squareAt(map.grid, 0.5, 0.5, ratio);
    return tokens.map((token) => {
      const added = { id: crypto.randomUUID(), who: null, name: "", size: 1, ...freeSquare(map, middle), ...token };
      map.tokens.push(added);
      return added;
    });
  }

  removeToken(map, token) {
    map.tokens = map.tokens.filter((other) => other !== token);
  }

  /** Ends the battle. Obstacles belong to the map, so they stay for the next one. */
  finishCombat(map) {
    map.tokens = [];
  }
}

/** Squares are 1/`across` of the picture's width. `x` and `y` shift them, in picture widths. */
const newGrid = () => ({ across: 20, x: 0, y: 0, shown: true });

/** The square under a position. `ratio` is the picture's height divided by its width. */
export function squareAt({ across, x, y }, left, top, ratio) {
  return { column: Math.floor((left - x) * across), row: Math.floor((top * ratio - y) * across) };
}

/** Where a square's top left corner is, as fractions of the picture. */
export function cornerOf({ across, x, y }, column, row, ratio) {
  return { left: x + column / across, top: (y + row / across) / ratio };
}

function freeSquare(map, middle) {
  const taken = ({ column, row }) =>
    map.obstacles[`${column},${row}`] ||
    map.tokens.some((t) => column >= t.column && column < t.column + t.size && row >= t.row && row < t.row + t.size);
  for (let reach = 0; reach < 50; reach++) {
    for (let row = -reach; row <= reach; row++) {
      for (let column = -reach; column <= reach; column++) {
        if (Math.max(Math.abs(row), Math.abs(column)) !== reach) continue;
        const square = { column: middle.column + column, row: middle.row + row };
        if (!taken(square)) return square;
      }
    }
  }
  return middle;
}

/** Names for a group of the same enemy, carrying on from any already there: Goblin 1, Goblin 2… */
export function numbered(name, count, tokens) {
  const used = tokens
    .filter((token) => token.name === name || token.name.startsWith(`${name} `))
    .map((token) => Number(token.name.slice(name.length + 1)) || 1);
  if (count === 1 && !used.length) return [name];
  const first = Math.max(0, ...used) + 1;
  return Array.from({ length: count }, (_, index) => `${name} ${first + index}`);
}
