#!/usr/bin/env python3
"""Generate Arabic RTL Word book from merged staging data (topics+exams+programmes index+historical+glossary)."""
import json, os, sys
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.section import WD_SECTION
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

BASE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(BASE, "web")
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(BASE, "bayna-al-wathiqa-wal-athar-book.docx")

idx = json.load(open(os.path.join(WEB, "data", "index.json"), encoding="utf-8"))
hist = json.load(open(os.path.join(WEB, "data", "historical.json"), encoding="utf-8"))
gloss = json.load(open(os.path.join(WEB, "data", "glossary.json"), encoding="utf-8"))

def shard(kind, i):
    p = os.path.join(WEB, "data", f"{kind}-{i}.json")
    return json.load(open(p, encoding="utf-8")) if os.path.exists(p) else None

def rtl_para(doc, text, style=None, size=13, bold=False, color=None, align=WD_ALIGN_PARAGRAPH.RIGHT, space_after=6):
    p = doc.add_paragraph(style=style)
    p.alignment = align
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.line_spacing = 1.35
    pPr = p._p.get_or_add_pPr()
    bidi = OxmlElement('w:bidi'); pPr.append(bidi)
    r = p.add_run(str(text))
    r.font.size = Pt(size); r.bold = bold
    r.font.name = 'Amiri'
    rPr = r._r.get_or_add_rPr()
    rf = rPr.find(qn('w:rFonts'))
    if rf is None:
        rf = OxmlElement('w:rFonts'); rPr.append(rf)
    rf.set(qn('w:cs'), 'Amiri'); rf.set(qn('w:ascii'), 'Amiri'); rf.set(qn('w:hAnsi'), 'Amiri')
    rtl = OxmlElement('w:rtl'); rPr.append(rtl)
    szcs = OxmlElement('w:szCs'); szcs.set(qn('w:val'), str(int(size*2))); rPr.append(szcs)
    if color: r.font.color.rgb = RGBColor.from_string(color)
    return p

doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21), Cm(29.7)
for a in ('top_margin','bottom_margin','left_margin','right_margin'): setattr(sec, a, Cm(2.2))
# section RTL
sectPr = sec._sectPr
bidi = OxmlElement('w:bidi'); sectPr.append(bidi)
# footer page number field
footer = sec.footer
fp = footer.paragraphs[0]; fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = fp.add_run()
fld1 = OxmlElement('w:fldChar'); fld1.set(qn('w:fldCharType'),'begin')
instr = OxmlElement('w:instrText'); instr.set(qn('xml:space'),'preserve'); instr.text=' PAGE '
fld2 = OxmlElement('w:fldChar'); fld2.set(qn('w:fldCharType'),'end')
run._r.append(fld1); run2 = fp.add_run(); run2._r.append(instr); run3 = fp.add_run(); run3._r.append(fld2)

stats = idx["stats"]
rtl_para(doc, "بين الوثيقة والأثر", size=30, bold=True, color="173F5F", align=WD_ALIGN_PARAGRAPH.CENTER, space_after=4)
rtl_para(doc, "منصة جامعية لتاريخ العالم وحضاراته وتراثه", size=16, color="9A3B26", align=WD_ALIGN_PARAGRAPH.CENTER)
rtl_para(doc, f"كتاب مرجعي مولّد من بيانات المنصة — طبعة {idx.get('generated_at','')} — {stats['topics']} موضوعًا مرجعيًا، {stats['exams']} نموذج امتحان تدريبي، {stats['programmes']} برنامجًا جامعيًا في {stats['countries']} دولة، {stats['historical']} منهجًا في تاريخ تدريس التاريخ، {stats['maps']} خرائط موثقة (في النسخة الشبكية).", size=12, align=WD_ALIGN_PARAGRAPH.CENTER)
rtl_para(doc, "تنبيه المنهج: نماذج الامتحانات مقترحة للتدريب وليست أوراقًا رسمية. ما لم يثبت بمصدر ثانٍ موسوم «يحتاج تحققًا»، والبرنامج الناقص موسوم «جزئي». تُعرض البرامج العالمية ببنيتها الأصلية دون تأطير مغربي، مع تعريب أسماء الوحدات وإبقاء الأصل بجانبها. المحتوى الأصلي مرخّص CC BY-SA 4.0؛ مواد الغير محفوظة لأصحابها ومُحالة إلى مصادرها.", size=12)
doc.add_page_break()

