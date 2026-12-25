import { useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { ToggleGroup } from "../kit/Tabs.tsx";
import { slotLook, type ChartText, type Drawing, type LegendEntry } from "./drawing.ts";
import { Plot } from "./Plot.tsx";

/**
 * A chart, its sentence, its legend, and the same numbers as a table. The
 * choice of chart or table stays for each chart until the browser tab closes.
 */
export function ChartFrame({ text, hasData, draw, legend, table, onNavigate }: {
  readonly text: ChartText;
  readonly hasData: boolean;
  readonly draw: (width: number) => Drawing;
  /** The text after the slash in the id of a mark is the code of its entry. */
  readonly legend: readonly LegendEntry[];
  readonly table: ReactNode;
  readonly onNavigate: (path: string) => void;
}) {
  const id = useId();
  const key = `moneta.chart.${text.id}`;
  const [view, setView] = useState<View>(() => sessionStorage.getItem(key) === "table" ? "table" : "chart");
  const choose = (next: View) => {
    sessionStorage.setItem(key, next);
    setView(next);
  };
  return (
    <figure className="card chart" aria-labelledby={`${id}-title`} data-testid={text.testId}>
      <figcaption className="card-head">
        <h2 id={`${id}-title`}>{text.title}</h2>
        {hasData ? <ViewSwitch view={view} onChange={choose} /> : null}
      </figcaption>
      {hasData ? (
        <>
          <p id={`${id}-text`} className="chart-text">{text.summary}</p>
          {view === "table" ? table : <Drawn id={id} draw={draw} legend={legend} onNavigate={onNavigate} />}
        </>
      ) : <p className="chart-text" data-testid={text.testId === undefined ? undefined : `${text.testId}-empty`}>{text.empty}</p>}
    </figure>
  );
}

type View = "chart" | "table";

function ViewSwitch({ view, onChange }: { readonly view: View; readonly onChange: (view: View) => void }) {
  const { t } = useTranslation();
  const items = [{ id: "chart", label: t("kit.chart.chart") }, { id: "table", label: t("kit.chart.table") }] as const;
  return <ToggleGroup label={t("kit.chart.view")} items={items} value={view} onChange={onChange} />;
}

function Drawn({ id, draw, legend, onNavigate }: {
  readonly id: string;
  readonly draw: (width: number) => Drawing;
  readonly legend: readonly LegendEntry[];
  readonly onNavigate: (path: string) => void;
}) {
  const [shown, setShown] = useState<string | null>(null);
  const code = shown?.split("/")[1];
  return (
    <>
      <Plot labelledBy={`${id}-title`} describedBy={`${id}-text`} draw={draw} onShow={setShown} onNavigate={onNavigate} />
      {legend.length === 0 ? null : (
        <ul className="legend">
          {legend.map((entry) => (
            <li key={entry.code} className={entry.code === code ? "legend-on" : undefined}>
              <Swatch entry={entry} />
              <span>{entry.label}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** The square with the number that the segments carry, or a piece of the line. */
function Swatch({ entry }: { readonly entry: LegendEntry }) {
  const look = `swatch ${slotLook(entry.slot)}`;
  if (entry.dash !== undefined) {
    return <svg className={look} viewBox="0 0 28 20" aria-hidden="true"><path className={`line dash-${String(entry.dash)}`} d="M1 10h26" /></svg>;
  }
  return (
    <svg className={look} viewBox="0 0 28 20" aria-hidden="true">
      <rect className="fill" x="1" y="1" width="26" height="18" rx="3" />
      {entry.slot === null ? null : <text className="fill-text" x="14" y="14">{entry.slot}</text>}
    </svg>
  );
}
