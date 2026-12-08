"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { adminVisitMessage, getVisitAdmin } from "@/lib/admin/visits";
import { SLOT_MINUTES, slotDateWindow, toSlotInput } from "@/lib/admin/slotInput";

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

/** `values` echoes the submitted fields on failure so the form keeps what was typed. */
export type AddSlotState = { ok: boolean; message: string; values?: { date: string; time: string; minutes: string } } | null;

const addSlotSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  minutes: z.coerce.number().refine((m) => (SLOT_MINUTES as readonly number[]).includes(m)),
});

/** Adds one slot (KST date + start time + length) through the API as the signed-in admin. */
export async function addSlot(_prev: AddSlotState, formData: FormData): Promise<NonNullable<AddSlotState>> {
  const str = (name: string) => (typeof formData.get(name) === "string" ? (formData.get(name) as string) : "");
  const values = { date: str("date"), time: str("time"), minutes: str("minutes") };
  const fail = (message: string) => ({ ok: false, message, values });
  const parsed = addSlotSchema.safeParse({
    date: formData.get("date"),
    time: formData.get("time"),
    minutes: formData.get("minutes"),
  });
  if (!parsed.success) return fail("날짜, 시작 시각, 길이를 확인해 주세요.");
  const { min, max } = slotDateWindow(new Date());
  if (parsed.data.date < min || parsed.data.date > max) return fail("앞으로 14일 안의 날짜만 추가할 수 있습니다.");
  let created: number;
  try {
    const api = await getVisitAdmin();
    if (!api) return fail(NOT_CONFIGURED);
    const { date, time, minutes } = parsed.data;
    ({ created } = await api.addSlots([toSlotInput(date, time, minutes)]));
  } catch (err) {
    unstable_rethrow(err);
    return fail(adminVisitMessage(err).text);
  }
  revalidatePath("/admin/visits/slots");
  return created > 0
    ? { ok: true, message: `시간 ${created}개를 추가했습니다.` }
    : fail("이미 같은 시작 시각이 있습니다.");
}

/** Deletes an empty slot; the API enforces which slots this role may delete and refuses booked ones. */
export async function deleteSlot(id: number): Promise<VisitActionResult> {
  if (!Number.isInteger(id) || id <= 0) return { ok: false, message: "없는 시간입니다." };
  try {
    const api = await getVisitAdmin();
    if (!api) return { ok: false, message: NOT_CONFIGURED };
    await api.deleteSlot(id);
  } catch (err) {
    unstable_rethrow(err);
    return { ok: false, message: adminVisitMessage(err).text };
  }
  revalidatePath("/admin/visits/slots");
  return { ok: true };
}
