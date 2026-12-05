/* Конструктор промптов: выбор типа работы → ветвящиеся вопросы → итоговый промпт. */
(function () {
  'use strict';
  const { KINDS, START, END } = window.WizardData;
  const root = document.getElementById('wizRoot');
  const esc = Site.esc;
  const DRAFT = 'sl.wizard.draft';
  let st = { kind: null, answers: {}, pos: 0, done: false, savedId: null };

  const BOTS = [['Claude', 'https://claude.ai/', true], ['ChatGPT', 'https://chatgpt.com/', true], ['Gemini', 'https://gemini.google.com/'], ['DeepSeek', 'https://chat.deepseek.com/']];

  function questions() {
    if (!st.kind) return [];
    const K = KINDS[st.kind];
    const end = END.filter(q => !(K.skipEnd || []).includes(q.id));
    return START.concat(K.questions, end).filter(q => !q.when || q.when(st.answers));
  }
  function value(q) {
    const v = st.answers[q.id];
    if (v !== undefined && v !== '') return v;
    return q.def !== undefined ? q.def : (q.type === 'multi' ? [] : '');
  }
  function withDefaults() {
    const a = Object.assign({}, st.answers);
    questions().forEach(q => { if ((a[q.id] === undefined || a[q.id] === '') && q.def !== undefined) a[q.id] = q.def; });
    return a;
  }
  function prompt() { return st.kind ? KINDS[st.kind].build(withDefaults()) : ''; }
  function saveDraft() { try { localStorage.setItem(DRAFT, JSON.stringify(st)); } catch (e) { /* ignore */ } }

  /* ---------- выбор типа ---------- */
  function renderPick() {
    root.innerHTML = '<div class="wiz-pick">' + Object.keys(KINDS).map(k => {
      const K = KINDS[k];
      return '<button class="type" data-kind="' + k + '"><span class="em">' + K.icon + '</span><b>' + K.name + '</b><span>' + K.desc + '</span></button>';
    }).join('') + '</div>';
    let draft = null;
    try { draft = JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch (e) { draft = null; }
    if (draft && draft.kind && KINDS[draft.kind]) {
      const p = document.createElement('p');
      p.style.marginTop = '18px';
      p.innerHTML = 'У вас есть незаконченная анкета «' + KINDS[draft.kind].name + (draft.answers.topic ? ': ' + esc(draft.answers.topic) : '') + '». <button class="link" id="resume">Продолжить</button>';
      root.appendChild(p);
      p.querySelector('#resume').addEventListener('click', () => { st = draft; render(); });
    }
    root.querySelectorAll('[data-kind]').forEach(b => b.addEventListener('click', () => start(b.dataset.kind)));
  }
  function start(kind) {
    const keep = { topic: st.answers.topic, subject: st.answers.subject, level: st.answers.level };
    st = { kind, answers: {}, pos: 0, done: false, savedId: null, tracked: false };
    Object.keys(keep).forEach(k => { if (keep[k]) st.answers[k] = keep[k]; });
    history.replaceState(null, '', '?type=' + kind);
    render();
  }

  /* ---------- шаг анкеты ---------- */
  function render() {
    if (!st.kind) { renderPick(); return; }
    const qs = questions();
    if (st.pos >= qs.length) { st.pos = qs.length; st.done = true; }
    saveDraft();
    root.innerHTML = '<div class="wiz"><div class="box wiz-main" id="wizMain"></div><aside class="box prompt-box" id="wizSide"></aside></div>';
    if (st.done) renderDone(); else renderQuestion(qs[st.pos], qs);
    renderSide(qs);
  }

  function renderQuestion(q, qs) {
    const main = document.getElementById('wizMain');
    const K = KINDS[st.kind];
    const v = value(q);
    let body = '';
    if (q.type === 'single' || q.type === 'multi') {
      const multi = q.type === 'multi';
      body = '<div class="opts" role="group" aria-label="' + esc(q.q) + '">' + q.options.map(o => {
        const on = multi ? (v || []).includes(o.v) : v === o.v;
        return '<button type="button" class="opt' + (multi ? ' multi' : '') + '" data-v="' + esc(o.v) + '" aria-pressed="' + on + '"><span class="mk"></span><span><b>' + esc(o.l) + '</b>' + (o.d ? '<small>' + esc(o.d) + '</small>' : '') + '</span></button>';
      }).join('') + '</div>';
      if (q.custom) {
        const cv = typeof v === 'number' ? v : '';
        body += '<div class="custom-row"><label for="qCustom">' + esc(q.custom.label || 'Своё значение') + '</label>' +
          '<span class="custom-in"><input id="qCustom" class="input" type="number" inputmode="numeric" min="' + q.custom.min + '" max="' + q.custom.max + '" value="' + cv + '" placeholder="' + esc(q.custom.placeholder || '') + '">' +
          (q.custom.forms ? '<span>' + esc(q.custom.forms[2]) + '</span>' : '') + '</span></div>';
      }
    } else if (q.type === 'textarea') {
      body = '<div class="field q-input"><textarea id="qIn" placeholder="' + esc(q.placeholder || '') + '">' + esc(v) + '</textarea></div>';
    } else {
      body = '<div class="field q-input"><input id="qIn" ' + (q.type === 'number' ? 'type="number" inputmode="numeric" min="' + (q.min || 0) + '" max="' + (q.max || 9999) + '"' : 'type="text"') +
        ' value="' + esc(v) + '" placeholder="' + esc(q.placeholder || '') + '" autocomplete="off"></div>';
    }
    const pct = Math.round(st.pos / qs.length * 100);
    main.innerHTML =
      '<div class="wiz-top"><span><span class="kind">' + K.name + '</span> · вопрос ' + (st.pos + 1) + ' из ' + qs.length + '</span><button class="link" id="chType">Сменить тип</button></div>' +
      '<div class="progress"><i style="width:' + pct + '%"></i></div>' +
      '<h2 class="q-title">' + esc(q.q) + '</h2>' + (q.hint ? '<p class="q-hint">' + esc(q.hint) + '</p>' : '<p class="q-hint">' + (q.type === 'multi' ? 'Можно выбрать несколько.' : '') + '</p>') +
      body + '<div class="form-msg err" id="qErr" role="alert"></div>' +
      '<div class="wiz-nav"><button class="btn ghost" id="back"' + (st.pos === 0 ? ' disabled' : '') + '>← Назад</button>' +
      '<span class="nav-right">' + (q.id !== 'topic' ? '<button class="btn ghost" id="skip" title="Нейросеть решит сама">Пропустить</button>' : '') +
      '<button class="btn primary" id="next">' + (st.pos === qs.length - 1 ? 'Готово' : 'Далее →') + '</button></span></div>';

    main.querySelector('#chType').addEventListener('click', () => { st.kind = null; history.replaceState(null, '', location.pathname); render(); });
    main.querySelectorAll('.opt').forEach(b => b.addEventListener('click', () => {
      if (q.type === 'multi') {
        const arr = (value(q) || []).slice();
        const i = arr.indexOf(b.dataset.v);
        if (i >= 0) arr.splice(i, 1); else arr.push(b.dataset.v);
        st.answers[q.id] = arr;
        b.setAttribute('aria-pressed', String(i < 0));
        renderSide(questions());
      } else {
        st.answers[q.id] = b.dataset.v;
        const ci = main.querySelector('#qCustom'); if (ci) ci.value = '';
        main.querySelectorAll('.opt').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        setTimeout(next, 160);
      }
    }));
    const cin = main.querySelector('#qCustom');
    if (cin) {
      cin.addEventListener('input', () => {
        if (cin.value === '') { delete st.answers[q.id]; }
        else { st.answers[q.id] = Number(cin.value); main.querySelectorAll('.opt').forEach(x => x.setAttribute('aria-pressed', 'false')); }
        main.querySelector('#qErr').textContent = '';
        renderSide(questions());
      });
      cin.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); next(); } });
    }
    const inp = main.querySelector('#qIn');
    if (inp) {
      inp.addEventListener('input', () => { st.answers[q.id] = q.type === 'number' ? inp.value : inp.value; renderSide(questions()); });
      inp.addEventListener('keydown', e => { if (e.key === 'Enter' && (q.type !== 'textarea' || e.ctrlKey || e.metaKey)) { e.preventDefault(); next(); } });
      setTimeout(() => inp.focus(), 20);
    }
    main.querySelector('#back').addEventListener('click', () => { st.pos = Math.max(0, st.pos - 1); render(); });
    main.querySelector('#next').addEventListener('click', next);
    const sk = main.querySelector('#skip');
    if (sk) sk.addEventListener('click', () => {
      st.answers[q.id] = '';
      st.skipped = st.skipped || {};
      st.skipped[q.id] = true;
      st.pos++;
      render();
    });

    function next() {
      const val = value(q);
      const empty = val === '' || val === undefined || (Array.isArray(val) && !val.length && q.required);
      if (q.required && empty) { main.querySelector('#qErr').textContent = 'Ответьте на этот вопрос, чтобы продолжить.'; return; }
      if (q.custom && typeof val === 'number') {
        const c = q.custom;
        if (isNaN(val) || val < c.min || val > c.max || Math.floor(val) !== val) { main.querySelector('#qErr').textContent = 'Введите целое число от ' + c.min + ' до ' + c.max + '.'; return; }
      }
      if (q.type === 'number' && val !== '') {
        const n = +val;
        if (isNaN(n) || n < (q.min || 0) || n > (q.max || 1e9)) { main.querySelector('#qErr').textContent = 'Введите число от ' + q.min + ' до ' + q.max + '.'; return; }
      }
      if (q.def !== undefined && (st.answers[q.id] === undefined || st.answers[q.id] === '')) st.answers[q.id] = q.def;
      if (st.skipped) delete st.skipped[q.id];
      st.pos++;
      render();
    }
  }

  /* ---------- боковая панель: ответы и промпт ---------- */
  function label(q, v) {
    if (st.skipped && st.skipped[q.id]) return 'пропущено';
    if (Array.isArray(v)) return v.length ? v.map(x => (q.options.find(o => o.v === x) || { l: x }).l).join(', ') : '—';
    if (q.custom && typeof v === 'number') {
      const f = q.custom.forms, m10 = v % 10, m100 = v % 100;
      return v + (f ? ' ' + f[m10 === 1 && m100 !== 11 ? 0 : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? 1 : 2] : '');
    }
    if (q.options) { const o = q.options.find(x => x.v === v); return o ? o.l : (v || '—'); }
    const s = String(v || '—');
    return s.length > 60 ? s.slice(0, 60) + '…' : s;
  }
  function renderSide(qs) {
    const side = document.getElementById('wizSide');
    if (!side) return;
    const answered = qs.slice(0, st.done ? qs.length : st.pos);
    side.innerHTML = '<h3>Ваш промпт</h3><p class="muted">Собирается по мере ответов.</p>' +
      (answered.length ? '<ul class="answers">' + answered.map(q => '<li><span>' + esc(q.q) + '</span><b>' + esc(label(q, value(q))) + '</b><button class="link" data-edit="' + q.id + '">изм.</button></li>').join('') + '</ul>' : '') +
      '<pre class="prompt-out" id="promptOut">' + esc(prompt()) + '</pre>' +
      '<div class="prompt-actions"><button class="btn primary sm" id="copy">Скопировать</button><button class="btn ghost sm" id="save">Сохранить</button><button class="btn ghost sm" id="reset">Заново</button></div>';
    side.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => {
      st.pos = questions().findIndex(q => q.id === b.dataset.edit); st.done = false; render();
    }));
    side.querySelector('#copy').addEventListener('click', copy);
    side.querySelector('#save').addEventListener('click', save);
    side.querySelector('#reset').addEventListener('click', () => {
      if (!confirm('Начать анкету заново?')) return;
      try { localStorage.removeItem(DRAFT); } catch (e) { /* ignore */ }
      st = { kind: null, answers: {}, pos: 0, done: false, savedId: null }; history.replaceState(null, '', location.pathname); render();
    });
  }

  function renderDone() {
    if (!st.tracked) { st.tracked = true; Auth.track('prompt_done', { kind: st.kind }); }
    const main = document.getElementById('wizMain');
    main.innerHTML = '<div class="progress"><i style="width:100%"></i></div><div class="done-card"><div class="big">🎉</div><h2 class="q-title">Промпт готов!</h2>' +
      '<p class="q-hint">Скопируйте его, откройте нейросеть и вставьте промпт в окно чата.</p>' +
      '<div class="cta" style="justify-content:center;margin-bottom:20px"><button class="btn primary lg" id="copy2">Скопировать промпт</button><button class="btn ghost lg" id="save2">Сохранить в кабинет</button></div>' +
      '<p class="q-hint" style="margin-bottom:10px"><b>Рекомендуем:</b></p>' +
      '<div class="bots-rec">' + BOTS.filter(b => b[2]).map(b => '<a class="btn primary" href="' + b[1] + '" target="_blank" rel="noopener">Открыть ' + b[0] + ' ↗</a>').join('') + '</div>' +
      '<p class="q-hint" style="margin:14px 0 8px">Также подойдут:</p>' +
      '<div class="bots" style="justify-content:center">' + BOTS.filter(b => !b[2]).map(b => '<a class="btn ghost sm" href="' + b[1] + '" target="_blank" rel="noopener">' + b[0] + '</a>').join('') + '</div>' +
      fileTip() +
      '<div class="box tip"><b>Совет:</b> проверьте факты по ссылкам на Википедию, которые даст нейросеть. Если ответ оборвался — напишите «продолжи».</div>' +
      '<p style="margin-top:18px"><button class="link" id="backQ">← Вернуться к вопросам</button></p></div>';
    main.querySelector('#copy2').addEventListener('click', copy);
    main.querySelector('#save2').addEventListener('click', save);
    main.querySelector('#backQ').addEventListener('click', () => { st.done = false; st.pos = Math.max(0, questions().length - 1); render(); });
  }

  function fileTip() {
    const out = withDefaults().output;
    if (out !== 'pptx' && out !== 'docx') return '';
    const ext = out === 'pptx' ? '.pptx' : '.docx';
    const what = out === 'pptx' ? 'презентацию' : 'документ Word';
    return '<div class="box tip file-tip"><b>Как получить готовый файл ' + ext + '</b><ol>' +
      '<li><b>Claude:</b> в настройках включите создание файлов — <i>Settings → Capabilities</i> (Настройки → Возможности). Затем вставьте промпт — Claude создаст ' + what + ' и даст кнопку «Скачать».</li>' +
      '<li><b>ChatGPT:</b> просто вставьте промпт — он создаст файл и даст ссылку на скачивание.</li>' +
      '<li>Если пришёл текст вместо файла, напишите: <i>«Сделай из этого файл ' + ext + ' для скачивания»</i>.</li>' +
      '</ol><span>DeepSeek и Gemini файлы обычно не создают — в них получится только текст.</span></div>';
  }

  /* ---------- действия ---------- */
  async function copy() {
    Auth.track('prompt_copy', { kind: st.kind });
    const p = prompt();
    try { await navigator.clipboard.writeText(p); Site.toast('Промпт скопирован'); }
    catch (e) {
      const out = document.getElementById('promptOut');
      const r = document.createRange(); r.selectNodeContents(out); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      Site.toast('Нажмите Ctrl+C, чтобы скопировать');
    }
  }
  async function save() {
    const u = await Site.requireAuth('Войдите, чтобы сохранить промпт в кабинет.');
    if (!u) return;
    const K = KINDS[st.kind];
    try {
      const rec = await Store.save({ id: st.savedId || undefined, kind: 'prompt', title: K.name + ': ' + (st.answers.topic || 'без темы'), data: { kind: st.kind, answers: st.answers, prompt: prompt() } });
      st.savedId = rec.id; saveDraft();
      Auth.track('prompt_save', { kind: st.kind }); Site.toast('Промпт сохранён в кабинете');
    } catch (e) { Site.toast('Не удалось сохранить: ' + e.message); }
  }

  /* ---------- старт ---------- */
  (async () => {
    const params = new URLSearchParams(location.search);
    const id = params.get('id');
    if (id) {
      await Auth.ready;
      const u = Auth.user || await Site.requireAuth('Войдите, чтобы открыть сохранённый промпт.');
      if (u) {
        try {
          const rec = await Store.get(id);
          if (rec && rec.data && KINDS[rec.data.kind]) {
            st = { kind: rec.data.kind, answers: rec.data.answers || {}, pos: 0, done: true, savedId: rec.id };
            history.replaceState(null, '', '?type=' + st.kind);
            render(); return;
          }
          Site.toast('Промпт не найден');
        } catch (e) { Site.toast('Ошибка: ' + e.message); }
      }
    }
    const t = params.get('type');
    if (t && KINDS[t]) {
      let draft = null;
      try { draft = JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch (e) { draft = null; }
      if (draft && draft.kind === t && !draft.done) st = draft; else start(t);
    }
    render();
  })();
})();
