# Слайдер — готовые промпты для учёбы

Сайт: https://bananafun.github.io/

- `index.html` — главная
- `prompts.html` — конструктор промптов: анкеты с ветвлением для рефератов, докладов, эссе, курсовых, презентаций и экзаменационных билетов
- `account.html` — личный кабинет: профиль, пароль, сохранённые промпты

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

## Вход через Telegram

1. В Telegram откройте **@BotFather** → `/newbot` → задайте имя и username бота (например, `slider_login_bot`). BotFather пришлёт **токен** — никому его не отправляйте.
2. Там же: `/setdomain` → выберите бота → отправьте `bananafun.github.io`.
3. В Supabase: **Edge Functions** → **Secrets** → добавьте `TELEGRAM_BOT_TOKEN` = токен бота.
4. В Supabase: **Edge Functions** → **Deploy a new function** → **Via Editor**, имя функции `telegram-auth`, вставьте код из `supabase/functions/telegram-auth/index.ts` → **Deploy**.
5. В настройках функции `telegram-auth` выключите **Verify JWT** (Enforce JWT verification): подпись Telegram проверяет сама функция.
6. В `js/config.js` укажите `TELEGRAM_BOT: 'имя_бота'` (без @).

## Контакты

Заполните `CONTACTS` в `js/config.js` — блок «Контакты» на главной появится автоматически.

## «Я не робот»

Сейчас работает встроенная проверка (галочка + ловушка для ботов). Для настоящей защиты: создайте бесплатный виджет Cloudflare Turnstile (dash.cloudflare.com → Turnstile, домен `bananafun.github.io`), впишите **Site Key** в `TURNSTILE_SITE_KEY` в `js/config.js`, а **Secret Key** — в Supabase: Authentication → Attack Protection → Enable CAPTCHA → Turnstile.

## Админ-панель (admin.html)

1. Supabase → **Edge Functions** → **Deploy a new function** → **Via Editor**, имя `admin-users`, код из `supabase/functions/admin-users/index.ts` → **Deploy**.
2. В настройках функции `admin-users` выключите **Verify JWT** (токен проверяет сама функция).
3. Откройте https://bananafun.github.io/admin.html, войдите — страница покажет **ваш ID**.
4. Supabase → **Edge Functions** → **Secrets**: `ADMIN_USER_IDS` = этот ID (несколько — через запятую).

## Android-приложение (download/slider.apk)

Исходники — `android/` (Trusted Web Activity: открывает сайт на весь экран через Chrome, без Chrome — во встроенном окне).
Ключ подписи `slider-release.keystore` и пароль хранятся у владельца, **не в репозитории**. Без этого ключа нельзя выпустить обновление, которое встанет поверх.
Сборка: `SLIDER_KEYSTORE=путь/к/slider-release.keystore SLIDER_KEYSTORE_PASS=пароль gradle assembleRelease` в папке `android/` (нужен Android SDK, `local.properties` с `sdk.dir`).
`.well-known/assetlinks.json` связывает приложение с сайтом (отпечаток SHA-256 ключа подписи).

## Безопасность

- RLS на всех таблицах: каждый пользователь видит только свои записи; служебные функции закрыты от вызова через API.
- Пределы размера данных (промпт до 256 КБ), не больше 300 записей активности в день на пользователя.
- Пароль от 8 символов, hCaptcha на входе/регистрации, подтверждение почты.
- CSP (Content-Security-Policy) на всех страницах, библиотека Supabase хранится на сайте (`js/vendor/`), без внешних CDN.
- Админ-функция проверяет вход и ID из секрета `ADMIN_USER_IDS`; вход через Telegram проверяет подпись бота.
