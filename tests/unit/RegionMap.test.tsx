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
