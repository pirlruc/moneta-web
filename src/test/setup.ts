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
install("sessionStorage", view.sessionStorage);
install("HTMLElement", view.HTMLElement);
install("HTMLInputElement", view.HTMLInputElement);
install("HTMLFormElement", view.HTMLFormElement);
install("HTMLSelectElement", view.HTMLSelectElement);
install("HTMLButtonElement", view.HTMLButtonElement);
install("HTMLDialogElement", view.HTMLDialogElement);
install("HTMLAnchorElement", view.HTMLAnchorElement);
install("Event", view.Event);
install("KeyboardEvent", view.KeyboardEvent);
install("Node", view.Node);
install("Element", view.Element);

/** jsdom knows `<dialog>` and not how to open it. The page behind stays reachable here, unlike in a browser. */
Object.assign(view.HTMLDialogElement.prototype, {
  showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  },
  close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  },
});
Object.assign(view.Element.prototype, { scrollIntoView: () => undefined });

/** jsdom has no media queries. This one knows `min-width` and follows `window.innerWidth`, which a test may set. */
Object.defineProperty(view, "matchMedia", {
  value: (query: string) => ({
    get matches() {
      const least = /min-width: (\d+)px/.exec(query);
      return least !== null && view.innerWidth >= Number(least[1]);
    },
    addEventListener: (_: string, listener: () => void) => { view.addEventListener("resize", listener); },
    removeEventListener: (_: string, listener: () => void) => { view.removeEventListener("resize", listener); },
  }),
});

/** jsdom has no layout, so an observed element is as wide as the window. */
install("ResizeObserver", class {
  readonly #report: (entries: readonly { readonly contentRect: { readonly width: number } }[]) => void;
  readonly #onResize = () => { this.#report([{ contentRect: { width: view.innerWidth } }]); };
  constructor(report: (entries: readonly { readonly contentRect: { readonly width: number } }[]) => void) {
    this.#report = report;
  }
  observe(): void {
    view.addEventListener("resize", this.#onResize);
  }
  disconnect(): void {
    view.removeEventListener("resize", this.#onResize);
  }
});
