/* Личный кабинет: профиль, смена пароля, сохранённые промпты и презентации. */
(function () {
  'use strict';
  const root = document.getElementById('accRoot');
  const esc = Site.esc;

  function gate() {
    root.innerHTML = '<div class="gate box"><div class="big">🔐</div><h2>Войдите в аккаунт</h2>' +
      '<p>В кабинете хранятся ваши промпты — их можно открыть и скопировать с любого устройства.</p>' +
      '<div class="cta" style="justify-content:center"><button class="btn primary lg" data-auth="login">Войти</button><button class="btn ghost lg" data-auth="signup">Регистрация</button></div></div>';
  }

  function render(u) {
    const since = u.created ? new Date(u.created).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    root.innerHTML =
      '<div class="page-head"><h1>Привет, ' + esc(u.name.split(' ')[0]) + '!</h1><p>Здесь ваши сохранённые промпты и настройки аккаунта.</p></div>' +
      (Auth.mode === 'local' ? '<div class="demo-note">Демо-режим: аккаунт и данные хранятся только в этом браузере. Чтобы входить с любого устройства, владелец сайта подключает Supabase (см. README).</div>' : '') +
      '<div class="acc">' +
      '<aside class="box profile">' +
        (u.avatar ? '<img class="ava-lg" src="' + esc(u.avatar) + '" alt="" referrerpolicy="no-referrer">' : '<div class="ava-lg">' + esc(Site.initials(u.name)) + '</div>') +
        '<div><b style="font-size:18px">' + esc(u.name) + '</b><div class="em">' + esc(u.email) + '</div>' + (since ? '<div class="em">С нами с ' + since + '</div>' : '') + '</div>' +
        '<form id="nameForm" class="profile"><label class="field">Имя<input name="name" value="' + esc(u.name) + '" required></label>' +
        '<button class="btn ghost sm" type="submit">Сохранить имя</button><div class="form-msg" id="nameMsg"></div></form>' +
        (u.provider === 'telegram' ? '<p class="em">Вход через Telegram — пароль не нужен.</p>' : '<details><summary style="cursor:pointer;font-weight:600">Сменить пароль</summary><form id="passForm" class="profile" style="margin-top:12px">' +
          (Auth.mode === 'local' ? '<label class="field">Текущий пароль<input name="current" type="password" autocomplete="current-password"></label>' : '') +
          '<label class="field">Новый пароль<input name="next" type="password" autocomplete="new-password" minlength="8" placeholder="Минимум 8 символов"></label>' +
          '<button class="btn ghost sm" type="submit">Изменить пароль</button><div class="form-msg" id="passMsg"></div></form></details>') +
        '<button class="btn danger sm" id="logout">Выйти из аккаунта</button>' +
        '<div class="danger-zone"><button class="link" id="wipe">Удалить все мои промпты</button>' +
        '<p class="em">Удалить аккаунт полностью — напишите <a href="https://t.me/BANAN4UN" target="_blank" rel="noopener">@BANAN4UN</a>. <a href="rules.html#privacy">Как мы храним данные</a></p></div>' +
      '</aside>' +
      '<section id="saved">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px"><h2 style="font-size:22px">Мои промпты</h2>' +
        '<a class="btn primary sm" href="prompts.html">+ Новый промпт</a></div>' +
        '<div class="items" id="items"><div class="empty-state">Загрузка…</div></div>' +
      '</section></div>';

    root.querySelector('#nameForm').addEventListener('submit', async e => {
      e.preventDefault();
      const m = root.querySelector('#nameMsg');
      try { await Auth.updateProfile({ name: e.target.name.value }); Site.toast('Имя сохранено'); }
      catch (err) { m.className = 'form-msg err'; m.textContent = err.message; }
    });
    const pf = root.querySelector('#passForm');
    if (pf) pf.addEventListener('submit', async e => {
      e.preventDefault();
      const m = root.querySelector('#passMsg');
      try {
        await Auth.changePassword({ current: e.target.current ? e.target.current.value : '', next: e.target.next.value });
        e.target.reset(); m.className = 'form-msg ok'; m.textContent = 'Пароль изменён';
      } catch (err) { m.className = 'form-msg err'; m.textContent = err.message; }
    });
    root.querySelector('#wipe').addEventListener('click', async () => {
      if (!confirm('Удалить все сохранённые промпты без возможности восстановления?')) return;
      try {
        const all = await Store.list('prompt');
        for (const it of all) await Store.remove(it.id);
        Site.toast('Все промпты удалены'); loadItems();
      } catch (e) { Site.toast('Ошибка: ' + e.message); }
    });
    root.querySelector('#logout').addEventListener('click', async () => { await Auth.signOut(); Site.toast('Вы вышли из аккаунта'); });
    loadItems();
  }

  async function loadItems() {
    const box = root.querySelector('#items');
    let items;
    try { items = await Store.list('prompt'); }
    catch (e) { box.innerHTML = '<div class="empty-state">Не удалось загрузить: ' + esc(e.message) + '</div>'; return; }
    if (!items.length) {
      box.innerHTML = '<div class="empty-state">Пока ничего нет.<br>Соберите <a href="prompts.html">промпт</a> и нажмите «Сохранить в кабинет».</div>';
      return;
    }
    box.innerHTML = items.map(it => {
      const date = new Date(it.updated_at || it.created_at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      return '<div class="item"><div class="ic">💬</div><div class="tx"><b>' + esc(it.title) + '</b><span>Промпт · ' + date + '</span></div>' +
        '<div class="ac"><button class="btn ghost sm" data-copy="' + it.id + '">Копировать</button>' +
        '<a class="btn ghost sm" href="prompts.html?id=' + encodeURIComponent(it.id) + '">Открыть</a>' +
        '<button class="btn danger sm" data-del="' + it.id + '" aria-label="Удалить">Удалить</button></div></div>';
    }).join('');
    box.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm('Удалить безвозвратно?')) return;
      try { await Store.remove(b.dataset.del); Site.toast('Удалено'); loadItems(); } catch (e) { Site.toast('Ошибка: ' + e.message); }
    }));
    box.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', async () => {
      const it = items.find(x => x.id === b.dataset.copy);
      try { await navigator.clipboard.writeText(it.data.prompt); Site.toast('Промпт скопирован'); } catch (e) { Site.toast('Не удалось скопировать'); }
    }));
  }

  let last = null;
  Auth.ready.then(() => { const u = Auth.user; last = u ? u.id + u.name : ''; u ? render(u) : gate(); });
  Auth.onChange(u => {
    const key = u ? u.id + u.name : '';
    if (key === last) return; last = key;
    Auth.ready.then(() => { u ? render(u) : gate(); });
  });
})();
