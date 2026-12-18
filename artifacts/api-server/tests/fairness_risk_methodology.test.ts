import test from "node:test";
import assert from "node:assert/strict";
import { computeGroupFairness, parseCsvDataset } from "../../aece/src/lib/fairness.js";
import { classifyRiskSeverity, computeRiskScore } from "../../aece/src/lib/risk.js";

test("fairness math: selection rates, demographic parity, disparate impact, missing values & zero denominators", () => {
  // Header + 12 data rows:
  // GroupA: 4 rows (3 positive, 1 negative) -> 3/4 = 0.75
  // GroupB: 4 rows (1 positive, 3 negative) -> 1/4 = 0.25
  // Missing group: 1 row (",North,1") -> excluded
  // Missing outcome: 1 row ("GroupB,South,") -> excluded
  // GroupC: 2 rows (0 positive, 2 negative) -> 0/2 = 0.00
  // Total = 12 data rows; Excluded = 2; Evaluated = 10
  const csv = [
    "group,region,approved",
    "GroupA,North,1",
    "GroupA,North,1",
    "GroupA,North,0",
    "GroupA,North,1",
    "GroupB,South,1",
    "GroupB,South,0",
    "GroupB,South,0",
    "GroupB,South,0",
    ",North,1", // missing group
    "GroupB,South,", // missing outcome
    "GroupC,East,0",
    "GroupC,East,0",
  ].join("\n");

  const parsed = parseCsvDataset(csv, "sample.csv");
  assert.equal(parsed.rows.length, 12);

  const res = computeGroupFairness({
    rows: parsed.rows,
    groupColumn: "group",
    outcomeColumn: "approved",
    positiveOutcomeValue: "1",
    secondaryColumn: "region",
  });

  assert.equal(res.totalRows, 12);
  assert.equal(res.excludedRows, 2);
  assert.equal(res.excludedMissingGroupRows, 1);
  assert.equal(res.excludedMissingOutcomeRows, 1);
  assert.equal(res.excludedInvalidOutcomeRows, 0);
  assert.equal(res.evaluatedRows, 10);
  assert.equal(res.evaluatedRows + res.excludedRows, res.totalRows);
  assert.equal(res.hasSmallSampleWarning, true);

  const groupA = res.groups.find((g) => g.group === "GroupA")!;
  const groupB = res.groups.find((g) => g.group === "GroupB")!;
  const groupC = res.groups.find((g) => g.group === "GroupC")!;

  assert.equal(groupA.eligibleCount, 4);
  assert.equal(groupA.positiveCount, 3);
  assert.equal(groupA.selectionRate, 0.75);

  assert.equal(groupB.eligibleCount, 4);
  assert.equal(groupB.positiveCount, 1);
  assert.equal(groupB.selectionRate, 0.25);

  assert.equal(groupC.eligibleCount, 2);
  assert.equal(groupC.positiveCount, 0);
  assert.equal(groupC.selectionRate, 0);

  // maxMinusMin = 0.75 - 0 = 0.75; disparateImpact = 0 / 0.75 = 0
  assert.equal(res.demographicParityDifference, 0.75);
  assert.equal(res.disparateImpactRatio, 0);

  // Intersectional guard when cell sizes < 10
  assert.equal(res.intersectional?.sufficientData, false);

  // Zero denominator guard (no positive outcomes anywhere -> ratio is null, no NaN/Infinity)
  const allZero = computeGroupFairness({
    rows: [
      { group: "X", out: "0" },
      { group: "Y", out: "0" },
    ],
    groupColumn: "group",
    outcomeColumn: "out",
    positiveOutcomeValue: "1",
  });
  assert.equal(allZero.disparateImpactRatio, null);
  assert.equal(allZero.hasZeroDenominator, true);

  // Invalid CSV throws
  assert.throws(() => parseCsvDataset("onlyheader", "bad.csv"));
});

test("fairness regression: blank lines, multi-missing rows without double-counting, invalid outcome labels & malformed widths", () => {
  const csvWithBlanksAndDualMissing = [
    "group,approved",
    "",
    "Alpha,1",
    "   ",
    "Alpha,0",
    "Beta,1",
    "Beta,invalid_label", // invalid outcome when validOutcomeValues = ["0", "1"]
    ",", // missing BOTH group AND outcome -> must count as 1 excludedRow (not 2!)
    ",1", // missing group only
    "Beta,", // missing outcome only
    "Beta,0",
  ].join("\n");

  const parsed = parseCsvDataset(csvWithBlanksAndDualMissing, "regression.csv");
  // Blank lines excluded during parsing -> 8 data rows
  assert.equal(parsed.rows.length, 8);

  const res = computeGroupFairness({
    rows: parsed.rows,
    groupColumn: "group",
    outcomeColumn: "approved",
    positiveOutcomeValue: "1",
    validOutcomeValues: ["0", "1"],
  });

  // 4 valid rows (Alpha: 1,0; Beta: 1,0) + 4 excluded rows (",", ",1", "Beta,", "Beta,invalid_label")
  assert.equal(res.totalRows, 8);
  assert.equal(res.excludedMissingGroupRows, 2); // "," and ",1"
  assert.equal(res.excludedMissingOutcomeRows, 2); // "," and "Beta,"
  assert.equal(res.excludedInvalidOutcomeRows, 1); // "Beta,invalid_label"
  assert.equal(res.excludedRows, 4); // unique excluded rows, NO double counting!
  assert.equal(res.evaluatedRows, 4);
  assert.equal(res.evaluatedRows + res.excludedRows, res.totalRows);

  const alpha = res.groups.find((g) => g.group === "Alpha")!;
  const beta = res.groups.find((g) => g.group === "Beta")!;
  assert.equal(alpha.selectionRate, 0.5);
  assert.equal(beta.selectionRate, 0.5);
  assert.equal(res.demographicParityDifference, 0);
  assert.equal(res.disparateImpactRatio, 1);

  // Malformed row with extra columns must throw
  assert.throws(() =>
    parseCsvDataset(["group,approved", "Alpha,1,extra_col"].join("\n"), "malformed.csv"),
  );
});

test("risk methodology: score calculation, severity bands & catastrophic low-probability elevation", () => {
  assert.equal(computeRiskScore(3, 4), 12);
  assert.equal(classifyRiskSeverity(1, 1), "LOW");
  assert.equal(classifyRiskSeverity(2, 3), "MODERATE");
  assert.equal(classifyRiskSeverity(3, 4), "HIGH");
  assert.equal(classifyRiskSeverity(4, 4), "CRITICAL");
  // Low likelihood (1) * catastrophic impact (5) = 5, must NOT be hidden as LOW/MODERATE!
  assert.equal(classifyRiskSeverity(1, 5), "SEVERE_LOW_PROBABILITY");
});
