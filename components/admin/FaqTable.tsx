"use client";

import { Fragment, useState, useTransition } from "react";
import { createFaq, deleteFaq, moveFaq, updateFaq } from "@/app/admin/(panel)/faqs/actions";
import type { AdminFaq } from "@/lib/admin/content";
import { FaqForm } from "./FaqForm";

/** Two clicks to delete (no browser confirm dialog): [삭제] arms it, [정말 삭제] sends it. */
function DeleteFaqButton({ id, onError }: { id: number; onError: (message: string | null) => void }) {
  const [armed, setArmed] = useState(false);
  const [pending, startTransition] = useTransition();

  function onClick() {
    if (!armed) {
      setArmed(true);
      return;
    }
    onError(null);
    startTransition(async () => {
      const result = await deleteFaq(id, new FormData());
      setArmed(false);
      onError(result && !result.ok ? result.message : null);
    });
  }

  return (
    <button
      type="button"
      className={armed ? "admin-btn admin-btn--danger" : "admin-btn"}
      onClick={onClick}
      onBlur={() => !pending && setArmed(false)}
      disabled={pending}
    >
      {pending ? "삭제 중…" : armed ? "정말 삭제" : "삭제"}
    </button>
  );
}

export function FaqTable({ faqs }: { faqs: AdminFaq[] }) {
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function move(id: number, direction: "up" | "down") {
    setError(null);
    startTransition(async () => {
      const result = await moveFaq(id, direction, new FormData());
      setError(result && !result.ok ? result.message : null);
    });
  }

  return (
    <>
      <p className="admin-back">
        <button type="button" className="admin-btn admin-btn--primary" onClick={() => {
            setError(null);
            setAdding((a) => !a);
          }}>
          + FAQ 추가
        </button>
      </p>
      {adding && <FaqForm action={createFaq} onDone={() => {
          setError(null);
          setAdding(false);
        }} onCancel={() => setAdding(false)} />}
      {error && (
        <p className="admin-alert" role="alert">
          {error}
        </p>
      )}
      {faqs.length ? (
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">순서</th>
              <th scope="col">질문</th>
              <th scope="col">공개</th>
              <th scope="col">
                <span className="sr-only">관리</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {faqs.map((f, i) => (
              <Fragment key={f.id}>
                <tr>
                  <td>
                    <button
                      type="button"
                      className="admin-btn"
                      aria-label="위로"
                      disabled={i === 0 || pending}
                      onClick={() => move(f.id, "up")}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="admin-btn"
                      aria-label="아래로"
                      disabled={i === faqs.length - 1 || pending}
                      onClick={() => move(f.id, "down")}
                    >
                      ↓
                    </button>
                  </td>
                  <td>{f.question}</td>
                  <td>{f.is_published ? "●" : "○"}</td>
                  <td>
                    <button
                      type="button"
                      className="admin-btn"
                      onClick={() => {
                        setError(null);
                        setEditingId(editingId === f.id ? null : f.id);
                      }}
                    >
                      수정
                    </button>{" "}
                    <DeleteFaqButton id={f.id} onError={setError} />
                  </td>
                </tr>
                {editingId === f.id && (
                  <tr>
                    <td colSpan={4}>
                      <FaqForm
                        faq={f}
                        action={updateFaq.bind(null, f.id)}
                        onDone={() => {
                          setError(null);
                          setEditingId(null);
                        }}
                        onCancel={() => setEditingId(null)}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="admin-empty">등록된 FAQ가 없습니다.</p>
      )}
    </>
  );
}
