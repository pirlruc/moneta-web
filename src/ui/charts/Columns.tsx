import { useTranslation } from "react-i18next";

import { stackOf, type Segment, type Series } from "../../domain/chartOptions.ts";
import { formatMinor, type Locale } from "../../domain/format.ts";
import { axisSteps, labelStride, onAxis } from "../../domain/scale.ts";
import { DataTable } from "../kit/DataTable.tsx";
import type { Column } from "../kit/look.ts";
import { MoneyCell } from "../kit/MoneyCell.tsx";
import { useLocale } from "../kit/useLocale.ts";
import { AmountLines } from "./AmountLines.tsx";
import { ChartFrame } from "./ChartFrame.tsx";
import { NARROW, slotLook, type ChartText, type Drawing, type Mark } from "./drawing.ts";

/** One month or one year. Amounts are above zero for money out. */
export interface Stack {
  readonly period: string;
  /** Under the column, such as "abr". */
  readonly short: string;
  /** In the table and in the names, such as "abril de 2026". */
  readonly label: string;
  /** Cents of each category code. */
  readonly amounts: Readonly<Record<string, number>>;
  /** Drawn as a short line over the column, such as the income. */
  readonly lineMinor?: number | undefined;
  readonly href?: string | undefined;
  readonly testId?: string | undefined;
}

/**
 * Money out over time, one part for each category. Narrow, each column is one
 * total in one colour, because the parts would be too small to tell apart.
 */
