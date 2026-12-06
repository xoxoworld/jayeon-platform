"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SITE } from "@/lib/site";
import { telHref } from "@/components/layout/nav";

type MapType = "naver" | "kakao";
type Coord = { lat: number; lng: number };
type Recenter = () => void;

const PLACE = SITE.name;
const STORE_KEY = "jy_map";
const COORD_KEY = "jy_map_coord";
const KEYS: Record<MapType, string | undefined> = {
  naver: process.env.NEXT_PUBLIC_NAVER_MAP_KEY,
  kakao: process.env.NEXT_PUBLIC_KAKAO_MAP_KEY,
};
const LINKS: Record<MapType, string> = {
  naver: `https://map.naver.com/p/search/${encodeURIComponent(SITE.address)}`,
  kakao: `https://map.kakao.com/link/search/${encodeURIComponent(SITE.address)}`,
};
const PIN_HTML = `<div class="loc-pin"><span class="loc-pin__label">${PLACE}</span><span class="loc-pin__dot"></span></div>`;

/* eslint-disable @typescript-eslint/no-explicit-any -- third-party map SDK globals */
declare global {
  interface Window {
    naver?: any;
    kakao?: any;
    navermap_authFailure?: () => void;
  }
}

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`map script failed: ${src.split("?")[0]}`));
    document.head.appendChild(s);
  });
}

function savedCoord(): Coord | null {
  try {
    return JSON.parse(sessionStorage.getItem(COORD_KEY) ?? "null");
  } catch {
    return null;
  }
}

async function initNaver(el: HTMLElement, onFail: (e: Error) => void): Promise<Recenter> {
  window.navermap_authFailure = () => onFail(new Error("naver map auth failed"));
  await loadScript(`https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${KEYS.naver}&submodules=geocoder`);
  const { maps } = window.naver;
  if (!maps.Service) await new Promise<void>((r) => (maps.onJSContentLoaded = r));
  const coord =
    savedCoord() ??
    (await new Promise<Coord>((resolve, reject) =>
      maps.Service.geocode({ query: SITE.address }, (status: unknown, res: any) => {
        const item = res?.v2?.addresses?.[0];
        if (status !== maps.Service.Status.OK || !item) return reject(new Error("naver geocode failed"));
        resolve({ lat: +item.y, lng: +item.x });
      }),
    ));
  sessionStorage.setItem(COORD_KEY, JSON.stringify(coord));
  const pos = new maps.LatLng(coord.lat, coord.lng);
  const map = new maps.Map(el, {
    center: pos,
    zoom: 16,
    scrollWheel: false,
    zoomControl: true,
    zoomControlOptions: { position: maps.Position.TOP_RIGHT, style: maps.ZoomControlStyle.SMALL },
  });
  new maps.Marker({ map, position: pos, icon: { content: PIN_HTML, anchor: new maps.Point(0, 0) } });
  return () => map.setCenter(pos);
}

