import { z } from "zod";
import {
  FAQ_ANSWER_MAX,
  FAQ_QUESTION_MAX,
  STAT_KEYS,
  STAT_LABEL_MAX,
  STAT_SUFFIX_MAX,
  STAT_VALUE_MAX,
} from "./limits";

export type StatKey = (typeof STAT_KEYS)[number];
export type SiteStatInput = {
  key: StatKey;
  label: string;
  value: number;
  suffix: string;
};

export const faqInputSchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, "질문을 입력해 주세요.")
    .max(FAQ_QUESTION_MAX, "질문은 200자까지 입력할 수 있습니다."),
  answer: z
    .string()
    .trim()
    .min(1, "답변을 입력해 주세요.")
    .max(FAQ_ANSWER_MAX, "답변은 2000자까지 입력할 수 있습니다."),
  is_published: z
    .string()
    .optional()
    .transform((v) => v === "on"),
});

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
};

export function parseFaqForm(fd: FormData) {
  return faqInputSchema.safeParse({
    question: str(fd, "question"),
    answer: str(fd, "answer"),
    is_published: fd.get("is_published") === null ? undefined : "on",
  });
}

const VALUE_MESSAGE = "0 이상 1,000,000 이하의 정수를 입력해 주세요.";

const statSchema = z.object({
  label: z
    .string()
    .transform((v) => v.replace(/\r\n/g, "\n").trim())
    .pipe(
      z
        .string()
        .min(1, "라벨을 입력해 주세요.")
        .max(STAT_LABEL_MAX, "라벨은 30자까지 입력할 수 있습니다."),
    ),
  value: z
    .string()
    .trim()
    .regex(/^\d+$/, VALUE_MESSAGE)
    .transform(Number)
    .pipe(z.number().int(VALUE_MESSAGE).max(STAT_VALUE_MAX, VALUE_MESSAGE)),
  suffix: z
    .string()
    .trim()
    .max(STAT_SUFFIX_MAX, "접미사는 10자까지 입력할 수 있습니다."),
});

const statsSchema = z
  .object({
    career: statSchema,
    projects: statSchema,
    fields: statSchema,
    rehire: statSchema,
  })
  .transform((o): SiteStatInput[] =>
    STAT_KEYS.map((key) => ({ key, ...o[key] })),
  );

export function parseSiteStatsForm(fd: FormData) {
  const raw: Record<string, unknown> = {};
  for (const key of STAT_KEYS) {
    raw[key] = {
      label: str(fd, `${key}.label`),
      value: str(fd, `${key}.value`),
      suffix: str(fd, `${key}.suffix`),
    };
  }
  return statsSchema.safeParse(raw);
}
