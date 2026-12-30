"use strict";
const $=s=>document.querySelector(s);
const app=$("#app");
let INDEX=null, SEARCH=null;
const cache=new Map();
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function md(t){
  return esc(t).split(/\n{2,}/).map(block=>{
    const lines=block.split("\n").filter(x=>x.trim());
    if(lines.length&&lines.every(l=>/^\s*[-•]/.test(l)))
      return "<ul>"+lines.map(l=>"<li>"+inline(l.replace(/^\s*[-•]\s*/,""))+"</li>").join("")+"</ul>";
    return "<p>"+lines.map(inline).join("<br>")+"</p>";
  }).join("");
}
const inline=s=>s.replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>");
function norm(s){
  return String(s||"").toLowerCase()
    .replace(/[ً-ٰٟـ]/g,"").replace(/[إأآ]/g,"ا").replace(/ة/g,"ه")
    .replace(/ى/g,"ي").replace(/ؤ/g,"و").replace(/ئ/g,"ي")
    .replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d)).trim();
}
async function getJSON(path){
  if(cache.has(path))return cache.get(path);
  const r=await fetch(path);
  if(!r.ok)throw new Error("تعذر تحميل "+path+" ("+r.status+")");
  const j=await r.json();cache.set(path,j);return j;
}
function setNav(name){
  document.querySelectorAll("[data-nav]").forEach(a=>{
    if(a.dataset.nav===name)a.setAttribute("aria-current","page");
    else a.removeAttribute("aria-current");
  });
}
function fail(e){
  app.innerHTML=`<div class="notice" role="alert"><h2>تعذر عرض هذه الصفحة</h2>
  <p>${esc(e.message||e)}</p><p><a href="#/">عودة إلى الرئيسية</a></p></div>`;
}
const badge=(t,cls="")=>`<span class="badge ${cls}">${esc(t)}</span>`;

function home(){
  setNav("home");const s=INDEX.stats;
  app.innerHTML=`
  <section class="hero">
    <h1>بين الوثيقة والأثر</h1>
    <p>منصة جامعية عربية لتاريخ العالم وحضاراته وتراثه. كل برنامج جامعي يُعرض كما يُدرَّس في بلده وبنيته الأصلية، وكل موضوع مرجعي بمحاوره ومطبوعه وببليوغرافيته وأدوات مراجعته ونماذج امتحانات تدريبية بشبكات تصحيح. ما لم يثبت بمصدر ثانٍ موسوم «يحتاج تحققًا»، والبرنامج الناقص موسوم «جزئي».</p>
    <div class="stats" role="list" aria-label="أعداد المنصة">
      <div class="stat"><b>${s.topics}</b>موضوعًا مرجعيًا</div>
      <div class="stat"><b>${s.programmes}</b>برنامجًا جامعيًا</div>
      <div class="stat"><b>${s.countries}</b>دولة</div>
      <div class="stat"><b>${s.exams}</b>نموذج امتحان تدريبي</div>
      <div class="stat"><b>${s.maps}</b>خرائط تاريخية موثقة</div>
      <div class="stat"><b>${s.historical}</b>منهجًا في تاريخ تدريس التاريخ</div>
    </div>
    <p><a class="btn primary" href="#/topics">ابدأ بالمواضيع</a>
       <a class="btn" href="#/programmes">استكشف برامج العالم</a>
       <a class="btn" href="#/maps">الأطلس التاريخي</a></p>
  </section>
  <h2>أقسام المنصة</h2>
  <div class="grid">
    ${[["#/topics","المواضيع المرجعية","مواد مغربية ودولية (INT) بمحاور ومطبوعات وببليوغرافيا وأدوات مراجعة."],
       ["#/programmes","البرامج الجامعية","برامج التاريخ والحضارة والتراث والآثار حول العالم بصيغتها الأصلية ومصادرها."],
       ["#/exams","نماذج الامتحانات","نماذج مقترحة للتدريب على 20، بإجابات موثقة وشبكات تصحيح — ليست أوراقًا رسمية."],
       ["#/maps","الأطلس التاريخي","خرائط من بيانات جغرافية حقيقية، حدودها التاريخية تقريبية مهشّرة ومصادرها معلنة."],
       ["#/pedagogy","تاريخ تدريس التاريخ","القرويين والأزهر والسوربون وهارفارد وغيرها: متى صار التاريخ مادة مستقلة؟"],
       ["#/glossary","المعجم","مصطلحات التاريخ والتراث والآثار بتعريفات موجزة وسياقاتها."]]
      .map(([u,t,d])=>`<article class="card"><h3><a href="${u}">${t}</a></h3><p>${d}</p></article>`).join("")}
  </div>
  <h2>حالة المحتوى بصدق</h2>
  <div class="notice"><p>${esc(INDEX.status_note||"")}</p></div>`;
}

