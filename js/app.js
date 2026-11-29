(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const META_FIELDS = ['topic', 'workType', 'subject', 'institution', 'student', 'group', 'teacher', 'city', 'year'];
  const STORE = 'slider.v1';
  const state = { theme: 'academic', layout: null, deck: null };

  /* ---------- хранение черновика ---------- */
  function save() {
    try {
      const d = { theme: state.theme, source: $('source').value, extra: $('extra').value, level: $('level').value, slides: $('slidesCount').value,
        toc: $('optToc').checked, end: $('optEnd').checked, numbers: $('optNumbers').checked,
        provider: $('provider').value, model: $('model').value, apiUrl: $('apiUrl').value };
      META_FIELDS.forEach(f => { d[f] = $(f).value; });
      localStorage.setItem(STORE, JSON.stringify(d));
      if ($('apiKey').value) localStorage.setItem(STORE + '.key.' + $('provider').value, $('apiKey').value);
    } catch (e) { /* приватный режим — ничего страшного */ }
  }
  function load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { d = null; }
    $('year').value = new Date().getFullYear();
    if (!d) return;
    META_FIELDS.forEach(f => { if (d[f] !== undefined) $(f).value = d[f]; });
    ['source', 'extra', 'level'].forEach(f => { if (d[f] !== undefined) $(f).value = d[f]; });
    if (d.slides) $('slidesCount').value = d.slides;
    ['toc', 'end', 'numbers'].forEach(k => { if (d[k] !== undefined) $('opt' + k[0].toUpperCase() + k.slice(1)).checked = d[k]; });
    if (d.theme) state.theme = d.theme;
    if (d.provider) $('provider').value = d.provider;
    onProvider(d.model, d.apiUrl);
  }

  /* ---------- темы ---------- */
  function renderThemes() {
    $('themes').innerHTML = DeckThemes.map(t =>
      '<button type="button" role="radio" class="theme" data-id="' + t.id + '" aria-checked="' + (t.id === state.theme) + '">' +
      '<span class="sw" style="background:#' + t.bg + '"><i style="background:#' + t.accent + '"></i><b style="background:#' + t.accent2 + '"></b>' +
      '<em style="color:#' + t.text + ';font-family:' + DeckLayout.fontStack(t.titleFont) + '">Аа</em></span>' + t.name + '</button>').join('');
  }
  $('themes').addEventListener('click', e => {
    const b = e.target.closest('.theme'); if (!b) return;
    state.theme = b.dataset.id;
    document.querySelectorAll('.theme').forEach(x => x.setAttribute('aria-checked', String(x === b)));
    update();
  });

  /* ---------- сборка и предпросмотр ---------- */
  function meta() { const m = {}; META_FIELDS.forEach(f => { m[f] = $(f).value.trim(); }); return m; }
  function opts() { return { theme: state.theme, toc: $('optToc').checked, end: $('optEnd').checked, numbers: $('optNumbers').checked }; }

  const KIND = { bullets: 'Список', text: 'Текст', columns: 'Колонки', stats: 'Цифры', quote: 'Цитата', timeline: 'Этапы', table: 'Таблица', sources: 'Источники', section: 'Раздел', end: 'Финал' };

  function update() {
    const src = $('source').value;
    const m = meta();
    const deck = DeckParser.parse(src);
    if (!deck.title && m.topic) deck.title = m.topic;
    if (!m.topic && deck.title) m.topic = deck.title;
    state.deck = deck;
    const has = src.trim() || m.topic;
    $('empty').hidden = !!has;
    if (!has) { $('slides').innerHTML = ''; $('summary').textContent = 'Слайды появятся здесь'; $('warn').hidden = true; state.layout = null; save(); return; }

    const layout = DeckLayout.build(deck, m, opts());
    state.layout = layout;
    state.meta = m;
    let overflow = 0;
    $('slides').innerHTML = layout.slides.map((s, i) => {
      const over = s.els.some(el => el.overflow);
      if (over) overflow++;
      const kind = i === 0 ? 'Титульный' : s.src && s.src.type ? KIND[s.src.type] : (s.title === 'Содержание' ? 'Содержание' : 'Финал');
      return '<figure class="card" data-i="' + i + '">' +
        '<div class="frame"><div class="scale">' + DeckRender.slideHtml(s) + '</div></div>' +
        '<figcaption><span class="n">' + (i + 1) + '</span><span class="k">' + kind + '</span>' +
        (over ? '<span class="over">не всё помещается — сократите текст</span>' : '') +
        (s.notes ? '<details class="notes"><summary>Текст выступления</summary><p>' + esc(s.notes) + '</p></details>' : '') +
        '</figcaption></figure>';
    }).join('');
    fitScale();
    const notes = layout.slides.filter(s => s.notes).length;
    $('summary').textContent = layout.slides.length + ' ' + plural(layout.slides.length, 'слайд', 'слайда', 'слайдов') +
      (notes ? ' · текст выступления к ' + notes : '');
    $('warn').hidden = !overflow;
    if (overflow) $('warn').textContent = overflow + ' ' + plural(overflow, 'слайд перегружен', 'слайда перегружены', 'слайдов перегружены');
    save();
  }

  function fitScale() {
    document.querySelectorAll('.frame').forEach(f => {
      const k = f.clientWidth / 1280;
      f.style.height = (720 * k) + 'px';
      f.firstChild.style.transform = 'scale(' + k + ')';
    });
  }
  window.addEventListener('resize', fitScale);

  function esc(s) { return String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }
  function plural(n, a, b, c) { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c; }

  let timer = 0;
  function schedule() { clearTimeout(timer); timer = setTimeout(update, 250); }
  document.querySelector('.panel').addEventListener('input', e => {
    if (e.target.id === 'apiKey' || e.target.id === 'model' || e.target.id === 'apiUrl') { save(); return; }
    schedule();
  });
  document.querySelector('.panel').addEventListener('change', e => { if (e.target.type === 'checkbox' || e.target.tagName === 'SELECT') schedule(); });

  // Клик по слайду — переход к его тексту в редакторе.
  $('slides').addEventListener('click', e => {
    if (e.target.closest('.notes')) return;
    const card = e.target.closest('.card'); if (!card || !state.layout) return;
    const s = state.layout.slides[+card.dataset.i];
    const line = s.src && s.src.line;
    if (line === undefined || line === null) return;
    const ta = $('source');
    const lines = ta.value.split('\n');
    let pos = 0; for (let i = 0; i < line; i++) pos += lines[i].length + 1;
    ta.closest('details').open = true;
    ta.focus();
    ta.setSelectionRange(pos, pos + (lines[line] || '').length);
    const lh = parseFloat(getComputedStyle(ta).lineHeight) || 20;
    ta.scrollTop = Math.max(0, line * lh - ta.clientHeight / 3);
    ta.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  /* ---------- вкладки ---------- */
  document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(x => { x.classList.toggle('on', x === t); x.setAttribute('aria-selected', String(x === t)); });
    document.querySelectorAll('.tabpane').forEach(p => { p.hidden = p.dataset.pane !== t.dataset.tab; });
  }));

  /* ---------- промпт ---------- */
  function promptText() {
    return DeckAI.buildPrompt({ topic: $('topic').value.trim(), subject: $('subject').value.trim(), slides: $('slidesCount').value, level: $('level').value, extra: $('extra').value.trim() });
  }
  $('btnCopyPrompt').addEventListener('click', async () => {
    if (!$('topic').value.trim()) { toast('Сначала укажите тему презентации'); $('topic').focus(); return; }
    const p = promptText();
    try { await navigator.clipboard.writeText(p); toast('Запрос скопирован — вставьте его в чат-бот'); }
    catch (e) { $('promptView').hidden = false; $('promptView').textContent = p; selectText($('promptView')); toast('Скопируйте запрос вручную (Ctrl+C)'); }
  });
  $('btnShowPrompt').addEventListener('click', () => {
    const v = $('promptView'); v.hidden = !v.hidden; if (!v.hidden) v.textContent = promptText();
  });
  function selectText(el) { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }

  /* ---------- API ---------- */
  $('provider').innerHTML = Object.keys(DeckAI.PROVIDERS).map(k => '<option value="' + k + '">' + DeckAI.PROVIDERS[k].name + '</option>').join('');
  function onProvider(model, url) {
    const k = $('provider').value, p = DeckAI.PROVIDERS[k];
    $('model').value = model !== undefined && model !== '' ? model : p.model;
    $('urlWrap').hidden = k !== 'custom';
    $('apiUrl').value = url || '';
    let key = ''; try { key = localStorage.getItem(STORE + '.key.' + k) || ''; } catch (e) { /* ignore */ }
    $('apiKey').value = key;
  }
  $('provider').addEventListener('change', () => { onProvider(); save(); });

  let abort = null;
  $('btnGenerate').addEventListener('click', async () => {
    if (!$('topic').value.trim()) { toast('Сначала укажите тему презентации'); $('topic').focus(); return; }
    const ta = $('source');
    if (ta.value.trim() && !confirm('Заменить текущий текст презентации новым?')) return;
    abort = new AbortController();
    $('btnGenerate').disabled = true; $('btnStop').hidden = false;
    $('aiStatus').textContent = 'Генерирую…';
    try {
      await DeckAI.generate({ provider: $('provider').value, key: $('apiKey').value.trim(), model: $('model').value.trim(), url: $('apiUrl').value.trim() },
        promptText(), text => { ta.value = text; schedule(); $('aiStatus').textContent = 'Пишу… ' + text.length + ' симв.'; }, abort.signal);
      $('aiStatus').textContent = 'Готово. Проверьте факты и источники.';
    } catch (e) {
      $('aiStatus').textContent = e.name === 'AbortError' ? 'Остановлено.' :
        'Ошибка: ' + (e.message === 'Failed to fetch' ? 'сервис недоступен из браузера (CORS/сеть). Используйте вкладку «Через чат-бот».' : e.message);
    } finally {
      $('btnGenerate').disabled = false; $('btnStop').hidden = true; abort = null; update();
    }
  });
  $('btnStop').addEventListener('click', () => { if (abort) abort.abort(); });

  /* ---------- пример ---------- */
  function example() {
    const ta = $('source');
    if (ta.value.trim() && !confirm('Заменить текущий текст примером?')) return;
    const ex = window.DeckExample;
    Object.keys(ex.meta).forEach(k => { $(k).value = ex.meta[k]; });
    ta.value = ex.text;
    update();
    if (window.innerWidth < 980) document.querySelector('.preview').scrollIntoView({ behavior: 'smooth' });
  }
  $('btnExample').addEventListener('click', example);
  $('btnExample2').addEventListener('click', example);

  /* ---------- экспорт ---------- */
  function fileName(ext) {
    const base = (state.deck && state.deck.title) || $('topic').value || 'Презентация';
    return base.replace(/[\\/:*?"<>|«»]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) + '.' + ext;
  }
  $('btnPptx').addEventListener('click', () => {
    update();
    if (!state.layout) { toast('Сначала добавьте тему или текст презентации'); return; }
    try {
      const bytes = DeckPptx.build(state.layout, state.meta);
      const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = fileName('pptx');
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast('Файл скачан. Откройте его в PowerPoint, Google Slides или Keynote');
    } catch (e) { console.error(e); toast('Не удалось собрать файл: ' + e.message); }
  });
  $('btnPrint').addEventListener('click', () => {
    update();
    if (!state.layout) { toast('Сначала добавьте тему или текст презентации'); return; }
    $('printRoot').innerHTML = state.layout.slides.map(DeckRender.slideHtml).join('');
    const prev = document.title; document.title = fileName('pdf').replace(/\.pdf$/, '');
    window.print();
    document.title = prev;
  });

  function toast(msg) { Site.toast(msg); }

  /* ---------- аккаунт: сохранение и открытие ---------- */
  function snapshot() {
    const m = meta();
    return { meta: m, source: $('source').value, theme: state.theme, extra: $('extra').value, level: $('level').value, slides: $('slidesCount').value,
      toc: $('optToc').checked, end: $('optEnd').checked, numbers: $('optNumbers').checked };
  }
  function applySnapshot(d) {
    META_FIELDS.forEach(f => { if (d.meta && d.meta[f] !== undefined) $(f).value = d.meta[f]; });
    $('source').value = d.source || '';
    ['extra', 'level'].forEach(f => { if (d[f] !== undefined) $(f).value = d[f]; });
    if (d.slides) $('slidesCount').value = d.slides;
    ['toc', 'end', 'numbers'].forEach(k => { if (d[k] !== undefined) $('opt' + k[0].toUpperCase() + k.slice(1)).checked = d[k]; });
    if (d.theme) state.theme = d.theme;
    renderThemes();
    update();
  }
  function setSaved(t) { $('savedState').textContent = t || ''; }
  function currentId() { try { return sessionStorage.getItem('sl.presId') || ''; } catch (e) { return ''; } }
  function setCurrentId(id) { try { if (id) sessionStorage.setItem('sl.presId', id); else sessionStorage.removeItem('sl.presId'); } catch (e) { /* ignore */ } }

  $('btnSave').addEventListener('click', async () => {
    const u = await Site.requireAuth('Войдите, чтобы сохранить презентацию в кабинет.');
    if (!u) return;
    const d = snapshot();
    const title = (state.deck && state.deck.title) || d.meta.topic || 'Презентация без названия';
    $('btnSave').disabled = true;
    try {
      const rec = await Store.save({ id: currentId() || undefined, kind: 'presentation', title, data: d });
      setCurrentId(rec.id);
      setSaved('Сохранено в кабинете · ' + new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }));
      toast('Презентация сохранена в кабинете');
    } catch (e) { toast('Не удалось сохранить: ' + e.message); }
    $('btnSave').disabled = false;
  });
  $('btnNew').addEventListener('click', () => {
    if ($('source').value.trim() && !confirm('Начать новую презентацию? Несохранённый текст пропадёт.')) return;
    ['topic', 'subject', 'source', 'extra'].forEach(f => { $(f).value = ''; });
    setCurrentId(''); setSaved('');
    update();
    $('topic').focus();
  });

  load();
  renderThemes();
  update();

  // Открыть сохранённую (?id=…) или принять данные из конструктора промптов.
  (async () => {
    const id = new URLSearchParams(location.search).get('id');
    if (id) {
      await Auth.ready;
      const u = Auth.user || await Site.requireAuth('Войдите, чтобы открыть сохранённую презентацию.');
      if (!u) return;
      try {
        const rec = await Store.get(id);
        if (!rec) { toast('Презентация не найдена'); return; }
        applySnapshot(rec.data); setCurrentId(rec.id); setSaved('Открыто из кабинета');
        history.replaceState(null, '', location.pathname);
      } catch (e) { toast('Ошибка: ' + e.message); }
      return;
    }
    let h = null;
    try { h = JSON.parse(localStorage.getItem('sl.handoff') || 'null'); localStorage.removeItem('sl.handoff'); } catch (e) { h = null; }
    if (h) {
      Object.keys(h.meta || {}).forEach(k => { if ($(k) && h.meta[k]) $(k).value = h.meta[k]; });
      if (h.slides) $('slidesCount').value = h.slides;
      if (h.level) $('level').value = h.level;
      if (h.extra) $('extra').value = h.extra;
      setCurrentId('');
      update();
      toast('Данные из анкеты перенесены. Вставьте ответ нейросети в поле «Текст презентации»');
    }
  })();
})();
