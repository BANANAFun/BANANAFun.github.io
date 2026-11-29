/* Промпт для нейросети и (по желанию) прямой вызов API по ключу пользователя. Ключ хранится только в браузере. */
(function (global) {
  'use strict';

  const LEVELS = {
    school: 'школьника (9–11 класс): простой язык, понятные примеры',
    college: 'студента колледжа: ясно, с практическими примерами',
    uni: 'студента вуза: научный стиль, термины, факты и источники',
    master: 'магистранта: глубокий анализ, научная полемика, актуальные исследования'
  };

  function buildPrompt(o) {
    const n = Math.max(5, Math.min(25, parseInt(o.slides, 10) || 10));
    const level = LEVELS[o.level] || LEVELS.uni;
    return [
      'Ты — опытный преподаватель и автор учебных презентаций. Подготовь содержание презентации.',
      '',
      'Тема: ' + (o.topic || '(укажи тему)'),
      o.subject ? 'Дисциплина: ' + o.subject : '',
      'Уровень: для ' + level + '.',
      'Количество слайдов с содержанием: ' + n + ' (титульный слайд и «Спасибо за внимание» добавятся автоматически — их НЕ пиши).',
      o.extra ? 'Требования преподавателя: ' + o.extra : '',
      '',
      'СТРУКТУРА:',
      '1. «Введение»: актуальность темы, цель и 2–4 задачи работы.',
      '2. Основная часть: раскрой тему по логике от общего к частному; каждый слайд — одна мысль.',
      '3. «Заключение»: выводы, которые прямо отвечают на задачи из введения.',
      '4. Последний слайд — «Список литературы» [источники]: 4–7 реальных источников по ГОСТ Р 7.0.100–2018 (книги, статьи, официальные сайты). Не выдумывай источники; если не уверен — укажи учебники и официальные ресурсы, которые точно существуют.',
      '',
      'ПРАВИЛА ТЕКСТА:',
      '- На слайде 3–5 пунктов, каждый пункт не длиннее 15–18 слов. Никакой «воды» и общих фраз.',
      '- Конкретика: факты, даты, цифры, имена, примеры. Не выдумывай статистику — используй только общеизвестные данные.',
      '- Для пунктов вида «понятие — пояснение» выделяй понятие так: **Понятие** — пояснение.',
      '- К КАЖДОМУ слайду добавь текст выступления (что говорить вслух, 50–100 слов) в строке, начинающейся с «>».',
      '- Используй разные типы слайдов: минимум один [цифры], один [колонки] или таблицу, и по возможности [этапы] или [цитата].',
      '',
      'ФОРМАТ ОТВЕТА — строго такой, без пояснений до и после, без нумерации слайдов:',
      '',
      '# Название презентации',
      'Короткий подзаголовок',
      '',
      '## Заголовок слайда',
      '- пункт',
      '- **Термин** — пояснение',
      '> Текст выступления к этому слайду.',
      '',
      '## Ключевые цифры [цифры]',
      '- 75% — что означает это число',
      '- 1,2 млн — что означает это число',
      '- 1991 — что произошло',
      '> Текст выступления.',
      '',
      '## Сравнение [колонки]',
      '### Первая сторона',
      '- пункт',
      '### Вторая сторона',
      '- пункт',
      '> Текст выступления.',
      '',
      '## Этапы развития [этапы]',
      '- 1900 — событие',
      '- 1950 — событие',
      '- 2000 — событие',
      '> Текст выступления.',
      '',
      '## Цитата [цитата]',
      'Текст известной цитаты',
      '— Автор',
      '> Текст выступления.',
      '',
      '## Таблица сравнения',
      '| Критерий | Вариант А | Вариант Б |',
      '|---|---|---|',
      '| ... | ... | ... |',
      '> Текст выступления.',
      '',
      '## Список литературы [источники]',
      '1. Автор И. О. Название. — Город : Издательство, Год. — N с.',
      '',
      'Пиши на ' + (o.lang === 'en' ? 'английском' : o.lang === 'kz' ? 'казахском' : 'русском') + ' языке.'
    ].filter(l => l !== '').join('\n').replace(/\nСТРУКТУРА/, '\n\nСТРУКТУРА').replace(/\nПРАВИЛА/, '\n\nПРАВИЛА').replace(/\nФОРМАТ/, '\n\nФОРМАТ');
  }

  const PROVIDERS = {
    anthropic: { name: 'Anthropic (Claude)', url: 'https://api.anthropic.com/v1/messages', model: 'claude-opus-5-5' },
    openrouter: { name: 'OpenRouter', url: 'https://openrouter.ai/api/v1/chat/completions', model: 'deepseek/deepseek-chat' },
    openai: { name: 'OpenAI', url: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4.1-mini' },
    deepseek: { name: 'DeepSeek', url: 'https://api.deepseek.com/chat/completions', model: 'deepseek-chat' },
    custom: { name: 'Другой (OpenAI-совместимый)', url: '', model: '' }
  };

  async function readSSE(res, onData) {
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') return;
        try { onData(JSON.parse(data)); } catch (e) { if (e && e.userFacing) throw e; }
      }
    }
  }

  async function generate(cfg, prompt, onText, signal) {
    const p = PROVIDERS[cfg.provider] || PROVIDERS.custom;
    const url = cfg.url || p.url;
    const model = cfg.model || p.model;
    if (!cfg.key) throw new Error('Укажите API-ключ.');
    if (!url || !model) throw new Error('Укажите адрес API и модель.');
    let full = '';
    const push = t => { if (t) { full += t; onText(full); } };

    if (cfg.provider === 'anthropic') {
      const res = await fetch(url, {
        method: 'POST', signal,
        headers: {
          'content-type': 'application/json',
          'x-api-key': cfg.key,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true'
        },
        body: JSON.stringify({ model, max_tokens: 16000, stream: true, messages: [{ role: 'user', content: prompt }] })
      });
      if (!res.ok) throw new Error(await errText(res));
      await readSSE(res, ev => {
        if (ev.type === 'content_block_delta' && ev.delta && ev.delta.type === 'text_delta') push(ev.delta.text);
        else if (ev.type === 'message_delta' && ev.delta && ev.delta.stop_reason === 'refusal') {
          const e = new Error('Модель отказалась выполнять запрос. Попробуйте переформулировать тему.'); e.userFacing = true; throw e;
        } else if (ev.type === 'error') {
          const e = new Error((ev.error && ev.error.message) || 'Ошибка API'); e.userFacing = true; throw e;
        }
      });
    } else {
      const res = await fetch(url, {
        method: 'POST', signal,
        headers: { 'content-type': 'application/json', 'authorization': 'Bearer ' + cfg.key },
        body: JSON.stringify({ model, stream: true, temperature: 0.6, messages: [{ role: 'user', content: prompt }] })
      });
      if (!res.ok) throw new Error(await errText(res));
      await readSSE(res, ev => {
        const c = ev.choices && ev.choices[0];
        if (c && c.delta && c.delta.content) push(c.delta.content);
        if (ev.error) { const e = new Error(ev.error.message || 'Ошибка API'); e.userFacing = true; throw e; }
      });
    }
    return full;
  }

  async function errText(res) {
    let msg = 'HTTP ' + res.status;
    try { const j = await res.json(); msg += ': ' + ((j.error && (j.error.message || j.error)) || JSON.stringify(j)); } catch (e) { /* ignore */ }
    if (res.status === 401 || res.status === 403) msg += ' — проверьте ключ.';
    return msg;
  }

  global.DeckAI = { buildPrompt, generate, PROVIDERS };
})(typeof window !== 'undefined' ? window : globalThis);
