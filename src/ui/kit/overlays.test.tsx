import assert from "node:assert/strict";
import { mock, test } from "node:test";

import { act, useState, type ReactNode } from "react";

import { NAVIGATION } from "../../app/routes.tsx";
import { createI18n } from "../../i18n/index.ts";
import { renderWithLocale, textByTestId } from "../../test/render.tsx";
import { allByRole, byRole, click, descriptionOf, nameOf, press, write } from "../../test/roles.ts";
import { CommandPalette } from "../CommandPalette.tsx";
import { Button } from "./Button.tsx";
import { Dialog } from "./Dialog.tsx";
import { Field } from "./Field.tsx";
import type { ToastMessage } from "./look.ts";
import { Shortcuts } from "./Shortcuts.tsx";
import { ToastProvider, useToast } from "./Toast.tsx";

const OPEN = "Abrir";
const TITLE = "Nova conta";
const HELP = "Uma conta por banco.";
const NAME = "Nome";
const SAVE = "Guardar";
const TAG = "layer";
const KEYS = [{ command: "save", key: "s" }] as const;

/** A button that opens one layer, as a page does. */
function Opener({ layer }: { readonly layer: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => { setOpen(true); }}>{OPEN}</button>
      {open ? layer(() => { setOpen(false); }) : null}
    </>
  );
}

async function opened(layer: (close: () => void) => ReactNode) {
  const view = await renderWithLocale(<Opener layer={layer} />, "pt-PT");
  const opener = byRole(view.host, "button", OPEN);
  opener.focus();
  await click(opener);
  return { ...view, opener };
}

function focused(): Element {
  assert.ok(document.activeElement !== null);
  return document.activeElement;
}

void test("a dialog has a name and a text, starts on its title, and gives the focus back", async () => {
  const instance = await createI18n("pt-PT");
  const view = await opened((close) => <Dialog title={TITLE} description={HELP} onClose={close} />);
  const dialog = byRole(view.host, "dialog", TITLE);
  assert.equal(descriptionOf(dialog), HELP);
  assert.equal(focused(), byRole(dialog, "heading", TITLE));
  assert.equal(await press(focused(), "Tab"), true);
  assert.equal(await press(focused(), "Escape"), false);
  assert.equal(allByRole(view.host, "dialog").length, 0);
  assert.equal(focused(), view.opener);
  await click(view.opener);
  await click(byRole(view.host, "button", instance.t("kit.cancel")));
  assert.equal(allByRole(view.host, "dialog").length, 0);
  view.unmount();
});

void test("a dialog without a way back starts on its cancel button", async () => {
  const view = await opened((close) => <Dialog title={TITLE} first="cancel" cancel={HELP} onClose={close} />);
  assert.equal(focused(), byRole(view.host, "button", HELP));
  view.unmount();
});

void test("a busy dialog does not close", async () => {
  let closed = 0;
  const view = await renderWithLocale(<Dialog title={TITLE} busy cancel={SAVE} onClose={() => { closed += 1; }} />, "en");
  const cancel = byRole(view.host, "button", SAVE);
  assert.equal(cancel.getAttribute("aria-disabled"), "true");
  await click(cancel);
  await press(cancel, "Escape");
  assert.equal(closed, 0);
  view.unmount();
});

void test("a form in a dialog sends itself, and asks before it loses a text", async () => {
  const instance = await createI18n("pt-PT");
  let sent = 0;
  const view = await opened((close) => (
    <Dialog title={TITLE} dirty onClose={close} onSubmit={() => { sent += 1; }} actions={<Button type="submit">{SAVE}</Button>}>
      <Field label={NAME}>{(control) => <input {...control} />}</Field>
    </Dialog>
  ));
  await click(byRole(view.host, "button", SAVE));
  assert.equal(sent, 1);
  await press(byRole(view.host, "textbox", NAME), "Escape");
  assert.equal(byRole(view.host, "alert").textContent, instance.t("kit.dialog.unsaved"));
  const stay = byRole(view.host, "button", instance.t("kit.dialog.stay"));
  assert.equal(focused(), stay);
  await press(stay, "Escape");
  assert.equal(allByRole(view.host, "alert").length, 0);
  await click(byRole(view.host, "button", instance.t("kit.cancel")));
  await click(byRole(view.host, "button", instance.t("kit.dialog.stay")));
  await click(byRole(view.host, "button", instance.t("kit.cancel")));
  await click(byRole(view.host, "button", instance.t("kit.dialog.discard")));
  assert.equal(allByRole(view.host, "dialog").length, 0);
  assert.equal(focused(), view.opener);
  view.unmount();
});

void test("a dialog that the browser wants to close asks its owner", async () => {
  let asked = 0;
  const view = await renderWithLocale(
    <Dialog title={TITLE} onClose={() => { asked += 1; }}><input type="file" aria-label={NAME} /></Dialog>,
    "en",
  );
  const dialog = byRole(view.host, "dialog", TITLE);
  const send = async (target: Element, type: string) => {
    const event = new Event(type, { bubbles: target !== dialog, cancelable: true });
    await act(async () => {
      target.dispatchEvent(event);
      await Promise.resolve();
    });
    return event.defaultPrevented;
  };
  assert.equal(await send(dialog, "cancel"), true);
  assert.equal(asked, 1);
  dialog.removeAttribute("open");
  await send(dialog, "close");
  assert.equal(asked, 2);
  assert.equal(dialog.hasAttribute("open"), true);
  assert.equal(await send(byRole(dialog, "textbox"), "cancel"), false);
  assert.equal(asked, 2);
  await click(dialog);
  assert.equal(asked, 2);
  view.unmount();
});

