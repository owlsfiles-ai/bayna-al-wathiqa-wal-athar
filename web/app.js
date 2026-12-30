'use strict';
/* بين الوثيقة والأثر — «الفهرس الحي» (جولة 5، 2026-12-30)
   يقرأ بيانات staging/web/data عبر BW_CONFIG.dataBase القابل للضبط. */
const CFG=window.BW_CONFIG||{dataBase:'./data/',assetBase:'./'};
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl=u=>{try{const x=new URL(u);return['http:','https:'].includes(x.protocol)?x.href:null}catch(e){return null}};
const T=(k,v)=>window.BW_I18N?BW_I18N.t(k,v):k;
const num=n=>window.BW_I18N?BW_I18N.fmtNumber(Number(n||0),BW_I18N.state.code):Number(n||0).toLocaleString('ar-MA');
/* تطبيع عربي للبحث: حذف التشكيل والتطويل، توحيد الهمزات والتاء والياء */
const norm=s=>String(s??'').toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f\u064B-\u0652\u0670\u0640]/g,'')
  .replace(/[إأآٱ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/ؤ/g,'و').replace(/ئ/g,'ي')
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim()
  .replace(/(^| )al /g,'$1').replace(/\s+/g,' ');
const cache=new Map();
async function load(name){
  if(cache.has(name))return cache.get(name);
  const r=await fetch(CFG.dataBase+name);
  if(!r.ok)throw new Error('تعذّر تحميل '+name+' ('+r.status+')');
  const d=await r.json();cache.set(name,d);return d;
}
/* تقدّم الطالب محليًا فقط */
const store={
  get(k,d){try{return JSON.parse(localStorage.getItem('bw2-'+k))??d}catch(e){return d}},
  set(k,v){try{localStorage.setItem('bw2-'+k,JSON.stringify(v))}catch(e){}}
};
const doneTopics=()=>store.get('done',[]);
const isDone=id=>doneTopics().includes(id);
function toggleDone(id){
  let d=doneTopics();const on=!d.includes(id);
  d=on?[...d,id]:d.filter(x=>x!==id);store.set('done',d);return on;
}
let META=null;
const view=$('#view');
function setView(html,title,nav){
  view.innerHTML=html;view.setAttribute('aria-busy','false');view.classList.remove('view-enter');void view.offsetWidth;view.classList.add('view-enter');
  document.title=title+' — '+T('app_name');
  $$('[data-nav]').forEach(a=>a.toggleAttribute('aria-current',a.dataset.nav===nav)&&a.setAttribute('aria-current','page'));
  $$('[data-nav]').forEach(a=>{if(a.dataset.nav!==nav)a.removeAttribute('aria-current')});
  const h=$('h1',view);if(h){h.setAttribute('tabindex','-1');h.focus({preventScroll:true})}
  window.scrollTo({top:0});
  $('#announcer').textContent=title;
}
function fail(e){
  setView(`<div class="view-head"><h1>ملف لم يُفتح بعد</h1>
  <div class="notice gap"><p>تعذّر تحميل البيانات: ${esc(e.message)}</p>
  <p>تحقق من خادم محلي ومن مسار البيانات في <code>BW_CONFIG.dataBase</code> (حاليًا: <code>${esc(CFG.dataBase)}</code>).</p></div>
  <p><a class="btn" href="#/">عودة إلى الرئيسية</a></p></div>`,'خطأ','home');
}
const tag=(txt,cls='')=>`<span class="tag ${cls}">${esc(txt)}</span>`;
const gapTag=txt=>tag('فجوة: '+txt,'gap');
function statusTag(s){
  if(!s)return gapTag('حالة غير مذكورة');
  if(/يحتاج تحقق/.test(s))return tag(s,'warn');
  if(/جزئي/.test(s))return tag(s,'gap');
  if(/رسمي/.test(s))return tag(s,'ok');
  return tag(s);
}

/* ================= الفهرس الحي: بطل وبحث وأدلة وموضوع حقيقي ================= */
const ctxGet=()=>store.get('ctx',null);
async function homeView(){
  const [meta,ma,aud,facets,topicPage]=await Promise.all([
    load('meta.json'),load('programmes-ma.json').catch(()=>[]),
    load('audiences.json').catch(()=>({fields:[],proposed_topics:[]})),
    load('facets.json').catch(()=>null),load('topics-page-1.json').catch(()=>[])]);
  META=meta;const st=meta.stats;
  $('#footerMeta').textContent=`بيانات مولّدة في ${meta.generated} · ${meta.review_label} · المحتوى عربي؛ الواجهات الأخرى واجهة فقط`;
  const last=store.get('last',null),done=doneTopics().length,ctx=ctxGet();
  const compare=store.get('compare',[]);
  const featMap=(meta.maps||[]).find(m=>m.id==='andalus')||(meta.maps||[])[0]||{};
  const dayIdx=topicPage.length?Math.floor(Date.now()/86400000)%topicPage.length:0;
  const featTopic=topicPage[dayIdx]||{};
  setView(`
  <section class="hero-index" aria-labelledby="heroTitle">
    <p class="desk-kicker">فهرس حي للتاريخ والحضارة والتراث</p>
    <h1 id="heroTitle">بين الوثيقة<br>و<span class="w-athar">الأثر</span></h1>
    <p class="hero-sub">دروسك وبرنامجك كما يُدرَّس في بلده ونماذج امتحانك وخرائطك —
    كل ملف بمصدره وحالة تحققه واكتماله على وجهه قبل أن تنقر، وكل فجوة موسومة في مكانها.</p>
    <form class="hero-search" id="quickSieve" role="search">
      <label class="sr-only" for="qsInput">ابحث في الفهرس</label>
      <input id="qsInput" type="search" placeholder="ابحث: ابن خلدون، andalus، كامبريدج، فلسطين…" autocomplete="off">
      <button class="btn" type="submit">بحث</button>
    </form>
    <nav class="hero-paths" aria-label="مسارات سريعة">
      <a href="morocco/">إلى دروسي في المغرب</a>
      <a href="exams/">نموذج امتحان تدريبي</a>
      <a href="atlas/">خريطة من الأطلس</a>
      <a href="world/">برنامجي في بلدي</a>
    </nav>
    <p class="hero-review">${tag(meta.review_label,'warn')} ${tag('المحتوى عربي كاملًا؛ واجهات en/fr/es واجهة فقط والمحتوى غير العربي 0٪')}</p>
    <nav class="persona-paths" aria-label="مسارات بحسب من أنت">
      <a href="morocco/"><strong>طالب مغربي</strong><span>جامعتك وسداسيك ودروسك</span></a>
      <a href="world/"><strong>طالب دولي</strong><span>برنامجك كما يُدرَّس في بلدك</span></a>
      <a href="search/"><strong>باحث</strong><span>مصطلح وجامعة ووثيقة بمصدرها</span></a>
      <a href="exams/"><strong>ليلة الامتحان</strong><span>نموذج وتصحيح وبطاقات مراجعة</span></a>
    </nav>
    <div class="time-ruler">
      <label for="centuryRange">مسطرة الزمن — حرّك إلى قرن وابحث فيه</label>
      <input id="centuryRange" type="range" min="7" max="21" step="1" value="12" aria-describedby="centuryOut">
      <output id="centuryOut" for="centuryRange">القرن 12م</output>
      <a class="btn ghost small" id="centuryGo" href="#/search?q=${encodeURIComponent('القرن الثاني عشر')}">ابحث في هذا القرن ←</a>
    </div>
    <div class="data-strip" aria-label="أدلة المنصة وأعدادها">
      <div><b>${num(st.topics)}</b><span>موضوعًا بعمق متفاوت موسوم في صفحته</span></div>
      <div><b>${num(st.exams)}</b><span>نموذجًا مولّدًا تدريبيًا مقترحًا — لا أوراق رسمية</span></div>
      <div><b>${num(st.programmes)}</b><span>برنامجًا في ${num(st.countries)} دولة وإقليمًا · ${num(st.units)} وحدة</span></div>
      <div><b>${num(st.maps)}</b><span>خريطة ببديل نصي وجدول مواضع</span></div>
      <div><b>${num(st.glossary)}</b><span>مصطلحًا في المعجم بأصله وسياقه</span></div>
    </div>
    <p class="evidence-note">${esc(meta.status_note)}</p>
  </section>

  <section class="featured" aria-labelledby="featTitle">
    <div class="index-head"><h2 id="featTitle">من الفهرس اليوم</h2>
      <span class="source-note">موضوع وخريطة ونموذج حقيقيون، لا صور مخزون</span></div>
    <div class="feature-grid">
      <a class="feature-map" href="#/map/${encodeURIComponent(featMap.id||'andalus')}">
        <img src="${esc(CFG.assetBase+'maps/'+(featMap.id||'andalus')+'.svg')}" alt="خريطة ${esc(featMap.title||'الأندلس')}" loading="lazy">
        <strong>${esc(featMap.title||'الأندلس')}</strong>
        <span>خريطة من الأطلس بمفتاحها ومواضعها ومصدرها ودرجة ثقتها داخل صفحتها.</span>
      </a>
      <div class="feature-list">
        ${featTopic.id?`<a href="#/topic/${encodeURIComponent(featTopic.id)}"><small>موضوع اليوم · ${esc(featTopic.domain||'')}</small>
          <strong>${esc(featTopic.title)}</strong>
          <span>${esc(featTopic.handout_level_ar||'بطاقة مرجعية')} · ${num(featTopic.word_count)} كلمة شرح · ${num(featTopic.exam_count)} نماذج امتحان</span></a>
        <a href="#/exams?t=${encodeURIComponent(featTopic.id)}"><small>تدرّب الآن</small>
          <strong>نماذج امتحان «${esc(featTopic.title)}»</strong>
          <span>نماذج مولّدة تدريبية مقترحة بعناصر إجابة وشبكة تصحيح مجموعها 20 — ليست أوراقًا رسمية.</span></a>`:''}
        <a href="#/book"><small>اقرأ بلا تشتيت</small><strong>الكتاب المجزأ</strong>
          <span>فصول بمراسٍ ثابتة وتنزيل حقيقي ملفًا على جهازك، لا زر مشاركة متنكّر.</span></a>
      </div>
    </div>
  </section>

  <section class="desk-context" aria-labelledby="ctxTitle">
    <div class="index-head"><h2 id="ctxTitle">سياقي</h2>
      <span class="source-note">يُحفظ على جهازك فقط ويُلغى بنقرة</span></div>
    ${ctx?`<p>سياقك المحفوظ: <strong>${esc(ctx.label)}</strong>
      <a class="btn small" href="${esc(ctx.href)}">تابع من سياقي ←</a>
      <button class="btn ghost small" id="ctxClear" type="button">إلغاء السياق</button></p>`:''}
    <form class="sentence" id="sentenceForm">
      <span>أنا طالب مغربي في</span>
      <label class="sr-only" for="uniSel">الجامعة</label>
      <select id="uniSel">${ma.map(p=>`<option value="${esc(p.id)}">${esc(p.institution)}</option>`).join('')}</select>
      <span>في السداسي</span>
      <label class="sr-only" for="semSel">السداسي</label>
      <select id="semSel">${[1,2,3,4,5,6].map(n=>`<option value="S${n}">S${n}</option>`).join('')}</select>
      <button class="btn" type="submit">إلى دروسي ←</button>
    </form>
    <div class="lens-row" role="group" aria-label="عدسات الدخول">
      <a class="chip" href="world/">طالب دولي: برنامجي كما يُدرَّس في بلدي</a>
      <a class="chip" href="search/">باحث: بحث بمصطلح أو جامعة</a>
      <a class="chip" href="exams/">أستاذ/طالب: نماذج الامتحان التدريبية</a>
      <a class="chip" href="atlas/">مهني تراث: خرائط ومواضع</a>
      <a class="chip" href="book/">قارئ: الكتاب المجزأ</a>
      ${compare.length?`<a class="chip" href="#/compare">المقارنة (${num(compare.length)}/4)</a>`:''}
    </div>
  </section>

  ${last?`<section class="continue-dig" aria-label="استئناف">
    <div><strong>استأنف من حيث توقفت</strong><p>${esc(last.title)} · أنجزت ${num(done)} درسًا</p></div>
    <a class="btn" href="#/topic/${encodeURIComponent(last.id)}">عودة إلى الدرس ←</a></section>`:''}

  <div class="index-head"><h2>أبواب المجالات</h2>
    <span class="source-note">حالة كل باب على بابه</span></div>
  <div class="routes">
    ${(aud.fields||[]).map(f=>{const c=((aud.coverage||{}).by_field||{})[f.id]||{};
      const closed=f.id==='maqasid_strategies';
      return `<a class="route" href="#/search?q=${encodeURIComponent(f.ar)}">
      <span class="route-kicker">${closed?'باب مغلق حتى مراجعة أصولية موقعة':num(c.programmes_primary||0)+' برنامجًا أساسيًا · '+num(c.countries_with_primary||0)+' دولة وإقليمًا · '+num(c.topics_total||0)+' موضوعًا'}</span>
      <strong>${esc(f.ar)}</strong>
      <p>${esc(f.definition||'')}</p>
      <p class="route-meta">${esc((f.audiences||[]).join(' · '))}</p></a>`}).join('')}
  </div>
  ${(aud.proposed_topics||[]).length?`<div class="index-head"><h2>موضوعات مقترحة قيد الإعداد</h2>
    <span class="source-note">ليست دروسًا منشورة</span></div>
  <p class="source-note">مقترحة بمحاورها ومصادرها المرشحة. باب المقاصدية مغلق في النسخة العامة حتى مراجعة أصولية موقعة.</p>
  <div class="routes">${aud.proposed_topics.map(t=>`<div class="route"><span class="route-kicker">${esc(t.field||'')}</span>
    <strong>${esc(t.title_ar)}</strong><p class="route-meta">${esc(t.status_ar||'قيد الإعداد والمراجعة المتخصصة')}</p>
    <p>${(t.axes_ar||[]).slice(0,3).map(esc).join(' · ')}</p></div>`).join('')}</div>`:''}

  <div class="index-head"><h2>مداخل الفهرس</h2>
    <span class="source-note">كل مدخل يحمّل شريحة واحدة</span></div>
  <div class="routes">
    <a class="route" href="#/world"><span class="route-kicker">بالبلد</span><strong>${num(facets?facets.countries.length:st.countries)} بلدًا وإقليمًا</strong><p class="route-meta">${num(st.programmes)} برنامجًا · ${num(st.units)} وحدة — فلسطين و«إسرائيل (دولة احتلال)» حاضرتان معًا موسومتين</p></a>
    <a class="route" href="#/topics"><span class="route-kicker">بالمجال</span><strong>${num(facets?facets.domains.length:0)} مجالًا موضوعيًا</strong><p class="route-meta">${num(st.topics)} موضوعًا — 30 في الصفحة</p></a>
    <a class="route" href="#/exams"><span class="route-kicker">بالدرس</span><strong>${num(st.exams)} نموذجًا مولّدًا تدريبيًا</strong><p class="route-meta">10 لكل موضوع — ليست امتحانات حقيقية بجامعة وسنة</p></a>
    <a class="route" href="#/atlas"><span class="route-kicker">بالمكان</span><strong>${num(st.maps)} خريطة ورسمًا</strong><p class="route-meta">مفتاح وبديل نصي وجدول مواضع لكل خريطة</p></a>
    <a class="route" href="#/book"><span class="route-kicker">بالقراءة</span><strong>الكتاب المجزأ</strong><p class="route-meta">فصول بمراسٍ ثابتة وتنزيل حقيقي ملفًا على جهازك</p></a>
    <a class="route" href="#/glossary"><span class="route-kicker">بالمصطلح</span><strong>${num(st.glossary)} مصطلحًا</strong><p class="route-meta">بأصله ولغته وسياقه</p></a>
  </div>
  `,'الفهرس الحي','home');
  $('#sentenceForm').addEventListener('submit',e=>{
    e.preventDefault();
    const id=$('#uniSel').value,sem=$('#semSel').value;
    const label=$('#uniSel').selectedOptions[0].textContent+' — '+sem;
    store.set('ctx',{label,href:`#/morocco/${encodeURIComponent(id)}/${sem}`});
    location.hash=`#/morocco/${encodeURIComponent(id)}/${sem}`;
  });
  const cc=$('#ctxClear');
  if(cc)cc.addEventListener('click',()=>{store.set('ctx',null);homeView();});
  const qs=$('#qsInput');
  qs.addEventListener('input',()=>{if(qs.value.trim().length>=2)instantSuggest(qs);});
  const cr=$('#centuryRange');
  if(cr){const names={7:'السابع',8:'الثامن',9:'التاسع',10:'العاشر',11:'الحادي عشر',12:'الثاني عشر',13:'الثالث عشر',14:'الرابع عشر',15:'الخامس عشر',16:'السادس عشر',17:'السابع عشر',18:'الثامن عشر',19:'التاسع عشر',20:'العشرون',21:'الحادي والعشرون'};
    const upd=()=>{const v=cr.value;$('#centuryOut').textContent='القرن '+v+'م';
      $('#centuryGo').href='#/search?q='+encodeURIComponent('القرن '+names[v]);};
    cr.addEventListener('input',upd);upd();}
  $('#quickSieve').addEventListener('submit',e=>{
    e.preventDefault();
    rememberSearch(qs.value.trim());location.hash='#/search?q='+encodeURIComponent(qs.value.trim());
  });
}

/* المقارنة: حتى أربعة ملفات */
function compareToggle(kind,id,title){
  let c=store.get('compare',[]);
  const key=kind+':'+id;
  if(c.some(x=>x.key===key))c=c.filter(x=>x.key!==key);
  else if(c.length<4)c=[...c,{key,kind,id,title}];
  store.set('compare',c);return c;
}
async function compareView(){
  const c=store.get('compare',[]);
  const cards=[];
  for(const x of c){
    try{
      if(x.kind==='programme'){
        const p=await load('programme-'+x.id+'.json');
        cards.push(`<article class="route"><span class="route-kicker">برنامج · ${esc(p.country_ar||'')}</span>
          <strong>${esc(p.institution)}</strong>
          <p>${esc(p.degree_ar||p.label||'')}</p>
          <p class="route-meta">الحالة: ${esc(p.status_ar||'غير مذكورة')} · المصدر: ${esc(p.source_type_ar||'غير محدد')} ·
          اللغة: ${esc(p.language_ar||'غير مذكورة')} · سنة الدليل: ${esc(p.catalogue_year_ar||'غير مذكورة')} ·
          ${num(p.unit_count)} وحدة</p>
          <p><a class="btn ghost small" href="#/programme/${encodeURIComponent(x.id)}">افتح الملف</a>
          <button class="btn ghost small" type="button" data-uncompare="${esc(x.key)}">أزل من المقارنة</button></p></article>`);
      }else{
        const t=await load('topic-'+x.id+'.json');
        cards.push(`<article class="route"><span class="route-kicker">موضوع · ${esc(t.domain||'')}</span>
          <strong>${esc(t.title)}</strong>
          <p class="route-meta">العمق: ${esc(t.handout_level_ar||'بطاقة مرجعية')} · المراجعة: ${esc(t.review_status_ar||'قيد المراجعة')}</p>
          <p><a class="btn ghost small" href="#/topic/${encodeURIComponent(x.id)}">افتح الملف</a>
          <button class="btn ghost small" type="button" data-uncompare="${esc(x.key)}">أزل من المقارنة</button></p></article>`);
      }
    }catch(e){cards.push(`<article class="route"><strong>${esc(x.title)}</strong><p class="route-meta">تعذّر تحميل هذا الملف الآن.</p></article>`)}
  }
  setView(`<div class="view-head"><p class="crumb"><a href="#/">الرئيسية</a> ← المقارنة</p>
  <h1>المقارنة</h1>
  <p class="lede">حتى أربعة ملفات جنبًا إلى جنب بحالتها ومصدرها؛ المقارنة لا تسطّح الاعتمادات والسنوات واللغات — كل ملف كما هو في بلده.</p></div>
  ${cards.length?`<div class="routes">${cards.join('')}</div>`
    :'<p class="empty">قائمة المقارنة فارغة. أضف برنامجًا أو موضوعًا من صفحته بزر «أضف إلى المقارنة».</p>'}
  `,'المقارنة','compare');
  $$('[data-uncompare]').forEach(b=>b.addEventListener('click',()=>{
    const [kind,id]=b.dataset.uncompare.split(/:(.+)/).filter(Boolean);
    compareToggle(kind,id,'');compareView();
  }));
}

/* الكتاب المجزأ: فصول بمراسٍ، أسهم وسحب وبحث واستئناف وتنزيل حقيقي */
async function bookView(chapterId){
  const topics=await load('topics-index.json');
  if(!chapterId){
    const pos=store.get('book-pos',null);
    setView(`<div class="view-head"><p class="crumb"><a href="#/">الرئيسية</a> ← الكتاب</p>
    <h1>كتاب بين الوثيقة والأثر</h1>
    <p class="lede">كتاب مجزأ بفصول ذات مراسٍ ثابتة؛ اقرأ هنا أو نزّل فصلًا أو الكتاب كاملًا ملفًا حقيقيًا على جهازك (لا مشاركة).</p>
    <p><a class="btn" href="book/bayna-book.md" download>تنزيل الكتاب كاملًا Markdown</a>
    ${pos?`<a class="btn ghost" href="#/book/${encodeURIComponent(pos)}">استأنف من آخر فصل</a>`:''}</p>
    <form class="sieve-row" id="bookSearch" role="search">
      <label class="sr-only" for="bq">ابحث في فصول الكتاب</label>
      <input id="bq" type="search" placeholder="ابحث في عناوين الفصول ومجالاتها…">
      <button class="btn ghost" type="submit">بحث</button>
    </form></div>
    <div class="finds" id="bookList">${topics.map((t,i)=>`<a class="find" href="#/book/${encodeURIComponent(t.id)}">
      <span class="find-code">فصل ${num(i+1)} · ${esc(t.domain)}</span><strong>${esc(t.title)}</strong>
      <span class="tag-row">${tag(num(t.word_count)+' كلمة')}</span></a>`).join('')}</div>
    `,'الكتاب المجزأ','book');
    $('#bookSearch').addEventListener('submit',e=>{
      e.preventDefault();const q=norm($('#bq').value);
      $$('#bookList .find').forEach(el=>{el.style.display=norm(el.textContent).includes(q)?'':'none'});
    });
    return;
  }
  const idx=topics.findIndex(t=>t.id===chapterId);
  const t=await load('topic-'+chapterId+'.json');
  store.set('book-pos',chapterId);
  const ch=t.course_handout||{};
  const prev=idx>0?topics[idx-1]:null,next=idx>=0&&idx<topics.length-1?topics[idx+1]:null;
  setView(`<div class="view-head"><p class="crumb"><a href="#/">الرئيسية</a> ← <a href="#/book">الكتاب</a> ← فصل ${num(idx+1)}</p>
  <h1>${esc(t.title)}</h1>
  <div class="tag-row">${tag(t.domain||'')}${tag(t.review_status_ar||'قيد المراجعة التخصصية')}</div>
  <p class="lesson-actions">
    ${prev?`<a class="btn ghost small" href="#/book/${encodeURIComponent(prev.id)}">→ الفصل السابق</a>`:''}
    ${next?`<a class="btn ghost small" href="#/book/${encodeURIComponent(next.id)}">الفصل التالي ←</a>`:''}
    <a class="btn small" href="book/${encodeURIComponent(chapterId)}.md" download>تنزيل هذا الفصل</a>
    <button class="btn ghost small" type="button" data-print="1">طباعة</button></p></div>
  <article class="book-chapter" id="bookChapter">
    ${(ch.intro||'').split(/\n\s*\n/).filter(Boolean).map(p=>`<p>${esc(p)}</p>`).join('')}
    ${(ch.chapters||[]).map(c=>`<h2>${esc(c.title||'')}</h2>${String(c.body||'').split(/\n\s*\n/).filter(Boolean).map(p=>`<p>${esc(p)}</p>`).join('')}`).join('')}
  </article>
  <p class="lesson-actions">
    ${prev?`<a class="btn ghost small" href="#/book/${encodeURIComponent(prev.id)}">→ الفصل السابق</a>`:''}
    ${next?`<a class="btn ghost small" href="#/book/${encodeURIComponent(next.id)}">الفصل التالي ←</a>`:''}</p>
  `,t.title,'book');
  let tx=null;const el=$('#bookChapter');
  el.addEventListener('touchstart',e=>{tx=e.touches[0].clientX},{passive:true});
  el.addEventListener('touchend',e=>{
    if(tx===null)return;const dx=e.changedTouches[0].clientX-tx;tx=null;
    if(Math.abs(dx)<60)return;
    if(dx>0&&next)location.hash='#/book/'+encodeURIComponent(next.id);
    if(dx<0&&prev)location.hash='#/book/'+encodeURIComponent(prev.id);
  },{passive:true});
}

/* ================= المغرب ================= */
async function moroccoView(progId,sem){
  const ma=await load('programmes-ma.json').catch(()=>[]);
  if(!progId){
    setView(`<div class="view-head"><p class="crumb"><a href="#/">الرئيسية</a> ← المغرب</p>
    <h1>المغرب</h1>
    <p class="lede">اختر جامعتك ثم سداسيّك: وكل وحدة باب إلى درسها الكامل وامتحاناتها.</p>
    <div class="notice"><p><strong>صدق البيانات:</strong> هندسة الإجازة الحالية 42 وحدة (7×6): الفصول الأربعة الأولى جذع وطني مشترك «التاريخ والتراث» (وثيقة أبريل 2023)، والتمايز الجامعي في مسار S5/S6. كل برنامج موسوم بحالة تحققه وروابط مصادره الرسمية؛ ما لم يثبت علنًا موسوم «جزئي» أو «يحتاج تحققًا». لا نسبة تغطية مضللة هنا.</p></div></div>
    <div class="finds">${ma.map(p=>`<a class="find" href="#/morocco/${encodeURIComponent(p.id)}">
      <span class="find-code">${esc(p.city||p.country_ar||'')}</span><strong>${esc(p.institution)}</strong>
      <p>${esc(p.degree_ar||p.label||'')}</p>
      <span class="tag-row">${statusTag(p.status_ar)}${tag(num(p.unit_count)+' وحدة')}${p.city?tag(p.city):gapTag('المدينة غير مذكورة')}</span></a>`).join('')}</div>
    `,'المغرب','morocco');return;
  }
  const p=await load('programme-'+progId+'.json');
  const semesters=p.semesters||[];
  const focus=sem?semesters.find(s=>s.label===sem):null;
  const shown=focus?[focus]:semesters;
  setView(`<div class="view-head"><p class="crumb"><a href="#/">الرئيسية</a> ← <a href="#/morocco">المغرب</a> ← ${esc(p.institution)}</p>
  <h1>${esc(p.institution)}</h1>
  <p class="lede">${esc(p.degree_ar||p.label||'')} — النقر على وحدة يفتح درسها الكامل داخل المنصة.</p>
  <div class="tag-row">${statusTag(p.status_ar)}${tag('لغة التدريس: '+(p.language_ar||'غير مذكورة في المصدر'))}${tag('سنة الدليل: '+(p.catalogue_year_ar||'غير مذكورة'))}
  ${(p.urls||[]).length?tag('روابط مصدر: '+p.urls.length,'ok'):gapTag('لا رابط مصدر رسمي بعد')}</div>
  <div class="filters" role="group" aria-label="اختيار السداسي">
    <a class="chip" href="#/morocco/${encodeURIComponent(progId)}" aria-pressed="${!sem}">كل السداسيات</a>
    ${semesters.map(s=>`<a class="chip" href="#/morocco/${encodeURIComponent(progId)}/${encodeURIComponent(s.label)}" aria-pressed="${sem===s.label}">${esc(s.label)}</a>`).join('')}
  </div></div>
  <div class="sem-layers">${shown.map((s,i)=>`
    <section class="sem-layer s${(i%5)+1}" aria-label="السداسي ${esc(s.label)}">
      <h3>السداسي ${esc(s.label)} <small>· ${num((s.units||[]).length)} وحدات</small></h3>
      <div class="units">${(s.units||[]).map(u=>{
        const t=(u.topics||[])[0];
        const inner=`<strong>${esc(u.name||'وحدة بلا اسم في المصدر')}</strong>
          <small>${u.code?esc(u.code)+' · ':''}${u.type_ar?esc(u.type_ar):'النوع غير مذكور في المصدر'}${t?'':' · <span class="no-lesson">لا درس مرتبط بعد — فجوة</span>'}</small>`;
        return t?`<a class="unit-chip" href="#/topic/${encodeURIComponent(t)}">${inner}</a>`
                 :`<span class="unit-chip" aria-disabled="true">${inner}</span>`;
      }).join('')}</div>
    </section>`).join('')}</div>
  <p class="source-note">حالة هذا البرنامج: ${esc(p.status_ar||'غير مذكورة')}. الوحدة بلا درس موسومة فجوةً ولا تُخفى.</p>
  `,p.institution,'morocco');
}

/* ================= برامج العالم ================= */
async function worldView(params){
  const facets=await load('facets.json');
  const country=params.get('c')||'';
  const qRaw=params.get('q')||'', q=norm(qRaw);
  const page=Math.max(1,parseInt(params.get('p')||'1',10)),per=30;
  let list=[],totalNote='';
  if(country){
    const c=facets.countries.find(x=>x.name_ar===country);
    list=c?await load('programmes-by-country/'+c.code+'.json').catch(()=>[]):[];
    if(q)list=list.filter(p=>norm(p.institution+' '+(p.institution_original||'')+' '+(p.degree_ar||'')).includes(q));
    totalNote=`شريحة ${esc(country)} وحدها حُمّلت (${num(list.length)} برنامجًا) لا فهرس العالم كله.`;
  }else if(q){
    const shard=await load('search-programme.json').catch(()=>[]);
    const hits=shard.filter(it=>q.split(' ').every(t=>norm(it.t+' '+(it.a||'')+' '+(it.s||'')).includes(t)));
    list=hits.map(it=>({id:it.u.replace('#/programme/',''),institution:it.t,country_ar:'',degree_ar:it.a||'',unit_count:0,status_ar:'',language_ar:''}));
    totalNote=`بحث في شريحة البرامج وحدها: ${num(list.length)} نتيجة.`;
  }
  const pages=Math.max(1,Math.ceil(list.length/per));
  const slice=list.slice((page-1)*per,page*per);
  const shownCountries=q&&!country?facets.countries.filter(c=>norm(c.name_ar).includes(q)):facets.countries;
  setView(`<div class="view-head"><p class="crumb"><a href="#/">الرئيسية</a> ← العالم</p>
  <h1>برامج العالم</h1>
  <p class="lede">كل برنامج كما يُدرَّس في بلده وبنيته ولغته، لا بإطار مغربي. فلسطين و«إسرائيل (دولة احتلال)» حاضرتان معًا؛ لا استبعاد في فضاء المعرفة.</p>
  <form class="sieve-row" id="worldSearch" role="search" style="margin-top:1rem">
    <label class="sr-only" for="wq">ابحث عن جامعة أو بلد أو شهادة</label>
    <input id="wq" type="search" value="${esc(qRaw)}" placeholder="جامعة، بلد، شهادة… مثال: كامبريدج، اليابان، تراث">
    <button class="btn" type="submit">بحث</button>
  </form>
  <p class="source-note">${num(facets.countries.length)} بلدًا وإقليمًا · ${num(facets.stats.programmes)} برنامجًا · ${num(facets.stats.units)} وحدة. اختر بلدًا فتُحمَّل شريحته وحدها؛ ${totalNote}</p>
  <div class="country-cloud" aria-label="البلدان">
    <a class="chip" href="#/world" aria-pressed="${!country}">كل البلدان (${num(facets.countries.length)})</a>
    ${shownCountries.map(c=>`<a class="chip" href="#/world?c=${encodeURIComponent(c.name_ar)}" aria-pressed="${country===c.name_ar}">${esc(c.name_ar)} · ${num(c.programmes)}</a>`).join('')}
  </div>
  ${country||q?`<p class="source-note">يُعرض ${num(slice.length)} من ${num(list.length)} برنامجًا — الصفحة ${num(page)} من ${num(pages)}.</p>`:'<p class="source-note">اختر بلدًا أعلاه أو ابحث باسم جامعة؛ لا تُعرض آلاف البطاقات دفعة واحدة.</p>'}
  </div>
  <div class="finds">${slice.map(p=>`<a class="find" href="#/programme/${encodeURIComponent(p.id)}">
    <span class="find-code">${esc(p.country_ar||country)}${p.city?' · '+esc(p.city):''}</span>
    <strong>${esc(p.institution)}</strong>
    <p>${esc(p.degree_ar||p.label||'')}${p.institution_original?` <span dir="auto">(${esc(p.institution_original)})</span>`:''}</p>
    <span class="tag-row">${p.status_ar?statusTag(p.status_ar):''}${p.unit_count?tag(num(p.unit_count)+' وحدة'):''}${tag(p.language_ar||'اللغة غير مذكورة')}</span></a>`).join('')||(country||q?'<p class="empty">لا برنامج يطابق بحثك. جرّب اسمًا آخر أو بلدًا آخر.</p>':'')}</div>
  <nav class="pager" aria-label="صفحات البرامج">
    ${page>1?`<a class="btn ghost small" href="#/world?c=${encodeURIComponent(country)}&q=${encodeURIComponent(qRaw)}&p=${page-1}">السابق</a>`:''}
    ${list.length?`<span>صفحة ${num(page)} / ${num(pages)}</span>`:''}
    ${page<pages?`<a class="btn ghost small" href="#/world?c=${encodeURIComponent(country)}&q=${encodeURIComponent(qRaw)}&p=${page+1}">التالي</a>`:''}
  </nav>`,'برامج العالم','world');
  $('#worldSearch').addEventListener('submit',e=>{
    e.preventDefault();location.hash='#/world?q='+encodeURIComponent($('#wq').value.trim());
  });
}

async function programmeView(id){
  const p=await load('programme-'+id+'.json');
  const urls=[...new Set([...(p.urls||[]),p.url].filter(Boolean))].map(safeUrl).filter(Boolean);
  setView(`<div class="view-head"><p class="crumb"><a href="#/">الرئيسية</a> ← <a href="#/world">العالم</a> ← ${esc(p.country_ar||'')}</p>
  <h1>${esc(p.institution)}</h1>
  <p class="lede">${esc(p.degree_ar||p.label||'')} — كما يُدرَّس في ${esc(p.country_ar||'بلده')}، ببنيته الأصلية.</p>
  <div class="tag-row">${statusTag(p.status_ar)}${tag('المصدر: '+(p.source_type_ar||'غير محدد النوع'))}
  ${tag('لغة التدريس: '+(p.language_ar||'غير مذكورة في المصدر'))}${tag('سنة الدليل: '+(p.catalogue_year_ar||'غير مذكورة'))}
  ${tag(num(p.unit_count)+' وحدة')}${p.partial?gapTag('برنامج جزئي'):''}${tag('اكتمال البيانات: '+num(Math.min(100,(p.unit_count?40:0)+((p.urls||[]).length?25:0)+(p.catalogue_year_ar&&!/غير/.test(p.catalogue_year_ar)?15:0)+(p.language_ar&&!/غير/.test(p.language_ar)?10:0)+(p.partial?0:10)))+'٪')}</div>
  <p class="lesson-actions"><button class="btn ghost small" id="cmpProg" type="button">أضف إلى المقارنة (حتى 4)</button></p>
  ${p.structure_notes_ar?`<div class="notice"><p>${esc(p.structure_notes_ar)}</p></div>`:''}
  ${p.assessment_style_ar?`<p><strong>أسلوب التقويم:</strong> ${esc(p.assessment_style_ar)}</p>`:''}
  ${urls.length?`<p><strong>مصادر البرنامج:</strong> ${urls.map((u,i)=>`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">رابط المصدر ${num(i+1)} ↗</a>`).join(' · ')}</p>`
    :`<div class="notice gap"><p>فجوة: لا رابط مصدر لهذا البرنامج في البيانات الحالية؛ حالته موسومة أعلاه ولا يُدّعى توثيقه.</p></div>`}
  </div>
  <h2>بنية البرنامج — الفصول والوحدات</h2>
  <div class="itinerary">${(p.semesters||[]).map(s=>`
    <section class="station"><h3>${esc(s.label)} <small>· ${num((s.units||[]).length)} وحدات</small></h3>
    <ul class="units">${(s.units||[]).map(u=>{
      const t=(u.topics||[])[0];
      return `<li>${t?`<a href="#/topic/${encodeURIComponent(t)}">${esc(u.name||'وحدة بلا اسم')}</a>`:`<strong>${esc(u.name||'وحدة بلا اسم في المصدر')}</strong>`}
      <small>${[u.code,u.original_name,u.type_ar,u.credits?('أرصدة: '+u.credits):''].filter(Boolean).map(esc).join(' · ')||'الرمز والنوع والأرصدة غير مذكورة في المصدر'}</small></li>`;
    }).join('')}</ul></section>`).join('')||'<p class="empty">فجوة: لا فصول معروضة لهذا البرنامج في البيانات الحالية.</p>'}</div>
  <p class="lesson-actions"><button class="btn ghost" id="dlProg" type="button">تنزيل البرنامج Markdown</button>
  <button class="btn ghost" type="button" data-print="1">طباعة</button></p>
  `,p.institution,'world');
  const cp=$('#cmpProg');if(cp)cp.addEventListener('click',()=>{compareToggle('programme',p.id,p.institution);cp.textContent='أُضيف — افتح المقارنة من الأقسام';});
  $('#dlProg').addEventListener('click',()=>{
    const md='# '+p.institution+'\n\n'+(p.degree_ar||'')+' — '+(p.country_ar||'')+'\nالحالة: '+(p.status_ar||'')+'\n\n'+
      (p.semesters||[]).map(s=>'## '+s.label+'\n'+(s.units||[]).map(u=>'- '+(u.name||'')+(u.code?' ('+u.code+')':'')).join('\n')).join('\n\n');
    download(p.id+'.md',md);
  });
}
function download(name,text){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}));
  a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}

