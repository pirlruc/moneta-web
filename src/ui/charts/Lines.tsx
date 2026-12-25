import { useTranslation } from "react-i18next";

import type { Series } from "../../domain/chartOptions.ts";
import { formatMinor, type Locale } from "../../domain/format.ts";
import { axisSteps, fitText, labelStride, onAxis, spreadLabels } from "../../domain/scale.ts";
import { DataTable } from "../kit/DataTable.tsx";
import type { Column } from "../kit/look.ts";
import { MoneyCell } from "../kit/MoneyCell.tsx";
import { useLocale } from "../kit/useLocale.ts";
import { AmountLines } from "./AmountLines.tsx";
import { ChartFrame } from "./ChartFrame.tsx";
import { NARROW, slotLook, type ChartText, type Drawing, type LegendEntry, type Mark } from "./drawing.ts";

/** One line. Null is a period without a value, and the line stops there. */
export interface Line extends Series {
  readonly values: readonly (number | null)[];
}

/** One place on the axis of time. */
export interface Moment {
  readonly period: string;
  /** On the axis, such as "abr". */
  readonly short: string;
  /** In the table and in the names, such as "abril de 2026". */
  readonly label: string;
  readonly href?: string | undefined;
  readonly testId?: string | undefined;
}

/** Amounts over time, four lines at most. Each line has its own dashes and its name at its end. */
export function Lines({ text, moments, lines, onNavigate }: {
  readonly text: ChartText;
  readonly moments: readonly Moment[];
  /** One value for each moment. A fifth line is not drawn, but it is in the table. */
  readonly lines: readonly Line[];
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const drawn = lines.slice(0, 4);
  const legend = drawn.map(({ code, label, slot }, index): LegendEntry => ({ code, label, slot, dash: index + 1 }));
  return (
    <ChartFrame
      text={{ summary: t("kit.chart.span", { from: moments[0]?.label, to: moments.at(-1)?.label }), ...text }}
      hasData={moments.length > 0}
      draw={(width) => drawLines(moments, drawn, width, locale)}
      legend={drawn.length < 2 ? [] : legend}
      onNavigate={onNavigate}
      table={(
        <DataTable
          caption={text.title}
          scroll
          columns={columnsOf(lines, t("kit.chart.period"))}
          rows={moments.map((moment, index) => ({ moment, index }))}
          rowId={(row) => row.moment.period}
        />
      )}
    />
  );
}

function columnsOf(lines: readonly Line[], period: string): readonly Column<{ readonly moment: Moment; readonly index: number }>[] {
  return [
    { id: "period", header: period, main: true, cell: (row) => row.moment.label },
    ...lines.map((line) => ({
      id: `line-${line.code}`,
      header: line.label,
      align: "end" as const,
      cell: (row: { readonly index: number }) => <MoneyCell minor={line.values[row.index] ?? null} />,
    })),
  ];
}

const SIZE = { top: 12, tall: 220, bottom: 28, left: 72, names: 120 };

interface Point {
  readonly x: number;
  readonly y: number;
}

/** A line on the paper: null where there is no value. */
interface Drawn {
  readonly line: Line;
  readonly points: readonly (Point | null)[];
}

function drawLines(moments: readonly Moment[], lines: readonly Line[], width: number, locale: Locale): Drawing {
  const known = lines.flatMap((line) => line.values.filter((value) => value !== null));
  const steps = axisSteps(Math.min(0, ...known), Math.max(0, ...known));
  const named = width >= NARROW && lines.length > 1;
  const right = width - (named ? SIZE.names : 12);
  const space = (right - SIZE.left) / Math.max(1, moments.length);
  const xOf = (index: number) => Math.round((SIZE.left + space * (index + 0.5)) * 10) / 10;
  const stride = labelStride(moments.length, right - SIZE.left, 36);
  const drawn = lines.map((line): Drawn => ({
    line,
    points: line.values.map((value, index) => value === null ? null : { x: xOf(index), y: SIZE.top + SIZE.tall - onAxis(value, steps, SIZE.tall) }),
  }));
  return {
    height: SIZE.top + SIZE.tall + SIZE.bottom,
    groups: moments.map((moment, index) => [momentMark(moment, index, drawn, { x: xOf(index), width: space }, locale)]),
    back: (
      <>
        <AmountLines steps={steps} left={SIZE.left} width={right} top={SIZE.top} tall={SIZE.tall} locale={locale} />
        {moments.map((moment, index) => index % stride === 0
          ? <text key={moment.period} className="axis-text axis-middle" x={xOf(index)} y={SIZE.top + SIZE.tall + 20}>{moment.short}</text>
          : null)}
      </>
    ),
    front: (
      <>
        {drawn.map((item, index) => <LinePath key={item.line.code} drawn={item} dash={index + 1} />)}
        {named ? <EndNames drawn={drawn} /> : null}
      </>
    ),
  };
}

function LinePath({ drawn, dash }: { readonly drawn: Drawn; readonly dash: number }) {
  const { line, points } = drawn;
  return (
    <g className={slotLook(line.slot)}>
      <path className={`line dash-${String(dash)}`} d={pathOf(points)} />
      {points.map((point, index) => point !== null && isAlone(points, index) ? <circle key={point.x} className="dot" cx={point.x} cy={point.y} r="4" /> : null)}
    </g>
  );
}

/** A value without a neighbour has no line to be on, so it gets a dot. */
function isAlone(points: Drawn["points"], index: number): boolean {
  return (points[index - 1] ?? null) === null && (points[index + 1] ?? null) === null;
}

function pathOf(points: Drawn["points"]): string {
  return points
    .map((point, index) => point === null ? "" : `${(points[index - 1] ?? null) === null ? "M" : "L"}${String(point.x)} ${String(point.y)}`)
    .join("");
}

/** The names beside the last points, moved apart when two lines end near each other. */
function EndNames({ drawn }: { readonly drawn: readonly Drawn[] }) {
  const ends = drawn.flatMap(({ line, points }) => {
    const end = points.findLast((point) => point !== null);
    return end === undefined ? [] : [{ line, end }];
  });
  const places = spreadLabels(ends.map(({ end }) => end.y), 16);
  return ends.map(({ line, end }, index) => (
    <text key={line.code} className="axis-text plot-label" x={end.x + 10} y={(places[index] ?? end.y) + 4}>{fitText(line.label, SIZE.names)}</text>
  ));
}

function momentMark(moment: Moment, index: number, drawn: readonly Drawn[], place: { readonly x: number; readonly width: number }, locale: Locale): Mark {
  const here = drawn.flatMap(({ line, points }) => {
    const value = line.values[index] ?? null;
    const point = points[index] ?? null;
    return value === null || point === null ? [] : [{ line, value, point }];
  });
  return {
    id: moment.period,
    tip: [moment.label, ...here.map(({ line, value }) => `${line.label}: ${formatMinor(value, locale)}`)],
    x: place.x - place.width / 2 + 1,
    y: SIZE.top,
    width: Math.max(1, place.width - 2),
    height: SIZE.tall,
    href: moment.href,
    testId: moment.testId,
    shape: (
      <g className="moment">
        <line x1={place.x} x2={place.x} y1={SIZE.top} y2={SIZE.top + SIZE.tall} />
        {here.map(({ line, point }) => <circle key={line.code} className={`dot ${slotLook(line.slot)}`} cx={point.x} cy={point.y} r="4" />)}
      </g>
    ),
  };
}
