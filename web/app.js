"use strict";
const $=s=>document.querySelector(s);
const app=$("#app");
const cache=new Map();
let META=null;

function esc(x){return String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function safeUrl(u){u=String(u||"").trim();return /^https?:\/\/[^\s"'<>]+$/.test(u)?u:"";}
function extLink(u,label){const s=safeUrl(u);return s?`<a href="${esc(s)}" rel="noopener" target="_blank">${esc(label||s)}</a>`:"";}
const store={
  get(k,d){try{const v=localStorage.getItem("bw-"+k);return v?JSON.parse(v):d;}catch(e){return d;}},
  set(k,v){try{localStorage.setItem("bw-"+k,JSON.stringify(v));}catch(e){}}
};
async function fetchJSON(path){
  if(cache.has(path))return cache.get(path);
  const r=await fetch(path);
  if(!r.ok)throw new Error("تعذر تحميل "+path+" ("+r.status+")");
  const j=await r.json();cache.set(path,j);return j;
}
function announce(msg){const el=$("#live-status");if(el)el.textContent=msg;}
function setTitle(t){document.title=(t?t+" | ":"")+"بين الوثيقة والأثر";}
function render(html,title,focus=true){
  app.innerHTML=html;setTitle(title);
  document.querySelectorAll(".main-nav a").forEach(a=>{
    const seg=(location.hash.split("/")[1]||"").split("?")[0];
    const href=a.getAttribute("href").replace("#/","");
    if(href===seg||(seg===""&&href===""))a.setAttribute("aria-current","page");
    else a.removeAttribute("aria-current");
  });
  if(focus){const h=app.querySelector("h1");if(h){h.setAttribute("tabindex","-1");h.focus({preventScroll:true});}window.scrollTo(0,0);}
}
function errorView(err){
  render(`<h1>تعذر عرض الصفحة</h1><div class="notice notice-warn"><p>${esc(err.message||err)}</p>
  <p>تحقق من الاتصال ثم أعد المحاولة. الصفحات التي فتحتها سابقًا قد تكون متاحة دون اتصال.</p></div>
  <div class="actions"><button type="button" data-action="reload">إعادة المحاولة</button><a class="btn" href="#/">الرئيسية</a></div>`,"خطأ");
}
function badge(status){
  if(!status)return "";
  const cls=status.includes("يحتاج")||status.includes("جزئي")?"badge badge-warn":"badge badge-ok";
  return `<span class="${cls}">${esc(status)}</span>`;
}
function downloadFile(name,content,type){
  const blob=new Blob([content],{type:type||"text/markdown;charset=utf-8"});
  const url=URL.createObjectURL(blob);const a=document.createElement("a");
  a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),4000);announce("بدأ تنزيل "+name);
}
async function sharePage(title){
  const url=location.href;
  try{
    if(navigator.share){await navigator.share({title,url});}
    else{await navigator.clipboard.writeText(url);announce("نُسخ رابط الصفحة");}
  }catch(e){/* user cancelled */}
}
async function copyText(text,msg){
  try{await navigator.clipboard.writeText(text);announce(msg||"نُسخ النص");}
  catch(e){announce("تعذر النسخ في هذا المتصفح");}
}

/* ---------- Arabic search ---------- */
function norm(s){
  return String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g,d=>"۰۱۲۳۴۵۶۷۸۹".indexOf(d))
    .replace(/[\u064B-\u065F\u0670\u0640]/g,"")
    .replace(/[إأآٱ]/g,"ا").replace(/ى/g,"ي").replace(/ؤ/g,"و").replace(/ئ/g,"ي")
    .replace(/ة/g,"ه").replace(/[^a-z0-9\u0600-\u06FF]+/g," ").trim();
}
function stem(w){
  let x=w;
  if(x.length>4&&x.startsWith("ال"))x=x.slice(2);
  if(x.length>4&&x.startsWith("وال"))x=x.slice(3);
  if(x.length>5&&/(ات|ون|ين|ان)$/.test(x))x=x.slice(0,-2);
  return x;
}
const SYN={"امتحان":["اختبار","نموذج"],"اختبار":["امتحان","نموذج"],"برنامج":["جامعه","دراسه"],
 "جامعه":["برنامج","كليه"],"خريطه":["اطلس"],"مصطلح":["معجم","تعريف"],"مغرب":["المغرب"],
 "اندلس":["الاندلس"],"وثيقه":["نص","مصدر"],"وحده":["مقرر"],"مقرر":["وحده"],
 "موريتانيا":["موريطانيا"],"بلوخ":["بلوك"],"مسكوكات":["نميات"],"اقطاع":["فيوداليه"],
 "university":["universidad","universiteit","universite","universitat","uniwersytet","universidade","universita","univerzita","universitet"],
 "universidad":["university"],"universiteit":["university"],"universite":["university"],
 "history":["historia","geschiedenis","histoire","geschichte","storia","historia","tripos"],
 "historia":["history"],"geschiedenis":["history"],"histoire":["history"],
 "ba":["bachelor","licenciatura","tripos"],"bachelor":["ba","licenciatura"]};
const STOP=new Set(["de","la","el","the","of","von","di","du","des","le","les","en","a","في","من","الى","علي"]);
function queryTerms(q){
  return norm(q).split(" ").filter(w=>w&&!STOP.has(w)).map(w=>({raw:w,stem:stem(w),
    alts:[w,stem(w),...(SYN[stem(w)]||[]),...(SYN[w]||[])]}));
}
function searchEntries(entries,q){
  const terms=queryTerms(q);
  if(!terms.length||norm(q).replace(/ /g,"").length<2)return[];
  const phrase=norm(q);
  const intent=terms.some(t=>["امتحان","اختبار"].includes(t.stem))?"نموذج امتحان":
    terms.some(t=>["خريطه","اطلس"].includes(t.stem))?"خريطة":
    terms.some(t=>["مصطلح","معجم"].includes(t.stem))?"مصطلح":
    terms.some(t=>["برنامج","جامعه"].includes(t.stem))?"برنامج جامعي":null;
  const scored=[];
  for(const e of entries){
    const title=norm(e.t),snip=norm(e.s),alias=norm(e.a);
    const titleStems=title.split(" ").map(stem).join(" ");
    let score=0,matched=0;
    for(const t of terms){
      let best=0;
      for(const alt of t.alts){
        const a=stem(alt);
        if(title===alt||title===a)best=Math.max(best,30);
        else if(title.startsWith(alt+" ")||title.startsWith(a+" "))best=Math.max(best,18);
        else if((" "+title+" ").includes(" "+alt+" ")||(" "+titleStems+" ").includes(" "+a+" "))best=Math.max(best,14);
        else if(title.includes(alt)||titleStems.includes(a))best=Math.max(best,9);
        else if(alias.includes(alt)||alias.includes(a))best=Math.max(best,7);
        else if(snip.includes(alt)||snip.includes(a))best=Math.max(best,4);
      }
      if(best>0){matched++;score+=best;}
    }
    if(matched<terms.length)continue;
    if(phrase&&title.includes(phrase))score+=25;
    if(intent&&e.k===intent)score+=12;
    if(e.k==="وحدة جامعية")score-=8;
    if(e.k==="موضوع"||e.k==="برنامج جامعي")score+=4;
    scored.push({e,score});
  }
  scored.sort((x,y)=>y.score-x.score||x.e.t.localeCompare(y.e.t,"ar"));
  return scored;
}
function highlight(text,q){
  let out=esc(text);
  for(const t of queryTerms(q)){
    if(t.raw.length<3)continue;
    const re=new RegExp("("+t.raw.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+")","gi");
    out=out.replace(re,"<mark>$1</mark>");
  }
  return out;
}

