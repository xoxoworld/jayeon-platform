import { describe, expect, it } from "vitest";
import { parseWorkForm, uploadRequestSchema } from "@/lib/works/schema";

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};
const base = { title: "공장 증축", category_slug: "steel" };

describe("workInputSchema", () => {
  it("treats an empty or whitespace title as null", () => {
    for (const title of ["", "   "]) {
      const r = parseWorkForm(form({ ...base, title }));
      expect(r.success && r.data.title).toBe(null);
    }
  });

  it("trims and caps title at 80", () => {
    const ok = parseWorkForm(
      form({ ...base, title: `  ${"가".repeat(80)}  ` }),
    );
    expect(ok.success && ok.data.title).toBe("가".repeat(80));
    expect(
      parseWorkForm(form({ ...base, title: "가".repeat(81) })).success,
    ).toBe(false);
  });

  it("checkbox maps to is_published", () => {
    const on = parseWorkForm(form({ ...base, is_published: "on" }));
    const off = parseWorkForm(form(base));
    expect(on.success && on.data.is_published).toBe(true);
    expect(off.success && off.data.is_published).toBe(false);
  });

  it("empty optional fields become null", () => {
    const r = parseWorkForm(
      form({ ...base, summary: "  ", completed_on: "", sort_order: "" }),
    );
    expect(r.success && r.data).toMatchObject({
      region_code: null,
      scale: null,
      client_type: null,
      summary: null,
      started_on: null,
      status: "completed",
      is_featured: false,
      completed_on: null,
      sort_order: 0,
    });
    const full = parseWorkForm(
      form({
        ...base,
        summary: " 평택 ",
        completed_on: "2026-05-01",
        sort_order: "7",
      }),
    );
    expect(full.success && full.data).toMatchObject({
      summary: "평택",
      completed_on: "2026-05-01",
      sort_order: 7,
    });
  });

  it("rejects sort_order 10000", () => {
    expect(parseWorkForm(form({ ...base, sort_order: "10000" })).success).toBe(
      false,
    );
    expect(parseWorkForm(form({ ...base, sort_order: "9999" })).success).toBe(
      true,
    );
  });
});

describe("uploadRequestSchema", () => {
  const MSG = "10 MB 이하의 JPG · PNG · WebP 파일만 올릴 수 있습니다.";

  it("rejects image/heic", () => {
    const r = uploadRequestSchema.safeParse({ size: 1000, type: "image/heic" });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toBe(MSG);
  });

  it("rejects 10 MB + 1 byte", () => {
    const r = uploadRequestSchema.safeParse({
      size: 10 * 1024 * 1024 + 1,
      type: "image/png",
    });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toBe(MSG);
  });

  it("accepts image/png 1 MB", () => {
    expect(
      uploadRequestSchema.safeParse({ size: 1024 * 1024, type: "image/png" })
        .success,
    ).toBe(true);
  });
});

describe("workInputSchema field messages", () => {
  const msg = (fields: Record<string, string>, path: string) => {
    const r = parseWorkForm(form({ ...base, ...fields }));
    return r.success
      ? null
      : r.error.issues.find((i) => i.path[0] === path)?.message;
  };

  it("rejects an impossible date 2026-02-31", () => {
    expect(msg({ completed_on: "2026-02-31" }, "completed_on")).toBe(
      "준공일을 YYYY-MM-DD 형식으로 입력해 주세요.",
    );
    expect(
      parseWorkForm(form({ ...base, completed_on: "2024-02-29" })).success,
    ).toBe(true);
  });

  it("gives non-numeric sort_order a Korean message", () => {
    expect(msg({ sort_order: "abc" }, "sort_order")).toBe(
      "순서는 정수로 입력해 주세요.",
    );
  });
});

describe("workInputSchema portfolio details", () => {
  const ok = (fields: Record<string, string>) => parseWorkForm(form({ ...base, ...fields }));
  const msg = (fields: Record<string, string>, path: string) => {
    const r = ok(fields);
    return r.success ? null : r.error.issues.find((i) => i.path[0] === path)?.message;
  };

  it("caps scale at 40 chars", () => {
    expect(ok({ scale: "가".repeat(40) }).success).toBe(true);
    expect(ok({ scale: "가".repeat(41) }).success).toBe(false);
  });

  it("caps summary at 300 chars", () => {
    expect(ok({ summary: "가".repeat(300) }).success).toBe(true);
    expect(ok({ summary: "가".repeat(301) }).success).toBe(false);
  });

  it("maps region, client type, featured", () => {
    const r = ok({ region_code: "41590", client_type: "company", is_featured: "on" });
    expect(r.success && r.data).toMatchObject({ region_code: "41590", client_type: "company", is_featured: true });
    const blank = ok({ region_code: "", client_type: "" });
    expect(blank.success && blank.data).toMatchObject({ region_code: null, client_type: null });
    expect(ok({ client_type: "alien" }).success).toBe(false);
  });

  it("drops completed_on when in progress", () => {
    const r = ok({ status: "in_progress", started_on: "2026-01-10", completed_on: "2026-05-01" });
    expect(r.success && r.data).toMatchObject({ status: "in_progress", started_on: "2026-01-10", completed_on: null });
  });

  it("rejects start after completion on completed_on", () => {
    expect(msg({ started_on: "2026-05-02", completed_on: "2026-05-01" }, "completed_on")).toBe(
      "준공일은 착공일 이후여야 합니다.",
    );
    expect(ok({ started_on: "2026-05-01", completed_on: "2026-05-01" }).success).toBe(true);
  });

  it("validates started_on format", () => {
    expect(msg({ started_on: "2026-02-31" }, "started_on")).toBe("착공일을 YYYY-MM-DD 형식으로 입력해 주세요.");
  });
});
