#!/usr/bin/env python3
"""Gate tests for Bayna al-Wathiqa wal-Athar public web app. Exit 1 on failure.

Works from staging/ (web/ sibling) or repo root (web/ child) or docs/.
"""
import json, os, re, sys, gzip, unicodedata

BASE = os.path.dirname(os.path.abspath(__file__))
WEB = next((p for p in [os.path.join(BASE, "web"),
                        os.path.join(os.path.dirname(BASE), "web")] if os.path.isdir(p)), None)
if not WEB:
    print("FAIL web dir not found"); sys.exit(1)
DATA = os.path.join(WEB, "data")
fails = []
def check(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name + (f" {detail}" if detail else ""))
    if not cond: fails.append(name)
def load(name):
    with open(os.path.join(DATA, name), encoding="utf-8") as f: return json.load(f)

meta = load("meta.json"); st = meta["stats"]
topics = load("topics-index.json"); progs = load("programmes-index.json")
exams = load("exams-index.json"); gloss = load("glossary.json")
hist = load("historical.json"); maps = load("maps.json"); search = load("search.json")

check("counts", (st["topics"], st["programmes"], st["maps"], st["historical"], st["glossary"])
      == (79, 271, 18, 17, 397) and st["exams"] >= 672, str(st))
import collections as _c
_per_topic = _c.Counter(e["topic_id"] for e in exams)
check("every topic >=8 exam models", all(_per_topic[t["id"]] >= 8 for t in topics),
      str({t["id"]: _per_topic[t["id"]] for t in topics if _per_topic[t["id"]] < 8}))
check("countries honest 117", st["countries"] == 117)
check("review label in meta+html", "قيد المراجعة التخصصية" in meta["status_note"]
      and "قيد المراجعة التخصصية" in open(os.path.join(WEB, "index.html"), encoding="utf-8").read())
check("no inflated handout claim", "مطبوع مكتمل" not in meta["status_note"])

# shards + displayed fields
missing = [t["id"] for t in topics if not os.path.exists(os.path.join(DATA, f"topic-{t['id']}.json"))]
missing += [p["id"] for p in progs if not os.path.exists(os.path.join(DATA, f"programme-{p['id']}.json"))]
missing += [e["id"] for e in exams if not os.path.exists(os.path.join(DATA, f"exam-{e['id']}.json"))]
check("all shards exist", not missing, str(missing[:5]))

nc = na = bad_grid = inflated = 0
for e in exams:
    fe = load(f"exam-{e['id']}.json")
    if not (fe.get("content") or "").strip(): nc += 1
    va = fe.get("verified_answer") or {}
    if not (va.get("body") or "").strip(): na += 1
    pts = sum(g.get("points", 0) for g in fe.get("correction_grid") or [] if isinstance(g, dict))
    if abs(pts - 20) > 0.01: bad_grid += 1
    blob = json.dumps(fe, ensure_ascii=False)
    if "محقّق أكاديميًا" in blob or "جواب نموذجي محقّق" in blob: inflated += 1
check("every exam displays question+answer", nc == 0 and na == 0, f"no-content={nc} no-answer={na}")
check("exam grids sum 20", bad_grid == 0, str(bad_grid))
check("no inflated verification wording", inflated == 0, str(inflated))

nu = units = raw_leak = false_badge = 0
for p in progs:
    fp = load(f"programme-{p['id']}.json")
    u = sum(len(s.get("units") or []) for s in fp.get("semesters") or [] if isinstance(s, dict))
    units += u
    if u == 0: nu += 1
    if "بيسيات" in (fp.get("label") or "") or "beseyat" in (fp.get("label") or ""): raw_leak += 1
    if re.match(r"^\[", str(fp.get("language_ar") or "")): raw_leak += 1
    if fp.get("status_ar") == "موثق": false_badge += 1
    if ("غير رسمي" in (fp.get("source_type_ar") or "") or not fp.get("urls")) and not fp.get("needs_verification"):
        false_badge += 1
    for s in fp.get("semesters") or []:
        for unit in s.get("units") or []:
            if unit.get("type") and not unit.get("type_ar"): raw_leak += 1
            if "ar_name_source" in unit: raw_leak += 1
check("programmes without units all flagged partial/needs-verification", all(p.get("partial") or p.get("needs_verification") for p in progs if not p.get("unit_count")), f"no-units={nu} units={units}")
check("total units >11000", units > 11000, str(units))
check("no raw leakage (beseyat/language/type)", raw_leak == 0, str(raw_leak))
check("no false verified badge", false_badge == 0, str(false_badge))
check("city != country", all(p.get("city") != p.get("country_ar") or not p.get("city") for p in progs))

orig = sum(1 for g in gloss if g.get("original"))
ctx = sum(1 for g in gloss if g.get("context"))
check("glossary original >=390/397", orig >= 390, str(orig))
check("glossary context 397/397", ctx == 397, str(ctx))

