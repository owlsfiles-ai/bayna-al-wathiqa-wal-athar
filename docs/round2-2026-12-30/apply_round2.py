#!/usr/bin/env python3
"""Apply round2 patches (content deepening, Morocco universities, new maps)
into private content/ (single source of truth). Idempotent-ish: dedupes."""
import json, os, re, collections

BASE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
R2 = os.path.join(BASE, "reports", "round2-2026-12-30")
CONTENT = os.path.join(BASE, "repos", "private-sparse", "content")

def load(p): return json.load(open(p, encoding="utf-8"))
def dump(p, o):
    with open(p, "w", encoding="utf-8") as f:
        json.dump(o, f, ensure_ascii=False, indent=1)

def words(o):
    if isinstance(o, str): return len(o.split())
    if isinstance(o, list): return sum(words(x) for x in o)
    if isinstance(o, dict): return sum(words(x) for x in o.values())
    return 0

# ---------- 1. content deepening ----------
deep = load(os.path.join(R2, "content-deepening.json"))
patched = 0
for patch in deep["topic_patches"]:
    p = os.path.join(CONTENT, "topics", patch["id"] + ".json")
    t = load(p)
    add = patch["add"]
    ch = t.setdefault("course_handout", {}).setdefault("chapters", [])
    existing = {c.get("heading") for c in ch if isinstance(c, dict)}
    for c in add.get("course_handout.chapters_append", []):
        if c.get("heading") not in existing:
            ch.append(c); patched += 1
    sa = t.setdefault("study_aids", {})
    for key, field in [("study_aids.summary_append", "summary"),
                       ("study_aids.key_dates_append", "key_dates"),
                       ("study_aids.glossary_append", "glossary")]:
        v = add.get(key)
        if not v: continue
        if field == "summary":
            if isinstance(v, str) and v not in str(sa.get("summary", "")):
                sa["summary"] = (str(sa.get("summary", "")).strip() + " " + v).strip()
        else:
            cur = sa.setdefault(field, [])
            seen = {json.dumps(x, ensure_ascii=False, sort_keys=True) for x in cur}
            for x in v:
                if json.dumps(x, ensure_ascii=False, sort_keys=True) not in seen:
                    cur.append(x)
    bib = t.setdefault("core_bibliography", [])
    seen = {json.dumps(x, ensure_ascii=False, sort_keys=True) for x in bib}
    for x in add.get("core_bibliography_append", []):
        if json.dumps(x, ensure_ascii=False, sort_keys=True) not in seen:
            bib.append(x)
    if patch.get("verification_notes"):
        t["verification_notes"] = patch["verification_notes"]
    wc = words(t["course_handout"].get("chapters", [])) + words(t["course_handout"].get("intro", ""))
    t["course_handout"]["word_count"] = wc
    t.setdefault("stats", {})["handout_words"] = wc
    t["handout_level_ar"] = "موسعة" if wc >= 1000 else ("مرجعية" if wc >= 700 else "موجزة")
    dump(p, t)
print("chapters appended:", patched)

# self-test answers
filled = 0
by_topic = collections.defaultdict(list)
for a in deep["self_test_answers"]: by_topic[a["topic_id"]].append(a)
for tid, answers in by_topic.items():
    p = os.path.join(CONTENT, "topics", tid + ".json"); t = load(p)
    amap = {a["question"]: a for a in answers}
    for q in t.get("study_aids", {}).get("self_test", []):
        a = amap.get(q.get("q") or q.get("question"))
        if a and not q.get("answer_elements"):
            q["answer_elements"] = a["answer_elements"]
            q["answer_status"] = a.get("answer_status", "حاضرة")
            filled += 1
    dump(p, t)
print("self-test filled:", filled)

# new exams
exams_doc = load(os.path.join(CONTENT, "exams.json"))
exams = exams_doc["exams"]; ids = {e["id"] for e in exams}; added = 0
for e in deep["new_exams"]:
    if e["id"] not in ids:
        e = dict(e); e["origin"] = "round2-2026-12-30"
        exams.append(e); ids.add(e["id"]); added += 1
dump(os.path.join(CONTENT, "exams.json"), exams_doc)
print("exams added:", added, "total:", len(exams),
      "proposed:", sum(1 for e in exams if e.get("is_proposed_model") is True))

# topic exam_ids recompute
per_topic = collections.defaultdict(list)
for e in exams:
    if e.get("is_proposed_model") is True and e.get("topic_id"):
        per_topic[e["topic_id"]].append(e["id"])