rtl_para(doc, "فهرس المواضيع المرجعية", size=20, bold=True, color="173F5F")
for t in idx["topics"]:
    rtl_para(doc, f"• {t['title']} — {t.get('domain','')} — مطبوع {t.get('word_count',0)} كلمة — {t.get('exam_count',0)} نموذج امتحان", size=12, space_after=2)
doc.add_page_break()

exams_by_topic = {}
for e in idx["exams"]:
    exams_by_topic.setdefault(e.get("topic_id"), []).append(e)

for t in idx["topics"]:
    full = shard("topic", t["id"]) or t
    rtl_para(doc, full["title"], size=22, bold=True, color="173F5F", space_after=2)
    rtl_para(doc, f"المجال: {full.get('domain','')} · كلمات المطبوع: {full.get('word_count',0)} · نماذج الامتحان: {full.get('exam_count',0)}", size=11, color="9A3B26")
    if full.get("official_axes"):
        rtl_para(doc, "المحاور الرسمية", size=15, bold=True, color="173F5F")
        for a in full["official_axes"]:
            rtl_para(doc, f"• {a}", size=12.5, space_after=2)
    hand = full.get("course_handout") or {}
    if hand.get("intro"):
        rtl_para(doc, hand["intro"], size=13)
    for ch in hand.get("chapters") or []:
        if ch.get("heading"): rtl_para(doc, ch["heading"], size=15, bold=True, color="173F5F")
        if ch.get("verification_grade"): rtl_para(doc, f"درجة التحقق: {ch['verification_grade']}", size=11, color="9A3B26")
        for para in str(ch.get("body") or "").split("\n\n"):
            if para.strip(): rtl_para(doc, para.strip(), size=13)
    aids = full.get("study_aids") or {}
    if aids.get("summary"):
        rtl_para(doc, "خلاصة للمراجعة", size=15, bold=True, color="173F5F")
        rtl_para(doc, aids["summary"], size=13)
    if aids.get("key_dates"):
        rtl_para(doc, "تواريخ مفصلية", size=15, bold=True, color="173F5F")
        for d in aids["key_dates"]:
            if isinstance(d, dict): rtl_para(doc, f"• {d.get('date','')}: {d.get('event','')}", size=12.5, space_after=2)
            else: rtl_para(doc, f"• {d}", size=12.5, space_after=2)
    if aids.get("glossary"):
        rtl_para(doc, "مصطلحات", size=15, bold=True, color="173F5F")
        for g in aids["glossary"]:
            if isinstance(g, dict): rtl_para(doc, f"• {g.get('term','')}: {g.get('definition','')}", size=12.5, space_after=2)
    if aids.get("self_test"):
        rtl_para(doc, "اختبر نفسك", size=15, bold=True, color="173F5F")
        for i, q in enumerate(aids["self_test"], 1):
            rtl_para(doc, f"{i}. {q.get('question','') if isinstance(q,dict) else q}", size=12.5, space_after=2)
    if full.get("core_bibliography"):
        rtl_para(doc, "بيبليوغرافيا أساسية", size=15, bold=True, color="173F5F")
        for b in full["core_bibliography"]:
            if isinstance(b, dict):
                line = " — ".join(str(b.get(k)) for k in ("author","title","publication","role") if b.get(k))
                rtl_para(doc, f"• {line}", size=12, space_after=2)
            else: rtl_para(doc, f"• {b}", size=12, space_after=2)
    for e in exams_by_topic.get(t["id"], []):
        fe = shard("exam", e["id"]) or e
        rtl_para(doc, fe.get("title","نموذج امتحان"), size=16, bold=True, color="9A3B26")
        rtl_para(doc, fe.get("notice") or "نموذج امتحان جامعي مقترح للتدريب، وليس ورقة امتحان رسمية.", size=11, color="9A3B26")
        rtl_para(doc, f"المدة: {fe.get('duration','')} · المجموع: {fe.get('points_total',20)}/20 · الدورة: {fe.get('session','')}", size=11)
        for para in str(fe.get("content") or "").split("\n\n"):
            if para.strip(): rtl_para(doc, para.strip(), size=13)
        va = fe.get("verified_answer") or {}
        if isinstance(va,str): va={"body":va}
        if va.get("body"):
            rtl_para(doc, "الإجابة الموثقة", size=14, bold=True, color="173F5F")
            for para in str(va["body"]).split("\n\n"):
                if para.strip(): rtl_para(doc, para.strip(), size=12.5)
            if va.get("sources"):
                rtl_para(doc, "المصادر: " + "؛ ".join(str(s) for s in va["sources"]), size=11)
        if fe.get("correction_grid"):
            rtl_para(doc, "شبكة التصحيح", size=14, bold=True, color="173F5F")
            for g in fe["correction_grid"]:
                if isinstance(g, dict):
                    rtl_para(doc, f"• {g.get('criterion','')}: {g.get('points','')} — {g.get('description','')}", size=12, space_after=2)
    doc.add_page_break()

