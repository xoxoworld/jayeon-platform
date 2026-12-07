"use client";

import { useActionState, useRef } from "react";
import type { ActionResult } from "@/app/admin/(panel)/inquiries/[id]/actions";
import { INQUIRY_STATUSES } from "@/lib/inquiries/constants";

type Action = (id: string, formData: FormData) => Promise<ActionResult>;
type State = ActionResult | null;

function useBound(action: Action, id: string) {
  return useActionState<State, FormData>((_prev, fd) => action(id, fd), null);
}

function Result({ state, okText }: { state: State; okText?: string }) {
  if (!state) return null;
  if (state.ok) return okText ? <p className="admin-alert admin-alert--ok" role="status">{okText}</p> : null;
  return (
    <p className="admin-alert" role="alert">
      {state.message}
    </p>
  );
}

export function InquiryControls(props: {
  id: string;
  status: string;
  assigneeId: string | null;
  admins: { id: string; name: string }[];
  actions: { changeStatus: Action; assign: Action; addNote: Action; deleteInquiry: Action };
}) {
  const [statusState, statusAction, statusPending] = useBound(props.actions.changeStatus, props.id);
  const [assignState, assignAction, assignPending] = useBound(props.actions.assign, props.id);
  const [deleteState, deleteAction, deletePending] = useBound(props.actions.deleteInquiry, props.id);

  return (
    <div className="admin-controls">
      <form action={statusAction} className="admin-controls__row">
        <label htmlFor="status">상태</label>
        <select id="status" name="status" defaultValue={props.status} key={props.status}>
          {INQUIRY_STATUSES.map((s) => (
            <option key={s.code} value={s.code}>
              {s.label}
            </option>
          ))}
        </select>
        <button type="submit" className="admin-btn" disabled={statusPending}>
          상태 변경
        </button>
      </form>
      <Result state={statusState} okText="상태를 변경했습니다." />

      <form action={assignAction} className="admin-controls__row">
        <label htmlFor="assignee">담당자</label>
        <select id="assignee" name="assignee_id" defaultValue={props.assigneeId ?? ""} key={props.assigneeId ?? ""}>
          <option value="">미지정</option>
          {props.admins.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <button type="submit" className="admin-btn" disabled={assignPending}>
          지정
        </button>
      </form>
      <Result state={assignState} okText="담당자를 지정했습니다." />

      <form action={deleteAction} className="admin-controls__row admin-controls__row--end">
        <button type="submit" className="admin-btn admin-btn--danger" disabled={deletePending}>
          문의 삭제
        </button>
      </form>
      <Result state={deleteState} />
    </div>
  );
}

export function NoteForm({ id, addNote }: { id: string; addNote: Action }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<State, FormData>(async (_prev, fd) => {
    const result = await addNote(id, fd);
    if (result.ok) formRef.current?.reset();
    return result;
  }, null);
  return (
    <form ref={formRef} action={action} className="admin-note-form">
      <label htmlFor="note" className="sr-only">
        메모
      </label>
      <textarea id="note" name="body" rows={3} maxLength={1000} placeholder="상담 메모를 남겨 주세요" required />
      <button type="submit" className="admin-btn admin-btn--primary" disabled={pending}>
        메모 추가
      </button>
      <Result state={state} />
    </form>
  );
}
