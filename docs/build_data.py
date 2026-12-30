#!/usr/bin/env python3
"""Build sharded public data for Bayna al-Wathiqa wal-Athar from the sanitized
bundle plus verified additions. Fails on privacy/secret patterns."""
import json, os, re, sys, collections, datetime

HERE=os.path.dirname(os.path.abspath(__file__))
ROOT=os.path.dirname(HERE)
WEB=os.path.join(HERE,"web"); DATA=os.path.join(WEB,"data")
os.makedirs(DATA,exist_ok=True)

bundle=json.load(open(os.path.join(HERE,"bundle.json"),encoding="utf-8"))
topics=dict(bundle["topics"]); exams=list(bundle["exams"])
programmes=dict(bundle["programmes"])

def merge_additions(path):
    if not os.path.exists(path):
        print("missing additions:",path); return
    add=json.load(open(path,encoding="utf-8"))
    for tid,t in (add.get("topics") or {}).items():
        if tid in topics and (topics[tid].get("course_handout") or {}).get("word_count",0)>100:
            print("keep existing fuller topic",tid); continue
        base=dict(topics.get(tid) or {}); base.update(t); base["id"]=tid
        topics[tid]=base
    ids={e["id"] for e in exams}
    for e in add.get("exams") or []:
        if e["id"] not in ids: exams.append(e); ids.add(e["id"])
    print(path,"topics now",len(topics),"exams now",len(exams))

merge_additions(os.path.join(ROOT,"reports","upgrade10.json"))
merge_additions(os.path.join(ROOT,"reports","int21-33.json"))

# --- new international programmes from research (dedupe by institution+country)
research_path=os.path.join(ROOT,"reports","int-programs.json")
added_prog=0
if os.path.exists(research_path):
    existing={(p.get("institution","").lower(),p.get("country_ar","")) for p in programmes.values()}
    for r in json.load(open(research_path,encoding="utf-8")):
        key=(str(r.get("university","")).lower(),r.get("country",""))
        if key in existing: continue
        pid="intl-research-"+re.sub(r"[^a-z0-9]+","-",str(r.get("id","")).lower()).strip("-")
        partial="جزئي" in str(r.get("status","")) or "يحتاج" in str(r.get("status",""))
        programmes[pid]={
            "id":pid,"institution":r.get("university"),"city":r.get("city",""),
            "label":r.get("program"),"country_ar":r.get("country"),"country_code":"",
            "source_type":r.get("source_type"),"degree":r.get("degree"),
            "language":r.get("teaching_language"),"catalogue_year":r.get("evidence_year"),
            "structure_notes_ar":r.get("structure_summary"),
            "urls":[r["source_url"]] if r.get("source_url") else [],
            "partial":True,  # research entries lack full unit lists
            "needs_verification":partial,
            "semesters":[{"label":"وحدات بارزة موثقة من المصدر",
                          "units":[{"code":"","original_name":u,"title_ar":"","type":"","credits":""}
                                   for u in (r.get("notable_units") or [])]}],
        }
        added_prog+=1
print("programmes added",added_prog,"total",len(programmes))

# --- normalize exam + programme schemas (red-team blockers 2026-12-30)
for e in exams:
    if not e.get("content") and e.get("prompt"): e["content"]=e["prompt"]
    va=e.get("verified_answer")
    if isinstance(va,str): va={"body":va}; e["verified_answer"]=va
    if isinstance(va,dict):
        if not va.get("sources") and e.get("sources"): va["sources"]=e["sources"]
        if not va.get("verification_grade") and e.get("verification_status"):
            va["verification_grade"]=e["verification_status"]
    if not e.get("model_format") and e.get("format"): e["model_format"]=e["format"]
    if not e.get("session") and e.get("session_type"): e["session"]=e["session_type"]
SOURCE_AR={"official":"رسمي","official_pdf":"وثيقة رسمية (PDF)","official_curriculum":"منهج رسمي",
 "official_page":"صفحة رسمية","official_catalogue":"دليل رسمي","archived_official":"نسخة رسمية مؤرشفة",
 "unofficial_aggregator":"مجمّع غير رسمي","unofficial":"غير رسمي","secondary":"مصدر ثانوي"}
