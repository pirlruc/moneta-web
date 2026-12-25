import assert from "node:assert/strict";
import { test } from "node:test";

import { act, useCallback, useState } from "react";

import { refused, type Failure } from "../../api/outcome.ts";
import { formatMinor } from "../../domain/format.ts";
import { createI18n } from "../../i18n/index.ts";
import { renderWithLocale } from "../../test/render.tsx";
import { allByRole, byRole, click, descriptionOf, nameOf, press, resize, write } from "../../test/roles.ts";
import { usePages, type Page } from "../usePages.ts";
import { DataTable } from "./DataTable.tsx";
import { Field } from "./Field.tsx";
import { FilterBar, SearchField } from "./FilterBar.tsx";
import type { Column } from "./look.ts";
import { MoneyCell } from "./MoneyCell.tsx";
import { MonthPicker } from "./MonthPicker.tsx";
import { LoadMore, RowList } from "./RowList.tsx";
import { Tabs, ToggleGroup } from "./Tabs.tsx";

interface Txn {
  readonly id: string;
  readonly day: string;
  readonly minor: number;
}

const TITLE = "Movimentos";
const TOTAL = "Total";
const NAME = "Categoria";
const ROWS: readonly Txn[] = [
  { id: "LOJA TESTE", day: "28/11", minor: -1234 },
  { id: "CAFE MODELO", day: "28/11", minor: -100 },
  { id: "MERCADO EXEMPLO", day: "27/11", minor: 500 },
];
const COLUMNS: readonly Column<Txn>[] = [
  { id: "text", header: "Descrição", main: true, wide: true, cell: (row) => row.id },
  { id: "minor", header: "Montante", align: "end", sort: "descending", onSort: () => { sorted += 1; }, cell: (row) => <MoneyCell minor={row.minor} />, foot: TOTAL },
];
let sorted = 0;

const idOf = (row: Txn) => row.id;
const hrefOf = (row: Txn) => `/transactions/${row.id.slice(0, 4)}`;

function Selecting() {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  return <DataTable caption={TITLE} columns={COLUMNS} rows={ROWS} rowId={idOf} selection={{ selected, onChange: setSelected, label: idOf }} />;
}

function boxes(host: ParentNode): readonly HTMLInputElement[] {
  return allByRole(host, "checkbox").filter((box) => box instanceof HTMLInputElement);
}

function checked(host: ParentNode): readonly string[] {
  return boxes(host).filter((box) => box.checked).map(nameOf);
}

void test("a table names itself, its rows, and its order", async () => {
  const paths: string[] = [];
  const view = await renderWithLocale(
    <DataTable caption={TITLE} titled columns={COLUMNS} rows={ROWS} rowId={idOf} rowHref={hrefOf} groupBy={(row) => row.day} onNavigate={(path) => { paths.push(path); }} />,
    "pt-PT",
  );
  const table = byRole(view.host, "table");
  assert.equal(table.querySelector("caption")?.textContent, TITLE);
  assert.deepEqual(allByRole(table, "columnheader").map((cell) => cell.getAttribute("aria-sort")), [null, "descending"]);
  await click(byRole(table, "button"));
  assert.equal(sorted, 1);
  assert.deepEqual([...table.querySelectorAll("th[scope='rowgroup']")].map((cell) => cell.textContent), ["28/11", "27/11"]);
  assert.equal(allByRole(table, "rowheader").length, 4);
  assert.equal(allByRole(table, "row").at(-1)?.textContent, TOTAL);
  await click(byRole(table, "link", "LOJA TESTE"));
  const cell = table.querySelector<HTMLElement>("tbody td");
  assert.ok(cell !== null);
  await click(cell);
  await click(cell, { ctrlKey: true });
  assert.deepEqual(paths, ["/transactions/LOJA", "/transactions/LOJA"]);
  view.unmount();
});

void test("a wide report scrolls in a box that the keyboard reaches", async () => {
  const view = await renderWithLocale(<DataTable caption={TITLE} scroll columns={COLUMNS} rows={ROWS} rowId={idOf} />, "en");
  const box = byRole(view.host, "region", TITLE);
  assert.equal(box.tabIndex, 0);
  const cell = box.querySelector<HTMLElement>("tbody td");
  assert.ok(cell !== null);
  await click(cell);
  assert.equal(allByRole(box, "link").length, 0);
  view.unmount();
});

