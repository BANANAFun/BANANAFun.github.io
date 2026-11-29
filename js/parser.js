/* Разбор текстового формата презентации в модель слайдов.
 *
 * Формат:
 *   ## Заголовок слайда [тип]
 *   - пункт
 *   > заметки докладчика
 *
 * Типы: список, текст, колонки, цифры, цитата, этапы, таблица, раздел, источники.
 */
(function (global) {
  'use strict';

  const TYPE_ALIASES = {
    'список': 'bullets', 'пункты': 'bullets', 'bullets': 'bullets', 'list': 'bullets',
    'текст': 'text', 'абзац': 'text', 'text': 'text',
    'колонки': 'columns', 'сравнение': 'columns', 'columns': 'columns', 'compare': 'columns',
    'цифры': 'stats', 'факты': 'stats', 'статистика': 'stats', 'stats': 'stats', 'numbers': 'stats',
    'цитата': 'quote', 'quote': 'quote',
    'этапы': 'timeline', 'хронология': 'timeline', 'шаги': 'timeline', 'timeline': 'timeline', 'steps': 'timeline',
    'таблица': 'table', 'table': 'table',
    'раздел': 'section', 'section': 'section',
    'источники': 'sources', 'литература': 'sources', 'sources': 'sources',
    'финал': 'end', 'end': 'end', 'спасибо': 'end'
  };

  const BULLET_RE = /^\s*(?:[-*•–—]|\d{1,2}[.)])\s+(.*)$/;
  const NOTE_RE = /^\s*>\s?(.*)$/;
  const NOTE_WORD_RE = /^\s*(?:заметки|заметка|текст выступления|речь|notes?)\s*[:：]\s*(.*)$/i;

  function cleanInline(s) {
    return s
      .replace(/`([^`]+)`/g, '$1')
      .replace(/__([^_]+)__/g, '**$1**')
      .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1 ($2)')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function stripMd(s) {
    return cleanInline(s).replace(/\*\*/g, '').replace(/(^|\s)\*([^*]+)\*(?=\s|$|[.,;:])/g, '$1$2');
  }

  function parseHeading(raw) {
    let title = raw.trim();
    let type = null;
    const tag = title.match(/\s*[\[{(]\s*([A-Za-zА-Яа-яЁё ]+?)\s*[\]})]\s*$/);
    if (tag && TYPE_ALIASES[tag[1].toLowerCase().trim()]) {
      type = TYPE_ALIASES[tag[1].toLowerCase().trim()];
      title = title.slice(0, tag.index).trim();
    }
    // «Слайд 3. Введение», «Слайд 3: Введение», «3. Введение»
    title = title.replace(/^(?:слайд|slide)\s*№?\s*\d+\s*[.:)\-–—]?\s*/i, '');
    title = title.replace(/^\d{1,2}\s*[.)]\s+/, '');
    return { title: stripMd(title), type };
  }

  // Делим «значение — подпись»: сначала по тире с пробелами (чтобы «1–2%» не разрывалось), потом по двоеточию.
  function splitPair(item, maxLen) {
    const s = item.trim();
    let m = s.match(new RegExp('^(.{1,' + maxLen + '}?)\\s+[—–-]\\s+(.+)$'));
    if (!m) m = s.match(new RegExp('^(.{1,' + maxLen + '}?):\\s+(.+)$'));
    return m ? [stripMd(m[1]), stripMd(m[2])] : null;
  }
  function splitStat(item) {
    const m = splitPair(item, 24);
    if (m && /\d/.test(m[0])) return { value: m[0], label: m[1] };
    return null;
  }
  function splitTimeline(item) {
    const m = splitPair(item, 40);
    return m ? { when: m[0], what: m[1] } : { when: '', what: stripMd(item) };
  }

  function parseTableRow(line) {
    let s = line.trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|')) s = s.slice(0, -1);
    return s.split('|').map(c => stripMd(c));
  }

  function parse(text) {
    const lines = String(text || '')
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .filter(l => !/^\s*```/.test(l));

    const deck = { title: '', subtitle: '', slides: [] };
    let cur = null;
    let inNotes = false;

    function startSlide(heading, lineNo) {
      const h = parseHeading(heading);
      cur = { title: h.title, type: h.type, items: [], paras: [], groups: [], table: [], notes: [], line: lineNo };
      deck.slides.push(cur);
      inNotes = false;
    }

    lines.forEach((rawLine, idx) => {
      const line = rawLine.replace(/\t/g, '  ');
      if (!line.trim()) { inNotes = false; return; }

      const h1 = line.match(/^\s*#\s+(.+)$/);
      if (h1 && !deck.title && deck.slides.length === 0) {
        deck.title = stripMd(h1[1]).replace(/^(?:тема|презентация)\s*[:：]\s*/i, '');
        deck.titleLine = idx;
        return;
      }
      const h2 = line.match(/^\s*#{1,2}\s+(.+)$/);
      if (h2) { startSlide(h2[1], idx); return; }

      if (!cur) {
        // Строки до первого слайда — подзаголовок презентации.
        if (deck.title && !deck.subtitle && !NOTE_RE.test(line)) deck.subtitle = stripMd(line);
        return;
      }

      const note = line.match(NOTE_RE) || line.match(NOTE_WORD_RE);
      if (note) {
        const t = note[1].replace(/^\s*(?:заметки|текст выступления|notes?)\s*[:：]\s*/i, '');
        if (t.trim()) cur.notes.push(stripMd(t));
        inNotes = true;
        return;
      }
      if (inNotes && !BULLET_RE.test(line) && !/^\s*#/.test(line) && !/^\s*\|/.test(line)) {
        cur.notes.push(stripMd(line));
        return;
      }

      const h3 = line.match(/^\s*#{3,6}\s+(.+)$/);
      if (h3) { cur.groups.push({ title: stripMd(h3[1]), items: [] }); return; }

      if (/^\s*\|.*\|\s*$/.test(line)) {
        if (/^\s*\|?\s*:?-{2,}/.test(line.replace(/\|/g, '|'))) {
          if (/^[\s|:\-]+$/.test(line)) return; // разделитель заголовка
        }
        cur.table.push(parseTableRow(line));
        return;
      }

      const b = line.match(BULLET_RE);
      const content = cleanInline(b ? b[1] : line);
      const isSub = b && /^\s{2,}/.test(line);
      if (cur.groups.length) {
        const g = cur.groups[cur.groups.length - 1];
        if (b) g.items.push(content); else if (g.items.length) g.items[g.items.length - 1] += ' ' + content; else g.items.push(content);
      } else if (b) {
        if (isSub && cur.items.length) cur.items.push('  ' + content); else cur.items.push(content);
      } else {
        cur.paras.push(content);
      }
    });

    deck.slides.forEach(finalize);
    deck.slides = deck.slides.filter(s => s.title || s.items.length || s.paras.length || s.table.length || s.groups.length);
    return deck;
  }

  function finalize(s) {
    const t = s.title.toLowerCase();
    if (!s.type) {
      if (/литератур|источник|библиограф|references|sources/.test(t)) s.type = 'sources';
      else if (s.table.length >= 2) s.type = 'table';
      else if (s.groups.length >= 2) s.type = 'columns';
      else if (/^спасибо|благодарю за внимание|вопросы\??$/.test(t) && !s.items.length) s.type = 'end';
      else if (!s.items.length && s.paras.length) s.type = 'text';
      else s.type = 'bullets';
    }
    s.notes = s.notes.join(' ').trim();

    if (s.type === 'columns' && s.groups.length < 2) {
      // Колонки без ###: делим пункты пополам.
      const all = s.items.concat(s.paras);
      const half = Math.ceil(all.length / 2);
      s.groups = [{ title: '', items: all.slice(0, half) }, { title: '', items: all.slice(half) }];
    }
    if (s.type === 'stats') {
      s.stats = s.items.map(splitStat).filter(Boolean);
      if (s.stats.length < 2) s.type = 'bullets';
    }
    if (s.type === 'timeline') {
      s.steps = s.items.map(splitTimeline);
      if (s.steps.length < 2) s.type = 'bullets';
    }
    if (s.type === 'quote') {
      // «— Автор» парсер принимает за пункт списка: автор — последний пункт, если есть текст цитаты или пунктов больше одного.
      let author = '';
      let src = s.paras.slice();
      if (s.items.length && (s.paras.length || s.items.length > 1)) { author = stripMd(s.items[s.items.length - 1]); src = src.concat(s.items.slice(0, -1)); }
      else src = src.concat(s.items);
      const parts = [];
      src.forEach(p => {
        const m = p.match(/^(?:—|–|-)\s*(.+)$/);
        if (m) author = stripMd(m[1]); else parts.push(stripMd(p).replace(/^[«"“]|[»"”]$/g, ''));
      });
      s.quote = parts.join(' ');
      s.author = author;
      if (!s.quote) s.type = 'bullets';
    }
    if (s.type === 'table' && s.table.length < 2) s.type = 'bullets';
    if (s.type === 'sources') {
      s.items = s.items.concat(s.paras).map(x => x.replace(/^\d+[.)]\s*/, ''));
    }
    if (s.type === 'bullets' && !s.items.length && s.paras.length) s.type = 'text';
  }

  global.DeckParser = { parse, stripMd };
})(typeof window !== 'undefined' ? window : globalThis);
