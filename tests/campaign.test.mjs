import assert from "node:assert/strict";
import { test } from "node:test";
import { Campaign, columnsFor, followable, stepInto, trailTo } from "../ui/spiritual/campaign.js";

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

const headings = (column) => column.groups.map(({ heading, entries }) => [heading, entries.map((entry) => entry.name)]);

test("sessions are organized by storyline", () => {
  const campaign = new Campaign();
  const arc = campaign.add("plot", "The Heist");
  const session = campaign.add("session", "Session 1", arc.id);
  campaign.add("session", "One-shot");
  const [first, second] = columnsFor(campaign, "session", [stepInto(campaign, "session", arc)]);
  assert.deepEqual(headings(first), [
    ["Storylines", ["The Heist"]],
    ["Sessions without a storyline", ["One-shot"]],
  ]);
  assert.deepEqual(headings(second), [
    ["Sessions in The Heist", ["Session 1"]],
    ["Storylines in The Heist", []],
  ]);
  assert.deepEqual(trailTo(campaign, session), [
    { id: arc.id, page: false },
    { id: session.id, page: true },
  ]);
});

test("items are listed under their owner, wherever that person is", () => {
  const { campaign, person } = sample();
  const item = campaign.add("item", "Key", person.id);
  const [first, second] = columnsFor(campaign, "item", [stepInto(campaign, "item", person)]);
  assert.deepEqual(headings(first)[2], ["People", ["Innkeeper"]]);
  assert.deepEqual(headings(second), [["Items of Innkeeper", ["Key"]]]);
  assert.deepEqual(trailTo(campaign, item).map((step) => step.id), [person.id, item.id]);
});

test("deleting an owner keeps their items, without putting them in a place", () => {
  const { campaign, person } = sample();
  const item = campaign.add("item", "Key", person.id);
  campaign.remove(person.id);
  assert.equal(item.parent, null);
});

test("a location attached to a session shows from both sides until either is gone", () => {
  const { campaign, city } = sample();
  const session = campaign.add("session", "Session 1");
  campaign.attach(session, city);
  campaign.attach(session, city);
  assert.deepEqual(campaign.related(session, "place"), [city]);
  assert.deepEqual(campaign.related(city, "session"), [session]);
  campaign.remove(city.id);
  assert.deepEqual(campaign.related(session, "place"), []);
});

test("a trail stops where something was detached", () => {
  const { campaign, city } = sample();
  const session = campaign.add("session", "Session 1");
  campaign.attach(session, city);
  const trail = [
    { id: session.id, page: true },
    { id: city.id, page: true },
  ];
  assert.deepEqual(followable(campaign, "session", trail), trail);
  campaign.detach(session, city);
  assert.deepEqual(followable(campaign, "session", trail), trail.slice(0, 1));
});

test("notes from version 0.2.0 still open", () => {
  const entry = (id, kind) => ({ id, kind, parent: null, name: id, text: "" });
  const entries = [entry("s", "session"), entry("p", "place"), { ...entry("i", "item"), stats: [] }];
  const campaign = Campaign.parse(JSON.stringify({ version: 1, entries }));
  assert.deepEqual(campaign.related(campaign.get("s"), "place"), []);
  assert.deepEqual(campaign.related(campaign.get("p"), "session"), []);
  assert.deepEqual(headings(columnsFor(campaign, "session", [])[0])[1], ["Sessions without a storyline", ["s"]]);
  assert.deepEqual(headings(columnsFor(campaign, "item", [])[0])[1], ["Items without an owner", ["i"]]);
});

test("a session can be on more than one storyline, and outlives them", () => {
  const campaign = new Campaign();
  const arc = campaign.add("plot", "The Heist");
  const twist = campaign.add("plot", "The Double Cross", arc.id);
  const war = campaign.add("plot", "The War");
  const session = campaign.add("session", "Session 1", twist.id);
  campaign.attach(war, session);
  assert.deepEqual(campaign.related(twist, "session"), [session]);
  assert.deepEqual(campaign.related(war, "session"), [session]);
  campaign.remove(twist.id);
  assert.deepEqual(campaign.related(arc, "session"), [session]);
  campaign.remove(arc.id);
  campaign.remove(war.id);
  assert.deepEqual(headings(columnsFor(campaign, "session", [])[0])[1], ["Sessions without a storyline", ["Session 1"]]);
});
