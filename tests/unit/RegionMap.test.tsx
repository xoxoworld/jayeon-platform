import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import type { Work } from "@/lib/data/types";
import { groupByRegion } from "@/lib/portfolio/regions";

vi.mock("@/lib/loadScript", () => ({ loadScript: () => Promise.resolve() }));

import { RegionMap } from "@/components/portfolio/RegionMap";

const suwon = { code: "41110", sido: "경기", name: "수원시", lat: 37.26, lng: 127.03 };
const groups = groupByRegion([{ id: 1, region: suwon, status: "completed" } as Work]);

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  delete (window as { kakao?: unknown }).kakao;
});

describe("RegionMap (Kakao)", () => {
  it("anchors overlays at 0/0 so the .region-pin CSS translate is the only offset", async () => {
    vi.stubEnv("NEXT_PUBLIC_NAVER_MAP_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_KAKAO_MAP_KEY", "test");
    const overlay = vi.fn(function () {
      return { setMap: vi.fn() };
    });
    const maps = {
      load: (cb: () => void) => cb(),
      LatLng: vi.fn(function () {
        return {};
      }),
      LatLngBounds: vi.fn(function () {
        return { extend: vi.fn() };
      }),
      Map: vi.fn(function () {
        return { setZoomable: vi.fn(), addControl: vi.fn(), relayout: vi.fn(), setCenter: vi.fn(), setLevel: vi.fn(), setBounds: vi.fn() };
      }),
      ZoomControl: vi.fn(),
      ControlPosition: { TOPRIGHT: 1 },
      CustomOverlay: overlay,
    };
    (window as { kakao?: unknown }).kakao = { maps };
    render(<RegionMap groups={groups} selected={null} onSelect={() => {}} />);
    await waitFor(() => expect(overlay).toHaveBeenCalled());
    const opts = (overlay.mock.calls[0] as unknown[])[0] as { xAnchor: number; yAnchor: number };
    expect(opts.xAnchor).toBe(0);
    expect(opts.yAnchor).toBe(0);
  });
});

describe("RegionMap (Naver)", () => {
  const hanam = { code: "41450", sido: "경기", name: "하남시", lat: 37.54, lng: 127.21 };
  const two = groupByRegion([
    { id: 1, region: suwon, status: "completed" } as Work,
    { id: 2, region: hanam, status: "completed" } as Work,
  ]);
  const NOTICE = "지도를 불러오지 못했습니다. 아래 지역 목록을 이용해 주세요.";

  function fakeNaver(fitBounds: () => void = () => {}) {
    const LatLngBounds = vi.fn(function () {
      return { extend: vi.fn() };
    });
    const marker = vi.fn(function () {
      return { setMap: vi.fn() };
    });
    const maps = {
      LatLng: vi.fn(function () {
        return {};
      }),
      LatLngBounds,
      Map: vi.fn(function () {
        return { setCenter: vi.fn(), setZoom: vi.fn(), fitBounds };
      }),
      Marker: marker,
      Point: vi.fn(),
      Position: { TOP_RIGHT: 1 },
      ZoomControlStyle: { SMALL: 1 },
      Event: { addListener: vi.fn() },
    };
    (window as { naver?: unknown }).naver = { maps };
    return { LatLngBounds, marker };
  }

  afterEach(() => {
    delete (window as { naver?: unknown }).naver;
  });

  it("builds bounds from two LatLng arguments (Naver documents LatLngBounds(sw, ne))", async () => {
    vi.stubEnv("NEXT_PUBLIC_NAVER_MAP_KEY", "test");
    const { LatLngBounds, marker } = fakeNaver();
    render(<RegionMap groups={two} selected={null} onSelect={() => {}} />);
    await waitFor(() => expect(marker).toHaveBeenCalledTimes(2));
    expect(LatLngBounds).toHaveBeenCalledTimes(1);
    expect((LatLngBounds.mock.calls[0] as unknown[]).length).toBe(2);
  });

  it("shows the fallback notice when the SDK throws while placing pins", async () => {
    vi.stubEnv("NEXT_PUBLIC_NAVER_MAP_KEY", "test");
    fakeNaver(() => {
      throw new Error("sdk quirk");
    });
    const { findByText } = render(<RegionMap groups={two} selected={null} onSelect={() => {}} />);
    expect(await findByText(NOTICE)).toBeTruthy();
  });

  it("shows the fallback notice when the Map constructor throws", async () => {
    vi.stubEnv("NEXT_PUBLIC_NAVER_MAP_KEY", "test");
    const maps = {
      LatLng: vi.fn(),
      Position: { TOP_RIGHT: 1 },
      ZoomControlStyle: { SMALL: 1 },
      Map: vi.fn(function () {
        throw new Error("boom");
      }),
    };
    (window as { naver?: unknown }).naver = { maps };
    const { findByText } = render(<RegionMap groups={two} selected={null} onSelect={() => {}} />);
    expect(await findByText(NOTICE)).toBeTruthy();
  });
});
