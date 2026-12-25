import { useCallback, useState } from "react";

import type { Series } from "../../src/domain/chartOptions.ts";
import { formatMinor, formatMonth } from "../../src/domain/format.ts";
import { monthName } from "../../src/domain/period.ts";
import { BarList } from "../../src/ui/charts/BarList.tsx";
import { Columns } from "../../src/ui/charts/Columns.tsx";
import { Lines } from "../../src/ui/charts/Lines.tsx";
import { Card } from "../../src/ui/kit/Card.tsx";
import { DataTable } from "../../src/ui/kit/DataTable.tsx";
import { Field } from "../../src/ui/kit/Field.tsx";
import { FilterBar, SearchField } from "../../src/ui/kit/FilterBar.tsx";
import type { Column } from "../../src/ui/kit/look.ts";
import { MoneyCell } from "../../src/ui/kit/MoneyCell.tsx";
import { MonthPicker } from "../../src/ui/kit/MonthPicker.tsx";
import { LoadMore, RowList } from "../../src/ui/kit/RowList.tsx";
import { Tabs } from "../../src/ui/kit/Tabs.tsx";
import { useLocale } from "../../src/ui/kit/useLocale.ts";
import { useMedia, WIDE } from "../../src/ui/kit/useMedia.ts";
import { usePages } from "../../src/ui/usePages.ts";
import { useBoth } from "./both.ts";

interface Txn {
  readonly id: string;
  readonly day: string;
  readonly text: string;
  readonly scope: string;
  readonly category: string;
  readonly minor: number;
}

const SHOPS = ["LOJA TESTE", "MERCADO EXEMPLO", "FARMACIA EXEMPLO", "COMPRA 1234 LIVRARIA EXEMPLO COM UM NOME BASTANTE COMPRIDO LISBOA", "CAFE MODELO", "VENCIMENTO EMPRESA EXEMPLO"];
const NAMES = ["Alimentação", "Casa", "Transportes", "Saúde", "Educação", "Lazer", "Vestuário", "Seguros", "Presentes e donativos", "Animais", "Tecnologia", "Férias", "Várias"];
const MONTHS = Array.from({ length: 12 }, (_, index) => `${index === 0 ? "2025" : "2026"}-${String(index === 0 ? 12 : index).padStart(2, "0")}`);
const PLAIN = { category: "", text: "", scope: "" };
const HERE = "#";
const SCOPES = ["Conjunta", "Ana"];
const CHART = { bars: "g-bars", columns: "g-columns", lines: "g-lines", one: "g-one", empty: "g-empty" };

const ROWS: readonly Txn[] = Array.from({ length: 23 }, (_, index) => ({
  id: String(index),
  day: `${String(28 - Math.floor(index / 3)).padStart(2, "0")}/11/2026`,
  text: SHOPS[index % SHOPS.length] ?? "",
  scope: index % 2 === 0 ? "Conjunta" : "Ana",
  category: NAMES[index % NAMES.length] ?? "",
  minor: index % SHOPS.length === 5 ? 185000 : -(index * 917 + 320),
}));

/** Tables, lists, filters, periods, and charts, with invented lines. */
export function Data() {
  const t = useBoth();
  const locale = useLocale();
  const wide = useMedia(WIDE);
  const [month, setMonth] = useState("2026-11");
  const [tab, setTab] = useState("trends");
  const tabs = ["annual", "trends", "tags", "cards"].map((id, index) => ({
    id,
    href: `#${id}`,
    count: id === "cards" ? 3 : 0,
    label: [t("Histórico anual", "Annual history"), t("Tendências", "Trends"), t("Etiquetas", "Tags"), t("Cartões", "Cards")][index] ?? "",
  }));
  const report: readonly Column<string>[] = [
            { id: "month", header: t("Mês", "Month"), main: true, cell: (row) => formatMonth(row, locale), foot: t("Total", "Total") },
            ...NAMES.map((name, index): Column<string> => ({ id: name, header: name, align: "end", cell: () => <MoneyCell minor={index === 4 ? null : -(index + 1) * 4321} />, foot: <MoneyCell minor={-(index + 1) * 51852} /> })),
          ];
  return (
    <>
      <Tabs label={t("Relatórios", "Reports")} items={tabs} current={tab} onNavigate={(path) => { setTab(path.slice(1)); }} />
      <MonthPicker value={month} latest="2026-12" href={(value) => `#${value}`} onNavigate={(path) => { setMonth(path.slice(1)); }} />
      <MonthPicker value="2026" latest="2026" href={(value) => `#${value}`} onNavigate={() => undefined} />
      <Filters />
      <Movements wide={wide} />
      <Card title={t("Relatório largo", "Wide report")}>
        <DataTable
          caption={t("Despesas por mês", "Expenses by month")}
          titled
          scroll
          rows={MONTHS}
          rowId={(row) => row}
          columns={report}
        />
      </Card>
      <Charts />
    </>
  );
}

