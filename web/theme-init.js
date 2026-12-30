/* منضدة المؤرخ: ضبط المسارات والمظهر والخط قبل أول رسم، وتسجيل عامل الخدمة. */
window.BW_CONFIG={dataBase:'./data/',assetBase:'./'};
(function(){try{
  var t=JSON.parse(localStorage.getItem('bw2-theme'));if(t)document.documentElement.dataset.theme=t;
  var f=JSON.parse(localStorage.getItem('bw2-font'));if(f)document.documentElement.dataset.font=f;
  var s=document.createElement('style');
  s.textContent="@font-face{font-family:'Noto Naskh Arabic';src:url('fonts/NotoNaskhArabic-Regular.woff2') format('woff2');font-weight:400;font-display:swap}"
    +"@font-face{font-family:'Noto Naskh Arabic';src:url('fonts/NotoNaskhArabic-Bold.woff2') format('woff2');font-weight:700;font-display:swap}";
  document.head.appendChild(s);
}catch(e){}})();
if('serviceWorker' in navigator&&location.protocol.startsWith('http')&&!window.Capacitor&&!window.__TAURI__){
  addEventListener('load',function(){navigator.serviceWorker.register('./sw.js').catch(function(){});});
}
