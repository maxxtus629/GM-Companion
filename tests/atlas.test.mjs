import assert from "node:assert/strict";
import { test } from "node:test";
import { Atlas, cornerOf, numbered, squareAt } from "../ui/maps/atlas.js";
import { Campaign, followable } from "../ui/spiritual/campaign.js";

function sample() {
  const campaign = new Campaign();
  const world = campaign.add("place", "Roshar");
  const city = campaign.add("place", "Kholinar", world.id);
  const port = campaign.add("place", "Thaylen City", world.id);
  const inn = campaign.add("place", "Inn", city.id);
  const atlas = (campaign.atlas = new Atlas());
  const region = atlas.add(world.id, "Region");
  region.label = "point";
  const streets = atlas.add(city.id, "Streets");
  const a = atlas.addPoint(region, city.id, 0.2, 0.2);
  const b = atlas.addPoint(region, port.id, 0.8, 0.8);
  return { campaign, atlas, world, city, port, inn, region, streets, a, b };
}

test("the map from before 0.4.0 becomes the location's first map, once", () => {
  const { campaign, atlas, port } = sample();
  port.hasMap = true;
  assert.equal(atlas.adopt(campaign.entries), true);
  assert.equal(atlas.mainOf(port.id).id, port.id); // Its picture is stored under this id.
  assert.equal(atlas.adopt(campaign.entries), false);
  port.hasMap = true; // As if the app had stopped before the notes were saved.
  atlas.adopt(campaign.entries);
  assert.equal(atlas.of(port.id).length, 1);
});

test("maps survive being saved, and damaged ones are refused", () => {
  const { atlas } = sample();
  assert.equal(Atlas.parse(atlas.toString()).toString(), atlas.toString());
  assert.deepEqual(Atlas.parse(null).maps, []);
  assert.throws(() => Atlas.parse("{}"));
  assert.throws(() => Atlas.parse("{"));
});

test("clicking the second of two points joins them, and again separates them", () => {
  const { campaign, atlas, city, port, region, a, b } = sample();
  atlas.togglePath(region, a, b);
  assert.deepEqual(campaign.neighbors(city), [port]);
  assert.deepEqual(campaign.neighbors(port), [city]);
  const trail = [{ id: city.parent, page: false }, { id: city.id, page: false }, { id: city.id, page: true }, { id: port.id, page: true }];
  assert.deepEqual(followable(campaign, "place", trail), trail);
  atlas.togglePath(region, b, a);
  assert.deepEqual(region.paths, []);
  assert.deepEqual(followable(campaign, "place", trail), trail.slice(0, 3));
});

test("clicking a location opens its main map, and Back returns", () => {
  const { atlas, city, port, region, streets } = sample();
  atlas.show(region);
  atlas.open(port.id); // No map, so nothing happens.
  assert.equal(atlas.shown, region);
  assert.equal(atlas.above, undefined);
  const battle = atlas.add(city.id, "Gate battle");
  atlas.open(city.id);
  assert.equal(atlas.shown, streets);
  atlas.back();
  atlas.setMain(battle);
  atlas.open(city.id);
  assert.equal(atlas.shown, battle);
  assert.equal(atlas.above, region);
  atlas.back();
  assert.equal(atlas.shown, region);
});

test("Back leads up to the point crawl even if the map was opened directly", () => {
  const { atlas, region, streets } = sample();
  atlas.show(streets);
  assert.equal(atlas.above, region);
  atlas.back();
  assert.deepEqual(atlas.showing, [region.id]);
});

test("going round in a circle doesn't lengthen the way back", () => {
  const { atlas, world, city, region, streets } = sample();
  atlas.show(region);
  atlas.open(city.id);
  atlas.open(world.id);
  assert.deepEqual(atlas.showing, [region.id]);
  assert.equal(atlas.get(streets.id), streets);
});

test("the party shows at the point for the place they are in, or one that holds it", () => {
  const { campaign, atlas, inn, port, region, a, b } = sample();
  const at = () => atlas.partyPoint(region, (id) => campaign.path(id));
  assert.equal(at(), null);
  atlas.party = inn.id;
  assert.equal(at(), a);
  atlas.party = port.id;
  assert.equal(at(), b);
});

test("deleting a location or character takes it off every map", () => {
  const { atlas, city, region, a, b, streets } = sample();
  atlas.togglePath(region, a, b);
  atlas.party = city.id;
  atlas.addTokens(region, [{ who: "guard" }], 1);
  atlas.show(streets);
  atlas.remove(streets);
  atlas.forget(city);
  atlas.forget({ id: "guard", name: "Guard" });
  assert.deepEqual([region.points, region.paths, atlas.party, atlas.shown], [[b], [], null, undefined]);
  assert.deepEqual([region.tokens[0].who, region.tokens[0].name], [null, "Guard"]);
});

test("squares and positions agree, however the grid is moved", () => {
  const grid = { across: 12.5, x: 0.013, y: -0.03 };
  const { left, top } = cornerOf(grid, 4, 3, 0.75);
  assert.deepEqual(squareAt(grid, left + 0.001, top + 0.001, 0.75), { column: 4, row: 3 });
});

test("new tokens each get a free square, and combat finished clears only tokens", () => {
  const { atlas, streets } = sample();
  streets.obstacles["10,10"] = "wall";
  const tokens = atlas.addTokens(streets, numbered("Goblin", 12, []).map((name) => ({ name })), 1);
  assert.equal(new Set(tokens.map(({ column, row }) => `${column},${row}`)).size, 12);
  assert.ok(!tokens.some(({ column, row }) => column === 10 && row === 10));
  atlas.finishCombat(streets);
  assert.deepEqual([streets.tokens, streets.obstacles], [[], { "10,10": "wall" }]);
});

test("more of the same enemy carry on counting", () => {
  assert.deepEqual(numbered("Goblin", 1, []), ["Goblin"]);
  assert.deepEqual(numbered("Goblin", 2, [{ name: "Goblin 3" }, { name: "Goblin King" }]), ["Goblin 4", "Goblin 5"]);
});
