/* Аккаунты и хранение данных пользователя.
 * Режим «supabase»: настоящая регистрация, вход, сброс пароля, данные в облаке (таблица items, см. supabase.sql).
 * Режим «local» (демо): если Supabase не настроен — аккаунты и данные хранятся в localStorage этого браузера.
 */
(function (global) {
  'use strict';
  const cfg = global.SITE_CONFIG || {};
  const MODE = cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY ? 'supabase' : 'local';
  const SB_SRC = 'js/vendor/supabase-2.45.4.min.js';  // своя копия официального пакета npm (не зависим от чужих CDN)
  const listeners = [];
  let user = null, sb = null, readyResolve;
  const ready = new Promise(r => { readyResolve = r; });

  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };
  const ss = {
    get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  };

  function emit() { listeners.forEach(fn => { try { fn(user); } catch (e) { console.error(e); } }); }
  function setUser(u) { user = u; emit(); }

  // «Запомнить меня»: если не отмечено — выходим при следующем запуске браузера.
  function markRemember(remember) {
    if (remember) ls.del('sl.noremember'); else { ls.set('sl.noremember', 1); ss.set('sl.alive', '1'); }
  }
  function sessionExpired() { return ls.get('sl.noremember', 0) && !ss.get('sl.alive'); }

  /* ---------- режим Supabase ---------- */
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Не удалось загрузить Supabase'));
      document.head.appendChild(s);
    });
  }
  function fromSb(u) {
    if (!u) return null;
    const m = u.user_metadata || {};
    const tg = m.provider === 'telegram';
    return { id: u.id, email: tg ? (m.telegram_username ? '@' + m.telegram_username : 'Telegram') : u.email, provider: tg ? 'telegram' : 'email',
      name: m.name || m.full_name || (u.email || '').split('@')[0], avatar: m.custom_avatar || m.avatar_url || null, customAvatar: !!m.custom_avatar, telegramLinked: tg || !!(u.app_metadata && u.app_metadata.telegram_id), created: u.created_at };
  }
  async function initSupabase() {
    await loadScript(SB_SRC);
    sb = global.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    const { data } = await sb.auth.getSession();
    if (data.session && sessionExpired()) { await sb.auth.signOut(); user = null; } else user = fromSb(data.session && data.session.user);
    sb.auth.onAuthStateChange((ev, session) => {
      setUser(fromSb(session && session.user));
      if (ev === 'PASSWORD_RECOVERY' && global.Site) global.Site.openAuth('newpass');
    });
  }

  /* ---------- демо-режим ---------- */
  async function hash(password, salt) {
    const enc = new TextEncoder();
    if (!(global.crypto && crypto.subtle)) return btoa(unescape(encodeURIComponent(salt + password)));
    const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 120000, hash: 'SHA-256' }, key, 256);
    return Array.from(new Uint8Array(bits)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  function rnd() { return Array.from(crypto.getRandomValues(new Uint8Array(12))).map(b => b.toString(16).padStart(2, '0')).join(''); }
  function initLocal() {
    const sess = ls.get('sl.session', null);
    if (sess && sessionExpired()) { ls.del('sl.session'); return; }
    const users = ls.get('sl.users', {});
    if (sess && users[sess.email]) user = publicLocal(sess.email, users[sess.email]);
  }
  function publicLocal(email, u) { return { id: u.id, email, name: u.name, avatar: u.avatar || null, customAvatar: !!u.avatar, created: u.created }; }

  /* ---------- API ---------- */
  const validEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

  function needSb() { if (MODE === 'supabase' && !sb) throw new Error('Сервис входа не загрузился. Проверьте интернет и обновите страницу'); }

  async function signUp({ name, email, password, remember, captchaToken }) {
    needSb();
    email = (email || '').trim().toLowerCase(); name = (name || '').trim();
    if (!name) throw new Error('Введите имя');
    if (!validEmail(email)) throw new Error('Неверный адрес почты');
    if ((password || '').length < 8) throw new Error('Пароль — минимум 8 символов');
    markRemember(remember !== false);
    if (MODE === 'supabase') {
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: location.origin + location.pathname, captchaToken } });
      if (error) throw new Error(ruError(error.message));
      if (!data.session) return { confirm: true };
      return { user: fromSb(data.user) };
    }
    const users = ls.get('sl.users', {});
    if (users[email]) throw new Error('Такой аккаунт уже есть — войдите');
    const salt = rnd();
    users[email] = { id: 'local-' + rnd(), name, salt, hash: await hash(password, salt), created: new Date().toISOString() };
    ls.set('sl.users', users); ls.set('sl.session', { email });
    setUser(publicLocal(email, users[email]));
    return { user };
  }

  async function signIn({ email, password, remember, captchaToken }) {
    needSb();
    email = (email || '').trim().toLowerCase();
    if (!validEmail(email)) throw new Error('Неверный адрес почты');
    if (!password) throw new Error('Введите пароль');
    markRemember(remember !== false);
    if (MODE === 'supabase') {
      const { error } = await sb.auth.signInWithPassword({ email, password, options: { captchaToken } });
      if (error) throw new Error(ruError(error.message));
      return { user };
    }
    const users = ls.get('sl.users', {});
    const u = users[email];
    if (!u || (await hash(password, u.salt)) !== u.hash) throw new Error('Неверная почта или пароль');
    ls.set('sl.session', { email });
    setUser(publicLocal(email, u));
    return { user };
  }

  async function signInGoogle() {
    if (MODE !== 'supabase') throw new Error('Вход через Google заработает после подключения Supabase');
    needSb();
    markRemember(true);
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.href } });
    if (error) throw new Error(ruError(error.message));
  }

  // Вход через Telegram: данные виджета проверяет функция Supabase telegram-auth, она возвращает одноразовый токен входа.
  async function signInTelegram(tgUser) {
    needSb();
    markRemember(true);
    let res;
    try {
      res = await fetch(cfg.SUPABASE_URL + '/functions/v1/telegram-auth', {
        method: 'POST', headers: { 'content-type': 'application/json', apikey: cfg.SUPABASE_ANON_KEY }, body: JSON.stringify(tgUser)
      });
    } catch (e) { throw new Error('Нет связи с сервером, проверьте интернет'); }
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.token_hash) {
      const raw = String(j.error || j.message || j.msg || '');
      let human;
      if (res.status === 404) human = 'На сервере нет функции telegram-auth';
      else if (/jwt/i.test(raw)) human = 'У функции telegram-auth включена проверка JWT — выключите Verify JWT в её настройках';
      else if (/signature/i.test(raw)) human = 'Сервер не принял подпись Telegram — проверьте секрет TELEGRAM_BOT_TOKEN (токен бота @slider_kz_bot)';
      else if (res.status >= 500) human = 'Ошибка на сервере при входе через Telegram';
      else human = 'Вход через Telegram не удался';
      throw new Error(human + ' (код ' + res.status + (raw ? ': ' + raw.slice(0, 120) : '') + ')');
    }
    const { error } = await sb.auth.verifyOtp({ token_hash: j.token_hash, type: 'magiclink' });
    if (error) throw new Error(ruError(error.message));
    return { user };
  }

  // Привязка Telegram к уже вошедшему аккаунту (например, зарегистрированному по почте).
  async function linkTelegram(tgUser) {
    needSb();
    const { data: sess } = await sb.auth.getSession();
    const token = sess.session && sess.session.access_token;
    if (!token) throw new Error('Нужно войти');
    let res;
    try {
      res = await fetch(cfg.SUPABASE_URL + '/functions/v1/telegram-auth', {
        method: 'POST', headers: { 'content-type': 'application/json', apikey: cfg.SUPABASE_ANON_KEY, 'x-link-token': token }, body: JSON.stringify(tgUser)
      });
    } catch (e) { throw new Error('Нет связи с сервером, проверьте интернет'); }
    const j = await res.json().catch(() => ({}));
    if (res.status === 409) throw new Error('Этот Telegram уже привязан к другому аккаунту');
    if (!res.ok || !j.linked) throw new Error('Не удалось привязать Telegram (код ' + res.status + (j.error ? ': ' + j.error : '') + ')');
    const { data } = await sb.auth.refreshSession();
    setUser(fromSb(data && data.user));
  }

  async function signOut() {
    if (MODE === 'supabase') await sb.auth.signOut(); else ls.del('sl.session');
    ls.del('sl.noremember');
    setUser(null);
  }

  async function resetPassword(email, captchaToken) {
    needSb();
    email = (email || '').trim().toLowerCase();
    if (!validEmail(email)) throw new Error('Неверный адрес почты');
    if (MODE !== 'supabase') throw new Error('В демо-режиме восстановление пароля недоступно: аккаунт хранится только в этом браузере');
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname.replace(/[^/]*$/, '') + 'account.html', captchaToken });
    if (error) throw new Error(ruError(error.message));
  }

  async function updateProfile({ name }) {
    if (!user) throw new Error('Нужно войти');
    name = (name || '').trim(); if (!name) throw new Error('Введите имя');
    if (MODE === 'supabase') {
      const { data, error } = await sb.auth.updateUser({ data: { name } });
      if (error) throw new Error(ruError(error.message));
      setUser(fromSb(data.user));
    } else {
      const users = ls.get('sl.users', {}); users[user.email].name = name; ls.set('sl.users', users);
      setUser(publicLocal(user.email, users[user.email]));
    }
  }

  function smallDataUrl(blob, size) {
    return new Promise((res, rej) => {
      const u = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = c.height = size;
        c.getContext('2d').drawImage(img, 0, 0, size, size);
        URL.revokeObjectURL(u);
        res(c.toDataURL('image/jpeg', 0.75));
      };
      img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('картинка не открылась')); };
      img.src = u;
    });
  }

  // Аватарка: blob (уже обрезанный и уменьшенный) или null — удалить свою и вернуться к фото из Telegram / инициалам.
  async function setAvatar(blob) {
    if (!user) throw new Error('Нужно войти');
    if (MODE === 'supabase') {
      needSb();
      const path = user.id + '/avatar.jpg';
      let url = null;
      if (blob) {
        const up = await sb.storage.from('avatars').upload(path, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '3600' });
        if (!up.error) url = sb.storage.from('avatars').getPublicUrl(path).data.publicUrl + '?v=' + Date.now();
        else if (/bucket not found|row-level security|policy|not found|unauthorized/i.test(up.error.message)) {
          // Хранилище в Supabase не настроено — сохраняем маленькую копию (96×96) прямо в профиле.
          url = await smallDataUrl(blob, 96);
        } else throw new Error(ruError(up.error.message));
      } else {
        try { await sb.storage.from('avatars').remove([path]); } catch (e) { /* хранилища может не быть */ }
      }
      const { data, error } = await sb.auth.updateUser({ data: { custom_avatar: url } });
      if (error) throw new Error(ruError(error.message));
      setUser(fromSb(data.user));
      return;
    }
    const users = ls.get('sl.users', {});
    users[user.email].avatar = blob ? await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); }) : null;
    ls.set('sl.users', users);
    setUser(publicLocal(user.email, users[user.email]));
  }

  async function changePassword({ current, next }) {
    if (!user) throw new Error('Нужно войти');
    if ((next || '').length < 8) throw new Error('Новый пароль — минимум 8 символов');
    if (MODE === 'supabase') {
      const { error } = await sb.auth.updateUser({ password: next });
      if (error) throw new Error(ruError(error.message));
      return;
    }
    const users = ls.get('sl.users', {}); const u = users[user.email];
    if ((await hash(current || '', u.salt)) !== u.hash) throw new Error('Текущий пароль неверный');
    u.salt = rnd(); u.hash = await hash(next, u.salt); ls.set('sl.users', users);
  }

  function ruError(m) {
    const map = [
      [/invalid login credentials/i, 'Неверная почта или пароль'],
      [/email not confirmed/i, 'Подтвердите почту — мы отправили письмо со ссылкой'],
      [/already registered|already exists/i, 'Такой аккаунт уже есть — войдите'],
      [/password should be at least/i, 'Пароль слишком короткий'],
      [/rate limit|too many/i, 'Слишком много попыток, попробуйте через минуту'],
      [/failed to fetch|network/i, 'Нет связи с сервером, проверьте интернет'],
      [/provider is not enabled/i, 'Этот способ входа не включён в настройках Supabase'],
      [/invalid api key|no api key|apikey/i, 'Ошибка настройки сайта: неверный ключ Supabase'],
      [/signups not allowed/i, 'Регистрация временно закрыта'],
      [/bucket not found/i, 'Хранилище аватарок ещё не настроено в Supabase'],
      [/row-level security|violates.*policy|unauthorized/i, 'Нет доступа к хранилищу аватарок — проверьте настройки Supabase'],
      [/payload too large|exceeded the maximum/i, 'Картинка слишком большая'],
      [/captcha/i, null]
    ];
    for (const [re, t] of map) if (re.test(m)) {
      if (t !== null) return t;
      const why = (m.match(/\(([^)]+)\)/) || [])[1] || '';
      const human = {
        'invalid-input-response': 'ответ капчи не подходит к секретному ключу в Supabase (ключи от разных аккаунтов hCaptcha?)',
        'invalid-or-already-seen-response': 'капча уже использована — пройдите её ещё раз',
        'sitekey-secret-mismatch': 'Site Key и секретный ключ от разных аккаунтов hCaptcha',
        'invalid-input-secret': 'неверный секретный ключ hCaptcha в Supabase',
        'missing-input-response': 'капча не пройдена'
      }[why];
      return 'Проверка капчи не пройдена' + (human ? ': ' + human : '') + (why ? ' [' + why + ']' : '');
    }
    return m;
  }

  /* ---------- данные пользователя (сохранённые промпты и презентации) ---------- */
  const Store = {
    async list(kind) {
      if (!user) return [];
      needSb();
      if (MODE === 'supabase') {
        let q = sb.from('items').select('*').order('updated_at', { ascending: false });
        if (kind) q = q.eq('kind', kind);
        const { data, error } = await q;
        if (error) throw new Error(ruError(error.message));
        return data;
      }
      const all = ls.get('sl.items.' + user.id, []);
      return all.filter(i => !kind || i.kind === kind).sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
    },
    async get(id) {
      if (!user) return null;
      if (MODE === 'supabase') {
        const { data, error } = await sb.from('items').select('*').eq('id', id).maybeSingle();
        if (error) throw new Error(ruError(error.message));
        return data;
      }
      return ls.get('sl.items.' + user.id, []).find(i => i.id === id) || null;
    },
    async save(item) {
      if (!user) throw new Error('Войдите, чтобы сохранять');
      const now = new Date().toISOString();
      if (MODE === 'supabase') {
        const row = { kind: item.kind, title: item.title, data: item.data, updated_at: now, user_id: user.id };
        const q = item.id ? sb.from('items').update(row).eq('id', item.id).select().single() : sb.from('items').insert(row).select().single();
        const { data, error } = await q;
        if (error) throw new Error(ruError(error.message));
        return data;
      }
      const key = 'sl.items.' + user.id;
      const all = ls.get(key, []);
      let rec = item.id && all.find(i => i.id === item.id);
      if (rec) Object.assign(rec, { title: item.title, data: item.data, updated_at: now });
      else { rec = { id: rnd(), kind: item.kind, title: item.title, data: item.data, created_at: now, updated_at: now }; all.push(rec); }
      ls.set(key, all);
      return rec;
    },
    async remove(id) {
      if (!user) return;
      if (MODE === 'supabase') {
        const { error } = await sb.from('items').delete().eq('id', id);
        if (error) throw new Error(ruError(error.message));
        return;
      }
      const key = 'sl.items.' + user.id;
      ls.set(key, ls.get(key, []).filter(i => i.id !== id));
    }
  };

  (async () => {
    try { if (MODE === 'supabase') await initSupabase(); else initLocal(); }
    catch (e) { console.error(e); }
    readyResolve(); emit();
  })();

  global.Auth = {
    mode: MODE, ready,
    get user() { return user; },
    onChange(fn) { listeners.push(fn); },
    signUp, signIn, signInGoogle, signInTelegram, linkTelegram, signOut, setAvatar,
    // Записывает действие пользователя (для статистики и розыгрышей). Ошибки молча игнорируются.
    async track(kind, meta) {
      const track = this.track;
      try {
        if (MODE !== 'supabase' || !sb || !user) return;
        const day = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Almaty' });
        const key = 'sl.visit.' + user.id;
        if (kind === 'visit') {
          if (ls.get(key, '') === day || track.busy) return;
          track.busy = true;
        }
        const { error } = await sb.from('activity').insert({ kind, meta: meta || {} });
        if (kind === 'visit') { track.busy = false; if (!error) ls.set(key, day); }
      } catch (e) { /* таблицы может не быть — не мешаем работе сайта */ }
    },
    async accessToken() { if (MODE !== 'supabase' || !sb) return null; const { data } = await sb.auth.getSession(); return data.session ? data.session.access_token : null; },
    get supabaseUrl() { return cfg.SUPABASE_URL; }, get anonKey() { return cfg.SUPABASE_ANON_KEY; }, resetPassword, updateProfile, changePassword,
    async setNewPassword(p) {
      if ((p || '').length < 8) throw new Error('Пароль — минимум 8 символов');
      const { error } = await sb.auth.updateUser({ password: p }); if (error) throw new Error(ruError(error.message));
    }
  };
  global.Store = Store;
})(window);
