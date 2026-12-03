// Zod schemas shared by backend and frontend.
import { z } from 'zod';

const MAX_URL = 2000;

/** Evidence link: empty string (= remove link) or an absolute http(s) URL. */
export const EvidenceUrl = z
  .string()
  .trim()
  .max(MAX_URL, 'ลิงก์ยาวเกินไป')
  .refine((v) => {
    if (v === '') return true;
    if (!/^https?:\/\//i.test(v)) return false;
    try {
      const u = new URL(v);
      return (u.protocol === 'http:' || u.protocol === 'https:') && !!u.hostname;
    } catch {
      return false;
    }
  }, 'ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://');

export const SaveEvidenceBody = z.object({
  items: z
    .array(z.object({ subId: z.number().int().positive(), url: EvidenceUrl }))
    .min(1)
    .max(500),
});

export const CreateAssessmentBody = z.object({ majorId: z.number().int().positive() });

export const SaveMarksBody = z.object({
  items: z
    .array(
      z.object({
        subId: z.number().int().positive(),
        result: z.enum(['yes', 'no']).nullable(),
        comment: z.string().max(3000).default(''),
      }),
    )
    .min(1)
    .max(500),
});

export const ApproveBody = z.object({ remark: z.string().max(3000).default('') });
