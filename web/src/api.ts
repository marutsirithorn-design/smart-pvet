// Thin JSON client for the same-origin API. All mutating calls are JSON (CSRF rule).
import type { EvaluationResult } from '@shared/evaluator';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public data?: any,
  ) {
    super(message);
  }
}

const FALLBACK: Record<string, string> = {
  unauthorized: 'กรุณาเข้าสู่ระบบ',
  must_change_password: 'กรุณาเปลี่ยนรหัสผ่านก่อน',
  forbidden: 'ไม่มีสิทธิ์ใช้งานส่วนนี้',
  not_found: 'ไม่พบข้อมูล',
  server_error: 'เกิดข้อผิดพลาดที่เซิร์ฟเวอร์ กรุณาลองใหม่',
  invalid_input: 'ข้อมูลไม่ถูกต้อง',
};

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined || method !== 'GET' ? { 'content-type': 'application/json' } : undefined,
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
  } catch {
    throw new ApiError(0, 'network', 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = data?.error ?? 'error';
    throw new ApiError(res.status, code, data?.message ?? FALLBACK[code] ?? `เกิดข้อผิดพลาด (${res.status})`, data);
  }
  return data as T;
}

export const api = {
  get: <T>(p: string) => request<T>('GET', p),
  post: <T>(p: string, b?: unknown) => request<T>('POST', p, b),
};

// ------------------------------------------------------------------ types (mirror the backend)
export type Role = 'school' | 'reviewer_1' | 'approver_2' | 'committee_3' | 'admin';
export type Status = 'draft' | 'submitted' | 'approved_l1' | 'final_approved';
export type Mark = 'yes' | 'no' | null;

export interface Me {
  user: { id: string; role: Role; name: string; mustChangePassword: boolean };
  settings: {
    siteTitle: string;
    round: string;
    schoolOpen: boolean;
    l1Open: boolean;
    l2Open: boolean;
    resultsPublished: boolean;
    announcement: string;
  };
}

export interface SubDetail {
  id: number;
  code: string;
  text: string;
  evidenceUrl: string;
  l1?: { result: Mark; comment: string };
  l2?: { result: Mark; comment: string };
}
export interface CriterionDetail {
  id: number;
  no: string;
  title: string;
  logic: 'all' | 'any';
  subs: SubDetail[];
}
export interface LevelDetail {
  id: number;
  no: number;
  name: string;
  nameEn: string;
  criteria: CriterionDetail[];
}

export interface AssessmentInfo {
  id: number;
  schoolId: string;
  schoolName: string;
  province: string | null;
  region: string | null;
  round: string;
  majorCode: string;
  majorName: string;
  categoryName: string;
  occupationGroupName: string | null;
  eduLevelName: string;
  status: Status;
  statusLabel: string;
  resultLevelName: string | null;
  boardLevelName?: string | null;
  submittedAt: number | null;
}

export interface SchoolListItem {
  id: number;
  eduLevelName: string;
  categoryName: string;
  occupationGroupName: string | null;
  majorCode: string;
  majorName: string;
  status: Status;
  statusLabel: string;
  links: number;
  submittedAt: number | null;
  resultLevelName: string | null;
  boardLevelName?: string | null;
}
export interface SchoolList {
  round: string;
  open: boolean;
  totalSubs: number;
  assessments: SchoolListItem[];
}
export interface SchoolOptions {
  eduLevels: { id: number; name: string }[];
  categories: { id: number; name: string }[];
  occupationGroups: { id: number; name: string }[];
  majors: { id: number; eduLevelId: number; categoryId: number; occupationGroupId: number | null; code: string; name: string }[];
}
export interface SchoolDetail {
  assessment: AssessmentInfo;
  open: boolean;
  editable: boolean;
  levels: LevelDetail[];
  summary: EvaluationResult | null;
}

