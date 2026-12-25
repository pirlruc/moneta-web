/** Grey shapes in the size of the content that is loading. The text beside them is what is read. */
export function Skeleton({
  shape = "line",
  count = 3,
}: {
  /** `line` for text, `row` for a table or a list, `block` for a chart. */
  readonly shape?: "line" | "row" | "block" | undefined;
  readonly count?: number | undefined;
}) {
  return (
    <div className="skel" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => <span key={index} className={`skel-${shape}`} />)}
    </div>
  );
}
