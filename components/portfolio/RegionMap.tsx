"use client";

import { useEffect, useRef, useState } from "react";
import type { RegionGroup } from "@/lib/portfolio/regions";
import { loadScript } from "@/lib/loadScript";

/* eslint-disable @typescript-eslint/no-explicit-any -- third-party map SDK globals (typed in LocationMap) */
type Api = {
  setPins: (groups: RegionGroup[], select: (code: string) => void) => void;
  /** Pin elements by region code (SDK-owned DOM, so highlighting toggles a class). */
  pins: Map<string, HTMLElement>;
};

const FAIL_MESSAGE = "지도를 불러오지 못했습니다. 아래 지역 목록을 이용해 주세요.";

/** Naver is the site's default map; Kakao is the fallback when only its key is configured. */
function pickSdk(): "naver" | "kakao" | null {
  if (process.env.NEXT_PUBLIC_NAVER_MAP_KEY) return "naver";
  if (process.env.NEXT_PUBLIC_KAKAO_MAP_KEY) return "kakao";
  return null;
}

/** Pin DOM built with textContent (no HTML strings). Decorative: the region list is the accessible path. */
function makePin(g: RegionGroup): HTMLElement {
  const pin = document.createElement("div");
  pin.className = `region-pin${g.inProgress > 0 ? " is-progress" : ""}`;
  pin.setAttribute("aria-hidden", "true");
  const label = document.createElement("span");
  label.className = "region-pin__label";
  label.textContent = `${g.region.name} ${g.works.length}`;
  pin.append(label);
  return pin;
}

async function initNaver(el: HTMLElement, onFail: () => void): Promise<Api> {
  window.navermap_authFailure = onFail;
  await loadScript(`https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${process.env.NEXT_PUBLIC_NAVER_MAP_KEY}`);
  const { maps } = window.naver;
  const map = new maps.Map(el, {
    center: new maps.LatLng(37.4, 127.1),
    zoom: 8,
    scrollWheel: false,
    zoomControl: true,
    zoomControlOptions: { position: maps.Position.TOP_RIGHT, style: maps.ZoomControlStyle.SMALL },
  });
  let markers: any[] = [];
  const pins = new Map<string, HTMLElement>();
  return {
    pins,
    setPins(groups, select) {
      markers.forEach((m) => m.setMap(null));
      pins.clear();
      // Naver documents LatLngBounds(sw, ne): seed it with the first point, then extend.
      let bounds: any = null;
      markers = groups.map((g) => {
        const pos = new maps.LatLng(g.region.lat, g.region.lng);
        if (bounds) bounds.extend(pos);
        else bounds = new maps.LatLngBounds(pos, pos);
        const pin = makePin(g);
        pins.set(g.region.code, pin);
        const marker = new maps.Marker({
          map,
          position: pos,
          icon: { content: pin, anchor: new maps.Point(0, 0) },
        });
        maps.Event.addListener(marker, "click", () => select(g.region.code));
        return marker;
      });
      if (groups.length === 1) {
        map.setCenter(new maps.LatLng(groups[0].region.lat, groups[0].region.lng));
        map.setZoom(10);
      } else if (groups.length > 1) {
        map.fitBounds(bounds, { top: 40, right: 40, bottom: 40, left: 40 });
      }
    },
  };
}

async function initKakao(el: HTMLElement): Promise<Api> {
  await loadScript(`https://dapi.kakao.com/v2/maps/sdk.js?appkey=${process.env.NEXT_PUBLIC_KAKAO_MAP_KEY}&autoload=false`);
  const { maps } = window.kakao;
  await new Promise<void>((r) => maps.load(r));
  const map = new maps.Map(el, { center: new maps.LatLng(37.4, 127.1), level: 9 });
  map.setZoomable(false);
  map.addControl(new maps.ZoomControl(), maps.ControlPosition.TOPRIGHT);
  let overlays: any[] = [];
  const pins = new Map<string, HTMLElement>();
  return {
    pins,
    setPins(groups, select) {
      overlays.forEach((o) => o.setMap(null));
      pins.clear();
      const bounds = new maps.LatLngBounds();
      overlays = groups.map((g) => {
        const pos = new maps.LatLng(g.region.lat, g.region.lng);
        bounds.extend(pos);
        const content = makePin(g);
        pins.set(g.region.code, content);
        content.addEventListener("click", () => select(g.region.code));
        return new maps.CustomOverlay({ map, position: pos, content, xAnchor: 0, yAnchor: 0 });
      });
      map.relayout();
      if (groups.length === 1) {
        map.setCenter(new maps.LatLng(groups[0].region.lat, groups[0].region.lng));
        map.setLevel(7);
      } else if (groups.length > 1) {
        map.setBounds(bounds);
      }
    },
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/**
 * Region pins on a Naver (or Kakao) map. Loaded only through next/dynamic (ssr: false) from
 * PortfolioMapView, so the list view never fetches an SDK. No key, or any load/auth failure,
 * shows a text notice; the region list below stays usable either way.
 */
export function RegionMap({
  groups,
  selected,
  onSelect,
}: {
  groups: RegionGroup[];
  selected: string | null;
  onSelect: (code: string) => void;
}) {
  const sdk = pickSdk();
  const canvas = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const selectRef = useRef(onSelect);
  useEffect(() => {
    selectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    const el = canvas.current;
    if (!sdk || !el) return;
    let active = true;
    const fail = () => active && setFailed(true);
    (sdk === "naver" ? initNaver(el, fail) : initKakao(el))
      .then((a) => {
        if (!active) return;
        // Any SDK quirk while placing pins degrades to the text notice; the region list stays usable.
        api.current = {
          pins: a.pins,
          setPins(groups, select) {
            try {
              a.setPins(groups, select);
            } catch {
              fail();
            }
          },
        };
        setReady(true);
      })
      .catch(fail);
    return () => {
      active = false;
    };
  }, [sdk]);

  useEffect(() => {
    if (ready) api.current?.setPins(groups, (code) => selectRef.current(code));
  }, [ready, groups]);

  useEffect(() => {
    if (!ready) return;
    api.current?.pins.forEach((pin, code) => pin.classList.toggle("is-selected", code === selected));
  }, [ready, groups, selected]);

  const unavailable = !sdk || failed;
  return (
    <div className="region-map">
      {unavailable ? (
        <p className="region-map__fallback" role="status">
          {FAIL_MESSAGE}
        </p>
      ) : (
        <div className="region-map__canvas" ref={canvas} />
      )}
      <ul className="region-map__legend" aria-label="범례">
        <li>
          <i className="region-map__dot" aria-hidden="true" /> 준공
        </li>
        <li>
          <i className="region-map__dot is-progress" aria-hidden="true" /> 진행중 포함
        </li>
      </ul>
    </div>
  );
}