/* ================= المواضيع والدروس ================= */
async function topicsView(params){
  const facets=await load('facets.json').catch(()=>null);
  const d=params.get('d')||'';
  const page=Math.max(1,parseInt(params.get('p')||'1',10)),per=30;
  let all,pages,total;
  if(d&&facets){
    const f=facets.domains.find(x=>x.name===d);
    all=f?await load('topics-by-domain/'+f.slug+'.json').catch(()=>[]):[];
    total=all.length;pages=Math.max(1,Math.ceil(total/per));
    all=all.slice((page-1)*per,page*per);
  }else{
    total=facets?facets.stats.topics:0;
    pages=facets?facets.topic_pages:1;
    all=await load('topics-page-'+Math.min(page,pages)+'.json').catch(()=>[]);
  }
  const list=all;
  const domains=facets?facets.domains.map(x=>x.name):[];
  setView(`<div class="view-head"><p class="crumb"><a href="#/">الرئيسية</a> ← المواضيع</p>
  <h1>المواضيع والدروس</h1>
  <p class="lede">${num(total)} موضوعًا${d?' في مجال «'+esc(d)+'»':''}، كلٌّ ملف على وجهه: مجاله وعمقها وعدد نماذج امتحانها على وجهها، بلا تجميل.</p>
  <div class="filters" aria-label="تصفية بالمجال">
    <a class="chip" href="#/topics" aria-pressed="${!d}">كل المجالات</a>
    ${(facets?facets.domains:[]).map(x=>`<a class="chip" href="#/topics?d=${encodeURIComponent(x.name)}" aria-pressed="${d===x.name}">${esc(x.name)} <span class="chip-count">${num(x.topics)}</span></a>`).join('')}
  </div>
  <p class="source-note">يُعرض ${num(list.length)} من ${num(total)} موضوعًا — الصفحة ${num(page)} من ${num(pages)}${d?' · حُمّلت شريحة المجال وحدها':''}.</p></div>
  <div class="finds">${list.map(t=>`<a class="find" href="#/topic/${encodeURIComponent(t.id)}">
    <span class="find-code">${esc(t.domain)}${t.international_code?' · '+esc(t.international_code):''}</span>
    <strong>${esc(t.title)}</strong>
    <span class="tag-row">${tag(t.handout_level_ar||'بطاقة مرجعية')}${tag(num(t.word_count)+' كلمة شرح')}
    ${t.word_count<350?gapTag('موجزة — تُستكمل'):''}${tag(num(t.exam_count)+' نماذج امتحان')}
    ${isDone(t.id)?'<span class="done-mark">✓ أنجزتَها</span>':''}</span></a>`).join('')}</div>
  <nav class="pager" aria-label="صفحات المواضيع">
    ${page>1?`<a class="btn ghost small" href="#/topics?d=${encodeURIComponent(d)}&p=${page-1}">السابق</a>`:''}
    <span>صفحة ${num(page)} / ${num(pages)}</span>
    ${page<pages?`<a class="btn ghost small" href="#/topics?d=${encodeURIComponent(d)}&p=${page+1}">التالي</a>`:''}
  </nav>`,'المواضيع والدروس','topics');
}

