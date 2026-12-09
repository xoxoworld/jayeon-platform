"use client";

import { useActionState, useState } from "react";
import type { ContentFormState } from "@/app/admin/(panel)/faqs/actions";
import type { AdminFaq } from "@/lib/admin/content";
import { FAQ_ANSWER_MAX, FAQ_QUESTION_MAX } from "@/lib/content/limits";

type Props = {
  faq?: AdminFaq;
  action: (prev: ContentFormState, formData: FormData) => Promise<ContentFormState>;
  /** Called after a successful save so the list can fold the form away. */
  onDone?: () => void;
  onCancel?: () => void;
};

export function FaqForm({ faq, action, onDone, onCancel }: Props) {
  // Controlled: React 19 resets uncontrolled fields after every form action, errors included.
  const [v, setV] = useState({
    question: faq?.question ?? "",
    answer: faq?.answer ?? "",
    is_published: faq?.is_published ?? true,
  });
  const [state, formAction, pending] = useActionState<ContentFormState, FormData>(async (prev, fd) => {
    const result = await action(prev, fd);
    if (result?.ok) onDone?.();
    return result;
  }, null);
  const fields = state && !state.ok ? (state.fields ?? {}) : {};
  const err = (name: string) =>
    fields[name] ? (
      <span className="admin-field__error" role="alert">
        {fields[name]}
      </span>
    ) : null;

  return (
    <form action={formAction} className="admin-work-form">
      <label className="admin-field">
        <span>질문</span>
        <input
          name="question"
          value={v.question}
          maxLength={FAQ_QUESTION_MAX}
          onChange={(e) => setV((p) => ({ ...p, question: e.target.value }))}
        />
        {err("question")}
      </label>
      <label className="admin-field">
        <span>답변</span>
        <textarea
          name="answer"
          rows={5}
          value={v.answer}
          maxLength={FAQ_ANSWER_MAX}
          onChange={(e) => setV((p) => ({ ...p, answer: e.target.value }))}
        />
        {err("answer")}
      </label>
      <label className="admin-field admin-field--check">
        <input
          type="checkbox"
          name="is_published"
          checked={v.is_published}
          onChange={(e) => setV((p) => ({ ...p, is_published: e.target.checked }))}
        />
        <span>공개</span>
      </label>
      <div className="admin-controls__row">
        <button type="submit" className="admin-btn admin-btn--primary" disabled={pending}>
          저장
        </button>
        {onCancel && (
          <button type="button" className="admin-btn" onClick={onCancel}>
            취소
          </button>
        )}
      </div>
      {state && !state.ok && (
        <p className="admin-alert" role="alert">
          {state.message}
        </p>
      )}
    </form>
  );
}
