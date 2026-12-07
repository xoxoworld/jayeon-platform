import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/admin/LoginForm";

export const metadata: Metadata = { title: "로그인" };

const NOTICES: Record<string, string> = { no_profile: "관리자 권한이 없는 계정입니다." };

async function LoginPanel({ searchParams }: { searchParams: PageProps<"/admin/login">["searchParams"] }) {
  const { error } = await searchParams;
  return <LoginForm notice={typeof error === "string" ? NOTICES[error] : undefined} />;
}

export default function LoginPage(props: PageProps<"/admin/login">) {
  return (
    <main className="admin-login">
      <h1 className="admin-login__title">자연건축 관리자</h1>
      <Suspense fallback={null}>
        <LoginPanel searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