function listView(kind){
  const isTopics=kind==="topics";
  setNav(kind);
  const items=isTopics?INDEX.topics:INDEX.programmes;
  const domains=[...new Set(items.map(x=>isTopics?x.domain:x.country_ar).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"ar"));
  app.innerHTML=`<h2>${isTopics?"المواضيع المرجعية":"البرامج الجامعية حول العالم"}</h2>
  <p class="meta">${items.length} عنصرًا. ${isTopics?"المواضيع الدولية موسومة INT.":"كل برنامج بصيغته الأصلية؛ الناقص موسوم «جزئي»."}</p>
  <div class="filters">
    <label>${isTopics?"المجال":"الدولة"}<select id="f-domain"><option value="">الكل</option>
      ${domains.map(d=>`<option>${esc(d)}</option>`).join("")}</select></label>
    <label>تصفية بالاسم<input id="f-q" type="search" class="inline" placeholder="اكتب جزءًا من الاسم…"></label>
  </div>
  <p id="f-count" class="meta" aria-live="polite"></p>
  <div id="f-grid" class="grid"></div>
  <p><button id="f-more" type="button">عرض المزيد</button></p>`;
  let shown=60;
  const render=()=>{
    const dom=$("#f-domain").value,q=norm($("#f-q").value);
    const filtered=items.filter(x=>{
      const d=isTopics?x.domain:x.country_ar;
      const name=isTopics?x.title:(x.institution+" "+(x.label||"")+" "+(x.country_ar||""));
      return(!dom||d===dom)&&(!q||norm(name).includes(q));
    });
    $("#f-count").textContent=`يُعرض ${Math.min(shown,filtered.length)} من ${filtered.length}`;
    $("#f-grid").innerHTML=filtered.slice(0,shown).map(x=>isTopics?`
      <article class="card"><h3><a href="#/topic/${encodeURIComponent(x.id)}">${esc(x.title)}</a></h3>
      <p>${x.international_code?badge(x.international_code,"int"):""}${badge(x.domain||"موضوع")}
      ${x.has_handout?badge("مطبوع كامل"):badge("مطبوع قيد الإكمال","warn")}</p>
      <p class="meta">${x.exam_count||0} نموذج امتحان · ${x.word_count||0} كلمة في المطبوع</p></article>`:`
      <article class="card"><h3><a href="#/programme/${encodeURIComponent(x.id)}">${esc(x.institution)}</a></h3>
      <p>${badge(x.country_ar||"")}${x.partial?badge("جزئي","warn"):badge("موثق")}
      ${x.needs_verification?badge("يحتاج تحققًا","warn"):""}</p>
      <p class="meta">${esc(x.label||"")} ${x.city?"· "+esc(x.city):""} · مصدر: ${esc(x.source_type||"غير محدد")}</p></article>`).join("")
      ||`<p class="notice">لا نتائج مطابقة. جرّب تخفيف التصفية.</p>`;
    $("#f-more").style.display=filtered.length>shown?"":"none";
  };
  $("#f-domain").addEventListener("change",()=>{shown=60;render();});
  $("#f-q").addEventListener("input",()=>{shown=60;render();});
  $("#f-more").addEventListener("click",()=>{shown+=60;render();});
  render();
}