# self-test displayed fields (red-team post blocker)
empty_q = empty_a = bad_dates = 0
for t in topics:
    d = load(f"topic-{t['id']}.json"); aids = d.get("study_aids") or {}
    if not isinstance(aids.get("key_dates", []), list): bad_dates += 1
    for s in aids.get("self_test") or []:
        if not isinstance(s, dict) or not (s.get("q") or "").strip(): empty_q += 1
        elif not (s.get("answer_elements") or "").strip(): empty_a += 1
check("self-test questions displayed", empty_q == 0, str(empty_q))
check("self-test answers present >=240", empty_a <= 68, f"empty-answers={empty_a}")
check("key_dates always list", bad_dates == 0, str(bad_dates))

thin = [t for t in topics if t["word_count"] < 350]
check("thin topics <350 reduced", len(thin) <= 26, f"{len(thin)}: {[t['id'] for t in thin]}")
six = ["philosophy-historiography", "auxiliary-sciences", "ancient-north-africa",
       "arab-world-19-20c", "int-19-manuscript-editing", "int-20-museum-education-av"]
wc = {t["id"]: t["word_count"] for t in topics}
check("six thin topics now >=700w", all(wc.get(i, 0) >= 700 for i in six), str({i: wc.get(i) for i in six}))

# privacy / secrets / url schemes
blob = ""
for root, _, files in os.walk(DATA):
    for f in files:
        if f.endswith(".json"):
            blob += open(os.path.join(root, f), encoding="utf-8", errors="ignore").read()
for pat, name in [(r"وكالة خاصة", "agency"), (r"ghp_[A-Za-z0-9]{20,}", "gh-token"),
                  (r"BEGIN [A-Z ]*PRIVATE KEY", "private-key"),
                  (r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", "email"),
                  (r"javascript\s*:", "javascript-url"), (r"data:text/html", "data-html")]:
    check(f"privacy:{name}", not re.search(pat, blob))

# maps
for m in maps:
    svg = open(os.path.join(WEB, m["file"].replace("./", "")), encoding="utf-8").read()
    check(f"map {m['id']} title/desc/source/legend/relation",
          "<title" in svg and "<desc" in svg and "Natural Earth" in svg
          and bool(m.get("legend")) and bool(m.get("relation_alt")))

# shell / security / a11y markers
html = open(os.path.join(WEB, "index.html"), encoding="utf-8").read()
js = open(os.path.join(WEB, "app.js"), encoding="utf-8").read()
css = open(os.path.join(WEB, "styles.css"), encoding="utf-8").read()
check("html lang ar dir rtl", 'lang="ar"' in html and 'dir="rtl"' in html)
check("CSP meta", "Content-Security-Policy" in html and "default-src 'self'" in html)
check("no inline onclick", "onclick" not in html and "onclick" not in js)
check("no external CDN", "googleapis" not in html and "cdn" not in html)
check("aria-live announcer", 'aria-live="polite"' in html)
check("skip link handled", "skip" in html and "#main" in html)
check("focus-visible + reduced motion + forced colors + print",
      ":focus-visible" in css and "prefers-reduced-motion" in css
      and "forced-colors" in css and "@media print" in css)
check("embedded font + licence", "NotoNaskhArabic" in css
      and os.path.exists(os.path.join(WEB, "fonts", "OFL.txt")))
for f in ["sitemap.xml", "robots.txt", "manifest.webmanifest", "sw.js", "icon.svg",
          "icon-192.png", "icon-512.png", "icon-maskable-512.png", "og-image.png",
          "offline.html", "licenses.html", "theme-init.js"]:
    check(f"exists {f}", os.path.exists(os.path.join(WEB, f)))
sitemap = open(os.path.join(WEB, "sitemap.xml"), encoding="utf-8").read()
check("sitemap static pages >=350", sitemap.count("<url>") >= 350, str(sitemap.count("<url>")))
check("static topic page exists", os.path.exists(os.path.join(WEB, "topic", "intro-history.html")))

# size budgets (gzip)
def gz(path):
    return len(gzip.compress(open(path, "rb").read(), 9))
first = gz(os.path.join(WEB, "index.html")) + gz(os.path.join(WEB, "styles.css")) \
    + gz(os.path.join(WEB, "app.js")) + gz(os.path.join(DATA, "meta.json"))
check("first load gzip <40KB (excl font)", first < 40000, str(first))
check("search main gzip <120KB", gz(os.path.join(DATA, "search.json")) < 120000,
      str(gz(os.path.join(DATA, "search.json"))))
check("meta gzip <6KB", gz(os.path.join(DATA, "meta.json")) < 6000,
      str(gz(os.path.join(DATA, "meta.json"))))

print("\nFAILURES:", len(fails), fails)
sys.exit(1 if fails else 0)
