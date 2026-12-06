import { z } from "zod";
import { eyeSchema } from "./screening";
import { defaultSchool, genders } from "./constants";

export const rosterStudentSchema = z.strictObject({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/),
  name: z.string().trim().min(1).max(120),
  grade: z.string().regex(/^[345][ABC]$/),
  gender: z.enum(genders).or(z.literal("")),
  school: z.string().trim().min(1).max(200).default(defaultSchool),
});
export type RosterStudent = z.output<typeof rosterStudentSchema>;
const common = { studentId: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/), date: z.iso.date(), surveyDate: z.iso.date(), notes: z.string().trim().max(2000).default(""), expectedRevision: z.uuid().nullable().default(null) };
export const rosterEntrySchema = z.discriminatedUnion("kind", [
  z.strictObject({ ...common, kind: z.literal("exam"), leftEye: eyeSchema, rightEye: eyeSchema }),
  z.strictObject({ ...common, kind: z.literal("symptoms"), symptoms: z.array(z.number().int().min(0).max(9)).max(10).transform(items => [...new Set(items)].sort((a,b) => a-b)) }),
]);
export type RosterEntry = z.output<typeof rosterEntrySchema>;
type WithoutExpectedRevision<T> = T extends unknown ? Omit<T, "expectedRevision"> : never;
export type SavedRosterEntry = WithoutExpectedRevision<RosterEntry> & { revision?: string };

export function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("vi").replaceAll("đ", "d").trim();
}

export function parseSymptomNumbers(value: string) {
  const parts = value.trim() ? value.trim().split(/[\s,;]+/).filter(Boolean) : [];
  if (parts.some(part => !/^(10|[1-9])$/.test(part))) throw new Error("Chỉ nhập số từ 1 đến 10, ngăn cách bằng dấu phẩy hoặc khoảng trắng.");
  return [...new Set(parts.map(part => Number(part)-1))].sort((a,b) => a-b);
}
