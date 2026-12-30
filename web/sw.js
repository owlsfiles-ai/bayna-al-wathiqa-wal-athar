const CACHE="bw-v3-round3-2026-12-30";
const CORE=["./","./index.html","./styles.css","./app.js","./icon.svg","./manifest.webmanifest","./data/meta.json","./i18n/i18n.js","./i18n/languages-registry.json","./i18n/ui-ar.json","./i18n/ui-en.json","./i18n/ui-fr.json","./i18n/ui-es.json"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()));});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET")return;
  e.respondWith(caches.match(e.request).then(hit=>{
    const net=fetch(e.request).then(r=>{
      if(r.ok&&new URL(e.request.url).origin===location.origin){
        const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));
      }
      return r;
    }).catch(()=>hit);
    return hit||net;
  }));
});
