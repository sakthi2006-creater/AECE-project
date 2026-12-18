export interface ColumnProfile {
  name: string;
  uniqueCount: number;
  missingCount: number;
  sampleValues: string[];
}

export interface ParsedCsvDataset {
  fileName: string;
  headers: string[];
  rows: Record<string, string>[];
  profiles: ColumnProfile[];
}

export interface GroupFairnessStats {
  group: string;
  eligibleCount: number;
  positiveCount: number;
  selectionRate: number | null; // 0..1
  selectionRatePct: number | null; // 0..100
  diffFromReference: number | null; // groupRate - referenceRate
  ratioToReference: number | null; // min/max or group/ref depending on convention
  smallSample: boolean; // < 30
  unreliableSample: boolean; // < 10
}

export interface FairnessEvaluationResult {
  groupColumn: string;
  outcomeColumn: string;
  positiveOutcomeValue: string;
  referenceGroup: string;
  referenceRate: number | null;
  totalRows: number;
  evaluatedRows: number;
  excludedRows: number;
  excludedMissingGroupRows: number;
  excludedMissingOutcomeRows: number;
  excludedInvalidOutcomeRows: number;
  groups: GroupFairnessStats[];
  demographicParityDifference: number | null; // maxRate - minRate
  disparateImpactRatio: number | null; // minRate / maxRate (four-fifths heuristic)
  hasSmallSampleWarning: boolean;
  hasZeroDenominator: boolean;
  limitations: string[];
  intersectional?: {
    secondaryColumn: string;
    sufficientData: boolean;
    minCellCount: number;
    cells: Array<{ label: string; eligibleCount: number; positiveCount: number; ratePct: number | null }>;
  };
}

function splitCsvRow(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseCsvDataset(text: string, fileName: string): ParsedCsvDataset {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error("CSV must include a header row and at least one data row.");
  }

  const headers = splitCsvRow(lines[0]).filter((h) => h.length > 0);
  if (headers.length < 2) {
    throw new Error("CSV must include at least two columns (group attribute and outcome).");
  }

  const rows: Record<string, string>[] = lines.slice(1).map((line, idx) => {
    const vals = splitCsvRow(line);
    if (vals.length > headers.length) {
      throw new Error(`Row ${idx + 2} has more columns (${vals.length}) than header (${headers.length}).`);
    }
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = vals[i] ?? "";
    });
    return obj;
  });

  const profiles: ColumnProfile[] = headers.map((h) => {
    const seen = new Set<string>();
    let missingCount = 0;
    for (const r of rows) {
      const val = (r[h] ?? "").trim();
      if (!val) missingCount += 1;
      else seen.add(val);
    }
    return {
      name: h,
      uniqueCount: seen.size,
      missingCount,
      sampleValues: Array.from(seen).slice(0, 4),
    };
  });

  return { fileName, headers, rows, profiles };
}

