import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "react";

import type { Series } from "../../domain/chartOptions.ts";
import { formatMinor } from "../../domain/format.ts";
import { createI18n } from "../../i18n/index.ts";
import { renderWithLocale } from "../../test/render.tsx";
import { allByRole, byRole, click, descriptionOf, nameOf, press, resize } from "../../test/roles.ts";
import { BarList, type Bar } from "./BarList.tsx";
import { Columns, type Stack } from "./Columns.tsx";
import { Lines, type Line } from "./Lines.tsx";

const euros = (minor: number) => formatMinor(minor, "pt-PT");
const [a, b, c, d, e, f, g, h, i] = ["a", "b", "c", "d", "e", "f", "g", "h", "i"].map((id) => ({ id, title: "Despesas", empty: "Nada neste mês." }));
assert.ok(a && b && c && d && e && f && g && h && i);
const TEXT = { a, b, c, d, e, f, g, h, i };
const OWN = { ...b, summary: "Casa pesa mais." };
const EMPTY = { ...g, testId: "bars" };
const SHOP = "Loja";
const INCOME = "Receitas";

const BARS: readonly Bar[] = [
  { code: "casa", label: "Casa", slot: 2, minor: 40000, averageMinor: 30000, href: "/transactions?category=c1" },
  { code: "lazer", label: "Lazer", slot: 6, minor: 5000, href: "/transactions?category=c2" },
];

async function hover(element: Element, type: "pointerover" | "pointerout"): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new window.MouseEvent(type, { bubbles: true, relatedTarget: document.body }));
    await Promise.resolve();
  });
}

function tooltip(figure: ParentNode): readonly string[] {
  return [...figure.querySelectorAll("foreignObject span")].map((line) => line.textContent);
}

void test("the bars are one stop for Tab, and the arrows, Enter, and Esc work them", async () => {
  const paths: string[] = [];
  const view = await renderWithLocale(<BarList text={TEXT.a} bars={BARS} onNavigate={(path) => { paths.push(path); }} />, "pt-PT");
  const figure = byRole(view.host, "figure", "Despesas");
  const plot = byRole(figure, "group", "Despesas");
  assert.equal(descriptionOf(plot).includes(euros(40000)), true);
  const [casa, lazer] = allByRole(plot, "link");
  assert.ok(casa !== undefined && lazer !== undefined);
  assert.equal(nameOf(casa), `Casa, ${euros(40000)}, Média: ${euros(30000)}`);
  assert.equal(nameOf(lazer), `Lazer, ${euros(5000)}`);
  assert.deepEqual([casa.tabIndex, lazer.tabIndex], [0, -1]);
  act(() => { casa.focus(); });
  assert.equal(await press(casa, "ArrowDown"), false);
  assert.ok(document.activeElement === lazer);
  assert.deepEqual([casa.tabIndex, lazer.tabIndex], [-1, 0]);
  assert.deepEqual(tooltip(figure), ["Lazer", euros(5000)]);
  assert.equal(await press(lazer, "ArrowDown"), true);
  await press(lazer, "Escape");
  assert.deepEqual(tooltip(figure), []);
  assert.ok(document.activeElement === lazer);
  await click(lazer);
  assert.deepEqual(paths, ["/transactions?category=c2"]);
  act(() => { lazer.blur(); });
  await hover(casa, "pointerover");
  assert.equal(tooltip(figure)[0], "Casa");
  await hover(casa, "pointerout");
  assert.deepEqual(tooltip(figure), []);
  view.unmount();
});

void test("a chart is also a table, and remembers which one was chosen", async () => {
  const instance = await createI18n("pt-PT");
  sessionStorage.clear();
  const chart = <BarList text={OWN} of={SHOP} bars={BARS} onNavigate={() => undefined} />;
  const view = await renderWithLocale(chart, "pt-PT");
  await click(byRole(view.host, "button", instance.t("kit.chart.table")));
  const table = byRole(view.host, "table");
  assert.deepEqual(allByRole(table, "columnheader").map(nameOf), ["Loja", instance.t("kit.chart.amount"), instance.t("kit.chart.average")]);
  assert.equal(allByRole(table, "row")[2]?.textContent.includes(instance.t("kit.money.missing")), true);
  view.unmount();
  const again = await renderWithLocale(chart, "pt-PT");
  assert.equal(allByRole(again.host, "table").length, 1);
  await click(byRole(again.host, "button", instance.t("kit.chart.chart")));
  assert.equal(allByRole(again.host, "table").length, 0);
  again.unmount();
  const plain = await renderWithLocale(<BarList text={TEXT.b} bars={BARS.slice(1)} onNavigate={() => undefined} />, "pt-PT");
  await click(byRole(plain.host, "button", instance.t("kit.chart.table")));
  assert.equal(allByRole(plain.host, "columnheader").length, 2);
  plain.unmount();
  sessionStorage.clear();
});

const SERIES: readonly Series[] = [
  { code: "casa", label: "Casa", slot: 1 },
  { code: "lazer", label: "Lazer", slot: 2 },
  { code: "nova", label: "Nova", slot: null },
];
const STACKS: readonly Stack[] = [
  { period: "2099-03", short: "mar", label: "março de 2099", amounts: { casa: 40000, nova: 300 }, lineMinor: 90000, href: "/dashboard?month=2099-03" },
  { period: "2099-04", short: "abr", label: "abril de 2099", amounts: { casa: 30000, lazer: 20000 } },
];

