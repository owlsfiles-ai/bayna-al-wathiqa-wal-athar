#!/usr/bin/env node
// Measure Arabic search with the experts' 100-query set, using app.js logic verbatim.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const web = fs.existsSync(path.join(here, "web")) ? path.join(here, "web") : path.join(here, "..", "web");
const appJs = fs.readFileSync(path.join(web, "app.js"), "utf8");
const start = appJs.indexOf("function norm(");
const end = appJs.indexOf("function highlight(");
if (start < 0 || end < 0) { console.error("search functions not found"); process.exit(1); }
const { norm, searchEntries } = new Function(appJs.slice(start, end) + "\nreturn {norm, searchEntries};")();

const entries = JSON.parse(fs.readFileSync(path.join(web, "data/search.json"), "utf8"));
const units = JSON.parse(fs.readFileSync(path.join(web, "data/search-units.json"), "utf8"))
  .map(u => ({ t: u[0], k: "وحدة جامعية", u: "#/programme/" + u[3], s: u[4] + " — " + u[5], a: (u[1] || "") + " " + (u[2] || "") + " وحدة مقرر" }));
const all = [...entries, ...units];

const reportPath = process.argv[2];
let queries = [];
if (reportPath && fs.existsSync(reportPath)) {
  for (const line of fs.readFileSync(reportPath, "utf8").split("\n")) {
    const m = line.match(/^\|\s*(\d+)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|/);
    if (m) queries.push({ n: +m[1], q: m[2].trim(), cat: m[3].trim(), expected: m[4].trim() });
  }
}
if (!queries.length) {
  queries = ["ابن خلدون", "Cambridge", "Oxford", "امتحان الأندلس", "جامعة محمد الخامس",
    "برنامج تاريخ كامبريدج", "المرابطون والموحدون", "وثيقة تاريخية", "القرويين فاس", "مصطلح الهيستوريوغرافيا"]
    .map((q, i) => ({ n: i + 1, q, cat: "smoke", expected: "" }));
}

function expectedHit(result, expected) {
  if (!expected) return false;
  const words = norm(expected).split(" ").filter(w => w.length > 2 &&
    !["موضوع", "نموذج", "امتحان", "برنامج", "جامعه", "مصطلح", "خريطه", "اي", "نتيجه", "عن", "في", "من"].includes(w));
  if (!words.length) return false;
  const hay = norm(result.e.t + " " + result.e.s + " " + result.e.a);
  const hit = words.filter(w => hay.includes(w) || hay.includes(w.replace(/^ال/, ""))).length;
  return hit >= Math.ceil(words.length / 2);
}

let at1 = 0, at5 = 0, zero = 0;
const byCat = {};
for (const { n, q, cat, expected } of queries) {
  const results = searchEntries(all, q);
  if (!results.length) zero++;
  const rank = results.findIndex(r => expectedHit(r, expected)) + 1;
  if (rank === 1) at1++;
  if (rank >= 1 && rank <= 5) at5++;
  byCat[cat] = byCat[cat] || { n: 0, at5: 0, zero: 0 };
  byCat[cat].n++; if (rank >= 1 && rank <= 5) byCat[cat].at5++; if (!results.length) byCat[cat].zero++;
  console.log(`${n}\t${q}\t results=${results.length}\t expectedRank=${rank || "-"}\t top=${results[0] ? results[0].e.k + ": " + results[0].e.t.slice(0, 60) : "—"}`);
}
console.log(`\nTOTAL ${queries.length}  @1=${at1}  @5=${at5}  zero=${zero}`);
for (const [c, v] of Object.entries(byCat)) console.log(`${c}: @5 ${v.at5}/${v.n} zero ${v.zero}`);