function dateLabel(k){
  if(typeof k==='string')return['',k];
  return[[k.gregorian,k.hijri,k.date].filter(Boolean).join(' · '),k.event||''];
}
async function topicView(id){
  const [t,myExams,maps]=await Promise.all([load('topic-'+id+'.json'),load('exams-by-topic/'+id+'.json').catch(()=>[]),load('maps-index.json')]);
  store.set('last',{id:t.id,title:t.title});
  const sa=t.study_aids||{},ch=t.course_handout||{};
  const axes=t.official_axes||[],bib=t.core_bibliography||[];
  const dates=(sa.key_dates||[]).map(dateLabel).filter(x=>x[0]||x[1]);
  const self=(sa.self_test||[]);
  const myMaps=maps.filter(m=>(t.map_ids||[]).includes(m.id));
  const words=ch.word_count||0;
  const sections=[
    ['goals','ماذا ستتقن؟'],['axes','المحاور'],['explain','الشرح'],['witnesses','الوثائق والشواهد'],
    ['map','الخريطة'],['timeline','الخط الزمني'],['terms','المصطلحات'],['summary','الخلاصة'],
    ['selftest','اختبار ذاتي'],['exams','نماذج الامتحان'],['cards','بطاقات المراجعة']
  ];
  setView(`<div class="view-head"><p class="crumb"><a href="#/">الرئيسية</a> ← <a href="#/topics">المواضيع والدروس</a> ← ${esc(t.domain||'')}</p>
  <h1>${esc(t.title)}</h1>
  <div class="tag-row">${tag(t.handout_level_ar||'بطاقة مرجعية')}${tag(num(words)+' كلمة شرح')}
  ${words<350?gapTag('بطاقة موجزة دون 350 كلمة — تُستكمل'):''}
  ${tag(t.review_status_ar||'قيد المراجعة التخصصية','warn')}
  ${t.national_code?tag('رمز وطني: '+t.national_code):''}
  ${t.institutions_count?tag('تُدرَّس في '+num(t.institutions_count)+' مؤسسة'):''}</div>
  ${ch.intro?`<p class="lede">${esc(ch.intro)}</p>`:''}
  <div class="lesson-actions">
    <button class="btn" id="doneBtn" type="button" aria-pressed="${isDone(t.id)}">${isDone(t.id)?'✓ أنجزتَ هذا الدرس — اضغط للتراجع':'علّم الدرس منجزًا'}</button>
    <a class="btn ghost" href="#sec-exams">إلى نماذج الامتحان (${num(myExams.length)})</a>
    <button class="btn ghost" id="dlLesson" type="button">تنزيل الدرس Markdown</button>
    <button class="btn ghost" type="button" data-print="1">طباعة الدرس</button>
  </div></div>

  <div class="folio">
    <aside class="margin" aria-label="حاشية الدرس">
      <h2>حاشية المخطوط</h2>
      <nav aria-label="أقسام الدرس">${sections.map(s=>`<a href="#sec-${s[0]}"><span class="dot" aria-hidden="true"></span>${s[1]}</a>`).join('')}</nav>
      <div class="margin-box">
        <p><strong>حالة الملف:</strong> ${esc(t.review_status_ar||'قيد المراجعة التخصصية')}</p>
        <p><strong>العمق الحالي:</strong> ${num(words)} كلمة شرح في ${num((ch.chapters||[]).length)} فصول.</p>
        ${words<700?'<p>'+gapTag('عمق دون درس مقرر كامل — ملخص مراجعة')+'</p>':''}
        ${(t.aliases||[]).length?`<p><strong>أسماء أخرى:</strong> ${t.aliases.map(esc).join(' · ')}</p>`:''}
      </div>
      ${dates.length?`<div class="depth-ruler"><h2>مسطرة العمق الزمني</h2>
        <div class="ruler-track">${dates.slice(0,8).map(d=>`<div class="ruler-stop"><b>${esc(d[0])}</b><br>${esc(d[1])}</div>`).join('')}</div></div>`:''}
    </aside>

    <div class="folio-body">
      <section id="sec-goals"><h2><span class="sec-no">١</span>ماذا ستتقن؟</h2>
        ${axes.length?`<div class="notice"><p>الأهداف التالية <strong>مستنتجة من محاور البطاقة</strong>، ليست أهدافًا رسمية منشورة من جامعة — فجوة موثقة لا تُخفى.</p></div>
        <ul class="axes">${axes.map(a=>`<li><strong>أن تشرح وتحلّل: ${esc(a.title.replace(/^\d+[.)]\s*/,''))}</strong></li>`).join('')}</ul>`
        :`<div class="notice gap"><p>فجوة: لا محاور مسجلة لهذا الموضوع بعد، فلا أهداف تُستنتج.</p></div>`}
      </section>

      <section id="sec-axes"><h2><span class="sec-no">٢</span>المحاور</h2>
        ${axes.length?`<ul class="axes">${axes.map(a=>`<li><strong>${esc(a.title)}</strong>
          ${(a.subtopics||[]).length?`<span>${a.subtopics.map(esc).join(' · ')}</span>`:''}</li>`).join('')}</ul>`
          :'<div class="notice gap"><p>فجوة: المحاور غير مسجلة بعد.</p></div>'}
      </section>

      <section id="sec-explain"><h2><span class="sec-no">٣</span>الشرح</h2>
        ${(ch.chapters||[]).map(c=>`<article class="chapter"><h3>${esc(c.heading)}</h3>
          ${c.verification_grade?`<p class="grade">${esc(c.verification_grade)}</p>`:''}
          <div class="prose">${String(c.body||'').split(/\n+/).filter(Boolean).map(p=>`<p>${esc(p)}</p>`).join('')||'<p>فجوة: نص هذا الفصل غير مكتوب بعد.</p>'}</div></article>`).join('')
          ||'<div class="notice gap"><p>فجوة: لا شرح مكتوبًا لهذا الموضوع بعد.</p></div>'}
      </section>

      <section id="sec-witnesses"><h2><span class="sec-no">٤</span>الوثائق والشواهد</h2>
        <p class="source-note">نُضمّن البيان الببليوغرافي ودور كل شاهد؛ نصوص المصادر نفسها لا تُنسخ هنا احترامًا لحقوقها ما لم يثبت إذن أو ملك عام — اقرأها في طبعاتها.</p>
        ${bib.length?`<div class="witnesses">${bib.map(b=>`<article class="witness">
          <strong>${esc(b.title||'بلا عنوان مسجل')}</strong>
          <p>${esc(b.author||'مؤلف غير مذكور')}${b.publication?' — '+esc(b.publication):' — بيان النشر غير مذكور'}</p>
          ${b.role?`<p>${tag(b.role)}</p>`:''}</article>`).join('')}</div>`
          :'<div class="notice gap"><p>فجوة: لا ببليوغرافيا مسجلة لهذا الموضوع بعد.</p></div>'}
      </section>

      <section id="sec-map"><h2><span class="sec-no">٥</span>الخريطة</h2>
        ${myMaps.length?myMaps.map(m=>`<div class="map-frame">
          <img src="${esc(CFG.assetBase+'maps/'+m.id+'.svg')}" alt="${esc(m.desc||m.title)}" loading="lazy">
          <p><strong>${esc(m.title)}</strong> — ${esc(m.era||'')}</p>
          <p class="source-note">المصدر: ${esc(m.source||'غير مذكور')} · ${esc(m.confidence||'')}</p>
          <p><a class="btn ghost small" href="#/map/${encodeURIComponent(m.id)}">افتح الخريطة بمواضعها وجدولها ←</a></p></div>`).join('')
          :`<div class="notice gap"><p>فجوة: لا خريطة مرتبطة بهذا الدرس بعد. تصفح <a href="#/atlas">الأطلس</a> لخرائط المجالات القريبة.</p></div>`}
      </section>

      <section id="sec-timeline"><h2><span class="sec-no">٦</span>الخط الزمني</h2>
        ${dates.length?`<div class="table-scroll"><table><caption>تواريخ مفتاحية — هجرية وميلادية كما في البيانات</caption>
          <thead><tr><th scope="col">التاريخ</th><th scope="col">الحدث</th></tr></thead>
          <tbody>${dates.map(d=>`<tr><td><strong>${esc(d[0]||'غير مذكور')}</strong></td><td>${esc(d[1])}</td></tr>`).join('')}</tbody></table></div>`
          :'<div class="notice gap"><p>فجوة: لا تواريخ مفتاحية مسجلة بعد.</p></div>'}
      </section>

      <section id="sec-terms"><h2><span class="sec-no">٧</span>المصطلحات</h2>
        ${(sa.glossary||[]).length?`<div class="terms">${sa.glossary.map(g=>`<div class="term"><strong>${esc(g.term)}</strong><p>${esc(g.def)}</p></div>`).join('')}</div>`
          :'<div class="notice gap"><p>فجوة: لا مصطلحات مسجلة لهذا الدرس بعد.</p></div>'}
      </section>

      <section id="sec-summary"><h2><span class="sec-no">٨</span>الخلاصة</h2>
        ${sa.summary?`<div class="prose"><p>${esc(sa.summary)}</p></div>`:'<div class="notice gap"><p>فجوة: الخلاصة غير مكتوبة بعد.</p></div>'}
      </section>

      <section id="sec-selftest"><h2><span class="sec-no">٩</span>اختبار ذاتي</h2>
        <p class="source-note">أجب في ذهنك أو على ورقة، ثم اكشف عناصر الإجابة وقارن.</p>
        ${self.length?`<div class="selftest">${self.map((s,i)=>`<div class="st-item">
          <p class="st-q">${num(i+1)}. ${esc(s.q||'سؤال غير مكتوب — فجوة')}</p>
          ${s.answer_elements?`<button class="btn ghost small" type="button" data-reveal="${i}" aria-expanded="false">اكشف عناصر الإجابة</button>
            <div class="st-a" id="st-a-${i}" hidden>${esc(s.answer_elements)}</div>`
            :gapTag('عناصر الإجابة قيد الإعداد')}
        </div>`).join('')}</div>`
        :'<div class="notice gap"><p>فجوة: لا اختبار ذاتي لهذا الدرس بعد.</p></div>'}
      </section>

      <section id="sec-exams"><h2><span class="sec-no">١٠</span>نماذج الامتحان — نماذج هذا الدرس</h2>
        ${myExams.length?`<div class="exam-links">${myExams.map((e,i)=>`<a class="exam-link" href="#/exam/${encodeURIComponent(e.id)}">
          <span class="exam-no">${num(i+1)}</span><span><strong>${esc(e.title)}</strong>
          <small>${esc(e.model_format||'')} · ${esc(e.duration||'')} · عناصر إجابة ${num(e.answer_words)} كلمة · نموذج مقترح لا ورقة رسمية</small></span></a>`).join('')}</div>`
          :'<div class="notice gap"><p>فجوة: لا نماذج امتحان مرتبطة بهذا الدرس بعد.</p></div>'}
      </section>

      <section id="sec-cards"><h2><span class="sec-no">١١</span>بطاقات المراجعة — مراجعة سريعة</h2>
        <div id="flashHost"></div>
      </section>
    </div>
  </div>`,t.title,'topics');
  $('#doneBtn').addEventListener('click',e=>{
    const on=toggleDone(t.id);
    e.currentTarget.setAttribute('aria-pressed',on);
    e.currentTarget.textContent=on?'✓ أنجزتَ هذا الدرس — اضغط للتراجع':'علّم الدرس منجزًا';
  });
  $$('[data-reveal]').forEach(b=>b.addEventListener('click',()=>{
    const a=$('#st-a-'+b.dataset.reveal);const open=a.hidden;
    a.hidden=!open;b.setAttribute('aria-expanded',open);
    b.textContent=open?'أخفِ عناصر الإجابة':'اكشف عناصر الإجابة';
  }));
  const cards=[...(sa.glossary||[]).map(g=>({k:'مصطلح',f:g.term,b:g.def})),
               ...dates.map(d=>({k:'تاريخ مفتاحي',f:d[0],b:d[1]}))];
  renderFlash($('#flashHost'),cards,'لا بطاقات لهذا الدرس بعد — مصطلحاته وتواريخه فجوة موسومة أعلاه.');
  $('#dlLesson').addEventListener('click',()=>{
    const md='# '+t.title+'\n\n'+(ch.intro||'')+'\n\n'+(ch.chapters||[]).map(c=>'## '+c.heading+'\n\n'+(c.body||'')).join('\n\n')+
      '\n\n## الخلاصة\n\n'+(sa.summary||'')+'\n\n## المصادر\n\n'+bib.map(b=>'- '+(b.author||'')+'، '+(b.title||'')+'، '+(b.publication||'')).join('\n');
    download(t.id+'.md',md);
  });
}