async function topicView(id){
  setNav("topics");
  const t=await getJSON(`./data/topic-${encodeURIComponent(id)}.json`);
  const h=t.course_handout||{},aids=t.study_aids||{};
  const exams=INDEX.exams.filter(e=>e.topic_id===id);
  document.title=t.title+" — بين الوثيقة والأثر";
  app.innerHTML=`<article class="doc">
    <p><a href="#/topics">← المواضيع</a></p>
    <h2>${esc(t.title)}</h2>
    <p>${t.international_code?badge(t.international_code,"int"):""}${badge(t.domain||"موضوع مرجعي")}
    ${h.word_count?badge("مطبوع "+h.word_count+" كلمة"):badge("المطبوع قيد الإكمال","warn")}</p>
    ${h.intro?md(h.intro):""}
    <h3>المحاور</h3>
    <ol>${(t.official_axes||[]).map(ax=>`<li><strong>${esc(ax.title)}</strong>
      ${(ax.subtopics||[]).length?`<ul>${ax.subtopics.map(s=>`<li>${esc(s)}</li>`).join("")}</ul>`:""}</li>`).join("")}</ol>
    ${(h.chapters||[]).map(c=>`<h3>${esc(c.heading)}</h3>${md(c.body)}
      ${c.verification_grade?`<p class="meta">درجة التحقق: ${esc(c.verification_grade)}</p>`:""}`).join("")}
    ${aids.summary?`<h3>خلاصة للمراجعة</h3>${md(aids.summary)}`:""}
    ${(aids.key_dates||[]).length?`<h3>تواريخ مفتاحية</h3><table><thead><tr><th>التاريخ</th><th>الحدث</th></tr></thead>
      <tbody>${aids.key_dates.map(d=>`<tr><td>${esc(d.date)}</td><td>${esc(d.event)}</td></tr>`).join("")}</tbody></table>`:""}
    ${(aids.glossary||[]).length?`<h3>مصطلحات الموضوع</h3><dl>${aids.glossary.map(g=>
      `<dt><strong>${esc(g.term)}</strong></dt><dd>${esc(g.def)}</dd>`).join("")}</dl>`:""}
    ${(aids.self_test||[]).length?`<h3>اختبر نفسك</h3><ol>${aids.self_test.map(q=>`<li>${esc(q)}</li>`).join("")}</ol>`:""}
    <h3>الببليوغرافيا الأساسية</h3>
    <ul>${(t.core_bibliography||[]).map(b=>`<li><strong>${esc(b.author)}</strong>، ${esc(b.title)}
      ${b.publication?"— "+esc(b.publication):""} ${b.role?`<span class="meta">(${esc(b.role)})</span>`:""}</li>`).join("")}</ul>
    <h3>نماذج الامتحانات (${exams.length})</h3>
    ${exams.length?`<ul>${exams.map(e=>`<li><a href="#/exam/${encodeURIComponent(e.id)}">${esc(e.title)}</a>
      <span class="meta">— ${esc(e.model_format||"نموذج مقترح")}</span></li>`).join("")}</ul>`
      :`<p class="notice">لا نماذج بعد لهذا الموضوع؛ تُضاف بعد التحقق.</p>`}
    <p class="no-print"><button type="button" id="dl-topic">تنزيل الموضوع نصًا</button>
    <button type="button" onclick="window.print()">طباعة</button></p>
  </article>`;
  $("#dl-topic").addEventListener("click",()=>{
    const text=[t.title,"",h.intro||"",...(h.chapters||[]).map(c=>c.heading+"\n"+c.body),
      "الببليوغرافيا:",...(t.core_bibliography||[]).map(b=>`- ${b.author}، ${b.title}`)].join("\n\n");
    download(id+".txt",text);
  });
}

function download(name,text){
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));
  a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}