void test("rows are selected one by one, as a range, and all at once", async () => {
  const instance = await createI18n("pt-PT");
  const view = await renderWithLocale(<Selecting />, "pt-PT");
  const [all, first, second, third] = boxes(view.host);
  assert.ok(all !== undefined && first !== undefined && second !== undefined && third !== undefined);
  assert.equal(nameOf(all), instance.t("kit.rows.all"));
  await click(second, { shiftKey: true });
  assert.deepEqual(checked(view.host), ["CAFE MODELO"]);
  assert.equal(all.indeterminate, true);
  await click(third, { shiftKey: true });
  assert.deepEqual(checked(view.host), ["CAFE MODELO", "MERCADO EXEMPLO"]);
  await click(all);
  assert.equal(checked(view.host).length, 4);
  assert.equal(all.indeterminate, false);
  await click(all);
  assert.deepEqual(checked(view.host), []);
  view.unmount();
});

void test("a list on a phone has one link for each line, under its day", async () => {
  const paths: string[] = [];
  const view = await renderWithLocale(
    <>
      <RowList label={TITLE} rows={ROWS} rowId={idOf} rowHref={hrefOf} groupBy={(row) => row.day} onNavigate={(path) => { paths.push(path); }} face={(row) => ({ title: row.id, end: <MoneyCell minor={row.minor} />, detail: row.day })} />
      <RowList label={NAME} rows={ROWS} rowId={idOf} face={(row) => ({ title: row.id })} />
    </>,
    "pt-PT",
  );
  assert.deepEqual(allByRole(view.host, "list").map(nameOf), ["28/11", "27/11", NAME]);
  const [first] = allByRole(view.host, "link");
  assert.ok(first !== undefined);
  assert.equal(first.textContent.includes(formatMinor(-1234, "pt-PT")), true);
  await click(first);
  assert.deepEqual(paths, ["/transactions/LOJA"]);
  assert.equal(allByRole(view.host, "listitem").length, 6);
  view.unmount();
});

const PAGES: Readonly<Record<string, Page<Txn>>> = {
  "": { rows: ROWS.slice(0, 1), next: "b" },
  b: { rows: ROWS.slice(1, 2), next: "c" },
  c: { rows: ROWS.slice(2), next: "b" },
};

function Paged({ read, list = false }: { readonly read: (cursor: string | null) => Promise<Page<Txn> | Failure>; readonly list?: boolean }) {
  const pages = usePages(useCallback(read, [read]));
  const shared = { rows: pages.rows ?? [], rowId: idOf, rowHref: hrefOf, focusRow: pages.added };
  return (
    <>
      {list ? <RowList {...shared} label={TITLE} face={(row) => ({ title: row.id })} /> : <DataTable {...shared} caption={TITLE} columns={COLUMNS} />}
      <LoadMore count={shared.rows.length} end={pages.end} busy={pages.moreBusy} failure={pages.moreFailure} onMore={pages.more} />
    </>
  );
}

for (const list of [false, true]) {
  void test(`the next page gets the focus, and a repeated cursor ends the ${list ? "list" : "table"}`, async () => {
    const instance = await createI18n("pt-PT");
    const asked: (string | null)[] = [];
    let broken = true;
    const read = (cursor: string | null) => {
      asked.push(cursor);
      const page = PAGES[cursor ?? ""];
      if (cursor === "c" && broken) {
        broken = false;
        return Promise.resolve(refused(500, "unknown"));
      }
      return Promise.resolve(page ?? refused(404, "not_found"));
    };
    const view = await renderWithLocale(<Paged read={read} list={list} />, "pt-PT");
    await settle();
    const more = () => byRole(view.host, "button", instance.t("kit.rows.more"));
    await click(more());
    await settle();
    assert.equal(document.activeElement?.textContent, "CAFE MODELO");
    await click(more());
    await settle();
    assert.notEqual(byRole(view.host, "alert").textContent, "");
    await click(more());
    await settle();
    assert.equal(document.activeElement.textContent, "MERCADO EXEMPLO");
    assert.deepEqual(asked, [null, "b", "c", "c"]);
    assert.equal(byRole(view.host, "status").textContent, `${instance.t("kit.rows.loaded", { count: 3 })}${instance.t("kit.rows.end")}`);
    assert.equal(allByRole(view.host, "button", instance.t("kit.rows.more")).length, 0);
    view.unmount();
  });
}