rtl_para(doc, "البرامج الجامعية حول العالم (فهرس)", size=20, bold=True, color="173F5F")
rtl_para(doc, "تُعرض كل برنامج ببنيته الأصلية في النسخة الشبكية؛ هذا فهرس مرجعي بالدولة والجامعة والبرنامج ونوع المصدر وحالة الاكتمال.", size=12)
cur = None
for p in sorted(idx["programmes"], key=lambda x: (x.get("country_ar",""), x.get("institution",""))):
    if p.get("country_ar") != cur:
        cur = p.get("country_ar"); rtl_para(doc, cur or "—", size=15, bold=True, color="173F5F")
    flags = []
    if p.get("partial"): flags.append("جزئي")
    if p.get("needs_verification"): flags.append("يحتاج تحققًا")
    rtl_para(doc, f"• {p.get('institution','')} — {p.get('label','')} — {p.get('degree','')} — لغة التدريس: {p.get('language','غير مصرّح بها في المصدر')} — المصدر: {p.get('source_type','')}{' — ' + '، '.join(flags) if flags else ''}", size=11.5, space_after=2)
doc.add_page_break()

rtl_para(doc, "تاريخ تدريس التاريخ", size=20, bold=True, color="173F5F")
for h in hist:
    if not isinstance(h, dict): continue
    rtl_para(doc, h.get("title") or h.get("institution") or h.get("id",""), size=15, bold=True, color="173F5F")
    for k in ("institution","country","period","year","summary","description","notes"):
        if h.get(k): rtl_para(doc, str(h[k]), size=12.5, space_after=2)
    for u in (h.get("units") or h.get("modules") or [])[:40]:
        rtl_para(doc, f"• {u.get('name','') if isinstance(u,dict) else u}", size=11.5, space_after=1)
doc.add_page_break()

rtl_para(doc, "المعجم الموحد", size=20, bold=True, color="173F5F")
for g in gloss:
    rtl_para(doc, f"• {g.get('term','')}: {g.get('definition','')}", size=12, space_after=2)

doc.core_properties.title = "بين الوثيقة والأثر — كتاب مرجعي"
doc.core_properties.author = "بين الوثيقة والأثر"
doc.core_properties.comments = "نماذج الامتحانات مقترحة للتدريب وليست رسمية. المحتوى الأصلي CC BY-SA 4.0."
doc.save(OUT)
print("saved", OUT, os.path.getsize(OUT))
