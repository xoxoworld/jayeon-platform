import { z } from "zod";
import { formatPhone } from "@/lib/contact/formatPhone";
import { CATEGORY_CODES } from "./constants";

/** Shared by the contact form and POST /api/inquiries. DB check constraints mirror these limits. */
export const inquiryInputSchema = z.object({
  name: z.string().trim().min(1, "성함을 입력해 주세요.").max(30, "성함은 30자까지 입력할 수 있습니다."),
  phone: z
    .string()
    .transform((v) => v.replace(/\D/g, ""))
    // 0 first, 9–11 digits: the same rule sitequote applies to forwarded inquiries.
    .refine((d) => /^0\d{8,10}$/.test(d), "연락처를 정확히 입력해 주세요.")
    .transform((d) => formatPhone(d)),
  category: z
    .union([z.enum(CATEGORY_CODES, "공사 분야를 다시 선택해 주세요."), z.literal(""), z.undefined(), z.null()])
    .transform((v) => (v ? v : null)),
  area: z
    .string()
    .trim()
    .max(50, "공사 지역은 50자까지 입력할 수 있습니다.")
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
  detail: z
    .string()
    .trim()
    .min(10, "공사 내용을 10자 이상 입력해 주세요.")
    .max(2000, "공사 내용은 2000자까지 입력할 수 있습니다."),
  agree: z.literal(true, "개인정보 수집 및 이용에 동의해 주세요."),
});

export type InquiryInput = z.output<typeof inquiryInputSchema>;

/** First message per field, for inline form errors and the 422 response. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [field, messages] of Object.entries(z.flattenError(error).fieldErrors)) {
    const first = (messages as string[] | undefined)?.[0];
    if (first) out[field] = first;
  }
  return out;
}
