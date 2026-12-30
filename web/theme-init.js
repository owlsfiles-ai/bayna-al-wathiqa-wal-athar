/* الفهرس الحي: ضبط المسارات والمظهر وحجم الخط قبل أول رسم (بلا وميض)، وتسجيل عامل الخدمة. */
window.BW_CONFIG={dataBase:'./data/',assetBase:'./'};
(function(){try{
  var t=JSON.parse(localStorage.getItem('bw2-theme'));if(t)document.documentElement.dataset.theme=t;
  var f=JSON.parse(localStorage.getItem('bw2-font'));if(f)document.documentElement.dataset.font=f;
}catch(e){}})();
if('serviceWorker' in navigator&&location.protocol.startsWith('http')&&!window.Capacitor&&!window.__TAURI__){
  addEventListener('load',function(){navigator.serviceWorker.register('./sw.js').catch(function(){});});
}
