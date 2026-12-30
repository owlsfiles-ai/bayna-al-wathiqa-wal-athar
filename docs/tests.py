#!/usr/bin/env python3
"""Gate tests for rebuilt public web app. Exit 1 on failure."""
import json, os, re, sys
BASE = os.path.dirname(os.path.abspath(__file__)); WEB = os.path.join(BASE, "web")
fails = []
def check(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name + (f" {detail}" if detail else ""))
    if not cond: fails.append(name)

idx = json.load(open(os.path.join(WEB,"data","index.json"),encoding="utf-8"))
st = idx["stats"]
check("topics==79", st["topics"]==79, str(st))
check("exams==571", st["exams"]==571)
check("programmes==254", st["programmes"]==254)
check("maps==8", st["maps"]==8)
check("historical==17", st["historical"]==17)
# shards exist
missing=[t["id"] for t in idx["topics"] if not os.path.exists(os.path.join(WEB,"data",f"topic-{t['id']}.json"))]
missing+=[p["id"] for p in idx["programmes"] if not os.path.exists(os.path.join(WEB,"data",f"programme-{p['id']}.json"))]
missing+=[e["id"] for e in idx["exams"] if not os.path.exists(os.path.join(WEB,"data",f"exam-{e['id']}.json"))]
check("all shards exist", not missing, str(missing[:5]))
# exam integrity
bad=[]
for e in idx["exams"]:
    fe=json.load(open(os.path.join(WEB,"data",f"exam-{e['id']}.json"),encoding="utf-8"))
    pts=sum(g.get("points",0) for g in fe.get("correction_grid") or [] if isinstance(g,dict))
    if pts and abs(pts-20)>0.01: bad.append((e["id"],pts))
    if "ليست ورقة امتحان رسمية" not in (fe.get("notice") or "") and "ليس ورقة امتحان رسمية" not in (fe.get("notice") or ""):
        bad.append((e["id"],"notice"))
check("exam grids=20 + proposed notice", not bad, str(bad[:5]))

# displayed-field completeness (red-team blocker regression)
nc=na=0
for e in idx["exams"]:
    fe=json.load(open(os.path.join(WEB,"data",f"exam-{e['id']}.json"),encoding="utf-8"))
    if not (fe.get("content") or "").strip(): nc+=1
    va=fe.get("verified_answer") or {}
    if not (va.get("body") or "").strip(): na+=1
check("every exam displays question+answer", nc==0 and na==0, f"no-content={nc} no-answer={na}")
nu=units=0
for p in idx["programmes"]:
    fp=json.load(open(os.path.join(WEB,"data",f"programme-{p['id']}.json"),encoding="utf-8"))
    u=sum(len(s.get("units") or []) for s in fp.get("semesters") or [] if isinstance(s,dict))
    units+=u
    if u==0: nu+=1
check("programmes with units >=253", nu<=1, f"no-units={nu} total-units={units}")
check("total programme units >11000", units>11000, str(units))

# privacy scan
blob=""
for root,_,files in os.walk(os.path.join(WEB,"data")):
    for f in files:
        if f.endswith(".json"): blob+=open(os.path.join(root,f),encoding="utf-8",errors="ignore").read()
for pat,name in [(r"وكالة خاصة","agency"),(r"ghp_[A-Za-z0-9]{20,}","gh-token"),(r"BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY","private-key"),
                 (r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}","email")]:
    check(f"privacy:{name}", not re.search(pat,blob))
# maps accessible + sourced
for m in idx["maps"]:
    svg=open(os.path.join(WEB,m["file"]),encoding="utf-8").read()
    check(f"map {m['id']} title/desc/source", "<title" in svg and "<desc" in svg and "Natural Earth" in svg)
    check(f"map {m['id']} places table data", len(m.get("places") or [])>=3 or m["id"]=="world-programmes")
# app shell
html=open(os.path.join(WEB,"index.html"),encoding="utf-8").read()
check("html lang ar dir rtl", 'lang="ar"' in html and 'dir="rtl"' in html)
check("skip link", "skip" in html)
check("no external CDN", "http://cdn" not in html and "https://cdn" not in html and "googleapis" not in html)
js=open(os.path.join(WEB,"app.js"),encoding="utf-8").read()
check("search normalization", "normalize" in js or "norm" in js)
check("download real file", "createObjectURL" in js and "download" in js)
check("no innerHTML with unescaped user data marker", "esc(" in js)
css=open(os.path.join(WEB,"styles.css"),encoding="utf-8").read()
check("focus-visible", ":focus-visible" in css)
check("reduced motion", "prefers-reduced-motion" in css)
check("print styles", "@media print" in css)
check("dark mode", "data-theme" in css or "prefers-color-scheme" in css)
# sizes budget
check("index.json < 400KB", os.path.getsize(os.path.join(WEB,"data","index.json"))<400_000,
      str(os.path.getsize(os.path.join(WEB,"data","index.json"))))
check("app.js < 60KB", os.path.getsize(os.path.join(WEB,"app.js"))<60_000)
# sitemap/robots/manifest/sw
for f in ["sitemap.xml","robots.txt","manifest.webmanifest","sw.js","icon.svg"]:
    check(f"exists {f}", os.path.exists(os.path.join(WEB,f)))
print("\nFAILURES:", len(fails), fails)
sys.exit(1 if fails else 0)
