import { useTranslation } from "react-i18next";

import { formatMinor, type Locale } from "../../domain/format.ts";
import { axisSteps, fitText, onAxis } from "../../domain/scale.ts";
import { DataTable } from "../kit/DataTable.tsx";
import type { Column } from "../kit/look.ts";
import { MoneyCell } from "../kit/MoneyCell.tsx";
import { useLocale } from "../kit/useLocale.ts";
import { ChartFrame } from "./ChartFrame.tsx";
import { NARROW, slotLook, type ChartText, type Drawing, type Mark } from "./drawing.ts";

/** One bar. Amounts are above zero for money out. */
export interface Bar {
  readonly code: string;
  readonly label: string;
  readonly slot: number | null;
  readonly minor: number;
  /** What is usual, drawn as a tick over the bar. */
  readonly averageMinor?: number | undefined;
  readonly href?: string | undefined;
  readonly testId?: string | undefined;
}

/** Categories against each other, and each one against its own average. */
export function BarList({ text, of, bars, onNavigate }: {
  readonly text: ChartText;
  /** What the bars are. "Categoria" without it. */
  readonly of?: string | undefined;
  readonly bars: readonly Bar[];
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const average = t("kit.chart.average");
  const most = bars.reduce((best, bar) => bar.minor > best.minor ? bar : best, bars[0] ?? { label: "", minor: 0 });
  return (
    <ChartFrame
      text={{ summary: t("kit.chart.most", { label: most.label, amount: formatMinor(most.minor, locale) }), ...text }}
      hasData={bars.length > 0}
      draw={(width) => drawBars(bars, width, locale, average)}
      legend={[]}
      onNavigate={onNavigate}
      table={<DataTable caption={text.title} columns={columnsOf(bars, of ?? t("kit.chart.category"), t("kit.chart.amount"), average)} rows={bars} rowId={(bar) => bar.code} />}
    />
  );
}

function columnsOf(bars: readonly Bar[], of: string, amount: string, average: string): readonly Column<Bar>[] {
  const columns: readonly Column<Bar>[] = [
    { id: "label", header: of, main: true, wide: true, cell: (bar) => bar.label },
    { id: "minor", header: amount, align: "end", cell: (bar) => <MoneyCell minor={-bar.minor} /> },
  ];
  return bars.every((bar) => bar.averageMinor === undefined)
    ? columns
    : [...columns, { id: "average", header: average, align: "end", cell: (bar) => <MoneyCell minor={negative(bar.averageMinor)} /> }];
}

/** Money out reads with its minus in a table. */
function negative(minor: number | undefined): number | null {
  return minor === undefined ? null : -minor;
}

/** The bar is 14 high and the tick 22, so the tick shows over a longer bar and beside a shorter one. */
const SIZE = { bar: 14, tick: 22, wideRow: 36, narrowRow: 52, amount: 88 };

/** Where the parts of a row go, from its top. */
interface Place {
  readonly row: number;
  readonly left: number;
  readonly tall: number;
  readonly middle: number;
  readonly label: { readonly x: number; readonly y: number; readonly width: number; readonly look: string };
}

/** Wide, one line: name, bar, amount. Narrow, the name and the amount stand above the bar. */
function placeAt(width: number): Place {
  if (width < NARROW) {
    return { row: SIZE.narrowRow, left: 0, tall: width - 2, middle: 36, label: { x: 0, y: 20, width: width - SIZE.amount, look: "axis-text plot-label" } };
  }
  const left = Math.min(200, Math.round(width * 0.3));
  const middle = SIZE.wideRow / 2;
  return { row: SIZE.wideRow, left, tall: width - left - SIZE.amount - 12, middle, label: { x: left - 12, y: middle + 4, width: left - 12, look: "axis-text plot-label axis-end" } };
}

function drawBars(bars: readonly Bar[], width: number, locale: Locale, average: string): Drawing {
  const place = placeAt(width);
  const steps = axisSteps(0, bars.reduce((most, bar) => Math.max(most, bar.minor, bar.averageMinor ?? 0), 0));
  const groups = bars.map((bar, index): readonly Mark[] => {
    const top = index * place.row;
    const amount = formatMinor(bar.minor, locale);
    return [{
      id: bar.code,
      tip: [bar.label, amount, ...(bar.averageMinor === undefined ? [] : [`${average}: ${formatMinor(bar.averageMinor, locale)}`])],
      x: 0,
      y: top + 1,
      width,
      height: place.row - 2,
      href: bar.href,
      testId: bar.testId,
      shape: <BarShape bar={bar} amount={amount} top={top} width={width} place={place} steps={steps} />,
    }];
  });
  return { height: bars.length * place.row, groups };
}

function BarShape({ bar, amount, top, width, place, steps }: {
  readonly bar: Bar;
  readonly amount: string;
  readonly top: number;
  readonly width: number;
  readonly place: Place;
  readonly steps: readonly number[];
}) {
  const { left, tall, label } = place;
  const middle = top + place.middle;
  return (
    <>
      <text className={label.look} x={label.x} y={top + label.y}>{fitText(bar.label, label.width)}</text>{" "}
      <rect className="track" x={left} y={middle - SIZE.bar / 2} width={tall} height={SIZE.bar} rx="2" />
      <rect className={`fill ${slotLook(bar.slot)}`} x={left} y={middle - SIZE.bar / 2} width={onAxis(bar.minor, steps, tall)} height={SIZE.bar} rx="2" />
      {bar.averageMinor === undefined ? null : (
        <rect className="tick" x={left + Math.max(0, onAxis(bar.averageMinor, steps, tall) - 1)} y={middle - SIZE.tick / 2} width="2" height={SIZE.tick} />
      )}
      <text className="axis-text axis-end plot-amount" x={width} y={top + label.y}>{amount}</text>
    </>
  );
}