/* ---------- routing helpers ---------- */
function parseHash(){
  const raw=location.hash.replace(/^#/,"")||"/";
  const [path,qs]=raw.split("?");
  return {parts:path.split("/").filter(Boolean).map(decodeURIComponent),
          params:new URLSearchParams(qs||"")};
}
function pager(base,page,pages,params){
  if(pages<=1)return "";
  const mk=p=>{const q=new URLSearchParams(params);q.set("page",p);return `#/${base}?${q}`;};
  return `<nav class="pager" aria-label="صفحات النتائج">
    ${page>1?`<a class="btn" href="${mk(page-1)}">السابق</a>`:""}
    <span>صفحة ${page} من ${pages}</span>
    ${page<pages?`<a class="btn" href="${mk(page+1)}">التالي</a>`:""}</nav>`;
}
function paginate(list,page,per){
  const pages=Math.max(1,Math.ceil(list.length/per));
  const p=Math.min(Math.max(1,page||1),pages);
  return {items:list.slice((p-1)*per,p*per),page:p,pages};
}

/* ---------- views ---------- */
async function homeView(){
  const s=META.stats,last=store.get("last",null);
  const maps=META.maps.slice(0,4).map(m=>`<article class="card map-card">
    <img class="map-thumb" src="${esc(m.file)}" alt="معاينة: ${esc(m.title)}" loading="lazy" width="640" height="400">
    <h3><a href="#/map/${esc(m.id)}">${esc(m.title)}</a></h3><p class="muted">${esc(m.era)}</p></article>`).join("");
  render(`
  <section class="hero">
    <h1>بين الوثيقة والأثر</h1>
    <p class="lead">منصة جامعية لتاريخ العالم وحضاراته وتراثه: بطاقات مرجعية بمحاور وببليوغرافيا،
    نماذج امتحان تدريبية بشبكات تصحيح على 20، برامج جامعية من بلدان العالم ببنيتها الأصلية ووحداتها،
    أطلس تاريخي بمصادر ودرجات ثقة، تاريخ تدريس التاريخ، ومعجم بالمصطلح الأصلي وسياقه.</p>
    <div class="actions">
      <a class="btn btn-primary" href="#/topics">ابدأ بالمواضيع</a>
      <a class="btn" href="#/exams">تدرّب على الامتحانات</a>
      <a class="btn" href="#/programmes">استكشف البرامج الجامعية</a>
    </div>
    ${last?`<p>أكمل من حيث توقفت: <a href="${esc(last.url)}">${esc(last.title)}</a></p>`:""}
  </section>
  <div class="stats" aria-label="أعداد المنصة">
    <div class="stat"><b>${s.topics}</b>موضوعًا مرجعيًا</div>
    <div class="stat"><b>${s.exams}</b>نموذج امتحان تدريبي</div>
    <div class="stat"><b>${s.programmes}</b>برنامجًا في ${s.countries} بلدًا/إقليمًا</div>
    <div class="stat"><b>${Number(s.units).toLocaleString("ar")}</b>وحدة جامعية</div>
    <div class="stat"><b>${s.maps}</b>خرائط</div>
    <div class="stat"><b>${s.glossary}</b>مصطلحًا في المعجم</div>
  </div>
  <div class="notice"><strong>حالة النسخة:</strong> ${esc(META.status_note)}</div>
  <h2>مسارات بحسب حاجتك</h2>
  <div class="grid">
    <article class="card"><h3>طالب يستعد لامتحان</h3><p>بطاقة الموضوع ومحاورها، ثم نماذج تدريبية بشبكة تصحيح، واختبار ذاتي بعناصر إجابة، وطباعة أو تنزيل.</p><span class="spacer"></span><a class="btn" href="#/exams">إلى الامتحانات</a></article>
    <article class="card"><h3>باحث يقارن البرامج</h3><p>برامج العالم ببنيتها الأصلية: سنوات وفصول ووحدات برموزها وعناوينها الأصلية وتعريبها، مع نوع المصدر وسنة الدليل وحالة التحقق.</p><span class="spacer"></span><a class="btn" href="#/programmes">إلى البرامج</a></article>
    <article class="card"><h3>أستاذ يبني مقررًا</h3><p>محاور وببليوغرافيا وأدوات مراجعة، وتاريخ تدريس التاريخ في حضارات وجامعات مختلفة، وخرائط ببدائل نصية للطباعة والعرض.</p><span class="spacer"></span><a class="btn" href="#/pedagogy">تاريخ تدريس التاريخ</a></article>
  </div>
  <h2>من الأطلس</h2><div class="grid">${maps}</div>
  <p><a href="#/maps">كل الخرائط الثماني بمفاتيحها وبدائلها النصية</a></p>
  `,"");
}

async function topicsView(params){
  const topics=await fetchJSON("./data/topics-index.json");
  const q=params.get("q")||"",sort=params.get("sort")||"title",page=+params.get("page")||1;
  let list=topics.filter(t=>!q||norm(t.title+" "+(t.domain||"")+" "+(t.international_code||"")).includes(norm(q)));
  if(sort==="depth")list=[...list].sort((a,b)=>b.word_count-a.word_count);
  else if(sort==="exams")list=[...list].sort((a,b)=>b.exam_count-a.exam_count);
  else list=[...list].sort((a,b)=>a.title.localeCompare(b.title,"ar"));
  const {items,page:p,pages}=paginate(list,page,24);
  const cards=items.map(t=>`<article class="card">
    <h2><a href="#/topic/${esc(t.id)}">${esc(t.title)}</a></h2>
    <p class="muted">${esc(t.domain||"")}${t.international_code?" · "+esc(t.international_code):""}</p>
    <p>${badge(t.handout_level_ar)} <span class="badge">${t.word_count} كلمة</span> <span class="badge">${t.exam_count} نموذج امتحان</span></p>
  </article>`).join("");
  render(`<h1>المواضيع المرجعية (${list.length})</h1>
  <p>بطاقات بصياغة أصلية متفاوتة العمق وموسومة بعمقها الفعلي؛ الموجزة تُستكمل ولا تُقدَّم مطبوعًا كاملًا.</p>
  <form class="toolbar" data-filter-form="topics">
    <label>بحث<input type="search" name="q" value="${esc(q)}" placeholder="عنوان أو مجال أو رمز INT"></label>
    <label>ترتيب<select name="sort">
      <option value="title"${sort==="title"?" selected":""}>العنوان</option>
      <option value="depth"${sort==="depth"?" selected":""}>عمق البطاقة</option>
      <option value="exams"${sort==="exams"?" selected":""}>عدد الامتحانات</option></select></label>
    <button type="submit">تطبيق</button>
  </form>
  ${items.length?`<div class="grid">${cards}</div>`:`<div class="notice">لا موضوع يطابق «${esc(q)}». جرّب كلمة أقصر أو تصفح الكل.</div>`}
  ${pager("topics",p,pages,params)}`,"المواضيع");
  announce(list.length+" موضوعًا");
}

function listOrEmpty(arr,fn){return (arr&&arr.length)?arr.map(fn).join(""):"";}
async function topicView(id){
  const [t,exams]=await Promise.all([fetchJSON("./data/topic-"+id+".json"),fetchJSON("./data/exams-index.json")]);
  store.set("last",{url:"#\/topic/"+id,title:t.title});
  const h=t.course_handout||{},aids=t.study_aids||{};
  const read=store.get("readTopics",[]).includes(id);
  const axes=listOrEmpty(t.official_axes,a=>`<li><strong>${esc(a.title)}</strong>${
    a.subtopics&&a.subtopics.length?`<ul>${a.subtopics.map(s=>`<li>${esc(s)}</li>`).join("")}</ul>`:""}</li>`);
  const chapters=listOrEmpty(h.chapters,c=>`<section><h3>${esc(c.title)}</h3><p>${esc(c.body)}</p></section>`);
  const bib=listOrEmpty(t.core_bibliography,b=>`<li>${esc(b.author)}، <cite>${esc(b.title)}</cite>${b.publication?" ("+esc(b.publication)+")":""}${b.role?" — "+esc(b.role):""}</li>`);
  const dates=listOrEmpty(aids.key_dates,d=>`<li><strong>${esc(d.date)}</strong> — ${esc(d.event)}</li>`);
  const gloss=listOrEmpty(aids.glossary,g=>`<li><strong>${esc(g.term)}</strong>: ${esc(g.def)}</li>`);
  const self=listOrEmpty(aids.self_test,s=>`<details><summary>${esc(s.q||s.question)}</summary><p>${esc(s.answer_elements||s.a||s.answer||"عناصر إجابة قيد الإعداد — راجع خلاصة الدرس وببليوغرافيته.")}</p></details>`);
  const myExams=exams.filter(e=>e.topic_id===id);
  const objectives=(t.learning_objectives&&t.learning_objectives.length?t.learning_objectives:
    (t.official_axes||[]).slice(0,4).map(a=>"أن تشرح وتحلّل: "+String(a.title).replace(/^\d+[.)]\s*/,"")));
  const completeness=[
    ["أهداف تعلم صريحة",(t.learning_objectives||[]).length>0],["محاور",!!axes],["شرح مرجعي",(h.chapters||[]).length>0],
    ["خط زمني/تواريخ",!!dates],["مصطلحات",!!gloss],["خلاصة مراجعة",!!aids.summary],
    ["اختبار ذاتي بعناصر إجابة حاضرة",(aids.self_test||[]).some(s=>s.answer_elements||s.a)],
    ["نماذج امتحان وتصحيح",myExams.length>0],
    ["ببليوغرافيا",!!bib],["سجل مصادر وحالة حقوق",!!(t.sources_note||(t.sources||[]).length)]];
  const doneCount=completeness.filter(x=>x[1]).length;
  const relatedMaps=(META.maps||[]).filter(m=>(t.map_ids||[]).includes(m.id));
  render(`<p><a href="#/topics">المواضيع</a> / ${esc(t.domain||"")}</p>
  <h1>${esc(t.title)}</h1>
  <p>${badge(t.handout_level_ar)} <span class="badge">${h.word_count||0} كلمة</span>
     <span class="badge">${esc(t.review_status_ar||"قيد المراجعة التخصصية")}</span>
     ${t.international_code?`<span class="badge">${esc(t.international_code)}</span>`:""}</p>
  <div class="actions">
    <button type="button" data-action="toggle-read" data-id="${esc(id)}">${read?"أُلغي وسم القراءة":"وسم كمقروء"}</button>
    <button type="button" data-action="download-topic" data-id="${esc(id)}">تنزيل البطاقة (Markdown)</button>
    <button type="button" data-action="print">طباعة</button>
    <button type="button" data-action="share" data-title="${esc(t.title)}">مشاركة الرابط</button>
    <a class="btn" href="#/exams?topic=${esc(id)}">نماذج امتحان هذا الموضوع (${myExams.length})</a>
  </div>
  <div class="notice"><strong>عناصر الدرس الحاضرة للمراجعة داخل الصفحة: ${doneCount}/${completeness.length} (الحضور لا يعني اكتمال العمق أو المراجعة التخصصية)</strong>
    <ul>${completeness.map(([label,ok])=>`<li>${ok?"✓":"○ فجوة:"} ${esc(label)}</li>`).join("")}</ul>
    <p class="muted">المصادر والملفات: ما تسمح رخصته يُضمَّن هنا للقراءة والتنزيل؛ المحمي أو غير المأذون لا يُعاد نشره عامًا، بل درس أصلي وبيانات مصدره ورابطه الأصلي وحالة حقوقه في الببليوغرافيا أدناه.</p></div>
  <form class="toolbar" data-lesson-search>
    <label>بحث داخل هذا الدرس<input type="search" name="lq" placeholder="كلمة أو اسم أو تاريخ"></label>
    <button type="submit">ابحث في الدرس</button><span data-lesson-count aria-live="polite"></span>
  </form>
  ${objectives.length?`<h2>أهداف التعلم</h2><ul>${objectives.map(o=>`<li>${esc(o)}</li>`).join("")}</ul>`:""}
  ${h.intro?`<p class="lead">${esc(h.intro)}</p>`:""}
  ${relatedMaps.length?`<h2>خرائط الدرس</h2><div class="grid">${relatedMaps.map(m=>`<article class="card map-card"><img class="map-thumb" src="${esc(m.file)}" alt="معاينة: ${esc(m.title)}" loading="lazy"><h3><a href="#/map/${esc(m.id)}">${esc(m.title)}</a></h3></article>`).join("")}</div>`:""}
  ${axes?`<h2>المحاور</h2><ol>${axes}</ol>`:""}
  ${chapters?`<h2>البطاقة المرجعية</h2>${chapters}`:""}
  ${aids.summary?`<h2>خلاصة للمراجعة</h2><p>${esc(aids.summary)}</p>`:""}
  ${dates?`<h2>تواريخ مفتاحية</h2><ul class="timeline">${dates}</ul>`:""}
  ${gloss?`<h2>مصطلحات الموضوع</h2><ul>${gloss}</ul>`:""}
  ${self?`<h2>اختبار ذاتي بعناصر إجابة</h2>${self}`:""}
  ${bib?`<h2>ببليوغرافيا أساسية</h2><ul>${bib}</ul>`:""}
  ${t.sources_note?`<div class="notice"><strong>المصادر وحالة التحقق:</strong> ${esc(t.sources_note)}</div>`:""}
  `,t.title);
}