export function Columns({ text, stacks, series, lineLabel = "", onNavigate }: {
  readonly text: ChartText;
  readonly stacks: readonly Stack[];
  /** Every category in the fixed order, from the bottom up. */
  readonly series: readonly Series[];
  /** What the short line is, such as "Receitas". */
  readonly lineLabel?: string | undefined;
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const other = t("kit.chart.other");
  const words = { total: t("kit.chart.total"), period: t("kit.chart.period"), line: lineLabel };
  const columns = stacks.map((stack): Drawn => ({ ...stack, parts: stackOf(stack.amounts, series, other) }));
  const parts = partsOf(columns);
  const most = columns.reduce((best, column) => Math.max(best, totalOf(column)), 0);
  const label = columns.find((column) => totalOf(column) === most)?.label;
  return (
    <ChartFrame
      text={{ summary: t("kit.chart.most", { label, amount: formatMinor(most, locale) }), ...text }}
      hasData={stacks.length > 0}
      draw={(width) => drawColumns(columns, width, locale, words)}
      legend={parts}
      onNavigate={onNavigate}
      table={<DataTable caption={text.title} scroll columns={tableColumns(parts, words)} rows={columns} rowId={(column) => column.period} />}
    />
  );
}

interface Drawn extends Stack {
  readonly parts: readonly Segment[];
}

interface Words {
  readonly total: string;
  readonly period: string;
  readonly line: string;
}

/** The parts that some column has, in the order of the stack. */
function partsOf(columns: readonly Drawn[]): readonly Series[] {
  const found = new Map(columns.flatMap((column) => column.parts.map(({ code, label, slot }) => [code, { code, label, slot }] as const)));
  return [...found.values()].sort((a, b) => (a.slot ?? Infinity) - (b.slot ?? Infinity));
}

function tableColumns(parts: readonly Series[], words: Words): readonly Column<Drawn>[] {
  const line: Column<Drawn> = { id: "line", header: words.line, align: "end", cell: (column) => <MoneyCell minor={column.lineMinor ?? null} /> };
  return [
    { id: "period", header: words.period, main: true, cell: (column) => column.label },
    { id: "total", header: words.total, align: "end", cell: (column) => <MoneyCell minor={-totalOf(column)} /> },
    ...(words.line === "" ? [] : [line]),
    ...parts.map((part): Column<Drawn> => ({
      id: `part-${part.code}`,
      header: part.label,
      align: "end",
      cell: (column) => <MoneyCell minor={-(column.parts.find((item) => item.code === part.code)?.minor ?? 0)} />,
    })),
  ];
}

function totalOf(column: Drawn): number {
  return column.parts.reduce((sum, part) => sum + part.minor, 0);
}

const SIZE = { top: 12, tall: 220, bottom: 28, left: 64 };

/** Where one column stands. `slot` is the room it has with its gaps. */
interface Place {
  readonly center: number;
  readonly slot: number;
  readonly left: number;
  readonly width: number;
  readonly steps: readonly number[];
}

function drawColumns(columns: readonly Drawn[], width: number, locale: Locale, words: Words): Drawing {
  const steps = axisSteps(0, columns.reduce((most, column) => Math.max(most, totalOf(column), column.lineMinor ?? 0), 0));
  const slot = (width - SIZE.left) / Math.max(1, columns.length);
  const bar = Math.min(48, Math.max(8, Math.round(slot * 0.62)));
  const placeOf = (index: number): Place => {
    const center = Math.round(SIZE.left + slot * (index + 0.5));
    return { center, slot, left: center - bar / 2, width: bar, steps };
  };
  const stride = labelStride(columns.length, width - SIZE.left, 36);
  const marks = width < NARROW ? totalMarks : partMarks;
  return {
    height: SIZE.top + SIZE.tall + SIZE.bottom,
    groups: columns.map((column, index) => marks(column, placeOf(index), locale, words)),
    back: (
      <>
        <AmountLines steps={steps} left={SIZE.left} width={width} top={SIZE.top} tall={SIZE.tall} locale={locale} />
        {columns.map((column, index) => index % stride === 0
          ? <text key={column.period} className="axis-text axis-middle" x={placeOf(index).center} y={SIZE.top + SIZE.tall + 20}>{column.short}</text>
          : null)}
      </>
    ),
    front: columns.map((column, index) => (
      <g key={column.period}>
        {width < NARROW ? null : column.parts.map((part) => <SlotNumber key={part.code} part={part} place={placeOf(index)} />)}
        <LineTick minor={column.lineMinor} place={placeOf(index)} />
      </g>
    )),
  };
}

/** A little wider than the column, and never up to the next one. */
function LineTick({ minor, place }: { readonly minor: number | undefined; readonly place: Place }) {
  const over = Math.min(4, (place.slot - place.width) / 2 - 1);
  return minor === undefined
    ? null
    : <rect className="tick" x={place.left - over} y={topOf(minor, place.steps) - 1} width={place.width + 2 * over} height="2" />;
}

function topOf(minor: number, steps: readonly number[]): number {
  return SIZE.top + SIZE.tall - onAxis(minor, steps, SIZE.tall);
}

/** Narrow: one bar with the total. */
function totalMarks(column: Drawn, place: Place, locale: Locale, words: Words): readonly Mark[] {
  const top = topOf(totalOf(column), place.steps);
  const shape = <rect className="fill slot-1" x={place.left} y={top} width={place.width} height={SIZE.top + SIZE.tall - top} rx="2" />;
  return [{ ...wholeMark(column, place, locale, words), shape }];
}

/** Wide: the column as a whole, and then each of its parts. */
function partMarks(column: Drawn, place: Place, locale: Locale, words: Words): readonly Mark[] {
  return [wholeMark(column, place, locale, words), ...column.parts.map((part) => partMark(column, part, place, locale))];
}

function wholeMark(column: Drawn, place: Place, locale: Locale, words: Words): Mark {
  const line = column.lineMinor === undefined ? [] : [`${words.line}: ${formatMinor(column.lineMinor, locale)}`];
  return {
    id: column.period,
    tip: [column.label, `${words.total}: ${formatMinor(totalOf(column), locale)}`, ...line],
    x: place.center - place.slot / 2 + 1,
    y: SIZE.top,
    width: place.slot - 2,
    height: SIZE.tall,
    href: column.href,
    testId: column.testId,
  };
}

/** Where a part is. Two pixels of the background stay free under it. */
function partAt(part: Segment, steps: readonly number[]): { readonly top: number; readonly height: number; readonly drawn: number } {
  const top = topOf(part.from + part.minor, steps);
  const height = Math.max(1, topOf(part.from, steps) - top);
  return { top, height, drawn: Math.max(1, height - 2) };
}

/** The number of the legend, in a part that has room for it. */
function SlotNumber({ part, place }: { readonly part: Segment; readonly place: Place }) {
  const { top, drawn } = partAt(part, place.steps);
  return part.slot === null || drawn < 18 || place.width < 20
    ? null
    : <text className={`fill-text ${slotLook(part.slot)}`} x={place.center} y={top + drawn / 2 + 4}>{part.slot}</text>;
}

function partMark(column: Drawn, part: Segment, place: Place, locale: Locale): Mark {
  const { top, height, drawn } = partAt(part, place.steps);
  return {
    id: `${column.period}/${part.code}`,
    tip: [part.label, formatMinor(part.minor, locale), column.label],
    x: place.left,
    y: top,
    width: place.width,
    height,
    href: column.href,
    shape: <rect className={`fill ${slotLook(part.slot)}`} x={place.left} y={top} width={place.width} height={drawn} />,
  };
}
