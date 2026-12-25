import type { ReactNode } from "react";

import { PendingCount } from "./Badge.tsx";
import { Button } from "./Button.tsx";
import { openLink } from "./links.ts";
import type { Choice, Tab } from "./look.ts";
import { useMedia, WIDE } from "./useMedia.ts";

/**
 * The parts of a page that have their own address, so each one is a link. More
 * than three of them become a menu on a phone. A switch without an address is a
 * `ToggleGroup`.
 */
export function Tabs({
  label,
  items,
  current,
  testId,
  onNavigate,
}: {
  readonly label: string;
  readonly items: readonly Tab[];
  readonly current: string;
  readonly testId?: string | undefined;
  readonly onNavigate: (path: string) => void;
}) {
  const wide = useMedia(WIDE);
  if (!wide && items.length > 3) {
    return <TabMenu label={label} items={items} current={current} testId={testId} onNavigate={onNavigate} />;
  }
  return (
    <nav className="tabs" aria-label={label} data-testid={testId}>
      {items.map((item) => (
        <a key={item.id} href={item.href} aria-current={item.id === current ? PAGE : undefined} onClick={openLink(onNavigate)}>
          {item.label}
          <TabCount count={item.count} />
        </a>
      ))}
    </nav>
  );
}

const PAGE = "page";

function TabCount({ count }: { readonly count: number | undefined }) {
  return count === undefined || count === 0 ? null : <PendingCount count={count} />;
}

function TabMenu({ label, items, current, testId, onNavigate }: {
  readonly label: string;
  readonly items: readonly Tab[];
  readonly current: string;
  readonly testId: string | undefined;
  readonly onNavigate: (path: string) => void;
}) {
  const href = items.find((item) => item.id === current)?.href;
  return (
    <nav className="tabs-menu" aria-label={label} data-testid={testId}>
      <select aria-label={label} value={href} onChange={(event) => { onNavigate(event.currentTarget.value); }}>
        {items.map((item) => <option key={item.id} value={item.href}>{withCount(item)}</option>)}
      </select>
    </nav>
  );
}

function withCount(item: Tab): string {
  return item.count === undefined || item.count === 0 ? item.label : `${item.label} (${String(item.count)})`;
}

/** Two or three ways to see the same thing. The pressed one is on screen. */
export function ToggleGroup<Id extends string>({ label, items, value, testId, onChange }: {
  readonly label: string;
  readonly items: readonly Choice<Id>[];
  readonly value: Id;
  /** Each button gets it with its own id behind. */
  readonly testId?: string | undefined;
  readonly onChange: (id: Id) => void;
}): ReactNode {
  return (
    <div className="toggle" role="group" aria-label={label}>
      {items.map((item) => (
        <Button key={item.id} testId={testId === undefined ? undefined : `${testId}-${item.id}`} aria-pressed={item.id === value} onClick={() => { onChange(item.id); }}>{item.label}</Button>
      ))}
    </div>
  );
}