async function programmesView(params){
  const progs=await fetchJSON("./data/programmes-index.json");
  const q=params.get("q")||"",country=params.get("country")||"",status=params.get("status")||"",
        sort=params.get("sort")||"country",page=+params.get("page")||1;
  const countries=[...new Set(progs.map(p=>p.country_ar).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"ar"));
  let list=progs.filter(p=>
    (!country||p.country_ar===country)&&
    (!status||(status==="partial"?p.partial:status==="verify"?p.needs_verification:!p.partial&&!p.needs_verification))&&
    (!q||norm([p.institution,p.institution_original,p.label,p.country_ar,p.city].join(" ")).includes(norm(q))));
  if(sort==="units")list=[...list].sort((a,b)=>b.unit_count-a.unit_count);
  else if(sort==="name")list=[...list].sort((a,b)=>a.institution.localeCompare(b.institution,"ar"));
  else list=[...list].sort((a,b)=>(a.country_ar||"").localeCompare(b.country_ar||"","ar")||a.institution.localeCompare(b.institution,"ar"));
  const compare=store.get("compare",[]);
  const {items,page:p,pages}=paginate(list,page,24);
  const cards=items.map(x=>`<article class="card">
    <h2><a href="#/programme/${esc(x.id)}">${esc(x.institution)}</a></h2>
    ${x.institution_original?`<p class="muted" dir="ltr" lang="en">${esc(x.institution_original)}</p>`:""}
    <p>${esc(x.country_ar||"")}${x.city?" — "+esc(x.city):""}</p>
    <p class="muted">${esc(x.label||"")}</p>
    <p>${badge(x.status_ar)} <span class="badge">${x.unit_count} وحدة</span> <span class="badge">${esc(x.source_type||"")}</span></p>
    <span class="spacer"></span>
    <label><input type="checkbox" data-compare="${esc(x.id)}"${compare.includes(x.id)?" checked":""}> أضف للمقارنة (حتى 3)</label>
  </article>`).join("");
  render(`<h1>البرامج الجامعية (${list.length})</h1>
  <p>كل برنامج كما يُدرَّس في بلده: بنيته الأصلية ووحداته بعناوينها الأصلية وتعريبها، مع نوع المصدر وحالة التحقق.
  «جزئي» و«يحتاج تحققًا» وسمان صادقان لا يُخفيان.</p>
  <div class="actions"><a class="btn" href="#/coverage">خريطة تغطية المغرب سداسيًا ووحدة وحدة</a>
  <a class="btn" href="#/compare">مقارنة المختارة (${compare.length})</a></div>
  <form class="toolbar" data-filter-form="programmes">
    <label>بحث<input type="search" name="q" value="${esc(q)}" placeholder="جامعة بالعربية أو الأصلية، مدينة…"></label>
    <label>البلد<select name="country"><option value="">كل البلدان</option>
      ${countries.map(c=>`<option${c===country?" selected":""}>${esc(c)}</option>`).join("")}</select></label>
    <label>الحالة<select name="status">
      <option value="">الكل</option>
      <option value="official"${status==="official"?" selected":""}>مصدر رسمي</option>
      <option value="partial"${status==="partial"?" selected":""}>جزئي</option>
      <option value="verify"${status==="verify"?" selected":""}>يحتاج تحققًا</option></select></label>
    <label>ترتيب<select name="sort">
      <option value="country"${sort==="country"?" selected":""}>البلد</option>
      <option value="name"${sort==="name"?" selected":""}>الجامعة</option>
      <option value="units"${sort==="units"?" selected":""}>عدد الوحدات</option></select></label>
    <button type="submit">تطبيق</button>
  </form>
  ${items.length?`<div class="grid">${cards}</div>`:`<div class="notice">لا برنامج يطابق هذه الفلاتر.</div>`}
  ${pager("programmes",p,pages,params)}`,"البرامج الجامعية");
  announce(list.length+" برنامجًا");
}

async function programmeView(id){
  const p=await fetchJSON("./data/programme-"+id+".json");
  store.set("last",{url:"#\/programme/"+id,title:p.institution});
  const sems=listOrEmpty(p.semesters,s=>{
    const units=(s.units||[]).map(u=>{
      const linked=(u.linked_topics||u.topics||[]).filter(Boolean);
      return `<tr><td>${esc(u.code||"—")}</td>
      <td>${esc(u.name||u.title_ar||"—")}${linked.length?` <a href="#/topic/${esc(linked[0])}">درس المنصة</a>`:""}</td>
      <td dir="auto">${esc(u.original_name||"—")}</td>
      <td>${esc(u.type_ar||"—")}</td><td>${esc(u.credits??"—")}</td></tr>`;}).join("");
    return `<h3>${esc(s.label||"")}</h3>
    <div class="table-wrap"><table><caption>وحدات ${esc(s.label||"")} — ${esc(p.institution)}</caption>
    <thead><tr><th scope="col">الرمز</th><th scope="col">الوحدة بالعربية</th><th scope="col">العنوان الأصلي</th><th scope="col">النوع</th><th scope="col">الأرصدة</th></tr></thead>
    <tbody>${units||`<tr><td colspan="5">لا وحدات مدرجة في المصدر — برنامج جزئي.</td></tr>`}</tbody></table></div>`;});
  const urls=(p.urls||[]).map(u=>`<li>${extLink(u)}</li>`).join("");
  render(`<p><a href="#/programmes">البرامج الجامعية</a> / ${esc(p.country_ar||"")}</p>
  <h1>${esc(p.institution)}</h1>
  ${p.institution_original?`<p class="muted" dir="ltr" lang="en">${esc(p.institution_original)}</p>`:""}
  <p>${badge(p.status_ar)} <span class="badge">${esc(p.source_type_ar||"")}</span>
     <span class="badge">${p.unit_count||0} وحدة</span></p>
  <div class="table-wrap"><table><caption>بطاقة البرنامج</caption><tbody>
    <tr><th scope="row">البلد والمدينة</th><td>${esc(p.country_ar||"—")} — ${esc(p.city||"المدينة غير مذكورة في المصدر")}</td></tr>
    <tr><th scope="row">البرنامج</th><td>${esc(p.label||"—")}</td></tr>
    <tr><th scope="row">الشهادة</th><td>${esc(p.degree_ar||p.degree||"—")}</td></tr>
    <tr><th scope="row">لغة التدريس</th><td>${esc(p.language_ar||"غير مذكورة في المصدر")}</td></tr>
    <tr><th scope="row">سنة الدليل</th><td>${esc(p.catalogue_year_ar||"غير مذكورة في المصدر")}</td></tr>
    <tr><th scope="row">الكلية/القسم</th><td>${esc(p.faculty_or_department_ar||p.faculty_or_department||"—")}</td></tr>
  </tbody></table></div>
  <div class="actions">
    <button type="button" data-action="download-programme" data-id="${esc(id)}">تنزيل بطاقة البرنامج (Markdown)</button>
    <button type="button" data-action="cite-programme" data-id="${esc(id)}">نسخ إحالة</button>
    <button type="button" data-action="print">طباعة</button>
    <button type="button" data-action="share" data-title="${esc(p.institution)}">مشاركة الرابط</button>
  </div>
  ${p.structure_notes_ar?`<h2>بنية البرنامج كما في مصدره</h2><p>${esc(p.structure_notes_ar)}</p>`:""}
  ${p.assessment_style_ar?`<h2>أسلوب التقييم</h2><p>${esc(p.assessment_style_ar)}</p>`:""}
  <h2>الوحدات ببنيتها الأصلية</h2>${sems||`<div class="notice">لا بنية وحدات في المصدر الحالي — سجل جزئي يحتاج استكمالًا من الدليل الرسمي.</div>`}
  ${urls?`<h2>روابط المصدر الأصلية</h2><ul>${urls}</ul>
  <p class="muted">الروابط الخارجية لمصادر الجامعات؛ محتواها وحقوقها لأصحابها، والمنصة تلخص وتنسب ولا تعيد نشر المحمي.</p>`:""}
  `,p.institution);
}