function renderFlash(host,cards,emptyMsg){
  if(!host)return;
  if(!cards.length){host.innerHTML=`<div class="notice gap"><p>${esc(emptyMsg)}</p></div>`;return}
  let i=0,flipped=false;
  const draw=()=>{
    const c=cards[i];
    host.innerHTML=`<div class="flash-wrap">
      <button class="flashcard" type="button" id="fcBtn" aria-label="بطاقة مراجعة ${num(i+1)} من ${num(cards.length)} — اضغط لقلبها">
        <span class="fc-kicker">${esc(c.k)} · بطاقة ${num(i+1)} / ${num(cards.length)}</span>
        <span class="fc-front">${esc(c.f)}</span>
        ${flipped?`<span class="fc-back">${esc(c.b)}</span>`:'<span class="fc-back">اضغط البطاقة لكشف ظهرها</span>'}
      </button>
      <div class="flash-nav">
        <button class="btn ghost small" type="button" id="fcPrev">السابقة</button>
        <button class="btn ghost small" type="button" id="fcFlip">${flipped?'أخفِ الظهر':'اكشف الظهر'}</button>
        <button class="btn small" type="button" id="fcNext">التالي ←</button>
      </div></div>`;
    const flip=()=>{flipped=!flipped;draw()};
    $('#fcBtn',host).addEventListener('click',flip);
    $('#fcFlip',host).addEventListener('click',flip);
    $('#fcNext',host).addEventListener('click',()=>{i=(i+1)%cards.length;flipped=false;draw()});
    $('#fcPrev',host).addEventListener('click',()=>{i=(i-1+cards.length)%cards.length;flipped=false;draw()});
  };
  draw();
}

