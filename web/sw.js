const CACHE="bw-v4-round2-2026-12-30";
const CORE=["./","./index.html","./styles.css","./app.js","./theme-init.js","./icon.svg",
 "./manifest.webmanifest","./offline.html","./licenses.html","./data/meta.json",
 "./fonts/NotoNaskhArabic-Regular.woff2"];
const MAX_ENTRIES=220;
self.addEventListener("install",e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(
    ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
async function trim(cache){
  const keys=await cache.keys();
  if(keys.length>MAX_ENTRIES){
    for(const k of keys.slice(0,keys.length-MAX_ENTRIES))await cache.delete(k);
  }
}
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET")return;
  const url=new URL(e.request.url);
  if(url.origin!==location.origin)return;
  const isShell=e.request.mode==="navigate"||/\.(html|js|css)$/.test(url.pathname)||url.pathname.endsWith("meta.json");
  if(isShell){
    // network-first: fresh shell/index, cache fallback offline
    e.respondWith(fetch(e.request).then(async r=>{
      if(r.ok){const c=await caches.open(CACHE);await c.put(e.request,r.clone());}
      return r;
    }).catch(async()=>{
      const hit=await caches.match(e.request);
      return hit||caches.match("./offline.html");
    }));
    return;
  }
  // stale-while-revalidate for data/maps/fonts
  e.respondWith(caches.match(e.request).then(hit=>{
    const net=fetch(e.request).then(async r=>{
      if(r.ok){const c=await caches.open(CACHE);await c.put(e.request,r.clone());trim(c);}
      return r;
    }).catch(()=>hit);
    return hit||net;
  }));
});