async function compareView(){
  const ids=store.get("compare",[]);
  if(!ids.length){render(`<h1>مقارنة البرامج</h1><div class="notice">اختر حتى ثلاثة برامج من <a href="#/programmes">قائمة البرامج</a> لمقارنتها جنبًا إلى جنب.</div>`,"المقارنة");return;}
  const ps=await Promise.all(ids.map(id=>fetchJSON("./data/programme-"+id+".json")));
  const row=(label,fn)=>`<tr><th scope="row">${label}</th>${ps.map(p=>`<td>${esc(fn(p)||"—")}</td>`).join("")}</tr>`;
  render(`<h1>مقارنة البرامج (${ps.length})</h1>
  <div class="table-wrap"><table><caption>مقارنة برامج جامعية مختارة</caption>
  <thead><tr><th scope="col">وجه المقارنة</th>${ps.map(p=>`<th scope="col"><a href="#/programme/${esc(p.id)}">${esc(p.institution)}</a></th>`).join("")}</tr></thead>
  <tbody>
  ${row("البلد",p=>p.country_ar)}${row("المدينة",p=>p.city||"غير مذكورة")}
  ${row("الشهادة",p=>p.degree_ar||p.degree)}${row("لغة التدريس",p=>p.language_ar)}
  ${row("سنة الدليل",p=>p.catalogue_year_ar)}${row("الوحدات",p=>String(p.unit_count||0))}
  ${row("نوع المصدر",p=>p.source_type_ar)}${row("الحالة",p=>p.status_ar)}
  </tbody></table></div>
  <div class="actions"><button type="button" data-action="clear-compare">مسح المقارنة</button>
  <button type="button" data-action="print">طباعة</button></div>`,"المقارنة");
}

