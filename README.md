# Слайдер — презентации и промпты для учёбы

Сайт: https://bananafun.github.io/

- `index.html` — главная
- `presentation.html` — генератор презентаций (.pptx / PDF)
- `prompts.html` — конструктор промптов: анкеты с ветвлением для презентаций, рефератов, докладов, эссе и курсовых
- `account.html` — личный кабинет: профиль, пароль, сохранённые промпты и презентации

## Подключение Supabase (настоящие аккаунты)

Пока `js/config.js` пустой, сайт работает в **демо-режиме**: аккаунты и сохранённое живут только в браузере.

1. Зарегистрируйтесь на https://supabase.com → **New project** (бесплатный тариф).
2. **SQL Editor → New query** → вставьте содержимое `supabase.sql` → **Run**.
3. **Authentication → URL Configuration**: Site URL = `https://bananafun.github.io`, в Redirect URLs добавьте `https://bananafun.github.io/**`.
4. (Необязательно) **Authentication → Providers → Google** — включить вход через Google.
5. **Project Settings → API**: скопируйте **Project URL** и ключ **anon public** в `js/config.js`:

```js
window.SITE_CONFIG = {
  SUPABASE_URL: 'https://xxxx.supabase.co',
  SUPABASE_ANON_KEY: 'eyJ...'
};
```

Ключ `anon` публичный — его можно хранить в коде; доступ к данным защищён политиками RLS из `supabase.sql` (каждый видит только свои записи). Ключ `service_role` в сайт **не вставлять**.
