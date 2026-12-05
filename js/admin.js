/* Админ-панель: пользователи, когда зарегистрировались и заходили. Данные отдаёт функция Supabase admin-users только админу. */
(function () {
  'use strict';
  const root = document.getElementById('adminRoot');
  const esc = Site.esc;
  let users = [], q = '', sort = 'last', tab = 'contest', period = null, actReady = true;
  const dayStr = d => d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Almaty' });
  let from = dayStr(new Date(Date.now() - 29 * 864e5)), to = dayStr(new Date());

  function msg(html) { root.innerHTML = '<div class="gate box">' + html + '</div>'; }

  function ago(iso) {
    if (!iso) return '—';
    const s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 60) return 'только что';
    if (s < 3600) return Math.floor(s / 60) + ' мин назад';
    if (s < 86400) return Math.floor(s / 3600) + ' ч назад';
    if (s < 86400 * 7) return Math.floor(s / 86400) + ' дн назад';
    return new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function full(iso) { return iso ? new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'никогда'; }

  async function load() {
    await Auth.ready;
    if (Auth.mode !== 'supabase') { msg('<h2>Админ-панель</h2><p>Работает только с подключённым Supabase.</p>'); return; }
    const u = Auth.user || await Site.requireAuth('Войдите в аккаунт администратора.');
    if (!u) { msg('<h2>Нужно войти</h2><p>Админ-панель доступна только администратору.</p><button class="btn primary" data-auth="login">Войти</button>'); return; }
    root.innerHTML = '<div class="empty-state">Загрузка…</div>';
    let res, j = {};
    try {
      res = await fetch(Auth.supabaseUrl + '/functions/v1/admin-users', {
        method: 'POST',
        headers: { 'content-type': 'application/json', apikey: Auth.anonKey, authorization: 'Bearer ' + (await Auth.accessToken()) },
        body: JSON.stringify({ from, to })
      });
      j = await res.json().catch(() => ({}));
    } catch (e) { msg('<h2>Нет связи с сервером</h2><p>Проверьте интернет и обновите страницу.</p>'); return; }
    if (res.status === 404) { msg('<h2>Функция ещё не создана</h2><p>Создайте в Supabase функцию <code>admin-users</code> — инструкция в README.</p>'); return; }
    if (res.status === 403) {
      try { localStorage.removeItem('sl.isAdmin'); } catch (e) { /* ignore */ }
      msg('<h2>Нет доступа</h2><p>Эта страница только для администратора.</p>' +
        (j.your_id ? '<p style="font-size:14px">Если администратор — вы, добавьте в Supabase (Edge Functions → Secrets) секрет <code>ADMIN_USER_IDS</code> со значением:</p><p><code id="myId" style="font-size:15px;padding:6px 10px;display:inline-block">' + esc(j.your_id) + '</code></p><button class="btn ghost sm" id="copyId">Скопировать ID</button>' : ''));
      const c = document.getElementById('copyId');
      if (c) c.onclick = () => navigator.clipboard.writeText(j.your_id).then(() => Site.toast('ID скопирован'));
      return;
    }
    if (!res.ok || !j.users) {
      const raw = String(j.error || j.message || j.msg || '');
      const hint = /jwt/i.test(raw) ? 'У функции admin-users включена проверка JWT — выключите <b>Verify JWT</b> в её настройках (вкладка Settings).'
        : res.status === 401 ? 'Сервер не узнал ваш вход. Выйдите из аккаунта и войдите снова.'
        : res.status >= 500 ? 'Ошибка внутри функции admin-users. Проверьте, что вставлен весь код и нажата Deploy.' : '';
      msg('<h2>Ошибка</h2>' + (hint ? '<p>' + hint + '</p>' : '') + '<p style="font-size:13px;color:var(--mute)">Код ' + res.status + (raw ? ': ' + esc(raw.slice(0, 200)) : '') + '</p>');
      return;
    }
    try { localStorage.setItem('sl.isAdmin', u.id); } catch (e) { /* ignore */ }
    users = j.users; period = j.period || null; actReady = j.activityReady !== false;
    render(j.generated_at);
  }

  function render(at) {
    const day = 864e5, now = Date.now();
    const total = users.length;
    const week = users.filter(x => now - new Date(x.created_at) < 7 * day).length;
    const today = users.filter(x => x.last_sign_in_at && now - new Date(x.last_sign_in_at) < day).length;
    const tg = users.filter(x => x.provider === 'telegram').length;
    const prompts = users.reduce((a, x) => a + x.prompts, 0);
    root.innerHTML =
      '<div class="page-head"><p class="kicker">Только для вас</p><h1>Админ-панель</h1><p>Кто зарегистрировался и когда заходил. Обновлено ' + esc(full(at)) + '.</p></div>' +
      '<div class="adm-stats">' +
        stat(total, 'всего пользователей') + stat(week, 'новых за 7 дней') + stat(today, 'заходили за сутки') +
        stat(tg + ' / ' + (total - tg), 'Telegram / почта') + stat(prompts, 'сохранено промптов') +
      '</div>' +
      '<div class="tabs2 adm-tabs"><button data-tab="contest"' + (tab === 'contest' ? ' class="on"' : '') + '>Розыгрыш</button><button data-tab="users"' + (tab === 'users' ? ' class="on"' : '') + '>Пользователи</button></div>' +
      '<div id="tabContest"' + (tab === 'contest' ? '' : ' hidden') + '>' + contestHtml() + '</div>' +
      '<div id="tabUsers"' + (tab === 'users' ? '' : ' hidden') + '>' +
      '<div class="adm-bar"><label class="field adm-search"><span class="sr">Поиск</span><input id="admQ" type="search" placeholder="Поиск по имени или логину" value="' + esc(q) + '"></label>' +
      '<label class="field"><span class="sr">Сортировка</span><select id="admSort">' +
        opt('last', 'Последний вход') + opt('new', 'Новые сначала') + opt('prompts', 'Больше промптов') + opt('name', 'По имени') +
      '</select></label><button class="btn ghost sm" id="admReload">Обновить</button></div>' +
      '<div class="adm-table-wrap"><table class="adm-table"><thead><tr><th>Пользователь</th><th>Вход через</th><th>Зарегистрирован</th><th>Последний вход</th><th>Промпты</th></tr></thead><tbody id="admBody"></tbody></table></div></div>';
    root.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; render(at); }));
    const fi = root.querySelector('#cFrom'), ti = root.querySelector('#cTo');
    if (fi) { fi.addEventListener('change', () => { from = fi.value; load(); }); ti.addEventListener('change', () => { to = ti.value; load(); }); }
    root.querySelectorAll('[data-range]').forEach(b => b.addEventListener('click', () => {
      const n = +b.dataset.range; to = dayStr(new Date()); from = dayStr(new Date(Date.now() - (n - 1) * 864e5)); load();
    }));
    root.querySelector('#admQ').addEventListener('input', e => { q = e.target.value; rows(); });
    root.querySelector('#admSort').addEventListener('change', e => { sort = e.target.value; rows(); });
    root.querySelector('#admReload').addEventListener('click', load);
    rows();
  }
  function contestHtml() {
    if (!actReady) return '<div class="box adm-note"><b>Таблица активности ещё не создана.</b> Выполните в Supabase → SQL Editor последний блок из <code>supabase.sql</code> («Активность пользователей»). После этого сайт начнёт считать очки.</div>';
    const list = users.filter(x => x.activity && x.activity.score > 0).sort((a, b) => b.activity.score - a.activity.score || b.activity.days - a.activity.days || String(b.activity.last).localeCompare(String(a.activity.last)));
    const medal = i => i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : String(i + 1);
    return '<div class="adm-bar"><label class="field">С<input type="date" id="cFrom" value="' + esc(from) + '" max="' + esc(to) + '"></label>' +
      '<label class="field">По<input type="date" id="cTo" value="' + esc(to) + '" min="' + esc(from) + '"></label>' +
      '<span class="adm-ranges"><button class="btn ghost sm" data-range="7">7 дней</button><button class="btn ghost sm" data-range="30">30 дней</button></span></div>' +
      '<p class="adm-rule">Очки: <b>+10</b> за каждый активный день (вход на сайт), <b>+5</b> за собранный промпт (до 5 в день), <b>+2</b> за сохранённый в кабинет (до 3 в день). Повторные заходы и перезагрузки не добавляют очков.</p>' +
      (list.length ? '<div class="adm-table-wrap"><table class="adm-table"><thead><tr><th>Место</th><th>Участник</th><th>Очки</th><th>Активных дней</th><th>Промптов</th><th>Сохранено</th><th>Последняя активность</th></tr></thead><tbody>' +
        list.map((x, i) => '<tr class="' + (i < 3 ? 'adm-top' : '') + '"><td class="adm-rank">' + medal(i) + '</td><td>' + userCell(x) + '</td><td><b class="adm-score">' + x.activity.score + '</b></td><td>' + x.activity.days + '</td><td>' + x.activity.done + '</td><td>' + x.activity.saves + '</td><td title="' + esc(full(x.activity.last)) + '">' + esc(ago(x.activity.last)) + '</td></tr>').join('') +
        '</tbody></table></div>' : '<div class="empty-state">За этот период ещё нет активности. Очки начнут копиться, когда пользователи будут заходить и собирать промпты.</div>');
  }
  function userCell(x) {
    return '<span class="adm-user">' + (x.avatar ? '<img src="' + esc(x.avatar) + '" alt="" referrerpolicy="no-referrer">' : '<span class="adm-ini">' + esc(Site.initials(x.name)) + '</span>') +
      '<span><b>' + esc(x.name) + '</b><small>' + esc(x.login || '') + '</small></span></span>';
  }
  function stat(v, l) { return '<div class="adm-stat"><b>' + esc(String(v)) + '</b><span>' + esc(l) + '</span></div>'; }
  function opt(v, l) { return '<option value="' + v + '"' + (sort === v ? ' selected' : '') + '>' + l + '</option>'; }

  function rows() {
    const s = q.trim().toLowerCase();
    const list = users.filter(x => !s || (x.name + ' ' + (x.login || '')).toLowerCase().includes(s));
    const t = x => x ? new Date(x).getTime() : 0;
    list.sort((a, b) => sort === 'new' ? t(b.created_at) - t(a.created_at) : sort === 'prompts' ? b.prompts - a.prompts : sort === 'name' ? a.name.localeCompare(b.name, 'ru') : t(b.last_sign_in_at) - t(a.last_sign_in_at));
    const body = root.querySelector('#admBody');
    if (!list.length) { body.innerHTML = '<tr><td colspan="5" class="adm-empty">Никого не найдено</td></tr>'; return; }
    body.innerHTML = list.map(x =>
      '<tr><td><span class="adm-user">' +
        (x.avatar ? '<img src="' + esc(x.avatar) + '" alt="" referrerpolicy="no-referrer">' : '<span class="adm-ini">' + esc(Site.initials(x.name)) + '</span>') +
        '<span><b>' + esc(x.name) + '</b><small>' + esc(x.login || '') + (x.provider === 'email' && !x.confirmed ? ' · почта не подтверждена' : '') + '</small></span></span></td>' +
      '<td><span class="adm-pill ' + x.provider + '">' + (x.provider === 'telegram' ? 'Telegram' : 'Почта') + '</span></td>' +
      '<td title="' + esc(full(x.created_at)) + '">' + esc(ago(x.created_at)) + '</td>' +
      '<td title="' + esc(full(x.last_sign_in_at)) + '">' + esc(ago(x.last_sign_in_at)) + '</td>' +
      '<td>' + x.prompts + '</td></tr>').join('');
  }

  load();
  Auth.onChange(() => { if (!users.length) load(); });
})();
