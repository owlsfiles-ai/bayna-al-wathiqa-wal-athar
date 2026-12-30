/* الفهرس الحي — عامل خدمة: غلاف مثبت، مهلة شبكة، سقف ذاكرة، لا مواد خاصة. */
const CACHE="bw-index-v6-2026-12-30";
const CORE=["./","./index.html","./offline.html","./styles.css","./app.js","./theme-init.js",
 "./icon.svg","./manifest.webmanifest","./data/meta.json","./i18n/i18n.js",
 "./i18n/languages-registry.json","./i18n/ui-ar.json",
 "./fonts/NotoSansArabic-Regular.woff2","./fonts/NotoKufiArabic-Bold.woff2","./search-page.js",
 "./topics/","./morocco/","./world/","./exams/","./atlas/","./search/"];
const MAX_ENTRIES=220;
self.addEventListener("install",e=>{e.waitUntil(
  caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()));});
self.addEventListener("activate",e=>{e.waitUntil(
  caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k))))
  .then(()=>self.clients.claim()));});
async function trim(cache){
  const keys=await cache.keys();
  const core=new Set(CORE.map(u=>new URL(u,location.href).href));
  const extra=keys.filter(r=>!core.has(r.url));
  for(let i=0;i<extra.length-MAX_ENTRIES;i++)await cache.delete(extra[i]);
}
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET")return;
  const url=new URL(e.request.url);
  if(url.origin!==location.origin)return;
  e.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const hit=await cache.match(e.request);
    const net=fetch(e.request).then(async r=>{
      if(r.ok){await cache.put(e.request,r.clone());trim(cache);}
      return r;
    });
    if(hit){
      /* مهلة: الذاكرة تخدم فورًا والشبكة تحدّث في الخلفية */
      net.catch(()=>{});
      return hit;
    }
    try{return await Promise.race([net,new Promise((_,rej)=>setTimeout(rej,8000))]);}
    catch(err){
      if(e.request.mode==="navigate")return (await cache.match("./offline.html"))||Response.error();
      throw err;
    }
  })());
});