function Movements({ wide }: { readonly wide: boolean }) {
  const t = useBoth();
  const locale = useLocale();
  const read = useCallback((cursor: string | null) => {
    const from = Number(cursor ?? 0);
    return Promise.resolve({ rows: ROWS.slice(from, from + 8), next: from + 8 < ROWS.length ? String(from + 8) : null });
  }, []);
  const pages = usePages(read);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set(["1", "2"]));
  const rows = pages.rows ?? [];
  const shared = {
    rows,
    rowId: (row: Txn) => row.id,
    rowHref: (row: Txn) => `${HERE}${row.id}`,
    groupBy: (row: Txn) => row.day,
    focusRow: pages.added,
    onNavigate: () => undefined,
  };
  const title = t("Movimentos", "Transactions");
  const columns: readonly Column<Txn>[] = [
            { id: "text", header: t("Descrição", "Description"), main: true, wide: true, cell: (row) => row.text, sort: "none", onSort: () => undefined },
            { id: "scope", header: t("Âmbito", "Scope"), spare: true, cell: (row) => row.scope },
            { id: "category", header: t("Categoria", "Category"), cell: (row) => row.category },
            { id: "minor", header: t("Montante", "Amount"), align: "end", sort: "descending", onSort: () => undefined, cell: (row) => <MoneyCell minor={row.minor} /> },
          ];
  return (
    <Card title={title}>
      {wide ? (
        <DataTable
          {...shared}
          caption={title}
          selection={{ selected, onChange: setSelected, label: (row) => `${t("Selecionar", "Select")} ${row.text}, ${formatMinor(row.minor, locale)}` }}
          columns={columns}
        />
      ) : (
        <RowList {...shared} label={title} face={(row) => ({ title: row.text, end: <MoneyCell minor={row.minor} />, detail: `${row.scope} · ${row.category}` })} />
      )}
      <LoadMore count={rows.length} end={pages.end} busy={pages.moreBusy} failure={pages.moreFailure} onMore={pages.more} />
    </Card>
  );
}

function Filters() {
  const t = useBoth();
  const [filters, setFilters] = useState({ ...PLAIN, category: "Casa", scope: "Conjunta" });
  const choice = (label: string, value: string, items: readonly string[], set: (value: string) => void) => (
    <Field label={label}>
      {(control) => (
        <select {...control} value={value} onChange={(event) => { set(event.currentTarget.value); }}>
          <option value="">{t("Todas", "All")}</option>
          {items.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      )}
    </Field>
  );
  const chips = [
        ...(filters.category === "" ? [] : [{ id: "category", label: `${t("Categoria", "Category")}: ${filters.category}`, without: { ...filters, category: "" } }]),
        ...(filters.scope === "" ? [] : [{ id: "scope", label: `${t("Âmbito", "Scope")}: ${filters.scope}`, without: { ...filters, scope: "" } }]),
        ...(filters.text === "" ? [] : [{ id: "text", label: `${t("Procurar", "Search")}: ${filters.text}`, without: { ...filters, text: "" } }]),
      ];
  return (
    <FilterBar
      value={filters}
      empty={PLAIN}
      onChange={setFilters}
      chips={chips}
      fields={(value, set) => (
        <>
          <SearchField label={t("Procurar", "Search")} value={value.text} onSearch={(text) => { set({ ...value, text }); }} />
          {choice(t("Categoria", "Category"), value.category, NAMES, (category) => { set({ ...value, category }); })}
        </>
      )}
      more={(value, set) => choice(t("Âmbito", "Scope"), value.scope, SCOPES, (scope) => { set({ ...value, scope }); })}
    />
  );
}

function Charts() {
  const t = useBoth();
  const locale = useLocale();
  const go = () => undefined;
  const none = t("Nada neste período.", "Nothing in this period.");
  const series: readonly Series[] = NAMES.map((label, index) => ({ code: label, label, slot: index < 12 ? index + 1 : null }));
  const times = MONTHS.map((period) => ({ period, short: monthName(period, locale, "short"), label: formatMonth(period, locale), href: `${HERE}${period}` }));
  return (
    <>
      <BarList
        text={{ id: CHART.bars, title: t("Despesas por categoria", "Expenses by category"), empty: none }}
        bars={series.slice(0, 9).map((item, index) => ({ ...item, minor: 42000 - index * 4700, averageMinor: index === 3 ? 0 : 30000 - index * 2100, href: `${HERE}${item.code}` }))}
        onNavigate={go}
      />
      <Columns
        text={{ id: CHART.columns, title: t("Últimos 12 meses", "The last 12 months"), empty: none }}
        lineLabel={t("Receitas", "Income")}
        series={series}
        stacks={times.map((time, index) => ({
          ...time,
          lineMinor: 270000 + (index % 4) * 14000,
          amounts: Object.fromEntries(NAMES.map((name, at) => [name, at === 1 ? 65000 : ((index * 7 + at * 5) % 11) * 2900])),
        }))}
        onNavigate={go}
      />
      <Lines
        text={{ id: CHART.lines, title: t("Tendências", "Trends"), empty: none }}
        moments={times}
        lines={series.slice(0, 4).map((item, at) => ({ ...item, values: times.map((_, index) => at === 3 && index > 4 && index < 7 ? null : -15000 * (at + 1) - ((index * 5 + at * 3) % 7) * 3100) }))}
        onNavigate={go}
      />
      <Lines
        text={{ id: CHART.one, title: t("Poupança", "Savings"), summary: t("De dezembro a novembro, com um mês negativo.", "From December to November, with one month below zero."), empty: none }}
        moments={times}
        lines={[{ code: CHART.one, label: t("Poupança", "Savings"), slot: 4, values: times.map((_, index) => index === 5 ? -32000 : 20000 + ((index * 5) % 7) * 9000) }]}
        onNavigate={go}
      />
      <Columns text={{ id: CHART.empty, title: t("Sem dados", "No data"), empty: none }} series={series} stacks={[]} onNavigate={go} />
    </>
  );
}