async function programmeView(id){
  setNav("programmes");
  const p=await getJSON(`./data/programme-${encodeURIComponent(id)}.json`);
  document.title=p.institution+" — بين الوثيقة والأثر";
  const sems=Array.isArray(p.semesters)?p.semesters:Object.entries(p.semesters||{}).map(([k,v])=>({label:k,...(v||{})}));
  app.innerHTML=`<article class="doc">
    <p><a href="#/programmes">← البرامج الجامعية</a></p>
    <h2>${esc(p.institution)}</h2>
    <p>${badge(p.country_ar||"")}${p.partial?badge("جزئي","warn"):badge("موثق")}
    ${p.needs_verification?badge("يحتاج تحققًا","warn"):""}</p>
    <table><tbody>
      ${[["الدولة",p.country_ar],["المدينة",p.city],["الكلية/القسم",p.faculty_or_department_ar||p.faculty_or_department],
         ["الشهادة",p.degree_ar||p.degree],["لغة التدريس",p.language],["سنة الدليل",p.catalogue_year],
         ["نوع المصدر",p.source_type_ar||p.source_type],["أسلوب التقويم",p.assessment_style_ar]]
        .filter(([,v])=>v).map(([k,v])=>`<tr><th scope="row">${k}</th><td>${esc(v)}</td></tr>`).join("")}
    </tbody></table>
    ${p.country_note_ar?`<div class="notice"><p>${esc(p.country_note_ar)}</p></div>`:""}
    ${p.structure_notes_ar?`<h3>البنية الأصلية</h3>${md(p.structure_notes_ar)}`:""}
    ${sems.map(s=>`<h3>${esc(s.label||s.title||s.name||"فصل")}</h3>
      ${((s.units||s.modules||[]).length)?`<table><thead><tr><th>الرمز</th><th>الوحدة بأصلها</th><th>التعريب</th><th>النوع</th><th>الأرصدة</th></tr></thead>
      <tbody>${(s.units||s.modules).map(u=>`<tr><td dir="auto">${esc(u.code||"")}</td>
        <td dir="auto">${esc(u.original_name||u.title_original||u.name||"")}</td>
        <td>${esc(u.title_ar||u.arabic_name||u.name||u.title||"")}</td>
        <td>${esc(u.type||"")}</td><td>${esc(u.credits??"")}</td></tr>`).join("")}</tbody></table>`
      :`<p class="meta">وحدات هذا الفصل غير موثقة بعد — البرنامج جزئي.</p>`}`).join("")}
    <h3>المصادر</h3>
    <ul>${[...(p.urls||[]),...(p.url?[p.url]:[])].map(u=>
      `<li><a href="${esc(u)}" target="_blank" rel="noopener noreferrer" dir="ltr">${esc(u)}</a></li>`).join("")
      ||"<li>لا رابط مصدر مسجل — يحتاج تحققًا.</li>"}</ul>
  </article>`;
}

function examsView(){
  setNav("exams");
  const topics=[...new Set(INDEX.exams.map(e=>e.topic_id))];
  const titleOf=id=>(INDEX.topics.find(t=>t.id===id)||{}).title||id;
  app.innerHTML=`<h2>نماذج الامتحانات التدريبية</h2>
  <div class="notice"><p>كل نموذج <strong>مقترح للتدريب وليس ورقة امتحان رسمية</strong>، تنقيطه على 20 ومعه إجابة موثقة وشبكة تصحيح.</p></div>
  <div class="filters"><label>الموضوع<select id="e-topic"><option value="">كل المواضيع</option>
    ${topics.map(id=>`<option value="${esc(id)}">${esc(titleOf(id))}</option>`).join("")}</select></label>
    <label>تصفية<input id="e-q" type="search" class="inline" placeholder="جزء من العنوان…"></label></div>
  <p id="e-count" class="meta" aria-live="polite"></p><div id="e-grid" class="grid"></div>
  <p><button id="e-more" type="button">عرض المزيد</button></p>`;
  let shown=60;
  const done=JSON.parse(localStorage.getItem("bw-exams-done")||"[]");
  const render=()=>{
    const tp=$("#e-topic").value,q=norm($("#e-q").value);
    const f=INDEX.exams.filter(e=>(!tp||e.topic_id===tp)&&(!q||norm(e.title).includes(q)));
    $("#e-count").textContent=`يُعرض ${Math.min(shown,f.length)} من ${f.length} نموذجًا`;
    $("#e-grid").innerHTML=f.slice(0,shown).map(e=>`<article class="card">
      <h3><a href="#/exam/${encodeURIComponent(e.id)}">${esc(e.title)}</a></h3>
      <p>${badge(e.model_format||"نموذج مقترح")}${done.includes(e.id)?badge("أنجزته"):""}</p>
      <p class="meta">${esc(titleOf(e.topic_id))} · ${esc(e.duration||"")}</p></article>`).join("")
      ||`<p class="notice">لا نماذج مطابقة.</p>`;
    $("#e-more").style.display=f.length>shown?"":"none";
  };
  $("#e-topic").addEventListener("change",()=>{shown=60;render();});
  $("#e-q").addEventListener("input",()=>{shown=60;render();});
  $("#e-more").addEventListener("click",()=>{shown+=60;render();});
  render();
}

