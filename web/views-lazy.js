'use strict';
/* عروض كسولة (جولة 14، وُسّعت جولة 16): امتحانات ومعجم وتدريس وتقدم
   ومقارنة وكتاب وأطلس وخريطة — تُحمَّل عند أول زيارة لها فقط، فلا تدفع
   الشاشة الأولى ثمنها. تعتمد مساعدات app.js العامة؛ compareToggle بقي
   في app.js لأن زر البرنامج يستعمله قبل فتح المقارنة. */
async function examsView(params){
  const topics=await load('topics-index.json');
  const tid=params.get('t')||'';
  const pp=parsePage(params),per=30;let page=pp.page;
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
  page=Math.min(page,pages);
  const pNotice=pageNotice(pp.bad,pp.page,page,pages,'#/exams'+(tid?'?t='+encodeURIComponent(tid):''));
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
  ${pNotice}<p class="source-note">يُعرض ${num(slice.length)} من ${num(shownTotal)} نموذجًا — الصفحة ${num(page)} من ${num(pages)}${tid?' · حُمّلت شريحة هذا الدرس وحدها':''}.</p></div>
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
    <span class="sr-only" role="status" id="timerStatus"></span>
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
    <h2 style="margin-top:1.6rem">مصادر عناصر الإجابة وحالتها</h2>
    ${(e.sources||va.sources||[]).length?`<ul>${(e.sources||va.sources).map(s=>`<li>${esc(typeof s==='string'?s:(s.title||s.author||''))}</li>`).join('')}</ul>`
      :''}
    ${(e.topic_bibliography_refs||[]).length?`<h3>مراجع ببليوغرافيا الموضوع ذات الصلة النصية الموثقة الأساس</h3>
      <p class="source-note">صلة نصية موثقة الأساس فقط، لا تثبت أن الجواب مشتق من المرجع؛ ليست «مصادر الجواب».</p>
      <ul>${e.topic_bibliography_refs.map(r=>`<li>${esc(r.author||'')} — ${esc(r.title||'')}${r.match_basis?` <small>(أساس المطابقة: ${esc([].concat(r.match_basis).join('، '))})</small>`:''}</li>`).join('')}</ul>`:''}
    ${e.sources_status_ar?`<p class="notice gap">${esc(e.sources_status_ar)}</p>`
      :(!(e.sources||va.sources||[]).length&&!(e.topic_bibliography_refs||[]).length?gapTag('لا مصادر مسجلة لعناصر الإجابة — يحتاج تحققًا'):'')}
    <p class="source-note">حيث ذُكر اسم جهة أو مؤلف دون عنوان وسنة وصفحة، فذلك نقص توثيق موسوم هنا ولا يُخفى.</p>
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
      if(left--<=0){clearInterval(timerId);timerId=null;$('#timer').textContent='انتهى الوقت';$('#timerStatus').textContent='انتهى وقت المؤقّت'}};
    tick();timerId=setInterval(tick,1000);
  });
  $('#dlExam').addEventListener('click',()=>{
    download(e.id+'.md','# '+e.title+'\n\n'+(e.notice||'')+'\n\n## السؤال\n\n'+(e.prompt||e.content||'')+
      '\n\n## عناصر الإجابة المقترحة\n\n'+(va.body||'')+'\n\n## شبكة التصحيح\n\n'+
      grid.map(g=>'- '+g.criterion+': '+g.points+' ن').join('\n'));
  });
}




