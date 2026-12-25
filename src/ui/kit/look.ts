import type { ReactNode } from "react";

/** What the components of the kit choose from: class names, drawings, and texts. */
export const BUTTON = {
  secondary: "btn",
  primary: "btn btn-primary",
  quiet: "btn btn-quiet",
  danger: "btn btn-danger",
} as const;

/** One `primary` in each view. */
export type ButtonVariant = keyof typeof BUTTON;

export const BADGE = {
  neutral: "badge",
  ok: "badge badge-ok",
  warn: "badge badge-warn",
  danger: "badge badge-danger",
  info: "badge badge-info",
} as const;

export type BadgeTone = keyof typeof BADGE;

export const NOTICE = {
  error: "alert alert-danger",
  warn: "alert alert-warn",
  info: "alert alert-info",
  ok: "alert alert-ok",
} as const;

export type NoticeTone = keyof typeof NOTICE;

export const CONFIDENCE = {
  high: { key: "kit.confidence.high", bars: 3, look: "conf conf-high" },
  medium: { key: "kit.confidence.medium", bars: 2, look: "conf conf-medium" },
  low: { key: "kit.confidence.low", bars: 1, look: "conf conf-low" },
} as const;

export type ConfidenceBand = keyof typeof CONFIDENCE;

export const SCOPE = {
  joint: "scope scope-joint",
  personal1: "scope scope-personal-1",
  personal2: "scope scope-personal-2",
} as const;

export type ScopeKind = keyof typeof SCOPE;

/** Paths of the icons, on a square of 24. */
export const ICON = {
  error: "M12 7v6m0 4h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
  warn: "M12 9v5m0 3.5h.01M12 3.5 2.5 20h19L12 3.5Z",
  info: "M12 11v6m0-10h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
  ok: "m8 12.5 3 3 5.5-6M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
  back: "m14.5 6-6 6 6 6",
  forward: "m9.5 6 6 6-6 6",
  down: "m6 9.5 6 6 6-6",
  home: "M4 11 12 4l8 7v9h-5v-6H9v6H4v-9Z",
  list: "M8.5 6H20M8.5 12H20M8.5 18H20M4 6h.01M4 12h.01M4 18h.01",
  menu: "M4 6h16M4 12h16M4 18h16",
  review: "M9 6H5.5v14.5h13V6H15M9 4h6v4H9V4Zm0 10 2.2 2.2 4-4.4",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 4.5 4.5",
  remove: "m7 7 10 10M17 7 7 17",
} as const;

export type IconName = keyof typeof ICON;

/** What the control inside a `Field` has to carry. */
export interface FieldControl {
  readonly id: string;
  readonly "aria-describedby": string | undefined;
  readonly "aria-invalid": boolean;
}

/** How long a message without an action stays. */
export const TOAST_MS = 6000;

/** One short message about something that is done. */
export interface ToastMessage {
  readonly text: string;
  readonly tone?: "ok" | "info" | undefined;
  /** What the person can still do about it. The message stays until they decide. */
  readonly action?: { readonly label: string; readonly onAct: () => void } | undefined;
}

/** The key that lists the keys of a page. */
export const HELP_KEY = { command: "help", key: "?" } as const;

/** One choice of a `ToggleGroup`. */
export interface Choice<Id extends string> {
  readonly id: Id;
  readonly label: string;
}

/** One place of a `Tabs` bar. */
export interface Tab {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  /** A number that waits there. Zero shows nothing. */
  readonly count?: number | undefined;
}

/** One filter that is on. `without` is what the filters are when the person takes it away. */
export interface Chip<Filters> {
  readonly id: string;
  /** The whole filter, such as "Categoria: Casa". */
  readonly label: string;
  readonly without: Filters;
}

/** One column of a `DataTable`. */
export interface Column<Row> {
  readonly id: string;
  readonly header: string;
  readonly cell: (row: Row) => ReactNode;
  /** Names the row for a screen reader, and carries the link when the rows have one. */
  readonly main?: boolean | undefined;
  /** `end` for amounts. */
  readonly align?: "end" | undefined;
  /** Takes the free width and cuts a long text. */
  readonly wide?: boolean | undefined;
  /** Not shown under 1024 pixels. Only for what the open row says too. */
  readonly spare?: boolean | undefined;
  readonly sort?: "ascending" | "descending" | "none" | undefined;
  /** Makes the header a button. */
  readonly onSort?: (() => void) | undefined;
  /** The cell of the last line, for totals. */
  readonly foot?: ReactNode;
}

/** Checkboxes before the rows. */
export interface Selection<Row> {
  readonly selected: ReadonlySet<string>;
  readonly onChange: (selected: ReadonlySet<string>) => void;
  /** The name of the checkbox, such as "Selecionar LOJA TESTE, -12,34 €". */
  readonly label: (row: Row) => string;
}

/** What a line of a `RowList` shows. */
export interface RowFace {
  readonly title: string;
  readonly end?: ReactNode;
  readonly detail?: ReactNode;
}