export interface ReviewListItem extends Omit<SchoolListItem, 'links'> {
  schoolId: string;
  schoolName: string;
  province: string | null;
  region: string | null;
}
export interface ReviewList {
  round: string;
  open: { l1: boolean; l2: boolean };
  todoStatus: Status | null;
  counts: Partial<Record<Status, number>>;
  assessments: ReviewListItem[];
}
export interface ReviewDetail {
  assessment: AssessmentInfo;
  editableStage: 1 | 2 | null;
  lockedReason: string | null;
  levels: LevelDetail[];
  summaryL1: EvaluationResult;
  summaryL2: EvaluationResult | null;
}

export const ROLE_LABEL: Record<Role, string> = {
  school: 'สถานศึกษา',
  reviewer_1: 'กรรมการชุดที่ 1',
  approver_2: 'กรรมการชุดที่ 2',
  committee_3: 'กรรมการชุดที่ 3',
  admin: 'ผู้ดูแลระบบ',
};

export const STATUS_LABEL: Record<Status, string> = {
  draft: 'ร่าง (ยังไม่ส่ง)',
  submitted: 'ส่งแล้ว',
  approved_l1: 'ชุดที่ 1 ยืนยันแล้ว',
  final_approved: 'ประเมินเสร็จสิ้น',
};

export const fmtDate = (sec: number | null | undefined) =>
  sec ? new Date(sec * 1000).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) : '-';

// ------------------------------------------------------------------ committee set 3 / Board
export interface LevelCount { name: string; n: number }
export interface BoardRow {
  id: number;
  schoolId: string;
  schoolName: string;
  province: string | null;
  region: string | null;
  eduLevelName: string;
  categoryName: string;
  occupationGroupName: string | null;
  majorCode: string;
  majorName: string;
  status: Status;
  statusLabel: string;
  submittedAt: number | null;
  l1At: number | null;
  l2At: number | null;
  links: number;
  l1Marked: number;
  l2Marked: number;
  l2Comments: number;
  l1LevelName: string | null;
  l1Summary: { levelId: number; name: string; passed: number; total: number; complete: boolean }[] | null;
  l2LevelName: string | null;
  l2Summary: { levelId: number; name: string; passed: number; total: number; complete: boolean }[] | null;
  boardLevelId: number | null;
  boardLevelName: string | null;
  boardNote: string;
  boardAt: number | null;
}
export interface BoardList {
  round: string;
  siteTitle: string;
  open: { l3: boolean };
  totalSubs: number;
  levels: { id: number; name: string }[];
  rows: BoardRow[];
}
export interface BoardOverview {
  round: string;
  open: { school: boolean; l1: boolean; l2: boolean; l3: boolean };
  totalSubs: number;
  schools: { total: number; done: number; partial: number; none: number };
  programs: {
    total: number; draft: number; l1Waiting: number; l1Working: number; l2Waiting: number; l2Working: number;
    final: number; withL2Comments: number; boardDecided: number;
  };
  resultsL2: LevelCount[];
  resultsBoard: LevelCount[];
  regions: { region: string; schools: number; done: number; programs: number; finals: number }[];
  schoolsNotDone: { id: string; name: string; province: string | null; region: string | null; programs: number; drafts: number }[];
}
export interface BoardCommentItem {
  levelName: string;
  no: string;
  code: string;
  text: string;
  subId: number;
  evidenceUrl: string;
  l1Result: Mark;
  l1Comment: string;
  l2Result: Mark;
  l2Comment: string;
}
export interface BoardComments {
  round: string;
  siteTitle: string;
  programs: (BoardRow & { items: BoardCommentItem[] })[];
}
export interface BoardDetail {
  assessment: AssessmentInfo;
  board: { boardLevelId: number | null; boardLevelName: string | null; boardNote: string; boardBy: string | null; boardAt: number | null };
  levelOptions: { id: number; name: string }[];
  canDecide: boolean;
  lockedReason: string | null;
  levels: LevelDetail[];
  summaryL1: EvaluationResult;
  summaryL2: EvaluationResult;
  logs: { id: number; actorId: string; action: string; fromStatus: string; toStatus: string; remark: string; createdAt: number }[];
}
