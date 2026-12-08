"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { adminVisitMessage, getVisitAdmin } from "@/lib/admin/visits";

export type VisitActionResult = { ok: true } | { ok: false; message: string };

const NOT_CONFIGURED = "방문 예약 API가 설정되지 않았습니다.";

/** Cancels a visit booking through the API as the signed-in admin; the API decides what this role may cancel. */
export async function cancelVisit(id: number): Promise<VisitActionResult> {
  if (!Number.isInteger(id) || id <= 0) return { ok: false, message: "없는 예약입니다." };
  try {
    const api = await getVisitAdmin();
    if (!api) return { ok: false, message: NOT_CONFIGURED };
    await api.cancelBooking(id);
  } catch (err) {
    unstable_rethrow(err);
    return { ok: false, message: adminVisitMessage(err).text };
  }
  revalidatePath("/admin/visits");
  return { ok: true };
}