/* ================= نماذج الامتحان ================= */
async function examsView(params){
  const topics=await load('topics-index.json');
  const tid=params.get('t')||'';
  const page=Math.max(1,parseInt(params.get('p')||'1',10)),per=30;
  const total=topics.reduce((a,t)=>a+(t.exam_count||0),0);
  let list,pages,shownTotal;
  if(tid){
    list=await load('exams-by-topic/'+tid+'.json').catch(()=>[]);
    shownTotal=list.length;pages=Math.max(1,Math.ceil(list.length/per));
    list=list.slice((page-1)*per,page*per);
  }else{
    const facets=await load('facets.json').catch(()=>({exam_pages:Math.ceil(total/per)}));
    pages=facets.exam_pages||Math.ceil(total/per);shownTotal=total;
    list=await load('exams-page-'+Math.min(page,pages)+'.json').catch(()=>[]);
  }
  const slice=list;
  setView(`<div class="view-head"><p class="crumb"><a href="#/">الرئيسية</a> ← الامتحانات</p>
  <h1>نماذج الامتحان</h1>
  <p class="lede">${num(total)} نموذجًا تدريبيًا مقترحًا — عادية واستدراكية — بعناصر إجابة وشبكة تصحيح مجموعها 20. ليست أوراقًا رسمية ولا تصحيحًا رسميًا، وكل نموذج يقول ذلك على وجهه.</p>
  <form class="sieve-row" id="examFilter" style="margin-top:1rem">
    <label for="examTopic" style="align-self:center">الدرس:</label>
    <select id="examTopic" style="flex:1"><option value="">كل الدروس (${num(total)} نموذجًا)</option>
    ${topics.map(t=>`<option value="${esc(t.id)}" ${t.id===tid?'selected':''}>${esc(t.title)} (${num(t.exam_count)})</option>`).join('')}</select>
    <button class="btn" type="submit">اعرض</button>
  </form>
  <p class="source-note">يُعرض ${num(slice.length)} من ${num(shownTotal)} نموذجًا — الصفحة ${num(page)} من ${num(pages)}${tid?' · حُمّلت شريحة هذا الدرس وحدها':''}.</p></div>
  <div class="exam-links">${slice.map((e,i)=>`<a class="exam-link" href="#/exam/${encodeURIComponent(e.id)}">
    <span class="exam-no">${num((page-1)*per+i+1)}</span><span><strong>${esc(e.title)}</strong>
    <small>${esc(e.topic_title||'')} · ${esc(e.model_format||'')} · ${esc(e.duration||'')} · عناصر إجابة ${num(e.answer_words)} كلمة</small></span></a>`).join('')}</div>
  <nav class="pager" aria-label="صفحات النماذج">
    ${page>1?`<a class="btn ghost small" href="#/exams?t=${encodeURIComponent(tid)}&p=${page-1}">السابق</a>`:''}
    <span>صفحة ${num(page)} / ${num(pages)}</span>
    ${page<pages?`<a class="btn ghost small" href="#/exams?t=${encodeURIComponent(tid)}&p=${page+1}">التالي</a>`:''}
  </nav>`,'نماذج الامتحان','exams');
  $('#examFilter').addEventListener('submit',e=>{
    e.preventDefault();location.hash='#/exams?t='+encodeURIComponent($('#examTopic').value);
  });
}

