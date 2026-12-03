import { asc } from 'drizzle-orm';
import { criteria, levels, subCriteria } from '../db/schema';
import type { AppEnv } from '../types';
import type { EvalLevel } from '../utils/evaluator';

type Db = AppEnv['Variables']['db'];

export interface SubNode {
  id: number;
  code: string;
  text: string;
}
export interface CriterionNode {
  id: number;
  no: string; // display number, e.g. "2.3"
  title: string;
  logic: 'all' | 'any';
  subs: SubNode[];
}
export interface LevelNode {
  id: number;
  no: number;
  name: string;
  nameEn: string;
  criteria: CriterionNode[];
}

/** Full criteria tree ordered low -> high (3 queries in one batch). */
export async function loadCriteria(db: Db): Promise<LevelNode[]> {
  const [lv, cr, sb] = await db.batch([
    db.select().from(levels).orderBy(asc(levels.sortOrder), asc(levels.id)),
    db.select().from(criteria).orderBy(asc(criteria.sortOrder), asc(criteria.id)),
    db.select().from(subCriteria).orderBy(asc(subCriteria.sortOrder), asc(subCriteria.id)),
  ]);
  const subsBy = new Map<number, SubNode[]>();
  for (const s of sb) {
    const arr = subsBy.get(s.criterionId) ?? [];
    arr.push({ id: s.id, code: s.code, text: s.text });
    subsBy.set(s.criterionId, arr);
  }
  const critBy = new Map<number, (typeof cr)[number][]>();
  for (const c of cr) {
    const arr = critBy.get(c.levelId) ?? [];
    arr.push(c);
    critBy.set(c.levelId, arr);
  }
  return lv.map((l, li) => ({
    id: l.id,
    no: li + 1,
    name: l.name,
    nameEn: l.nameEn,
    criteria: (critBy.get(l.id) ?? []).map((c, ci) => ({
      id: c.id,
      no: `${li + 1}.${ci + 1}`,
      title: c.title,
      logic: c.logic,
      subs: subsBy.get(c.id) ?? [],
    })),
  }));
}

export const toEvalLevels = (tree: LevelNode[]): EvalLevel[] =>
  tree.map((l) => ({ id: l.id, name: l.name, criteria: l.criteria.map((c) => ({ id: c.id, logic: c.logic, subs: c.subs })) }));

export const allSubIds = (tree: LevelNode[]) => tree.flatMap((l) => l.criteria.flatMap((c) => c.subs.map((s) => s.id)));
