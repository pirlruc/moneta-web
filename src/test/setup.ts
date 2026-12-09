import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "https://moneta.test/",
});
const view = dom.window;

function install(name: string, value: unknown): void {
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}

install("window", view);
install("document", view.document);
install("navigator", view.navigator);
install("localStorage", view.localStorage);
install("HTMLElement", view.HTMLElement);
install("HTMLInputElement", view.HTMLInputElement);
install("HTMLFormElement", view.HTMLFormElement);
install("HTMLSelectElement", view.HTMLSelectElement);
install("HTMLButtonElement", view.HTMLButtonElement);
install("HTMLAnchorElement", view.HTMLAnchorElement);
install("Event", view.Event);
install("KeyboardEvent", view.KeyboardEvent);
install("Node", view.Node);
