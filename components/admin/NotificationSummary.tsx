import { summaryText, type NotificationSummary as Summary } from "@/lib/admin/notifications";

export function NotificationSummary({ summary }: { summary: Summary }) {
  return (
    <p className="admin-note" role="status">
      {summaryText(summary)}
    </p>
  );
}
