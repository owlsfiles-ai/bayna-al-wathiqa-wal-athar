'use strict';

const CFG=window.BW_CONFIG||{dataBase:'./data/',assetBase:'./'};
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl=u=>{try{const x=new URL(u);return['http:','https:'].includes(x.protocol)?x.href:null}catch(e){return null}};
const T_AR={app_name:'بين الوثيقة والأثر',language:'اللغة',language_auto:'تلقائي (لغة الجهاز)'};
const T=(k,v)=>window.BW_I18N&&BW_I18N.state.meta?BW_I18N.t(k,v):(T_AR[k]||k);
const num=n=>window.BW_I18N?BW_I18N.fmtNumber(Number(n||0),BW_I18N.state.code):Number(n||0).toLocaleString('ar-MA');

const norm=s=>String(s??'').toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f\u064B-\u065F\u0670\u0640]/g,'')
  .replace(/[إأآٱ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/ؤ/g,'و').replace(/ئ/g,'ي').replace(/ء/g,'ي')
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim()
  .replace(/(^| )al /g,'$1').replace(/\s+/g,' ');
const parsePage=params=>{const r=params.get('p');if(r===null||r==='')return{page:1,bad:''};
  return(/^\d+$/.test(r.trim())&&+r>=1)?{page:+r,bad:''}:{page:1,bad:r}};
const pageNotice=(bad,req,page,pages,href)=>bad
  ?`<p class="notice gap">رقم الصفحة «${esc(bad)}» غير صالح؛ تُعرض الصفحة الأولى. <a href="${href}">إلى الصفحة الأولى</a></p>`
  :(req>pages?`<p class="notice gap">الصفحة المطلوبة ${num(req)} تتجاوز آخر صفحة (${num(pages)})؛ تُعرض الصفحة الأخيرة. <a href="${href}">إلى الصفحة الأولى</a></p>`:'');
const extNote=u=>String(u).startsWith('http://')?' — رابط خارجي غير مشفّر':' — رابط خارجي';
const progTag=p=>[p.institution_original,p.language_ar,p.unit_count?num(p.unit_count)+' وحدة':''].filter(Boolean).join(' · ');
const cache=new Map();
async function load(name){
  if(cache.has(name))return cache.get(name);
  const r=await fetch(CFG.dataBase+name);
  if(!r.ok)throw new Error('تعذّر تحميل '+name+' ('+r.status+')');
  const d=await r.json();cache.set(name,d);return d;
}
/* بيان البادئات بحرف الكلمة الأولى: لا بيان كامل قبل أول نتيجة */
async function prefixShard(t){
  const pick=pfx=>{const k=Object.keys(pfx).filter(k=>t.startsWith(k))
      .sort((a,b)=>b.length-a.length)[0];if(!k)return null;const v=pfx[k];
    return Array.isArray(v)?{file:'search-prefix/'+v[0]+'.json',truncated:!!v[1]}:v};
  const name='search-prefix-manifest/'+encodeURIComponent(t[0])+'.json';
  if(cache.has(name))return pick(cache.get(name));
  const r=await fetch(CFG.dataBase+name).catch(()=>null);
  if(r&&r.ok){const d=await r.json();cache.set(name,d);return pick(d)}
  if(r&&r.status===404)return null;
  return pick((await load('search-prefix-manifest.json')).prefixes)
}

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
let META=null,booted=false;
const view=$('#view');
function setView(html,title,nav){
  /* أول رسم: لا سرقة تركيز ممن بدأ الكتابة/التنقل في هيكل البدء */
  const bootQ=booted?null:$('#bootQ'),active=document.activeElement;
  const bootVal=bootQ?bootQ.value:'',bootTyping=!!(bootQ&&active===bootQ);
  const bootSel=bootTyping?[bootQ.selectionStart,bootQ.selectionEnd]:null;
  const bootHref=(!booted&&active&&view.contains(active)&&active!==bootQ&&active.getAttribute)
    ?active.getAttribute('href'):null;
  view.innerHTML=html;view.setAttribute('aria-busy','false');view.classList.remove('view-enter');void view.offsetWidth;view.classList.add('view-enter');
  document.title=title+' — '+T('app_name');
  $$('[data-nav]').forEach(a=>{if(a.dataset.nav===nav)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  const first=!booted;booted=true;
  if(first){
    const q=$('#qsInput',view)||$('#sq',view);
    if(q&&bootVal)q.value=bootVal;
    if(bootTyping&&q){q.focus({preventScroll:true});
      try{q.setSelectionRange(bootSel[0],bootSel[1])}catch(e){}
      return}
    if(bootHref){const again=$(`a[href="${CSS.escape(bootHref)}"]`,view);
      if(again){again.focus({preventScroll:true});return}}
    if(bootTyping||bootHref){const h=$('h1',view);
      if(h){h.setAttribute('tabindex','-1');h.focus({preventScroll:true})}}
    return;
  }
  const h=$('h1',view);if(h){h.setAttribute('tabindex','-1');h.focus({preventScroll:true})}
  window.scrollTo({top:0});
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


const ctxGet=()=>store.get('ctx',null);
async function homeView(){
  const [meta,home]=await Promise.all([
    load('meta.json'),load('home.json').catch(()=>({ma:[],fields:[],proposed:[],coverage:{},counts:{},feat:[]}))]);
  const ma=home.ma||[],topicPage=home.feat||[];
  const aud={fields:home.fields||[],proposed_topics:home.proposed||[],
    coverage:{by_field:home.coverage||{}}};
  META=meta;const st=meta.stats;
  $('#footerMeta').textContent=`بيانات مولّدة في ${meta.generated} · ${meta.review_label} · المحتوى عربي؛ الواجهات الأخرى واجهة فقط`;
  const last=store.get('last',null),done=doneTopics().length,ctx=ctxGet();
  const compare=store.get('compare',[]);
  const featMap=meta.featured_map||(meta.maps||[]).find(m=>m.id==='andalus')||(meta.maps||[])[0]||{};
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
      <input id="qsInput" type="search" placeholder="ابحث: ابن خلدون، الأندلس…" autocomplete="off">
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
      <output id="centuryOut" for="centuryRange" aria-live="polite">القرن 12م</output>
      <a class="btn ghost small" id="centuryGo" href="#/topics?century=12">مواضيع هذا القرن ←</a>
      <p class="source-note">العدّاد عدد مواضيع المنصة التي تحمل تاريخًا مفتاحيًا في هذا القرن (حقل قرن محسوب من التواريخ، لا مطابقة نصية).</p>
    </div>
    <div class="data-strip" role="group" aria-label="أدلة المنصة وأعدادها">
      <div><b>${num(st.topics)}</b><span>موضوعًا بعمق متفاوت موسوم في صفحته</span></div>
      <div><b>${num(st.exams)}</b><span>نموذجًا مولّدًا تدريبيًا مقترحًا — لا أوراق رسمية</span></div>
      <div><b>${num(st.programmes)}</b><span>برنامجًا في ${num(st.countries)} دولة وإقليمًا · ${num(st.units)} وحدة</span></div>
      <div><b>${num(st.maps)}</b><span>خريطة ببديل نصي وجدول مواضع</span></div>
      <div><b>${num(st.glossary)}</b><span>مصطلحًا في المعجم بأصله وسياقه</span></div>
    </div>
    <p class="evidence-note">${esc(meta.status_note)}</p>
  </section>

  <nav class="index-tabs" aria-label="ألسنة فهرس الرئيسية">
    <a href="#sec-feat"><b>1</b>من الفهرس اليوم</a>
    <a href="#sec-ctx"><b>2</b>سياقي</a>
    <a href="#sec-fields"><b>3</b>أبواب المجالات</a>
    ${(aud.proposed_topics||[]).length?'<a href="#sec-proposed"><b>4</b>موضوعات مقترحة</a>':''}
    <a href="#sec-doors"><b>${(aud.proposed_topics||[]).length?5:4}</b>مداخل الفهرس</a>
  </nav>

  <section class="featured" id="sec-feat" aria-labelledby="featTitle">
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

  <section class="desk-context" id="sec-ctx" aria-labelledby="ctxTitle">
    <div class="index-head"><h2 id="ctxTitle">سياقي</h2>
      <span class="source-note">يُحفظ على جهازك فقط ويُلغى بنقرة</span></div>
    ${ctx?`<p>سياقك المحفوظ: <strong>${esc(ctx.label)}</strong>
      <a class="btn small" href="${esc(ctx.href)}">تابع من سياقي ←</a>
      <button class="btn ghost small" id="ctxClear" type="button">إلغاء السياق</button></p>`:''}
    <form class="sentence" id="sentenceForm">
      <span>أنا طالب مغربي في</span>
      <label class="sr-only" for="uniSel">الجامعة</label>
      <select id="uniSel">${ma.map(p=>`<option value="${esc(p.id)}">${esc(p.institution)}${p.city?' — '+esc(p.city):''} — ${esc((p.degree||'').slice(0,48))}</option>`).join('')}</select>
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

  <div class="index-head" id="sec-fields"><h2>أبواب المجالات</h2>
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
  ${(aud.proposed_topics||[]).length?`<div class="index-head" id="sec-proposed"><h2>موضوعات مقترحة قيد الإعداد</h2>
    <span class="source-note">ليست دروسًا منشورة</span></div>
  <p class="source-note">مقترحة بمحاورها ومصادرها المرشحة. باب المقاصدية مغلق في النسخة العامة حتى مراجعة أصولية موقعة.</p>
  <div class="routes">${aud.proposed_topics.map(t=>`<div class="route"><span class="route-kicker">${esc(t.field||'')}</span>
    <strong>${esc(t.title_ar)}</strong><p class="route-meta">${esc(t.status_ar||'قيد الإعداد والمراجعة المتخصصة')}</p>
    <p>${(t.axes_ar||[]).slice(0,3).map(esc).join(' · ')}</p></div>`).join('')}</div>`:''}

  <div class="index-head" id="sec-doors"><h2>مداخل الفهرس</h2>
    <span class="source-note">كل مدخل يحمّل شريحة واحدة</span></div>
  <div class="routes">
    <a class="route" href="#/world"><span class="route-kicker">بالبلد</span><strong>${num((home.counts||{}).countries||st.countries)} بلدًا وإقليمًا</strong><p class="route-meta">${num(st.programmes)} برنامجًا · ${num(st.units)} وحدة — فلسطين و«إسرائيل (دولة احتلال)» حاضرتان معًا موسومتين</p></a>
    <a class="route" href="#/topics"><span class="route-kicker">بالمجال</span><strong>${num((home.counts||{}).domains||0)} مجالًا موضوعيًا</strong><p class="route-meta">${num(st.topics)} موضوعًا — 30 في الصفحة</p></a>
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
  qs.addEventListener('keydown',e=>{if(e.key==='Escape'){const h=$('#qsSuggest');if(h)h.innerHTML='';}});
  const cr=$('#centuryRange');
  if(cr){const names={7:'السابع',8:'الثامن',9:'التاسع',10:'العاشر',11:'الحادي عشر',12:'الثاني عشر',13:'الثالث عشر',14:'الرابع عشر',15:'الخامس عشر',16:'السادس عشر',17:'السابع عشر',18:'الثامن عشر',19:'التاسع عشر',20:'العشرون',21:'الحادي والعشرون'};
    const counts=(META&&META.centuries)||{};
    const upd=()=>{const v=cr.value,n=counts[v]||0;
      $('#centuryOut').textContent='القرن '+names[v]+' الميلادي — '+num(n)+' موضوعًا';
      cr.setAttribute('aria-valuetext','القرن '+names[v]+' الميلادي — '+n+' موضوعًا');
      const go=$('#centuryGo');
      if(n>0){go.href='#/topics?century='+v;go.removeAttribute('aria-disabled');go.textContent='مواضيع القرن '+names[v]+' ('+num(n)+') ←';}
      else{go.removeAttribute('href');go.setAttribute('aria-disabled','true');go.textContent='لا محتوى في هذا القرن بعد';}};
    cr.addEventListener('input',upd);upd();}
  $('#quickSieve').addEventListener('submit',e=>{
    e.preventDefault();
    rememberSearch(qs.value.trim());location.hash='#/search?q='+encodeURIComponent(qs.value.trim());
  });
}


function compareToggle(kind,id,title){
  let c=store.get('compare',[]);
  const key=kind+':'+id;
  if(c.some(x=>x.key===key))c=c.filter(x=>x.key!==key);
  else if(c.length<4)c=[...c,{key,kind,id,title}];
  store.set('compare',c);return c;
}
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
    <a class="chip" href="#/morocco/${encodeURIComponent(progId)}" ${!sem?'aria-current="true"':''}>كل السداسيات</a>
    ${semesters.map(s=>`<a class="chip" href="#/morocco/${encodeURIComponent(progId)}/${encodeURIComponent(s.label)}" ${sem===s.label?'aria-current="true"':''}>${esc(s.label)}</a>`).join('')}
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


async function worldView(params){
  const facets=await load('facets.json');
  const country=params.get('c')||'';
  const qRaw=params.get('q')||'', q=norm(qRaw);
  const pp=parsePage(params),per=30;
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
  const page=Math.min(pp.page,pages);
  const pNotice=(country||q)?pageNotice(pp.bad,pp.page,page,pages,'#/world'):'';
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
  ${pNotice}<p class="source-note">${num(facets.countries.length)} بلدًا وإقليمًا · ${num(facets.stats.programmes)} برنامجًا · ${num(facets.stats.units)} وحدة. اختر بلدًا فتُحمَّل شريحته وحدها؛ ${totalNote}</p>
  <nav class="country-cloud" aria-label="البلدان">
    <a class="chip" href="#/world" ${!country?'aria-current="true"':''}>كل البلدان <bdi class="chip-count">${num(facets.countries.length)}</bdi></a>
    ${shownCountries.map(c=>`<a class="chip" href="#/world?c=${encodeURIComponent(c.name_ar)}" ${country===c.name_ar?'aria-current="true"':''}>${esc(c.name_ar)} <bdi class="chip-count">${num(c.programmes)}</bdi></a>`).join('')}
  </nav>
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
  ${urls.length?`<p><strong>مصادر البرنامج:</strong> ${urls.map((u,i)=>`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer" aria-label="رابط مصدر ${num(i+1)} لبرنامج ${esc(p.institution)} — ${esc((p.degree_ar||p.label||'').split('|')[0].trim())} · ${esc(progTag(p))}${extNote(u)}">رابط المصدر ${num(i+1)}${String(u).startsWith('http://')?' (غير مشفّر)':''} ↗</a>`).join(' · ')}</p>`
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


async function topicsView(params){
  const facets=await load('facets.json').catch(()=>null);
  const d=params.get('d')||'',cRaw=params.get('century')||'',per=30,pp=parsePage(params);
  let century=0,notices='';
  if(cRaw){
    if(/^\d+$/.test(cRaw.trim())&&+cRaw>=7&&+cRaw<=21)century=+cRaw;
    else notices+=`<p class="notice gap">القرن «${esc(cRaw)}» غير صالح؛ القرون المعروضة هنا 7–21م. يُعرض كل المواضيع بدل الفراغ. <a href="#/topics">كل المواضيع والدروس</a></p>`;
  }
  let all,total,pages,domainCounts=null,centuryTotal=0;
  const finish=(full)=>{total=full.length;pages=Math.max(1,Math.ceil(total/per));
    const page=Math.min(pp.page,pages);
    notices+=pageNotice(pp.bad,pp.page,page,pages,'#/topics'+(century||d?'?'+[d?'d='+encodeURIComponent(d):'',century?'century='+century:''].filter(Boolean).join('&'):''));
    return{page,list:full.slice((page-1)*per,page*per)}};
  let page;
  if(century){
    const idx=await load('topics-index.json').catch(()=>[]);
    const inCentury=idx.filter(t=>(t.centuries||[]).includes(century));
    centuryTotal=inCentury.length;domainCounts={};
    inCentury.forEach(t=>{domainCounts[t.domain]=(domainCounts[t.domain]||0)+1});
    if(d&&!domainCounts[d])notices+=`<p class="notice gap">لا موضوع في مجال «${esc(d)}» داخل القرن ${num(century)}م في بيانات المنصة. <a href="#/topics?century=${century}">كل مواضيع القرن ${num(century)}م</a></p>`;
    ({page,list:all}=finish(d?inCentury.filter(t=>t.domain===d):inCentury));
  }else if(d&&facets){
    const f=facets.domains.find(x=>x.name===d);
    if(!f)notices+=`<p class="notice gap">المجال «${esc(d)}» غير موجود في فهرس المنصة. <a href="#/topics">كل المواضيع والدروس</a></p>`;
    ({page,list:all}=finish(f?await load('topics-by-domain/'+f.slug+'.json').catch(()=>[]):[]));
  }else{
    total=facets?facets.stats.topics:0;pages=facets?facets.topic_pages:1;
    page=Math.min(pp.page,pages);
    notices+=pageNotice(pp.bad,pp.page,page,pages,'#/topics');
    all=await load('topics-page-'+page+'.json').catch(()=>[]);
  }
  const list=all,cq=century?'century='+century:'',dq=d?'d='+encodeURIComponent(d):'';
  const chipDomains=century
    ?Object.keys(domainCounts).sort((a,b)=>domainCounts[b]-domainCounts[a]).map(name=>({name,topics:domainCounts[name]}))
    :(facets?facets.domains:[]);
  const heading=century?`مواضيع القرن ${century}م والدروس${d?' في مجال «'+d+'»':''}`:'المواضيع والدروس';
  setView(`<div class="view-head"><p class="crumb"><a href="#/">الرئيسية</a> ← المواضيع</p>
  <h1>${esc(heading)}</h1>
  <p class="lede">${num(total)} موضوعًا${century?' تحمل تاريخًا مفتاحيًا في القرن '+num(century)+'م':''}${d?' في مجال «'+esc(d)+'»':''}، بلا تجميل.${century?' الترشيح بالقرن والمجال معًا، وعدّادات الرقائق داخل هذا القرن وحده.':''}</p>
  ${notices}
  <div class="filters" role="group" aria-label="تصفية بالمجال">
    <a class="chip" href="#/topics${cq?'?'+cq:''}" ${!d?'aria-current="true"':''}>كل المجالات <bdi class="chip-count">${num(century?centuryTotal:(facets?facets.stats.topics:total))}</bdi></a>
    ${chipDomains.map(x=>`<a class="chip" href="#/topics?d=${encodeURIComponent(x.name)}${cq?'&'+cq:''}" ${d===x.name?'aria-current="true"':''}>${esc(x.name)} <bdi class="chip-count">${num(x.topics)}</bdi></a>`).join('')}
  </div>
  <p class="source-note">يُعرض ${num(list.length)} من ${num(total)} موضوعًا — الصفحة ${num(page)} من ${num(pages)}${century?' · عدّادات الرقائق داخل القرن '+num(century)+'م':d?' · حُمّلت شريحة المجال وحدها':''}.</p></div>
  <div class="finds">${list.map(t=>`<a class="find" href="#/topic/${encodeURIComponent(t.id)}">
    <span class="find-code">${esc(t.domain)}${t.international_code?' · '+esc(t.international_code):''}</span>
    <strong>${esc(t.title)}</strong>
    <span class="tag-row">${tag(t.handout_level_ar||'بطاقة مرجعية')}${tag(num(t.word_count)+' كلمة شرح')}
    ${t.word_count<350?gapTag('موجزة — تُستكمل'):''}${tag(num(t.exam_count)+' نماذج امتحان')}
    ${isDone(t.id)?'<span class="done-mark">✓ أنجزتَها</span>':''}</span></a>`).join('')||'<p class="empty">لا موضوع يطابق هذا الترشيح. <a href="#/topics">اعرض كل المواضيع والدروس</a></p>'}</div>
  <nav class="pager" aria-label="صفحات المواضيع">
    ${page>1?`<a class="btn ghost small" href="#/topics?${dq?dq+'&':''}${cq?cq+'&':''}p=${page-1}">السابق</a>`:''}
    <span>صفحة ${num(page)} / ${num(pages)}</span>
    ${page<pages?`<a class="btn ghost small" href="#/topics?${dq?dq+'&':''}${cq?cq+'&':''}p=${page+1}">التالي</a>`:''}
  </nav>`,heading,'topics');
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
  const draw=f=>{
    const c=cards[i];
    host.innerHTML=`<div class="flash-wrap">
      <button class="flashcard" type="button" id="fcBtn">
        <span class="fc-kicker">${esc(c.k)} · بطاقة ${num(i+1)} / ${num(cards.length)}</span>
        <span class="fc-front">${esc(c.f)}</span>
        ${flipped?`<span class="fc-back">${esc(c.b)}</span>`:'<span class="fc-back">اضغط البطاقة لكشف ظهرها</span>'}
      </button>
      <div class="flash-nav">
        <button class="btn ghost small" type="button" id="fcPrev">السابقة</button>
        <button class="btn ghost small" type="button" id="fcFlip">${flipped?'أخفِ الظهر':'اكشف الظهر'}</button>
        <button class="btn small" type="button" id="fcNext">التالي ←</button>
      </div></div>`;
    const flip=id=>{flipped=!flipped;draw(id)};
    $('#fcBtn',host).addEventListener('click',()=>flip('fcBtn'));
    $('#fcFlip',host).addEventListener('click',()=>flip('fcFlip'));
    $('#fcNext',host).addEventListener('click',()=>{i=(i+1)%cards.length;flipped=false;draw('fcNext')});
    $('#fcPrev',host).addEventListener('click',()=>{i=(i-1+cards.length)%cards.length;flipped=false;draw('fcPrev')});
    if(f)$('#'+f,host).focus();
  };
  draw();
}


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
    let kind=params.get('k')||'';
    const firstTerm=(nq.split(' ')[0]||'').replace(/^ال(?=.{3,})/,'');
    const shard=await prefixShard(firstTerm).catch(()=>undefined);
    let idx=[],truncatedShard=false;
    if(shard){truncatedShard=shard.truncated;
      idx=await load(shard.file).catch(()=>[]);}
    else if(shard===undefined)idx=await load('search.json');
    const terms=nq.split(' ').filter(Boolean).map(t=>t.replace(/^ال(?=.{3,})/,''));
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
    const kindUnknown=kind&&!groups[kind]?kind:'';
    if(kindUnknown)kind='';
    const shardTag=truncatedShard?' داخل الشظية':'';
    const facetChips=`<div class="filters" role="group" aria-label="تصفية النتائج بالنوع">
      <a class="chip" href="#/search?q=${encodeURIComponent(q)}" ${!kind?'aria-current="true"':''}>كل الأنواع${shardTag} <bdi class="chip-count">${num(scored.length)}</bdi></a>
      ${order.map(k=>`<a class="chip" href="#/search?q=${encodeURIComponent(q)}&k=${encodeURIComponent(k)}" ${kind===k?'aria-current="true"':''}>${esc(k)}${shardTag} <bdi class="chip-count">${num(groups[k].length)}</bdi></a>`).join('')}
      </div>`;
    const shown=order.filter(k=>!kind||k===kind).reduce((s,k)=>s+Math.min(25,groups[k].length),0);
    const denom=kind?(groups[kind]||[]).length:scored.length;
    body=facetChips+(kindUnknown?`<p class="notice gap">نوع النتائج «${esc(kindUnknown)}» غير معروف في هذا الفهرس؛ تُعرض كل الأنواع. اختر نوعًا من الرقائق أعلاه.</p>`:'')+(truncatedShard?`<p class="notice gap">نتائج هذا البحث مقتطعة عند سقف الشظية: المعروض ${num(shown)} من ${num(denom)} نتيجة مطابقة${kind?' من نوع «'+esc(kind)+'»':''} داخل الشظية، وليس المجموع الكلي. ضيّق بحثك.</p>`:'')+`<p class="source-note">بحث «${esc(q)}»: ${num(denom)} نتيجة مطابقة${truncatedShard?' داخل الشظية المقتطعة':''}${kind?' من نوع «'+esc(kind)+'» (كل الأنواع '+num(scored.length)+(truncatedShard?' داخل الشظية':'')+')':''} في المواضيع والامتحانات والبرامج والخرائط والمصطلحات والمناهج التاريخية.
      أجساد البطاقات الكاملة ومصادر الخرائط ليست مفهرسة بعد — نطاق البحث معلن كما هو.${scored.length>500?' النتائج كثيرة جدًا؛ ضيّق البحث بكلمة إضافية أو اسم جامعة أو بلد.':''}</p>`+
      (scored.length?order.filter(k=>groups[k]&&(!kind||k===kind)).map(k=>`<section class="result-group">
        <h2>${esc(k)} (${num(groups[k].length)}${truncatedShard?' داخل الشظية':''})</h2>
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
      const terms=nq.split(' ').filter(Boolean).map(t=>t.replace(/^ال(?=.{3,})/,''));
      const hits=units.filter(u=>terms.every(t=>norm(u.join(' ')).includes(t))).slice(0,40);
      $('#unitsOut').innerHTML=hits.length?`<p class="source-note">${num(hits.length)} وحدة مطابقة (أول 40):</p>
        <div class="result-list">${hits.map(u=>`<a class="result" href="#/programme/${encodeURIComponent(u[3])}">
        <strong>${highlight(u[0]||u[1]||'',nq)}</strong><small>${esc(u[4]||'')} · ${esc(u[5]||'')} ${u[2]?'· '+esc(u[2]):''}</small></a>`).join('')}</div>`
        :'<p class="empty">لا وحدة بهذا الاسم في الفهرس.</p>';
      ub.textContent='حُمّل فهرس الوحدات';
    }catch(e){ub.disabled=false;ub.textContent='تعذّر التحميل — حاول مجددًا'}
  });
}


let suggestSeq=0;
async function prefixResults(q,limit){
  const nq=norm(q);
  if(nq.replace(/ /g,'').length<2)return[];
  const firstTerm=(nq.split(' ')[0]||'').replace(/^ال(?=.{3,})/,'');
  const shard=await prefixShard(firstTerm).catch(()=>undefined);
  let idx=[];
  if(shard)idx=await load(shard.file).catch(()=>[]);
  else if(shard===undefined)idx=await load('search.json').catch(()=>[]);
  const terms=nq.split(' ').filter(Boolean).map(t=>t.replace(/^ال(?=.{3,})/,'')),scored=[];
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
function renderSuggest(host,items,q,prefix='qs'){
  const aux=prefix==='pal'?$('#paletteAux'):null;
  if(aux)aux.innerHTML='';
  if(!items.length){
    host.innerHTML=prefix==='pal'?'':`<p class="source-note">لا اقتراح فوريًا لـ«${esc(q)}» — اضغط بحث للبحث الكامل.</p>`;
    if(aux)aux.innerHTML=`<p class="source-note" role="status">لا اقتراح فوريًا لـ«${esc(q)}» — اضغط Enter للبحث الكامل.</p>`;
    return;
  }
  if(aux)aux.innerHTML=`<span class="sr-only" role="status">${items.length} اقتراحًا فوريًا؛ الأسهم للتنقل وEnter للفتح</span>`;
  host.innerHTML=(prefix==='pal'?'':`<p class="sr-only" role="status">${items.length} اقتراحًا فوريًا</p>`)+items.map((it,i)=>`<a class="result" ${prefix==='pal'?`role="option" tabindex="-1" aria-selected="${i===0?'true':'false'}"`:''} id="${prefix}-sug-${i}"
    href="${esc(it.u)}"><strong>${highlight(it.t,norm(q))}</strong>
    <small>${esc(it.k||'')} · ${norm(it.t).includes(norm(q))?'طابق العنوان':'طابق بديلًا أو وصفًا'}${(it.a||'').trim()?' · '+esc(it.a.trim()):''}</small></a>`).join('');
}
let qsTimer=null;
function instantSuggest(input){
  clearTimeout(qsTimer);
  const seq=++suggestSeq;
  qsTimer=setTimeout(async()=>{
    let host=$('#qsSuggest');
    if(!host){host=document.createElement('div');host.id='qsSuggest';host.className='palette-results hero-suggest';
      host.setAttribute('aria-label','اقتراحات فورية');input.closest('form').after(host);}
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


async function route(){
  const raw=location.hash.replace(/^#\/?/,'');
  const [path,qs]=raw.split('?');
  const parts=path.split('/').filter(Boolean).map(decodeURIComponent);
  const params=new URLSearchParams(qs||'');
  closeCompass();
  if(booted)view.setAttribute('aria-busy','true');
  try{
    if(!parts.length)return await homeView();
    if(['exams','exam','glossary','pedagogy','progress','compare','book','atlas','map'].includes(parts[0])
       &&typeof examsView==='undefined')
      await new Promise((res,rej)=>{const sc=document.createElement('script');
        sc.src=CFG.assetBase+'views-lazy.js';sc.onload=res;sc.onerror=rej;
        document.head.appendChild(sc)});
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

document.addEventListener('click',e=>{
  const sk=e.target.closest('a.skip');if(sk){e.preventDefault();const m=document.getElementById('main');if(m){m.setAttribute('tabindex','-1');m.focus();m.scrollIntoView()}return}
  const a=e.target.closest('a[href^="#sec-"]');
  if(!a)return;
  e.preventDefault();
  const el=document.getElementById(a.getAttribute('href').slice(1));
  if(el){el.scrollIntoView();el.setAttribute('tabindex','-1');el.focus({preventScroll:true})}
});
let lastHash='';
window.addEventListener('hashchange',()=>{
  if(location.hash.startsWith('#sec-')||location.hash==='#main')return;
  if(location.hash===lastHash)return;
  lastHash=location.hash;route();
});


const layer=$('#compassLayer'),compassBtn=$('#compassBtn'),paletteBtn=$('#paletteBtn');
let lastFocus=null,paletteActive=0,paletteTimer=null;
function openCompass(focusSearch,opener){
  initI18n();
  lastFocus=document.activeElement;
  [compassBtn,paletteBtn].forEach(b=>{if(b)b.setAttribute('aria-expanded',String(b===opener));});
  $$('body>*:not(#compassLayer)').forEach(el=>el.inert=true);
  layer.hidden=false;
  document.body.style.overflow='hidden';
  const input=$('#paletteInput');
  if(focusSearch&&input){input.focus();input.select();showRecent();}
  else $('#compassClose').focus();
}
function closeCompass(){
  if(layer.hidden)return;
  layer.hidden=true;compassBtn.setAttribute('aria-expanded','false');
  $$('body>*:not(#compassLayer)').forEach(el=>el.inert=false);
  if(paletteBtn)paletteBtn.setAttribute('aria-expanded','false');
  document.body.style.overflow='';
  if(lastFocus)lastFocus.focus({preventScroll:true});
}
function showRecent(){
  const input=$('#paletteInput'),host=$('#paletteResults'),aux=$('#paletteAux');
  if(!input||!host||!aux||input.value.trim())return;
  host.innerHTML='';input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');
  const recent=store.get('recent-search',[]);
  aux.innerHTML=recent.length?`<span class="sr-only" role="status">${recent.length} بحثات أخيرة على جهازك</span><p class="source-note">بحثات أخيرة على جهازك:</p>
    <div class="lens-row">${recent.map(q=>`<button type="button" class="chip" data-recent="${esc(q)}">${esc(q)}</button>`).join('')}</div>`:'';
  $$('[data-recent]',aux).forEach(b=>b.addEventListener('click',()=>{
    input.value=b.dataset.recent;input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();
  }));
}
compassBtn.addEventListener('click',()=>openCompass(false,compassBtn));
if(paletteBtn)paletteBtn.addEventListener('click',()=>openCompass(true,paletteBtn));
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
      renderSuggest($('#paletteResults'),items,q,'pal');
      paletteInput.setAttribute('aria-expanded',items.length?'true':'false');
      if(items.length)paletteInput.setAttribute('aria-activedescendant','pal-sug-0');
      else paletteInput.removeAttribute('aria-activedescendant');
    },180);
  });
  paletteInput.addEventListener('keydown',e=>{
    const opts=$$('#paletteResults .result');
    if((e.key==='ArrowDown'||e.key==='ArrowUp'||e.key==='Home'||e.key==='End')&&opts.length){
      e.preventDefault();
      paletteActive=e.key==='Home'?0:e.key==='End'?opts.length-1
        :(paletteActive+(e.key==='ArrowDown'?1:-1)+opts.length)%opts.length;
      opts.forEach((o,i)=>o.setAttribute('aria-selected',i===paletteActive?'true':'false'));
      paletteInput.setAttribute('aria-activedescendant','pal-sug-'+paletteActive);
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
/* تركيز العنوان للوحة المفاتيح فقط */
document.addEventListener('keydown',e=>{if(e.key==='Tab')document.documentElement.classList.add('kb')},true);
document.addEventListener('pointerdown',()=>document.documentElement.classList.remove('kb'),true);
document.addEventListener('keydown',e=>{
  const typing=/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName||'');
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openCompass(true,paletteBtn);return}
  if(e.key==='/'&&!typing&&layer.hidden){e.preventDefault();openCompass(true,paletteBtn);return}
  if(e.key==='Escape')closeCompass();
  if(e.key==='Tab'&&!layer.hidden){
    const f=$$('a[href]:not([tabindex="-1"]),button,input,select',layer).filter(el=>el.offsetParent!==null);
    if(!f.length)return;
    const first=f[0],last=f[f.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
  }
});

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
let i18nStarted=false;
async function initI18n(){
  if(i18nStarted)return;i18nStarted=true;
  if(!window.BW_I18N)try{await new Promise((res,rej)=>{
    const sc=document.createElement('script');
    sc.src=CFG.assetBase+'i18n/i18n.js';sc.onload=res;sc.onerror=rej;
    document.head.appendChild(sc)})}catch(e){return}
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
  }catch(e){}
}
lastHash=location.hash;
/* العربية أولًا: سلسلة اللغات لا تسدّ الإقلاع؛ غيرها ينتظر كما قبل */
const savedLang=store.get('lang',null);
const deviceLang=(navigator.languages||[navigator.language||''])
  .map(l=>String(l).toLowerCase().split('-')[0]).find(l=>['ar','es','en','fr'].includes(l));
if((savedLang||deviceLang||'ar')!=='ar')initI18n().finally(()=>route());
else route();

document.addEventListener('click',e=>{if(e.target.closest('[data-print]'))window.print();});