async function examView(id){
  setNav("exams");
  const e=await getJSON(`./data/exam-${encodeURIComponent(id)}.json`);
  document.title=e.title+" — بين الوثيقة والأثر";
  const ans=e.verified_answer||{};
  app.innerHTML=`<article class="doc">
    <p><a href="#/exams">← نماذج الامتحانات</a></p>
    <h2>${esc(e.title)}</h2>
    <div class="notice"><p><strong>نموذج امتحان جامعي مقترح للتدريب، وليس ورقة امتحان رسمية.</strong>
    المدة: ${esc(e.duration||"غير محددة")} · التنقيط: /${e.points_total||20}</p></div>
    <h3>نص النموذج</h3>${md(e.content)}
    <details><summary>عناصر الإجابة الموثقة وشبكة التصحيح</summary>
      ${ans.verification_grade?`<p class="meta">درجة التحقق: ${esc(ans.verification_grade)}</p>`:""}
      ${md(ans.body||"")}
      ${(e.correction_grid||[]).length?`<h4>شبكة التصحيح</h4>
      <table><thead><tr><th>المعيار</th><th>النقاط</th></tr></thead><tbody>
      ${e.correction_grid.map(g=>`<tr><td>${esc(g.criterion)}</td><td>${esc(g.points)}</td></tr>`).join("")}
      </tbody></table>`:""}
      ${(ans.sources||[]).length?`<h4>المصادر</h4><ul>${ans.sources.map(s=>`<li>${esc(s)}</li>`).join("")}</ul>`:""}
    </details>
    <p class="no-print"><button type="button" id="dl-exam">تنزيل النموذج نصًا</button>
    <button type="button" onclick="window.print()">طباعة</button>
    <button type="button" id="done-exam">علّم أنجزته</button></p>
  </article>`;
  $("#dl-exam").addEventListener("click",()=>download(id+".txt",
    [e.title,"نموذج مقترح للتدريب — ليس ورقة رسمية","",e.content,"","عناصر الإجابة الموثقة:",ans.body||""].join("\n")));
  $("#done-exam").addEventListener("click",ev=>{
    const done=new Set(JSON.parse(localStorage.getItem("bw-exams-done")||"[]"));
    done.add(id);localStorage.setItem("bw-exams-done",JSON.stringify([...done]));
    ev.target.textContent="سُجّل إنجازك على هذا الجهاز ✓";
  });
}

function mapsView(){
  setNav("maps");
  app.innerHTML=`<h2>الأطلس التاريخي</h2>
  <p>خرائط متجهية من بيانات جغرافية حقيقية (Natural Earth، ملك عام). الحدود والمسالك التاريخية
  <strong>تقريبية مهشّرة</strong> وموسومة بذلك، ولكل خريطة مصدرها وبديلها النصي والجدولي.</p>
  <div class="grid">${INDEX.maps.map(m=>`<article class="card">
    <h3><a href="#/map/${encodeURIComponent(m.id)}">${esc(m.title)}</a></h3>
    <p class="meta">${esc(m.era)}</p>
    <img src="./maps/${esc(m.id)}.svg" alt="معاينة: ${esc(m.desc)}" loading="lazy" width="640" height="442">
  </article>`).join("")}</div>`;
}

function mapView(id){
  setNav("maps");
  const m=INDEX.maps.find(x=>x.id===id);
  if(!m)throw new Error("خريطة غير موجودة");
  document.title=m.title+" — بين الوثيقة والأثر";
  app.innerHTML=`<article>
    <p><a href="#/maps">← الأطلس التاريخي</a></p>
    <h2>${esc(m.title)}</h2><p class="meta">${esc(m.era)}</p>
    <figure class="map-figure">
      <img src="./maps/${esc(m.id)}.svg" alt="${esc(m.desc)}" width="1100" height="760">
      <figcaption class="meta">${esc(m.source)}<br>${esc(m.confidence)}</figcaption>
    </figure>
    <p class="map-tools"><a class="btn" href="./maps/${esc(m.id)}.svg" target="_blank" rel="noopener">فتح بحجم كامل للتكبير</a> <a class="btn" href="./maps/${esc(m.id)}.svg" download>تنزيل الخريطة SVG</a>
    <button type="button" onclick="window.print()">طباعة</button></p>
    <h3>البديل النصي والجدولي</h3><p>${esc(m.desc)}</p>
    ${(m.places||[]).length?`<table><thead><tr><th>الموضع</th><th>خط الطول</th><th>خط العرض</th></tr></thead>
    <tbody>${m.places.map(p=>`<tr><td>${esc(p.name)}</td><td dir="ltr">${p.lon}</td><td dir="ltr">${p.lat}</td></tr>`).join("")}</tbody></table>`:""}
    ${(m.regions||[]).length?`<p>النطاقات التقريبية: ${m.regions.map(esc).join("، ")}.</p>`:""}
    ${(m.routes||[]).length?`<p>المسالك التقريبية: ${m.routes.map(esc).join("، ")}.</p>`:""}
  </article>`;
}

