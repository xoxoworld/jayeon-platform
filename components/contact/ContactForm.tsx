"use client";

import { SITE } from "@/lib/site";
import { telHref } from "@/components/layout/nav";
import { formatPhone } from "@/lib/contact/formatPhone";

export const WORK_TYPES = [
  "철골 · 판넬 공사",
  "주거 인테리어",
  "상업공간 리모델링",
  "토목 · 철거 공사",
  "방수 · 바닥 공사",
  "기타",
] as const;

/**
 * Inquiry form. Stage 1 renders it with `disabled` (submit off, notice shown);
 * stage 2 passes disabled={false} and wires a Server Action submit handler.
 */
export function ContactForm({ disabled }: { disabled: boolean }) {
  return (
    <form className="contact__form" id="contactForm" data-reveal noValidate onSubmit={(e) => e.preventDefault()}>
      <p className="form-demo" role="note">
        {SITE.demoNotice}
      </p>
      <div className="form-row">
        <label htmlFor="fName">
          성함 <i>*</i>
        </label>
        <input type="text" id="fName" name="name" placeholder="성함을 입력해 주세요" required />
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
        />
      </div>
      <div className="form-row">
        <label htmlFor="fType">공사 분야</label>
        <select id="fType" name="type" defaultValue="">
          <option value="">선택해 주세요</option>
          {WORK_TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>
      <div className="form-row">
        <label htmlFor="fArea">공사 지역</label>
        <input type="text" id="fArea" name="area" placeholder="예) 데모시 포트폴리오동" />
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
        ></textarea>
      </div>
      <div className="form-row form-row--full form-agree">
        <input type="checkbox" id="fAgree" name="agree" required />
        <label htmlFor="fAgree">개인정보 수집 및 이용에 동의합니다. (상담 목적, 상담 완료 후 파기)</label>
      </div>

      {/* Spam-bot trap: must stay hidden */}
      <input type="checkbox" name="botcheck" className="form-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" />

      <p className="form-notice">* 접수된 문의는 담당자 확인 후 남겨주신 연락처로 회신드립니다.</p>
      <div className="form-submit">
        <button type="submit" className="btn btn--primary btn--arrow" disabled={disabled}>
          문의하기
        </button>
        {disabled && (
          <p className="form-submit__note">
            온라인 접수 준비 중입니다. 전화 <a href={telHref(SITE.phone)}>{SITE.phone}</a>로 문의해 주세요.
          </p>
        )}
      </div>
    </form>
  );
}
