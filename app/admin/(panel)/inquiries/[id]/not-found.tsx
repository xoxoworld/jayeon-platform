import Link from "next/link";

export default function InquiryNotFound() {
  return (
    <>
      <h1 className="admin-title">문의를 찾을 수 없습니다</h1>
      <p className="admin-empty">
        삭제되었거나 볼 수 없는 문의입니다. <Link href="/admin/inquiries">문의 목록으로</Link>
      </p>
    </>
  );
}
