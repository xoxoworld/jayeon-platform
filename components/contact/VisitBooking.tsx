"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { SITE } from "@/lib/site";
import { telHref } from "@/components/layout/nav";
import { formatPhone } from "@/lib/contact/formatPhone";
import { createBooking, fetchSlots } from "@/lib/visit/api";
import { describeError } from "@/lib/visit/errors";
import { nextIdempotencyKey, type KeyState } from "@/lib/visit/idempotency";
import { formatConfirmedAt, groupSlotsByKstDate } from "@/lib/visit/slots";
import type { BookingInput, DayGroup } from "@/lib/visit/types";

const DEMO_NOTICE = "포트폴리오 데모입니다. 입력하신 정보는 매일 새벽 4시에 삭제됩니다.";
const WAKING_AFTER_MS = 3_000;
// A sleeping free Render instance takes about a minute to wake.
const GIVE_UP_AFTER_MS = 75_000;
const PHONE = /^0\d{1,2}-?\d{3,4}-?\d{4}$/;

type Field = "customerName" | "phone" | "address" | "memo" | "agree";
type Phase = "loading" | "waking" | "ready" | "failed";
type Done = { id: number; startsAt: string };

function validate(v: { customerName: string; phone: string; address: string; memo: string; agree: boolean }) {
  const e: Partial<Record<Field, string>> = {};
  if (!v.customerName.trim()) e.customerName = "성함을 입력해 주세요.";
  else if (v.customerName.trim().length > 50) e.customerName = "성함은 50자 이내로 입력해 주세요.";
  if (!PHONE.test(v.phone.trim())) e.phone = "연락처 형식이 올바르지 않습니다. 예) 010-1234-5678";
  if (!v.address.trim()) e.address = "현장 주소를 입력해 주세요.";
  else if (v.address.trim().length > 200) e.address = "현장 주소는 200자 이내로 입력해 주세요.";
  if (v.memo.trim().length > 1000) e.memo = "요청 사항은 1000자 이내로 입력해 주세요.";
  if (!v.agree) e.agree = "개인정보 수집 · 이용에 동의해 주세요.";
  return e;
}

function PhoneFallback({ children }: { children: React.ReactNode }) {
  return (
    <div className="visit__fallback">
      <p>{children}</p>
      <a href={telHref(SITE.phone)} className="contact__tel">
        <span>전화 상담</span>
        {SITE.phone}
      </a>
    </div>
  );
}

/**
 * Visit booking against visit-booking-api, called straight from the browser (CORS).
 * Handles the free server's cold start, a slot taken meanwhile, and retries
 * without double bookings (same content → same Idempotency-Key).
 */
