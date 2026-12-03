// Level calculation shared by backend and frontend.
// Rule (confirmed by project owner, 2026-12-03): STRICT STEP-UP.
// Levels are checked low -> high; the result is the highest level reached while every level
// below it (and itself) is complete. The first incomplete level stops the climb
// (e.g. Standard + Excellent complete but Develop incomplete -> ระดับมาตรฐาน).

export type Mark = 'yes' | 'no' | null | undefined;

export interface EvalSub {
  id: number;
}
export interface EvalCriterion {
  id: number;
  logic: 'all' | 'any';
  subs: EvalSub[];
}
export interface EvalLevel {
  id: number;
  name: string;
  criteria: EvalCriterion[];
}

export interface LevelSummary {
  levelId: number;
  name: string;
  passed: number; // items passed
  total: number; // items in level
  complete: boolean;
}

export interface EvaluationResult {
  levels: LevelSummary[];
  achievedLevelId: number | null;
  achievedLevelName: string;
}

export const BELOW_ALL_LEVELS = 'ไม่ผ่านเกณฑ์ระดับใด';

export function criterionPasses(c: EvalCriterion, marks: Map<number, Mark>): boolean {
  if (c.subs.length === 0) return false;
  const ok = c.subs.map((s) => marks.get(s.id) === 'yes');
  return c.logic === 'any' ? ok.some(Boolean) : ok.every(Boolean);
}

/** levels must be ordered low -> high */
export function calculateAssessmentResult(levels: EvalLevel[], marks: Map<number, Mark>): EvaluationResult {
  const summary: LevelSummary[] = [];
  let best: EvalLevel | null = null;
  let climbing = true;
  for (const lv of levels) {
    const total = lv.criteria.length;
    const passed = lv.criteria.filter((c) => criterionPasses(c, marks)).length;
    const complete = total > 0 && passed === total;
    summary.push({ levelId: lv.id, name: lv.name, passed, total, complete });
    if (climbing && complete) best = lv;
    else climbing = false; // first incomplete level stops the step-up
  }
  return {
    levels: summary,
    achievedLevelId: best ? best.id : null,
    achievedLevelName: best ? best.name : BELOW_ALL_LEVELS,
  };
}
