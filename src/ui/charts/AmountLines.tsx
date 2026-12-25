import { formatEuros, type Locale } from "../../domain/format.ts";
import { onAxis } from "../../domain/scale.ts";

/** The lines of the amounts behind a chart, with whole euros at the start. */
export function AmountLines({ steps, left, width, top, tall, locale }: {
  readonly steps: readonly number[];
  readonly left: number;
  readonly width: number;
  readonly top: number;
  readonly tall: number;
  readonly locale: Locale;
}) {
  return steps.map((step) => {
    const y = top + tall - onAxis(step, steps, tall);
    return (
      <g key={step}>
        <line className={step === 0 ? "axis-zero" : "axis-line"} x1={left} x2={width} y1={y} y2={y} />
        <text className="axis-text axis-end" x={left - 8} y={y + 4}>{formatEuros(step, locale)}</text>
      </g>
    );
  });
}