async function examView(id){
  const e=await load('exam-'+id+'.json');
  const va=e.verified_answer||{};
  const grid=e.correction_grid||[];
  const total=grid.reduce((s,g)=>s+(+g.points||0),0);
  setView(`<div class="view-head"><p class="crumb"><a href="#/">الرئيسية</a> ← <a href="#/exams">نماذج الامتحان</a>${e.topic_id?` ← <a href="#/topic/${encodeURIComponent(e.topic_id)}">${esc(e.module_title||e.module||'الدرس')}</a>`:''}</p>
  <h1>${esc(e.title)}</h1>
  <div class="tag-row">${tag(e.exam_kind||'نموذج مقترح','warn')}${e.semester?tag('السداسي '+e.semester):''}
  ${e.session_type?tag(e.session_type+' — مقترحة لا رسمية'):''}${tag(e.format||e.model_format||'')}
  ${tag('المدة: '+(e.duration||'غير مذكورة'))}${tag('المجموع: '+num(e.points_total||20)+' نقطة')}</div>
  <div class="notice"><p>${esc(e.notice||'نموذج تدريبي مقترح من المنصة، وليست ورقة امتحان رسمية ولا تصحيحًا رسميًا.')}
  ${esc(e.verification_status||e.answer_status||'')}</p></div>
  <div class="lesson-actions">
    <button class="btn" id="timerBtn" type="button">ابدأ مؤقّت ساعتين</button>
    <span class="timer" id="timer" role="timer" aria-label="الوقت المتبقي"></span>
    <button class="btn ghost" id="dlExam" type="button">تنزيل السؤال والتصحيح Markdown</button>
    <button class="btn ghost" type="button" data-print="1">طباعة</button>
  </div></div>

  <article class="exam-sheet">
    <h2>ورقة النموذج</h2>
    <p class="exam-prompt">${esc(e.prompt||e.content||'فجوة: نص السؤال غير مسجل في البيانات.')}</p>
    <div class="strata-rule" aria-hidden="true"></div>
    <h2>عناصر الإجابة المقترحة</h2>
    <p class="source-note">اكتب إجابتك أولًا، ثم اكشف وقارن. ${va.word_count?'طول العناصر: '+num(va.word_count)+' كلمة.':''}
    ${va.review_status_ar?esc(va.review_status_ar):''}</p>
    ${va.body?`<button class="btn ghost" id="revealAns" type="button" aria-expanded="false">اكشف عناصر الإجابة</button>
      <div id="ansBody" hidden><p class="answer-body">${esc(va.body)}</p></div>`
      :gapTag('عناصر الإجابة غير مسجلة بعد')}
    <h2 style="margin-top:1.6rem">شبكة التصحيح — مجموعها ${num(total)} / ${num(e.points_total||20)}</h2>
    ${grid.length?`<div class="table-scroll"><table><caption>معايير التصحيح المقترحة ونقاطها</caption>
      <thead><tr><th scope="col">المعيار</th><th scope="col">النقاط</th><th scope="col">ملاحظة</th></tr></thead>
      <tbody>${grid.map(g=>`<tr><td>${esc(g.criterion)}</td><td><strong>${num(g.points)}</strong></td><td>${esc(g.notes||'—')}</td></tr>`).join('')}</tbody></table></div>`
      :gapTag('شبكة التصحيح غير مسجلة بعد')}
    <h2 style="margin-top:1.6rem">مصادر عناصر الإجابة</h2>
    ${(e.sources||va.sources||[]).length?`<ul>${(e.sources||va.sources).map(s=>`<li>${esc(s)}</li>`).join('')}</ul>
      <p class="source-note">حيث ذُكر اسم جهة أو مؤلف دون عنوان وسنة وصفحة، فذلك نقص توثيق موسوم هنا ولا يُخفى.</p>`
      :gapTag('لا مصادر مسجلة لعناصر الإجابة')}
  </article>`,e.title,'exams');
  const rb=$('#revealAns');
  if(rb)rb.addEventListener('click',()=>{
    const b=$('#ansBody');b.hidden=!b.hidden;
    rb.setAttribute('aria-expanded',!b.hidden);
    rb.textContent=b.hidden?'اكشف عناصر الإجابة':'أخفِ عناصر الإجابة';
  });
  let timerId=null;
  $('#timerBtn').addEventListener('click',ev=>{
    if(timerId){clearInterval(timerId);timerId=null;$('#timer').textContent='';ev.currentTarget.textContent='ابدأ مؤقّت ساعتين';return}
    let left=2*3600;ev.currentTarget.textContent='أوقف المؤقّت';
    const tick=()=>{const h=Math.floor(left/3600),m=Math.floor(left%3600/60),s=left%60;
      $('#timer').textContent=[h,m,s].map(x=>String(x).padStart(2,'0')).join(':');
      if(left--<=0){clearInterval(timerId);timerId=null;$('#timer').textContent='انتهى الوقت'}};
    tick();timerId=setInterval(tick,1000);
  });
  $('#dlExam').addEventListener('click',()=>{
    download(e.id+'.md','# '+e.title+'\n\n'+(e.notice||'')+'\n\n## السؤال\n\n'+(e.prompt||e.content||'')+
      '\n\n## عناصر الإجابة المقترحة\n\n'+(va.body||'')+'\n\n## شبكة التصحيح\n\n'+
      grid.map(g=>'- '+g.criterion+': '+g.points+' ن').join('\n'));
  });
}

/* ================= الأطلس ================= */
async function atlasView(){
  const maps=await load('maps-index.json');
  setView(`<div class="view-head"><p class="crumb"><a href="#/">الرئيسية</a> ← الأطلس</p>
  <h1>الأطلس</h1>
  <p class="lede">${num(maps.length)} خرائط، كلٌّ بمفتاحها ومواضعها بإحداثياتها ووصف علاقاتها ومصدرها ودرجة ثقتها. الحدود المهشّرة تقريبية ولا تُقرأ مساحية.</p></div>
  <div class="finds atlas-grid">${maps.map(m=>`<a class="find atlas-card" href="#/map/${encodeURIComponent(m.id)}">
    <img class="atlas-thumb" src="${esc(CFG.assetBase+'maps/'+m.id+'.svg')}" alt="" loading="lazy">
    <span class="find-code">${esc(m.era||'')}</span><strong>${esc(m.title)}</strong>
    <p>${esc(m.desc||'')}</p>
    <span class="tag-row">${tag(num(m.places_count||(m.places||[]).length)+' موضعًا بإحداثيات')}${tag('مصدر ودرجة ثقة داخل الخريطة')}</span></a>`).join('')}</div>
  `,'الأطلس','atlas');
}
async function mapView(id){
  const m=await load('map-'+id+'.json').catch(()=>null);
  if(!m)throw new Error('خريطة غير موجودة: '+id);
  setView(`<div class="view-head"><p class="crumb"><a href="#/">الرئيسية</a> ← <a href="#/atlas">الأطلس</a></p>
  <h1>${esc(m.title)}</h1><p class="lede">${esc(m.era||'')}</p>
  <div class="tag-row">${tag(num((m.places||[]).length)+' موضعًا')}${(m.regions||[]).map(r=>tag(r)).join('')}</div></div>
  <div class="map-frame">
    <img src="${esc(CFG.assetBase+'maps/'+m.id+'.svg')}" alt="${esc(m.desc||m.title)}">
    <p class="source-note">على الهاتف: كبّر بإصبعيك أو افتح ملف SVG. التسميات الصغيرة لا تُقرأ مصغّرة، لذلك جدول المواضع أسفله جزء من الخريطة لا ملحق.</p>
    <p class="lesson-actions"><a class="btn ghost small" href="${esc(CFG.assetBase+'maps/'+m.id+'.svg')}" download>تنزيل SVG</a>
    <button class="btn ghost small" type="button" data-print="1">طباعة</button></p>
  </div>
  <h2 style="margin-top:1.6rem">مفتاح الخريطة</h2>
  ${(m.legend||[]).length?`<ul class="axes">${m.legend.map(l=>`<li><strong>${esc(l.mark)}</strong><span>${esc(l.meaning)}</span></li>`).join('')}</ul>`:gapTag('لا مفتاح مسجل')}
  <h2 style="margin-top:1.6rem">وصف العلاقات — بديل نصي كامل</h2>
  <div class="prose"><p>${esc(m.relational_alternative_ar||m.relation_alt||m.desc||'فجوة: لا وصف علاقات مسجلًا.')}</p></div>
  <h2 style="margin-top:1.6rem">المواضع بإحداثياتها</h2>
  <div class="table-scroll"><table><caption>مواضع ${esc(m.title)} — إحداثيات حديثة مقابلة</caption>
  <thead><tr><th scope="col">الموضع</th><th scope="col">خط الطول</th><th scope="col">خط العرض</th></tr></thead>
  <tbody>${(m.places||[]).map(p=>`<tr><td><strong>${esc(p.name)}</strong></td><td dir="ltr">${esc(p.lon)}</td><td dir="ltr">${esc(p.lat)}</td></tr>`).join('')}</tbody></table></div>
  <div class="notice"><p><strong>المصدر:</strong> ${esc(m.source||'غير مذكور — فجوة')}</p>
  <p><strong>درجة الثقة:</strong> ${esc(m.confidence||'غير مذكورة — فجوة')}</p></div>
  `,m.title,'atlas');
}

/* ================= المعجم ================= */
async function glossaryView(params){
  const g=await load('glossary.json');
  const q=params.get('q')||'',nq=norm(q);
  const list=nq?g.filter(x=>norm(x.term+' '+x.original+' '+x.def).includes(nq)):g;
  const page=Math.max(1,parseInt(params.get('p')||'1',10)),per=40;
  const pages=Math.max(1,Math.ceil(list.length/per));
  const slice=list.slice((page-1)*per,page*per);
  setView(`<div class="view-head"><p class="crumb"><a href="#/">الرئيسية</a> ← المعجم</p>
  <h1>المعجم</h1>
  <p class="lede">${num(g.length)} مصطلحًا بتعريفه وسياقه وأصله في لغته. ما لم يثبت أصله موسوم «يحتاج تحققًا» ولا يُخترع له أصل.</p>
  <form class="sieve-row" id="glossSearch" role="search" style="margin-top:1rem">
    <label class="sr-only" for="gq">ابحث في المعجم</label>
    <input id="gq" type="search" value="${esc(q)}" placeholder="مصطلح بالعربية أو أصله… مثال: مفارقة، anachronisme، إكودار">
    <button class="btn" type="submit">بحث</button>
  </form>
  <p class="source-note">يُعرض ${num(slice.length)} من ${num(list.length)} مصطلحًا — الصفحة ${num(page)} من ${num(pages)}، بلا اقتطاع صامت.</p>
  <div class="lesson-actions"><button class="btn ghost" id="glossCards" type="button">راجعها بطاقات مراجعة</button>
  <button class="btn ghost" id="dlGloss" type="button">تنزيل المعجم Markdown</button></div>
  <div id="glossFlash"></div></div>
  <div class="terms">${slice.map(x=>`<article class="term"><strong>${esc(x.term)}</strong>
    <p>${esc(x.def)}</p>
    <p class="source-note">${x.original?`الأصل: <span dir="auto">${esc(x.original)}</span> (${esc(x.language||'لغة غير مذكورة')})`:'الأصل: يحتاج تحققًا — فجوة'}
    ${x.context?' · '+esc(x.context):''}</p></article>`).join('')||'<p class="empty">لا مصطلح يطابق بحثك.</p>'}</div>
  <nav class="pager" aria-label="صفحات المعجم">
    ${page>1?`<a class="btn ghost small" href="#/glossary?q=${encodeURIComponent(q)}&p=${page-1}">السابق</a>`:''}
    <span>صفحة ${num(page)} / ${num(pages)}</span>
    ${page<pages?`<a class="btn ghost small" href="#/glossary?q=${encodeURIComponent(q)}&p=${page+1}">التالي</a>`:''}
  </nav>`,'المعجم','glossary');
  $('#glossSearch').addEventListener('submit',e=>{
    e.preventDefault();location.hash='#/glossary?q='+encodeURIComponent($('#gq').value.trim());
  });
  $('#glossCards').addEventListener('click',()=>{
    renderFlash($('#glossFlash'),list.slice(0,60).map(x=>({k:'مصطلح',f:x.term,b:x.def+(x.original?' — الأصل: '+x.original:'')})),
      'لا بطاقات.');
    $('#glossFlash').scrollIntoView({behavior:'smooth'});
  });
  $('#dlGloss').addEventListener('click',()=>download('glossary.md',
    '# المعجم\n\n'+g.map(x=>'## '+x.term+'\n\n'+x.def+'\n').join('\n')));
}

