import type { ReactNode } from "react";

/** What every chart says beside its data. */
export interface ChartText {
  /** Names the chart in the memory of the browser tab, for the choice of chart or table. */
  readonly id: string;
  readonly title: string;
  /** What the chart shows, in one sentence with the numbers that matter. Each chart has a plain one of its own. */
  readonly summary?: string;
  /** Shown when there is nothing to draw. */
  readonly empty: string;
  readonly testId?: string | undefined;
}

/** One place that the pointer and the arrow keys reach. */
export interface Mark {
  readonly id: string;
  /** The lines of the tooltip. The first one is the title. A screen reader reads all of them. */
  readonly tip: readonly string[];
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** The matching lines. Without it, the mark only tells. */
  readonly href?: string | undefined;
  readonly testId?: string | undefined;
  readonly shape?: ReactNode;
}

/** A chart at one width. Each group is a column, or one bar. */
export interface Drawing {
  readonly height: number;
  readonly groups: readonly (readonly Mark[])[];
  /** Lines and texts behind the marks. */
  readonly back?: ReactNode;
  /** Lines and texts over the marks. */
  readonly front?: ReactNode;
}

/** One entry of the legend. */
export interface LegendEntry {
  readonly code: string;
  readonly label: string;
  readonly slot: number | null;
  /** 1 to 4 for a line, which shows its dashes instead of a square. */
  readonly dash?: number | undefined;
}

/** The class that gives a mark its colour. */
export function slotLook(slot: number | null): string {
  return slot === null ? "slot-other" : `slot-${String(slot)}`;
}

/** Under this width the labels go above the bars, and a stack becomes one colour. */
export const NARROW = 480;
