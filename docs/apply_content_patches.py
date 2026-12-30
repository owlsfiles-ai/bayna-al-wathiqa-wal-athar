#!/usr/bin/env python3
"""Apply expert/content-team patches into staging/web/data shards. Idempotent."""
import json, os, re, glob

HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE)
DATA=os.path.join(HERE,"web","data")
REP=os.path.join(ROOT,"reports","world-class-2026-12-30")

def load(p):
    with open(p,encoding="utf-8") as f: return json.load(f)
def dump(p,obj):
    with open(p,"w",encoding="utf-8") as f: json.dump(obj,f,ensure_ascii=False,separators=(",",":"))
def shard(name): return os.path.join(DATA,name)

applied={"thin":0,"int":0,"glossary":0,"audit":0,"units":0}

# INT topics first (thin patch below is richer for INT-19/20)
p=os.path.join(REP,"content-thin-topics.json")
if os.path.exists(p):
    for tid,patch in load(p)["topics"].items():
        f=shard(f"topic-{tid}.json"); d=load(f); d.update(patch); d["id"]=tid
        dump(f,d); applied["thin"]+=1
# INT topics (when team finishes)
p=os.path.join(REP,"content-int-topics.json")
if os.path.exists(p):
    data=load(p); topics=data.get("topics",data)
    for tid,patch in topics.items():
        f=shard(f"topic-{tid}.json")
        if not os.path.exists(f): continue
        d=load(f); d.update(patch); d["id"]=tid; dump(f,d); applied["int"]+=1
# thin patch is richer for INT-19/20 overlap: reapply it last
p=os.path.join(REP,"content-thin-topics.json")
if os.path.exists(p):
    for tid in ("int-19-manuscript-editing","int-20-museum-education-av"):
        patch=load(p)["topics"].get(tid)
        if patch:
            f=shard(f"topic-{tid}.json"); d=load(f); d.update(patch); d["id"]=tid; dump(f,d)
# Morocco core lessons
p=os.path.join(REP,"content-morocco-core.json")
if os.path.exists(p):
    data=load(p)
    for tid,patch in data.get("topics",{}).items():
        f=shard(f"topic-{tid}.json")
        if os.path.exists(f):
            d=load(f); d.update(patch); d["id"]=tid; dump(f,d); applied["thin"]+=1
# extra exam models to reach 8 per topic
p=os.path.join(REP,"content-exams-extra.json")
if os.path.exists(p):
    idx=load(shard("exams-index.json")); known={e["id"] for e in idx}
    for e in load(p).get("exams",[]):
        dump(shard(f"exam-{e['id']}.json"),e)
        if e["id"] not in known:
            idx.append({"id":e["id"],"title":e.get("title"),"topic_id":e.get("topic_id"),
                        "model_format":e.get("model_format"),"duration":e.get("duration")})
            known.add(e["id"])
    dump(shard("exams-index.json"),idx)
    # index.json exams list too (upgrade reads exams-index, keep both in sync)
    main=load(shard("index.json")); main["exams"]=idx; dump(shard("index.json"),main)
# glossary full replacement
p=os.path.join(REP,"content-glossary.json")
if os.path.exists(p):
    g=load(p); dump(shard("glossary.json"),g); applied["glossary"]=len(g)

# audit patch
p=os.path.join(REP,"content-audit-patch.json")
if os.path.exists(p):
    ops=load(p)["operations"]
    cache={}
    def get_file(name):
        if name not in cache: cache[name]=load(shard(name))
        return cache[name]
    def set_path(obj,path,value):
        # paths like a.b, a[1].b, maps[id].x handled by caller for index
        parts=re.findall(r"[^.\[\]]+|\[(\d+)\]",path)
        keys=[]
        for part in re.split(r"\.",path):
            m=re.match(r"^([^\[]+)((?:\[\d+\])*)$",part)
            if not m: keys.append(part); continue
            if m.group(1): keys.append(m.group(1))
            keys+= [int(x) for x in re.findall(r"\[(\d+)\]",m.group(2))]
        cur=obj
        for k in keys[:-1]:
            cur=cur[k]
        cur[keys[-1]]=value
    for op in ops:
        kind=op["op"]; cat=op.get("category","")
        if kind=="replace_by_selector":
            continue  # handled by upgrade_world_class labels + below sweeps
        if kind=="restore_missing_page":
            page=op.get("proposed") or {}
            uid=page.get("module_id") or op.get("file","").split(".")[-1]
            os.makedirs(os.path.join(DATA,"units"),exist_ok=True)
            dump(os.path.join(DATA,"units",f"unit-{uid}.json"),page)
            applied["units"]+=1; applied["audit"]+=1; continue
        if kind=="flag_many":
            applied["audit"]+=1; continue  # flags materialised in upgrade labels/status
        f=op.get("file","")
        name=os.path.basename(f)
        if not name.endswith(".json") or not os.path.exists(shard(name)):
            continue
        d=get_file(name)
        path=op.get("path") or ""
        if kind in ("add_field","replace","flag"):
            if path.startswith("maps["):
                mid=re.search(r"maps\[([^\]]+)\]\.(.+)",path)
                if mid and name=="index.json":
                    for m in d.get("maps",[]):
                        if m["id"]==mid.group(1): m[mid.group(2)]=op.get("proposed")
            elif " (" in path:
                continue
            elif path:
                try: set_path(d,path,op.get("proposed"))
                except Exception: continue
            applied["audit"]+=1
    for name,d in cache.items(): dump(shard(name),d)

# selector sweeps: honest verification wording everywhere
for f in glob.glob(shard("topic-*.json")):
    d=load(f); h=d.get("course_handout") or {}
    if isinstance(h,dict):
        if h.get("title"): h["title"]=re.sub(r"^مطبوع وحدة","بطاقة مرجعية",h["title"])
        for c in h.get("chapters") or []:
            if isinstance(c,dict) and c.get("verification_grade"):
                c["verification_grade"]="صياغة أولية من المراجع المذكورة في ببليوغرافيا الموضوع — لم تُراجع تخصصيًا بعد"
    dump(f,d)
for f in glob.glob(shard("exam-*.json")):
    d=load(f)
    for k in ("verification_status","answer_status"):
        if d.get(k): d[k]="عناصر إجابة موجزة مقترحة للتدريب — لم تُراجع تخصصيًا بعد"
    va=d.get("verified_answer")
    if isinstance(va,dict) and va.get("verification_grade"):
        va["verification_grade"]="عناصر إجابة موجزة مقترحة للتدريب — لم تُراجع تخصصيًا بعد"
    dump(f,d)

print("applied",applied)
