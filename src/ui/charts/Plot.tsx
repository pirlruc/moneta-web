import { useRef, useState, type KeyboardEvent } from "react";

import { moveMark, type MarkPlace } from "../../domain/chartOptions.ts";
import { openLink } from "../kit/links.ts";
import type { Drawing, Mark } from "./drawing.ts";
import { useWidth } from "./useWidth.ts";

/**
 * A drawing with one stop for the Tab key. The arrows move between the marks,
 * Enter opens the lines of one, and Esc closes its tooltip.
 */
export function Plot({ labelledBy, describedBy, draw, onShow, onNavigate }: {
  readonly labelledBy: string;
  readonly describedBy: string;
  readonly draw: (width: number) => Drawing;
  /** The mark under the pointer or the focus, so that the legend can point at it. */
  readonly onShow: (mark: string | null) => void;
  readonly onNavigate: (path: string) => void;
}) {
  const [box, width] = useWidth();
  const svg = useRef<SVGSVGElement>(null);
  const [stop, setStop] = useState<MarkPlace>({ group: 0, item: 0 });
  const [shown, setShown] = useState<string | null>(null);
  const { height, groups, back, front } = draw(width);
  const at = groups[stop.group]?.[stop.item] === undefined ? { group: 0, item: 0 } : stop;
  const show = (mark: string | null) => {
    setShown(mark);
    onShow(mark);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      show(null);
    }
    const next = moveMark(groups.map((group) => group.length), at, event.key);
    if (next !== null) {
      event.preventDefault();
      svg.current?.querySelector<SVGElement>(`[data-place="${placeOf(next)}"]`)?.focus();
    }
  };
  const tip = groups.flat().find((mark) => mark.id === shown);
  return (
    <div ref={box} className="plot">
      <svg
        ref={svg}
        role="group"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        viewBox={`0 0 ${String(width)} ${String(height)}`}
        onKeyDown={onKeyDown}
        onPointerLeave={() => { show(null); }}
      >
        <g aria-hidden="true">{back}</g>
        {groups.map((group, index) => group.map((mark, item) => (
          <MarkShape
            key={mark.id}
            mark={mark}
            place={placeOf({ group: index, item })}
            reachable={index === at.group && item === at.item}
            onFocus={() => { setStop({ group: index, item }); show(mark.id); }}
            onBlur={() => { show(null); }}
            onPoint={() => { show(mark.id); }}
            onNavigate={onNavigate}
          />
        )))}
        <g className="plot-front" aria-hidden="true">{front}</g>
        {tip === undefined ? null : <Tip mark={tip} width={width} height={height} />}
      </svg>
    </div>
  );
}

function placeOf(place: MarkPlace): string {
  return `${String(place.group)}-${String(place.item)}`;
}

function MarkShape({ mark, place, reachable, onFocus, onBlur, onPoint, onNavigate }: {
  readonly mark: Mark;
  readonly place: string;
  readonly reachable: boolean;
  readonly onFocus: () => void;
  readonly onBlur: () => void;
  readonly onPoint: () => void;
  readonly onNavigate: (path: string) => void;
}) {
  const shared = {
    className: "mark",
    "data-place": place,
    "data-testid": mark.testId,
    "aria-label": mark.tip.join(", "),
    tabIndex: reachable ? 0 : -1,
    onFocus,
    onBlur,
    onPointerEnter: onPoint,
  };
  const inside = (
    <>
      <rect className="mark-area" x={mark.x} y={mark.y} width={mark.width} height={mark.height} rx="3" />
      {mark.shape}
    </>
  );
  return mark.href === undefined
    ? <g role="img" {...shared}>{inside}</g>
    : <a href={mark.href} {...shared} onClick={openLink(onNavigate)}>{inside}</a>;
}

/** Room for the lines of a tooltip. A mark over `tall` is a whole column, so the tooltip stands beside it. */
const TIP = { width: 200, line: 20, pad: 20, gap: 6, tall: 100 };

interface TipPlace {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly look: string;
}

/** The name of the mark says the same, so the tooltip is only for the eyes. */
function Tip({ mark, width, height }: { readonly mark: Mark; readonly width: number; readonly height: number }) {
  const tall = mark.tip.length * TIP.line + TIP.pad;
  const place = mark.height > TIP.tall ? besideMark(mark, width) : aboveMark(mark, tall, width, height);
  return (
    <foreignObject x={place.x} y={place.y} width={place.width} height={tall} aria-hidden="true">
      <div className={place.look}>
        <div className="tip-box">{mark.tip.map((line) => <span key={line}>{line}</span>)}</div>
      </div>
    </foreignObject>
  );
}

/** Above the mark, or under it when the top of the chart is too near. */
function aboveMark(mark: Mark, tall: number, width: number, height: number): TipPlace {
  const x = Math.max(0, Math.min(mark.x + mark.width / 2 - TIP.width / 2, width - TIP.width));
  const above = mark.y - tall - TIP.gap;
  return above < -TIP.pad
    ? { x, y: Math.min(mark.y + mark.height + TIP.gap, height - TIP.gap), width: TIP.width, look: "tip" }
    : { x, y: above, width: TIP.width, look: "tip tip-above" };
}

/** On the side with more room. */
function besideMark(mark: Mark, width: number): TipPlace {
  const after = width - mark.x - mark.width - TIP.gap;
  const before = mark.x - TIP.gap;
  if (after >= Math.min(before, TIP.width)) {
    return { x: mark.x + mark.width + TIP.gap, y: mark.y, width: Math.min(after, TIP.width), look: "tip tip-after" };
  }
  const room = Math.min(before, TIP.width);
  return { x: before - room, y: mark.y, width: room, look: "tip tip-before" };
}
