import { z } from "zod";
import { ALLOWED_UPLOAD_TYPES, MAX_UPLOAD_BYTES } from "./limits";

const isRealDate = (v: string) => {
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
const blankToNull = (v: string) => (v === "" ? null : v);

export const workInputSchema = z.object({
  title: z
    .string()
    .trim()
    .max(80, "제목은 80자까지 입력할 수 있습니다.")
    .transform(blankToNull),
  category_slug: z.string().min(1, "분야를 선택해 주세요."),
  region_code: z.string().trim().transform(blankToNull),
  status: z.enum(["in_progress", "completed"]).default("completed"),
  started_on: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && isRealDate(v)),
      "착공일을 YYYY-MM-DD 형식으로 입력해 주세요.",
    )
    .transform(blankToNull),
  completed_on: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && isRealDate(v)),
      "준공일을 YYYY-MM-DD 형식으로 입력해 주세요.",
    )
    .transform(blankToNull),
  scale: z
    .string()
    .trim()
    .max(40, "현장 규모는 40자까지 입력할 수 있습니다.")
    .transform(blankToNull),
  client_type: z
    .enum(["", "individual", "company", "public"], "발주처 유형을 다시 선택해 주세요.")
    .transform(blankToNull),
  summary: z
    .string()
    .trim()
    .max(300, "소개는 300자까지 입력할 수 있습니다.")
    .transform(blankToNull),
  is_featured: z
    .string()
    .optional()
    .transform((v) => v === "on"),
  is_published: z
    .string()
    .optional()
    .transform((v) => v === "on"),
  sort_order: z
    .string()
    .trim()
    .transform((v) => (v === "" ? 0 : Number(v)))
    .pipe(
      z
        .number("순서는 정수로 입력해 주세요.")
        .int("순서는 정수로 입력해 주세요.")
        .min(0, "순서는 0 이상이어야 합니다.")
        .max(9999, "순서는 9999 이하여야 합니다."),
    ),
})
  .superRefine((v, ctx) => {
    if (v.status === "completed" && v.started_on && v.completed_on && v.started_on > v.completed_on) {
      ctx.addIssue({ code: "custom", path: ["completed_on"], message: "준공일은 착공일 이후여야 합니다." });
    }
  })
  .transform((v) => (v.status === "in_progress" ? { ...v, completed_on: null } : v));

export type WorkInput = z.infer<typeof workInputSchema>;

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
};

export function parseWorkForm(fd: FormData) {
  return workInputSchema.safeParse({
    title: str(fd, "title"),
    category_slug: str(fd, "category_slug"),
    region_code: str(fd, "region_code"),
    status: str(fd, "status") || undefined,
    started_on: str(fd, "started_on"),
    completed_on: str(fd, "completed_on"),
    scale: str(fd, "scale"),
    client_type: str(fd, "client_type"),
    summary: str(fd, "summary"),
    is_featured: fd.get("is_featured") === "on" ? "on" : undefined,
    is_published: fd.get("is_published") === "on" ? "on" : undefined,
    sort_order: str(fd, "sort_order"),
  });
}

const UPLOAD_MESSAGE = "10 MB 이하의 JPG · PNG · WebP 파일만 올릴 수 있습니다.";

export const uploadRequestSchema = z.object({
  size: z
    .number(UPLOAD_MESSAGE)
    .positive(UPLOAD_MESSAGE)
    .max(MAX_UPLOAD_BYTES, UPLOAD_MESSAGE),
  type: z.enum(ALLOWED_UPLOAD_TYPES, UPLOAD_MESSAGE),
});