void test("the palette is worked with the keyboard alone", async () => {
  const instance = await createI18n("pt-PT");
  const paths: string[] = [];
  const view = await opened((close) => <CommandPalette pages={NAVIGATION} onNavigate={(path) => { paths.push(path); close(); }} onClose={close} />);
  const field = byRole(view.host, "combobox", instance.t("command.placeholder"));
  assert.equal(focused(), field);
  assert.equal(nameOf(byRole(view.host, "listbox")), instance.t("kit.palette.title"));
  const chosen = () => {
    const id = field.getAttribute("aria-activedescendant");
    const option = allByRole(view.host, "option").filter((item) => item.getAttribute("aria-selected") === "true");
    assert.deepEqual(option.map((item) => item.id), id === null ? [] : [id]);
    return option[0]?.textContent;
  };
  const pages = allByRole(view.host, "option").map((item) => item.textContent);
  assert.equal(chosen(), pages[0]);
  await press(field, "ArrowDown");
  assert.equal(chosen(), pages[1]);
  await press(field, "ArrowUp");
  await press(field, "ArrowUp");
  assert.equal(chosen(), pages.at(-1));
  await write(field, instance.t("nav.review").toLowerCase());
  assert.equal(chosen(), instance.t("nav.review"));
  await press(field, "Enter");
  assert.deepEqual(paths, ["/review"]);
  assert.equal(focused(), view.opener);
  view.unmount();
});

void test("the palette closes with Esc, its button, or a click beside it, and opens a page with a click", async () => {
  const instance = await createI18n("en");
  const paths: string[] = [];
  let closed = 0;
  const view = await renderWithLocale(<CommandPalette pages={NAVIGATION} onNavigate={(path) => { paths.push(path); }} onClose={() => { closed += 1; }} />, "en");
  const dialog = byRole(view.host, "dialog", instance.t("kit.palette.title"));
  await press(byRole(dialog, "combobox"), "Escape");
  await click(byRole(dialog, "button", instance.t("kit.close")));
  await click(dialog);
  assert.equal(closed, 3);
  const second = allByRole(dialog, "option")[1];
  assert.ok(second !== undefined);
  await act(async () => {
    second.dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true }));
    await Promise.resolve();
  });
  assert.equal(second.getAttribute("aria-selected"), "true");
  await click(second);
  assert.equal(paths.length, 1);
  assert.equal(closed, 3);
  view.unmount();
});

void test("the keys of a page open from the button and from the question mark", async () => {
  const instance = await createI18n("pt-PT");
  localStorage.clear();
  const view = await renderWithLocale(
    <Shortcuts table={KEYS} label={() => SAVE} testId={TAG} />,
    "pt-PT",
  );
  const title = instance.t("kit.keys.title");
  await click(byRole(view.host, "button", instance.t("kit.keys.open")));
  const list = byRole(view.host, "dialog", title);
  assert.equal(list.textContent.includes(`S${SAVE}`), true);
  await press(focused(), "Escape");
  assert.equal(await press(document.body, "?"), false);
  assert.equal(allByRole(view.host, "dialog", title).length, 1);
  await press(focused(), "Escape");
  localStorage.setItem("moneta.shortcuts", "off");
  assert.equal(await press(document.body, "?"), true);
  assert.equal(allByRole(view.host, "dialog").length, 0);
  localStorage.clear();
  view.unmount();
});

function Teller({ message }: { readonly message: ToastMessage }) {
  const toast = useToast();
  return <button type="button" onClick={() => { toast(message); }}>{OPEN}</button>;
}

async function told(message: ToastMessage) {
  const view = await renderWithLocale(<ToastProvider><Teller message={message} /></ToastProvider>, "pt-PT");
  assert.equal(byRole(view.host, "status").textContent, "");
  const opener = byRole(view.host, "button", OPEN);
  opener.focus();
  await click(opener);
  assert.equal(byRole(view.host, "status").textContent, message.text);
  const later = async (ms: number) => {
    await act(async () => {
      mock.timers.tick(ms);
      await Promise.resolve();
    });
    return byRole(view.host, "status").textContent;
  };
  return { ...view, opener, later };
}

void test("a message leaves after six seconds, but not while the focus or the pointer is on it", async () => {
  const instance = await createI18n("pt-PT");
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const view = await told({ text: SAVE });
    assert.equal(await view.later(5999), SAVE);
    assert.equal(await view.later(1), "");
    await click(view.opener);
    const close = byRole(view.host, "button", instance.t("kit.close"));
    act(() => { close.focus(); });
    assert.equal(await view.later(20000), SAVE);
    await click(close);
    assert.equal(await view.later(0), "");
    assert.equal(focused(), view.opener);
    await click(view.opener);
    const over = async (type: string) => {
      await act(async () => {
        byRole(view.host, "status").dispatchEvent(new window.MouseEvent(type, { bubbles: true, relatedTarget: document.body }));
        await Promise.resolve();
      });
    };
    await over("pointerover");
    assert.equal(await view.later(20000), SAVE);
    await over("pointerout");
    assert.equal(await view.later(6000), "");
    view.unmount();
  } finally {
    mock.timers.reset();
  }
});

void test("a message with an action stays until the person decides", async () => {
  let acted = 0;
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const view = await told({ text: SAVE, tone: "info", action: { label: TITLE, onAct: () => { acted += 1; } } });
    assert.equal(await view.later(600000), SAVE);
    await click(byRole(view.host, "button", TITLE));
    assert.equal(acted, 1);
    assert.equal(await view.later(0), "");
    view.unmount();
  } finally {
    mock.timers.reset();
  }
});

void test("a page without a place for messages does not fail", async () => {
  const view = await renderWithLocale(<Teller message={{ text: SAVE }} />, "en");
  await click(byRole(view.host, "button", OPEN));
  assert.equal(textByTestId(view.host, "toast-close"), "");
  view.unmount();
});
