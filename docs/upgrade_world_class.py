#!/usr/bin/env python3
"""World-class upgrade transforms for Bayna public data.

Idempotent: cleans displayed fields, honest status labels, split indexes,
enhanced Arabic/Latin search (incl. original names + programme units),
static SEO pages, sitemap. Run after content patches are merged into shards.
"""
import json, os, re, html, collections, datetime, hashlib

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(HERE, "web"); DATA = os.path.join(WEB, "data")
BASE_URL = "https://owlsfiles-ai.github.io/bayna-al-wathiqa-wal-athar/"

def load(name):
    with open(os.path.join(DATA, name), encoding="utf-8") as f: return json.load(f)
def dump(name, obj):
    with open(os.path.join(DATA, name), "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))

idx = load("index.json")
topics_i, progs_i, exams_i, maps = idx["topics"], idx["programmes"], idx["exams"], idx["maps"]
historical = load("historical.json")
glossary = load("glossary.json")

# ---------- mappings ----------
SOURCE_AR = {"official":"مصدر رسمي","official_pdf":"وثيقة رسمية (PDF)","official_curriculum":"منهج رسمي",
 "official_page":"صفحة رسمية","official_catalogue":"دليل رسمي","archived_official":"نسخة رسمية مؤرشفة",
 "unofficial_aggregator":"مجمّع غير رسمي","unofficial":"مصدر غير رسمي","secondary":"مصدر ثانوي",
 "official_secondary":"مصدر رسمي وثانوي","academic":"مصدر أكاديمي","reference":"مصدر مرجعي"}
LANG_AR = {"Arabic":"العربية","English":"الإنجليزية","French":"الفرنسية","Spanish":"الإسبانية",
 "Portuguese":"البرتغالية","German":"الألمانية","Italian":"الإيطالية","Hebrew":"العبرية",
 "Chinese":"الصينية","Japanese":"اليابانية","Russian":"الروسية","Turkish":"التركية",
 "Persian":"الفارسية","Dutch":"الهولندية","Korean":"الكورية","Polish":"البولندية",
 "Greek":"اليونانية","Latin":"اللاتينية","Azerbaijani":"الأذربيجانية","Armenian":"الأرمنية",
 "Georgian":"الجورجية","Ukrainian":"الأوكرانية","Czech":"التشيكية","Hungarian":"المجرية",
 "Romanian":"الرومانية","Bulgarian":"البلغارية","Serbian":"الصربية","Croatian":"الكرواتية",
 "Swedish":"السويدية","Norwegian":"النرويجية","Danish":"الدنماركية","Finnish":"الفنلندية",
 "Icelandic":"الآيسلندية","Albanian":"الألبانية","Macedonian":"المقدونية","Slovenian":"السلوفينية",
 "Slovak":"السلوفاكية","Lithuanian":"الليتوانية","Latvian":"اللاتفية","Estonian":"الإستونية",
 "Irish":"الأيرلندية","Welsh":"الويلزية","Catalan":"الكتالونية","Basque":"الباسكية",
 "Galician":"الغاليسية","Hindi":"الهندية","Urdu":"الأردية","Bengali":"البنغالية",
 "Indonesian":"الإندونيسية","Malay":"الملايوية","Thai":"التايلاندية","Vietnamese":"الفيتنامية",
 "Mongolian":"المنغولية","Kazakh":"الكازاخية","Uzbek":"الأوزبكية","Tatar":"التترية",
 "ar":"العربية","en":"الإنجليزية","fr":"الفرنسية","es":"الإسبانية","pt":"البرتغالية",
 "de":"الألمانية","it":"الإيطالية","he":"العبرية","zh":"الصينية","ja":"اليابانية",
 "ru":"الروسية","tr":"التركية","fa":"الفارسية","nl":"الهولندية","ko":"الكورية",
 "pl":"البولندية","el":"اليونانية","la":"اللاتينية","az":"الأذربيجانية","hy":"الأرمنية",
 "ka":"الجورجية","uk":"الأوكرانية","cs":"التشيكية","hu":"المجرية","ro":"الرومانية",
 "bg":"البلغارية","sr":"الصربية","hr":"الكرواتية","sv":"السويدية","no":"النرويجية",
 "da":"الدنماركية","fi":"الفنلندية","is":"الآيسلندية","sq":"الألبانية","mk":"المقدونية",
 "sl":"السلوفينية","sk":"السلوفاكية","lt":"الليتوانية","lv":"اللاتفية","et":"الإستونية",
 "ga":"الأيرلندية","cy":"الويلزية","ca":"الكتالونية","eu":"الباسكية","gl":"الغاليسية",
 "hi":"الهندية","ur":"الأردية","bn":"البنغالية","id":"الإندونيسية","ms":"الملايوية",
 "th":"التايلاندية","vi":"الفيتنامية","mn":"المنغولية","kk":"الكازاخية","uz":"الأوزبكية"}
TYPE_AR = {"core":"أساسية","elective":"اختيارية","methods":"منهجية","method":"منهجية",
 "capstone":"مشروع تخرج","common":"مشتركة","advanced":"متقدمة","unspecified":"غير محددة النوع",
 "heritage":"تراث","support":"داعمة","listed":"مدرجة في الدليل","graduate":"دراسات عليا",
 "compulsory":"إجبارية","language":"لغة","restricted_elective":"اختيارية مقيدة",
 "restricted elective":"اختيارية مقيدة","seminar":"حلقة بحثية","track":"مسار تخصصي",
 "track elective":"اختيارية مسار","practicum":"تدريب ميداني","general":"عامة",
 "specialisation":"تخصص","specialization":"تخصص","thesis":"أطروحة/مذكرة","optional":"اختيارية",
 "archives":"أرشيف","descriptive":"وصفية","required":"إجبارية","foundation":"تأسيسية",
 "introductory":"تمهيدية","research":"بحثية","fieldwork":"عمل ميداني","internship":"تدريب",
 "R":"إجبارية","E":"اختيارية","mandatory":"إجبارية","free_elective":"اختيارية حرة",
 "major":"تخصص رئيسي","minor":"تخصص فرعي","concentration":"تركيز تخصصي"}

def clean_lang(v):
    if v is None: return "غير مذكورة في المصدر"
    if isinstance(v, list):
        parts=[LANG_AR.get(str(x).strip(), str(x).strip()) for x in v if str(x).strip()]
        return "، ".join(parts) if parts else "غير مذكورة في المصدر"
    s=str(v).strip()
    if s in ("", "[]", "None"): return "غير مذكورة في المصدر"
    if s.startswith("["):
        try:
            arr=json.loads(s.replace("'",'"'))
            return clean_lang(arr)
        except Exception:
            s=s.strip("[]").replace("'","")
    if "غير مذكورة" in s: return "غير مذكورة في المصدر"
    return "، ".join(LANG_AR.get(x.strip(), x.strip()) for x in re.split(r"[,،/]", s) if x.strip())

def clean_year(v):
    s=str(v or "").strip()
    if not s: return "غير مذكورة في المصدر"
    m=re.search(r"(19|20)\d\d\s*[-/–]\s*(19|20)?\d\d", s)
    if m and len(s)>14: return m.group(0).replace(" ","")
    m=re.search(r"(19|20)\d\d", s)
    if m and len(s)>14: return m.group(0)
    if re.search(r"[A-Za-z]{4,}", s) and not re.search(r"(19|20)\d\d", s):
        return "غير مؤرخة في المصدر"
    return s

def clean_title(s):
    s=str(s or "")
    s=re.sub(r"\s*\|\s*بيسيات\s*$", "", s)
    s=re.sub(r"\s*\|\s*beseyat\s*$", "", s, flags=re.I)
    s=re.sub(r"\s*-\s*بيسيات\s*$", "", s)
    return s.strip()

def safe_urls(urls):
    out=[]
    for u in urls or []:
        u=str(u or "").strip()
        if re.match(r"^https?://[^\s\"'<>]+$", u) and u not in out: out.append(u)
    return out

# ---------- programmes ----------
prog_full={}
units_total=0
for p in progs_i:
    d=load(f"programme-{p['id']}.json")
    d["institution"]=clean_title(d.get("institution"))
    d["label"]=clean_title(d.get("label"))
    if d.get("city") and d["city"]==d.get("country_ar"): d["city"]=""
    # country duplicate fix: الولايات المتحدة / الأمريكية
    if d.get("country_ar") in ("الأمريكية","الولايات المتحدة الأمريكية"): d["country_ar"]="الولايات المتحدة"
    raw_source=d.get("source_type") or ""
    d["source_type_ar"]=SOURCE_AR.get(raw_source, raw_source if re.search(r"[\u0600-\u06FF]", str(raw_source)) else "غير محدد النوع")
    d["language_ar"]=clean_lang(d.get("language"))
    d["catalogue_year_ar"]=clean_year(d.get("catalogue_year"))
    d["urls"]=safe_urls(d.get("urls") or ([d.get("url")] if d.get("url") else []))
    units=0
    for sem in d.get("semesters") or []:
        if isinstance(sem,dict):
            for u in sem.get("units") or []:
                units+=1
                t=str(u.get("type") or "").strip()
                u["type_ar"]=TYPE_AR.get(t, t if re.search(r"[\u0600-\u06FF]",t) else ("غير محددة النوع" if t else ""))
                u.pop("ar_name_source", None)
                if u.get("url"): u["url"]=safe_urls([u["url"]])[0] if safe_urls([u["url"]]) else ""
    units_total+=units
    d["unit_count"]=units
    unofficial = "غير رسمي" in d["source_type_ar"] or raw_source.startswith("unofficial")
    no_source = not d["urls"]
    d["needs_verification"]=bool(d.get("needs_verification") or unofficial or no_source)
    d["partial"]=bool(d.get("partial") or units==0)
    if d["partial"] and d["needs_verification"]: status="جزئي — يحتاج تحققًا"
    elif d["partial"]: status="جزئي"
    elif d["needs_verification"]: status="يحتاج تحققًا"
    else: status="مصدر رسمي — قيد المراجعة التخصصية"
    d["status_ar"]=status
    prog_full[p["id"]]=d
    dump(f"programme-{p['id']}.json", d)
    p.update({"institution":d["institution"],"label":d["label"],"city":d.get("city") or "",
              "country_ar":d.get("country_ar"),"source_type":d["source_type_ar"],
              "partial":d["partial"],"needs_verification":d["needs_verification"],
              "status_ar":status,"unit_count":units,
              "institution_original":d.get("institution_original") or "",
              "language_ar":d["language_ar"],"degree_ar":d.get("degree_ar") or ""})

# ---------- topics ----------
topic_full={}
for t in topics_i:
    d=load(f"topic-{t['id']}.json")
    h=d.get("course_handout") or {}
    text=(h.get("intro") or "")+" "+" ".join(c.get("body","") for c in h.get("chapters") or [] if isinstance(c,dict))
    wc=len(text.split()) if text.strip() else int(h.get("word_count") or 0)
    if isinstance(h,dict): h["word_count"]=wc
    if wc>=700: level="بطاقة مرجعية موسعة"
    elif wc>=350: level="بطاقة مرجعية"
    elif wc>=120: level="بطاقة مرجعية موجزة"
    else: level="بطاقة أولية قيد الإكمال"
    d["handout_level_ar"]=level
    d["review_status_ar"]="صياغة أصلية قيد المراجعة التخصصية"
    # normalize study aids schemas (red-team post: self-test displayed empty)
    aids=d.get("study_aids")
    if isinstance(aids,dict):
        if isinstance(aids.get("key_dates"),str):
            aids["key_dates"]=[]  # editorial note, not dates
        norm_self=[]
        for s in aids.get("self_test") or []:
            if isinstance(s,str):
                norm_self.append({"q":s,"answer_elements":"","answer_status":"قيد الإعداد"})
            elif isinstance(s,dict):
                q=s.get("q") or s.get("question") or ""
                a=s.get("answer_elements") or s.get("a") or s.get("answer") or ""
                if isinstance(a,list): a="؛ ".join(str(x) for x in a)
                a=str(a)
                if q: norm_self.append({"q":q,"answer_elements":a,
                                        "answer_status":"حاضرة" if a else "قيد الإعداد"})
        aids["self_test"]=norm_self
    topic_full[t["id"]]=d
    dump(f"topic-{t['id']}.json", d)
    t.update({"word_count":wc,"has_handout":wc>=120,"handout_level_ar":level})

# ---------- exams ----------
exam_full={}
for e in exams_i:
    d=load(f"exam-{e['id']}.json")
    va=d.get("verified_answer") or {}
    if isinstance(va,str): va={"body":va}
    body=va.get("body") or ""
    va["word_count"]=len(body.split())
    va["review_status_ar"]="عناصر إجابة مقترحة قيد المراجعة التخصصية"
    # remove inflated self-stamped grades from display field
    va.pop("verification_grade", None)
    d["verified_answer"]=va
    content=d.get("content") or d.get("prompt") or ""
    fmt=str(d.get("model_format") or d.get("format") or "")
    is_doc = "وثيقة" in fmt or "تحليل" in fmt
    if is_doc:
        d["document_status_ar"]=("نص تدريبي مركّب بتصرّف لأغراض التمرين، لا يُقدَّم اقتباسًا حرفيًا "
            "إلا حيث ذُكر مصدره الصريح في عناصر الإجابة؛ تحقّق من الأصل قبل أي استشهاد.")
    d["notice"]="نموذج تدريبي مقترح من المنصة، وليست ورقة امتحان رسمية ولا تصحيحًا رسميًا."
    exam_full[e["id"]]=d
    dump(f"exam-{e['id']}.json", d)
    e.update({"model_format":fmt,"answer_words":va["word_count"],
              "topic_title":(topic_full.get(e.get("topic_id")) or {}).get("title") or ""})

# ---------- historical ----------
for h in historical:
    raw=h.get("source_type") or ""
    h["source_type_ar"]=SOURCE_AR.get(raw, raw if re.search(r"[\u0600-\u06FF]",str(raw)) else "غير محدد النوع")
    h["urls"]=safe_urls(h.get("urls"))
    for m in h.get("modules") or []:
        if isinstance(m,dict): m.pop("ar_name_source", None)
dump("historical.json", historical)

# ---------- glossary: ensure schema ----------
for g in glossary:
    g.setdefault("original",""); g.setdefault("language",""); g.setdefault("context","")
    g.setdefault("confidence","يحتاج تحققًا" if not g.get("original") else "مرجعي")
    g["id"]=hashlib.sha1((g.get("term") or "").encode()).hexdigest()[:10]
glossary.sort(key=lambda x:x.get("term") or "")
dump("glossary.json", glossary)

# ---------- maps: relational alt + legend ----------
REL={
 "ancient-north-africa":"قرطاج على الساحل التونسي شرقًا، وليكسوس وتنجيس على الساحل الأطلسي غربًا، وقورينا والإسكندرية في أقصى الشرق؛ نوميديا في الداخل الشرقي وموريطانيا في الغرب، وكلاهما نطاق تقريبي مهشّر لا حدّ مساحي. الخريطة تجمع مواضع من قرون مختلفة في صورة واحدة تعليمية.",
 "islamic-west":"الأندلس شمال المضيق والمغرب الأقصى جنوبه، وإفريقية في الشرق؛ الإمارات والطوائف متجاورة ومتداخلة زمنيًا، والنطاقات مهشّرة تقريبية لا حدود ثابتة.",
 "saadian-morocco":"مراكش في الجنوب وفاس في الشمال الشرقي، والساحل الأطلسي غربًا؛ مواضع المدن والحصون تبيّن انتشار السلطة السعدية لا حدودًا إدارية دقيقة.",
 "morocco-19c-pressures":"الموانئ الأطلسية والمتوسطية نقاط الضغط التجاري والقنصلي، والحدود الشرقية مع الجزائر المستعمرة محور ضغط بري؛ الأسهم اتجاهات ضغط لا مسارات جيوش محددة.",
 "resistance-1912-1956":"مناطق المقاومة موزعة بين الريف شمالًا والأطلس والجنوب الشرقي؛ التواريخ على الخريطة مراحل متعاقبة لا جبهة واحدة متزامنة.",
 "trans-saharan-routes":"المسالك تعبر الصحراء من موانئ ومدن الشمال إلى منحنى النيجر جنوبًا؛ الخطوط مسالك تقريبية تتغير بالموسم والأمن والماء، لا طرق معبّدة ثابتة.",
 "history-teaching-centres":"مراكز تدريس التاريخ موزعة على قارات عدة؛ النقطة موقع مؤسسة أو تقليد تدريسي مذكور في قسم تاريخ تدريس التاريخ، لا كثافة طلاب.",
 "world-programmes":"الدائرة في كل دولة بعدد البرامج الموثقة في المنصة لا بعدد برامج الدولة الحقيقي؛ الجدول المرافق هو المرجع العددي الدقيق.",
}
for m in maps:
    m["relation_alt"]=m.get("relational_alternative_ar") or REL.get(m["id"], m.get("desc") or "")
    if m["id"]=="world-programmes":
        m["era"]="برامج موثقة في المنصة بحسب البلد/الإقليم (العدد في الجدول المرافق)"
    m["legend"]=[{"mark":"نقطة ونجمة","meaning":"موضع مدينة أو مركز مذكور"},
                 {"mark":"تهشير","meaning":"نطاق تقريبي مختلف فيه — لا يُقرأ حدًا مساحيًا"},
                 {"mark":"خط متقطع","meaning":"مسلك أو اتجاه تقريبي"}]

# ---------- stats / status ----------
countries=sorted({p["country_ar"] for p in progs_i if p.get("country_ar")})
stats={"topics":len(topics_i),"programmes":len(progs_i),"countries":len(countries),
 "exams":len(exams_i),"maps":len(maps),"historical":len(historical),
 "glossary":len(glossary),"units":units_total}
thin=[t for t in topics_i if t["word_count"]<350]
status_note=(f"نسخة أولى قيد المراجعة التخصصية: {stats['topics']} موضوعًا ببطاقات مرجعية متفاوتة العمق "
 f"({len(thin)} منها موجزة دون 350 كلمة وتُستكمل)، {stats['exams']} نموذج امتحان تدريبي مقترح، "
 f"{stats['programmes']} برنامجًا في {stats['countries']} دولة ({units_total:,} وحدة)، "
 f"{stats['historical']} منهجًا تاريخيًا، {stats['maps']} خرائط، معجم {stats['glossary']} مصطلحًا. "
 "البرنامج الناقص موسوم «جزئي» وما لم يثبت بمصدر ثانٍ موسوم «يحتاج تحققًا»؛ "
 "لا ادعاء اكتمال أو توثيق شامل قبل مراجعة تخصصية موقعة.")
meta={"generated":datetime.date.today().isoformat(),"edition":"public-sanitized-v3-world-class",
 "stats":stats,"status_note":status_note,"review_label":"نسخة أولى قيد المراجعة التخصصية",
 "maps":[{"id":m["id"],"title":m["title"],"era":m.get("era"),"desc":m.get("desc"),"file":m["file"]} for m in maps],
 "countries":countries}
dump("meta.json", meta)
dump("maps.json", maps)
dump("topics-index.json", topics_i)
dump("programmes-index.json", progs_i)
dump("exams-index.json", exams_i)
# keep index.json for compatibility but slim (no programmes/exams arrays duplicated in app)
idx.update({"generated":meta["generated"],"edition":meta["edition"],"stats":stats,
            "status_note":status_note,"topics":topics_i,"programmes":progs_i,
            "exams":exams_i,"maps":maps})
dump("index.json", idx)

# ---------- search v2 ----------
SYN={"امتحان":"نموذج اختبار تمرين","اختبار":"امتحان نموذج","برنامج":"جامعة دراسة مقرر",
 "جامعة":"برنامج كلية","خريطة":"أطلس موقع","مصطلح":"معجم تعريف","مغرب":"المغرب مغربي",
 "اندلس":"الأندلس","وثيقة":"نص مصدر تحليل"}
search=[]; unit_search=[]
def add(t,k,u,s,a=""):
    search.append({"t":t or "","k":k,"u":u,"s":(s or "")[:400],"a":(a or "")[:600]})
for t in topics_i:
    d=topic_full[t["id"]]
    axes=" ".join(a.get("title","") for a in d.get("official_axes") or [] if isinstance(a,dict))
    add(t["title"],"موضوع",f"#/topic/{t['id']}",axes,
        f"{t.get('international_code') or ''} {d.get('domain') or ''} موضوع بطاقة مرجعية")
for p in progs_i:
    d=prog_full[p["id"]]
    add(p["institution"],"برنامج جامعي",f"#/programme/{p['id']}",
        f"{p.get('country_ar') or ''} {p.get('label') or ''} {p.get('city') or ''}",
        f"{p.get('institution_original') or ''} {d.get('degree') or ''} {d.get('country_en') or ''} برنامج جامعة دراسة {p.get('language_ar') or ''}")
    # units go to a compact lazy file (loaded only on the search page)
    for sem in d.get("semesters") or []:
        for u in (sem.get("units") or []) if isinstance(sem,dict) else []:
            nm=(u.get("name") or u.get("title_ar") or "").strip()
            on=(u.get("original_name") or "").strip()
            if nm or on:
                unit_search.append([nm or on,on,u.get("code") or "",p["id"],
                                    p["institution"],p.get("country_ar") or ""])
for e in exams_i:
    add(e["title"],"نموذج امتحان",f"#/exam/{e['id']}",
        f"{e.get('topic_title') or ''} {e.get('model_format') or ''}",
        "امتحان اختبار نموذج تدريبي تصحيح")
for m in maps:
    add(m["title"],"خريطة",f"#/map/{m['id']}",m.get("era") or "","خريطة أطلس موقع")
for h in historical:
    add(h.get("university_ar") or h.get("degree_ar"),"منهج تاريخي",f"#/pedagogy/{h['id']}",
        f"{h.get('country_ar') or ''} {h.get('era') or ''} {h.get('year') or ''}",
        f"{h.get('university_en') or ''} تاريخ تدريس التاريخ منهج")
for g in glossary:
    add(g["term"],"مصطلح",f"#/glossary/{g['id']}",g.get("def") or "",
        f"{g.get('original') or ''} {g.get('language') or ''} مصطلح معجم تعريف")
dump("search.json", search)
dump("search-units.json", unit_search)

# ---------- static SEO pages ----------
def esc(x): return html.escape(str(x or ""), quote=True)
def static_page(path, title, desc, body, app_hash):
    full=os.path.join(WEB,path); os.makedirs(os.path.dirname(full),exist_ok=True)
    doc=f"""<!DOCTYPE html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)} | بين الوثيقة والأثر</title>
<meta name="description" content="{esc(desc[:300])}">
<link rel="canonical" href="{BASE_URL}{path}">
<meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(desc[:300])}">
<meta property="og:type" content="article"><meta property="og:image" content="{BASE_URL}og-image.png">
<link rel="stylesheet" href="{'../'*(path.count('/'))}styles.css"></head>
<body><main class="wrap static-page"><p><a href="{BASE_URL}">بين الوثيقة والأثر</a> — نسخة أولى قيد المراجعة التخصصية</p>
<h1>{esc(title)}</h1>{body}
<p><a class="btn" href="{BASE_URL}{app_hash}">افتح في المنصة التفاعلية</a></p>
<footer><p>صياغة أصلية منسوبة لمصادرها؛ ما لم يثبت بمصدر ثانٍ موسوم «يحتاج تحققًا».</p></footer>
</main></body></html>"""
    with open(full,"w",encoding="utf-8") as f: f.write(doc)

urls=[BASE_URL]
for t in topics_i:
    d=topic_full[t["id"]]; h=d.get("course_handout") or {}
    axes="".join(f"<li>{esc(a.get('title'))}</li>" for a in d.get("official_axes") or [] if isinstance(a,dict))
    body=f"<p>{esc((h.get('intro') or '')[:900])}</p>"
    if axes: body+=f"<h2>المحاور</h2><ul>{axes}</ul>"
    body+=f"<p>عمق البطاقة: {esc(t['handout_level_ar'])} ({t['word_count']} كلمة) — {t.get('exam_count',0)} نموذج امتحان تدريبي.</p>"
    p=f"topic/{t['id']}.html"; static_page(p,t["title"],h.get("intro") or t["title"],body,f"#/topic/{t['id']}"); urls.append(BASE_URL+p)
for p in progs_i:
    d=prog_full[p["id"]]
    body=(f"<p>{esc(p.get('country_ar'))} — {esc(p.get('city') or 'المدينة غير مذكورة في المصدر')} — "
          f"{esc(p.get('label'))}</p><p>الحالة: {esc(p['status_ar'])}؛ نوع المصدر: {esc(p['source_type'])}؛ "
          f"الوحدات المدرجة: {p['unit_count']}.</p><p>{esc((d.get('structure_notes_ar') or '')[:900])}</p>")
    if p.get("institution_original"): body+=f"<p dir=\"ltr\" lang=\"en\">{esc(p['institution_original'])}</p>"
    path=f"programme/{p['id']}.html"; static_page(path,p["institution"],p.get("label") or p["institution"],body,f"#/programme/{p['id']}"); urls.append(BASE_URL+path)
for m in maps:
    body=f"<p>{esc(m.get('desc'))}</p><p>{esc(m.get('relation_alt'))}</p><p>المصدر: {esc(m.get('source'))}</p><p>الثقة: {esc(m.get('confidence'))}</p>"
    path=f"map/{m['id']}.html"; static_page(path,m["title"],m.get("desc") or m["title"],body,f"#/map/{m['id']}"); urls.append(BASE_URL+path)
for h in historical:
    body=f"<p>{esc(h.get('country_ar'))} — {esc(h.get('era'))} — {esc(h.get('year'))}</p><p>{esc((h.get('structure_notes_ar') or '')[:1200])}</p><p>نوع المصدر: {esc(h.get('source_type_ar'))}</p>"
    path=f"pedagogy/{h['id']}.html"; static_page(path,h.get("university_ar") or "منهج تاريخي",h.get("history_position_ar") or "",body,f"#/pedagogy/{h['id']}"); urls.append(BASE_URL+path)

with open(os.path.join(WEB,"sitemap.xml"),"w",encoding="utf-8") as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
    for u in urls: f.write(f"  <url><loc>{esc(u)}</loc></url>\n")
    f.write("</urlset>\n")

# ---------- unit name registry (renames/merges/versions structural solution) ----------
registry={}
for p in progs_i:
    d=prog_full[p["id"]]
    for sem in d.get("semesters") or []:
        for u in (sem.get("units") or []) if isinstance(sem,dict) else []:
            name=(u.get("name") or u.get("title_ar") or "").strip()
            if not name: continue
            key=re.sub(r"\s+"," ",name)
            e=registry.setdefault(key,{"name":name,"aliases":[],"original_names":[],
                "programmes":[],"versions":[],"linked_topics":[],"relations":[]})
            if u.get("original_name") and u["original_name"] not in e["original_names"]:
                e["original_names"].append(u["original_name"])
            if p["id"] not in e["programmes"]: e["programmes"].append(p["id"])
            ver=str(d.get("catalogue_year_ar") or "")
            if ver and ver not in e["versions"]: e["versions"].append(ver)
            for lt in (u.get("linked_topics") or u.get("topics") or []):
                if lt and lt not in e["linked_topics"]: e["linked_topics"].append(lt)
# alias detection: same linked topic + shared significant word = candidate rename/merge (marked needs verification)
by_topic={}
for e in registry.values():
    for lt in e["linked_topics"]: by_topic.setdefault(lt,[]).append(e["name"])
for e in registry.values():
    cand=set()
    for lt in e["linked_topics"]:
        for other in by_topic.get(lt,[]):
            if other!=e["name"]: cand.add(other)
    e["aliases"]=sorted(cand)[:8]
    if cand:
        e["relations"]=[{"type":"اسم بديل/دمج محتمل — يحتاج تحققًا من دليل السنة","with":sorted(cand)[:8]}]
reg_list=sorted(registry.values(),key=lambda x:x["name"])
for e in reg_list:
    e["aliases"]=[a[:80] for a in e["aliases"][:2]]; e["original_names"]=[o[:80] for o in e["original_names"][:1]]
    e["programme_count"]=len(e.pop("programmes"))
    e["relation_flag"]=bool(e.pop("relations"))
dump("registry.json",{"generated":meta["generated"],"units":reg_list,
  "note":"سجل أسماء الوحدات ومرادفاتها وإصدارات سنواتها وروابط دروسها. علاقات إعادة التسمية/الدمج المحتملة موسومة «يحتاج تحققًا» حتى تُثبت بدليل سنة محددة؛ لا تُدمج الأسماء تلقائيًا."})

# ---------- language registry (tiers, honest coverage) ----------
languages=[
 {"code":"ar","name_ar":"العربية","tier":"احترافية — لغة المنصة الأولى","status":"حية: كل المحتوى الحالي","coverage":"79 موضوعًا و571 نموذجًا و254 برنامجًا"},
 {"code":"fr","name_ar":"الفرنسية","tier":"جيدة — تحتاج مراجعة بشرية","status":"مخططة بعد اكتمال العربية","coverage":"أسماء أصلية ومراجع فقط حاليًا"},
 {"code":"en","name_ar":"الإنجليزية","tier":"جيدة — تحتاج مراجعة بشرية","status":"مخططة بعد اكتمال العربية","coverage":"أسماء أصلية ومراجع فقط حاليًا"},
 {"code":"es","name_ar":"الإسبانية","tier":"ضعيفة — ترجمة آلية قد ترد فيها أخطاء","status":"بنية وسجل فقط","coverage":"لا ترجمة منشورة بعد"},
 {"code":"pt","name_ar":"البرتغالية","tier":"ضعيفة — ترجمة آلية قد ترد فيها أخطاء","status":"بنية وسجل فقط","coverage":"لا ترجمة منشورة بعد"},
 {"code":"de","name_ar":"الألمانية","tier":"ضعيفة — ترجمة آلية قد ترد فيها أخطاء","status":"بنية وسجل فقط","coverage":"لا ترجمة منشورة بعد"},
 {"code":"it","name_ar":"الإيطالية","tier":"ضعيفة — ترجمة آلية قد ترد فيها أخطاء","status":"بنية وسجل فقط","coverage":"لا ترجمة منشورة بعد"},
 {"code":"tr","name_ar":"التركية","tier":"ضعيفة — ترجمة آلية قد ترد فيها أخطاء","status":"بنية وسجل فقط","coverage":"لا ترجمة منشورة بعد"},
 {"code":"ru","name_ar":"الروسية","tier":"ضعيفة — ترجمة آلية قد ترد فيها أخطاء","status":"بنية وسجل فقط","coverage":"لا ترجمة منشورة بعد"},
 {"code":"zh","name_ar":"الصينية","tier":"ضعيفة — ترجمة آلية قد ترد فيها أخطاء","status":"بنية وسجل فقط","coverage":"لا ترجمة منشورة بعد"},
 {"code":"ja","name_ar":"اليابانية","tier":"ضعيفة — ترجمة آلية قد ترد فيها أخطاء","status":"بنية وسجل فقط","coverage":"لا ترجمة منشورة بعد"},
 {"code":"ko","name_ar":"الكورية","tier":"ضعيفة — ترجمة آلية قد ترد فيها أخطاء","status":"بنية وسجل فقط","coverage":"لا ترجمة منشورة بعد"},
]
dump("languages.json",{"tiers":["احترافية","جيدة — تحتاج مراجعة بشرية","ضعيفة — ترجمة آلية قد ترد فيها أخطاء"],
  "languages":languages,
  "note":"العربية أولًا وتُكمل قبل الترجمات، ثم اللغات أبجديًا بأسمائها العربية. السجل بنية قابلة للتوسع لكل اللغات المكتوبة؛ لا ادعاء ترجمة آلاف اللغات دفعة واحدة."})

print("stats",stats)
print("registry units",len(reg_list))
print("search entries",len(search),"static pages",len(urls)-1)
print("thin<350",len(thin),"glossary original",sum(1 for g in glossary if g.get('original')))
for name in ("meta.json","topics-index.json","programmes-index.json","exams-index.json","search.json","glossary.json","historical.json"):
    print(name, os.path.getsize(os.path.join(DATA,name)))
