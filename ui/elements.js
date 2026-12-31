/** Makes an element. Text always goes in as text, never as HTML. */
export function make(tag, { data, on, ...properties } = {}, ...children) {
  const element = Object.assign(document.createElement(tag), properties);
  Object.assign(element.dataset, data);
  for (const [event, handler] of Object.entries(on ?? {})) element.addEventListener(event, handler);
  element.append(...children.filter((child) => child != null));
  return element;
}

export const button = (label, onClick, properties) =>
  make("button", { type: "button", textContent: label, on: { click: onClick }, ...properties });
