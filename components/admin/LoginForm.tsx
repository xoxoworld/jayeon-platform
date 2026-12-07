"use client";

import { useActionState } from "react";
import { signIn, type SignInState } from "@/app/admin/login/actions";

const DEMO_EMAIL = process.env.NEXT_PUBLIC_DEMO_EMAIL ?? "";
const DEMO_PASSWORD = process.env.NEXT_PUBLIC_DEMO_PASSWORD ?? "";

export function LoginForm({ notice }: { notice?: string }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(signIn, {});
  const error = state.error ?? notice;
  return (
    <form action={action} className="admin-login__form">
      {DEMO_EMAIL && <p className="admin-login__hint">면접관용 데모 계정이 입력되어 있습니다. 로그인을 눌러 주세요.</p>}
      {error && (
        <p className="admin-alert" role="alert">
          {error}
        </p>
      )}
      <label htmlFor="email">이메일</label>
      <input id="email" name="email" type="email" autoComplete="username" defaultValue={DEMO_EMAIL} required />
      <label htmlFor="password">비밀번호</label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="current-password"
        defaultValue={DEMO_PASSWORD}
        required
      />
      <button type="submit" className="admin-btn admin-btn--primary" disabled={pending}>
        로그인
      </button>
    </form>
  );
}
