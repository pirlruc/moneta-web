import assert from "node:assert/strict";
import { test } from "node:test";

import { OFFLINE } from "../../api/outcome.ts";
import type { Locale } from "../../domain/format.ts";
import { errorText } from "../../i18n/messages.ts";
import { createI18n } from "../../i18n/index.ts";
import { renderWithLocale, textByTestId } from "../../test/render.tsx";
import { allByRole, byRole, click, descriptionOf, nameOf, write } from "../../test/roles.ts";
import { Waiting } from "../Remote.tsx";
import { Badge, Confidence, PendingCount, ScopeTag } from "./Badge.tsx";
import { Button, ButtonLink } from "./Button.tsx";
import { Card } from "./Card.tsx";
import { EmptyState } from "./EmptyState.tsx";
import { Field, focusFirstInvalid, MoneyField } from "./Field.tsx";
import { MoneyCell } from "./MoneyCell.tsx";
import { Notice } from "./Notice.tsx";

const LOCALES: readonly Locale[] = ["pt-PT", "en"];
const SAVE = "Guardar";
const ACCOUNT = "Conta";
const HELP = "Do extrato.";
const WRONG = "Escolha uma conta.";
const ID = "sample";

function counter(): { readonly count: () => void; readonly total: () => number } {
  let clicks = 0;
  return { count: () => { clicks += 1; }, total: () => clicks };
}

void test("a button acts, and stays reachable but idle while it is busy or blocked", async () => {
  const seen = counter();
  const view = await renderWithLocale(<Button onClick={seen.count}>{SAVE}</Button>, "pt-PT");
  const free = byRole(view.host, "button", SAVE);
  assert.equal(free.getAttribute("type"), "button");
  assert.equal(free.hasAttribute("aria-disabled"), false);
  await click(free);
  assert.equal(seen.total(), 1);
  view.unmount();

  const busy = await renderWithLocale(<Button variant="primary" busy onClick={seen.count}>{SAVE}</Button>, "pt-PT");
  const running = byRole(busy.host, "button", SAVE);
  await click(running);
  assert.equal(running.getAttribute("aria-disabled"), "true");
  assert.equal(running.hasAttribute("disabled"), false);
  busy.unmount();

  const reason = "Faltam 12,00 € por dividir.";
  const blocked = await renderWithLocale(<Button variant="danger" blocked={reason} onClick={seen.count}>{SAVE}</Button>, "pt-PT");
  const held = byRole(blocked.host, "button", SAVE);
  await click(held);
  assert.equal(descriptionOf(held), reason);
  assert.equal(seen.total(), 1);
  blocked.unmount();
});

void test("a busy submit button does not send its form", async () => {
  const sent = counter();
  const form = (busy: boolean) => (
    <form onSubmit={(event) => { event.preventDefault(); sent.count(); }}>
      <Button type="submit" busy={busy}>{SAVE}</Button>
    </form>
  );
  const busy = await renderWithLocale(form(true), "pt-PT");
  await click(byRole(busy.host, "button", SAVE));
  assert.equal(sent.total(), 0);
  busy.unmount();
  const free = await renderWithLocale(form(false), "pt-PT");
  await click(byRole(free.host, "button", SAVE));
  assert.equal(sent.total(), 1);
  free.unmount();
});

void test("a link that looks like a button navigates", async () => {
  const paths: string[] = [];
  const view = await renderWithLocale(<ButtonLink href="/review" onNavigate={(path) => { paths.push(path); }}>{SAVE}</ButtonLink>, "en");
  await click(byRole(view.host, "link", SAVE));
  assert.deepEqual(paths, ["/review"]);
  view.unmount();
});

void test("a field reads its error, then its help, with the control", async () => {
  const view = await renderWithLocale(
    <form>
      <Field label={SAVE}>{(control) => <input {...control} />}</Field>
      <Field label={ACCOUNT} help={HELP} error={WRONG}>{(control) => <select {...control} />}</Field>
    </form>,
    "pt-PT",
  );
  const plain = byRole(view.host, "textbox", SAVE);
  assert.equal(plain.getAttribute("aria-invalid"), "false");
  assert.equal(plain.hasAttribute("aria-describedby"), false);
  const wrong = byRole(view.host, "combobox", ACCOUNT);
  assert.equal(wrong.getAttribute("aria-invalid"), "true");
  assert.equal(descriptionOf(wrong), `${WRONG} ${HELP}`);
  assert.equal(focusFirstInvalid(view.host), true);
  assert.ok(document.activeElement === wrong);
  wrong.setAttribute("aria-invalid", "false");
  assert.equal(focusFirstInvalid(view.host), false);
  view.unmount();
});

void test("a money field explains a text that is not an amount", async () => {
  for (const locale of LOCALES) {
    const instance = await createI18n(locale);
    const field = (text: string) => <MoneyField label={ACCOUNT} text={text} onText={() => undefined} error={null} />;
    const wrong = await renderWithLocale(field("12,3x"), locale);
    const input = byRole(wrong.host, "textbox", ACCOUNT);
    assert.equal(input.getAttribute("inputmode"), "decimal");
    assert.equal(input.getAttribute("aria-invalid"), "true");
    assert.equal(descriptionOf(input), instance.t("kit.money.invalid"));
    wrong.unmount();
    const empty = await renderWithLocale(field(""), locale);
    assert.equal(byRole(empty.host, "textbox", ACCOUNT).getAttribute("aria-invalid"), "false");
    empty.unmount();
  }
  const typed: string[] = [];
  const view = await renderWithLocale(<MoneyField label={ACCOUNT} text="" onText={(text) => { typed.push(text); }} />, "en");
  await write(byRole(view.host, "textbox", ACCOUNT), "12.34");
  assert.deepEqual(typed, ["12.34"]);
  view.unmount();
});

