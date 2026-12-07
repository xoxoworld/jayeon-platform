import { statusLabel } from "@/lib/inquiries/constants";

export function StatusBadge({ status }: { status: string }) {
  return <span className={`admin-status admin-status--${status}`}>{statusLabel(status)}</span>;
}
