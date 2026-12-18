/** Delivery to sitequote as the admin screens say it; null for inquiries that are never sent (seed, older ones). */
export function forwardLabel(row: {
  forward_status: string | null;
  forward_attempts: number;
  forward_error: string | null;
}): string | null {
  switch (row.forward_status) {
    case "sent":
      return "전달됨";
    case "pending":
      return row.forward_attempts > 0 ? `대기 (${row.forward_attempts}회 시도)` : "대기";
    case "failed":
      return row.forward_error ? `실패 (${row.forward_error})` : "실패";
    default:
      return null;
  }
}