void test("a page that arrives for the last filters is dropped", async () => {
  const instance = await createI18n("en");
  let arrive: (page: Page<Txn>) => void = () => undefined;
  const old = (cursor: string | null) => cursor === null
    ? Promise.resolve<Page<Txn>>({ rows: ROWS.slice(0, 1), next: "b" })
    : new Promise<Page<Txn>>((resolve) => { arrive = resolve; });
  const next = () => Promise.resolve<Page<Txn>>({ rows: ROWS.slice(2), next: null });
  function Switch() {
    const [filtered, setFiltered] = useState(false);
    return <><button type="button" onClick={() => { setFiltered(true); }}>{NAME}</button><Paged read={filtered ? next : old} list /></>;
  }
  const view = await renderWithLocale(<Switch />, "en");
  await settle();
  await click(byRole(view.host, "button", instance.t("kit.rows.more")));
  await click(byRole(view.host, "button", NAME));
  await settle();
  arrive({ rows: ROWS.slice(1, 2), next: null });
  await settle();
  assert.deepEqual(allByRole(view.host, "link").map(nameOf), ["MERCADO EXEMPLO"]);
  view.unmount();
});

async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => { setImmediate(resolve); });
  });
}

interface Filters {
  readonly text: string;
  readonly category: string;
}

const NONE: Filters = { text: "", category: "" };

function Filtering({ told }: { readonly told: Filters[] }) {
  const [value, setValue] = useState<Filters>({ text: "", category: "Casa" });
  return (
    <FilterBar
      value={value}
      empty={NONE}
      chips={value.category === "" ? [] : [{ id: NAME, label: `${NAME}: ${value.category}`, without: { ...value, category: "" } }]}
      fields={(filters, set) => <Field label={NAME}>{(control) => <input {...control} value={filters.category} onChange={(event) => { set({ ...filters, category: event.currentTarget.value }); }} />}</Field>}
      more={(filters, set) => <SearchField label={TITLE} value={filters.text} onSearch={(text) => { set({ ...filters, text }); }} />}
      onChange={(next) => { told.push(next); setValue(next); }}
    />
  );
}

void test("a wide filter bar changes the list at once and takes a filter away", async () => {
  const instance = await createI18n("pt-PT");
  const told: Filters[] = [];
  const view = await renderWithLocale(<Filtering told={told} />, "pt-PT");
  const more = byRole(view.host, "button", instance.t("kit.filter.more"));
  assert.equal(more.getAttribute("aria-expanded"), "false");
  await click(more);
  assert.equal(more.getAttribute("aria-expanded"), "true");
  await write(byRole(view.host, "textbox", TITLE), "cafe");
  assert.equal(told.length, 0);
  await press(byRole(view.host, "textbox", TITLE), "Enter");
  assert.deepEqual(told, [{ text: "cafe", category: "Casa" }]);
  await click(byRole(view.host, "button", instance.t("kit.filter.remove", { label: `${NAME}: Casa` })));
  assert.deepEqual(told.at(-1), { text: "cafe", category: "" });
  assert.equal(document.activeElement, byRole(view.host, "region", instance.t("kit.filter.title")));
  await write(byRole(view.host, "textbox", NAME), "Lazer");
  await click(byRole(view.host, "button", instance.t("kit.filter.clear")));
  assert.deepEqual(told.at(-1), NONE);
  const search = byRole(view.host, "textbox", TITLE);
  assert.ok(search instanceof HTMLInputElement);
  assert.equal(search.value, "");
  view.unmount();
});

void test("a search is told once the person stops writing", async () => {
  const told: string[] = [];
  const view = await renderWithLocale(<SearchField label={TITLE} value="" onSearch={(text) => { told.push(text); }} />, "en");
  await write(byRole(view.host, "textbox", TITLE), "lo");
  await write(byRole(view.host, "textbox", TITLE), "loja");
  await act(async () => {
    await new Promise((resolve) => { setTimeout(resolve, 350); });
  });
  assert.deepEqual(told, ["loja"]);
  view.unmount();
});

