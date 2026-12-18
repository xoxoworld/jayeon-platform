import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { getInquiry } from "@/lib/admin/inquiries";
import { formatKst } from "@/lib/admin/format";
import { forwardLabel } from "@/lib/admin/forward";
import { categoryLabel, statusLabel } from "@/lib/inquiries/constants";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { InquiryControls, NoteForm } from "@/components/admin/InquiryControls";
import { addNote, assign, changeStatus, deleteInquiry } from "./actions";

export const metadata: Metadata = { title: "문의 상세" };

export default async function InquiryDetailPage(props: PageProps<"/admin/inquiries/[id]">) {
  const { supabase } = await requireAdmin();
  const { id } = await props.params;
  const detail = await getInquiry(supabase, id);
  if (!detail) notFound();
  const { inquiry, notes, admins } = detail;
  const forwarded = forwardLabel(inquiry);

  return (
    <>
      <p className="admin-back">
        <Link href="/admin/inquiries">← 문의 목록</Link>
      </p>
      <h1 className="admin-title">
        {inquiry.name} <StatusBadge status={inquiry.status} />
      </h1>

      <div className="admin-detail">
        <section className="admin-panel" aria-labelledby="inquiry-title">
          <h2 id="inquiry-title" className="admin-panel__title">
            문의 내용
          </h2>
          <dl className="admin-dl">
            <dt>접수일</dt>
            <dd>{formatKst(inquiry.created_at)}</dd>
            <dt>연락처</dt>
            <dd>{inquiry.phone}</dd>
            <dt>공사 분야</dt>
            <dd>{categoryLabel(inquiry.category)}</dd>
            <dt>공사 지역</dt>
            <dd>{inquiry.area ?? "-"}</dd>
            <dt>담당자</dt>
            <dd>{inquiry.assignee?.name ?? "미지정"}</dd>
            {forwarded && (
              <>
                <dt>sitequote</dt>
                <dd>{forwarded}</dd>
              </>
            )}
          </dl>
          <p className="admin-detail__body">{inquiry.detail}</p>
        </section>

        <section className="admin-panel" aria-labelledby="manage-title">
          <h2 id="manage-title" className="admin-panel__title">
            관리
          </h2>
          <InquiryControls
            id={inquiry.id}
            status={inquiry.status}
            assigneeId={inquiry.assignee_id}
            admins={admins}
            actions={{ changeStatus, assign, addNote, deleteInquiry }}
          />
        </section>
      </div>

      <section className="admin-panel" aria-labelledby="timeline-title">
        <h2 id="timeline-title" className="admin-panel__title">
          메모 · 이력
        </h2>
        <NoteForm id={inquiry.id} addNote={addNote} />
        {notes.length ? (
          <ol className="admin-timeline">
            {notes.map((n) => (
              <li key={n.id} className={`admin-timeline__item admin-timeline__item--${n.kind}`}>
                <p className="admin-timeline__body">
                  {n.kind === "status"
                    ? `상태 변경: ${statusLabel(n.from_status ?? "")} → ${statusLabel(n.to_status ?? "")}`
                    : n.body}
                </p>
                <p className="admin-timeline__meta">
                  {n.author?.name ?? "시스템"} · {formatKst(n.created_at)}
                </p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="admin-empty">아직 메모가 없습니다.</p>
        )}
      </section>
    </>
  );
}