for p in programmes.values():
    sems=p.get("semesters")
    if isinstance(sems,dict):
        p["semesters"]=[{"label":k,"units":(v if isinstance(v,list) else (v.get("units") or v.get("modules") or []))}
                        for k,v in sems.items()]
    if p.get("city") and p.get("city")==p.get("country_ar"): p["city"]=""
    p["source_type_ar"]=SOURCE_AR.get(p.get("source_type"),p.get("source_type") or "غير محدد")

# --- normalize topics index / exam counts / word counts
exam_by_topic=collections.Counter(e.get("topic_id") for e in exams)
def handout_words(t):
    h=t.get("course_handout") or {}
    if h.get("word_count"): return h["word_count"]
    text=(h.get("intro") or "")+" "+" ".join(c.get("body","") for c in h.get("chapters") or [])
    return len(text.split())
topics_index=[]
for tid,t in topics.items():
    t["id"]=tid
    wc=handout_words(t)
    if isinstance(t.get("course_handout"),dict): t["course_handout"]["word_count"]=wc
    topics_index.append({"id":tid,"title":t.get("title"),"domain":t.get("domain") or
        ("موضوع دولي" if t.get("international_code") else "موضوع مرجعي"),
        "international_code":t.get("international_code"),
        "has_handout":wc>=120,"word_count":wc,"exam_count":exam_by_topic.get(tid,0)})
topics_index.sort(key=lambda x:(x["international_code"] or "",x["title"] or ""))

prog_index=[]
for pid,p in programmes.items():
    p["id"]=pid
    sems=p.get("semesters")
    units=0
    if isinstance(sems,dict):
        for v in sems.values():
            if isinstance(v,dict): units+=len(v.get("units") or v.get("modules") or [])
            elif isinstance(v,list): units+=len(v)
    elif isinstance(sems,list):
        for v in sems:
            if isinstance(v,dict): units+=len(v.get("units") or v.get("modules") or [])
    if "partial" not in p: p["partial"]=units==0
    prog_index.append({"id":pid,"institution":p.get("institution"),"city":p.get("city"),
        "label":p.get("label") or p.get("degree_ar") or p.get("degree"),
        "country_ar":p.get("country_ar"),"country_code":p.get("country_code"),
        "source_type":p.get("source_type_ar"),"partial":bool(p.get("partial")),
        "needs_verification":bool(p.get("needs_verification"))})
prog_index.sort(key=lambda x:(x["country_ar"] or "",x["institution"] or ""))

exams_index=[{"id":e["id"],"title":e.get("title"),"topic_id":e.get("topic_id"),
              "model_format":e.get("model_format"),"duration":e.get("duration")} for e in exams]

maps_meta=json.load(open(os.path.join(HERE,"maps","maps-meta.json"),encoding="utf-8"))
# world map text alternative: country programme counts as places table
from collections import Counter as _Counter
_cc=_Counter(p.get("country_ar") for p in programmes.values() if p.get("country_ar"))
for _m in maps_meta:
    if _m["id"]=="world-programmes" and not _m.get("places"):
        _m["places"]=[{"name":f"{c} — {n} برنامجًا","lon":"","lat":""} for c,n in _cc.most_common()]

historical=bundle.get("historical_curricula") or []

# glossary aggregate
glossary=[]; seen=set()
for tid,t in topics.items():
    for g in ((t.get("study_aids") or {}).get("glossary") or []):
        k=(g.get("term") or "").strip()
        if k and k not in seen:
            seen.add(k); glossary.append({"term":k,"def":g.get("def",""),
                "original":g.get("original",""),"topic":tid})
glossary.sort(key=lambda x:x["term"])

