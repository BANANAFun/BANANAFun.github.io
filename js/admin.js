/* Админ-панель: пользователи, когда зарегистрировались и заходили. Данные отдаёт функция Supabase admin-users только админу. */
(function () {
  'use strict';
  const root = document.getElementById('adminRoot');
  const esc = Site.esc;
  let users = [], q = '', sort = 'last';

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
        headers: { 'content-type': 'application/json', apikey: Auth.anonKey, authorization: 'Bearer ' + (await Auth.accessToken()) }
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
    if (!res.ok || !j.users) { msg('<h2>Ошибка</h2><p>' + esc(j.error || ('HTTP ' + res.status)) + '</p>'); return; }
    try { localStorage.setItem('sl.isAdmin', u.id); } catch (e) { /* ignore */ }
    users = j.users;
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
      '<div class="adm-bar"><label class="field adm-search"><span class="sr">Поиск</span><input id="admQ" type="search" placeholder="Поиск по имени или логину" value="' + esc(q) + '"></label>' +
      '<label class="field"><span class="sr">Сортировка</span><select id="admSort">' +
        opt('last', 'Последний вход') + opt('new', 'Новые сначала') + opt('prompts', 'Больше промптов') + opt('name', 'По имени') +
      '</select></label><button class="btn ghost sm" id="admReload">Обновить</button></div>' +
      '<div class="adm-table-wrap"><table class="adm-table"><thead><tr><th>Пользователь</th><th>Вход через</th><th>Зарегистрирован</th><th>Последний вход</th><th>Промпты</th></tr></thead><tbody id="admBody"></tbody></table></div>';
    root.querySelector('#admQ').addEventListener('input', e => { q = e.target.value; rows(); });
    root.querySelector('#admSort').addEventListener('change', e => { sort = e.target.value; rows(); });
    root.querySelector('#admReload').addEventListener('click', load);
    rows();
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
