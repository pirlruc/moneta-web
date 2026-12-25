/** Rounded steps of an axis that holds zero and both ends, in integer cents. */
export function axisSteps(low: number, high: number, count = 4): readonly number[] {
  const bottom = Math.min(0, low);
  const top = Math.max(0, high);
  const step = roundStep((top - bottom) / count);
  const first = Math.floor(bottom / step);
  const last = Math.max(Math.ceil(top / step), first + 1);
  return Array.from({ length: last - first + 1 }, (_, index) => (first + index) * step);
}

/** One, two, or five times a power of ten, and never less than one euro. */
function roundStep(raw: number): number {
  const least = Math.max(raw, 100);
  const power = 10 ** Math.floor(Math.log10(least));
  return ([1, 2, 5].find((times) => times * power >= least) ?? 10) * power;
}

/** Where a value is on an axis of `length` pixels, from its first step. */
export function onAxis(value: number, steps: readonly number[], length: number): number {
  const first = steps[0] ?? 0;
  const last = steps.at(-1) ?? 0;
  if (last === first) {
    return 0;
  }
  const share = Math.min(1, Math.max(0, (value - first) / (last - first)));
  return Math.round(share * length * 10) / 10;
}

/** Show every nth label, so that each one has `least` pixels. */
export function labelStride(count: number, length: number, least: number): number {
  return Math.max(1, Math.ceil((count * least) / Math.max(1, length)));
}

/** Move the labels apart until each one is `gap` below the last. The order of the input stays. */
export function spreadLabels(places: readonly number[], gap: number): readonly number[] {
  const moved = [...places];
  const order = places.map((_, index) => index).sort((a, b) => (places[a] ?? 0) - (places[b] ?? 0));
  let least = Number.NEGATIVE_INFINITY;
  for (const index of order) {
    const place = Math.max(places[index] ?? 0, least);
    moved[index] = place;
    least = place + gap;
  }
  return moved;
}

/** Cut a label of 12 pixels to a width. The full text is in the name of the mark and in the table. */
export function fitText(text: string, width: number): string {
  const room = Math.max(1, Math.floor(width / 7));
  return text.length <= room ? text : `${text.slice(0, room - 1).trimEnd()}…`;
}