/* ================= عمق التدريس ================= */
async function pedagogyView(){
  const h=(await load('historical.json')).slice().sort((a,b)=>(b.year_start||0)-(a.year_start||0));
  setView(`<div class="view-head"><p class="crumb"><a href="#/">الرئيسية</a> ← تاريخ التدريس</p>
  <h1>عمق التدريس</h1>
  <p class="lede">كيف دُرّس التاريخ نفسه عبر العصور: كلما نزلت في الصفحة نزلت في الزمن، من مناهج اليوم إلى دواوين التدوين الأولى. ${num(h.length)} منهجًا تاريخيًا بمصدره وحالته.</p></div>
  <div class="deep-timeline">${h.map(x=>`<article class="deep-stop">
    <span class="deep-year">${esc(x.year||x.era||'')}</span>
    <h2 style="font-size:1.3rem">${esc(x.university_ar)}</h2>
    <div class="tag-row">${tag(x.country_ar||'')}${tag(x.era||'')}${tag('نوع المصدر: '+(x.source_type_ar||'غير محدد النوع — فجوة'))}</div>
    ${x.history_position_ar?`<p><strong>موضع التاريخ:</strong> ${esc(x.history_position_ar)}</p>`:''}
    ${x.structure_notes_ar?`<p>${esc(x.structure_notes_ar)}</p>`:''}
    ${(x.modules||[]).length?`<p><strong>وحدات/مواد:</strong> ${x.modules.map(m=>esc(typeof m==='string'?m:(m.name||m.title||''))).filter(Boolean).join(' · ')}</p>`:''}
    ${(x.urls||[]).map(safeUrl).filter(Boolean).map((u,i)=>`<p><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">رابط المصدر ${num(i+1)} ↗</a></p>`).join('')}
  </article>`).join('')}</div>
  <p class="source-note">حيث نوع المصدر «غير محدد» فتلك فجوة توثيق معلنة، لا درجة ثقة مخترعة.</p>
  `,'عمق التدريس','pedagogy');
}