void test("on a phone the filters wait in a dialog until they are applied", async () => {
  const instance = await createI18n("pt-PT");
  const told: Filters[] = [];
  const width = window.innerWidth;
  await resize(320);
  const view = await renderWithLocale(<Filtering told={told} />, "pt-PT");
  await click(byRole(view.host, "button", instance.t("kit.filter.open", { count: 1 })));
  const dialog = byRole(view.host, "dialog", instance.t("kit.filter.title"));
  await write(byRole(dialog, "textbox", NAME), "Lazer");
  await write(byRole(dialog, "textbox", TITLE), "loja");
  await press(byRole(dialog, "textbox", TITLE), "Enter");
  assert.equal(told.length, 0);
  await click(byRole(dialog, "button", instance.t("kit.filter.apply")));
  assert.deepEqual(told, [{ text: "loja", category: "Lazer" }]);
  assert.equal(allByRole(view.host, "dialog").length, 0);
  await click(byRole(view.host, "button", instance.t("kit.filter.clear")));
  await click(byRole(view.host, "button", instance.t("kit.filter.title")));
  await click(byRole(view.host, "button", instance.t("kit.cancel")));
  assert.deepEqual(told.length, 2);
  view.unmount();
  await resize(width);
});

void test("a period moves by links and by choice, and stops at the current one", async () => {
  const instance = await createI18n("pt-PT");
  const paths: string[] = [];
  const picker = (value: string, latest: string) => renderWithLocale(
    <MonthPicker value={value} latest={latest} href={(period) => `/dashboard?month=${period}`} onNavigate={(path) => { paths.push(path.slice(-7)); }} />,
    "pt-PT",
  );
  const view = await picker("2098-11", "2099-04");
  await click(byRole(view.host, "link", instance.t("kit.period.previous_month")));
  await click(byRole(view.host, "link", instance.t("kit.period.next_month")));
  const month = byRole(view.host, "combobox", instance.t("kit.period.month"));
  assert.ok(month instanceof HTMLSelectElement);
  assert.equal(month.selectedOptions[0]?.textContent, "novembro");
  await write(month, "2098-02");
  await write(byRole(view.host, "combobox", instance.t("kit.period.year")), "2099");
  assert.deepEqual(paths, ["2098-10", "2098-12", "2098-02", "2099-04"]);
  view.unmount();
  const last = await picker("2099", "2099");
  const next = byRole(last.host, "link", instance.t("kit.period.next_year"));
  assert.equal(next.getAttribute("aria-disabled"), "true");
  assert.equal(next.hasAttribute("href"), false);
  assert.equal(allByRole(last.host, "combobox").length, 1);
  assert.equal(byRole(last.host, "link", instance.t("kit.period.previous_year")).getAttribute("href"), "/dashboard?month=2098");
  last.unmount();
});

const TAGS = "tags";
const ANNUAL = "annual";
const TABS = ["annual", "trends", "tags", "cards"].map((id) => ({ id, label: id, href: `/reports/${id}`, count: id === "cards" ? 3 : 0 }));

void test("tabs are links, and a menu on a phone", async () => {
  const instance = await createI18n("pt-PT");
  const paths: string[] = [];
  const width = window.innerWidth;
  const view = await renderWithLocale(<Tabs label={TITLE} items={TABS} current={TAGS} onNavigate={(path) => { paths.push(path); }} />, "pt-PT");
  const bar = byRole(view.host, "navigation", TITLE);
  assert.deepEqual(allByRole(bar, "link").map((link) => link.getAttribute("aria-current")), [null, null, "page", null]);
  await click(byRole(bar, "link", `cards${instance.t("kit.count.pending", { count: 3 })}`));
  await resize(320);
  const menu = byRole(view.host, "combobox", TITLE);
  assert.ok(menu instanceof HTMLSelectElement);
  assert.equal(menu.value, "/reports/tags");
  assert.equal(menu.options[3]?.textContent, "cards (3)");
  await write(menu, "/reports/trends");
  assert.deepEqual(paths, ["/reports/cards", "/reports/trends"]);
  view.unmount();
  await resize(width);
});

void test("a switch says which of its buttons is on", async () => {
  const chosen: string[] = [];
  const view = await renderWithLocale(<ToggleGroup label={TITLE} items={TABS.slice(0, 2)} value={ANNUAL} onChange={(id) => { chosen.push(id); }} />, "en");
  const group = byRole(view.host, "group", TITLE);
  assert.deepEqual(allByRole(group, "button").map((button) => button.getAttribute("aria-pressed")), ["true", "false"]);
  await click(byRole(group, "button", "trends"));
  assert.deepEqual(chosen, ["trends"]);
  assert.equal(descriptionOf(group), "");
  view.unmount();
});
