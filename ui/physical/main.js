// The window players see. It shows one map at a time, and only ever learns names, never notes.
import { Atlas } from "../maps/atlas.js";
import { Board } from "../maps/board.js";
import { Campaign } from "../spiritual/campaign.js";
import { loadMaps, loadNames, loadPicture, onMapsChanged, onNamesChanged, saveMaps, saver } from "../storage.js";

const find = (selector) => document.querySelector(selector);

const atlas = new Atlas();
const people = new Campaign();
let picture = { id: null, url: null };

function showProblem(message) {
  find("#problem").textContent = message ?? "";
  find("#problem").hidden = !message;
}

const save = saver(
  saveMaps,
  () => atlas.toString(),
  (error) => showProblem(error && `The last change couldn't be saved: ${error}`),
);

const board = new Board({
  element: find("#board"),
  atlas,
  people,
  save,
  on: {
    point: ({ place }) => {
      if (!atlas.leadsTo(place)) return;
      atlas.open(place);
      save();
      show();
    },
  },
});

find("#back").addEventListener("click", () => {
  atlas.back();
  save();
  show();
});

async function show() {
  const map = atlas.shown;
  find("#nothing").hidden = Boolean(map);
  find("#board").hidden = !map;
  find("#bar").hidden = !map;
  if (!map) return board.clear();

  const above = atlas.above;
  find("#title").textContent = map.name;
  find("#back").hidden = !above;
  find("#back").textContent = above ? `‹ Back to ${above.name}` : "";

  // A replaced picture keeps its map's id, so `revision` is what tells them apart.
  const id = `${map.id} ${map.revision ?? 0}`;
  if (picture.id !== id) {
    const url = await loadPicture(map.id);
    if (map.id !== atlas.shown?.id) return url && URL.revokeObjectURL(url); // Something else was opened meanwhile.
    if (!url) {
      board.clear();
      return showProblem(`The picture for ${map.name} is missing.`);
    }
    if (picture.url) URL.revokeObjectURL(picture.url);
    picture = { id, url };
  }
  await board.show(atlas.shown, picture.url);
}

/** Reads everything again and draws it. Requests that arrive while it is busy run once, after. */
let busy = false;
let again = false;
async function refresh() {
  again = true;
  if (busy) return;
  busy = true;
  while (again) {
    again = false;
    try {
      const [maps, names] = await Promise.all([loadMaps(), loadNames()]);
      Object.assign(atlas, Atlas.parse(maps));
      people.entries = names;
      await show();
    } catch (error) {
      showProblem(`The map couldn't be opened: ${error}`);
    }
  }
  busy = false;
}

onMapsChanged("physical", refresh);
onNamesChanged(refresh);
refresh();