async function pedagogyView(){
  setNav("pedagogy");
  const list=await getJSON("./data/historical.json");
  app.innerHTML=`<h2>تاريخ تدريس التاريخ</h2>
  <p>مناهج تاريخية قديمة كما دُرّست في مؤسساتها: هل كان التاريخ مادة مستقلة أم ضمن غيره؟ المختلف فيه موسوم «يحتاج تحققًا».</p>
  <ol class="timeline">${list.map(h=>`<li>
    <h3>${esc(h.university_ar)} <span class="meta">— ${esc(h.country_ar||"")} · ${esc(h.year||h.era||"")}</span></h3>
    ${h.history_position_ar?md(h.history_position_ar):""}
    ${h.structure_notes_ar?md(h.structure_notes_ar):""}
    <p class="meta">نوع المصدر: ${esc(h.source_type||"غير محدد")}
    ${(h.urls||[]).map(u=>`· <a href="${esc(u)}" target="_blank" rel="noopener noreferrer" dir="ltr">المصدر</a>`).join("")}</p>
  </li>`).join("")}</ol>`;
}

async function glossaryView(){
  setNav("glossary");
  const g=await getJSON("./data/glossary.json");
  app.innerHTML=`<h2>المعجم</h2><p class="meta">${g.length} مصطلحًا من مواضيع المنصة.</p>
  <div class="filters"><label>تصفية<input id="g-q" type="search" class="inline" placeholder="مصطلح…"></label></div>
  <div id="g-list"></div>`;
  const render=()=>{
    const q=norm($("#g-q").value);
    const f=g.filter(x=>!q||norm(x.term+" "+x.def).includes(q)).slice(0,200);
    $("#g-list").innerHTML=f.length?`<dl>${f.map(x=>`<dt><strong>${esc(x.term)}</strong>
      ${x.original?`<span dir="auto" class="meta">(${esc(x.original)})</span>`:""}</dt>
      <dd>${esc(x.def)} ${x.topic?`<a href="#/topic/${encodeURIComponent(x.topic)}">في سياقه</a>`:""}</dd>`).join("")}</dl>`
      :`<p class="notice">لا مصطلح مطابق.</p>`;
  };
  $("#g-q").addEventListener("input",render);render();
}

function aboutView(){
  setNav("about");
  app.innerHTML=`<article class="doc"><h2>المنهج والمصادر</h2>
  <h3>المبادئ</h3>
  <ul>
    <li>كل برنامج جامعي يُعرض كما يُدرَّس في بلده: الدولة، الجامعة، البرنامج، سنواته بتسمياتها الأصلية، وحداته وتقويمه. لا تأطير مغربي للبرامج العالمية.</li>
    <li>الشمول: كل الدول التي يمكن الوصول إلى برامجها، والبرامج القريبة (آثار، تراث، كلاسيكيات، تاريخ فن، متاحف، أرشيف، مصريات، آشوريات، حضارة إسلامية).</li>
    <li>لا رقم ولا تاريخ ولا اسم دون مصدر. ما لم يثبت بمصدر ثانٍ موسوم «يحتاج تحققًا»، والبرنامج الناقص موسوم «جزئي»، ونوع كل مصدر مذكور.</li>
    <li>التعريب الأكاديمي مع بقاء العنوان الأصلي بلغته، ومعجم موحد بالمصطلح الأصلي ومقابله وسياقه.</li>
    <li>الامتحانات نماذج مقترحة للتدريب، ليست أوراقًا رسمية، بشبكات تصحيح وإجابات موثقة.</li>
    <li>لا إعادة نشر حرفية لمواد محمية؛ صياغة أصلية ونسبة وإحالة. لا أسماء طلبة ولا وثائق شخصية.</li>
  </ul>
  <h3>حالة المحتوى</h3><p>${esc(INDEX.status_note||"")}</p>
  <h3>الخرائط</h3>
  <p>الساحل والأنهار ومراكز الدول من Natural Earth (ملك عام). النطاقات والمسالك التاريخية تقريبية مهشّرة من مصادرها المسماة في كل خريطة، ولا تُقرأ حدودًا مساحية. لا حدود حديثة صامتة في الخرائط التاريخية.</p>
  <h3>الخصوصية</h3>
  <p>لا حسابات ولا تتبع. تقدمك يُحفظ في متصفحك فقط. النسخة العامة منقّاة من المواد المحمية والشخصية.</p>
  </article>`;
}