async function glossaryView(params){
  const g=await load('glossary.json');
  const q=params.get('q')||'',nq=norm(q);
  const list=nq?g.filter(x=>norm(x.term+' '+x.original+' '+x.def).includes(nq)):g;
  const pp=parsePage(params),per=40;
  const pages=Math.max(1,Math.ceil(list.length/per));
  const page=Math.min(pp.page,pages);
  const pNotice=pageNotice(pp.bad,pp.page,page,pages,'#/glossary'+(q?'?q='+encodeURIComponent(q):''));
  const slice=list.slice((page-1)*per,page*per);
  setView(`<div class="view-head"><p class="crumb"><a href="#/">الرئيسية</a> ← المعجم</p>
  <h1>المعجم</h1>
  <p class="lede">${num(g.length)} مصطلحًا بتعريفه وسياقه وأصله في لغته. ما لم يثبت أصله موسوم «يحتاج تحققًا» ولا يُخترع له أصل.</p>
  <form class="sieve-row" id="glossSearch" role="search" style="margin-top:1rem">
    <label class="sr-only" for="gq">ابحث في المعجم</label>
    <input id="gq" type="search" value="${esc(q)}" placeholder="مصطلح بالعربية أو أصله… مثال: مفارقة، إكودار، أرشيف">
    <button class="btn" type="submit">بحث</button>
  </form>
  ${pNotice}<p class="source-note">يُعرض ${num(slice.length)} من ${num(list.length)} مصطلحًا — الصفحة ${num(page)} من ${num(pages)}، بلا اقتطاع صامت.</p>
  <div class="lesson-actions"><button class="btn ghost" id="glossCards" type="button">راجعها بطاقات مراجعة</button>
  <button class="btn ghost" id="dlGloss" type="button">تنزيل المعجم Markdown</button></div>
  <div id="glossFlash"></div></div>
  <div class="terms">${slice.map(x=>`<article class="term"><strong>${esc(x.term)}</strong>
    <p>${esc(x.def)}</p>
    <p class="source-note">${x.original?`الأصل: <span dir="auto" lang="${esc(x.original_lang||'und')}">${esc(x.original)}</span> (${esc(x.language||'لغة غير مذكورة')})`:'الأصل: يحتاج تحققًا — فجوة'}
    ${x.context?' · '+esc(x.context):''}</p>
    <p class="source-note">${esc(x.external_status_ar||'المصدر الخارجي: يحتاج تحققًا')}</p></article>`).join('')||'<p class="empty">لا مصطلح يطابق بحثك.</p>'}</div>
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
    ${(x.urls||[]).map(safeUrl).filter(Boolean).map((u,i)=>`<p><a href="${esc(u)}" target="_blank" rel="noopener noreferrer" aria-label="رابط مصدر ${num(i+1)} لمنهج ${esc(x.university_ar||'')} — ${esc(x.year||x.era||'')}${extNote(u)}">رابط المصدر ${num(i+1)}${String(u).startsWith('http://')?' (غير مشفّر)':''} ↗</a></p>`).join('')}
  </article>`).join('')}</div>
  <p class="source-note">حيث نوع المصدر «غير محدد» فتلك فجوة توثيق معلنة، لا درجة ثقة مخترعة.</p>
  `,'عمق التدريس','pedagogy');
}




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
          <p><a class="btn ghost small" href="#/programme/${encodeURIComponent(x.id)}">افتح ملف برنامج ${esc(p.institution)} — ${esc((p.degree_ar||p.label||'').split('|')[0].trim())} · ${esc(progTag(p))}</a>
          <button class="btn ghost small" type="button" data-uncompare="${esc(x.key)}">أزل من المقارنة: ${esc(p.institution)} · ${esc(progTag(p))}</button></p></article>`);
      }else{
        const t=await load('topic-'+x.id+'.json');
        cards.push(`<article class="route"><span class="route-kicker">موضوع · ${esc(t.domain||'')}</span>
          <strong>${esc(t.title)}</strong>
          <p class="route-meta">العمق: ${esc(t.handout_level_ar||'بطاقة مرجعية')} · المراجعة: ${esc(t.review_status_ar||'قيد المراجعة')}</p>
          <p><a class="btn ghost small" href="#/topic/${encodeURIComponent(x.id)}">افتح ملف موضوع ${esc(t.title)}</a>
          <button class="btn ghost small" type="button" data-uncompare="${esc(x.key)}">أزل من المقارنة: ${esc(t.title)}</button></p></article>`);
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
    <a class="btn small" href="book/${encodeURIComponent(chapterId)}.md" download aria-label="تنزيل فصل «${esc(t.title)}» Markdown">تنزيل هذا الفصل</a>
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

async function atlasView(){
  const maps=await load('maps-index.json');
  setView(`<div class="view-head"><p class="crumb"><a href="#/">الرئيسية</a> ← الأطلس</p>
  <h1>الأطلس</h1>
  <p class="lede">${num(maps.length)} خرائط، كلٌّ بمفتاحها ومواضعها بإحداثياتها ووصف علاقاتها ومصدرها ودرجة ثقتها. الحدود المهشّرة تقريبية ولا تُقرأ مساحية.</p></div>
  <div class="finds atlas-grid">${maps.map(m=>`<a class="find atlas-card" href="#/map/${encodeURIComponent(m.id)}">
    <img class="atlas-thumb" src="${esc(CFG.assetBase+'maps/thumbs/'+m.id+'.svg')}" alt="" loading="lazy" decoding="async" width="${m.width||1100}" height="${m.height||700}">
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
    <div class="map-zoom-bar" role="group" aria-label="تكبير الخريطة">
      <button class="btn ghost small" type="button" id="mapZoomIn" aria-label="تكبير الخريطة">＋ تكبير</button>
      <button class="btn ghost small" type="button" id="mapZoomOut" aria-label="تصغير الخريطة">－ تصغير</button>
      <button class="btn ghost small" type="button" id="mapZoomReset">إعادة ضبط</button>
      <output id="mapZoomOut2" aria-live="polite">100٪</output></div>
    <div class="map-scroll" id="mapScroll" tabindex="0" aria-label="خريطة قابلة للتمرير والتكبير؛ استعمل أزرار التكبير أو الأسهم">
    <img id="mapImg" src="${esc(CFG.assetBase+'maps/'+m.id+'.svg')}" alt="${esc(m.desc||m.title)}" width="${num(m.width||1100)}" height="${num(m.height||700)}"></div>
    <p class="source-note">على الهاتف: كبّر بالأزرار ثم مرّر داخل إطار الخريطة لقراءة التسميات، أو افتح ملف SVG. جدول المواضع أسفله جزء من الخريطة لا ملحق.</p>
    <p class="lesson-actions"><a class="btn ghost small" href="${esc(CFG.assetBase+'maps/'+m.id+'.svg')}" download>تنزيل SVG${m.svg_bytes?' ('+num(Math.round(m.svg_bytes/1024))+' كيلوبايت)':''}</a>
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
  let z=1;const img=$('#mapImg'),out=$('#mapZoomOut2'),sc=$('#mapScroll');
  const apply=(nz)=>{const cx=(sc.scrollLeft+sc.clientWidth/2)/Math.max(1,sc.scrollWidth);
    const cy=(sc.scrollTop+sc.clientHeight/2)/Math.max(1,sc.scrollHeight);
    z=nz;img.style.width=(z*100)+'%';img.style.maxWidth=z>1?'none':'100%';
    out.textContent=Math.round(z*100)+'٪';
    requestAnimationFrame(()=>{sc.scrollLeft=cx*sc.scrollWidth-sc.clientWidth/2;
      sc.scrollTop=cy*sc.scrollHeight-sc.clientHeight/2;});};
  $('#mapZoomIn').addEventListener('click',()=>apply(Math.min(4,z*1.5)));
  $('#mapZoomOut').addEventListener('click',()=>apply(Math.max(1,z/1.5)));
  $('#mapZoomReset').addEventListener('click',()=>{apply(1);sc.scrollTo(0,0);});
  sc.addEventListener('keydown',e=>{
    if(e.key==='+'||e.key==='='){e.preventDefault();apply(Math.min(4,z*1.5));}
    else if(e.key==='-'){e.preventDefault();apply(Math.max(1,z/1.5));}
    else if(e.key==='0'){e.preventDefault();apply(1);sc.scrollTo(0,0);}});
}
