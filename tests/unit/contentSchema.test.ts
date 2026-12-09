import { describe, expect, it } from "vitest";
import { parseFaqForm, parseSiteStatsForm } from "@/lib/content/schema";
import { STAT_KEYS } from "@/lib/content/limits";

const faqForm = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};

const statsForm = (over: Record<string, string> = {}) => {
  const base: Record<string, string> = {};
  for (const k of STAT_KEYS) {
    base[`${k}.label`] = `라벨 ${k}`;
    base[`${k}.value`] = "10";
    base[`${k}.suffix`] = "+";
  }
  return faqForm({ ...base, ...over });
};

const firstMessage = (r: { success: boolean; error?: { issues: { message: string }[] } }) =>
  r.error?.issues.map((i) => i.message) ?? [];

describe("parseFaqForm", () => {
  it("accepts a valid faq and trims it", () => {
    const r = parseFaqForm(
      faqForm({ question: "  질문?  ", answer: "\n답변\n", is_published: "on" }),
    );
    expect(r.success).toBe(true);
    expect(r.data).toEqual({ question: "질문?", answer: "답변", is_published: true });
  });

  it("rejects an empty question and a 2001-char answer", () => {
    const r1 = parseFaqForm(faqForm({ question: "   ", answer: "a" }));
    expect(firstMessage(r1)).toContain("질문을 입력해 주세요.");
    const r2 = parseFaqForm(faqForm({ question: "q", answer: "a".repeat(2001) }));
    expect(firstMessage(r2)).toContain("답변은 2000자까지 입력할 수 있습니다.");
    const r3 = parseFaqForm(faqForm({ question: "q".repeat(201), answer: "" }));
    expect(firstMessage(r3)).toEqual(
      expect.arrayContaining([
        "질문은 200자까지 입력할 수 있습니다.",
        "답변을 입력해 주세요.",
      ]),
    );
  });

  it("is_published is false when the checkbox is missing", () => {
    const r = parseFaqForm(faqForm({ question: "q", answer: "a" }));
    expect(r.data?.is_published).toBe(false);
  });
});

describe("parseSiteStatsForm", () => {
  it("parses all 4 stats", () => {
    const r = parseSiteStatsForm(statsForm({ "career.value": "1000000" }));
    expect(r.success).toBe(true);
    expect(r.data).toHaveLength(4);
    expect(r.data?.map((s) => s.key)).toEqual([...STAT_KEYS]);
    expect(r.data?.[0]).toEqual({
      key: "career",
      label: "라벨 career",
      value: 1000000,
      suffix: "+",
    });
  });

  it("rejects the whole form when one value is invalid", () => {
    for (const bad of ["-1", "1.5", "abc", "1000001", "", "1e3"]) {
      const r = parseSiteStatsForm(statsForm({ "projects.value": bad }));
      expect(r.success, bad).toBe(false);
      expect(firstMessage(r)).toContain("0 이상 1,000,000 이하의 정수를 입력해 주세요.");
    }
  });

  it("rejects a missing key", () => {
    const fd = statsForm();
    fd.delete("rehire.label");
    fd.delete("rehire.value");
    fd.delete("rehire.suffix");
    expect(parseSiteStatsForm(fd).success).toBe(false);
  });

  it("normalizes CRLF in labels to LF", () => {
    const r = parseSiteStatsForm(statsForm({ "career.label": "  경력\r\n년수  " }));
    expect(r.data?.[0].label).toBe("경력\n년수");
  });

  it("allows an empty suffix", () => {
    const r = parseSiteStatsForm(statsForm({ "fields.suffix": "" }));
    expect(r.success).toBe(true);
    expect(r.data?.[2].suffix).toBe("");
  });

  it("rejects bad labels and long suffixes", () => {
    const r = parseSiteStatsForm(
      statsForm({ "career.label": "  ", "fields.label": "a".repeat(31), "rehire.suffix": "a".repeat(11) }),
    );
    expect(firstMessage(r)).toEqual(
      expect.arrayContaining([
        "라벨을 입력해 주세요.",
        "라벨은 30자까지 입력할 수 있습니다.",
        "접미사는 10자까지 입력할 수 있습니다.",
      ]),
    );
  });
});