async function initKakao(el: HTMLElement): Promise<Recenter> {
  await loadScript(`https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KEYS.kakao}&libraries=services&autoload=false`);
  const { maps } = window.kakao;
  await new Promise<void>((r) => maps.load(r));
  const coord =
    savedCoord() ??
    (await new Promise<Coord>((resolve, reject) =>
      new maps.services.Geocoder().addressSearch(SITE.address, (result: any[], status: unknown) => {
        if (status !== maps.services.Status.OK || !result[0]) return reject(new Error("kakao geocode failed"));
        resolve({ lat: +result[0].y, lng: +result[0].x });
      }),
    ));
  sessionStorage.setItem(COORD_KEY, JSON.stringify(coord));
  const pos = new maps.LatLng(coord.lat, coord.lng);
  const map = new maps.Map(el, { center: pos, level: 3 });
  map.setZoomable(false);
  map.addControl(new maps.ZoomControl(), maps.ControlPosition.TOPRIGHT);
  new maps.CustomOverlay({ map, position: pos, content: PIN_HTML, xAnchor: 0, yAnchor: 0 });
  return () => {
    map.relayout();
    map.setCenter(pos);
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const INIT = { naver: initNaver, kakao: initKakao };

/**
 * "오시는 길" section. Map SDKs load only near the viewport and only when a key
 * is configured; otherwise (or on any failure) a text fallback with map-app
 * links is shown — never an empty box.
 */
export function LocationMap() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvases = useRef<Record<MapType, HTMLDivElement | null>>({ naver: null, kakao: null });
  const loaded = useRef<Partial<Record<MapType, Promise<Recenter>>>>({});
  const [current, setCurrent] = useState<MapType>("naver");
  const [inView, setInView] = useState(false);
  const [failed, setFailed] = useState<Partial<Record<MapType, boolean>>>({});
  const [loading, setLoading] = useState(false);
  const [copyLabel, setCopyLabel] = useState("주소복사");

  // Restore the last chosen map after mount (localStorage is client-only).
  useEffect(() => {
    if (localStorage.getItem(STORE_KEY) === "kakao") queueMicrotask(() => setCurrent("kakao"));
  }, []);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting) return;
        setInView(true);
        io.disconnect();
      },
      { rootMargin: "300px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const fail = useCallback((type: MapType) => setFailed((f) => ({ ...f, [type]: true })), []);

  useEffect(() => {
    if (!inView) return;
    if (!KEYS[current]) {
      queueMicrotask(() => fail(current));
      return;
    }
    const canvas = canvases.current[current];
    if (!canvas) return;
    loaded.current[current] ??= INIT[current](canvas, () => fail(current));
    let active = true;
    queueMicrotask(() => setLoading(true));
    loaded.current[current]!
      .then((recenter) => active && recenter())
      .catch(() => fail(current))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [current, inView, fail]);

  const select = (type: MapType) => {
    setCurrent(type);
    localStorage.setItem(STORE_KEY, type);
  };

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(SITE.address);
      setCopyLabel("복사완료");
    } catch {
      setCopyLabel("복사실패");
    }
    setTimeout(() => setCopyLabel("주소복사"), 1500);
  };

  const tabs: [MapType, string][] = [
    ["naver", "네이버 지도"],
    ["kakao", "카카오맵"],
  ];

  return (
    <section className={`loc-map${loading ? " is-loading" : ""}`} id="location" ref={sectionRef}>
      <div className="inner">
        <div className="sec-tit" data-reveal>
          <span className="sec-tit__en">LOCATION</span>
          <h3 className="sec-tit__ko">오시는 길</h3>
        </div>

        <div className="loc-map__wrap" data-reveal>
          <div className="loc-map__info">
            <strong className="loc-map__name">{SITE.name}</strong>
            <p className="loc-map__en">JAYEON CONSTRUCTION</p>
            <dl className="loc-map__list">
              <div>
                <dt>주소</dt>
                <dd>
                  <span className="js-loc-addr">{SITE.address}</span>
                  <button type="button" className="loc-map__copy" onClick={copyAddress}>
                    {copyLabel}
                  </button>
                </dd>
              </div>
              <div className="loc-map__row--contact">
                <dt>전화</dt>
                <dd>
                  <a href={telHref(SITE.phone)}>{SITE.phone}</a>
                </dd>
              </div>
              <div className="loc-map__row--contact">
                <dt>이메일</dt>
                <dd>
                  <a href={`mailto:${SITE.email}`}>{SITE.email}</a>
                </dd>
              </div>
            </dl>
            <div className="loc-map__links">
              <a href={LINKS.naver} target="_blank" rel="noopener" className="loc-map__link loc-map__link--naver">
                네이버 지도로 길찾기
              </a>
              <a href={LINKS.kakao} target="_blank" rel="noopener" className="loc-map__link loc-map__link--kakao">
                카카오맵으로 길찾기
              </a>
            </div>
          </div>

          <div className="loc-map__view">
            <div
              className="loc-map__tab"
              role="tablist"
              aria-label="지도 선택"
              onKeyDown={(e) => {
                if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                const next = current === "naver" ? "kakao" : "naver";
                select(next);
                e.currentTarget.querySelector<HTMLButtonElement>(`[data-map="${next}"]`)?.focus();
              }}
            >
              {tabs.map(([type, label]) => (
                <button
                  key={type}
                  type="button"
                  role="tab"
                  data-map={type}
                  className={current === type ? "is-active" : undefined}
                  aria-selected={current === type}
                  aria-controls={type === "naver" ? "locMapNaver" : "locMapKakao"}
                  tabIndex={current === type ? 0 : -1}
                  onClick={() => select(type)}
                >
                  <i className={`ico ico--${type}`} aria-hidden="true"></i>
                  {label}
                </button>
              ))}
            </div>

            <div className="loc-map__panels">
              {tabs.map(([type]) => (
                <div
                  key={type}
                  className={`loc-map__panel${current === type ? " is-active" : ""}`}
                  id={type === "naver" ? "locMapNaver" : "locMapKakao"}
                  role="tabpanel"
                >
                  <div
                    className="loc-map__canvas"
                    ref={(el) => {
                      canvases.current[type] = el;
                    }}
                  ></div>
                </div>
              ))}
              <div className="loc-map__fallback" hidden={!failed[current]}>
                <p>
                  {SITE.address}
                  <br />
                  지도를 불러오지 못했습니다. 아래 버튼으로 위치를 확인해 주세요.
                </p>
                <a href={LINKS[current]} target="_blank" rel="noopener" className="btn btn--line">
                  지도 앱에서 길찾기
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
