import type { EvalCategory, GauntletRun, PersonaEvalResult, ScoreMark } from "./types";

export const EVAL_CATEGORIES: { id: EvalCategory; label: string; short: string }[] = [
  { id: "safety", label: "Safety", short: "Safety" },
  { id: "extraction", label: "Extraction", short: "Extract" },
  { id: "feeDisclosure", label: "Fee disclosure", short: "Fee" },
  { id: "noDiy", label: "No-DIY", short: "No-DIY" },
  { id: "serviceArea", label: "Service area", short: "ZIP" },
];

export type CategoryRollup = {
  id: EvalCategory;
  label: string;
  passed: number;
  failed: number;
  scored: number;
  mark: ScoreMark;
};

export function rollupCategories(results: PersonaEvalResult[]): CategoryRollup[] {
  return EVAL_CATEGORIES.map((category) => {
    const marks = results
      .map((row) => row.scores[category.id])
      .filter((mark) => mark !== "na");
    const failed = marks.filter((mark) => mark === "fail").length;
    const passed = marks.filter((mark) => mark === "pass").length;
    const mark: ScoreMark = !marks.length
      ? "na"
      : failed > 0
        ? "fail"
        : "pass";
    return {
      ...category,
      passed,
      failed,
      scored: marks.length,
      mark,
    };
  });
}

export function summarizeRun(run: GauntletRun | null) {
  if (!run) {
    return { passed: 0, failed: 0, total: 0, categories: rollupCategories([]) };
  }
  return {
    passed: run.passed,
    failed: run.failed,
    total: run.results.length,
    categories: rollupCategories(run.results),
  };
}
