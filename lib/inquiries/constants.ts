export const INQUIRY_CATEGORIES = [
  { code: "steel", label: "철골 · 판넬 공사" },
  { code: "residence", label: "주거 인테리어" },
  { code: "commercial", label: "상업공간 리모델링" },
  { code: "civil", label: "토목 · 철거 공사" },
  { code: "floor", label: "방수 · 바닥 공사" },
  { code: "etc", label: "기타" },
] as const;
export type CategoryCode = (typeof INQUIRY_CATEGORIES)[number]["code"];
export const CATEGORY_CODES = INQUIRY_CATEGORIES.map((c) => c.code) as [CategoryCode, ...CategoryCode[]];

export const INQUIRY_STATUSES = [
  { code: "new", label: "접수" },
  { code: "consulting", label: "상담 중" },
  { code: "contracted", label: "계약" },
  { code: "closed", label: "종료" },
] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number]["code"];
export const STATUS_CODES = INQUIRY_STATUSES.map((s) => s.code) as [InquiryStatus, ...InquiryStatus[]];

export function categoryLabel(code: string | null): string {
  return INQUIRY_CATEGORIES.find((c) => c.code === code)?.label ?? "-";
}

export function statusLabel(code: string): string {
  return INQUIRY_STATUSES.find((s) => s.code === code)?.label ?? code;
}
