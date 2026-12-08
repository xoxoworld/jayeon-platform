import { notificationLabel, type AdminNotification } from "@/lib/admin/notifications";

export function NotificationBadge({ notification }: { notification: AdminNotification | null }) {
  const { text, detail } = notificationLabel(notification);
  return (
    <>
      <span className={`admin-status admin-status--notify-${notification?.status ?? "none"}`}>{text}</span>
      {detail ? <span className="admin-table__sub">{detail}</span> : null}
    </>
  );
}
