const I18N = {
  locale: localStorage.getItem("tt_locale") || "ar",
  dir: "rtl",
  strings: {},
  locales: [],
  t(key, fallback) { return (this.strings && this.strings[key]) || fallback || key; },
  tier: null,
  showTierBanner(locale, cfg) {
    const existing = document.getElementById("translation-tier-banner");
    if (existing) existing.remove();
    if (!locale || locale.tier !== "weak") return;
    const main = document.querySelector("main.main-content") || document.body;
    const el = document.createElement("div");
    el.id = "translation-tier-banner";
    el.className = "notice-banner";
    el.setAttribute("role", "status");
    el.textContent = (cfg && cfg.weak_tier_banner_ar) || "ترجمة آلية قد ترد فيها أخطاء";
    main.insertBefore(el, main.firstChild);
  },
  applyDir(dir) {
    this.dir = dir || "rtl";
    document.documentElement.lang = this.locale;
    document.documentElement.dir = this.dir;
  }
};
fetch("./i18n/locales.json").then((r) => r.json()).then((cfg) => {
  I18N.locales = cfg.locales || [];
  const active = I18N.locales.find((l) => l.code === I18N.locale && l.ready) || I18N.locales[0];
  if (active) { I18N.locale = active.code; I18N.applyDir(active.dir); I18N.tier = active.tier || null; I18N.showTierBanner(active, cfg); }
  return fetch("./i18n/" + I18N.locale + ".json");
}).then((r) => r.json()).then((dict) => { I18N.strings = dict || {}; }).catch(() => {});

const root = document.getElementById("app-root");
const searchInput = document.getElementById("global-search");
const navButtons = Array.from(document.querySelectorAll(".nav-btn"));
const offlinePill = document.getElementById("offline-pill");

let DATA = null;
let state = {
  view: "tree",
  semesterFilter: "ALL",
  examFilter: "ALL",
  activeUnitId: null,
  query: "",
  selectedCountry: localStorage.getItem("tt_country") || "ma",
  selectedProgramme: localStorage.getItem("tt_prog") || "national-cnpn-2023",
  activeTopicId: null,
  activeProgId: null,
  activeModuleId: null,
  selectedSemester: localStorage.getItem("tt_sem") || "ALL",
  doneUnits: new Set(JSON.parse(localStorage.getItem("tt_done_units") || "[]"))
};

