/* بين الوثيقة والأثر — محمّل حزم اللغة (نموذج عامل قابل للتركيب)
   القواعد: العربية افتراض وسقوط آمن دائم؛ لا لغة في المنتقي بلا حزمة واجهة؛
   اختيار تلقائي من لغة الجهاز، ويدوي محفوظ في localStorage بمفتاح bw2-lang
   (نفس بادئة bw2- المستعملة في app.js للمظهر والخط). */
(function (global) {
  'use strict';
  var STORAGE_KEY = 'bw2-lang';
  var FALLBACK = 'ar';
  var state = { code: FALLBACK, meta: null, strings: {}, fallbackStrings: {}, registry: null, base: './' };

  function availableCodes() {
    if (!state.registry) return [FALLBACK];
    return state.registry.languages.filter(function (l) { return l.packs && l.packs.ui; })
      .map(function (l) { return l.code; });
  }
  function matchDeviceLanguage() {
    var avail = availableCodes();
    var prefs = (global.navigator && (navigator.languages || [navigator.language])) || [];
    for (var i = 0; i < prefs.length; i++) {
      var base = String(prefs[i] || '').toLowerCase().split('-')[0];
      if (avail.indexOf(base) !== -1) return base;
    }
    return FALLBACK;
  }
  function savedChoice() {
    try {
      var v = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return (typeof v === 'string' && availableCodes().indexOf(v) !== -1) ? v : null;
    } catch (e) { return null; }
  }
  function fetchJSON(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(url + ' HTTP ' + r.status);
      return r.json();
    });
  }
  function fmtNumber(n, code) {
    try { return new Intl.NumberFormat(code).format(n); } catch (e) { return String(n); }
  }
  function t(key, vars) {
    var s = state.strings[key];
    if (s == null) s = state.fallbackStrings[key];
    if (s == null) return key;
    if (vars) Object.keys(vars).forEach(function (k) {
      var v = (typeof vars[k] === 'number') ? fmtNumber(vars[k], state.code) : vars[k];
      s = s.split('{' + k + '}').join(String(v));
    });
    return s;
  }
  function tp(baseKey, n, vars) {
    var cat = 'other';
    try { cat = new Intl.PluralRules(state.code).select(n); } catch (e) {}
    var key = baseKey + '.' + cat;
    if (state.strings[key] == null && state.fallbackStrings[key] == null) key = baseKey + '.other';
    var merged = Object.assign({}, vars || {}, { n: n });
    return t(key, merged);
  }
  function applyToDOM(root) {
    root = root || document;
    var lang = state.registry.languages.filter(function (l) { return l.code === state.code; })[0] || {};
    document.documentElement.lang = state.code;
    document.documentElement.dir = lang.dir || state.meta.dir || 'rtl';
    if (lang.font_stack) document.documentElement.style.setProperty('--bw-font', lang.font_stack);
    document.title = t('app_title');
    root.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
    root.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
    });
    root.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
    });
    var banner = root.querySelector('[data-i18n-tier-banner]');
    if (banner) {
      var noticeKey = state.meta.tier_notice_key;
      var show = state.code !== FALLBACK;
      banner.hidden = !show;
      if (show) banner.textContent = t(noticeKey) + ' — ' + t('content_not_translated_notice');
    }
  }
  function load(code) {
    var jobs = [fetchJSON(state.base + 'ui-' + FALLBACK + '.json')];
    if (code !== FALLBACK) jobs.push(fetchJSON(state.base + 'ui-' + code + '.json'));
    return Promise.all(jobs).then(function (packs) {
      state.fallbackStrings = packs[0].strings;
      var pack = packs[packs.length - 1];
      state.code = code; state.meta = pack._meta; state.strings = pack.strings;
      return state;
    }).catch(function () {
      /* فشل تحميل حزمة لا يكسر العربية: نبقى على لغة المصدر */
      if (code !== FALLBACK) return load(FALLBACK);
      throw new Error('ui-ar.json failed to load');
    });
  }
  function init(opts) {
    state.base = (opts && opts.base) || './';
    return fetchJSON(state.base + 'languages-registry.json').then(function (reg) {
      state.registry = reg;
      return load(savedChoice() || matchDeviceLanguage());
    }).then(function () { applyToDOM(); return state; });
  }
  function setLanguage(code) { /* null = تلقائي */
    try {
      if (code) localStorage.setItem(STORAGE_KEY, JSON.stringify(code));
      else localStorage.removeItem(STORAGE_KEY);
    } catch (e) {}
    return load(code || matchDeviceLanguage()).then(function () { applyToDOM(); return state; });
  }
  global.BW_I18N = { init: init, setLanguage: setLanguage, t: t, tp: tp, applyToDOM: applyToDOM,
    state: state, availableCodes: availableCodes, matchDeviceLanguage: matchDeviceLanguage, fmtNumber: fmtNumber };
})(typeof window !== 'undefined' ? window : globalThis);