/* ================= البحث ================= */
function highlight(text,nq){
  const words=nq.split(' ').filter(w=>w.length>1);
  let out=esc(text);
  words.forEach(w=>{
    const re=new RegExp('('+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','gi');
    out=out.replace(re,'<mark>$1</mark>');
  });
  return out;
}
async function searchView(params){
  const q=(params.get('q')||'').trim();
  const nq=norm(q);
  let body='';
  if(q&&nq.replace(/ /g,'').length<2){
    body=`<div class="notice"><p>بحث بحرف واحد يُغرقك بآلاف النتائج؛ اكتب حرفين على الأقل أو كلمة أدق.</p></div>`;
  }else if(q){
    const kind=params.get('k')||'';
    const firstTerm=(nq.split(' ')[0]||'').replace(/^ال(?=.{3,})/,'');
    const pman=await load('search-prefix-manifest.json').catch(()=>null);
    let idx=[];
    if(pman){
      const keys=Object.keys(pman.prefixes).filter(k=>firstTerm.startsWith(k))
        .sort((a,b)=>b.length-a.length);
      if(keys.length)idx=await load(pman.prefixes[keys[0]].file).catch(()=>[]);
    }else idx=await load('search.json');
    const terms=nq.split(' ').filter(Boolean);
    const scored=[];
    for(const it of idx){
      const hay=norm(it.t+' '+(it.a||'')+' '+(it.s||''));
      if(!terms.every(t=>hay.includes(t)))continue;
      let score=0;const nt=norm(it.t);
      if(nt.includes(nq))score+=20;
      if(norm(it.a||'').includes(nq))score+=6;
      terms.forEach(t=>{if(nt.startsWith(t))score+=5;else if(nt.includes(t))score+=3;else score+=1});
      score+=({'موضوع':4,'نموذج امتحان':3,'برنامج جامعي':2,'خريطة':2,'مصطلح':1,'منهج تاريخي':1,'مجال':2,'موضوع مقترح':1})[it.k]||0;
      scored.push({it,score});
    }
    scored.sort((a,b)=>b.score-a.score);
    const groups={};
    scored.forEach(({it,score})=>{(groups[it.k]=groups[it.k]||[]).push({it,score})});
    const order=Object.keys(groups).sort((a,b)=>Math.max(...groups[b].map(x=>x.score))-Math.max(...groups[a].map(x=>x.score)));
    const facetChips=`<div class="filters" role="group" aria-label="تصفية النتائج بالنوع">
      <a class="chip" href="#/search?q=${encodeURIComponent(q)}" aria-pressed="${!kind}">كل الأنواع (${num(scored.length)})</a>
      ${order.map(k=>`<a class="chip" href="#/search?q=${encodeURIComponent(q)}&k=${encodeURIComponent(k)}" aria-pressed="${kind===k}">${esc(k)} (${num(groups[k].length)})</a>`).join('')}
      </div>`;
    body=facetChips+`<p class="source-note">بحث «${esc(q)}»: ${num(kind?(groups[kind]||[]).length:scored.length)} نتيجة${kind?' من نوع «'+esc(kind)+'» (المجموع '+num(scored.length)+')':''} في المواضيع والامتحانات والبرامج والخرائط والمصطلحات والمناهج التاريخية.
      أجساد البطاقات الكاملة ومصادر الخرائط ليست مفهرسة بعد — نطاق البحث معلن كما هو.${scored.length>500?' النتائج كثيرة جدًا؛ ضيّق البحث بكلمة إضافية أو اسم جامعة أو بلد.':''}</p>`+
      (scored.length?order.filter(k=>groups[k]&&(!kind||k===kind)).map(k=>`<section class="result-group">
        <h2>${esc(k)} (${num(groups[k].length)})</h2>
        <div class="result-list">${groups[k].slice(0,25).map(({it})=>`<a class="result" href="${esc(it.u)}">
          <strong>${highlight(it.t,nq)}</strong><small>${esc((it.a||'').trim())}</small></a>`).join('')}</div>
        ${groups[k].length>25?`<p class="source-note">و${num(groups[k].length-25)} نتيجة أخرى في هذه المجموعة — ضيّق بحثك بكلمة إضافية.</p>`:''}
      </section>`).join('')
      :`<div class="notice gap"><p>لا نتيجة لـ«${esc(q)}» في الفهرس الحالي. قد تكون فجوة بيانات (جامعة أو اسم غير مسجل بعد) لا خطأ منك؛ جرّب صيغة أخرى أو الأصل الأجنبي.</p></div>`)+
      `<div class="sieve-box"><h2>بحث أعمق: أسماء الوحدات</h2>
        <p>فهرس أسماء وحدات الجامعات ملف إضافي كبير (نحو 2.5MB قبل الضغط)؛ لا يُحمَّل إلا بطلبك صراحة، احترامًا لبيانات هاتفك.</p>
        <button class="btn ghost" id="unitsBtn" type="button">حمّل فهرس الوحدات وابحث فيه</button>
        <div id="unitsOut" style="margin-top:1rem"></div></div>`;
  }
  setView(`<div class="view-head"><p class="crumb"><a href="#/">الرئيسية</a> ← البحث</p>
  <h1>البحث</h1>
  <p class="lede">بحث عربي يفهم التشكيل والهمزات والتاء المربوطة: «ابن خلدون» و«إكودار» و«كامبريدج» و«Cambridge» كلها تصل.</p>
  <form class="sieve-box" id="sieveForm" role="search">
    <div class="sieve-row">
      <label class="sr-only" for="sq">كلمة البحث</label>
      <input id="sq" type="search" value="${esc(q)}" placeholder="ماذا تبحث عنه؟" autocomplete="off">
      <button class="btn" type="submit">بحث</button>
    </div>
    <p class="source-note" style="margin:.6rem 0 0">أمثلة:
      ${['ابن خلدون','إكودار','امتحان الأندلس','كامبريدج','الخرائطية'].map(x=>`<a href="#/search?q=${encodeURIComponent(x)}">${x}</a>`).join(' · ')}</p>
  </form></div>${body}`,'البحث','search');
  $('#sieveForm').addEventListener('submit',e=>{
    e.preventDefault();rememberSearch($('#sq').value.trim());location.hash='#/search?q='+encodeURIComponent($('#sq').value.trim());
  });
  const ub=$('#unitsBtn');
  if(ub)ub.addEventListener('click',async()=>{
    ub.disabled=true;ub.textContent='جارٍ تحميل فهرس الوحدات…';
    try{
      const units=await load('search-units.json');
      const terms=nq.split(' ').filter(Boolean);
      const hits=units.filter(u=>terms.every(t=>norm(u.join(' ')).includes(t))).slice(0,40);
      $('#unitsOut').innerHTML=hits.length?`<p class="source-note">${num(hits.length)} وحدة مطابقة (أول 40):</p>
        <div class="result-list">${hits.map(u=>`<a class="result" href="#/programme/${encodeURIComponent(u[3])}">
        <strong>${highlight(u[0]||u[1]||'',nq)}</strong><small>${esc(u[4]||'')} · ${esc(u[5]||'')} ${u[2]?'· '+esc(u[2]):''}</small></a>`).join('')}</div>`
        :'<p class="empty">لا وحدة بهذا الاسم في الفهرس.</p>';
      ub.textContent='حُمّل فهرس الوحدات';
    }catch(e){ub.disabled=false;ub.textContent='تعذّر التحميل — حاول مجددًا'}
  });
}

/* ================= تقدّمي ================= */
async function progressView(){
  const [topics,gloss]=await Promise.all([load('topics-index.json'),load('glossary.json')]);
  const done=doneTopics();
  const pct=topics.length?Math.round(done.length/topics.length*100):0;
  const last=store.get('last',null);
  setView(`<div class="view-head"><p class="crumb"><a href="#/">الرئيسية</a> ← تقدّمي</p>
  <h1>تقدّمي</h1>
  <p class="lede">تقدّمك محفوظ في متصفحك فقط، لا يغادر جهازك. صدّره نسخة احتياطية أو استورده على جهاز آخر.</p></div>
  <div class="stat-grid">
    <div class="stat-box"><span class="num">${num(done.length)} / ${num(topics.length)}</span><p>درسًا أنجزتَه من مواضيع المنصة</p></div>
    <div class="stat-box"><span class="num">${num(pct)}٪</span><p>نسبة إنجازك في مواضيع المنصة</p></div>
    <div class="stat-box"><span class="num">${num(gloss.length)}</span><p>مصطلحًا في المعجم لبطاقات مراجعتك</p></div>
  </div>
  <div class="depth-meter" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="نسبة الدروس المنجزة"><i style="width:${pct}%"></i></div>
  ${last?`<section class="continue-dig"><div><strong>آخر درس فتحته</strong><p>${esc(last.title)}</p></div>
    <a class="btn" href="#/topic/${encodeURIComponent(last.id)}">أكمل من هناك ←</a></section>`:''}
  <h2 style="margin-top:1.8rem">دروس أنجزتها</h2>
  ${done.length?`<div class="finds">${topics.filter(t=>done.includes(t.id)).map(t=>`<a class="find" href="#/topic/${encodeURIComponent(t.id)}">
    <span class="find-code">${esc(t.domain)}</span><strong>${esc(t.title)}</strong>
    <span class="tag-row"><span class="done-mark">✓ منجز</span>${tag(num(t.exam_count)+' نماذج امتحان')}</span></a>`).join('')}</div>`
    :'<p class="empty">لم تُعلّم درسًا منجزًا بعد. ابدأ من <a href="#/morocco">المغرب</a> أو <a href="#/topics">المواضيع والدروس</a>.</p>'}
  <h2 style="margin-top:1.8rem">بطاقات مراجعة من المعجم</h2>
  <div id="progFlash"></div>
  <h2 style="margin-top:1.8rem">نسخة تقدّمك</h2>
  <div class="lesson-actions">
    <button class="btn ghost" id="exportBtn" type="button">تصدير التقدّم JSON</button>
    <label class="btn ghost" for="importFile" style="cursor:pointer">استيراد تقدّم<input id="importFile" type="file" accept="application/json" class="sr-only"></label>
    <button class="btn ghost" id="resetBtn" type="button">تصفير التقدّم</button>
  </div>
  <p class="source-note" id="progMsg" role="status"></p>
  `,'تقدّمي','progress');
  renderFlash($('#progFlash'),gloss.slice(0,80).map(x=>({k:'مصطلح',f:x.term,b:x.def})),'لا بطاقات.');
  $('#exportBtn').addEventListener('click',()=>download('bayna-progress.json',
    JSON.stringify({done:doneTopics(),last:store.get('last',null)},null,2)));
  $('#importFile').addEventListener('change',async e=>{
    try{
      const d=JSON.parse(await e.target.files[0].text());
      if(Array.isArray(d.done))store.set('done',d.done.filter(x=>typeof x==='string'));
      if(d.last)store.set('last',d.last);
      $('#progMsg').textContent='استُورد تقدّمك. حدّث الصفحة لتراه.';
    }catch(err){$('#progMsg').textContent='ملف غير صالح؛ لم يتغير تقدّمك.'}
  });
  $('#resetBtn').addEventListener('click',()=>{
    store.set('done',[]);store.set('last',null);
    $('#progMsg').textContent='صُفّر تقدّمك المحلي.';
  });
}

/* ================= بحث فوري ولوحة أوامر ================= */
let suggestSeq=0;
async function prefixResults(q,limit){
  const nq=norm(q);
  if(nq.replace(/ /g,'').length<2)return[];
  const firstTerm=(nq.split(' ')[0]||'').replace(/^ال(?=.{3,})/,'');
  const pman=await load('search-prefix-manifest.json').catch(()=>null);
  let idx=[];
  if(pman){
    const keys=Object.keys(pman.prefixes).filter(k=>firstTerm.startsWith(k)).sort((a,b)=>b.length-a.length);
    if(keys.length)idx=await load(pman.prefixes[keys[0]].file).catch(()=>[]);
  }else idx=await load('search.json').catch(()=>[]);
  const terms=nq.split(' ').filter(Boolean),scored=[];
  for(const it of idx){
    const hay=norm(it.t+' '+(it.a||'')+' '+(it.s||''));
    if(!terms.every(t=>hay.includes(t)))continue;
    let score=norm(it.t).includes(nq)?20:0;
    terms.forEach(t=>{score+=norm(it.t).startsWith(t)?5:1});
    score+=({'موضوع':4,'نموذج امتحان':3,'برنامج جامعي':2,'خريطة':2,'مصطلح':1,'منهج تاريخي':1,'مجال':2,'موضوع مقترح':1})[it.k]||0;
    scored.push({it,score});
  }
  return scored.sort((a,b)=>b.score-a.score).slice(0,limit||8).map(x=>x.it);
}
function renderSuggest(host,items,q){
  host.innerHTML=items.length?items.map((it,i)=>`<a class="result" role="option" id="sug-${i}" aria-selected="${i===0}"
    href="${esc(it.u)}"><strong>${highlight(it.t,norm(q))}</strong>
    <small>${esc(it.k||'')} · ${norm(it.t).includes(norm(q))?'طابق العنوان':'طابق بديلًا أو وصفًا'}${(it.a||'').trim()?' · '+esc(it.a.trim()):''}</small></a>`).join('')
    :`<p class="source-note">لا اقتراح فوريًا لـ«${esc(q)}» — اضغط بحث للبحث الكامل.</p>`;
}
let qsTimer=null;
function instantSuggest(input){
  clearTimeout(qsTimer);
  const seq=++suggestSeq;
  qsTimer=setTimeout(async()=>{
    let host=$('#qsSuggest');
    if(!host){host=document.createElement('div');host.id='qsSuggest';host.className='palette-results hero-suggest';
      host.setAttribute('role','listbox');input.closest('form').after(host);}
    const q=input.value.trim();
    if(q.length<2){host.innerHTML='';return}
    const items=await prefixResults(q,6);
    if(seq!==suggestSeq||input.value.trim()!==q)return;
    renderSuggest(host,items,q);
  },180);
}
function rememberSearch(q){
  if(!q)return;
  const recent=[q,...store.get('recent-search',[]).filter(x=>x!==q)].slice(0,5);
  store.set('recent-search',recent);
}

/* ================= الموجّه والأقسام ================= */
async function route(){
  const raw=location.hash.replace(/^#\/?/,'');
  const [path,qs]=raw.split('?');
  const parts=path.split('/').filter(Boolean).map(decodeURIComponent);
  const params=new URLSearchParams(qs||'');
  closeCompass();
  try{
    if(!parts.length)return await homeView();
    switch(parts[0]){
      case 'morocco':return await moroccoView(parts[1],parts[2]);
      case 'world':return await worldView(params);
      case 'programme':return await programmeView(parts[1]);
      case 'topics':return await topicsView(params);
      case 'topic':return await topicView(parts[1]);
      case 'exams':return await examsView(params);
      case 'exam':return await examView(parts[1]);
      case 'atlas':return await atlasView();
      case 'map':return await mapView(parts[1]);
      case 'glossary':return await glossaryView(params);
      case 'pedagogy':return await pedagogyView();
      case 'search':return await searchView(params);
      case 'progress':return await progressView();
      case 'book':return await bookView(parts[1]);
      case 'compare':return await compareView();
      default:
        setView(`<div class="view-head"><h1>قسم غير موجود</h1>
        <p class="lede">هذا المسار لا يقود إلى قسم معروف في الفهرس.</p>
        <p><a class="btn" href="#/">عودة إلى الرئيسية</a></p></div>`,'غير موجود','home');
    }
  }catch(e){fail(e)}
}
/* روابط أقسام الدرس (#sec-...) ليست مسارات */
document.addEventListener('click',e=>{
  const a=e.target.closest('a[href^="#sec-"]');
  if(!a)return;
  e.preventDefault();
  const el=document.getElementById(a.getAttribute('href').slice(1));
  if(el){el.scrollIntoView({behavior:'smooth'});el.setAttribute('tabindex','-1');el.focus({preventScroll:true})}
});
let lastHash='';
window.addEventListener('hashchange',()=>{
  if(location.hash.startsWith('#sec-'))return;
  if(location.hash===lastHash)return;
  lastHash=location.hash;route();
});

/* لوحة الأقسام */
const layer=$('#compassLayer'),compassBtn=$('#compassBtn'),paletteBtn=$('#paletteBtn');
let lastFocus=null,paletteActive=0,paletteTimer=null;
function openCompass(focusSearch){
  lastFocus=document.activeElement;
  layer.hidden=false;compassBtn.setAttribute('aria-expanded','true');
  if(paletteBtn)paletteBtn.setAttribute('aria-expanded','true');
  document.body.style.overflow='hidden';
  const input=$('#paletteInput');
  if(focusSearch&&input){input.focus();input.select();showRecent();}
  else $('#compassClose').focus();
}
function closeCompass(){
  if(layer.hidden)return;
  layer.hidden=true;compassBtn.setAttribute('aria-expanded','false');
  if(paletteBtn)paletteBtn.setAttribute('aria-expanded','false');
  document.body.style.overflow='';
  if(lastFocus)lastFocus.focus({preventScroll:true});
}
function showRecent(){
  const input=$('#paletteInput'),host=$('#paletteResults');
  if(!input||!host||input.value.trim())return;
  const recent=store.get('recent-search',[]);
  host.innerHTML=recent.length?`<p class="source-note">بحثات أخيرة على جهازك:</p>
    <div class="lens-row">${recent.map(q=>`<button type="button" class="chip" data-recent="${esc(q)}">${esc(q)}</button>`).join('')}</div>`:'';
  $$('[data-recent]',host).forEach(b=>b.addEventListener('click',()=>{
    input.value=b.dataset.recent;input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();
  }));
}
compassBtn.addEventListener('click',()=>openCompass(false));
if(paletteBtn)paletteBtn.addEventListener('click',()=>openCompass(true));
$('#compassClose').addEventListener('click',closeCompass);
layer.addEventListener('click',e=>{if(e.target===layer)closeCompass()});
const paletteInput=$('#paletteInput');
if(paletteInput){
  paletteInput.addEventListener('input',()=>{
    clearTimeout(paletteTimer);
    const seq=++suggestSeq,q=paletteInput.value.trim();
    if(q.length<2){paletteInput.setAttribute('aria-expanded','false');showRecent();return}
    paletteTimer=setTimeout(async()=>{
      const items=await prefixResults(q,8);
      if(seq!==suggestSeq||paletteInput.value.trim()!==q)return;
      paletteActive=0;
      renderSuggest($('#paletteResults'),items,q);
      paletteInput.setAttribute('aria-expanded',items.length?'true':'false');
      if(items.length)paletteInput.setAttribute('aria-activedescendant','sug-0');
    },180);
  });
  paletteInput.addEventListener('keydown',e=>{
    const opts=$$('#paletteResults .result');
    if((e.key==='ArrowDown'||e.key==='ArrowUp')&&opts.length){
      e.preventDefault();
      paletteActive=(paletteActive+(e.key==='ArrowDown'?1:-1)+opts.length)%opts.length;
      opts.forEach((o,i)=>o.setAttribute('aria-selected',i===paletteActive?'true':'false'));
      paletteInput.setAttribute('aria-activedescendant','sug-'+paletteActive);
      opts[paletteActive].scrollIntoView({block:'nearest'});
    }else if(e.key==='Enter'&&opts.length&&paletteInput.value.trim().length>=2){
      e.preventDefault();rememberSearch(paletteInput.value.trim());
      location.hash=opts[paletteActive].getAttribute('href');
    }
  });
  $('#paletteForm').addEventListener('submit',e=>{
    e.preventDefault();
    const q=paletteInput.value.trim();rememberSearch(q);
    location.hash='#/search?q='+encodeURIComponent(q);
  });
}
document.addEventListener('keydown',e=>{
  const typing=/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName||'');
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openCompass(true);return}
  if(e.key==='/'&&!typing&&layer.hidden){e.preventDefault();openCompass(true);return}
  if(e.key==='Escape')closeCompass();
  if(e.key==='Tab'&&!layer.hidden){
    const f=$$('a[href],button,input,select',layer).filter(el=>el.offsetParent!==null);
    if(!f.length)return;
    const first=f[0],last=f[f.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
  }
});
/* المظهر والخط */
const themes=[['','تلقائي'],['light','نهاري'],['dark','ليلي']];
const fonts=[['','عادي'],['large','كبير'],['xlarge','أكبر']];
function cyclePref(key,rootAttr,options,stateEl){
  const cur=document.documentElement.dataset[rootAttr]||'';
  const next=options[(options.findIndex(o=>o[0]===cur)+1)%options.length];
  if(next[0])document.documentElement.dataset[rootAttr]=next[0];
  else delete document.documentElement.dataset[rootAttr];
  store.set(key,next[0]);stateEl.textContent=next[1];
}
function initPrefs(){
  const t=document.documentElement.dataset.theme||'';
  $('#themeState').textContent=(themes.find(o=>o[0]===t)||themes[0])[1];
  const f=document.documentElement.dataset.font||'';
  $('#fontState').textContent=(fonts.find(o=>o[0]===f)||fonts[0])[1];
}
$('#themeBtn').addEventListener('click',()=>cyclePref('theme','theme',themes,$('#themeState')));
$('#fontBtn').addEventListener('click',()=>cyclePref('font','font',fonts,$('#fontState')));
$('#printBtn').addEventListener('click',()=>{closeCompass();window.print()});
initPrefs();
async function initI18n(){
  if(!window.BW_I18N)return;
  try{
    await BW_I18N.init({base:CFG.assetBase+'i18n/'});
    const sel=$('#langSel');
    if(sel){
      const langs=(BW_I18N.state.registry.languages||[]).filter(l=>l.packs&&l.packs.ui);
      const saved=(()=>{try{return JSON.parse(localStorage.getItem('bw2-lang'))}catch(e){return null}})();
      sel.innerHTML=`<option value="">${esc(T('language_auto'))}</option>`+
        langs.map(l=>`<option value="${esc(l.code)}">${esc(l.name_ar)} — ${esc(l.name_native)} (${esc(l.tier)})</option>`).join('');
      sel.value=saved||'';
      sel.setAttribute('aria-label',T('language'));
      sel.addEventListener('change',async()=>{
        await BW_I18N.setLanguage(sel.value||null);
        sel.value=(()=>{try{return JSON.parse(localStorage.getItem('bw2-lang'))||''}catch(e){return ''}})();
        route();
      });
    }
  }catch(e){/* العربية تبقى عاملة عند فشل أي حزمة */}
}
lastHash=location.hash;
initI18n().finally(()=>route());

document.addEventListener('click',e=>{if(e.target.closest('[data-print]'))window.print();});