function normAr(str) {
  return (str || "")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtNum(n) {
  return Number(n || 0).toLocaleString("ar-MA");
}

function badgeForGrade(grade) {
  if (grade === "docx_extracted") return '<span class="pill pill-olive">DOCX نصي</span>';
  if (grade === "pdf_text_extracted") return '<span class="pill pill-olive">PDF نصي</span>';
  if (grade === "ocr_draft") return '<span class="pill pill-gold">مسودة OCR تحتاج تدقيقًا</span>';
  if (grade === "asr_draft") return '<span class="pill pill-gold">مسودة تفريغ صوتي (asr_draft)</span>';
  if (grade === "pending_asr") return '<span class="pill pill-accent">صوتي قيد التفريغ</span>';
  return '<span class="pill pill-ink">مسودة أولية</span>';
}

function saveDone() {
  localStorage.setItem("tt_done_units", JSON.stringify(Array.from(state.doneUnits)));
}

function setView(view, unitId = null) {
  state.view = view;
  state.activeUnitId = unitId;
  navButtons.forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderStatsStrip() {
  const t = DATA.totals;
  const doneCount = state.doneUnits.size;
  return `
    <div class="stats-strip">
      <div class="stat-card"><div class="stat-num">${fmtNum(DATA.modules.length)}</div><div class="stat-label">وحدة جامعية مصنّفة (S1–S6 + ماستر)</div></div>
      <div class="stat-card"><div class="stat-num">${fmtNum(t.unique_classified_units)}</div><div class="stat-label">موضوعًا مرجعيًا</div></div>
      <div class="stat-card"><div class="stat-num">${fmtNum(t.total_extracted_words)}</div><div class="stat-label">كلمة في نصوص المواضيع</div></div>
      <div class="stat-card"><div class="stat-num">${fmtNum(DATA.exams.length)}</div><div class="stat-label">امتحان وتمرين في بنك الامتحانات</div></div>
      <div class="stat-card"><div class="stat-num">${fmtNum(doneCount)} / ${fmtNum(DATA.modules.length)}</div><div class="stat-label">تقدمك المحفوظ محليًا</div></div>
    </div>
  `;
}

function renderProgrammeBar() {
  if (!DATA.programmes_index || !DATA.programmes_index.length) return "";
  const byCountry = new Map();
  for (const p of DATA.programmes_index) {
    const cc = (p.country_code || "ma").toLowerCase();
    if (!byCountry.has(cc)) {
      byCountry.set(cc, { code: cc, ar: p.country_ar || "المغرب", en: p.country_en || "Morocco", items: [] });
    }
    byCountry.get(cc).items.push(p);
  }
  const countries = Array.from(byCountry.values()).sort((a, b) => {
    if (a.code === "ma") return -1;
    if (b.code === "ma") return 1;
    return a.ar.localeCompare(b.ar, "ar");
  });
  if (!byCountry.has(state.selectedCountry)) state.selectedCountry = "ma";
  const countryObj = byCountry.get(state.selectedCountry);
  const countryProgs = countryObj.items;
  if (!countryProgs.some((p) => p.id === state.selectedProgramme)) {
    state.selectedProgramme = countryProgs[0].id;
    state.selectedSemester = "ALL";
  }

  const countryOpts = countries.map((c) =>
    '<option value="' + esc(c.code) + '"' + (state.selectedCountry === c.code ? ' selected' : '') + '>' +
    esc(c.ar) + ' (' + fmtNum(c.items.length) + ')</option>'
  ).join("");

  const opts = countryProgs.map((p) =>
    '<option value="' + esc(p.id) + '"' + (state.selectedProgramme === p.id ? ' selected' : '') + '>' +
    esc(p.label) + (p.module_count ? ' — ' + fmtNum(p.module_count) + ' وحدة' : '') + '</option>'
  ).join("");

  const prog = DATA.programmes[state.selectedProgramme];
  const allSemKeys = prog ? Object.keys(prog.semesters || {}) : [];
  if (state.selectedSemester !== "ALL" && !allSemKeys.includes(state.selectedSemester)) {
    state.selectedSemester = "ALL";
  }
  const sems = ['<option value="ALL"' + (state.selectedSemester === "ALL" ? ' selected' : '') + '>جميع السنوات / السداسيات / المراحل (' + fmtNum(allSemKeys.length) + ')</option>']
    .concat(allSemKeys.map((s) => '<option value="' + esc(s) + '"' + (state.selectedSemester === s ? ' selected' : '') + '>' + esc(s) + '</option>'))
    .join("");

  let progMetaBanner = "";
  let progCards = "";
  if (prog) {
    const langs = (prog.language || []).length ? '<span class="pill pill-ink">لغة التدريس: ' + esc(prog.language.join(" / ")) + '</span>' : "";
    const srcBadge = prog.source_type ? '<span class="pill pill-ink">' + esc(prog.source_type) + '</span>' : "";
    const urlLink = prog.url ? '<a href="' + esc(prog.url) + '" target="_blank" rel="noopener noreferrer" class="pill pill-gold" style="text-decoration:none;">الدليل الجامعي الرسمي ↗</a>' : "";
    const countryNote = prog.country_note_ar ? '<p class="card-meta country-note" style="margin:6px 0 0;"><span class="pill pill-gold">' + esc(prog.country_ar || "") + '</span> ' + esc(prog.country_note_ar) + '</p>' : "";
    const facLine = prog.faculty_or_department_ar ? '<p class="card-meta" style="margin:4px 0 0;"><strong>الكلية / القسم:</strong> ' + esc(prog.faculty_or_department_ar) + (prog.faculty_or_department && prog.faculty_or_department !== prog.faculty_or_department_ar ? ' <span dir="ltr">(' + esc(prog.faculty_or_department) + ')</span>' : '') + '</p>' : "";
    const assessLine = prog.assessment_style_ar ? '<p class="card-meta" style="margin:6px 0 0;padding:8px 10px;background:#F5F8F2;border-radius:8px;"><strong>نظام التقييم والتدريس المعتمد في هذا البلد:</strong> ' + esc(prog.assessment_style_ar) + '</p>' : "";

    progMetaBanner = '<div class="excerpt-box" style="margin-top:12px;background:#FAF7F0;border-right:4px solid var(--gold);">' +
      '<div class="card-top"><div><strong style="font-size:1.08rem;">' + esc(prog.institution) + '</strong>' +
      (prog.institution_original ? '<div dir="ltr" style="text-align:right;font-size:0.88rem;color:var(--ink-muted);">' + esc(prog.institution_original) + (prog.degree ? ' — ' + esc(prog.degree) : '') + '</div>' : '') +
      '</div><div style="display:flex;gap:6px;flex-wrap:wrap;">' + langs + srcBadge + urlLink + '</div></div>' +
      facLine +
      countryNote +
      (prog.structure_notes_ar ? '<p class="card-meta" style="margin-top:6px;">' + esc(prog.structure_notes_ar) + '</p>' : '') +
      assessLine +
      '</div>';

    const semKeys = state.selectedSemester === "ALL" ? allSemKeys : [state.selectedSemester];
    const isMorocco = (prog.country_code || "ma") === "ma";

    progCards = semKeys.map((sk) => {
      const mods = prog.semesters[sk] || [];
      const cards = mods.map((m, idx) => {
        const modId = m.module_id || (prog.id + "__" + (m.code || idx));
        const hasNativeContent = Boolean((DATA.module_content || {})[modId]);
        const linkedIds = m.linked_topics || m.topics || [];
        const tObjs = linkedIds.map((tid) => DATA.topics[tid]).filter(Boolean);
        const firstLegacy = isMorocco ? (tObjs.find((t) => t.legacy_unit_id)?.legacy_unit_id || "") : "";

        const origLine = m.original_name
          ? '<p class="card-meta" dir="ltr" style="text-align:right;margin:4px 0;">' + esc(m.original_name) + '</p>'
          : (isMorocco && (m.aliases || []).length ? '<p class="card-meta">أسماء بديلة: ' + esc(m.aliases.join(" • ")) + '</p>' : '');

        const metaPills = [
          m.code ? '<span class="pill pill-ink">' + esc(m.code) + '</span>' : "",
          m.credits != null && m.credits !== "" ? '<span class="pill pill-gold">' + esc(m.credits) + ' رصيد/وحدة</span>' : "",
          m.type ? '<span class="pill pill-ink">' + esc(m.type) + '</span>' : ""
        ].filter(Boolean).join(" ");

        const statusBadge = hasNativeContent
          ? '<span class="pill pill-olive">✓ مطبوع وامتحان الوحدة جاهزان</span>'
          : (isMorocco && firstLegacy
              ? '<span class="pill pill-olive">✓ محتوى الوحدة جاهز</span>'
              : '<span class="pill pill-gold">صفحة الوحدة + ' + fmtNum(tObjs.length) + ' موارد مرتبطة</span>');

        return '<div class="module-card" style="cursor:pointer;" data-open-prog="' + esc(prog.id) + '" data-open-mod="' + esc(modId) + '" data-prog-unit="' + esc(firstLegacy) + '">' +
          '<div class="card-top"><strong>' + esc(m.name) + '</strong><div style="display:flex;gap:4px;flex-wrap:wrap;">' + metaPills + '</div></div>' +
          origLine +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-top:8px;">' +
            statusBadge +
            (m.url ? '<a href="' + esc(m.url) + '" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" style="font-size:0.82rem;color:var(--olive);">المقرر الرسمي ↗</a>' : '') +
          '</div>' +
        '</div>';
      }).join("");
      return '<h3 class="year-heading"><span>' + esc(sk) + ' — ' + esc(prog.institution) + '</span><span class="pill pill-gold">' + fmtNum(mods.length) + ' مقررات</span></h3><div class="module-grid">' + cards + '</div>';
    }).join("");
  }

  return '<div class="panel" style="margin-bottom:16px;">' +
    '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between;">' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">' +
        '<label><strong>1. الدولة:</strong> <select id="country-select" style="padding:6px 10px;border-radius:8px;border:1px solid #c8bfa8;">' + countryOpts + '</select></label>' +
        '<label><strong>2. الجامعة والبرنامج:</strong> <select id="prog-select" style="padding:6px 10px;border-radius:8px;border:1px solid #c8bfa8;max-width:380px;">' + opts + '</select></label>' +
        '<label><strong>3. السنة / السداسي:</strong> <select id="sem-select" style="padding:6px 10px;border-radius:8px;border:1px solid #c8bfa8;">' + sems + '</select></label>' +
      '</div>' +
      '<span class="pill pill-olive">' + fmtNum(countries.length) + ' دولة • ' + fmtNum(DATA.programmes_index.length) + ' برنامجًا جامعيًا • ' + fmtNum((DATA.topics_index || []).length) + ' مورد موضوعي</span>' +
    '</div>' +
    progMetaBanner + progCards +
  '</div>';
}

function renderProgrammeModule(progId, moduleId) {
  const prog = DATA.programmes[progId];
  if (!prog) { setView("tree"); return; }
  let mod = null;
  let semLabel = "";
  for (const [sk, list] of Object.entries(prog.semesters || {})) {
    const found = (list || []).find((m, idx) => (m.module_id || (prog.id + "__" + (m.code || idx))) === moduleId);
    if (found) { mod = found; semLabel = sk; break; }
  }
  if (!mod) { setView("tree"); return; }

  const mc = (DATA.module_content || {})[moduleId];
  const linkedTopics = (mod.linked_topics || mod.topics || []).map((tid) => DATA.topics[tid]).filter(Boolean);
  const morComp = mod.moroccan_comparison || [];

  let nativeHtml = "";
  if (mc) {
    const axesHtml = (mc.official_axes || []).map((ax) =>
      '<div class="excerpt-box"><strong>' + esc(ax.title) + '</strong><ul>' + (ax.subtopics || []).map((s) => '<li>' + esc(s) + '</li>').join("") + '</ul></div>'
    ).join("");
    const chHtml = (mc.course_handout?.chapters || []).map((ch) =>
      '<article class="excerpt-box" style="background:#FFF;border-right:4px solid var(--olive);"><div class="card-top"><strong>' + esc(ch.heading) + '</strong><span class="pill pill-gold">' + esc(ch.verification_grade || "محتوى أصيل للوحدة") + '</span></div><p class="excerpt-text">' + esc(ch.body) + '</p></article>'
    ).join("");
    const bibHtml = (mc.core_bibliography || []).map((b) =>
      '<li><strong>' + esc(b.author) + '</strong> — <em>' + esc(b.title) + '</em> (' + esc(b.publication) + ') <span class="pill pill-ink">' + esc(b.role || "") + '</span></li>'
    ).join("");
    const aidsHtml = mc.study_aids ? (
      '<div class="panel"><h3>أدوات المراجعة السريعة</h3>' +
      (mc.study_aids.summary ? '<p class="excerpt-text"><strong>ملخص مركّز:</strong> ' + esc(mc.study_aids.summary) + '</p>' : '') +
      ((mc.study_aids.glossary || []).length ? '<h4>مصطلحات ومفاهيم أساسية</h4><ul>' + mc.study_aids.glossary.map((g) => '<li><strong>' + esc(g.term) + ':</strong> ' + esc(g.def) + '</li>').join("") + '</ul>' : '') +
      ((mc.study_aids.key_dates || []).length ? '<h4>تواريخ ومحطات مفتاحية</h4><ul>' + mc.study_aids.key_dates.map((d) => '<li><strong>' + esc(d.gregorian) + '</strong>' + (d.hijri ? ' (' + esc(d.hijri) + ')' : '') + ': ' + esc(d.event) + '</li>').join("") + '</ul>' : '') +
      '</div>'
    ) : "";
    const exHtml = (mc.sample_exams || []).map((e) =>
      '<details class="excerpt-box" open><summary><strong>' + esc(e.title) + '</strong> — <span class="pill pill-gold">' + esc(e.assessment_format || e.format || "") + '</span></summary>' +
      '<p class="card-meta">' + esc(e.notice || "نموذج تقييم مقترح وفق نظام هذه الجامعة — ليس ورقة رسمية.") + '</p>' +
      '<div class="exam-body"><strong>نص الامتحان / التكليف:</strong><br>' + esc(e.prompt) + '</div>' +
      (e.verified_answer ? '<div class="exam-body" style="margin-top:8px;background:#F7FAF5;padding:10px;border-radius:8px;"><strong>عناصر الإجابة والتصحيح:</strong><br>' + esc(e.verified_answer) + '</div>' : '') +
      '</details>'
    ).join("");

    nativeHtml =
      (axesHtml ? '<div class="panel"><h3>محاور هذا المقرر</h3>' + axesHtml + '</div>' : '') +
      (chHtml ? '<div class="panel"><h3>المطبوع والملخص الجامعي الخاص بالمقرر</h3>' + chHtml + '</div>' : '') +
      aidsHtml +
      (bibHtml ? '<div class="panel"><h3>المراجع الأساسية للمقرر</h3><ul>' + bibHtml + '</ul></div>' : '') +
      (exHtml ? '<div class="panel"><h3>نماذج التقييم والامتحان وفق نظام هذه الجامعة (' + fmtNum((mc.sample_exams || []).length) + ')</h3>' + exHtml + '</div>' : '');
  } else {
    nativeHtml = '<div class="panel"><p class="card-meta">المطبوع المخصّص لهذا المقرر قيد الإعداد التدريجي وفق البنية والأسلوب التقييمي للجامعة. يمكنك الاستعانة فورًا بالموارد الموضوعاتية المرتبطة أدناه أو مراجعة التوصيف الرسمي للمقرر.</p></div>';
  }

  const linkedHtml = linkedTopics.length
    ? '<div class="panel"><h3>موارد موضوعاتية مرتبطة للاستزادة (من بنك المواضيع الذرية)</h3><div class="module-grid">' +
      linkedTopics.map((t) =>
        '<div class="module-card" style="cursor:pointer;" data-open-topic="' + esc(t.id) + '">' +
          '<div class="card-top"><strong>' + esc(t.title) + '</strong><span class="pill pill-olive">مورد مرجعي</span></div>' +
          '<p class="card-meta">' + esc(t.course_handout?.intro || "") + '</p>' +
        '</div>'
      ).join("") + '</div></div>'
    : '';

  const compHtml = morComp.length && (prog.country_code || "ma") !== "ma"
    ? '<div class="panel"><details><summary><strong>مقارنة اختيارية مع البرنامج الجامعي المغربي (CNPN 2023)</strong></summary>' +
      '<p class="card-meta" style="margin-top:8px;">الرموز المقابلة تقريبًا في المصفوفة الوطنية المغربية: ' + morComp.map((c) => '<span class="pill pill-ink">' + esc(c) + '</span>').join(" ") + '</p></details></div>'
    : '';

  root.innerHTML = `
    <div style="margin-bottom:12px;"><button class="chip" id="back-prog">← العودة إلى برنامج ${esc(prog.institution)}</button></div>
    <div class="panel" style="border-right:4px solid var(--gold);">
      <p class="card-meta" style="margin-top:0;">${esc(prog.country_ar || "")} ← ${esc(prog.institution)} ← ${esc(semLabel)}</p>
      <div class="card-top">
        <div>
          <h2 style="margin:0;">${esc(mod.name)}</h2>
          ${mod.original_name ? '<p class="card-meta" dir="ltr" style="text-align:right;font-size:0.95rem;">' + esc(mod.original_name) + '</p>' : ''}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${mod.code ? '<span class="pill pill-ink">' + esc(mod.code) + '</span>' : ''}
          ${mod.credits != null && mod.credits !== "" ? '<span class="pill pill-gold">' + esc(mod.credits) + ' رصيد</span>' : ''}
          ${mod.type ? '<span class="pill pill-ink">' + esc(mod.type) + '</span>' : ''}
          ${mod.url ? '<a href="' + esc(mod.url) + '" target="_blank" rel="noopener noreferrer" class="pill pill-olive" style="text-decoration:none;">المصدر الجامعي الرسمي ↗</a>' : ''}
        </div>
      </div>
      ${prog.assessment_style_ar ? '<p class="card-meta" style="margin-top:8px;"><strong>أسلوب التقييم المعتمد في هذا البرنامج:</strong> ' + esc(prog.assessment_style_ar) + '</p>' : ''}
    </div>
    ${nativeHtml}
    ${linkedHtml}
    ${compHtml}
  `;

  document.getElementById("back-prog").addEventListener("click", () => setView("tree"));
  root.querySelectorAll("[data-open-topic]").forEach((el) => el.addEventListener("click", () => {
    state.activeTopicId = el.dataset.openTopic;
    setView("topic");
  }));
}

function renderTree() {
  const isMorocco = (state.selectedCountry || "ma") === "ma";
  let extraMoroccanHtml = "";

  if (isMorocco) {
    const semesters = [
      ["ALL", "جميع السداسيات"],
      ["S1", "السداسي 1"], ["S2", "السداسي 2"], ["S3", "السداسي 3"],
      ["S4", "السداسي 4"], ["S5", "السداسي 5"], ["S6", "السداسي 6"],
      ["M", "الماستر والصوتيات"]
    ];
    const chips = semesters.map(([code, label]) =>
      `<button class="chip ${state.semesterFilter === code ? "active" : ""}" data-sem="${code}">${label}</button>`
    ).join("");
    const filtered = DATA.modules.filter((m) => state.semesterFilter === "ALL" || m.semester === state.semesterFilter);
    const groups = new Map();
    for (const m of filtered) {
      const key = `${m.year_label} — ${m.semester_label} (${m.semester})`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(m);
    }
    let sectionsHtml = "";
    for (const [heading, mods] of groups.entries()) {
      const cards = mods.map((m) => {
        const done = state.doneUnits.has(m.id);
        const statusPill = m.stats.lessons > 0 ? '<span class="pill pill-olive">دروس مستخرجة</span>' : '<span class="pill pill-gold">مطبوع مضاف</span>';
        return `
          <article class="card clickable" data-unit="${esc(m.id)}">
            <div class="card-top">
              <span class="pill pill-ink">${esc(m.semester)} • ${esc(m.axis)}</span>
              ${done ? '<span class="pill pill-gold">✓ تمت المراجعة</span>' : statusPill}
            </div>
            <h3 class="card-title">${esc(m.title)}</h3>
            <p class="card-meta">${esc(m.professor)}</p>
            <div class="card-stats">
              
              <span>${fmtNum(m.stats.words)} كلمة</span>
              <span>${fmtNum(m.stats.exams)} امتحانات</span>
            </div>
          </article>
        `;
      }).join("");
      sectionsHtml += `<h2 class="year-heading"><span>${esc(heading)}</span><span class="pill pill-ink">${fmtNum(mods.length)} وحدات</span></h2><div class="module-grid">${cards}</div>`;
    }
    extraMoroccanHtml = renderStatsStrip() + `<div class="filter-bar">${chips}</div>` + sectionsHtml;
  }

  root.innerHTML = renderProgrammeBar() + extraMoroccanHtml;

  const cs = document.getElementById("country-select");
  if (cs) cs.addEventListener("change", (ev) => {
    state.selectedCountry = ev.target.value;
    localStorage.setItem("tt_country", state.selectedCountry);
    state.selectedSemester = "ALL";
    renderTree();
  });
  const ps = document.getElementById("prog-select");
  if (ps) ps.addEventListener("change", (ev) => {
    state.selectedProgramme = ev.target.value;
    localStorage.setItem("tt_prog", state.selectedProgramme);
    state.selectedSemester = "ALL";
    renderTree();
  });
  const ss = document.getElementById("sem-select");
  if (ss) ss.addEventListener("change", (ev) => {
    state.selectedSemester = ev.target.value;
    localStorage.setItem("tt_sem", state.selectedSemester);
    renderTree();
  });
  root.querySelectorAll("[data-open-mod]").forEach((el) => el.addEventListener("click", () => {
    if (el.dataset.progUnit) setView("unit", el.dataset.progUnit);
    else {
      state.activeProgId = el.dataset.openProg;
      state.activeModuleId = el.dataset.openMod;
      setView("prog-module");
    }
  }));
  root.querySelectorAll("[data-sem]").forEach((btn) =>
    btn.addEventListener("click", () => { state.semesterFilter = btn.dataset.sem; render(); })
  );
  root.querySelectorAll("[data-unit]").forEach((card) =>
    card.addEventListener("click", () => setView("unit", card.dataset.unit))
  );
}


function renderStructuredLessons(u) {
  if (!u.lessons || !u.lessons.length) return "";
  const items = u.lessons.map((les) => {
    const secs = les.sections.map((sec) =>
      '<div style="margin-top:12px;"><div class="card-top"><strong>' + esc(sec.heading) + '</strong><span class="pill pill-gold">' + esc(sec.verification_grade) + '</span></div><p class="excerpt-text">' + esc(sec.body) + '</p></div>'
    ).join("");
    const srcs = les.sources.map((s) => esc(s)).join(" • ");
    return '<article class="excerpt-box" style="background:#FFF; border-right:4px solid var(--olive);"><div class="card-top"><strong style="font-size:1.05rem;">' + esc(les.title) + '</strong><span class="pill pill-olive">' + esc(les.origin_tag) + '</span></div>' + secs + '<div style="margin-top:12px; padding-top:8px; border-top:1px dashed var(--border); font-size:0.86rem; color:var(--ink-muted);"><strong>المصادر:</strong> ' + srcs + '</div></article>';
  }).join("");
  return '<div class="panel"><h3>الدروس الجامعية المحرّرة والموثّقة (' + fmtNum(u.lessons.length) + ')</h3>' + items + '</div>';
}
function renderTranscripts(u) {
  if (!u.transcripts || !u.transcripts.length) return "";
  const items = u.transcripts.map((tr) =>
    '<details class="excerpt-box"><summary><strong>' + esc(tr.name) + '</strong> — <span class="pill pill-gold">asr_draft • ' + fmtNum(tr.words) + ' كلمة</span></summary><p class="card-meta">' + esc(tr.verification_status) + '</p><div class="exam-body">' + esc(tr.text || "(تفريغ فارغ)") + '</div></details>'
  ).join("");
  return '<div class="panel"><h3>التفريغات الصوتية — مسودات ASR (' + fmtNum(u.transcripts.length) + ')</h3>' + items + '</div>';
}


function renderUnitTimelineAndMap(unitId) {
  let html = "";
  const uMaps = (DATA.maps || []).filter((m) => m.unit_id === unitId);
  if (uMaps.length) {
    html += '<div class="panel"><h3>الخريطة التاريخية للعصر</h3>' + uMaps.map((m) =>
      '<figure style="margin:0;"><img src="' + esc(m.file) + '" alt="' + esc(m.title) + '" style="width:100%; max-width:820px; border-radius:10px; border:1px solid var(--border);"/><figcaption class="card-meta" style="margin-top:6px;"><strong>' + esc(m.title) + '</strong> — ' + esc(m.era) + ' (المصدر: ' + esc(m.source) + ')</figcaption></figure>'
    ).join("") + '</div>';
  }
  const evs = (DATA.timelines || {})[unitId] || [];
  if (evs.length) {
    const rows = evs.map((ev) =>
      '<div class="excerpt-box" style="border-right:4px solid var(--gold); margin-bottom:10px;"><div class="card-top"><strong>' + esc(ev.title) + '</strong><span class="pill pill-ink">' + esc(ev.gregorian) + (ev.hijri && ev.hijri !== "—" ? " | " + esc(ev.hijri) : "") + '</span></div><p style="margin:6px 0 4px;">' + esc(ev.desc) + '</p><p class="card-meta">درجة التحقيق: ' + esc(ev.grade) + ' — المصدر: ' + esc(ev.source) + '</p></div>'
    ).join("");
    html += '<div class="panel"><h3>الخط الزمني التفاعلي المزدوج (هجري / ميلادي)</h3>' + rows + '</div>';
  }
  return html;
}
function renderAtlas() {
  const mapCards = (DATA.maps || []).map((m) =>
    '<article class="card"><div class="card-top"><span class="pill pill-olive">خريطة بعصرها</span><button class="chip" data-open-unit="' + esc(m.unit_id) + '">افتح الوحدة</button></div><h3 class="card-title">' + esc(m.title) + '</h3><p class="card-meta">' + esc(m.era) + '</p><img src="' + esc(m.file) + '" alt="' + esc(m.title) + '" style="width:100%; border-radius:8px; border:1px solid var(--border);"/><p class="card-meta">المصدر: ' + esc(m.source) + '</p></article>'
  ).join("");
  const tlEntries = Object.entries(DATA.timelines || {});
  const tlHtml = tlEntries.map(([uid, evs]) => {
    const mod = DATA.modules.find((x) => x.id === uid);
    const title = mod ? mod.title : uid;
    const items = evs.map((ev) => '<li><strong>' + esc(ev.gregorian) + (ev.hijri && ev.hijri !== "—" ? " (" + esc(ev.hijri) + ")" : "") + ':</strong> ' + esc(ev.title) + ' — ' + esc(ev.desc) + '</li>').join("");
    return '<details class="excerpt-box"><summary style="cursor:pointer;"><strong>' + esc(title) + '</strong> — <span class="pill pill-gold">' + fmtNum(evs.length) + ' محطات</span></summary><ul style="margin-top:8px;">' + items + '</ul></details>';
  }).join("");
  root.innerHTML = '<h2 class="year-heading"><span>الأطلس التاريخي (خرائط معاد رسمها حسب العصر)</span><span class="pill pill-ink">' + fmtNum((DATA.maps || []).length) + ' خرائط</span></h2><div class="module-grid">' + mapCards + '</div><h2 class="year-heading"><span>الخطوط الزمنية المزدوجة (هجري / ميلادي)</span><span class="pill pill-ink">' + fmtNum(tlEntries.length) + ' وحدات</span></h2><div class="panel">' + tlHtml + '</div>';
  root.querySelectorAll("[data-open-unit]").forEach((btn) => btn.addEventListener("click", () => setView("unit", btn.dataset.openUnit)));
}

function renderUnit(unitId) {
  const u = DATA.units[unitId];
  if (!u) { setView("tree"); return; }
  const done = state.doneUnits.has(unitId);
  const unitExams = DATA.exams.filter((e) => e.module_id === unitId);

  const officialAxesHtml = Array.isArray(u.official_axes) && u.official_axes.length
    ? '<ol>' + u.official_axes.map((ax) => '<li><strong>' + esc(ax.title) + '</strong>' + (ax.subtopics && ax.subtopics.length ? '<ul>' + ax.subtopics.map((st) => '<li>' + esc(st) + '</li>').join('') + '</ul>' : '') + '</li>').join('') + '</ol>'
    : '';
  const biblioHtml = Array.isArray(u.core_bibliography) && u.core_bibliography.length
    ? '<table><thead><tr><th>المؤلف</th><th>الكتاب / المرجع</th><th>بيانات النشر</th><th>الدور</th></tr></thead><tbody>' + u.core_bibliography.map((b) => '<tr><td>' + esc(b.author) + '</td><td><strong>' + esc(b.title) + '</strong></td><td>' + esc(b.publication) + '</td><td>' + esc(b.role || 'مرجع أساسي') + '</td></tr>').join('') + '</tbody></table>'
    : '';
  const handoutHtml = u.course_handout && Array.isArray(u.course_handout.chapters) && u.course_handout.chapters.length
    ? '<div class="excerpt-box"><div class="card-top"><strong>' + esc(u.course_handout.title || 'مطبوع الوحدة الجامعي الكامل') + '</strong><span class="pill pill-olive">' + fmtNum(u.course_handout.word_count || 0) + ' كلمة</span></div>' + (u.course_handout.intro ? '<p>' + esc(u.course_handout.intro) + '</p>' : '') + u.course_handout.chapters.map((ch) => '<details style="margin:8px 0;"><summary style="cursor:pointer;font-weight:700;color:var(--ink);">' + esc(ch.heading) + ' <span class="pill pill-ink">' + esc(ch.verification_grade || 'محقّق') + '</span></summary><div class="excerpt-text" style="margin-top:6px;">' + esc(ch.body) + '</div></details>').join('') + '</div>'
    : '';
  const studyAidsHtml = u.study_aids
    ? '<div class="excerpt-box">' +
      (u.study_aids.summary ? '<h4>ملخص تنفيذي للمراجعة</h4><p>' + esc(u.study_aids.summary) + '</p>' : '') +
      (Array.isArray(u.study_aids.glossary) && u.study_aids.glossary.length ? '<details style="margin:6px 0;"><summary style="cursor:pointer;font-weight:700;">معجم المفاهيم والمصطلحات (' + u.study_aids.glossary.length + ')</summary><ul>' + u.study_aids.glossary.map((g) => '<li><strong>' + esc(g.term) + ':</strong> ' + esc(g.def) + '</li>').join('') + '</ul></details>' : '') +
      (Array.isArray(u.study_aids.key_dates) && u.study_aids.key_dates.length ? '<details style="margin:6px 0;"><summary style="cursor:pointer;font-weight:700;">أهم التواريخ المزدوجة (' + u.study_aids.key_dates.length + ')</summary><ul>' + u.study_aids.key_dates.map((d) => '<li><strong>' + esc(d.gregorian) + (d.hijri ? ' / ' + esc(d.hijri) : '') + ':</strong> ' + esc(d.event) + '</li>').join('') + '</ul></details>' : '') +
      (Array.isArray(u.study_aids.self_test) && u.study_aids.self_test.length ? '<details style="margin:6px 0;"><summary style="cursor:pointer;font-weight:700;color:var(--olive);">اختبار ذاتي سريع (' + u.study_aids.self_test.length + ' أسئلة)</summary>' + u.study_aids.self_test.map((q, idx) => '<div style="margin:8px 0;padding:8px;border:1px solid #e2d9ca;border-radius:8px;"><strong>' + (idx+1) + '. ' + esc(q.q) + '</strong><details style="margin-top:4px;"><summary style="cursor:pointer;color:var(--accent);">عرض الجواب الصحيح</summary><p style="margin:4px 0 0;">' + esc(q.a) + '</p></details></div>').join('') + '</details>' : '') +
      '</div>'
    : '';
  const axesHtml = u.axes.length
    ? `<ul>${u.axes.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>`
    : "<p class='card-meta'>لا تتوفر محاور لهذه الوحدة في النسخة العامة بعد.</p>";

  const sectionsHtml = u.sections.length
    ? u.sections.map((s) => `
        <div class="excerpt-box">
          <div class="card-top">
            <strong>${esc(s.source_file)}</strong>
            ${badgeForGrade(s.extraction_method === "pdf_ocr" ? "ocr_draft" : s.extraction_method === "docx" ? "docx_extracted" : "pdf_text_extracted")}
          </div>
          <p class="card-meta">النوع: ${esc(s.type)} | ${fmtNum(s.words)} كلمة ${s.pages ? `| ${fmtNum(s.pages)} صفحة` : ""} — ${esc(s.verification_status)}</p>
          <div class="excerpt-text">${esc(s.excerpt)}</div>
        </div>
      `).join("")
    : "<p class='card-meta'>لا توجد مقتطفات دراسية مستخرجة بعد؛ راجع قسم الفجوات والمصادر أدناه.</p>";

  const sourcesRows = u.sources.map((s) => `
    <tr>
      <td>${esc(s.name)}</td>
      <td>${esc(s.type)}</td>
      <td>${fmtNum(s.words)}</td>
      <td>${badgeForGrade(s.verification_grade)}</td>
      <td dir="ltr"><code>${esc(s.sha256.slice(0, 12))}…</code></td>
    </tr>
  `).join("");

  const examsHtml = unitExams.length
    ? unitExams.map((e) => `
        <details class="excerpt-box">
          <summary><strong>${esc(e.title)}</strong> — <span class="pill ${e.has_answer ? "pill-gold" : "pill-ink"}">${esc(e.answer_status)}</span></summary>
          <div class="exam-body">${esc(e.content || e.prompt || "")}</div>
        </details>
      `).join("")
    : "<p class='card-meta'>لا توجد امتحانات مصنّفة لهذه الوحدة بعد.</p>";

  const gapsHtml = u.gaps.length
    ? `<ul>${u.gaps.map((g) => `<li>${esc(g)}</li>`).join("")}</ul>`
    : "<p class='card-meta'>لا فجوات حرجة مرصودة على مستوى الجرد الأولي.</p>";

  root.innerHTML = `
    <div style="display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-bottom:14px;">
      <button class="btn btn-outline" id="back-tree">→ العودة إلى شجرة المسلك</button>
      <button class="btn" id="toggle-done">${done ? "✓ مُعلَّمة كمُراجَعة (إلغاء)" : "تعليم الوحدة كمُراجَعة"}</button>
    </div>

    <div class="unit-header">
      <div class="card-top">
        <span class="pill pill-ink">${esc(u.year_label)} • ${esc(u.semester_label)} (${esc(u.semester)})</span>
        <span class="pill pill-accent">${esc(u.axis)}</span>
      </div>
      <h2 style="margin:8px 0 4px;">${esc(u.title)}</h2>
      <p class="card-meta">الأستاذ/الجهة: ${esc(u.professor)} — الحالة: ${esc(u.status)}</p>
      <div class="card-stats">
        
        <span>${fmtNum(u.stats.words)} كلمة في النص التعليمي</span>
        
        <span>${fmtNum(u.stats.exams)} امتحانات/تمارين</span>
      </div>
    </div>

    ${renderStructuredLessons(u)}${renderUnitTimelineAndMap(unitId)}${renderTranscripts(u)}<div class="panel"><h3>محاور الوحدة</h3>${officialAxesHtml || axesHtml}${biblioHtml ? '<h3 style="margin-top:14px;">البيبليوغرافيا المعتمدة (بتفاصيل النشر)</h3>' + biblioHtml : ''}${handoutHtml ? '<h3 style="margin-top:14px;">مطبوع الوحدة الجامعي الكامل</h3>' + handoutHtml : ''}${studyAidsHtml ? '<h3 style="margin-top:14px;">أدوات المراجعة والاختبار الذاتي</h3>' + studyAidsHtml : ''}</div>
    
    <div class="panel"><h3>الامتحانات والتمارين المرتبطة بالوحدة (${fmtNum(unitExams.length)})</h3>${examsHtml}</div>
    
    
  `;

  document.getElementById("back-tree").addEventListener("click", () => setView("tree"));
  document.getElementById("toggle-done").addEventListener("click", () => {
    if (state.doneUnits.has(unitId)) state.doneUnits.delete(unitId);
    else state.doneUnits.add(unitId);
    saveDone();
    renderUnit(unitId);
  });
}


function renderExamExtras(e) {
  let out = "";
  if (e.fact_check) {
    const corrs = e.fact_check.corrections.map((c) => "<li>" + esc(c) + "</li>").join("");
    out += '<div class="excerpt-box" style="background:#FFF8EB; border-right:4px solid var(--gold); margin-top:10px;"><strong>تدقيق الجواب المقترح: </strong>' + esc(e.fact_check.verdict) + '<ul style="margin:6px 0 0; padding-right:18px;">' + corrs + '</ul></div>';
  }
  if (e.is_proposed_model) {
    out += '<div style="margin:6px 0;"><span class="pill pill-gold">نموذج امتحان مقترح (ليس ورقة رسمية)</span> <span class="pill pill-ink">' + esc(e.model_format || "") + '</span> <span class="pill pill-ink">' + esc(e.session || "") + ' | ' + esc(e.duration || "ساعتان") + ' | /' + (e.points_total || 20) + '</span></div>';
  }
  if (Array.isArray(e.correction_grid) && e.correction_grid.length) {
    const rows = e.correction_grid.map((g) => '<tr><td>' + esc(g.criterion) + '</td><td style="text-align:center;font-weight:700;">' + g.points + ' ن</td><td>' + esc(g.notes || "") + '</td></tr>').join("");
    out += '<details style="margin-top:8px;"><summary style="cursor:pointer; color:var(--accent); font-weight:700;">عرض شبكة التصحيح والتنقيط (/20)</summary><table style="margin-top:6px;"><thead><tr><th>معيار التصحيح</th><th>النقطة</th><th>ملاحظات</th></tr></thead><tbody>' + rows + '</tbody></table></details>';
  }
  if (e.verified_answer) {
    if (typeof e.verified_answer === "string") {
      out += '<details style="margin-top:8px;"><summary style="cursor:pointer; color:var(--olive); font-weight:700;">عرض الجواب النموذجي المحقّق والموثّق</summary><div class="exam-body" style="background:#F3F9F6;">' + esc(e.verified_answer) + '</div></details>';
    } else {
      const srcs = (e.verified_answer.sources || []).map((s) => esc(s)).join(" • ");
      out += '<details style="margin-top:8px;"><summary style="cursor:pointer; color:var(--olive); font-weight:700;">عرض الجواب النموذجي المحقّق والموثّق (' + esc(e.verified_answer.verification_grade) + ')</summary><div class="exam-body" style="background:#F3F9F6;">' + esc(e.verified_answer.body) + '</div><p class="card-meta" style="margin-top:6px;"><strong>المصادر:</strong> ' + srcs + '</p></details>';
    }
  }
  return out;
}

function renderExams() {
  const filters = [
    ["ALL", "الكل (" + DATA.exams.length + ")"],
    ["ANSWERED", "مع جواب مقترح"],
    ["OFFICIAL", "أوراق امتحانات رسمية"],
    ["EXERCISE", "تمارين تطبيقية"]
  ];
  const filtered = DATA.exams.filter((e) => {
    if (state.examFilter === "ANSWERED") return e.has_answer;
    if (state.examFilter === "OFFICIAL") return !e.has_answer && e.exam_kind === "ورقة امتحان رسمية";
    if (state.examFilter === "EXERCISE") return e.exam_kind === "تمرين تطبيقي";
    return true;
  });

  const chips = filters.map(([k, lbl]) =>
    `<button class="chip ${state.examFilter === k ? "active" : ""}" data-ef="${k}">${lbl}</button>`
  ).join("");

  const cards = filtered.map((e) => `
    <article class="card">
      <div class="card-top">
        <span class="pill pill-ink">${esc(e.semester)} • ${esc(e.module_title)}</span>
        <span class="pill ${e.has_answer ? "pill-gold" : "pill-accent"}">${esc(e.exam_kind)}</span>
      </div>
      <h3 class="card-title">${esc(e.title)}</h3>
      <p class="card-meta">السنة الجامعية: ${esc(e.academic_year)} | ${esc(e.session)} | حالة الجواب: ${esc(e.answer_status)}</p>
      <details>
        <summary style="cursor:pointer; color:var(--accent); font-weight:600;">عرض نص الامتحان / التمرين</summary>
        <div class="exam-body">${esc(e.content || e.prompt || "")}</div>
        <p class="card-meta" style="margin-top:8px;">المصدر: ${esc(e.source_file || "—")}${e.source_sha256 ? ` — SHA-256: <code dir="ltr">${esc(String(e.source_sha256).slice(0, 12))}…</code>` : ""}</p>
      </details>
      ${renderExamExtras(e)}
    </article>
  `).join("");

  root.innerHTML = `
    <h2 class="year-heading"><span>بنك الامتحانات والتمارين الجامعية</span><span class="pill pill-ink">${fmtNum(filtered.length)} مادة</span></h2>
    <div class="filter-bar">${chips}</div>
    <div class="module-grid">${cards}</div>
  `;
  root.querySelectorAll("[data-ef]").forEach((btn) =>
    btn.addEventListener("click", () => { state.examFilter = btn.dataset.ef; render(); })
  );
}

function renderAudit() {
  const g = DATA.gaps;
  root.innerHTML = '<h2 class="year-heading">حول النسخة العامة</h2>' + renderStatsStrip() +
    '<div class="panel"><h3>الحقوق والخصوصية</h3><p>' + esc(DATA.privacy.copyright_policy) + '</p></div>' +
    '<div class="panel"><h3>وحدات قيد الاستكمال</h3><ul>' + g.modules_missing_lessons.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>';
}

function renderSearch(q) {
  const nq = normAr(q);
  const modHits = DATA.modules.filter((m) => {
    const u = DATA.units[m.id];
    const hay = normAr([m.title, m.axis, m.professor, ...u.axes, ...u.sections.map((s) => s.excerpt), ...u.sources.map((s) => s.name)].join(" "));
    return hay.includes(nq);
  });
  const examHits = DATA.exams.filter((e) => normAr(e.title + " " + e.module_title + " " + (e.content || e.prompt || "")).includes(nq));

  root.innerHTML = `
    <h2 class="year-heading"><span>نتائج البحث عن: «${esc(q)}»</span><span class="pill pill-ink">${fmtNum(modHits.length + examHits.length)} نتيجة</span></h2>
    <div class="panel">
      <h3>الوحدات المطابقة (${fmtNum(modHits.length)})</h3>
      ${modHits.length ? `<div class="module-grid">${modHits.map((m) => `
        <article class="card clickable" data-unit="${esc(m.id)}">
          <div class="card-top"><span class="pill pill-ink">${esc(m.semester)} • ${esc(m.axis)}</span></div>
          <h3 class="card-title">${esc(m.title)}</h3>
          <p class="card-meta">${esc(m.professor)} — ${fmtNum(m.stats.words)} كلمة</p>
        </article>`).join("")}</div>` : "<p class='card-meta'>لا توجد وحدات مطابقة.</p>"}
    </div>
    <div class="panel">
      <h3>الامتحانات والتمارين المطابقة (${fmtNum(examHits.length)})</h3>
      ${examHits.length ? examHits.map((e) => `
        <details class="excerpt-box" open>
          <summary><strong>${esc(e.title)}</strong> (${esc(e.module_title)})</summary>
          <div class="exam-body">${esc(String(e.content || e.prompt || "").slice(0, 700))}${String(e.content || e.prompt || "").length > 700 ? " …" : ""}</div>
        </details>`).join("") : "<p class='card-meta'>لا توجد امتحانات مطابقة.</p>"}
    </div>
  `;
  root.querySelectorAll("[data-unit]").forEach((card) =>
    card.addEventListener("click", () => { searchInput.value = ""; state.query = ""; setView("unit", card.dataset.unit); })
  );
}

function renderTopicView(topicId) {
  const t = DATA.topics[topicId];
  if (!t) { setView("tree"); return; }
  const axesHtml = (t.official_axes || []).map((ax) =>
    '<div class="excerpt-box"><strong>' + esc(ax.title) + '</strong><ul>' + (ax.subtopics || []).map((s) => '<li>' + esc(s) + '</li>').join("") + '</ul></div>'
  ).join("");
  const bibHtml = (t.core_bibliography || []).map((b) =>
    '<li><strong>' + esc(b.author) + '</strong> — <em>' + esc(b.title) + '</em> (' + esc(b.publication) + ') <span class="pill pill-ink">' + esc(b.role || "") + '</span></li>'
  ).join("");
  const chHtml = (t.course_handout?.chapters || []).map((ch) =>
    '<article class="excerpt-box" style="background:#FFF;border-right:4px solid var(--olive);"><div class="card-top"><strong>' + esc(ch.heading) + '</strong><span class="pill pill-gold">' + esc(ch.verification_grade || "") + '</span></div><p class="excerpt-text">' + esc(ch.body) + '</p></article>'
  ).join("");
  const topicExams = (DATA.exams || []).filter((e) => e.topic_id === topicId);
  const exHtml = topicExams.map((e) =>
    '<details class="excerpt-box"><summary><strong>' + esc(e.title) + '</strong> — <span class="pill pill-gold">' + esc(e.session_type || "") + ' • ' + esc(e.format || "") + '</span></summary>' +
    '<p class="card-meta">' + esc(e.notice || "") + '</p><div class="exam-body"><strong>نص السؤال:</strong><br>' + esc(e.prompt || e.content || "") + '</div>' +
    (e.verified_answer ? '<div class="exam-body" style="margin-top:8px;background:#F7FAF5;padding:10px;border-radius:8px;"><strong>عناصر الإجابة النموذجية:</strong><br>' + esc(e.verified_answer) + '</div>' : '') +
    '</details>'
  ).join("");

  root.innerHTML = `
    <div style="margin-bottom:12px;"><button class="chip" id="back-tree">← العودة إلى شجرة البرامج والمواضيع</button></div>
    <div class="panel">
      <div class="card-top"><h2 style="margin:0;">${esc(t.title)}</h2><span class="pill pill-olive">${esc(t.title_en || t.id)}</span></div>
      <p class="card-meta">${esc(t.course_handout?.intro || "")}</p>
    </div>
    ${axesHtml ? '<div class="panel"><h3>المحاور الرسمية للموضوع</h3>' + axesHtml + '</div>' : ''}
    ${chHtml ? '<div class="panel"><h3>المطبوع الجامعي الكامل</h3>' + chHtml + '</div>' : ''}
    ${bibHtml ? '<div class="panel"><h3>البيبليوغرافيا الأساسية الموثّقة</h3><ul>' + bibHtml + '</ul></div>' : ''}
    ${exHtml ? '<div class="panel"><h3>نماذج الامتحانات المقترحة (' + fmtNum(topicExams.length) + ')</h3>' + exHtml + '</div>' : ''}
  `;
  document.getElementById("back-tree").addEventListener("click", () => setView("tree"));
}

function renderPedagogy() {
  const items = DATA.historical_curricula || [];
  const cards = items.map((h) => {
    const mods = (h.modules || []).map((m) =>
      '<li><strong>' + esc(m.ar_name) + '</strong>' + (m.original_name ? ' <span dir="ltr" style="color:var(--ink-muted);">(' + esc(m.original_name) + ')</span>' : '') + '</li>'
    ).join("");
    const srcs = (h.sources || []).map((s) => '<li>' + esc(s) + '</li>').join("");
    return '<article class="panel" style="border-right:4px solid var(--gold);">' +
      '<div class="card-top"><div><h3 style="margin:0;">' + esc(h.university_ar) + '</h3>' +
      (h.university_en ? '<p class="card-meta" dir="ltr" style="text-align:right;margin:2px 0 0;">' + esc(h.university_en) + '</p>' : '') +
      '</div><div style="display:flex;gap:6px;flex-wrap:wrap;">' +
      '<span class="pill pill-ink">' + esc(h.country_ar || "") + '</span>' +
      '<span class="pill pill-gold">' + esc(h.year || h.era) + '</span>' +
      '<span class="pill pill-olive">' + esc(h.era) + '</span></div></div>' +
      (h.history_position_ar ? '<p style="margin:8px 0;padding:8px 12px;background:#F7FAF5;border-radius:8px;"><strong>موقع علم التاريخ في هذا النموذج:</strong> ' + esc(h.history_position_ar) + '</p>' : '') +
      '<p class="excerpt-text">' + esc(h.structure_notes_ar) + '</p>' +
      (mods ? '<details class="excerpt-box"><summary><strong>المواد والممارسات التكوينية (' + fmtNum(h.modules.length) + ')</strong></summary><ul>' + mods + '</ul></details>' : '') +
      (srcs ? '<details class="excerpt-box"><summary><strong>المصادر والمراجع التاريخية</strong></summary><ul>' + srcs + '</ul></details>' : '') +
    '</article>';
  }).join("");
  root.innerHTML = '<div class="panel"><h2 style="margin-top:0;">تاريخ تدريس التاريخ — كيف تشكّلت مناهج التكوين التاريخي عبر العصور؟</h2>' +
    '<p class="card-meta">مسح تاريخي مقارن لـ ' + fmtNum(items.length) + ' نماذج جامعية ومدرسية كبرى (من النظامية ببغداد والمدرسة العثمانية والجامعات الأوروبية الوسيطة إلى حلقة رانكه ببرلين ودار العلوم والجامعة المصرية 1908م ومعهد الدراسات العليا بالمغرب).</p></div>' + cards;
}

function render() {
  if (!DATA) return;
  if (state.query.trim().length >= 2) {
    renderSearch(state.query.trim());
    return;
  }
  if (state.view === "unit" && state.activeUnitId) renderUnit(state.activeUnitId);
  else if (state.view === "prog-module" && state.activeProgId && state.activeModuleId) renderProgrammeModule(state.activeProgId, state.activeModuleId);
  else if (state.view === "topic" && state.activeTopicId) renderTopicView(state.activeTopicId);
  else if (state.view === "exams") renderExams();
  else if (state.view === "atlas") renderAtlas();
  else if (state.view === "pedagogy") renderPedagogy();
  else if (state.view === "audit") renderAudit();
  else renderTree();
}

navButtons.forEach((b) => b.addEventListener("click", () => {
  searchInput.value = "";
  state.query = "";
  setView(b.dataset.view);
}));
document.getElementById("brand-home").addEventListener("click", () => {
  searchInput.value = "";
  state.query = "";
  setView("tree");
});
searchInput.addEventListener("input", (e) => {
  state.query = e.target.value;
  render();
});

function updateOnline() {
  offlinePill.textContent = navigator.onLine ? "جاهز للعمل دون إنترنت (PWA)" : "وضع دون إنترنت نشط";
}
window.addEventListener("online", updateOnline);
window.addEventListener("offline", updateOnline);
updateOnline();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

fetch("./data/bundle.json")
  .then((r) => r.json())
  .then((json) => { DATA = json; render(); })
  .catch(() => { root.innerHTML = "<p>تعذر تحميل بيانات الفهرس.</p>"; });
