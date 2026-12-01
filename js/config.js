/* Настройки Supabase. Если поля пустые, сайт работает в демо-режиме: аккаунты хранятся только в этом браузере.
 * Как заполнить — см. README.md («Подключение Supabase»). Ключ anon публичный, его можно хранить в коде. */
window.SITE_CONFIG = {
  SUPABASE_URL: 'https://xbwrjnvtqvvalitlwyio.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_O2K06Uthgwj3FHPfF1e_rA_eW3oGJsK',
  // true — показать кнопку «Войти через Google» (сначала включите Google в Supabase: Authentication → Providers)
  GOOGLE_LOGIN: false,
  // Имя Telegram-бота для входа через Telegram (без @), например 'slider_login_bot'. Пусто — кнопки нет. См. README.
  TELEGRAM_BOT: '',
  // Контакты на главной (пустые не показываются)
  CONTACTS: {
    telegram: '',   // имя без @, например 'slider_support'
    email: '',      // например 'help@example.com'
    whatsapp: '',   // номер в формате 77011234567
    instagram: ''   // имя без @
  }
};