countries=len({p.get("country_ar") for p in prog_index if p.get("country_ar")})
thin=[t["title"] for t in topics_index if not t["has_handout"]]
status_note=(f"المخزون الحالي: {len(topics)} موضوعًا ({sum(1 for t in topics_index if t['has_handout'])} بمطبوع مكتمل)، "
  f"{len(exams)} نموذج امتحان تدريبي، {len(programmes)} برنامجًا في {countries} دولة، "
  f"{len(historical)} منهجًا تاريخيًا، {len(maps_meta)} خرائط. "
  + (f"مواضيع ما يزال مطبوعها قيد الإكمال: {'، '.join(thin[:8])}. " if thin else "كل المواضيع بمطبوع مكتمل. ")
  + "البرامج الناقصة موسومة «جزئي» وما لم يثبت بمصدر ثانٍ موسوم «يحتاج تحققًا». "
    "الترجمات بعد اكتمال العربية.")

index={"generated":datetime.date.today().isoformat(),"edition":"public-sanitized-v2",
 "stats":{"topics":len(topics),"programmes":len(programmes),"countries":countries,
          "exams":len(exams),"maps":len(maps_meta),"historical":len(historical),
          "glossary":len(glossary)},
 "status_note":status_note,"topics":topics_index,"programmes":prog_index,
 "exams":exams_index,"maps":maps_meta}

# privacy / secret scan over everything we are about to publish
blob=json.dumps([topics,programmes,exams,historical],ensure_ascii=False)
bad=[]
for pat,label in [(r"وكالة خاصة","private agency"),(r"ghp_[A-Za-z0-9]{20,}","github token"),
                  (r"gho_[A-Za-z0-9]{20,}","github token"),(r"BEGIN [A-Z ]*PRIVATE KEY","private key"),
                  (r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}","email")]:
    if re.search(pat,blob): bad.append(label)
if bad:
    print("PRIVACY GATE FAILED:",bad); sys.exit(1)

def dump(name,obj):
    with open(os.path.join(DATA,name),"w",encoding="utf-8") as f:
        json.dump(obj,f,ensure_ascii=False,separators=(",",":"))
dump("index.json",index)
dump("historical.json",historical)
dump("glossary.json",glossary)
for tid,t in topics.items(): dump(f"topic-{tid}.json",t)
for pid,p in programmes.items(): dump(f"programme-{pid}.json",p)
for e in exams: dump(f"exam-{e['id']}.json",e)

search=[]
for t in topics_index:
    full=topics[t["id"]]
    axes=" ".join(a.get("title","") for a in full.get("official_axes") or [])
    search.append({"t":t["title"],"k":"موضوع","u":f"#/topic/{t['id']}","s":axes[:300]})
for p in prog_index:
    search.append({"t":p["institution"],"k":"برنامج جامعي","u":f"#/programme/{p['id']}",
                   "s":f"{p.get('country_ar') or ''} {p.get('label') or ''}"})
for e in exams_index:
    search.append({"t":e["title"],"k":"نموذج امتحان","u":f"#/exam/{e['id']}","s":e.get("model_format") or ""})
for m in maps_meta:
    search.append({"t":m["title"],"k":"خريطة","u":f"#/map/{m['id']}","s":m.get("era","")})
for g in glossary:
    search.append({"t":g["term"],"k":"مصطلح","u":"#/glossary","s":g["def"][:200]})
dump("search.json",search)

# sitemap (hash routes listed as fragments for discovery; root is canonical)
base="https://owlsfiles-ai.github.io/bayna-al-wathiqa-wal-athar/"
urls=[base]+[base+"#/"+v for v in ("topics","programmes","exams","maps","pedagogy","glossary","about")]
with open(os.path.join(WEB,"sitemap.xml"),"w",encoding="utf-8") as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
    for u in urls: f.write(f"  <url><loc>{u}</loc></url>\n")
    f.write("</urlset>\n")

total=sum(os.path.getsize(os.path.join(DATA,f)) for f in os.listdir(DATA))
print("stats",index["stats"])
print("data files",len(os.listdir(DATA)),"bytes",total,
      "index bytes",os.path.getsize(os.path.join(DATA,"index.json")),
      "search bytes",os.path.getsize(os.path.join(DATA,"search.json")))
print("thin topics",thin)
json.dump(index["stats"],open(os.path.join(HERE,"build-stats.json"),"w"),ensure_ascii=False)
