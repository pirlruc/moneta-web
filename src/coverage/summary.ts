/** Istanbul summary the Node coverage gate reads. */

export interface CoveragePct {
  readonly pct: number;
}

export interface CoverageSummary {
  readonly total: {
    readonly lines: CoveragePct;
    readonly statements: CoveragePct;
    readonly branches: CoveragePct;
  };
}

function percent(hit: number, found: number): number {
  if (found === 0) {
    return 100;
  }
  return Math.round((hit / found) * 10000) / 100;
}

function countLines(lcov: string): { hit: number; found: number } {
  let hit = 0;
  let found = 0;
  for (const line of lcov.split("\n")) {
    if (!line.startsWith("DA:")) {
      continue;
    }
    found += 1;
    const count = line.split(",")[1];
    if (count !== undefined && count !== "0") {
      hit += 1;
    }
  }
  return { hit, found };
}

function countBranches(lcov: string): { hit: number; found: number } {
  let hit = 0;
  let found = 0;
  for (const line of lcov.split("\n")) {
    if (!line.startsWith("BRDA:")) {
      continue;
    }
    found += 1;
    const taken = line.split(",")[3];
    if (taken !== undefined && taken !== "-" && taken !== "0") {
      hit += 1;
    }
  }
  return { hit, found };
}

/** Turn an lcov document into the totals check-coverage.mjs expects. */
export function summaryDocument(lcov: string): CoverageSummary {
  const lines = countLines(lcov);
  const branches = countBranches(lcov);
  const linePct = percent(lines.hit, lines.found);
  return {
    total: {
      lines: { pct: linePct },
      statements: { pct: linePct },
      branches: { pct: percent(branches.hit, branches.found) },
    },
  };
}
