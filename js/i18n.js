/* Перевод интерфейса: русский (исходный), English, қазақша.
 * Тексты страницы переводятся при загрузке (до анимаций), новые — на лету (MutationObserver).
 * Промпты для нейросети не переводятся (контейнер .prompt-out). Смена языка — перезагрузка страницы. */
(function (global) {
  'use strict';
  const LANGS = { ru: 'Рус', en: 'Eng', kz: 'Қаз' };
  const HTML_LANG = { ru: 'ru', en: 'en', kz: 'kk' };
  const LOCALE = { ru: 'ru-RU', en: 'en-GB', kz: 'kk-KZ' };

  function detect() {
    try { const s = localStorage.getItem('sl.lang'); if (LANGS[s]) return s; } catch (e) { /* ignore */ }
    const list = (navigator.languages || [navigator.language || 'ru']).map(x => String(x).toLowerCase());
    for (const l of list) {
      if (l.startsWith('kk')) return 'kz';
      if (l.startsWith('ru')) return 'ru';
      if (l.startsWith('en')) return 'en';
    }
    return 'ru';
  }
  const lang = detect();
  const norm = s => String(s).replace(/\s+/g, ' ').trim();
  const map = new Map();
  (global.I18N_DICT || []).forEach(r => { const v = lang === 'en' ? r[1] : r[2]; if (v) map.set(norm(r[0]), v.trim()); });

  const pl = (n, f) => { n = Math.abs(+n); const a = n % 10, b = n % 100; return f[a === 1 && b !== 11 ? 0 : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 1 : 2]; };
  const en = (n, one, many) => (+n === 1 ? one : many);
  const P = lang === 'en' ? [
    [/^· вопрос (\d+) из (\d+)$/, m => '· question ' + m[1] + ' of ' + m[2]],
    [/^(\d+) (страница|страницы|страниц)$/, m => m[1] + ' ' + en(m[1], 'page', 'pages')],
    [/^(\d+) (слайд|слайда|слайдов)$/, m => m[1] + ' ' + en(m[1], 'slide', 'slides')],
    [/^(\d+) (глава|главы|глав)$/, m => m[1] + ' ' + en(m[1], 'chapter', 'chapters')],
    [/^(\d+) (источник|источника|источников)$/, m => m[1] + ' ' + en(m[1], 'source', 'sources')],
    [/^Введите (?:целое )?число от (\d+) до (\d+)\.$/, m => 'Enter a whole number from ' + m[1] + ' to ' + m[2] + '.'],
    [/^Вы набрали (\d+) (?:очко|очка|очков)\. ?(.*)$/, m => 'You scored ' + m[1] + ' ' + en(m[1], 'point', 'points') + '. ' + (m[2] ? t(m[2]) : '')],
    [/^Рекорд: (\d+)\.$/, m => 'Best: ' + m[1] + '.'],
    [/^Так держать!$/, () => 'Keep it up!'],
    [/^Привет, (.+)!$/, m => 'Hi, ' + m[1] + '!'],
    [/^С нами с (.+)$/, m => 'Member since ' + m[1]],
    [/^Промпт · (.+)$/, m => 'Prompt · ' + m[1]],
    [/^Например, (\d+)$/, m => 'For example, ' + m[1]]
  ] : lang === 'kz' ? [
    [/^· вопрос (\d+) из (\d+)$/, m => '· ' + m[2] + ' сұрақтың ' + m[1] + '-сі'],
    [/^(\d+) (страница|страницы|страниц)$/, m => m[1] + ' бет'],
    [/^(\d+) (слайд|слайда|слайдов)$/, m => m[1] + ' слайд'],
    [/^(\d+) (глава|главы|глав)$/, m => m[1] + ' тарау'],
    [/^(\d+) (источник|источника|источников)$/, m => m[1] + ' дереккөз'],
    [/^Введите (?:целое )?число от (\d+) до (\d+)\.$/, m => m[1] + '-ден ' + m[2] + '-ге дейінгі бүтін сан енгізіңіз.'],
    [/^Вы набрали (\d+) (?:очко|очка|очков)\. ?(.*)$/, m => 'Сіз ' + m[1] + ' ұпай жинадыңыз. ' + (m[2] ? t(m[2]) : '')],
    [/^Рекорд: (\d+)\.$/, m => 'Рекорд: ' + m[1] + '.'],
    [/^Так держать!$/, () => 'Жарайсыз!'],
    [/^Привет, (.+)!$/, m => 'Сәлем, ' + m[1] + '!'],
    [/^С нами с (.+)$/, m => m[1] + ' бастап бізбен'],
    [/^Промпт · (.+)$/, m => 'Промпт · ' + m[1]],
    [/^Например, (\d+)$/, m => 'Мысалы, ' + m[1]]
  ] : [];

  function tr(s) {
    if (lang === 'ru') return null;
    const k = norm(s);
    if (!k || !/[А-Яа-яЁё]/.test(k)) return null;
    const v = map.get(k);
    if (v !== undefined) return v;
    for (const [re, fn] of P) { const m = k.match(re); if (m) return fn(m).trim(); }
    const i = k.indexOf(': ');
    if (i > 0) { const a = map.get(k.slice(0, i + 1)); if (a !== undefined) return a + ' ' + (tr(k.slice(i + 2)) || k.slice(i + 2)); }
    return null;
  }
  function t(s) { const r = tr(s); return r === null ? s : r; }

  // Что не переводим: промпт для нейросети и данные пользователя
  const SKIP = '.prompt-out, [data-no-i18n], script, style, textarea, .user-btn .nm, .menu .who, .item .tx b, .adm-table';
  const SKIP_ATTR = '.prompt-out, [data-no-i18n], .adm-table';
  function textNode(n) {
    const p = n.parentElement;
    if (!p || p.closest(SKIP)) return;
    const o = n.nodeValue;
    const r = tr(o);
    if (r === null) return;
    const lead = o.match(/^\s*/)[0], trail = o.match(/\s*$/)[0];
    const nv = lead + r + trail;
    if (nv !== o) n.nodeValue = nv;
  }
  const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
  function element(el) {
    if (el.closest && el.closest(SKIP_ATTR)) return;
    for (const a of ATTRS) { const v = el.getAttribute && el.getAttribute(a); if (v) { const r = tr(v); if (r !== null) el.setAttribute(a, r); } }
  }
  function walk(root) {
    if (lang === 'ru' || !root) return;
    if (root.nodeType === 3) { textNode(root); return; }
    if (root.nodeType !== 1) return;
    element(root);
    root.querySelectorAll('[placeholder],[aria-label],[title],img[alt]').forEach(element);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n; while ((n = w.nextNode())) textNode(n);
  }

  document.documentElement.lang = HTML_LANG[lang];
  if (lang !== 'ru') {
    document.title = t(document.title);
    walk(document.body);
    new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'characterData') textNode(m.target);
        else if (m.type === 'attributes') element(m.target);
        else m.addedNodes.forEach(walk);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    const c = global.confirm.bind(global);
    global.confirm = msg => c(t(msg));
  }

  function set(l) {
    if (!LANGS[l] || l === lang) return;
    try { localStorage.setItem('sl.lang', l); } catch (e) { /* ignore */ }
    location.reload();
  }
  // Даты: у части браузеров нет казахских названий месяцев — форматируем сами
  const KZ_M = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];
  function date(v, time) {
    const d = new Date(v);
    if (isNaN(d)) return '';
    const hm = ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    if (lang === 'kz') return d.getFullYear() + ' ж. ' + d.getDate() + ' ' + KZ_M[d.getMonth()] + (time ? hm : '');
    const o = time ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'long', year: 'numeric' };
    return d.toLocaleString(LOCALE[lang], o);
  }
  global.I18N = { lang, t, set, LANGS, locale: LOCALE[lang], date };
})(window);
