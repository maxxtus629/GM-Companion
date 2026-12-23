// Notes and pictures are kept on this Mac by the app itself. See src-tauri/src/notes.rs.
const { invoke } = window.__TAURI__.core;

export const loadNotes = () => invoke("load_notes");

/** Returns a function that saves the latest notes, never running two saves at once. */
export function noteSaver(read, onResult) {
  let saving = false;
  let changed = false;
  return async function save() {
    changed = true;
    if (saving) return;
    saving = true;
    while (changed) {
      changed = false;
      try {
        await invoke("save_notes", { notes: read() });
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
