import { act } from "react";

/** Native elements that carry a role without an attribute. */
const NATIVE: Readonly<Record<string, string>> = {
  alert: "",
  button: "button, summary",
  checkbox: "input[type='checkbox']",
  columnheader: "th[scope='col']",
  combobox: "select",
  dialog: "dialog[open]",
  figure: "figure",
  heading: "h1, h2, h3",
  link: "a[href]",
  list: "ul, ol",
  listitem: "li",
  navigation: "nav",
  region: "section[aria-labelledby], section[aria-label]",
  row: "tr",
  rowheader: "th[scope='row']",
  table: "table",
  textbox: "input:not([type='checkbox'], [type='radio'], [role])",
};

/** What a screen reader says for an element: its label, or the text that is not hidden from it. */
export function nameOf(element: Element): string {
  const named = element.getAttribute("aria-labelledby") ?? element.getAttribute("aria-label");
  if (named !== null) {
    return element.hasAttribute("aria-labelledby") ? referenced(element, "aria-labelledby") : named;
  }
  return labelled(element) ?? spoken(element);
}

/** The help and the errors that are read with an element. */
export function descriptionOf(element: Element): string {
  return referenced(element, "aria-describedby");
}

function referenced(element: Element, attribute: string): string {
  const ids = (element.getAttribute(attribute) ?? "").split(" ").filter((id) => id !== "");
  return ids.map((id) => spoken(document.getElementById(id))).join(" ");
}

function labelled(element: Element): string | null {
  const label = element.id === "" ? null : document.querySelector(`label[for="${element.id}"]`);
  const around = element.matches("input, select") ? element.closest("label") : null;
  const found = label ?? around;
  return found === null ? null : spoken(found);
}

function spoken(element: Element | null): string {
  const copy = element?.cloneNode(true);
  if (!(copy instanceof window.Element)) {
    return "";
  }
  copy.querySelectorAll("[aria-hidden='true'], option").forEach((hidden) => { hidden.remove(); });
  return copy.textContent.trim();
}

/** Every element with this role, and with this name when one is given. */
export function allByRole(host: ParentNode, role: string, name?: string): HTMLElement[] {
  const native = NATIVE[role] ?? "";
  const selector = native === "" ? `[role='${role}']` : `[role='${role}'], ${native}`;
  return [...host.querySelectorAll<HTMLElement>(selector)]
    .filter((element) => (element.getAttribute("role") ?? role) === role)
    .filter((element) => name === undefined || nameOf(element) === name);
}

/** The one element with this role and name. Anything else fails the test. */
export function byRole(host: ParentNode, role: string, name?: string): HTMLElement {
  const found = allByRole(host, role, name);
  const [first] = found;
  if (first === undefined || found.length > 1) {
    const seen = allByRole(host, role).map(nameOf).join(", ");
    throw new Error(`${String(found.length)} of role ${role} named ${name ?? "anything"}. On the page: ${seen}`);
  }
  return first;
}

/** Click, and let the page settle. */
export async function click(element: HTMLElement, options: MouseEventInit = {}): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true, ...options }));
    await Promise.resolve();
  });
}

/** Press a key on an element. False when the page took the key for itself. */
export async function press(element: Element, key: string, options: KeyboardEventInit = {}): Promise<boolean> {
  let left = true;
  await act(async () => {
    left = element.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options }));
    await Promise.resolve();
  });
  return left;
}

/** Write a text in a field, or choose an option, as a person does. */
export async function write(element: HTMLElement, value: string): Promise<void> {
  const owner = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(owner, "value")?.set?.call(element, value);
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
    await Promise.resolve();
  });
}

/** Change the width of the window, for `useMedia` and for the charts. */
export async function resize(width: number): Promise<void> {
  await act(async () => {
    window.innerWidth = width;
    window.dispatchEvent(new window.Event("resize"));
    await Promise.resolve();
  });
}
