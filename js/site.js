/* Общие части всех страниц: шапка с навигацией и меню пользователя, окно входа/регистрации, подвал, уведомления. */
(function (global) {
  'use strict';
  const page = document.body.dataset.page || '';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const initials = n => (n || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();

  /* ---------- шапка ---------- */
  const NAV = [['index.html', 'Главная', 'home'], ['prompts.html', 'Промпты', 'prompts'], ['index.html#game', 'Игра', 'game'], ['account.html', 'Кабинет', 'account']];
  const header = document.createElement('header');
  header.className = 'site-header';
  header.innerHTML = '<div class="container">' +
    '<a class="logo-link" href="index.html"><span class="logo-mark" aria-hidden="true"></span>Слайдер</a>' +
    '<nav class="nav" id="siteNav">' + NAV.map(n => '<a href="' + n[0] + '"' + (n[2] === page ? ' class="on" aria-current="page"' : '') + '>' + n[1] + '</a>').join('') + '</nav>' +
    (global.I18N ? '<label class="lang-pick"><span class="sr">Язык</span><select id="langPick" aria-label="Язык" data-no-i18n>' + Object.keys(global.I18N.LANGS).map(k => '<option value="' + k + '"' + (k === global.I18N.lang ? ' selected' : '') + '>' + global.I18N.LANGS[k] + '</option>').join('') + '</select></label>' : '') +
    '<div class="header-right" id="headerRight"></div>' +
    '<button class="burger" id="burger" aria-label="Меню" aria-expanded="false"><span></span><span></span><span></span></button>' +
    '</div>';
  document.body.prepend(header);
  const lp = document.getElementById('langPick');
  if (lp) lp.addEventListener('change', () => global.I18N.set(lp.value));
  document.getElementById('burger').addEventListener('click', e => {
    const nav = document.getElementById('siteNav');
    nav.classList.toggle('open');
    e.currentTarget.setAttribute('aria-expanded', String(nav.classList.contains('open')));
  });

  /* ---------- светлая / тёмная тема ---------- */
  const SUN = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"></circle><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"></path></svg>';
  const MOON = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"></path></svg>';
  function isDark() {
    const t = document.documentElement.dataset.theme;
    if (t === 'dark') return true;
    if (t === 'light') return false;
    return !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  }
  function themeBtnHtml() {
    const d = isDark();
    return '<button type="button" class="theme-btn" id="themeBtn" aria-label="' + (d ? 'Включить светлую тему' : 'Включить тёмную тему') + '" title="' + (d ? 'Светлая тема' : 'Тёмная тема') + '">' + (d ? SUN : MOON) + '</button>';
  }
  function toggleTheme() {
    const next = isDark() ? 'light' : 'dark';
    const root = document.documentElement;
    root.classList.add('theme-anim');
    root.dataset.theme = next;
    try { localStorage.setItem('sl.theme', next); } catch (e) { /* ignore */ }
    const b = document.getElementById('themeBtn');
    if (b) b.outerHTML = themeBtnHtml();
    setTimeout(() => root.classList.remove('theme-anim'), 400);
  }
  document.addEventListener('click', e => { if (e.target.closest('#themeBtn')) toggleTheme(); });

  function renderUser(u) {
    const box = document.getElementById('headerRight');
    setTimeout(() => ensureInstallBtn(), 0);
    if (!u) {
      box.innerHTML = themeBtnHtml() + '<button class="btn ghost sm" data-auth="login">Войти</button><button class="btn primary sm" data-auth="signup">Регистрация</button>';
      return;
    }
    box.innerHTML = themeBtnHtml() + '<button class="user-btn" id="userBtn" aria-haspopup="true" aria-expanded="false">' + (u.avatar ? '<img class="ava" src="' + esc(u.avatar) + '" alt="" referrerpolicy="no-referrer">' : '<span class="ava">' + esc(initials(u.name)) + '</span>') + '<span class="nm">' + esc(u.name) + '</span></button>';
    document.getElementById('userBtn').addEventListener('click', e => { e.stopPropagation(); toggleMenu(); });
  }
  let menu = null;
  function toggleMenu(force) {
    if (menu && force !== true) { menu.remove(); menu = null; return; }
    const u = global.Auth.user; if (!u) return;
    menu = document.createElement('div');
    menu.className = 'menu'; menu.setAttribute('role', 'menu');
    menu.innerHTML = '<div class="who"><b>' + esc(u.name) + '</b>' + esc(u.email) + '</div>' +
      '<a href="account.html" role="menuitem">Личный кабинет</a><a href="prompts.html" role="menuitem">Новый промпт</a>' + (localStorage.getItem('sl.isAdmin') === u.id ? '<a href="admin.html" role="menuitem">Админ-панель</a>' : '') +
      '<button type="button" id="logoutBtn" role="menuitem">Выйти</button>';
    header.appendChild(menu);
    menu.querySelector('#logoutBtn').addEventListener('click', async () => { await global.Auth.signOut(); toggleMenu(); toast('Вы вышли из аккаунта'); });
  }
  document.addEventListener('click', e => { if (menu && !menu.contains(e.target)) { menu.remove(); menu = null; } });
  document.addEventListener('click', e => { const b = e.target.closest('[data-auth]'); if (b) { e.preventDefault(); openAuth(b.dataset.auth); } });

  /* ---------- окно входа / регистрации ---------- */
  let modal = null, pending = null;
  function openAuth(mode, reason) {
    closeAuth(true);
    mode = mode || 'login';
    const demo = global.Auth.mode === 'local' ? '<div class="demo-note">Демо-режим: аккаунт сохранится только в этом браузере.</div>' : '';
    const tgBot = global.Auth.mode === 'supabase' && (global.SITE_CONFIG || {}).TELEGRAM_BOT;
    const google = global.Auth.mode === 'supabase' && (global.SITE_CONFIG || {}).GOOGLE_LOGIN ? '<button type="button" class="btn ghost" id="googleBtn">Войти через Google</button><div class="divider">или</div>' : '';
    const T = {
      login: { h: 'Вход', sub: reason || 'Рады видеть снова!', body:
        (tgBot ? '<div class="tg-box" id="tgLogin"></div>' + (google ? '' : '<div class="divider">или по почте</div>') : '') + google +
        '<label class="field">Почта<input name="email" type="email" autocomplete="email" required></label>' +
        '<label class="field">Пароль<input name="password" type="password" autocomplete="current-password" required></label>' +
        '<div class="row-between"><label class="check"><input type="checkbox" name="remember" checked> Запомнить меня</label><button type="button" class="link" data-go="reset">Забыли пароль?</button></div>' +
        '{{ROBOT}}<button class="btn primary lg" type="submit">Войти</button>',
        foot: 'Нет аккаунта? <button type="button" class="link" data-go="signup">Зарегистрироваться</button>' },
      signup: { h: 'Регистрация', sub: reason || 'Сохраняйте промпты и открывайте их с любого устройства.', body:
        (tgBot ? '<div class="tg-box" id="tgLogin"></div><p class="tg-note">Через Telegram — в один клик, без пароля. Входя, вы принимаете <a href="rules.html" target="_blank">правила</a></p>' + (google ? '' : '<div class="divider">или по почте</div>') : '') + google +
        '<label class="field">Имя<input name="name" autocomplete="name" required></label>' +
        '<label class="field">Почта<input name="email" type="email" autocomplete="email" required></label>' +
        '<label class="field">Пароль<input name="password" type="password" autocomplete="new-password" minlength="8" required placeholder="Минимум 8 символов"></label>' +
        '<label class="check"><input type="checkbox" name="remember" checked> Запомнить меня</label>' +
        '<label class="check"><input type="checkbox" name="agree"> <span>Принимаю <a href="rules.html" target="_blank">правила и политику конфиденциальности</a></span></label>' +
        '{{ROBOT}}<button class="btn primary lg" type="submit">Создать аккаунт</button>',
        foot: 'Уже есть аккаунт? <button type="button" class="link" data-go="login">Войти</button>' },
      reset: { h: 'Восстановление пароля', sub: 'Пришлём на почту ссылку для смены пароля.', body:
        '<label class="field">Почта<input name="email" type="email" autocomplete="email" required></label>' +
        '{{ROBOT}}<button class="btn primary lg" type="submit">Отправить ссылку</button>',
        foot: '<button type="button" class="link" data-go="login">Назад ко входу</button>' },
      newpass: { h: 'Новый пароль', sub: 'Придумайте новый пароль для аккаунта.', body:
        '<label class="field">Новый пароль<input name="password" type="password" autocomplete="new-password" minlength="8" required></label>' +
        '<button class="btn primary lg" type="submit">Сохранить</button>', foot: '' }
    }[mode];
    modal = document.createElement('div');
    modal.className = 'modal-back';
    modal.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="authTitle"><button class="x" type="button" aria-label="Закрыть">×</button>' +
      '<h2 id="authTitle">' + T.h + '</h2><p class="sub">' + esc(T.sub) + '</p>' + (mode !== 'newpass' ? demo : '') +
      '<form novalidate>' + T.body.replace('{{ROBOT}}', robotHtml(true)) + '<div class="form-msg" role="alert"></div></form>' +
      (T.foot ? '<div class="switch">' + T.foot + '</div>' : '') + '</div>';
    document.body.appendChild(modal);
    const form = modal.querySelector('form'), msg = modal.querySelector('.form-msg');
    setTimeout(() => { const f = form.querySelector('input'); if (f) f.focus(); }, 30);
    modal.addEventListener('mousedown', e => { if (e.target === modal) closeAuth(); });
    modal.querySelector('.x').addEventListener('click', () => closeAuth());
    modal.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { const p = pending; pending = null; openAuth(b.dataset.go); pending = p; }));
    const robot = setupRobot(modal, true);
    const tgBox = modal.querySelector('#tgLogin');
    if (tgBox) {
      global.onTelegramAuth = async tgUser => {
        msg.className = 'form-msg'; msg.textContent = 'Входим…';
        try { await global.Auth.signInTelegram(tgUser); toast('Вы вошли через Telegram'); closeAuth(); }
        catch (e) { msg.className = 'form-msg err'; msg.textContent = e.message; }
      };
      const sc = document.createElement('script');
      sc.async = true; sc.src = 'https://telegram.org/js/telegram-widget.js?22';
      sc.setAttribute('data-telegram-login', tgBot);
      sc.setAttribute('data-size', 'large');
      sc.setAttribute('data-radius', '10');
      sc.setAttribute('data-userpic', 'false');
      sc.setAttribute('data-lang', (global.I18N && global.I18N.lang === 'en') ? 'en' : 'ru');
      sc.setAttribute('data-request-access', 'write');
      sc.setAttribute('data-onauth', 'onTelegramAuth(user)');
      tgBox.appendChild(sc);
    }
    const g = modal.querySelector('#googleBtn');
    if (g) g.addEventListener('click', async () => { try { await global.Auth.signInGoogle(); } catch (e) { msg.className = 'form-msg err'; msg.textContent = e.message; } });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = form.querySelector('[type=submit]');
      const d = Object.fromEntries(new FormData(form));
      d.remember = !!form.querySelector('[name=remember]') && form.querySelector('[name=remember]').checked;
      msg.className = 'form-msg'; msg.textContent = '';
      if (mode === 'signup' && !form.querySelector('[name=agree]').checked) { msg.className = 'form-msg err'; msg.textContent = 'Отметьте, что принимаете правила'; return; }
      delete d.agree;
      if (robot && !robot.ok()) { msg.className = 'form-msg err'; msg.textContent = 'Подтвердите, что вы не робот'; return; }
      if (robot) d.captchaToken = robot.token();
      delete d.website;
      btn.disabled = true;
      try {
        if (mode === 'login') { await global.Auth.signIn(d); toast('Вы вошли в аккаунт'); closeAuth(); }
        else if (mode === 'signup') {
          const r = await global.Auth.signUp(d);
          if (r.confirm) { msg.className = 'form-msg ok'; msg.textContent = 'Почти готово! Откройте письмо и подтвердите почту.'; btn.disabled = false; return; }
          toast('Аккаунт создан. Добро пожаловать!'); closeAuth();
        } else if (mode === 'reset') { await global.Auth.resetPassword(d.email, d.captchaToken); msg.className = 'form-msg ok'; msg.textContent = 'Письмо отправлено. Проверьте почту.'; }
        else if (mode === 'newpass') { await global.Auth.setNewPassword(d.password); toast('Пароль изменён'); closeAuth(); }
      } catch (err) { msg.className = 'form-msg err'; msg.textContent = err.message; if (robot) robot.reset(); }
      btn.disabled = false;
    });
  }
  function closeAuth(silent) {
    if (modal) { modal.remove(); modal = null; }
    if (!silent && pending) { const p = pending; pending = null; p(global.Auth.user); }
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (modal) closeAuth(); if (menu) { menu.remove(); menu = null; } } });

  /* ---------- «Я не робот» ----------
   * С ключом Cloudflare Turnstile (SITE_CONFIG.TURNSTILE_SITE_KEY) — настоящая капча, токен проверяет Supabase.
   * Без ключа — встроенная проверка: галочка, скрытое поле-ловушка для ботов и минимальное время заполнения. */
  const TS_KEY = (global.SITE_CONFIG || {}).TURNSTILE_SITE_KEY;
  const HC_KEY = (global.SITE_CONFIG || {}).HCAPTCHA_SITE_KEY;
  function robotHtml(captcha) {
    if (captcha && HC_KEY) return '<div class="ts-box" id="hcBox"></div>';
    if (captcha && TS_KEY) return '<div class="ts-box" id="tsBox"></div>';
    return '<input type="text" name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<button type="button" class="robot" id="robotBtn" role="checkbox" aria-checked="false">' +
      '<span class="rb"><i></i></span><span class="rt">Я не робот</span><span class="rl">Проверка<br>Слайдер</span></button>';
  }
  function loadTurnstile() {
    if (global.turnstile) return Promise.resolve(global.turnstile);
    if (loadTurnstile.p) return loadTurnstile.p;
    loadTurnstile.p = new Promise((res, rej) => {
      const sc = document.createElement('script');
      sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      sc.async = true; sc.onload = () => res(global.turnstile); sc.onerror = rej;
      document.head.appendChild(sc);
    });
    return loadTurnstile.p;
  }
  function loadHcaptcha() {
    if (global.hcaptcha) return Promise.resolve(global.hcaptcha);
    if (loadHcaptcha.p) return loadHcaptcha.p;
    loadHcaptcha.p = new Promise((res, rej) => {
      global.__hcLoaded = () => res(global.hcaptcha);
      const sc = document.createElement('script');
      sc.src = 'https://js.hcaptcha.com/1/api.js?render=explicit&hl=' + ((global.I18N && global.I18N.lang === 'en') ? 'en' : (global.I18N && global.I18N.lang === 'kz') ? 'kk' : 'ru') + '&onload=__hcLoaded';
      sc.async = true; sc.onerror = () => { loadHcaptcha.p = null; rej(new Error('hCaptcha не загрузилась')); };
      document.head.appendChild(sc);
    });
    return loadHcaptcha.p;
  }
  function darkNow() {
    const t = document.documentElement.dataset.theme;
    return t === 'dark' || (t !== 'light' && !!(global.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches));
  }
  function setupRobot(root, captcha) {
    const hc = captcha && root.querySelector('#hcBox');
    if (hc) {
      let token = '', wid = null;
      loadHcaptcha().then(h => {
        wid = h.render(hc, { sitekey: HC_KEY, theme: darkNow() ? 'dark' : 'light', callback: v => { token = v; }, 'expired-callback': () => { token = ''; }, 'error-callback': () => { token = ''; } });
      }).catch(() => { hc.textContent = 'Не удалось загрузить проверку hCaptcha. Обновите страницу или отключите блокировщик рекламы.'; });
      return { ok: () => !!token, token: () => token, reset: () => { token = ''; if (global.hcaptcha && wid !== null) global.hcaptcha.reset(wid); } };
    }
    const ts = root.querySelector('#tsBox');
    if (ts) {
      let token = '', wid = null;
      loadTurnstile().then(t => { wid = t.render(ts, { sitekey: TS_KEY, language: 'ru', theme: 'auto', callback: v => { token = v; }, 'expired-callback': () => { token = ''; } }); })
        .catch(() => { ts.textContent = 'Не удалось загрузить проверку. Обновите страницу.'; });
      return { ok: () => !!token, token: () => token, reset: () => { token = ''; if (global.turnstile && wid !== null) global.turnstile.reset(wid); } };
    }
    const btn = root.querySelector('#robotBtn');
    if (!btn) return null;
    const started = Date.now();
    let checked = false;
    btn.addEventListener('click', () => {
      if (checked || btn.classList.contains('busy')) return;
      btn.classList.add('busy');
      setTimeout(() => { btn.classList.remove('busy'); btn.classList.add('done'); btn.setAttribute('aria-checked', 'true'); checked = true; }, 700 + Math.random() * 500);
    });
    const hp = root.querySelector('.hp');
    return {
      ok: () => checked && !(hp && hp.value) && Date.now() - started > 1500,
      token: () => undefined,
      reset: () => {}
    };
  }

  // Требует вход: открывает окно и ждёт результата. Возвращает пользователя или null.
  function requireAuth(reason) {
    if (global.Auth.user) return Promise.resolve(global.Auth.user);
    return new Promise(res => { openAuth('login', reason); pending = res; });
  }

  /* ---------- подвал и уведомления ---------- */
  if (!document.body.dataset.nofooter) {
    const f = document.createElement('footer');
    f.className = 'site-footer';
    f.innerHTML = '<div class="container"><span>© ' + new Date().getFullYear() + ' Слайдер — помощник для учёбы</span>' +
      '<span><a href="rules.html">Правила</a><a href="index.html#how">Как это работает</a><a href="prompts.html">Промпты</a><a href="account.html">Кабинет</a>' + (Object.values((global.SITE_CONFIG || {}).CONTACTS || {}).some(Boolean) ? '<a href="index.html#contacts">Контакты</a>' : '') + '</span></div>';
    document.body.appendChild(f);
  }
  // Контакты на главной (из js/config.js)
  const C = (global.SITE_CONFIG || {}).CONTACTS || {};
  const contactBox = document.getElementById('contactList');
  if (contactBox) {
    const list = [];
    if (C.telegram) list.push(['<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 4L3 11l6 2.5M21 4l-3 16-7.5-6.5M21 4L9 13.5v5.5l3-3.5"></path></svg>', 'Автор в Telegram', '@' + C.telegram + ' · по всем вопросам', 'https://t.me/' + encodeURIComponent(C.telegram)]);
    if (C.whatsapp) list.push(['<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z"></path></svg>', 'WhatsApp', '+' + C.whatsapp, 'https://wa.me/' + encodeURIComponent(C.whatsapp)]);
    if (C.email) list.push(['<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"></rect><path d="M3 7l9 6 9-6"></path></svg>', 'Почта', C.email, 'mailto:' + C.email]);
    if (C.instagram) list.push(['<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"></rect><circle cx="12" cy="12" r="4"></circle></svg>', 'Instagram', '@' + C.instagram, 'https://instagram.com/' + encodeURIComponent(C.instagram)]);
    if (list.length) {
      contactBox.innerHTML = (C.telegram && C.telegramQr ? '<a class="qr-card" href="https://t.me/' + encodeURIComponent(C.telegram) + '" target="_blank" rel="noopener"><img src="' + esc(C.telegramQr) + '" alt="QR-код Telegram @' + esc(C.telegram) + '" width="180" height="194"><span>Наведите камеру телефона</span></a>' : '') + '<div class="contact-list">' + list.map(c => '<a class="contact" href="' + esc(c[3]) + '" target="_blank" rel="noopener"><span class="ci">' + c[0] + '</span><span><b>' + esc(c[1]) + '</b>' + esc(c[2]) + '</span></a>').join('') + '</div>';
    } else { const sec = document.getElementById('contacts'); if (sec) sec.hidden = true; }
  }

  const toastEl = document.createElement('div');
  toastEl.className = 'toast'; toastEl.setAttribute('role', 'status'); toastEl.setAttribute('aria-live', 'polite');
  document.body.appendChild(toastEl);
  let tt = 0;
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => toastEl.classList.remove('show'), 3200); }

  /* ---------- экран «Я не робот»: при каждом входе на сайт и повторно каждые 10 минут ---------- */
  const HUMAN_TTL = 10 * 60 * 1000;
  function humanAt() { try { return +sessionStorage.getItem('sl.humanAt') || 0; } catch (e) { return 0; } }
  function showGate(again) {
    if (document.querySelector('.human-gate')) return;
    if (modal) closeAuth(true);
    const g = document.createElement('div');
    g.className = 'human-gate';
    g.setAttribute('role', 'dialog'); g.setAttribute('aria-modal', 'true'); g.setAttribute('aria-labelledby', 'hgTitle');
    g.innerHTML = '<div class="hg-card"><span class="logo-mark hg-logo" aria-hidden="true"></span>' +
      '<h2 id="hgTitle">' + (again ? 'Вы ещё здесь?' : 'Добро пожаловать в Слайдер') + '</h2>' +
      '<p>' + (again ? 'Прошло 10 минут — подтвердите, что вы человек. Ваши ответы сохранены.' : 'Подтвердите, что вы человек, чтобы продолжить.') + '</p>' + robotHtml(false) +
      '<div class="form-msg err" role="alert"></div><a class="hg-rules" href="rules.html">Правила и конфиденциальность</a></div>';
    document.body.appendChild(g);
    document.documentElement.classList.add('gated');
    const robot = setupRobot(g, false);
    const msg = g.querySelector('.form-msg');
    const done = () => {
      try { sessionStorage.setItem('sl.humanAt', String(Date.now())); } catch (e) { /* ignore */ }
      g.classList.add('out');
      document.documentElement.classList.remove('gated');
      setTimeout(() => g.remove(), 500);
    };
    const btn = g.querySelector('#robotBtn');
    if (btn) {
      new MutationObserver(() => {
        if (!btn.classList.contains('done')) return;
        if (robot.ok()) setTimeout(done, 350);
        else setTimeout(() => { if (robot.ok()) done(); else msg.textContent = 'Не удалось подтвердить. Обновите страницу.'; }, 1600);
      }).observe(btn, { attributes: true, attributeFilter: ['class'] });
      setTimeout(() => btn.focus(), 50);
    } else {
      const iv = setInterval(() => { if (robot.ok()) { clearInterval(iv); done(); } }, 300);
    }
  }
  if (Date.now() - humanAt() >= HUMAN_TTL) showGate(false);
  setInterval(() => { if (humanAt() && Date.now() - humanAt() >= HUMAN_TTL) showGate(true); }, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && humanAt() && Date.now() - humanAt() >= HUMAN_TTL) showGate(true); });

  renderUser(global.Auth.user);
  global.Auth.ready.then(() => { if (global.Auth.user) global.Auth.track('visit'); });
  global.Auth.onChange(u => {
    if (u) global.Auth.track('visit'); renderUser(u); if (menu) { menu.remove(); menu = null; } if (u && modal && pending) closeAuth(); });

  /* ---------- приложение (PWA): установка и офлайн-кэш ---------- */
  const standalone = () => (global.matchMedia && matchMedia('(display-mode: standalone)').matches) || global.navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let deferredInstall = null;
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
  function ensureInstallBtn() {
    if (!deferredInstall || standalone() || document.getElementById('installBtn')) { refreshInstallUi(); return; }
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'installBtn'; b.className = 'theme-btn install-btn'; b.title = 'Установить приложение'; b.setAttribute('aria-label', 'Установить приложение');
    b.innerHTML = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"></path></svg>';
    const box = document.getElementById('headerRight'); if (box) box.prepend(b);
    refreshInstallUi();
  }
  function refreshInstallUi() {
    const show = !standalone();
    document.querySelectorAll('[data-install]').forEach(el => { el.hidden = !show; });
    const hb = document.getElementById('installBtn');
    if (hb) hb.hidden = !(show && deferredInstall);
  }
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); deferredInstall = e;
    ensureInstallBtn();
  });
  addEventListener('appinstalled', () => { deferredInstall = null; toast('Приложение установлено'); refreshInstallUi(); });
  async function installApp() {
    if (deferredInstall) {
      deferredInstall.prompt();
      const r = await deferredInstall.userChoice.catch(() => null);
      deferredInstall = null; refreshInstallUi();
      if (r && r.outcome === 'accepted') toast('Устанавливаем…');
      return;
    }
    showInstallHelp();
  }
  function showInstallHelp() {
    closeAuth(true);
    const steps = isIOS
      ? '<li>Откройте сайт в <b>Safari</b>.</li><li>Нажмите кнопку <b>«Поделиться»</b> (квадрат со стрелкой вверх) внизу экрана.</li><li>Выберите <b>«На экран „Домой“»</b> → <b>«Добавить»</b>.</li>'
      : '<li>Откройте сайт в <b>Chrome</b>, <b>Edge</b> или <b>Яндекс Браузере</b>.</li><li>Нажмите меню <b>⋮</b> (три точки).</li><li>Выберите <b>«Установить приложение»</b> или <b>«Добавить на главный экран»</b>.</li>';
    modal = document.createElement('div');
    modal.className = 'modal-back';
    modal.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="instTitle"><button class="x" type="button" aria-label="Закрыть">×</button>' +
      '<h2 id="instTitle">Установить приложение</h2><p class="sub">Иконка «Слайдер» появится на главном экране — открывается как обычное приложение.</p>' +
      '<ol class="inst-steps">' + steps + '</ol></div>';
    document.body.appendChild(modal);
    modal.addEventListener('mousedown', e => { if (e.target === modal) closeAuth(true); });
    modal.querySelector('.x').addEventListener('click', () => closeAuth(true));
  }
  document.addEventListener('click', e => { if (e.target.closest('#installBtn, [data-install-btn]')) { e.preventDefault(); installApp(); } });
  refreshInstallUi();
  // На iPhone прячем кнопку Android-приложения и делаем главной кнопку iPhone; на Android — наоборот.
  (function platformButtons() {
    const apk = document.getElementById('apkBtn'), ios = document.getElementById('iosBtn'), note = document.getElementById('apkNote');
    const isAndroid = /android/i.test(navigator.userAgent);
    if (isIOS && apk) { apk.hidden = true; if (note) note.hidden = true; if (ios) ios.className = 'btn primary lg'; }
    if (isAndroid && ios) ios.hidden = true;
    if (/source=android/.test(location.search)) { try { sessionStorage.setItem('sl.inApp', '1'); } catch (e) { /* ignore */ } }
    let inApp = false; try { inApp = sessionStorage.getItem('sl.inApp') === '1'; } catch (e) { /* ignore */ }
    if (inApp || standalone()) document.querySelectorAll('[data-install]').forEach(el => { el.hidden = true; });
  })();

  /* ---------- режим приложения: нижняя панель вкладок ---------- */
  if (document.documentElement.classList.contains('app-mode')) {
    const I = {
      home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"></path>',
      prompts: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"></path><path d="M14 3v5h5M9 13h6M9 17h4"></path>',
      game: '<rect x="2.5" y="7" width="19" height="11" rx="5.5"></rect><path d="M7.5 10.5v4M5.5 12.5h4"></path><circle cx="15.5" cy="11.5" r="1"></circle><circle cx="17.5" cy="13.8" r="1"></circle>',
      account: '<circle cx="12" cy="8" r="4"></circle><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"></path>'
    };
    const tabs = [['index.html', 'Главная', 'home', 'home'], ['prompts.html', 'Промпты', 'prompts', 'prompts'], ['index.html#game', 'Игра', 'game', 'game'], ['account.html', 'Кабинет', 'account', 'account']];
    const onGame = page === 'home' && location.hash === '#game';
    const bar = document.createElement('nav');
    bar.className = 'tabbar'; bar.setAttribute('aria-label', 'Разделы');
    bar.innerHTML = tabs.map(t => {
      const on = t[2] === 'game' ? onGame : (t[2] === page && !onGame);
      return '<a href="' + t[0] + '"' + (on ? ' class="on" aria-current="page"' : '') + '><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + I[t[3]] + '</svg><span>' + t[1] + '</span></a>';
    }).join('');
    document.body.appendChild(bar);
    addEventListener('hashchange', () => {
      const g = location.hash === '#game';
      bar.querySelectorAll('a').forEach((a, i) => a.classList.toggle('on', i === 2 ? g : (tabs[i][2] === page && !g)));
    });
  }

  global.Site = { toast, openAuth, requireAuth, esc, initials, installApp };
})(window);
