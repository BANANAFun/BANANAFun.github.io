/* Настройки Supabase. Если поля пустые, сайт работает в демо-режиме: аккаунты хранятся только в этом браузере.
 * Как заполнить — см. README.md («Подключение Supabase»). Ключ anon публичный, его можно хранить в коде. */
window.SITE_CONFIG = {
  SUPABASE_URL: 'https://xbwrjnvtqvvalitlwyio.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_O2K06Uthgwj3FHPfF1e_rA_eW3oGJsK',
  // true — показать кнопку «Войти через Google» (сначала включите Google в Supabase: Authentication → Providers)
  GOOGLE_LOGIN: false,
  // Имя Telegram-бота для входа через Telegram (без @), например 'slider_login_bot'. Пусто — кнопки нет. См. README.
  TELEGRAM_BOT: 'slider_kz_bot',
  // Ключ Cloudflare Turnstile (капча «Я не робот»). Пусто — простая встроенная проверка. См. README.
  TURNSTILE_SITE_KEY: '',
  // Публичный Site Key hCaptcha (капча включена в Supabase: Authentication → Attack Protection)
  HCAPTCHA_SITE_KEY: '97bc9f56-137a-4ad8-9d36-db70125ecaa6',
  // Контакты на главной (пустые не показываются)
  CONTACTS: {
    telegram: 'BANAN4UN',   // автор, по всем вопросам (имя без @)
    telegramQr: 'img/tg-qr.png',
    email: '',      // например 'help@example.com'
    whatsapp: '',   // номер в формате 77011234567
    instagram: ''   // имя без @
  }
};