function VisitBookingInner({ apiUrl }: { apiUrl?: string }) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [days, setDays] = useState<DayGroup[]>([]);
  const [date, setDate] = useState<string | null>(null);
  const [slotId, setSlotId] = useState<number | null>(null);
  const [form, setForm] = useState({ customerName: "", phone: "", address: "", memo: "", agree: false });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const inFlight = useRef(false);
  const lastKey = useRef<KeyState | null>(null);

  const loadSlots = useCallback(async () => {
    if (!apiUrl) return;
    setPhase("loading");
    const controller = new AbortController();
    const waking = setTimeout(() => setPhase("waking"), WAKING_AFTER_MS);
    const giveUp = setTimeout(() => controller.abort(new DOMException("timed out", "TimeoutError")), GIVE_UP_AFTER_MS);
    try {
      const grouped = groupSlotsByKstDate(await fetchSlots(apiUrl, { signal: controller.signal, timeoutMs: 0 }));
      setDays(grouped);
      setDate((current) => (current && grouped.some((d) => d.date === current && d.hasAvailable) ? current : (grouped.find((d) => d.hasAvailable)?.date ?? null)));
      setPhase("ready");
    } catch {
      setPhase("failed");
    } finally {
      clearTimeout(waking);
      clearTimeout(giveUp);
    }
  }, [apiUrl]);

  useEffect(() => {
    // Loading on mount is the point of this effect: it also wakes a sleeping server early.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadSlots();
  }, [loadSlots]);

  if (!apiUrl) {
    return (
      <div className="contact__form">
        <PhoneFallback>온라인 방문 예약을 준비 중입니다. 전화로 방문 일정을 잡아 드립니다.</PhoneFallback>
      </div>
    );
  }

  const day = days.find((d) => d.date === date);
  const selected = day?.slots.find((s) => s.id === slotId);
  const set = (field: keyof typeof form, value: string | boolean) => setForm((f) => ({ ...f, [field]: value }));

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (inFlight.current || !apiUrl) return;
    if (!selected) {
      setMessage("방문 날짜와 시간을 선택해 주세요.");
      return;
    }
    const fieldErrors = validate(form);
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length) {
      setMessage("");
      return;
    }
    const input: BookingInput = {
      slotId: selected.id,
      customerName: form.customerName.trim(),
      phone: form.phone.trim(),
      address: form.address.trim(),
      ...(form.memo.trim() ? { memo: form.memo.trim() } : {}),
    };
    lastKey.current = nextIdempotencyKey(lastKey.current, JSON.stringify(input));
    inFlight.current = true;
    setSubmitting(true);
    setMessage("");
    try {
      const booking = await createBooking(apiUrl, input, lastKey.current.key);
      setDone({ id: booking.id, startsAt: selected.startsAt });
    } catch (err) {
      const view = describeError(err);
      setMessage(view.message);
      setErrors((prev) => ({ ...prev, ...view.fieldErrors }));
      if (view.refreshSlots) {
        setSlotId(null);
        void loadSlots();
      }
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="contact__form">
        <div className="visit__done" role="status">
          <p className="visit__done-tit">{formatConfirmedAt(done.startsAt)} 방문 예약이 확정되었습니다.</p>
          <p>예약번호 #{done.id}</p>
          <p className="form-notice">* 방문 전 담당자가 남겨주신 연락처로 확인 전화를 드립니다.</p>
        </div>
      </div>
    );
  }

  const describe = (f: Field) => (errors[f] ? { "aria-invalid": true, "aria-describedby": `visit-${f}-error` } : {});
  const fieldError = (f: Field) =>
    errors[f] ? (
      <p className="form-error" id={`visit-${f}-error`}>
        {errors[f]}
      </p>
    ) : null;

  return (
    <form className="contact__form" noValidate onSubmit={onSubmit}>
      <p className="form-demo" role="note">
        {DEMO_NOTICE}
      </p>

      {(phase === "loading" || phase === "waking") && (
        <p className="visit__status" role="status" aria-live="polite">
          {phase === "waking" ? "예약 서버를 준비하고 있어요 (최대 1분)" : "예약 가능한 시간을 불러오는 중입니다…"}
        </p>
      )}

      {phase === "failed" && (
        <div className="visit__status" role="alert">
          <p>예약 가능한 시간을 불러오지 못했습니다.</p>
          <button type="button" className="btn btn--line" onClick={() => void loadSlots()}>
            다시 시도
          </button>
          <PhoneFallback>급하시면 전화로 문의해 주세요.</PhoneFallback>
        </div>
      )}

      {phase === "ready" && !days.some((d) => d.hasAvailable) && (
        <PhoneFallback>현재 예약 가능한 시간이 없습니다. 전화로 방문 일정을 잡아 드립니다.</PhoneFallback>
      )}

      {phase === "ready" && days.some((d) => d.hasAvailable) && (
        <>
          {message && (
            <p className="form-result is-error" role="alert">
              {message}
            </p>
          )}
          <fieldset className="form-row form-row--full visit__pick">
            <legend>
              방문 날짜 <i>*</i>
            </legend>
            <div className="visit__days">
              {days.map((d) => (
                <button
                  key={d.date}
                  type="button"
                  className="visit__chip"
                  disabled={!d.hasAvailable}
                  aria-pressed={d.date === date}
                  onClick={() => {
                    setDate(d.date);
                    setSlotId(null);
                    setMessage(""); // a new choice answers the previous error
                  }}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </fieldset>
          {day && (
            <fieldset className="form-row form-row--full visit__pick">
              <legend>
                방문 시간 <i>*</i>
              </legend>
              <div className="visit__times">
                {day.slots.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className="visit__chip"
                    disabled={!s.available}
                    aria-pressed={s.id === slotId}
                    onClick={() => {
                      setSlotId(s.id);
                      setMessage("");
                    }}
                  >
                    {s.time}
                    {!s.available && <span className="visit__closed"> 마감</span>}
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          <div className="form-row">
            <label htmlFor="vName">
              성함 <i>*</i>
            </label>
            <input id="vName" type="text" placeholder="성함을 입력해 주세요" value={form.customerName} onChange={(e) => set("customerName", e.target.value)} {...describe("customerName")} />
            {fieldError("customerName")}
          </div>
          <div className="form-row">
            <label htmlFor="vPhone">
              연락처 <i>*</i>
            </label>
            <input id="vPhone" type="tel" inputMode="numeric" placeholder="010-0000-0000" value={form.phone} onChange={(e) => set("phone", formatPhone(e.target.value))} {...describe("phone")} />
            {fieldError("phone")}
          </div>
          <div className="form-row form-row--full">
            <label htmlFor="vAddress">
              현장 주소 <i>*</i>
            </label>
            <input id="vAddress" type="text" placeholder="예) 데모시 포트폴리오동 1" value={form.address} onChange={(e) => set("address", e.target.value)} {...describe("address")} />
            {fieldError("address")}
          </div>
          <div className="form-row form-row--full">
            <label htmlFor="vMemo">요청 사항 (선택)</label>
            <textarea id="vMemo" rows={4} placeholder="현장 상황, 확인이 필요한 부분 등을 적어 주세요." value={form.memo} onChange={(e) => set("memo", e.target.value)} {...describe("memo")} />
            {fieldError("memo")}
          </div>
          <div className="form-row form-row--full form-agree">
            <input id="vAgree" type="checkbox" checked={form.agree} onChange={(e) => set("agree", e.target.checked)} {...describe("agree")} />
            <label htmlFor="vAgree">개인정보 수집 및 이용에 동의합니다. (방문 상담 목적, 데모 데이터는 매일 삭제)</label>
            {fieldError("agree")}
          </div>
          <div className="form-submit">
            <button type="submit" className="btn btn--primary btn--arrow" disabled={submitting} aria-busy={submitting}>
              방문 예약하기
            </button>
          </div>
        </>
      )}
    </form>
  );
}

/**
 * One [data-reveal] wrapper that stays mounted: MotionProvider scans for
 * [data-reveal] only on route change, so a confirmation mounted later as its
 * own [data-reveal] element would stay invisible.
 */
export function VisitBooking({ apiUrl }: { apiUrl?: string }) {
  return (
    <div className="visit" data-reveal>
      <VisitBookingInner apiUrl={apiUrl} />
    </div>
  );
}
