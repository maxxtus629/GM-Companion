import { Atlas } from "../maps/atlas.js";
import { Campaign } from "./campaign.js";
import { DRAGONS, PICTURE } from "./dragons.js";
import { MapEditor } from "./map-editor.js";
import { Menu } from "./menu.js";
import {
  deletePicture,
  loadMaps,
  loadNotes,
  loadPicture,
  onMapsChanged,
  saveMaps,
  saveNotes,
  savePicture,
  saver,
  showPhysical,
} from "../storage.js";

const find = (selector) => document.querySelector(selector);
const backdrop = find("#backdrop");
const percent = (part, whole) => `${(part / whole) * 100}%`;

function showProblem(message) {
  find("#problem").textContent = message ?? "";
  find("#problem").hidden = !message;
}

/** Asks for a picture on this Mac. Nothing happens if none is chosen. */
function choosePicture(use) {
  const input = find("#picture-input");
  input.value = "";
  input.onchange = async () => {
    const [file] = input.files;
    if (!file) return;
    try {
      const url = URL.createObjectURL(file);
      const test = new Image();
      test.src = url;
      await test.decode().finally(() => URL.revokeObjectURL(url));
    } catch {
      showProblem(`${file.name} couldn't be opened as a picture. Choose a PNG, JPEG or WebP file.`);
      return;
    }
    try {
      await use(file);
      showProblem(null);
    } catch (error) {
      showProblem(`The picture couldn't be saved: ${error}`);
    }
  };
  input.click();
}

async function showBackdrop() {
  const picture = await loadPicture("backdrop");
  if (backdrop.src.startsWith("blob:")) URL.revokeObjectURL(backdrop.src);
  backdrop.src = picture ?? "spiritual/stand-in.svg";
  find("#stand-in").hidden = Boolean(picture);
  find("#change-picture").hidden = !picture;
  find("#credit").hidden = !picture;
}

function addDragons(onChoose) {
  DRAGONS.forEach((dragon, index) => {
    const points = dragon.outline.split(" ").map((point) => point.split(",").map(Number));

    const tint = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
    tint.setAttribute("points", dragon.outline);
    tint.setAttribute("fill", dragon.tint);
    tint.dataset.kind = dragon.kind;
    find("#tints").append(tint);

    const button = document.createElement("button");
    button.type = "button";
    button.dataset.kind = dragon.kind;
    button.setAttribute("aria-label", dragon.title);
    button.style.clipPath = `polygon(${points
      .map(([x, y]) => `${percent(x, PICTURE.width)} ${percent(y, PICTURE.height)}`)
      .join(", ")})`;
    button.style.zIndex = DRAGONS.length - index; // Where two overlap, the nearer one gets the click.

    const label = document.createElement("span");
    label.className = "dragon-name";
    label.textContent = dragon.title;
    label.setAttribute("aria-hidden", "true");
    label.style.left = percent(dragon.label[0], PICTURE.width);
    label.style.top = percent(dragon.label[1], PICTURE.height);
    label.style.setProperty("--tint", dragon.tint);

    const light = (on) => () => {
      tint.classList.toggle("lit", on);
      label.classList.toggle("lit", on);
    };
    button.addEventListener("pointerenter", light(true));
    button.addEventListener("pointerleave", light(false));
    button.addEventListener("focus", () => button.matches(":focus-visible") && light(true)());
    button.addEventListener("blur", light(false));
    button.addEventListener("click", () => onChoose(dragon));
    find("#dragons").append(button, label);
  });
}

async function start() {
  try {
    await showBackdrop();
  } catch (error) {
    showProblem(`The backdrop couldn't be opened: ${error}`);
  }
  for (const button of document.querySelectorAll("[data-choose-picture]")) {
    button.addEventListener("click", () =>
      choosePicture(async (file) => {
        await savePicture("backdrop", file);
        await showBackdrop();
      }),
    );
  }

  let campaign;
  let atlas;
  try {
    campaign = Campaign.parse(await loadNotes());
    atlas = Atlas.parse(await loadMaps());
    if (atlas.adopt(campaign.entries)) {
      await saveMaps(atlas.toString()); // First, so the maps are safe before the notes let go of them.
      await saveNotes(campaign.toString());
    }
  } catch (error) {
    // Stop here, because opening a menu now could save empty notes over the real ones.
    showProblem(`Your notes couldn't be opened, so nothing has been changed: ${error}`);
    return;
  }
  campaign.atlas = atlas;

  const onSaved = (error) => showProblem(error && `Your last change couldn't be saved: ${error}`);
  const save = saver(saveNotes, () => campaign.toString(), onSaved);
  const keepMaps = saver(saveMaps, () => atlas.toString(), onSaved);
  const view = async (map) => {
    atlas.show(map);
    keepMaps();
    try {
      await showPhysical();
    } catch (error) {
      showProblem(`The Physical window couldn't be opened: ${error}`);
    }
  };
  const editor = new MapEditor({
    element: find("#map-editor"),
    campaign,
    atlas,
    saveNotes: save,
    saveMaps: keepMaps,
    onView: view,
    onClose: () => menu.refresh(),
  });
  const menu = new Menu({
    element: find("#menu"),
    editor: {
      get open() {
        return find("#map-editor").open;
      },
      edit: (map, url) => editor.open(map, url).catch((error) => showProblem(`The map couldn't be opened: ${error}`)),
    },
    stage: find("#stage"),
    campaign,
    save,
    maps: {
      atlas,
      save: keepMaps,
      view,
      load: loadPicture,
      savePicture,
      removePicture: deletePicture,
      choose: choosePicture,
    },
    onProblem: showProblem,
    onToggle: (dragon) => {
      for (const tint of find("#tints").children) {
        tint.classList.toggle("chosen", tint.dataset.kind === dragon?.kind);
      }
    },
  });
  addDragons((dragon) => menu.open(dragon));

  onMapsChanged("spiritual", async () => {
    try {
      Object.assign(atlas, Atlas.parse(await loadMaps()));
      editor.refresh();
    } catch (error) {
      showProblem(`The maps couldn't be read again: ${error}`);
    }
  });
}

start();
