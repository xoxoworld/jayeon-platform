/** Contract of visit-booking-api (https://github.com/xoxoworld/visit-booking-api). */
export type Slot = { id: number; startsAt: string; endsAt: string; available: boolean };

export type DayGroup = {
  /** KST date, e.g. "2026-12-10" */
  date: string;
  /** e.g. "12/10 (목)" */
  label: string;
  slots: (Slot & { time: string })[];
  hasAvailable: boolean;
};

export type BookingInput = { slotId: number; customerName: string; phone: string; address: string; memo?: string };

export type Booking = BookingInput & {
  id: number;
  status: "confirmed" | "cancelled";
  createdAt: string;
  cancelledAt: string | null;
};
