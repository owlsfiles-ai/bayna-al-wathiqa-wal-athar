'use strict';
/* صفحة بحث حقيقية مستقلة: بحث فوري من شريحة بادئة واحدة، ونتائج تفتح الصفحات الثابتة. */
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s??'').toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f\u064B-\u065F\u0670\u0640]/g,'')
  .replace(/[إأآٱ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/ؤ/g,'و').replace(/ئ/g,'ي').replace(/ء/g,'ي')
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/(^| )al /g,'$1').replace(/\s+/g,' ');
const cache=new Map();
async function load(name){
  if(cache.has(name))return cache.get(name);
  const r=await fetch('../data/'+name);
  if(!r.ok)throw new Error(name+' '+r.status);
  const d=await r.json();cache.set(name,d);return d;
}
function staticHref(u){
  const m=String(u||'').match(/^#\/(topic|programme|exam|map|pedagogy)\/(.+)$/);
  if(m)return '../'+m[1]+'/'+m[2]+'.html';
  if(String(u).startsWith('#/glossary'))return '../glossary.html';
  if(String(u).startsWith('#/topics'))return '../topics/';
  return '../index.html'+u;
}
async function results(q){
  const nq=norm(q);
  if(nq.replace(/ /g,'').length<2)return[];
  const first=(nq.split(' ')[0]||'').replace(/^ال(?=.{3,})/,'');
  let idx=[],truncatedShard=false;
  const pick=pfx=>{const ks=Object.keys(pfx).filter(k=>first.startsWith(k))
    .sort((a,b)=>b.length-a.length);if(!ks.length)return null;
    const v=pfx[ks[0]];
    return Array.isArray(v)?{file:'search-prefix/'+v[0]+'.json',truncated:!!v[1]}:v};
  let shard=null;
  const bname='search-prefix-manifest/'+encodeURIComponent(first[0])+'.json';
  const br=await fetch('../data/'+bname).catch(()=>null);
  if(br&&br.ok)shard=pick(await br.json());
  else if(!(br&&br.status===404)){
    const man=await load('search-prefix-manifest.json').catch(()=>null);
    if(man)shard=pick(man.prefixes);}
  if(shard){truncatedShard=shard.truncated;
    idx=await load(shard.file).catch(()=>[]);}
  const terms=nq.split(' ').filter(Boolean).map(t=>t.replace(/^ال(?=.{3,})/,'')),scored=[];
  for(const it of idx){
    const hay=norm(it.t+' '+(it.a||'')+' '+(it.s||''));
    if(!terms.every(t=>hay.includes(t)))continue;
    scored.push({it,score:(norm(it.t).includes(nq)?20:0)+terms.length});
  }
  const out=scored.sort((a,b)=>b.score-a.score).slice(0,40).map(x=>x.it);
  out.truncatedShard=truncatedShard;out.totalInShard=scored.length;return out;
}
let timer=null,seq=0;
async function run(q){
  const host=$('#searchResults'),my=++seq;const st=$('#searchStatus');
  if(!q||q.trim().length<2){host.innerHTML='<p class="source-note">اكتب حرفين على الأقل؛ تُحمَّل شريحة بادئة واحدة فقط احترامًا لبيانات هاتفك.</p>';return}
  host.innerHTML='<p class="loading">جارٍ البحث…</p>';
  try{
    const items=await results(q);
    if(my!==seq)return;
    const kinds={};if(st)st.textContent=items.length?('المعروض '+items.length+' نتيجة'+(items.truncatedShard?' من شظية مقتطعة عند سقفها، وليس المجموع الكلي':'')):'لا نتيجة';
    items.forEach(it=>{kinds[it.k]=(kinds[it.k]||0)+1});
    host.innerHTML=(items.length
      ?(items.truncatedShard?'<p class="notice gap">نتائج مقتطعة عند سقف الشظية: المعروض أول '+items.length+' من '+items.totalInShard+' نتيجة داخل الشظية، وليس المجموع الكلي. ضيّق بحثك بكلمة إضافية.</p>':'')+
       '<p class="source-note">'+items.length+' نتيجة فورية معروضة (سقف العرض 40)'+(items.truncatedShard?' داخل الشظية المقتطعة، وليس المجموع الكلي':'')+': '+
        Object.entries(kinds).map(([k,n])=>esc(k)+' '+n).join(' · ')+'</p>'+
        '<div class="result-list">'+items.map(it=>
          '<a class="result" href="'+esc(staticHref(it.u))+'"><strong>'+esc(it.t)+'</strong>'+
          '<small>'+esc(it.k||'')+' · '+esc((it.a||'').trim())+'</small></a>').join('')+'</div>'
      :'<div class="notice gap"><p>لا نتيجة لـ«'+esc(q)+'» في الفهرس الحالي؛ قد تكون فجوة بيانات لا خطأ منك. جرّب صيغة أخرى أو الأصل الأجنبي.</p></div>');
  }catch(e){
    host.innerHTML='<div class="notice gap"><p>تعذّر تحميل شريحة البحث الآن. تحقق من الاتصال وحاول مجددًا.</p></div>';
  }
}
const input=$('#sq');
if(input){
  const q=new URLSearchParams(location.search).get('q')||'';
  if(q){input.value=q;run(q);}
  input.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>run(input.value.trim()),180);});
  $('#searchForm').addEventListener('submit',e=>{
    e.preventDefault();
    history.replaceState(null,'','?q='+encodeURIComponent(input.value.trim()));
    run(input.value.trim());
  });
}
