// Notes, maps and pictures are kept on this Mac by the app itself. See src-tauri/src/notes.rs.
const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;

export const loadNotes = () => invoke("load_notes");
export const saveNotes = (notes) => invoke("save_notes", { notes });
export const loadNames = () => invoke("load_names");
export const loadMaps = () => invoke("load_maps");
export const saveMaps = (maps) => invoke("save_maps", { maps });
export const showPhysical = () => invoke("show_physical");

/** Runs `then` whenever the names of places or characters may have changed. */
export const onNamesChanged = (then) => listen("names-changed", then);

/** Runs `then` whenever a different window has changed the maps. */
export const onMapsChanged = (thisWindow, then) =>
  listen("maps-changed", ({ payload }) => payload !== thisWindow && then());

/** Returns a function that saves the latest version, never running two saves at once. */
export function saver(write, read, onResult) {
  let saving = false;
  let changed = false;
  return async function save() {
    changed = true;
    if (saving) return;
    saving = true;
    while (changed) {
      changed = false;
      try {
        await write(read());
        onResult(null);
      } catch (error) {
        onResult(error);
      }
    }
    saving = false;
  };
}

/** A picture's address for use in an <img>, or null if there isn't one. */
export async function loadPicture(id) {
  const bytes = await invoke("load_picture", { id });
  return bytes.byteLength ? URL.createObjectURL(new Blob([bytes])) : null;
}

export async function savePicture(id, file) {
  await invoke("save_picture", new Uint8Array(await file.arrayBuffer()), { headers: { "picture-id": id } });
}

export const deletePicture = (id) => invoke("delete_picture", { id });
