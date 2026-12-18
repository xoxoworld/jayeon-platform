"use client";

import { useRef, useState, type FormEvent } from "react";
import { SITE } from "@/lib/site";
import { formatPhone } from "@/lib/contact/formatPhone";
import { INQUIRY_CATEGORIES } from "@/lib/inquiries/constants";

type Status = "idle" | "submitting" | "success" | "error";
type FieldName = "name" | "phone" | "category" | "area" | "detail" | "agree";

const SUCCESS_MESSAGE = "문의가 접수되었습니다. 확인 후 연락드리겠습니다.";
const NETWORK_MESSAGE = "네트워크 오류입니다. 잠시 후 다시 시도해 주세요.";

/**
 * Inquiry form. Posts JSON to the public Route Handler POST /api/inquiries,
 * which validates (same zod schema), rate-limits and stores the inquiry.
 */
export function ContactForm() {
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  // A ref, not state: two submits in the same tick must not both pass the guard.
  const inFlight = useRef(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    const form = e.currentTarget;
    const data = new FormData(form);
    setStatus("submitting");
    setMessage("");
    setErrors({});
    try {
      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: data.get("name") ?? "",
          phone: data.get("phone") ?? "",
          category: data.get("category") ?? "",
          area: data.get("area") ?? "",
          detail: data.get("detail") ?? "",
          agree: data.get("agree") === "on",
          botcheck: data.get("botcheck") === "on",
        }),
      });
      if (res.status === 201) {
        form.reset();
        setStatus("success");
        setMessage(SUCCESS_MESSAGE);
        return;
      }
      const body = (await res.json().catch(() => null)) as {
        error?: { message?: string; fields?: Partial<Record<FieldName, string>> };
      } | null;
      if (res.status === 422 && body?.error?.fields) {
        setErrors(body.error.fields);
        setStatus("idle");
        return;
      }
      setStatus("error");
      setMessage(body?.error?.message ?? NETWORK_MESSAGE);
    } catch {
      setStatus("error");
      setMessage(NETWORK_MESSAGE);
    } finally {
      inFlight.current = false;
    }
  }

  const describe = (field: FieldName) =>
    errors[field] ? { "aria-invalid": true, "aria-describedby": `${field}-error` } : {};
  const fieldError = (field: FieldName) =>
    errors[field] ? (
      <p className="form-error" id={`${field}-error`}>
        {errors[field]}
      </p>
    ) : null;
  const submitting = status === "submitting";

  return (
    <form className="contact__form" id="contactForm" data-reveal noValidate onSubmit={onSubmit}>
      <p className="form-demo" role="note">
        {SITE.demoNotice}
      </p>
      {status === "error" && (
        <p className="form-result is-error" role="alert">
          {message}
        </p>
      )}
      {status === "success" && (
        <p className="form-result" role="status">
          {message}
        </p>
      )}
      <div className="form-row">
        <label htmlFor="fName">
          성함 <i>*</i>
        </label>
        <input type="text" id="fName" name="name" placeholder="성함을 입력해 주세요" required {...describe("name")} />
        {fieldError("name")}
      </div>
      <div className="form-row">
        <label htmlFor="fPhone">
          연락처 <i>*</i>
        </label>
        <input
          type="tel"
          id="fPhone"
          name="phone"
          placeholder="010-0000-0000"
          inputMode="numeric"
          required
          onInput={(e) => {
            e.currentTarget.value = formatPhone(e.currentTarget.value);
          }}
          {...describe("phone")}
        />
        {fieldError("phone")}
      </div>
      <div className="form-row">
        <label htmlFor="fType">공사 분야</label>
        <select id="fType" name="category" defaultValue="" {...describe("category")}>
          <option value="">선택해 주세요</option>
          {INQUIRY_CATEGORIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.label}
            </option>
          ))}
        </select>
        {fieldError("category")}
      </div>
      <div className="form-row">
        <label htmlFor="fArea">공사 지역</label>
        <input type="text" id="fArea" name="area" placeholder="예) 데모시 포트폴리오동" {...describe("area")} />
        {fieldError("area")}
      </div>
      <div className="form-row form-row--full">
        <label htmlFor="fDetail">
          공사 내용 <i>*</i>
        </label>
        <textarea
          id="fDetail"
          name="detail"
          rows={7}
          placeholder="공사 내용, 면적, 희망 일정 등을 적어 주시면 상담이 빨라집니다."
          required
          {...describe("detail")}
        ></textarea>
        {fieldError("detail")}
      </div>
      <div className="form-row form-row--full form-agree">
        <input type="checkbox" id="fAgree" name="agree" required {...describe("agree")} />
        <label htmlFor="fAgree">개인정보 수집 및 이용에 동의합니다. (상담 목적, 상담 완료 후 파기) 문의 내용은 견적 관리 데모(sitequote)로 함께 전달되며, 이름 · 전화번호는 일부를 가려 저장됩니다.</label>
        {fieldError("agree")}
      </div>

      {/* Spam-bot trap: must stay hidden */}
      <input type="checkbox" name="botcheck" className="form-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" />

      <p className="form-notice">* 접수된 문의는 담당자 확인 후 남겨주신 연락처로 회신드립니다.</p>
      <div className="form-submit">
        <button type="submit" className="btn btn--primary btn--arrow" disabled={submitting} aria-busy={submitting}>
          문의하기
        </button>
      </div>
    </form>
  );
}