export function computeGroupFairness(params: {
  rows: Record<string, string>[];
  groupColumn: string;
  outcomeColumn: string;
  positiveOutcomeValue: string;
  validOutcomeValues?: string[];
  referenceGroup?: string;
  secondaryColumn?: string;
}): FairnessEvaluationResult {
  const posTarget = params.positiveOutcomeValue.trim().toLowerCase();
  if (!posTarget) {
    throw new Error("Positive outcome value must be explicitly specified.");
  }

  const validOutcomesSet =
    params.validOutcomeValues && params.validOutcomeValues.length > 0
      ? new Set(params.validOutcomeValues.map((v) => v.trim().toLowerCase()).filter(Boolean))
      : null;

  let excludedRows = 0;
  let excludedMissingGroupRows = 0;
  let excludedMissingOutcomeRows = 0;
  let excludedInvalidOutcomeRows = 0;
  const buckets = new Map<string, { eligible: number; positive: number }>();

  for (const row of params.rows) {
    const rawGroup = (row[params.groupColumn] ?? "").trim();
    const rawOutcome = (row[params.outcomeColumn] ?? "").trim();
    const missingGroup = !rawGroup;
    const missingOutcome = !rawOutcome;
    const invalidOutcome =
      !missingOutcome && validOutcomesSet !== null && !validOutcomesSet.has(rawOutcome.toLowerCase());

    if (missingGroup) excludedMissingGroupRows += 1;
    if (missingOutcome) excludedMissingOutcomeRows += 1;
    if (invalidOutcome) excludedInvalidOutcomeRows += 1;

    if (missingGroup || missingOutcome || invalidOutcome) {
      excludedRows += 1;
      continue;
    }

    const entry = buckets.get(rawGroup) ?? { eligible: 0, positive: 0 };
    entry.eligible += 1;
    if (rawOutcome.toLowerCase() === posTarget) {
      entry.positive += 1;
    }
    buckets.set(rawGroup, entry);
  }

  const rawGroups = Array.from(buckets.entries()).map(([group, counts]) => {
    const rate = counts.eligible > 0 ? counts.positive / counts.eligible : null;
    return {
      group,
      eligibleCount: counts.eligible,
      positiveCount: counts.positive,
      selectionRate: rate,
      selectionRatePct: rate !== null ? Number((rate * 100).toFixed(2)) : null,
      smallSample: counts.eligible < 30,
      unreliableSample: counts.eligible < 10,
    };
  });

  const validRates = rawGroups
    .map((g) => g.selectionRate)
    .filter((r): r is number => r !== null);

  const maxRate = validRates.length > 0 ? Math.max(...validRates) : null;
  const minRate = validRates.length > 0 ? Math.min(...validRates) : null;

  // Reference group defaults to user selection or highest-selection-rate group
  const defaultRefGroup =
    rawGroups.find((g) => g.selectionRate === maxRate)?.group ?? rawGroups[0]?.group ?? "None";
  const refGroupName =
    params.referenceGroup && buckets.has(params.referenceGroup)
      ? params.referenceGroup
      : defaultRefGroup;
  const refEntry = rawGroups.find((g) => g.group === refGroupName);
  const referenceRate = refEntry?.selectionRate ?? null;

  const groups: GroupFairnessStats[] = rawGroups.map((g) => ({
    ...g,
    diffFromReference:
      g.selectionRate !== null && referenceRate !== null
        ? Number((g.selectionRate - referenceRate).toFixed(4))
        : null,
    ratioToReference:
      g.selectionRate !== null && referenceRate !== null && referenceRate > 0
        ? Number((g.selectionRate / referenceRate).toFixed(4))
        : null,
  }));

  const demographicParityDifference =
    maxRate !== null && minRate !== null ? Number((maxRate - minRate).toFixed(4)) : null;

  const disparateImpactRatio =
    maxRate !== null && minRate !== null && maxRate > 0
      ? Number((minRate / maxRate).toFixed(4))
      : null;

  const hasSmallSampleWarning = groups.some((g) => g.smallSample);
  const hasZeroDenominator =
    groups.some((g) => g.eligibleCount === 0) || maxRate === 0 || referenceRate === 0;

  let intersectional: FairnessEvaluationResult["intersectional"] | undefined;
  if (params.secondaryColumn && params.secondaryColumn !== params.groupColumn) {
    const interBuckets = new Map<string, { eligible: number; positive: number }>();
    for (const row of params.rows) {
      const g1 = (row[params.groupColumn] ?? "").trim();
      const g2 = (row[params.secondaryColumn] ?? "").trim();
      const out = (row[params.outcomeColumn] ?? "").trim();
      if (!g1 || !g2 || !out) continue;
      if (validOutcomesSet !== null && !validOutcomesSet.has(out.toLowerCase())) continue;
      const key = `${g1} × ${g2}`;
      const entry = interBuckets.get(key) ?? { eligible: 0, positive: 0 };
      entry.eligible += 1;
      if (out.toLowerCase() === posTarget) entry.positive += 1;
      interBuckets.set(key, entry);
    }
    const cells = Array.from(interBuckets.entries()).map(([label, c]) => ({
      label,
      eligibleCount: c.eligible,
      positiveCount: c.positive,
      ratePct: c.eligible > 0 ? Number(((c.positive / c.eligible) * 100).toFixed(1)) : null,
    }));
    const minCellCount = cells.length > 0 ? Math.min(...cells.map((c) => c.eligibleCount)) : 0;
    intersectional = {
      secondaryColumn: params.secondaryColumn,
      sufficientData: cells.length > 0 && minCellCount >= 10,
      minCellCount,
      cells,
    };
  }

  const limitations: string[] = [
    "Demographic Parity Difference reports max(rate) − min(rate) across groups; per-group differences also compare against the selected reference group.",
    "Disparate Impact Ratio (lower rate / higher rate) uses the 0.80 four-fifths rule as an initial screening heuristic, not proof of legal compliance or discrimination.",
    "Demographic parity alone does not evaluate equalized odds, calibration, false-negative disparities, or underlying base-rate differences.",
  ];
  if (excludedRows > 0) {
    limitations.push(
      `Excluded ${excludedRows} unique row(s) (${excludedMissingGroupRows} missing "${params.groupColumn}", ${excludedMissingOutcomeRows} missing "${params.outcomeColumn}", ${excludedInvalidOutcomeRows} invalid outcome labels).`,
    );
  }
  if (hasSmallSampleWarning) {
    limitations.push("One or more groups have < 30 eligible records; variance may distort disparity ratios.");
  }
  if (hasZeroDenominator) {
    limitations.push("A group or reference denominator/rate is 0; division-by-zero was guarded cleanly.");
  }

  return {
    groupColumn: params.groupColumn,
    outcomeColumn: params.outcomeColumn,
    positiveOutcomeValue: params.positiveOutcomeValue,
    referenceGroup: refGroupName,
    referenceRate,
    totalRows: params.rows.length,
    evaluatedRows: params.rows.length - excludedRows,
    excludedRows,
    excludedMissingGroupRows,
    excludedMissingOutcomeRows,
    excludedInvalidOutcomeRows,
    groups,
    demographicParityDifference,
    disparateImpactRatio,
    hasSmallSampleWarning,
    hasZeroDenominator,
    limitations,
    intersectional,
  };
}
