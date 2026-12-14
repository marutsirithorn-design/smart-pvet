import { settings } from '../db/schema';
import type { AppEnv } from '../types';

export const DEFAULT_SETTINGS = {
  site_title: 'ระบบประเมิน Smart Pvet',
  round: '2569',
  school_open: '1',
  l1_open: '0',
  l2_open: '0',
  l3_open: '1', // กรรมการชุดที่ 3 may record the Board decision
  show_l1_to_school: '1',
  results_published: '0', // admin permission: schools may see final results + comments
  announcement: '',
  // landing page (public)
  hero_title: 'ระบบประเมินสาขาวิชา Smart Pvet',
  hero_subtitle: 'ประเมินคุณภาพสาขาวิชาของสถานศึกษาอาชีวศึกษาเอกชน 4 ระดับ: มาตรฐาน · พัฒนา · ความเป็นเลิศ · มาตรฐานสากล',
  logo_left_url: '',
  logo_right_url: '',
  contact: '',
} as const;

export type SettingKey = keyof typeof DEFAULT_SETTINGS;
export type Settings = Record<SettingKey, string>;

export async function getSettings(db: AppEnv['Variables']['db']): Promise<Settings> {
  const rows = await db.select().from(settings);
  const out: Record<string, string> = { ...DEFAULT_SETTINGS };
  for (const r of rows) if (r.key in DEFAULT_SETTINGS) out[r.key] = r.value;
  return out as Settings;
}

export const isOn = (s: Settings, k: 'school_open' | 'l1_open' | 'l2_open' | 'l3_open' | 'results_published') => s[k] === '1';
