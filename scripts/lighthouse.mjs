// Measure the public pages with Lighthouse and print medians as a markdown table.
//
//   LIGHTHOUSE_DIR=<dir with node_modules/lighthouse> CHROME_PATH=<chrome.exe> \
//     node scripts/lighthouse.mjs https://jayeon-platform.vercel.app [--runs 3]
//
// Lighthouse is deliberately not a project dependency: install it anywhere
// (`npm i lighthouse@12` in a scratch folder) and point LIGHTHOUSE_DIR at it.
//
// LH_WORK_ID=<id> overrides the featured work page (skips the home page lookup).
//
// Protected Vercel previews: set LH_SETUP_URL to a share link (`?_vercel_share=...`).
// It is opened once before measuring so the browser holds the auth cookie;
// Lighthouse's storage reset keeps cookies.
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// A work's id differs per database, so ":featured" becomes the first /portfolio/<id> link on the home page.
const PAGES = ["/", "/portfolio", "/portfolio/:featured", "/contact", "/contact/faq", "/company", "/business"];
const FORMS = ["mobile", "desktop"];

const args = process.argv.slice(2);
const base = args.find((a) => !a.startsWith("--"))?.replace(/\/$/, "");
const runsIdx = args.indexOf("--runs");
const runs = runsIdx >= 0 ? Number(args[runsIdx + 1]) : 3;
const lhDir = process.env.LIGHTHOUSE_DIR;
if (!base || !lhDir || !Number.isInteger(runs) || runs < 1) {
  console.error("usage: LIGHTHOUSE_DIR=... [CHROME_PATH=...] node scripts/lighthouse.mjs <baseUrl> [--runs 3]");
  process.exit(1);
}

// The work id: LH_WORK_ID, else the first /portfolio/<id> link on the home page (a featured work).
async function featuredId() {
  const given = process.env.LH_WORK_ID;
  if (given !== undefined) {
    if (!/^\d+$/.test(given)) {
      console.error(`LH_WORK_ID must be a numeric work id, got "${given}"`);
      process.exit(1);
    }
    return given;
  }
  const hint = "set LH_WORK_ID=<id> to skip this lookup (protected preview: also LH_SETUP_URL)";
  let res;
  let html;
  try {
    res = await fetch(`${base}/`);
    if (res.ok && new URL(res.url).host === new URL(base).host) html = await res.text();
  } catch (e) {
    console.error(`cannot fetch ${base}/ to find a featured work: ${e.message}; ${hint}`);
    process.exit(1);
  }
  if (html === undefined) {
    console.error(`${base}/ answered ${res.status} at ${res.url} (a protected preview?); ${hint}`);
    process.exit(1);
  }
  const id = html.match(/href="\/portfolio\/(\d+)"/)?.[1];
  if (!id) {
    console.error(`no /portfolio/<id> link on the home page: seed works and mark some featured; ${hint}`);
    process.exit(1);
  }
  return id;
}
const featured = await featuredId();
const pages = PAGES.map((p) => p.replace(":featured", () => featured));

const require = createRequire(join(lhDir, "package.json"));
const resolve = (name) => pathToFileURL(require.resolve(name)).href;
const { default: lighthouse } = await import(resolve("lighthouse"));
const { launch } = await import(resolve("chrome-launcher"));
const desktopConfig = (await import(resolve("lighthouse/core/config/desktop-config.js"))).default;

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const chrome = await launch({ chromePath: process.env.CHROME_PATH, chromeFlags: ["--headless=new", "--no-sandbox"] });
if (process.env.LH_SETUP_URL) {
  const devtools = `http://127.0.0.1:${chrome.port}/json`;
  const tab = await (await fetch(`${devtools}/new?${process.env.LH_SETUP_URL}`, { method: "PUT" })).json();
  await new Promise((r) => setTimeout(r, 5000));
  await fetch(`${devtools}/close/${tab.id}`);
}
const rows = [];
try {
  for (const path of pages) {
    for (const form of FORMS) {
      const samples = [];
      for (let i = 0; i < runs; i++) {
        const result = await lighthouse(
          base + path,
          { port: chrome.port, output: "json", logLevel: "error" },
          form === "desktop" ? desktopConfig : undefined,
        );
        // A protected preview without a valid share cookie redirects to the Vercel login page.
        if (new URL(result.lhr.finalDisplayedUrl).host !== new URL(base).host) {
          throw new Error(`${path} ended on ${result.lhr.finalDisplayedUrl} — check LH_SETUP_URL`);
        }
        const { categories: c, audits: a } = result.lhr;
        samples.push({
          perf: c.performance.score * 100,
          a11y: c.accessibility.score * 100,
          bp: c["best-practices"].score * 100,
          seo: c.seo.score * 100,
          lcp: a["largest-contentful-paint"].numericValue / 1000,
          cls: a["cumulative-layout-shift"].numericValue,
          tbt: a["total-blocking-time"].numericValue,
        });
      }
      const m = (k) => median(samples.map((s) => s[k]));
      rows.push(
        `| ${path} | ${form} | ${Math.round(m("perf"))} | ${Math.round(m("a11y"))} | ${Math.round(m("bp"))} | ${Math.round(m("seo"))} | ${m("lcp").toFixed(1)} s | ${m("cls").toFixed(3)} | ${Math.round(m("tbt"))} ms |`,
      );
      console.error(`measured ${path} ${form}`);
    }
  }
} finally {
  await chrome.kill();
}

console.log(`Lighthouse medians of ${runs} run(s), ${base}, ${new Date().toISOString().slice(0, 10)}\n`);
console.log("| 페이지 | 기기 | 성능 | 접근성 | 권장사항 | SEO | LCP | CLS | TBT |");
console.log("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
console.log(rows.join("\n"));