async function coverageView(params){
  const [progs,topics]=await Promise.all([fetchJSON("./data/programmes-index.json"),fetchJSON("./data/topics-index.json")]);
  const morocco=progs.filter(p=>p.country_ar==="المغرب");
  const sel=params.get("programme")||(morocco[0]&&morocco[0].id);
  const topicById=Object.fromEntries(topics.map(t=>[t.id,t]));
  let detail="",covered=0,total=0,gaps=[];const shallow=new Set();
  if(sel){
    const p=await fetchJSON("./data/programme-"+sel+".json");
    detail=listOrEmpty(p.semesters,s=>{
      const rows=(s.units||[]).map(u=>{
        total++;
        const linked=(u.linked_topics||u.topics||[]).filter(id=>topicById[id]);
        const t=linked.length?topicById[linked[0]]:null;
        if(t){covered++;if(t.word_count<700)shallow.add(t.id);}else gaps.push(u.name||u.original_name||"وحدة بلا عنوان");
        return `<tr><td>${esc(u.code||"—")}</td><td>${esc(u.name||u.title_ar||u.original_name||"—")}</td>
        <td>${t?`<a href="#/topic/${esc(t.id)}">${esc(t.title)}</a> <span class="badge">${t.word_count} كلمة</span> <span class="badge">${t.exam_count} امتحانًا</span>`:`<span class="badge badge-warn">فجوة: لا درس مرتبط بعد</span>`}</td></tr>`;}).join("");
      return `<h3>${esc(s.label||"")}</h3><div class="table-wrap"><table>
      <caption>تغطية ${esc(s.label||"")} في ${esc(p.institution)}</caption>
      <thead><tr><th scope="col">الرمز</th><th scope="col">الوحدة</th><th scope="col">درس المنصة وحالته</th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;});
  }
  render(`<h1>خريطة تغطية المغرب: سداسيًا ووحدة وحدة</h1>
  <p class="lead">الهدف أن يراجع الطالب داخل الصفحة دون الذهاب إلى مكان آخر. هذه الخريطة تعرض بصدق ما له درس مرتبط وما هو فجوة بعد؛ لا ندّعي الاكتفاء قبل اكتمال الدروس.</p>
  <div class="notice notice-warn"><strong>تنبيه مصدر:</strong> البرامج المغربية المعروضة هنا قالب الجذع الوطني 2023 مطبقًا على جامعات عدة بصيغة متطابقة في البيانات الحالية، وبلا روابط مصادر جامعية بعد؛ كلها موسومة «يحتاج تحققًا». نسبة الارتباط بالدروس حسابية، ولا تعني تحققًا من وحدات كل جامعة الفعلية واختياراتها.</div>
  <form class="toolbar" data-filter-form="coverage">
    <label>الجامعة/البرنامج المغربي<select name="programme">
      ${morocco.map(p=>`<option value="${esc(p.id)}"${p.id===sel?" selected":""}>${esc(p.institution)} — ${esc(p.label||"")}</option>`).join("")}
    </select></label><button type="submit">عرض التغطية</button>
  </form>
  ${sel?`<div class="notice">الوحدات ذات درس مرتبط: <strong>${covered}</strong> من <strong>${total}</strong>
    (${total?Math.round(covered*100/total):0}%). الفجوات: ${gaps.length} وحدة بلا درس مرتبط،
    و${shallow.size} درسًا مرتبطًا ما يزال دون 700 كلمة فيحتاج تعميقًا قبل ادعاء الاكتفاء.</div>${detail}`:""}
  `,"خريطة تغطية المغرب");
}

async function examsView(params){
  const [exams,topics]=await Promise.all([fetchJSON("./data/exams-index.json"),fetchJSON("./data/topics-index.json")]);
  const q=params.get("q")||"",topic=params.get("topic")||"",fmt=params.get("format")||"",page=+params.get("page")||1;
  const formats=[...new Set(exams.map(e=>e.model_format).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"ar"));
  const done=store.get("doneExams",[]);
  let list=exams.filter(e=>(!topic||e.topic_id===topic)&&(!fmt||e.model_format===fmt)&&
    (!q||norm(e.title+" "+(e.topic_title||"")).includes(norm(q))));
  const {items,page:p,pages}=paginate(list,page,24);
  const cards=items.map(e=>`<article class="card">
    <h2><a href="#/exam/${esc(e.id)}">${esc(e.title)}</a></h2>
    <p class="muted">${esc(e.topic_title||"")}</p>
    <p><span class="badge">${esc(e.model_format||"نموذج تدريبي")}</span>
    ${e.duration?`<span class="badge">${esc(e.duration)}</span>`:""}
    ${done.includes(e.id)?`<span class="badge badge-ok">أنجزته</span>`:""}</p>
  </article>`).join("");
  render(`<h1>نماذج الامتحانات التدريبية (${list.length})</h1>
  <p>نماذج مقترحة من المنصة للتمرين، ليست أوراقًا رسمية. لكل نموذج شبكة تصحيح على 20 وعناصر إجابة مقترحة قيد المراجعة التخصصية.</p>
  <form class="toolbar" data-filter-form="exams">
    <label>بحث<input type="search" name="q" value="${esc(q)}" placeholder="عنوان النموذج أو الموضوع"></label>
    <label>الموضوع<select name="topic"><option value="">كل المواضيع</option>
      ${topics.map(t=>`<option value="${esc(t.id)}"${t.id===topic?" selected":""}>${esc(t.title)}</option>`).join("")}</select></label>
    <label>الصيغة<select name="format"><option value="">كل الصيغ</option>
      ${formats.map(f=>`<option${f===fmt?" selected":""}>${esc(f)}</option>`).join("")}</select></label>
    <button type="submit">تطبيق</button>
  </form>
  ${items.length?`<div class="grid">${cards}</div>`:`<div class="notice">لا نموذج يطابق هذه الفلاتر.</div>`}
  ${pager("exams",p,pages,params)}`,"نماذج الامتحانات");
  announce(list.length+" نموذجًا");
}

async function examView(id){
  const e=await fetchJSON("./data/exam-"+id+".json");
  store.set("last",{url:"#\/exam/"+id,title:e.title});
  const va=e.verified_answer||{};
  const grid=listOrEmpty(e.correction_grid,g=>`<tr><td>${esc(g.criterion||g.label||"")}</td><td>${esc(g.points??"")}</td><td>${esc(g.descriptor||g.note||"")}</td></tr>`);
  const total=(e.correction_grid||[]).reduce((a,g)=>a+(+g.points||0),0);
  const sources=listOrEmpty(va.sources||e.sources,s=>`<li>${esc(typeof s==="string"?s:(s.title||JSON.stringify(s)))}</li>`);
  const done=store.get("doneExams",[]).includes(id);
  render(`<p><a href="#/exams">نماذج الامتحانات</a>${e.topic_id?` / <a href="#/topic/${esc(e.topic_id)}">درس الموضوع</a>`:""}</p>
  <h1>${esc(e.title)}</h1>
  <p><span class="badge">${esc(e.model_format||"نموذج تدريبي")}</span>
     ${e.duration?`<span class="badge">المدة المقترحة: ${esc(e.duration)}</span>`:""}
     <span class="badge badge-warn">نموذج تدريبي مقترح — ليس ورقة رسمية</span></p>
  <div class="actions">
    <button type="button" data-action="toggle-done" data-id="${esc(id)}">${done?"أُلغي وسم الإنجاز":"وسم كمنجز"}</button>
    <button type="button" data-action="download-exam" data-id="${esc(id)}" data-mode="question">تنزيل السؤال فقط</button>
    <button type="button" data-action="download-exam" data-id="${esc(id)}" data-mode="full">تنزيل مع عناصر الإجابة والشبكة</button>
    <button type="button" data-action="print">طباعة</button>
    <button type="button" data-action="share" data-title="${esc(e.title)}">مشاركة الرابط</button>
  </div>
  <h2>نص النموذج</h2><div class="card"><p>${esc(e.content||e.prompt||"")}</p></div>
  ${e.document_status_ar?`<div class="notice notice-warn"><strong>حالة النص:</strong> ${esc(e.document_status_ar)}</div>`:""}
  ${e.quote_verification?`<div class="notice notice-warn"><strong>الاقتباس:</strong> ${esc(e.quote_verification.display_label||"يحتاج تحققًا")}</div>`:""}
  ${grid?`<h2>شبكة التصحيح (${total}/20)</h2>
  <div class="table-wrap"><table><caption>شبكة تصحيح النموذج على 20</caption>
  <thead><tr><th scope="col">المعيار</th><th scope="col">النقاط</th><th scope="col">الوصف</th></tr></thead>
  <tbody>${grid}</tbody></table></div>`:""}
  <details><summary>عناصر الإجابة المقترحة (${va.word_count||0} كلمة) — افتح بعد محاولتك</summary>
    <p>${esc(va.body||"")}</p>
    <p class="muted">${esc(va.review_status_ar||"عناصر إجابة مقترحة قيد المراجعة التخصصية")}</p>
    ${sources?`<h3>مصادر عناصر الإجابة</h3><ul>${sources}</ul>`:""}
  </details>
  <p class="muted">${esc(e.notice||"")}</p>
  `,e.title);
}

async function mapsView(){
  const cards=META.maps.map(m=>`<article class="card map-card">
    <img class="map-thumb" src="${esc(m.file)}" alt="معاينة: ${esc(m.title)}" loading="lazy" width="640" height="400">
    <h2><a href="#/map/${esc(m.id)}">${esc(m.title)}</a></h2>
    <p class="muted">${esc(m.era)}</p><p>${esc(m.desc)}</p></article>`).join("");
  render(`<h1>الأطلس التاريخي (${META.maps.length} خرائط)</h1>
  <p>سواحل وأنهار من Natural Earth (ملك عام). النطاقات التاريخية مهشّرة تقريبية لا حدود مساحية،
  ولكل خريطة مفتاح ووصف علاقات وجدول مواضع وتنزيل SVG.</p>
  <div class="grid">${cards}</div>`,"الأطلس التاريخي");
}

async function mapView(id){
  const allMaps=await fetchJSON("./data/maps.json");
  const m=allMaps.find(x=>x.id===id);
  if(!m)throw new Error("خريطة غير موجودة: "+id);
  store.set("last",{url:"#\/map/"+id,title:m.title});
  let svg="";
  try{const r=await fetch(m.file);if(r.ok)svg=await r.text();}catch(e){}
  const places=listOrEmpty(m.places,p=>`<tr><td>${esc(p.name)}</td><td>${esc(p.lon??"—")}</td><td>${esc(p.lat??"—")}</td></tr>`);
  const legend=listOrEmpty(m.legend,l=>`<span class="badge"><strong>${esc(l.mark)}</strong>: ${esc(l.meaning)}</span>`);
  render(`<p><a href="#/maps">الأطلس</a></p><h1>${esc(m.title)}</h1>
  <p class="muted">${esc(m.era)}</p><p>${esc(m.desc)}</p>
  <div class="legend" aria-label="مفتاح الخريطة">${legend}</div>
  <div class="actions">
    <button type="button" data-action="map-zoom" data-dir="in">تكبير الخريطة</button>
    <button type="button" data-action="map-zoom" data-dir="out">تصغير</button>
    <button type="button" data-action="map-zoom" data-dir="reset">الحجم الأصلي</button>
    <label><input type="checkbox" data-map-layer="labels" checked> طبقة التسميات</label>
    <label><input type="checkbox" data-map-layer="places" checked> طبقة المواضع</label>
    <label><input type="checkbox" data-map-layer="regions" checked> طبقة النطاقات المهشّرة</label>
    <a class="btn" href="${esc(m.file)}" download>تنزيل SVG</a>
    <a class="btn" href="${esc(m.file)}" target="_blank" rel="noopener">فتح بحجم كامل</a>
    <button type="button" data-action="print">طباعة</button>
  </div>
  <p class="muted">اسحب الخريطة للتحريك، وكبّر بالأزرار، وبدّل الطبقات؛ المواضع في الجدول أدناه بديل نصي كامل.</p>
  <div class="map-viewer" id="map-viewer" tabindex="0" aria-label="عارض خريطة تفاعلي قابل للسحب والتكبير: ${esc(m.title)}">
    <div class="map-viewer-inner" id="map-inner">${svg||`<img src="${esc(m.file)}" alt="${esc(m.title)}">`}</div>
  </div>
  <div id="map-place-info" aria-live="polite"></div>
  ${(m.places||[]).length?`<div class="actions" aria-label="نقاط الخريطة">${m.places.slice(0,24).map(p=>`<button type="button" data-action="map-place" data-name="${esc(p.name)}" data-lon="${esc(p.lon??"")}" data-lat="${esc(p.lat??"")}">${esc(p.name)}</button>`).join("")}</div>`:""}
  <h2>وصف العلاقات المكانية</h2><p>${esc(m.relation_alt||m.relational_alternative_ar||m.desc)}</p>
  <div class="notice"><strong>المصدر:</strong> ${esc(m.source)}<br><strong>درجة الثقة:</strong> ${esc(m.confidence)}</div>
  ${places?`<div class="table-wrap"><table><caption>مواضع الخريطة وإحداثياتها الحديثة المقابلة</caption>
  <thead><tr><th scope="col">الموضع</th><th scope="col">خط الطول</th><th scope="col">خط العرض</th></tr></thead>
  <tbody>${places}</tbody></table></div>`:""}
  `,m.title);
}

async function pedagogyView(id){
  const hist=await fetchJSON("./data/historical.json");
  if(id){
    const h=hist.find(x=>x.id===id);
    if(!h)throw new Error("منهج تاريخي غير موجود");
    const mods=listOrEmpty(h.modules,m=>`<tr><td>${esc(m.code||"—")}</td><td>${esc(m.ar_name||m.name||"—")}</td><td dir="auto">${esc(m.original_name||"—")}</td></tr>`);
    const urls=(h.urls||[]).map(u=>`<li>${extLink(u)}</li>`).join("");
    render(`<p><a href="#/pedagogy">تاريخ تدريس التاريخ</a></p>
    <h1>${esc(h.university_ar||h.degree_ar)}</h1>
    ${h.university_en?`<p class="muted" dir="ltr" lang="en">${esc(h.university_en)}</p>`:""}
    <p><span class="badge">${esc(h.country_ar||"")}</span> <span class="badge">${esc(h.era||"")}</span>
       <span class="badge">${esc(h.year||"")}</span> <span class="badge">${esc(h.source_type_ar||"")}</span></p>
    ${h.history_position_ar?`<p class="lead">${esc(h.history_position_ar)}</p>`:""}
    <p>${esc(h.structure_notes_ar||"")}</p>
    ${mods?`<div class="table-wrap"><table><caption>مكونات المنهج التاريخي</caption>
    <thead><tr><th scope="col">الرمز</th><th scope="col">المكون بالعربية</th><th scope="col">الأصلي</th></tr></thead>
    <tbody>${mods}</tbody></table></div>`:""}
    ${(h.sources||[]).length?`<h2>المصادر</h2><ul>${h.sources.map(s=>`<li>${esc(s)}</li>`).join("")}</ul>`:""}
    ${urls?`<h2>روابط المصدر</h2><ul>${urls}</ul>`:""}
    <div class="actions"><button type="button" data-action="print">طباعة</button></div>
    `,h.university_ar);
    return;
  }
  const cards=[...hist].sort((a,b)=>(a.year_start||9999)-(b.year_start||9999)).map(h=>`<article class="card">
    <h2><a href="#/pedagogy/${esc(h.id)}">${esc(h.university_ar||h.degree_ar)}</a></h2>
    <p class="muted">${esc(h.country_ar||"")} — ${esc(h.era||"")} — ${esc(h.year||"")}</p>
    <p>${esc(h.history_position_ar||"")}</p>
    <p><span class="badge">${esc(h.source_type_ar||"")}</span></p></article>`).join("");
  render(`<h1>تاريخ تدريس التاريخ (${hist.length} منهجًا)</h1>
  <p>كيف دُرّس التاريخ في حضارات وجامعات مختلفة، من ديوان التاريخ في الصين الإمبراطورية إلى المناهج الجامعية الحديثة، بنوع مصدر كل مدخل.</p>
  <div class="grid">${cards}</div>`,"تاريخ تدريس التاريخ");
}

async function glossaryView(id,params){
  const gloss=await fetchJSON("./data/glossary.json");
  const q=(params&&params.get("q"))||"",page=+(params&&params.get("page"))||1;
  let list=gloss.filter(g=>!q||norm([g.term,g.original,g.def,g.context].join(" ")).includes(norm(q)));
  if(id){const hit=gloss.find(g=>g.id===id);if(hit)list=[hit,...list.filter(g=>g.id!==id)];}
  const {items,page:p,pages}=paginate(list,page,40);
  const conf=c=>c==="high"?"ثقة عالية":c==="medium"?"ثقة متوسطة":"يحتاج تحققًا";
  const cards=items.map(g=>`<article class="card" id="term-${esc(g.id)}">
    <h2>${esc(g.term)}</h2>
    ${g.original?`<p><strong>المصطلح الأصلي:</strong> <span dir="auto">${esc(g.original)}</span>${g.language?" ("+esc(g.language)+")":""}</p>`
      :`<p>${badge("المصطلح الأصلي يحتاج تحققًا")}</p>`}
    <p>${esc(g.def)}</p>
    ${g.context?`<p class="muted"><strong>سياق الاستعمال:</strong> ${esc(g.context)}</p>`:""}
    <p><span class="badge">${esc(conf(g.confidence))}</span>
    ${g.topic?`<a href="#/topic/${esc(g.topic)}">موضوعه في المنصة</a>`:""}</p>
  </article>`).join("");
  render(`<h1>معجم المصطلحات (${list.length} من ${gloss.length})</h1>
  <p>المصطلح العربي وأصله ولغته وسياق استعماله حيث يثبت؛ ما لم يثبت موسوم «يحتاج تحققًا» ولا يُخترع له أصل.</p>
  <form class="toolbar" data-filter-form="glossary">
    <label>بحث<input type="search" name="q" value="${esc(q)}" placeholder="مصطلح عربي أو أصلي"></label>
    <button type="submit">بحث</button>
    <button type="button" data-action="download-glossary">تنزيل المعجم كاملًا (Markdown)</button>
  </form>
  ${items.length?`<div class="grid">${cards}</div>`:`<div class="notice">لا مصطلح يطابق «${esc(q)}».</div>`}
  ${pager("glossary",p,pages,params||new URLSearchParams())}`,"المعجم");
  announce(list.length+" مصطلحًا");
}

async function searchView(params){
  const q=params.get("q")||"";
  const [entries,units]=await Promise.all([
    fetchJSON("./data/search.json"),
    q?fetchJSON("./data/search-units.json").catch(()=>[]):Promise.resolve([])]);
  const unitEntries=(units||[]).map(u=>({t:u[0],k:"وحدة جامعية",u:"#\/programme/"+u[3],
    s:u[4]+" — "+u[5],a:(u[1]||"")+" "+(u[2]||"")+" وحدة مقرر"}));
  const results=q?searchEntries([...entries,...unitEntries],q):[];
  const page=+params.get("page")||1;
  const {items,page:p,pages}=paginate(results,page,30);
  const cards=items.map(({e})=>`<article class="card">
    <h2><a href="${esc(e.u)}">${highlight(e.t,q)}</a></h2>
    <p><span class="badge">${esc(e.k)}</span></p><p class="muted">${highlight(e.s||"",q)}</p></article>`).join("");
  render(`<h1>البحث في المنصة</h1>
  <form class="toolbar" data-filter-form="search">
    <label>عبارة البحث<input type="search" name="q" value="${esc(q)}" placeholder="ابن خلدون، Cambridge، امتحان الأندلس…"></label>
    <button type="submit">بحث</button>
  </form>
  ${q?`<p>وجدنا <strong>${results.length}</strong> نتيجة لـ«${esc(q)}» في المواضيع والامتحانات والبرامج ووحداتها والخرائط والمعجم وتاريخ التدريس.</p>`:""}
  ${q&&!results.length?`<div class="notice">لا نتيجة تطابق كل كلمات «${esc(q)}». جرّب كلمات أقل أو صيغة أخرى؛ البحث يفهم الهمزات والتاء المربوطة و«ال» التعريف والأسماء الأصلية اللاتينية.</div>`:""}
  <div class="grid">${cards}</div>
  ${pager("search",p,pages,params)}`,"البحث");
  announce(results.length+" نتيجة بحث");
}

async function progressView(){
  const [topics,exams,gloss]=await Promise.all([
    fetchJSON("./data/topics-index.json"),fetchJSON("./data/exams-index.json"),fetchJSON("./data/glossary.json")]);
  const read=store.get("readTopics",[]),done=store.get("doneExams",[]),cards=store.get("flash",{});
  const due=gloss.filter(g=>{const c=cards[g.id];return !c||c.due<=Date.now();});
  const pct=(a,b)=>b?Math.round(a*100/b):0;
  render(`<h1>تقدمي وبطاقات المراجعة</h1>
  <p>كل شيء محفوظ على جهازك فقط. المراجعة المتباعدة: بطاقة تعرفها تعود بعد أيام، والتي تنساها تعود غدًا.</p>
  <div class="stats">
    <div class="stat"><b>${read.length}/${topics.length}</b>موضوعًا مقروءًا (${pct(read.length,topics.length)}%)</div>
    <div class="stat"><b>${done.length}/${exams.length}</b>نموذجًا منجزًا (${pct(done.length,exams.length)}%)</div>
    <div class="stat"><b>${due.length}</b>بطاقة مصطلح مستحقة اليوم</div>
  </div>
  <div class="progress-bar" role="img" aria-label="نسبة المواضيع المقروءة ${pct(read.length,topics.length)} بالمئة"><i style="width:${pct(read.length,topics.length)}%"></i></div>
  <h2>بطاقة مراجعة</h2>
  <div id="flash-zone"></div>
  <div class="actions">
    <button type="button" data-action="export-progress">تنزيل تقدمي (JSON)</button>
    <label class="btn">استيراد تقدم<input type="file" id="import-progress" accept="application/json" class="sr-only"></label>
    <button type="button" data-action="reset-progress">تصفير التقدم</button>
  </div>
  <h2>مواضيع قرأتها</h2>
  ${read.length?`<ul>${topics.filter(t=>read.includes(t.id)).map(t=>`<li><a href="#/topic/${esc(t.id)}">${esc(t.title)}</a></li>`).join("")}</ul>`:`<p class="muted">لم توسم موضوعًا كمقروء بعد.</p>`}
  `,"تقدمي");
  showFlash(gloss);
}
function showFlash(gloss){
  const zone=$("#flash-zone");if(!zone)return;
  const cards=store.get("flash",{});
  const due=gloss.filter(g=>{const c=cards[g.id];return !c||c.due<=Date.now();});
  if(!due.length){zone.innerHTML=`<div class="notice">لا بطاقات مستحقة الآن. عد غدًا أو تصفح <a href="#/glossary">المعجم</a>.</div>`;return;}
  const g=due[0];
  zone.innerHTML=`<article class="card"><h3>${esc(g.term)}</h3>
    ${g.original?`<p class="muted" dir="auto">${esc(g.original)}</p>`:""}
    <details><summary>أظهر التعريف والسياق</summary><p>${esc(g.def)}</p>
    ${g.context?`<p class="muted">${esc(g.context)}</p>`:""}</details>
    <div class="actions">
      <button type="button" data-action="flash" data-id="${esc(g.id)}" data-grade="again">نسيتها — غدًا</button>
      <button type="button" data-action="flash" data-id="${esc(g.id)}" data-grade="good">أعرفها — بعد أيام</button>
    </div><p class="muted">المستحقة المتبقية: ${due.length}</p></article>`;
  zone.dataset.glossary="1";
  window.__gloss=gloss;
}

async function registryView(params){
  const reg=await fetchJSON("./data/registry.json");
  const q=params.get("q")||"",page=+params.get("page")||1;
  const list=reg.units.filter(u=>!q||norm([u.name,...u.aliases,...u.original_names].join(" ")).includes(norm(q)));
  const {items,page:p,pages}=paginate(list,page,30);
  const rows=items.map(u=>`<tr><td>${esc(u.name)}</td>
    <td>${u.aliases.length?esc(u.aliases.slice(0,3).join("؛ ")):"—"}</td>
    <td>${esc(u.versions.join("، ")||"—")}</td>
    <td>${u.programme_count}</td>
    <td>${u.linked_topics.length?`<a href="#/topic/${esc(u.linked_topics[0])}">درس المنصة</a>`:"فجوة"}</td>
    <td>${u.relation_flag?badge("علاقة اسم/دمج محتملة — يحتاج تحققًا"):"—"}</td></tr>`).join("");
  render(`<h1>سجل أسماء الوحدات ومرادفاتها وإصداراتها (${list.length})</h1>
  <p>${esc(reg.note)}</p>
  <p>أسماء المواد تتغير وتندمج وتُضاف مع توسع البحث في الجامعات والمعاهد؛ هذا السجل الحي يربط الاسم بمرادفاته المحتملة وإصدارات سنواته وبرامجه ودرسه، بدل قوائم ثابتة تنكسر عند أول تغيير.</p>
  <form class="toolbar" data-filter-form="registry">
    <label>بحث في السجل<input type="search" name="q" value="${esc(q)}" placeholder="اسم وحدة حالي أو قديم أو أصلي"></label>
    <button type="submit">بحث</button></form>
  <div class="table-wrap"><table><caption>سجل أسماء الوحدات الجامعية</caption>
  <thead><tr><th scope="col">الاسم</th><th scope="col">مرادفات/أسماء مرتبطة</th><th scope="col">إصدارات السنوات</th><th scope="col">برامج</th><th scope="col">الدرس</th><th scope="col">علاقة الاسم</th></tr></thead>
  <tbody>${rows}</tbody></table></div>
  ${pager("registry",p,pages,params)}`,"سجل أسماء الوحدات");
}

async function languagesView(){
  const data=await fetchJSON("./data/languages.json");
  const rows=data.languages.map(l=>`<tr><td>${esc(l.name_ar)}</td><td dir="ltr">${esc(l.code)}</td>
    <td>${esc(l.tier)}</td><td>${esc(l.status)}</td><td>${esc(l.coverage)}</td></tr>`).join("");
  render(`<h1>لغات المنصة ودرجات الترجمة</h1>
  <p>${esc(data.note)}</p>
  <div class="table-wrap"><table><caption>سجل اللغات ودرجاتها وتغطيتها الفعلية</caption>
  <thead><tr><th scope="col">اللغة</th><th scope="col">الرمز</th><th scope="col">الدرجة</th><th scope="col">الحالة</th><th scope="col">التغطية</th></tr></thead>
  <tbody>${rows}</tbody></table></div>
  <p>الترجمة الضعيفة تحمل دائمًا تنبيه: «ترجمة آلية قد ترد فيها أخطاء». لا تُنشر ترجمة قبل اكتمال العربية ومراجعة درجتها.</p>
  `,"اللغات");
}

function aboutView(){
  render(`<h1>المنهج والمصادر ودرجات الثقة</h1>
  <p class="lead">«بين الوثيقة والأثر» منصة مراجعة جامعية هدفها أن يجد طالب التاريخ والحضارة دروسه ومصادره داخل صفحة واحدة، في المغرب والجامعات الأخرى، دون قفز بين ملفات مبعثرة.</p>
  <h2>حالة النسخة بصدق</h2><div class="notice">${esc(META.status_note)}</div>
  <h2>قواعد العمل</h2>
  <ul>
    <li>كل ادعاء منسوب لمصدره ونوعه؛ ما لم يثبت بمصدر ثانٍ موسوم «يحتاج تحققًا».</li>
    <li>البطاقات وعناصر الإجابة صياغة أصلية؛ مطبوعات الأساتذة المحمية لا تُعاد نشرها عامًا، بل درس أصلي وبيانات مصدر ورابطه الأصلي وحالة حقوقه.</li>
    <li>النصوص التدريبية المركبة موسومة بتصرّفها ولا تُقدَّم اقتباسًا حرفيًا بلا طبعة ومترجم وصفحة.</li>
    <li>البرامج كما تُدرَّس في بلدانها ببنيتها الأصلية، لا بإسقاط البنية المغربية عليها.</li>
    <li>العربية أولًا وتُكمل قبل الترجمات. لا تتبع ولا حسابات؛ تقدمك على جهازك.</li>
  </ul>
  <h2>درجات الثقة</h2>
  <ul>
    <li><strong>مصدر رسمي — قيد المراجعة التخصصية:</strong> بيانات من مصدر الجامعة الرسمي، والمراجعة التخصصية الموقعة لم تتم بعد.</li>
    <li><strong>جزئي:</strong> بنية أو وحدات ناقصة في المصدر المتاح.</li>
    <li><strong>يحتاج تحققًا:</strong> مصدر غير رسمي أو بلا رابط أو بلا مصدر ثانٍ.</li>
  </ul>
  <h2>التراخيص والحقوق</h2>
  <p>الشيفرة GPL-3.0-or-later، والمحتوى الأصلي CC BY-SA 4.0، وخرائط الأساس Natural Earth (ملك عام)،
  والخط Noto Naskh Arabic برخصة SIL OFL 1.1. التفاصيل في <a href="./licenses.html">صفحة التراخيص</a>.</p>
  <p><a href="#/registry">سجل أسماء الوحدات ومرادفاتها وإصداراتها</a> ·
     <a href="#/languages">لغات المنصة ودرجات الترجمة</a> ·
     <a href="#/coverage">خريطة تغطية المغرب</a></p>
  <p>وجدت خطأ في اسم أو تاريخ أو نسبة؟ <a href="https://github.com/owlsfiles-ai/bayna-al-wathiqa-wal-athar/issues" rel="noopener">أبلغ عنه في قضايا المستودع</a> مع مصدر التصحيح.</p>
  `,"المنهج والمصادر");
}

/* ---------- downloads ---------- */
async function downloadTopic(id){
  const t=await fetchJSON("./data/topic-"+id+".json");
  const h=t.course_handout||{},aids=t.study_aids||{};
  let md=`# ${t.title}\n\n> بين الوثيقة والأثر — ${t.handout_level_ar||""}، قيد المراجعة التخصصية\n\n`;
  if(h.intro)md+=h.intro+"\n\n";
  if((t.official_axes||[]).length)md+="## المحاور\n"+t.official_axes.map(a=>"- "+a.title).join("\n")+"\n\n";
  for(const c of h.chapters||[])md+=`## ${c.title}\n\n${c.body}\n\n`;
  if(aids.summary)md+=`## خلاصة للمراجعة\n\n${aids.summary}\n\n`;
  if((aids.key_dates||[]).length)md+="## تواريخ مفتاحية\n"+aids.key_dates.map(d=>`- **${d.date}** — ${d.event}`).join("\n")+"\n\n";
  if((aids.glossary||[]).length)md+="## مصطلحات\n"+aids.glossary.map(g=>`- **${g.term}**: ${g.def}`).join("\n")+"\n\n";
  if((aids.self_test||[]).length)md+="## اختبار ذاتي بعناصر إجابة\n"+aids.self_test.map(s=>`### ${s.q||s.question}\n\n${s.answer_elements||s.answer||""}`).join("\n\n")+"\n\n";
  if((t.core_bibliography||[]).length)md+="## ببليوغرافيا أساسية\n"+t.core_bibliography.map(b=>`- ${b.author}، *${b.title}*${b.publication?" ("+b.publication+")":""}`).join("\n")+"\n";
  downloadFile(id+".md",md);
}
async function downloadExam(id,mode){
  const e=await fetchJSON("./data/exam-"+id+".json");
  const va=e.verified_answer||{};
  let md=`# ${e.title}\n\n> نموذج تدريبي مقترح من منصة «بين الوثيقة والأثر» — ليس ورقة امتحان رسمية.\n\n## نص النموذج\n\n${e.content||e.prompt||""}\n\n`;
  if(e.document_status_ar)md+=`> حالة النص: ${e.document_status_ar}\n\n`;
  if(mode==="full"){
    if((e.correction_grid||[]).length)md+="## شبكة التصحيح (/20)\n\n| المعيار | النقاط | الوصف |\n|---|---|---|\n"+
      e.correction_grid.map(g=>`| ${g.criterion||g.label||""} | ${g.points??""} | ${g.descriptor||g.note||""} |`).join("\n")+"\n\n";
    md+=`## عناصر الإجابة المقترحة (قيد المراجعة التخصصية)\n\n${va.body||""}\n\n`;
    const src=va.sources||e.sources||[];
    if(src.length)md+="## المصادر\n"+src.map(s=>"- "+(typeof s==="string"?s:s.title||"")).join("\n")+"\n";
  }
  downloadFile(id+(mode==="full"?"-with-answer":"-question")+".md",md);
}
async function downloadProgramme(id){
  const p=await fetchJSON("./data/programme-"+id+".json");
  let md=`# ${p.institution}\n\n- البلد: ${p.country_ar||""}\n- المدينة: ${p.city||"غير مذكورة في المصدر"}\n- البرنامج: ${p.label||""}\n- الشهادة: ${p.degree_ar||p.degree||""}\n- لغة التدريس: ${p.language_ar||""}\n- سنة الدليل: ${p.catalogue_year_ar||""}\n- نوع المصدر: ${p.source_type_ar||""}\n- الحالة: ${p.status_ar||""}\n\n`;
  if(p.structure_notes_ar)md+=`## بنية البرنامج\n\n${p.structure_notes_ar}\n\n`;
  for(const s of p.semesters||[]){
    md+=`## ${s.label||""}\n\n| الرمز | الوحدة | العنوان الأصلي | النوع | الأرصدة |\n|---|---|---|---|---|\n`;
    for(const u of s.units||[])md+=`| ${u.code||""} | ${u.name||u.title_ar||""} | ${u.original_name||""} | ${u.type_ar||""} | ${u.credits??""} |\n`;
    md+="\n";
  }
  if((p.urls||[]).length)md+="## روابط المصدر\n"+p.urls.map(u=>"- "+u).join("\n")+"\n";
  downloadFile(id+".md",md);
}
async function downloadGlossary(){
  const gloss=await fetchJSON("./data/glossary.json");
  const md="# معجم مصطلحات «بين الوثيقة والأثر»\n\n"+gloss.map(g=>
    `## ${g.term}\n\n${g.original?`- المصطلح الأصلي: ${g.original}${g.language?" ("+g.language+")":""}\n`:"- المصطلح الأصلي: يحتاج تحققًا\n"}- التعريف: ${g.def}\n${g.context?"- السياق: "+g.context+"\n":""}`).join("\n");
  downloadFile("glossary.md",md);
}

/* ---------- global actions ---------- */
document.addEventListener("click",async ev=>{
  const skip=ev.target.closest("[data-skip]");
  if(skip){ev.preventDefault();$("#main").focus();return;}
  const btn=ev.target.closest("[data-action]");
  if(!btn)return;
  const a=btn.dataset.action,id=btn.dataset.id;
  try{
    if(a==="reload")location.reload();
    else if(a==="print"){document.querySelectorAll("details").forEach(d=>d.open=true);window.print();}
    else if(a==="share")sharePage(btn.dataset.title||document.title);
    else if(a==="toggle-read"){
      let r=store.get("readTopics",[]);
      r=r.includes(id)?r.filter(x=>x!==id):[...r,id];store.set("readTopics",r);route();
    }
    else if(a==="toggle-done"){
      let r=store.get("doneExams",[]);
      r=r.includes(id)?r.filter(x=>x!==id):[...r,id];store.set("doneExams",r);route();
    }
    else if(a==="download-topic")await downloadTopic(id);
    else if(a==="download-exam")await downloadExam(id,btn.dataset.mode);
    else if(a==="download-programme")await downloadProgramme(id);
    else if(a==="download-glossary")await downloadGlossary();
    else if(a==="cite-programme"){
      const p=await fetchJSON("./data/programme-"+id+".json");
      copyText(`«${p.institution} — ${p.label||""}»، منصة بين الوثيقة والأثر، ${location.href} (نوع المصدر: ${p.source_type_ar||""}، الحالة: ${p.status_ar||""})`,"نُسخت الإحالة");
    }
    else if(a==="clear-compare"){store.set("compare",[]);route();}
    else if(a==="map-place"){
      const info=$("#map-place-info");
      if(info)info.innerHTML=`<div class="notice"><strong>${esc(btn.dataset.name)}</strong> — خط الطول ${esc(btn.dataset.lon||"—")}، خط العرض ${esc(btn.dataset.lat||"—")} (إحداثيات حديثة مقابلة للموضع التاريخي).</div>`;
      announce(btn.dataset.name);
    }
    else if(a==="map-zoom"){
      const inner=$("#map-inner");if(!inner)return;
      let z=parseFloat(inner.dataset.zoom||"1");
      z=btn.dataset.dir==="in"?Math.min(3,z*1.4):btn.dataset.dir==="out"?Math.max(1,z/1.4):1;
      inner.dataset.zoom=z;inner.style.width=(z*100)+"%";
      announce("تكبير الخريطة "+Math.round(z*100)+" بالمئة");
    }
    else if(a==="flash"){
      const cards=store.get("flash",{});const cur=cards[id]||{interval:1};
      const interval=btn.dataset.grade==="good"?Math.min(60,Math.max(3,cur.interval*2.5)):1;
      cards[id]={interval,due:Date.now()+interval*864e5};store.set("flash",cards);
      if(window.__gloss)showFlash(window.__gloss);
    }
    else if(a==="export-progress"){
      downloadFile("bayna-progress.json",JSON.stringify({
        readTopics:store.get("readTopics",[]),doneExams:store.get("doneExams",[]),
        compare:store.get("compare",[]),flash:store.get("flash",{})},null,2),"application/json");
    }
    else if(a==="reset-progress"){
      ["readTopics","doneExams","compare","flash","last"].forEach(k=>store.set(k,k==="flash"?{}:k==="last"?null:[]));
      route();
    }
  }catch(err){errorView(err);}
});
document.addEventListener("change",ev=>{
  const layer=ev.target.closest("[data-map-layer]");
  if(layer){
    const svgEl=document.querySelector("#map-inner svg");
    if(svgEl){
      const sel=layer.dataset.mapLayer==="labels"?"text":
                layer.dataset.mapLayer==="places"?"circle":"path[fill*='url']";
      svgEl.querySelectorAll(sel).forEach(el=>el.style.display=layer.checked?"":"none");
    }
    return;
  }
  const cb=ev.target.closest("[data-compare]");
  if(cb){
    let c=store.get("compare",[]);
    if(cb.checked){if(c.length>=3){cb.checked=false;announce("المقارنة لثلاثة برامج كحد أقصى");return;}c=[...c,cb.dataset.compare];}
    else c=c.filter(x=>x!==cb.dataset.compare);
    store.set("compare",c);announce("برامج المقارنة: "+c.length);
    return;
  }
  if(ev.target.id==="import-progress"&&ev.target.files[0]){
    ev.target.files[0].text().then(t=>{
      const j=JSON.parse(t);
      if(Array.isArray(j.readTopics))store.set("readTopics",j.readTopics);
      if(Array.isArray(j.doneExams))store.set("doneExams",j.doneExams);
      if(Array.isArray(j.compare))store.set("compare",j.compare.slice(0,3));
      if(j.flash&&typeof j.flash==="object")store.set("flash",j.flash);
      announce("استُورد التقدم");route();
    }).catch(()=>announce("ملف تقدم غير صالح"));
  }
});
document.addEventListener("submit",ev=>{
  const lesson=ev.target.closest("[data-lesson-search]");
  if(lesson){
    ev.preventDefault();
    const q=new FormData(lesson).get("lq")||"";
    app.querySelectorAll("mark[data-lesson]").forEach(m=>m.replaceWith(m.textContent));
    let count=0;
    if(String(q).trim().length>=2){
      const walker=document.createTreeWalker(app,NodeFilter.SHOW_TEXT);
      const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
      for(const node of nodes){
        if(node.parentElement.closest("button,summary,script,style"))continue;
        const idx=node.textContent.indexOf(q);
        if(idx<0)continue;
        const mark=document.createElement("mark");mark.dataset.lesson="1";
        mark.textContent=node.textContent.slice(idx,idx+String(q).length);
        const after=document.createTextNode(node.textContent.slice(idx+String(q).length));
        node.textContent=node.textContent.slice(0,idx);
        node.parentNode.insertBefore(after,node.nextSibling);
        node.parentNode.insertBefore(mark,after);
        count++;
      }
      const first=app.querySelector("mark[data-lesson]");
      if(first)first.scrollIntoView({block:"center"});
    }
    const label=lesson.querySelector("[data-lesson-count]");
    if(label)label.textContent=q?count+" موضعًا في الدرس":"";
    return;
  }
  const form=ev.target.closest("[data-filter-form]");
  if(form){
    ev.preventDefault();
    const q=new URLSearchParams(new FormData(form));
    for(const [k,v] of [...q])if(!v)q.delete(k);
    location.hash="#/"+form.dataset.filterForm+(q.toString()?"?"+q:"");
  }
});
$("#global-search").addEventListener("submit",ev=>{
  ev.preventDefault();
  const q=$("#global-q").value.trim();
  location.hash="#/search"+(q?"?q="+encodeURIComponent(q):"");
});
window.addEventListener("beforeprint",()=>document.querySelectorAll("details").forEach(d=>d.open=true));
/* map drag-pan */
document.addEventListener("pointerdown",ev=>{
  const viewer=ev.target.closest("#map-viewer");if(!viewer)return;
  let x=ev.clientX,y=ev.clientY;viewer.setPointerCapture(ev.pointerId);
  const move=e=>{viewer.scrollLeft-=e.clientX-x;viewer.scrollTop-=e.clientY-y;x=e.clientX;y=e.clientY;};
  const up=()=>{viewer.removeEventListener("pointermove",move);viewer.removeEventListener("pointerup",up);};
  viewer.addEventListener("pointermove",move);viewer.addEventListener("pointerup",up);
});

/* theme + font */
function syncThemeBtn(){
  const t=store.get("theme","auto");
  $("#theme-btn").textContent="المظهر: "+(t==="dark"?"ليلي":t==="light"?"نهاري":"تلقائي");
}
$("#theme-btn").addEventListener("click",()=>{
  const cur=store.get("theme","auto");
  const next=cur==="auto"?"dark":cur==="dark"?"light":"auto";
  store.set("theme",next);
  if(next==="auto")document.documentElement.removeAttribute("data-theme");
  else document.documentElement.dataset.theme=next;
  try{next==="auto"?localStorage.removeItem("bw-theme"):localStorage.setItem("bw-theme",next);}catch(e){}
  syncThemeBtn();
});
$("#font-btn").addEventListener("click",()=>{
  const cur=document.documentElement.dataset.font||"normal";
  const next=cur==="normal"?"large":cur==="large"?"xlarge":"normal";
  if(next==="normal")document.documentElement.removeAttribute("data-font");
  else document.documentElement.dataset.font=next;
  try{next==="normal"?localStorage.removeItem("bw-font"):localStorage.setItem("bw-font",next);}catch(e){}
  announce("حجم الخط: "+(next==="large"?"كبير":next==="xlarge"?"أكبر":"عادي"));
});

/* ---------- router ---------- */
async function route(){
  const {parts,params}=parseHash();
  try{
    if(!META)META=await fetchJSON("./data/meta.json");
    const [head,arg]=parts;
    if(!head)await homeView();
    else if(head==="topics")await topicsView(params);
    else if(head==="topic")await topicView(arg);
    else if(head==="programmes")await programmesView(params);
    else if(head==="programme")await programmeView(arg);
    else if(head==="compare")await compareView();
    else if(head==="coverage")await coverageView(params);
    else if(head==="exams")await examsView(params);
    else if(head==="exam")await examView(arg);
    else if(head==="maps")await mapsView();
    else if(head==="map")await mapView(arg);
    else if(head==="pedagogy")await pedagogyView(arg);
    else if(head==="glossary")await glossaryView(arg,params);
    else if(head==="search")await searchView(params);
    else if(head==="progress")await progressView();
    else if(head==="registry")await registryView(params);
    else if(head==="languages")await languagesView();
    else if(head==="about")aboutView();
    else render(`<h1>صفحة غير موجودة</h1><p>الرابط «${esc(location.hash)}» لا يقابل قسمًا في المنصة.</p>
      <div class="actions"><a class="btn btn-primary" href="#/">الرئيسية</a><a class="btn" href="#/search">البحث</a></div>`,"غير موجودة");
  }catch(err){errorView(err);}
}
window.addEventListener("hashchange",route);
syncThemeBtn();
route();
if("serviceWorker" in navigator){
  window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
}