async function searchView(q){
  setNav("");
  if(!SEARCH)SEARCH=await getJSON("./data/search.json");
  const nq=norm(q),terms=nq.split(/\s+/).filter(Boolean);
  const hits=SEARCH.map(x=>{
    const hay=norm(x.t+" "+(x.s||""));
    let score=0;
    for(const t of terms){if(hay.includes(t))score+=hay.startsWith(t)?3:1;}
    return{...x,score};
  }).filter(x=>x.score>=terms.length).sort((a,b)=>b.score-a.score).slice(0,80);
  app.innerHTML=`<h2>نتائج البحث عن «${esc(q)}»</h2>
  <p class="meta">${hits.length} نتيجة. البحث يطبّع الهمزات والتاء المربوطة والأرقام المشرقية.</p>
  ${hits.length?`<div class="grid">${hits.map(h=>`<article class="card">
    <h3><a href="${esc(h.u)}">${esc(h.t)}</a></h3><p>${badge(h.k)}</p>
    ${h.s?`<p class="meta">${esc(h.s.slice(0,160))}…</p>`:""}</article>`).join("")}</div>`
    :`<p class="notice">لا نتائج. جرّب كلمة أقصر أو اسمًا آخر للمفهوم.</p>`}`;
}

async function route(){
  try{
    if(!INDEX)INDEX=await getJSON("./data/index.json");
    const hash=location.hash.replace(/^#\/?/,"");
    const [view,arg]=hash.split("/");
    document.title="بين الوثيقة والأثر — منصة جامعية لتاريخ العالم وحضاراته وتراثه";
    if(!view)home();
    else if(view==="topics")listView("topics");
    else if(view==="topic")await topicView(decodeURIComponent(arg||""));
    else if(view==="programmes")listView("programmes");
    else if(view==="programme")await programmeView(decodeURIComponent(arg||""));
    else if(view==="exams")examsView();
    else if(view==="exam")await examView(decodeURIComponent(arg||""));
    else if(view==="maps")mapsView();
    else if(view==="map")mapView(decodeURIComponent(arg||""));
    else if(view==="pedagogy")await pedagogyView();
    else if(view==="glossary")await glossaryView();
    else if(view==="about")aboutView();
    else if(view==="search")await searchView(decodeURIComponent(arg||""));
    else fail(new Error("صفحة غير موجودة"));
    $("#main").focus({preventScroll:true});window.scrollTo(0,0);
  }catch(e){fail(e);}
}
function doSearch(){
  const q=$("#global-search").value.trim();
  if(q)location.hash="#/search/"+encodeURIComponent(q);
}
$("#search-btn").addEventListener("click",doSearch);
$("#global-search").addEventListener("keydown",e=>{if(e.key==="Enter")doSearch();});
document.addEventListener("keydown",e=>{
  if(e.key==="/"&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){
    e.preventDefault();$("#global-search").focus();
  }
});
const themeBtn=$("#theme-btn"),fontBtn=$("#font-btn");
function applyPrefs(){
  const dark=localStorage.getItem("bw-theme")==="dark";
  document.documentElement.dataset.theme=dark?"dark":"light";
  themeBtn.setAttribute("aria-pressed",dark);themeBtn.textContent=dark?"الوضع النهاري":"الوضع الليلي";
  const big=localStorage.getItem("bw-font")==="big";
  document.documentElement.classList.toggle("big",big);
  fontBtn.setAttribute("aria-pressed",big);
}
themeBtn.addEventListener("click",()=>{
  localStorage.setItem("bw-theme",document.documentElement.dataset.theme==="dark"?"light":"dark");applyPrefs();
});
fontBtn.addEventListener("click",()=>{
  localStorage.setItem("bw-font",document.documentElement.classList.contains("big")?"normal":"big");applyPrefs();
});
applyPrefs();
window.addEventListener("hashchange",route);
route();
if("serviceWorker" in navigator&&location.protocol.startsWith("http")){
  navigator.serviceWorker.register("./sw.js").catch(()=>{});
}
