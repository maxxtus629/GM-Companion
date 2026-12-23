import assert from "node:assert/strict";
import { test } from "node:test";
import { Campaign, columnsFor, stepInto } from "../ui/spiritual/campaign.js";

function sample() {
  const campaign = new Campaign();
  const world = campaign.add("place", "Roshar");
  const city = campaign.add("place", "Kholinar", world.id);
  const person = campaign.add("npc", "Innkeeper", city.id);
  return { campaign, world, city, person };
}

test("a place with places inside opens a list, and one without opens its page", () => {
  const { campaign, world, city } = sample();
  assert.deepEqual(stepInto(campaign, "place", world), { id: world.id, page: false });
  assert.deepEqual(stepInto(campaign, "place", city), { id: city.id, page: true });
});

test("under NPCs, places always open a list and people open a page", () => {
  const { campaign, city, person } = sample();
  assert.equal(stepInto(campaign, "npc", city).page, false);
  assert.equal(stepInto(campaign, "npc", person).page, true);
  const trail = [{ id: city.parent }, { id: city.id }, { id: person.id, page: true }];
  assert.deepEqual(columnsFor(campaign, "npc", trail).map((column) => column.page ?? column.parent), [
    null,
    city.parent,
    city.id,
    person.id,
  ]);
});

test("deleting a place moves what was inside it up a level", () => {
  const { campaign, world, city, person } = sample();
  campaign.remove(city.id);
  assert.equal(person.parent, world.id);
});

test("a place can't be moved inside itself or anything it holds", () => {
  const { campaign, world, person } = sample();
  assert.deepEqual(campaign.homesFor(world), []);
  assert.deepEqual(campaign.homesFor(person).map((home) => home.name), ["Roshar", "Roshar › Kholinar"]);
});

test("notes survive saving, and damaged notes are never read as empty", () => {
  const { campaign } = sample();
  assert.deepEqual(Campaign.parse(campaign.toString()).entries, campaign.entries);
  assert.deepEqual(Campaign.parse(null).entries, []);
  assert.throws(() => Campaign.parse("{"));
  assert.throws(() => Campaign.parse("{}"));
});
