/* Конструктор промптов: выбор типа работы → ветвящиеся вопросы → итоговый промпт. */
(function () {
  'use strict';
  const { KINDS, START, END } = window.WizardData;
  const root = document.getElementById('wizRoot');
  const esc = Site.esc;
  const DRAFT = 'sl.wizard.draft';
  let st = { kind: null, answers: {}, pos: 0, done: false, savedId: null };

  const BOTS = [['DeepSeek', 'https://chat.deepseek.com/'], ['GigaChat', 'https://giga.chat/'], ['Алиса', 'https://alice.yandex.ru/'], ['ChatGPT', 'https://chatgpt.com/'], ['Claude', 'https://claude.ai/']];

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
      return '<button class="type" data-kind="' + k + '"><span class="em">' + K.em + '</span><b>' + K.name + '</b><span>' + K.desc + '</span></button>';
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
    st = { kind, answers: {}, pos: 0, done: false, savedId: null };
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
    } else if (q.type === 'textarea') {
      body = '<div class="field q-input"><textarea id="qIn" placeholder="' + esc(q.placeholder || '') + '">' + esc(v) + '</textarea></div>';
    } else {
      body = '<div class="field q-input"><input id="qIn" ' + (q.type === 'number' ? 'type="number" inputmode="numeric" min="' + (q.min || 0) + '" max="' + (q.max || 9999) + '"' : 'type="text"') +
        ' value="' + esc(v) + '" placeholder="' + esc(q.placeholder || '') + '" autocomplete="off"></div>';
    }
    const pct = Math.round(st.pos / qs.length * 100);
    main.innerHTML =
      '<div class="wiz-top"><span><span class="kind">' + K.em + ' ' + K.name + '</span> · вопрос ' + (st.pos + 1) + ' из ' + qs.length + '</span><button class="link" id="chType">Сменить тип</button></div>' +
      '<div class="progress"><i style="width:' + pct + '%"></i></div>' +
      '<h2 class="q-title">' + esc(q.q) + '</h2>' + (q.hint ? '<p class="q-hint">' + esc(q.hint) + '</p>' : '<p class="q-hint">' + (q.type === 'multi' ? 'Можно выбрать несколько.' : q.required ? '' : 'Можно пропустить.') + '</p>') +
      body + '<div class="form-msg err" id="qErr" role="alert"></div>' +
      '<div class="wiz-nav"><button class="btn ghost" id="back"' + (st.pos === 0 ? ' disabled' : '') + '>← Назад</button>' +
      '<button class="btn primary" id="next">' + (st.pos === qs.length - 1 ? 'Готово' : 'Далее →') + '</button></div>';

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
        main.querySelectorAll('.opt').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        setTimeout(next, 160);
      }
    }));
    const inp = main.querySelector('#qIn');
    if (inp) {
      inp.addEventListener('input', () => { st.answers[q.id] = q.type === 'number' ? inp.value : inp.value; renderSide(questions()); });
      inp.addEventListener('keydown', e => { if (e.key === 'Enter' && (q.type !== 'textarea' || e.ctrlKey || e.metaKey)) { e.preventDefault(); next(); } });
      setTimeout(() => inp.focus(), 20);
    }
    main.querySelector('#back').addEventListener('click', () => { st.pos = Math.max(0, st.pos - 1); render(); });
    main.querySelector('#next').addEventListener('click', next);

    function next() {
      const val = value(q);
      const empty = val === '' || val === undefined || (Array.isArray(val) && !val.length && q.required);
      if (q.required && empty) { main.querySelector('#qErr').textContent = 'Ответьте на этот вопрос, чтобы продолжить.'; return; }
      if (q.type === 'number' && val !== '') {
        const n = +val;
        if (isNaN(n) || n < (q.min || 0) || n > (q.max || 1e9)) { main.querySelector('#qErr').textContent = 'Введите число от ' + q.min + ' до ' + q.max + '.'; return; }
      }
      if (q.def !== undefined && (st.answers[q.id] === undefined || st.answers[q.id] === '')) st.answers[q.id] = q.def;
      st.pos++;
      render();
    }
  }

  /* ---------- боковая панель: ответы и промпт ---------- */
  function label(q, v) {
    if (Array.isArray(v)) return v.length ? v.map(x => (q.options.find(o => o.v === x) || { l: x }).l).join(', ') : '—';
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
    const main = document.getElementById('wizMain');
    const isPres = st.kind === 'presentation';
    const slider = isPres && withDefaults().format === 'slider';
    main.innerHTML = '<div class="progress"><i style="width:100%"></i></div><div class="done-card"><div class="big">🎉</div><h2 class="q-title">Промпт готов!</h2>' +
      '<p class="q-hint">Скопируйте его и вставьте в любую нейросеть:</p>' +
      '<div class="cta" style="justify-content:center;margin-bottom:16px"><button class="btn primary lg" id="copy2">Скопировать промпт</button><button class="btn ghost lg" id="save2">Сохранить в кабинет</button></div>' +
      '<div class="bots" style="justify-content:center">' + BOTS.map(b => '<a class="btn ghost sm" href="' + b[1] + '" target="_blank" rel="noopener">' + b[0] + '</a>').join('') + '</div>' +
      (slider ? '<div class="box" style="margin-top:22px;text-align:left;background:var(--soft);border-color:transparent;box-shadow:none"><b>Следующий шаг:</b> получите ответ нейросети и вставьте его в генератор — он сразу превратится в презентацию .pptx.<div style="margin-top:12px"><button class="btn primary" id="toGen">Открыть генератор презентаций →</button></div></div>' : '') +
      '<p style="margin-top:22px"><button class="link" id="backQ">← Вернуться к вопросам</button></p></div>';
    main.querySelector('#copy2').addEventListener('click', copy);
    main.querySelector('#save2').addEventListener('click', save);
    main.querySelector('#backQ').addEventListener('click', () => { st.done = false; st.pos = Math.max(0, questions().length - 1); render(); });
    const tg = main.querySelector('#toGen');
    if (tg) tg.addEventListener('click', () => {
      const a = withDefaults();
      const lvl = { school: 'school', college: 'college', uni: 'uni', master: 'master' }[a.level] || 'uni';
      const workType = a.purpose === 'defense' ? { 'курсовой работы': 'Защита курсовой работы', 'выпускной квалификационной работы (диплома)': 'Защита дипломной работы', 'отчёта по практике': 'Защита практики', 'индивидуального проекта': 'Проект' }[a.defenseOf] : a.purpose === 'project' ? 'Проект' : 'Презентация';
      try { localStorage.setItem('sl.handoff', JSON.stringify({ meta: { topic: a.topic, subject: a.subject, workType }, slides: a.slides, level: lvl, extra: a.teacher || '' })); } catch (e) { /* ignore */ }
      location.href = 'presentation.html';
    });
  }

  /* ---------- действия ---------- */
  async function copy() {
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
      Site.toast('Промпт сохранён в кабинете');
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
