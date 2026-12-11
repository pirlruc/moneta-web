import type { Node } from "./ruleDraft.ts";

export interface SummaryWords {
  readonly and: string;
  readonly or: string;
  readonly not: string;
  readonly clause: (field: string, op: string, value: string) => string;
}

/** One sentence for a condition tree. */
export function ruleSummary(node: Node, words: SummaryWords): string {
  const body = node.kind === "leaf" ? words.clause(node.field, node.op, node.value) : joinGroup(node.children, node.mode, words);
  if (!node.negated) {
    return body;
  }
  return `${words.not} (${body})`;
}

function joinGroup(children: readonly Node[], mode: "all" | "any", words: SummaryWords): string {
  const word = mode === "all" ? words.and : words.or;
  return children.map((child) => ruleSummary(child, words)).join(` ${word} `);
}