tidx = load(os.path.join(CONTENT, "topics", "index.json"))
for m in tidx["topics"]:
    p = os.path.join(CONTENT, "topics", m["id"] + ".json"); t = load(p)
    t["exam_ids"] = per_topic.get(m["id"], [])
    t.setdefault("stats", {})["exams_count"] = len(t["exam_ids"])
    m["exam_count"] = len(t["exam_ids"])
    dump(p, t)
dump(os.path.join(CONTENT, "topics", "index.json"), tidx)

# ---------- 2. Morocco universities ----------
mor = load(os.path.join(R2, "morocco-universities.json"))
# topic linking from old template units (name -> topics)
old_units = []
for fn in os.listdir(os.path.join(CONTENT, "programmes")):
    if fn.endswith("-2023.json"):
        pr = load(os.path.join(CONTENT, "programmes", fn))
        for sem, units in (pr.get("semesters") or {}).items():
            for u in units: old_units.append(u)
def norm(s): return re.sub(r"[^\w\s]", " ", str(s)).split()
def link_topics(title):
    toks = set(norm(title)); best, score = [], 0
    for u in old_units:
        s = len(toks & set(norm(u.get("name", ""))))
        if s > score: score, best = s, u.get("topics", [])
    return best if score >= 2 else []

REMOVE = ["national-cnpn-2023", "umi-meknes-2023", "uca-marrakech-2023",
          "um5-rabat-2023", "usmba-fes-2023", "uh2-benmsik-2023", "usms-benimellal-2023"]
pidx = load(os.path.join(CONTENT, "programmes", "index.json"))
pidx["programmes"] = [p for p in pidx["programmes"] if p["id"] not in REMOVE]
for rid in REMOVE:
    rp = os.path.join(CONTENT, "programmes", rid + ".json")
    if os.path.exists(rp): os.remove(rp)

STATUS = {"verified": "مصدر رسمي — قيد المراجعة", "partial": "جزئي",
          "needs_verification": "يحتاج تحققًا"}
for pr in mor["programmes"]:
    semesters = collections.defaultdict(list)
    for u in pr["units"]:
        semesters[u.get("semester") or "غير محدد"].append(
            {"name": u.get("title_ar", ""), "topics": link_topics(u.get("title_ar", "")),
             **({"code": u["code"]} if u.get("code") else {})})
    doc = {
        "id": pr["id"], "institution": pr["institution"], "city": pr["city"],
        "faculty_or_department_ar": pr.get("faculty", ""),
        "label": pr["institution"] + " — " + pr.get("degree", ""),
        "degree_ar": pr.get("degree", ""), "country_code": "ma",
        "country_en": "Morocco", "country_ar": "المغرب",
        "semesters": dict(semesters), "urls": pr.get("urls", []),
        "source_type": "official_page" if pr["verification"] == "verified" else "official_secondary",
        "source_type_ar": pr.get("source_type", ""),
        "catalogue_year_ar": pr.get("catalogue_year", ""),
        "structure_notes_ar": (pr.get("distinctiveness_ar", "") + " " + pr.get("notes", "")).strip(),
        "status_ar": STATUS.get(pr["verification"], "يحتاج تحققًا"),
        "partial": pr["verification"] != "verified",
        "needs_verification": pr["verification"] == "needs_verification",
        "unit_count": len(pr["units"]), "origin": "round2-morocco-2026-12-30",
    }
    dump(os.path.join(CONTENT, "programmes", pr["id"] + ".json"), doc)
    pidx["programmes"].append({k: doc[k] for k in
        ("id", "institution", "city", "label", "country_code", "country_en",
         "country_ar", "source_type", "partial", "needs_verification",
         "status_ar", "unit_count")})
pidx["total_programmes"] = len(pidx["programmes"])
dump(os.path.join(CONTENT, "programmes", "index.json"), pidx)
print("programmes total:", len(pidx["programmes"]))

# ---------- 3. new maps ----------
maps_doc = load(os.path.join(CONTENT, "maps.json"))
new_maps = load(os.path.join(R2, "maps", "maps-new.json"))["maps"]
existing = {m["id"] for m in maps_doc["maps"]}
for m in new_maps:
    if m["id"] in existing: continue
    m = dict(m); m["file"] = "./maps/" + m["id"] + ".svg"
    maps_doc["maps"].append(m)
dump(os.path.join(CONTENT, "maps.json"), maps_doc)
print("maps total:", len(maps_doc["maps"]))
# link topics
for m in new_maps:
    for tid in m.get("topic_ids", []):
        p = os.path.join(CONTENT, "topics", tid + ".json")
        if not os.path.exists(p): print("missing topic", tid); continue
        t = load(p); ids2 = t.setdefault("map_ids", [])
        if m["id"] not in ids2: ids2.append(m["id"])
        dump(p, t)
print("done")
