import { VisitApiError } from "./api";
import type { BookingInput } from "./types";

type Field = keyof BookingInput;
export type ErrorView = { message: string; refreshSlots: boolean; fieldErrors: Partial<Record<Field, string>> };

const FIELDS: Field[] = ["slotId", "customerName", "phone", "address", "memo"];

/** What the visitor sees for a failed booking, and whether the slot list must be reloaded. */
export function describeError(e: unknown): ErrorView {
  const view = (message: string, refreshSlots = false, fieldErrors: ErrorView["fieldErrors"] = {}) => ({ message, refreshSlots, fieldErrors });
  if (!(e instanceof VisitApiError)) return view("예약을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  switch (e.code) {
    case "SLOT_TAKEN":
      return view("방금 다른 분이 예약한 시간입니다. 다른 시간을 선택해 주세요.", true);
    case "SLOT_NOT_FOUND":
    case "SLOT_IN_PAST":
      return view("선택하신 시간은 더 이상 예약할 수 없습니다. 다른 시간을 선택해 주세요.", true);
    case "VALIDATION_FAILED": {
      const fieldErrors: ErrorView["fieldErrors"] = {};
      for (const { path, message } of e.details ?? []) {
        const f = FIELDS.find((name) => name === path);
        if (f && !fieldErrors[f]) fieldErrors[f] = message; // first issue per field
      }
      return view("입력 내용을 확인해 주세요.", false, fieldErrors);
    }
    case "TOO_MANY_REQUESTS":
      return view(`요청이 너무 많습니다. ${e.retryAfter ?? 60}초 후 다시 시도해 주세요.`);
    case "NETWORK":
    case "TIMEOUT":
      return view("네트워크 오류로 예약하지 못했습니다. 입력하신 내용은 그대로이니 다시 시도해 주세요.");
    default:
      return view("예약을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  }
}
