import { describe, expect, it } from 'vitest';
import { calculateAssessmentResult, type EvalLevel, type Mark } from './evaluator';

let nextId = 1;
const crit = (logic: 'all' | 'any', n: number) => ({
  id: nextId,
  logic,
  subs: Array.from({ length: n }, () => ({ id: nextId++ })),
});

describe('calculateAssessmentResult', () => {
  nextId = 1;
  const std: EvalLevel = { id: 1, name: 'ระดับมาตรฐาน', criteria: [crit('all', 1), crit('all', 1)] }; // subs 1,2
  const dev: EvalLevel = { id: 2, name: 'ระดับพัฒนา', criteria: [crit('all', 2), crit('any', 2)] }; // subs 3,4 | 5,6
  const levels = [std, dev];

  const marks = (m: Record<number, Mark>) => new Map(Object.entries(m).map(([k, v]) => [Number(k), v]));

  it('step-up: an incomplete lower level blocks higher complete levels', () => {
    const r = calculateAssessmentResult(levels, marks({ 1: 'yes', 2: 'no', 3: 'yes', 4: 'yes', 5: 'no', 6: 'yes' }));
    expect(r.achievedLevelId).toBeNull();
    expect(r.levels.map((l) => [l.passed, l.total, l.complete])).toEqual([
      [1, 2, false],
      [2, 2, true],
    ]);
  });

  it('step-up: all levels complete -> top level', () => {
    const r = calculateAssessmentResult(levels, marks({ 1: 'yes', 2: 'yes', 3: 'yes', 4: 'yes', 6: 'yes' }));
    expect(r.achievedLevelName).toBe('ระดับพัฒนา');
  });

  it('step-up: owner example (Standard + Excellent complete, Develop missing one) -> Standard', () => {
    const exc: EvalLevel = { id: 3, name: 'ระดับความเป็นเลิศ', criteria: [crit('all', 1)] };
    const sid = exc.criteria[0].subs[0].id;
    const r = calculateAssessmentResult([std, dev, exc], marks({ 1: 'yes', 2: 'yes', 3: 'yes', 4: 'no', 5: 'yes', [sid]: 'yes' }));
    expect(r.achievedLevelName).toBe('ระดับมาตรฐาน');
    expect(r.levels[2].complete).toBe(true);
  });

  it("'all' needs every sub-item; 'any' needs one", () => {
    const r = calculateAssessmentResult(levels, marks({ 1: 'yes', 2: 'yes', 3: 'yes', 4: 'no', 5: 'yes' }));
    expect(r.achievedLevelName).toBe('ระดับมาตรฐาน');
  });

  it('unmarked counts as not passed', () => {
    const r = calculateAssessmentResult(levels, marks({}));
    expect(r.achievedLevelId).toBeNull();
  });

  it('empty level is never complete', () => {
    const r = calculateAssessmentResult([{ id: 9, name: 'x', criteria: [] }], marks({}));
    expect(r.achievedLevelId).toBeNull();
  });
});