void test("a stack is worked as a whole and by its parts", async () => {
  const instance = await createI18n("pt-PT");
  sessionStorage.clear();
  const view = await renderWithLocale(<Columns text={TEXT.c} stacks={STACKS} series={SERIES} lineLabel={INCOME} onNavigate={() => undefined} />, "pt-PT");
  const plot = byRole(view.host, "group", "Despesas");
  const other = instance.t("kit.chart.other");
  assert.deepEqual(allByRole(view.host, "listitem").map((item) => item.textContent), ["1Casa", "2Lazer", other]);
  const [march, casa] = allByRole(plot, "link");
  assert.ok(march !== undefined && casa !== undefined);
  assert.equal(nameOf(march), `março de 2099, Total: ${euros(40300)}, Receitas: ${euros(90000)}`);
  assert.deepEqual(allByRole(plot, "img").map(nameOf), [
    `abril de 2099, Total: ${euros(50000)}`,
    `Casa, ${euros(30000)}, abril de 2099`,
    `Lazer, ${euros(20000)}, abril de 2099`,
  ]);
  act(() => { march.focus(); });
  await press(march, "ArrowUp");
  assert.ok(document.activeElement === casa);
  assert.equal(byRole(view.host, "listitem", "Casa").className, "legend-on");
  await press(casa, "ArrowRight");
  assert.equal(nameOf(document.activeElement), `Casa, ${euros(30000)}, abril de 2099`);
  await click(byRole(view.host, "button", instance.t("kit.chart.table")));
  assert.deepEqual(allByRole(view.host, "columnheader").map(nameOf), ["Período", "Total", "Receitas", "Casa", "Lazer", other]);
  assert.equal(allByRole(view.host, "row")[2]?.textContent.includes(instance.t("kit.money.missing")), true);
  view.unmount();
  sessionStorage.clear();
});

void test("a narrow stack is one total for each column", async () => {
  const width = window.innerWidth;
  const view = await renderWithLocale(<Columns text={TEXT.d} stacks={STACKS} series={SERIES} onNavigate={() => undefined} />, "pt-PT");
  await resize(320);
  assert.equal(allByRole(view.host, "link").length + allByRole(view.host, "img").length, 2);
  view.unmount();
  const bars = await renderWithLocale(<BarList text={TEXT.d} bars={BARS} onNavigate={() => undefined} />, "pt-PT");
  await resize(300);
  assert.equal(byRole(bars.host, "group", "Despesas").getAttribute("viewBox"), "0 0 300 104");
  bars.unmount();
  await resize(width);
});

const MOMENTS = STACKS.map(({ period, short, label }) => ({ period, short, label }));
const line = (code: string, values: readonly (number | null)[]): Line => ({ code, label: code, slot: 1, values });

void test("lines name their ends, and stop where a value is missing", async () => {
  const instance = await createI18n("pt-PT");
  sessionStorage.clear();
  const lines = [line("casa", [-100, -200]), line("lazer", [null, 300]), line("nova", [null, null]), line("saude", [1, 2]), line("quinta", [5, 6])];
  const view = await renderWithLocale(<Lines text={TEXT.e} moments={MOMENTS} lines={lines} onNavigate={() => undefined} />, "pt-PT");
  const plot = byRole(view.host, "group", "Despesas");
  assert.equal(descriptionOf(plot), instance.t("kit.chart.span", { from: "março de 2099", to: "abril de 2099" }));
  assert.deepEqual(allByRole(plot, "img").map(nameOf), [
    `março de 2099, casa: ${euros(-100)}, saude: ${euros(1)}`,
    `abril de 2099, casa: ${euros(-200)}, lazer: ${euros(300)}, saude: ${euros(2)}`,
  ]);
  assert.equal(allByRole(view.host, "listitem").length, 4);
  await click(byRole(view.host, "button", instance.t("kit.chart.table")));
  assert.equal(allByRole(view.host, "columnheader").length, 6);
  view.unmount();
  const one = await renderWithLocale(<Lines text={TEXT.f} moments={MOMENTS} lines={lines.slice(0, 1)} onNavigate={() => undefined} />, "en");
  assert.equal(allByRole(one.host, "list").length, 0);
  one.unmount();
  sessionStorage.clear();
});

void test("a chart without data says so and offers no table", async () => {
  const view = await renderWithLocale(
    <>
      <BarList text={EMPTY} bars={[]} onNavigate={() => undefined} />
      <Columns text={TEXT.h} stacks={[]} series={SERIES} onNavigate={() => undefined} />
      <Lines text={TEXT.i} moments={[]} lines={[]} onNavigate={() => undefined} />
    </>,
    "pt-PT",
  );
  assert.equal(allByRole(view.host, "figure").length, 3);
  assert.equal(allByRole(view.host, "button").length, 0);
  assert.equal(view.host.querySelector("[data-testid='bars-empty']")?.textContent, "Nada neste mês.");
  view.unmount();
});