void test("an amount has a sign, and a missing one has words", async () => {
  const shown = async (minor: number | null, locale: Locale) => {
    const view = await renderWithLocale(<p data-testid="cell"><MoneyCell minor={minor} /></p>, locale);
    const text = nameOf(view.host).replaceAll("\u00a0", " ");
    view.unmount();
    return text;
  };
  assert.equal(await shown(4500, "pt-PT"), "+45,00 €");
  assert.equal(await shown(-1234, "pt-PT"), "-12,34 €");
  assert.equal(await shown(0, "pt-PT"), "0,00 €");
  assert.equal(await shown(4500, "en"), "+€45.00");
  assert.equal(await shown(null, "pt-PT"), "sem valor");
  assert.equal(await shown(null, "en"), "no value");
});

void test("a state is a word, and a count is a sentence", async () => {
  const instance = await createI18n("pt-PT");
  const view = await renderWithLocale(
    <>
      <p data-testid="badge"><Badge>{SAVE}</Badge></p>
      <p data-testid="few"><PendingCount count={12} /></p>
      <p data-testid="many"><PendingCount count={250} /></p>
      <p data-testid="bands"><Confidence band="high" /><Confidence band="medium" /><Confidence band="low" /></p>
      <p data-testid="scope"><ScopeTag kind="joint" name={ACCOUNT} /><ScopeTag kind="personal1" name="Ana" fallback /></p>
    </>,
    "pt-PT",
  );
  const spoken = (testId: string) => {
    const element = view.host.querySelector(`[data-testid='${testId}']`);
    assert.ok(element !== null);
    return nameOf(element);
  };
  assert.equal(spoken("badge"), SAVE);
  assert.equal(spoken("few"), "12 por confirmar");
  assert.equal(spoken("many"), "250 por confirmar");
  assert.equal(textByTestId(view.host, "many").startsWith("99+"), true);
  const words = ["kit.confidence.high", "kit.confidence.medium", "kit.confidence.low"] as const;
  assert.equal(spoken("bands"), words.map((key) => instance.t(key)).join(""));
  assert.equal(spoken("scope"), `${ACCOUNT}Ana${instance.t("kit.scope.default")}`);
  view.unmount();
});

void test("a message region is on the page before its text", async () => {
  const empty = await renderWithLocale(<Notice tone="ok">{null}</Notice>, "en");
  assert.equal(byRole(empty.host, "status").textContent, "");
  empty.unmount();
  const error = await renderWithLocale(<Notice tone="error" action={<Button>{SAVE}</Button>}>{ACCOUNT}</Notice>, "en");
  assert.equal(byRole(error.host, "alert").textContent, `${ACCOUNT}${SAVE}`);
  error.unmount();
});

void test("a card is a region that shows its content, its loading, or its failure", async () => {
  const instance = await createI18n("en");
  const retried = counter();
  const ready = await renderWithLocale(<Card title={ACCOUNT} actions={<Button>{SAVE}</Button>}><p>{SAVE}</p></Card>, "en");
  const region = byRole(ready.host, "region", ACCOUNT);
  assert.equal(byRole(region, "heading").tagName, "H2");
  assert.equal(region.querySelector("p")?.textContent, SAVE);
  ready.unmount();
  const loading = await renderWithLocale(<Card title={ACCOUNT} level={3} loading />, "en");
  assert.equal(byRole(loading.host, "heading", ACCOUNT).tagName, "H3");
  assert.equal(byRole(loading.host, "status").textContent, instance.t("remote.loading"));
  loading.unmount();
  const failed = await renderWithLocale(<Card title={ACCOUNT} testId={ID} failure={OFFLINE} onRetry={retried.count}>{SAVE}</Card>, "en");
  assert.equal(textByTestId(failed.host, `${ID}-error`), errorText(instance, OFFLINE));
  assert.equal(allByRole(failed.host, "status").length, 0);
  await click(byRole(failed.host, "button", instance.t("remote.retry")));
  assert.equal(retried.total(), 1);
  failed.unmount();
});

void test("waiting says so, and an empty state offers one action", async () => {
  const instance = await createI18n("pt-PT");
  const view = await renderWithLocale(<Waiting prefix={ID} failure={null} onRetry={() => undefined} />, "pt-PT");
  assert.equal(byRole(view.host, "status").textContent, instance.t("remote.loading"));
  view.unmount();
  const empty = await renderWithLocale(<EmptyState testId={ID} text={ACCOUNT} action={<Button>{SAVE}</Button>} />, "pt-PT");
  assert.equal(textByTestId(empty.host, ID), `${ACCOUNT}${SAVE}`);
  assert.equal(allByRole(empty.host, "button").length, 1);
  empty.unmount();
});
