/* Вёрстка: модель презентации + тема → слайды из абсолютно позиционированных элементов (в дюймах).
 * Один и тот же результат рисуется в предпросмотре (render.js) и пишется в PPTX (pptx.js),
 * поэтому то, что видно на экране, совпадает с файлом.
 */
(function (global) {
  'use strict';

  const W = 13.333, H = 7.5;
  const CX = 0.75, CW = W - 1.5;
  const CY = 1.95, CH = 4.6;

  /* ---------- измерение текста ---------- */
  const FONT_STACKS = {
    'Calibri': "'Calibri','Carlito','Segoe UI',Arial,sans-serif",
    'Cambria': "'Cambria','Caladea','Georgia','Times New Roman',serif",
    'Arial': "Arial,'Liberation Sans',Helvetica,sans-serif",
    'Times New Roman': "'Times New Roman','Liberation Serif',Times,serif"
  };
  function fontStack(name) { return FONT_STACKS[name] || ("'" + name + "',sans-serif"); }

  let ctx = null;
  const cache = new Map();
  function measure(text, font, size, bold, italic) {
    const key = font + '|' + (bold ? 1 : 0) + (italic ? 1 : 0) + '|' + text;
    let w100 = cache.get(key);
    if (w100 === undefined) {
      if (!ctx && typeof document !== 'undefined') ctx = document.createElement('canvas').getContext('2d');
      if (ctx) {
        ctx.font = (italic ? 'italic ' : '') + (bold ? '700 ' : '400 ') + '100px ' + fontStack(font);
        w100 = ctx.measureText(text).width;
      } else {
        w100 = text.length * (bold ? 55 : 50);
      }
      cache.set(key, w100);
    }
    return w100 * size / 100;
  }

  /* ---------- форматированный текст ---------- */
  function runs(text, extra) {
    const out = [];
    String(text).split(/(\*\*[^*]+\*\*)/).forEach(part => {
      if (!part) return;
      const m = part.match(/^\*\*([^*]+)\*\*$/);
      out.push(Object.assign({ t: m ? m[1] : part.replace(/\*\*/g, ''), b: !!m }, extra || {}));
    });
    return out.length ? out : [{ t: '' }];
  }
  function plain(text) { return String(text).replace(/\*\*/g, ''); }

  function countLines(paraRuns, widthPt, font, size, bold, italic) {
    const tokens = [];
    paraRuns.forEach(r => {
      String(r.t).split(/(\s+)/).forEach(tok => { if (tok) tokens.push({ t: tok, b: r.b || bold, i: r.i || italic }); });
    });
    let lines = 1, x = 0;
    const spaceW = measure(' ', font, size, bold, italic);
    tokens.forEach(tok => {
      if (/^\s+$/.test(tok.t)) { if (x > 0) x += spaceW; return; }
      const w = measure(tok.t, font, size, tok.b, tok.i);
      if (x > 0 && x + w > widthPt) { lines++; x = 0; }
      if (w > widthPt) { lines += Math.floor(w / widthPt); x = w % widthPt; } else x += w;
    });
    return lines;
  }

  function textHeight(el, size) {
    const wPt = el.w * 72 * 0.95;
    let total = 0;
    el.paras.forEach((p, i) => {
      const ps = size * (p.scale || 1);
      const indent = paraIndent(p, ps);
      const n = countLines(p.runs, wPt - indent, el.font, ps, p.bold !== undefined ? p.bold : el.bold, el.italic);
      total += n * ps * (el.lineH || 1.15);
      if (i < el.paras.length - 1) total += ps * (p.after !== undefined ? p.after : (el.after || 0));
    });
    return total;
  }
  function paraIndent(p, ps) {
    if (!p.bullet) return (p.level || 0) * ps * 1.3;
    return ps * (p.bullet === 'num' ? 1.6 : 1.1) + (p.level || 0) * ps * 1.3;
  }

  function fit(el) {
    const hPt = el.h * 72;
    let s = el.max;
    while (s > el.min && textHeight(el, s) > hPt) s -= 0.5;
    el.size = s;
    el.overflow = textHeight(el, s) > hPt + 1;
    return el;
  }
  function fitGroup(els) {
    els.forEach(fit);
    const s = Math.min.apply(null, els.map(e => e.size));
    els.forEach(e => { e.size = s; });
    return els;
  }

  /* ---------- конструкторы элементов ---------- */
  function rect(x, y, w, h, fill, o) { return Object.assign({ kind: 'rect', x, y, w, h, fill }, o || {}); }
  function ellipse(x, y, w, h, fill, o) { return Object.assign({ kind: 'ellipse', x, y, w, h, fill }, o || {}); }
  function line(x1, y1, x2, y2, color, wPt) { return { kind: 'line', x: x1, y: y1, w: x2 - x1, h: y2 - y1, color, lw: wPt || 1 }; }
  function text(x, y, w, h, paras, o) {
    const el = Object.assign({
      kind: 'text', x, y, w, h, paras, font: 'Calibri', color: '000000', align: 'l', valign: 't',
      lineH: 1.15, min: 10, max: 24, after: 0.35
    }, o || {});
    return el;
  }
  function P(t, o) { return Object.assign({ runs: Array.isArray(t) ? t : runs(t) }, o || {}); }

  /* ---------- общие части слайдов ---------- */
  function decorContent(T, els) {
    if (T.decor === 'side') {
      els.push(rect(0, 0, 0.16, H, T.accent));
    } else if (T.decor === 'corner') {
      els.push(ellipse(W - 1.6, -1.3, 3.0, 3.0, T.accent, { alpha: 0.12 }));
      els.push(ellipse(W - 0.9, 0.9, 1.1, 1.1, T.accent2, { alpha: 0.18 }));
    }
  }

  function header(T, title, els) {
    const t = fit(text(CX, 0.45, CW - (T.decor === 'corner' ? 1.2 : 0), 1.15, [P(plain(title))], {
      font: T.titleFont, color: T.decor === 'side' ? T.accent : T.text, bold: true,
      max: 34, min: 22, lineH: 1.05, valign: 'b', isTitle: true
    }));
    els.push(t);
    if (T.decor === 'line') {
      els.push(line(CX, 1.72, W - CX, 1.72, 'D0D0D0', 0.75));
      els.push(rect(CX, 1.69, 0.9, 0.06, T.accent2));
    } else if (T.decor === 'side') {
      els.push(rect(CX, 1.7, 0.9, 0.05, T.accent2));
    } else {
      els.push(rect(CX, 1.7, 0.9, 0.08, T.accent));
    }
  }

  function footer(T, meta, num, opts, els) {
    if (!opts.numbers) return;
    const label = plain(meta.topic || '');
    if (label) {
      els.push(fit(text(CX, 6.92, 9, 0.32, [P(label)], {
        font: T.bodyFont, color: T.muted, max: 10, min: 8, lineH: 1, valign: 'ctr', wrapOne: true
      })));
    }
    els.push(text(W - CX - 1, 6.92, 1, 0.32, [P(String(num))], {
      font: T.bodyFont, color: T.decor === 'minimal' ? T.text : T.accent, bold: true, max: 12, min: 12, size: 12, align: 'r', valign: 'ctr', lineH: 1
    }));
  }

  function card(T, x, y, w, h, els, o) {
    els.push(rect(x, y, w, h, T.surface, Object.assign({
      radius: 0.12, lineColor: T.cardLine || null
    }, o || {})));
  }

  function bulletParas(items, extra) {
    return items.map(it => {
      const sub = /^\s{2,}/.test(it);
      return P(it.trim(), Object.assign({ bullet: 'dot', level: sub ? 1 : 0, scale: sub ? 0.88 : 1 }, extra || {}));
    });
  }

  function splitHead(item) {
    let m = item.match(/^\*\*(.+?)\*\*\s*[—–:\-]?\s*(.*)$/);
    if (m) return { head: m[1].replace(/[:：]$/, ''), body: m[2] };
    m = item.match(/^([^—–:]{2,48}?)\s*(?:\s[—–]\s|:\s)\s*(.+)$/);
    if (m) return { head: m[1], body: m[2] };
    return { head: '', body: item };
  }

  /* ---------- типы слайдов ---------- */
  function slideTitle(T, meta, deck, els) {
    const work = (meta.workType || 'Презентация') + (meta.subject ? ' по дисциплине «' + meta.subject + '»' : '');
    const metaLines = [];
    if (meta.student) metaLines.push([{ t: 'Выполнил(а): ', b: true }, { t: meta.student + (meta.group ? ', гр. ' + meta.group : '') }]);
    else if (meta.group) metaLines.push([{ t: 'Группа: ', b: true }, { t: meta.group }]);
    if (meta.teacher) metaLines.push([{ t: 'Преподаватель: ', b: true }, { t: meta.teacher }]);
    const place = [meta.city, meta.year].filter(Boolean).join(', ');
    const title = plain(deck.title || meta.topic || 'Тема презентации');
    const subtitle = plain(deck.subtitle || '');

    let x = 0.85, w = 7.7, onPanel = false;
    let titleColor = T.text, textColor = T.text, muted = T.muted, kicker = T.accent;
    let bg = T.bg;

    if (T.decor === 'side') {
      titleColor = T.accent; kicker = T.accent2;
      els.push(rect(8.95, 0, W - 8.95, H, T.accent));
      els.push(ellipse(9.6, 0.9, 4.6, 4.6, 'FFFFFF', { alpha: 0.08 }));
      els.push(ellipse(10.9, 3.7, 3.4, 3.4, 'FFFFFF', { alpha: 0.07 }));
      els.push(rect(8.95, 0, 0.08, H, T.accent2));
      onPanel = true;
    } else if (T.decor === 'band') {
      bg = T.accent; titleColor = T.onAccent; textColor = T.onAccent; muted = T.onAccent; kicker = T.onAccent; w = 11.6;
      els.push(rect(0, 5.25, W, H - 5.25, T.bg));
      els.push(rect(0, 5.25, W, 0.08, T.accent2));
    } else if (T.decor === 'corner') {
      els.push(ellipse(8.9, -2.2, 6.8, 6.8, T.accent, { alpha: 0.14 }));
      els.push(ellipse(10.6, 3.9, 3.2, 3.2, T.accent2, { alpha: 0.16 }));
      els.push(ellipse(-1.2, 5.6, 2.6, 2.6, T.accent, { alpha: 0.10 }));
      kicker = T.decor === 'corner' && T.dark ? T.accent2 : T.accent;
      w = 9.4;
    } else { // line
      w = 10.5;
    }

    if (meta.institution) {
      els.push(fit(text(x, 0.55, w, 0.75, [P(meta.institution)], {
        font: T.bodyFont, color: muted, max: 14, min: 10, lineH: 1.1
      })));
    }
    if (T.decor === 'line') els.push(rect(x, 1.85, 1.6, 0.1, T.accent2));
    els.push(fit(text(x, 2.0, w, 0.5, [P(work)], {
      font: T.bodyFont, color: kicker, bold: true, max: 16, min: 11, lineH: 1.1, valign: 'b'
    })));
    const titleH = subtitle ? 2.0 : 2.5;
    els.push(fit(text(x, 2.6, w, titleH, [P(title)], {
      font: T.titleFont, color: titleColor, bold: true, max: 46, min: 24, lineH: 1.02, isTitle: true
    })));
    if (subtitle) {
      els.push(fit(text(x, 4.65, w, 0.55, [P(subtitle)], {
        font: T.bodyFont, color: muted, max: 20, min: 12, lineH: 1.1
      })));
    }
    const bottomColor = T.decor === 'band' ? T.text : T.text;
    if (metaLines.length) {
      els.push(fit(text(x, 5.6, onPanel ? 7.8 : 8.5, 1.1, metaLines.map(r => P(r, { after: 0.25 })), {
        font: T.bodyFont, color: bottomColor, max: 15, min: 10, lineH: 1.2
      })));
    }
    if (place) {
      els.push(fit(text(onPanel ? 9.4 : W - 4.35, 6.55, onPanel ? 3.5 : 3.6, 0.45, [P(place)], {
        font: T.bodyFont, color: onPanel ? T.onAccent : T.muted, max: 14, min: 10, align: 'r', valign: 'b', lineH: 1
      })));
    }
    return { bg };
  }

  function slideSection(T, s, idx, els) {
    const fg = T.onAccent;
    els.push(ellipse(W - 4.2, -1.0, 6.0, 6.0, 'FFFFFF', { alpha: 0.07 }));
    els.push(text(0.85, 1.25, 6, 2.2, [P(String(idx).padStart(2, '0'))], {
      font: T.titleFont, color: fg, bold: true, size: 120, max: 120, min: 120, lineH: 1, alpha: 0.35, valign: 'b'
    }));
    els.push(fit(text(0.85, 3.55, 10.8, 2.2, [P(plain(s.title))], {
      font: T.titleFont, color: fg, bold: true, max: 44, min: 26, lineH: 1.05, isTitle: true
    })));
    const sub = s.items.concat(s.paras).join(' ');
    if (sub) els.push(fit(text(0.85, 5.8, 10.8, 0.9, [P(sub)], { font: T.bodyFont, color: fg, max: 18, min: 12 })));
    return { bg: T.accent };
  }

  function slideEnd(T, s, meta, els) {
    const fg = T.onAccent;
    els.push(ellipse(-1.5, 3.6, 5.5, 5.5, 'FFFFFF', { alpha: 0.07 }));
    els.push(ellipse(W - 3.2, -1.4, 4.8, 4.8, 'FFFFFF', { alpha: 0.06 }));
    const title = s && s.title ? s.title : 'Спасибо за внимание!';
    els.push(fit(text(1.2, 2.2, W - 2.4, 1.9, [P(plain(title))], {
      font: T.titleFont, color: fg, bold: true, max: 54, min: 30, align: 'ctr', valign: 'ctr', lineH: 1.05, isTitle: true
    })));
    const sub = s ? s.items.concat(s.paras) : [];
    const lines = sub.length ? sub : ['Готов(а) ответить на ваши вопросы'];
    els.push(fit(text(1.2, 4.2, W - 2.4, 1.0, lines.map(l => P(l)), {
      font: T.bodyFont, color: fg, max: 22, min: 13, align: 'ctr', after: 0.2
    })));
    if (meta.student) {
      els.push(fit(text(1.2, 6.2, W - 2.4, 0.45, [P(meta.student)], {
        font: T.bodyFont, color: fg, max: 14, min: 10, align: 'ctr', alpha: 0.8
      })));
    }
    return { bg: T.accent };
  }

  function slideBullets(T, s, els) {
    const items = s.items;
    const hasSub = items.some(i => /^\s{2,}/.test(i));
    const total = items.reduce((a, b) => a + plain(b).length, 0);
    if (!hasSub && items.length >= 2 && items.length <= 4 && total <= items.length * 170) {
      return cardsGrid(T, items, els);
    }
    if (!hasSub && items.length > 7 && items.every(i => plain(i).length <= 80)) {
      const half = Math.ceil(items.length / 2);
      const gap = 0.6, cw = (CW - gap) / 2;
      fitGroup([
        text(CX, CY, cw, CH, bulletParas(items.slice(0, half)), { font: T.bodyFont, color: T.text, max: 22, min: 11, bulletColor: T.accent }),
        text(CX + cw + gap, CY, cw, CH, bulletParas(items.slice(half)), { font: T.bodyFont, color: T.text, max: 22, min: 11, bulletColor: T.accent })
      ]).forEach(e => els.push(e));
      return;
    }
    const paras = items.length ? bulletParas(items) : s.paras.map(p => P(p));
    if (s.paras.length && items.length) paras.unshift(P(s.paras[0], { after: 0.6 }));
    els.push(fit(text(CX, CY, CW, CH, paras, {
      font: T.bodyFont, color: T.text, max: 26, min: 11, bulletColor: T.accent, after: 0.45
    })));
  }

  function cardsGrid(T, items, els) {
    const n = items.length;
    const grid = n === 4 ? [2, 2] : [n, 1];
    const gap = 0.35;
    const cw = (CW - gap * (grid[0] - 1)) / grid[0];
    const ch = (CH - gap * (grid[1] - 1)) / grid[1];
    const heads = [], bodies = [];
    const compact = grid[1] > 1;
    items.forEach((it, i) => {
      const col = i % grid[0], row = Math.floor(i / grid[0]);
      const x = CX + col * (cw + gap), y = CY + row * (ch + gap);
      card(T, x, y, cw, ch, els);
      const pad = 0.3, d = 0.52;
      els.push(ellipse(x + pad, y + pad, d, d, T.accent));
      els.push(text(x + pad, y + pad, d, d, [P(String(i + 1))], {
        font: T.bodyFont, color: T.onAccent, bold: true, size: 16, max: 16, min: 16, align: 'ctr', valign: 'ctr', lineH: 1
      }));
      const sh = splitHead(it);
      let by = y + pad + d + 0.25;
      if (sh.head) {
        const hx = compact ? x + pad + d + 0.22 : x + pad;
        const hy = compact ? y + pad - 0.02 : y + pad + d + 0.2;
        const hw = compact ? cw - pad * 2 - d - 0.22 : cw - pad * 2;
        const h = text(hx, hy, hw, compact ? d + 0.04 : 0.85, [P(sh.head)], {
          font: T.bodyFont, color: T.text, bold: true, max: 24, min: 13, lineH: 1.08, valign: compact ? 'ctr' : 't'
        });
        heads.push(h); els.push(h);
        by = compact ? y + pad + d + 0.22 : hy + 0.95;
      }
      const b = text(x + pad, by, cw - pad * 2, y + ch - pad - by, [P(sh.body)], {
        font: T.bodyFont, color: sh.head ? T.muted : T.text, max: sh.head ? 20 : 24, min: 11, lineH: 1.2
      });
      bodies.push(b); els.push(b);
    });
    if (heads.length) fitGroup(heads);
    fitGroup(bodies);
  }

  function slideText(T, s, els) {
    const paras = s.paras.length ? s.paras : s.items;
    const total = paras.reduce((a, b) => a + plain(b).length, 0);
    if (paras.length <= 2 && total <= 260) {
      els.push(rect(CX, CY + 0.35, 0.09, CH - 1.0, T.accent2 && T.decor !== 'band' ? T.accent2 : T.accent));
      els.push(fit(text(CX + 0.45, CY + 0.2, CW - 1.2, CH - 0.7, paras.map(p => P(p)), {
        font: T.titleFont, color: T.text, max: 34, min: 18, lineH: 1.2, valign: 'ctr', after: 0.5
      })));
      return;
    }
    els.push(fit(text(CX, CY, CW, CH, paras.map(p => P(p)), {
      font: T.bodyFont, color: T.text, max: 22, min: 11, lineH: 1.25, after: 0.6, align: 'just'
    })));
  }

  function slideColumns(T, s, els) {
    const groups = s.groups.slice(0, 4);
    const n = groups.length;
    const gap = 0.35;
    const cw = (CW - gap * (n - 1)) / n;
    const heads = [], bodies = [];
    groups.forEach((g, i) => {
      const x = CX + i * (cw + gap);
      card(T, x, CY, cw, CH, els);
      let by = CY + 0.3;
      if (g.title) {
        const color = i % 2 === 1 && T.accent2 ? T.accent2 : T.accent;
        els.push(rect(x, CY, cw, 0.85, color, { radius: 0.12, topOnly: true }));
        const h = text(x + 0.3, CY + 0.08, cw - 0.6, 0.69, [P(g.title)], {
          font: T.bodyFont, color: T.onAccent, bold: true, max: 22, min: 12, valign: 'ctr', lineH: 1.05
        });
        heads.push(h); els.push(h);
        by = CY + 1.1;
      }
      const b = text(x + 0.3, by, cw - 0.6, CY + CH - by - 0.25, bulletParas(g.items), {
        font: T.bodyFont, color: T.text, max: 22, min: 10, bulletColor: color(T, i), after: 0.45
      });
      bodies.push(b); els.push(b);
    });
    if (heads.length) fitGroup(heads);
    fitGroup(bodies);
    function color(T, i) { return i % 2 === 1 && T.accent2 ? T.accent2 : T.accent; }
  }

  function slideStats(T, s, els) {
    const stats = s.stats.slice(0, 6);
    const n = stats.length;
    const cols = n <= 4 ? n : Math.ceil(n / 2);
    const rows = n <= 4 ? 1 : 2;
    const gap = 0.35;
    const cw = (CW - gap * (cols - 1)) / cols;
    const ch = rows === 1 ? Math.min(CH, 3.6) : (CH - gap) / 2;
    const y0 = rows === 1 ? CY + (CH - ch) / 2 : CY;
    const vals = [], labels = [];
    stats.forEach((st, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const x = CX + col * (cw + gap), y = y0 + row * (ch + gap);
      card(T, x, y, cw, ch, els);
      els.push(rect(x + 0.3, y + 0.35, 0.6, 0.07, i % 2 ? T.accent2 : T.accent));
      const v = text(x + 0.3, y + 0.55, cw - 0.6, ch * 0.42, [P(st.value)], {
        font: T.titleFont, color: T.accent, bold: true, max: 60, min: 22, lineH: 1, valign: 'ctr'
      });
      const l = text(x + 0.3, y + 0.6 + ch * 0.42, cw - 0.6, ch - 0.9 - ch * 0.42, [P(st.label)], {
        font: T.bodyFont, color: T.muted, max: 20, min: 10, lineH: 1.2
      });
      vals.push(v); labels.push(l); els.push(v, l);
    });
    fitGroup(vals); fitGroup(labels);
  }

  function slideQuote(T, s, els) {
    els.push(text(CX, 1.0, 1.6, 1.8, [P('“')], {
      font: 'Cambria', color: T.accent, bold: true, size: 150, max: 150, min: 150, lineH: 1, alpha: 0.9
    }));
    els.push(fit(text(CX + 1.2, 1.6, CW - 1.8, 3.9, [P(s.quote, {})], {
      font: T.titleFont, color: T.text, italic: true, max: 36, min: 16, lineH: 1.25, valign: 'ctr', isTitle: true
    })));
    if (s.author) {
      els.push(rect(CX + 1.2, 5.8, 0.6, 0.06, T.accent2 || T.accent));
      els.push(fit(text(CX + 2.0, 5.55, CW - 2.6, 0.6, [P(s.author)], {
        font: T.bodyFont, color: T.muted, max: 20, min: 12, valign: 'ctr'
      })));
    }
  }

  function slideTimeline(T, s, els) {
    const steps = s.steps.slice(0, 8);
    const n = steps.length;
    const colW = CW / n;
    const ly = 3.75;
    els.push(rect(CX, ly - 0.03, CW, 0.06, T.muted, { alpha: 0.35 }));
    const whens = [], whats = [];
    steps.forEach((st, i) => {
      const cx = CX + colW * i + colW / 2;
      const d = 0.34;
      els.push(ellipse(cx - d / 2, ly - d / 2, d, d, i % 2 ? (T.accent2 || T.accent) : T.accent, { lineColor: T.bg, lineW: 3 }));
      const a = text(CX + colW * i + 0.08, CY + 0.3, colW - 0.16, ly - CY - 0.65, [P(st.when || String(i + 1))], {
        font: T.titleFont, color: T.accent, bold: true, max: 32, min: 11, align: 'ctr', valign: 'b', lineH: 1.05
      });
      const b = text(CX + colW * i + 0.1, ly + 0.4, colW - 0.2, CY + CH - ly - 0.4, [P(st.what)], {
        font: T.bodyFont, color: T.text, max: 22, min: 9, align: 'ctr', lineH: 1.2
      });
      whens.push(a); whats.push(b); els.push(a, b);
    });
    fitGroup(whens); fitGroup(whats);
  }

  function slideTable(T, s, els) {
    const rowsAll = s.table.slice(0, 14);
    const ncol = Math.max.apply(null, rowsAll.map(r => r.length));
    const rows = rowsAll.map(r => { const c = r.slice(0, ncol); while (c.length < ncol) c.push(''); return c; });
    const weights = [];
    for (let c = 0; c < ncol; c++) {
      const m = Math.max.apply(null, rows.map(r => plain(r[c]).length));
      weights.push(Math.sqrt(Math.max(m, 4)));
    }
    const sumW = weights.reduce((a, b) => a + b, 0);
    let colW = weights.map(w => Math.max(1.0, CW * w / sumW));
    const k = CW / colW.reduce((a, b) => a + b, 0);
    colW = colW.map(w => w * k);
    const padX = 0.12, padY = 0.07;
    function heights(size) {
      return rows.map((r, ri) => {
        let mx = 1;
        r.forEach((cell, ci) => {
          const n = countLines(runs(cell), (colW[ci] - padX * 2) * 72 * 0.95, T.bodyFont, size, ri === 0, false);
          mx = Math.max(mx, n);
        });
        return mx * size * 1.15 / 72 + padY * 2;
      });
    }
    let size = 22, hs = heights(size);
    while (size > 9 && hs.reduce((a, b) => a + b, 0) > CH) { size -= 0.5; hs = heights(size); }
    // Маленькую таблицу растягиваем по высоте, чтобы не было пустого низа.
    const total = hs.reduce((a, b) => a + b, 0);
    const target = Math.min(CH, total * 1.6);
    if (total < target) { const add = (target - total) / hs.length; hs = hs.map(h => h + add); }
    els.push({
      kind: 'table', x: CX, y: CY, w: CW, colW, rowH: hs, size, font: T.bodyFont,
      padX, padY,
      rows: rows.map(r => r.map(c => runs(c))),
      headFill: T.accent, headColor: T.onAccent, color: T.text,
      bandFill: T.surface, fill: T.bg, lineColor: T.dark ? '2B3757' : 'D5D9E0'
    });
  }

  function slideSources(T, s, els) {
    const paras = s.items.map(it => P(it, { bullet: 'num' }));
    els.push(fit(text(CX, CY, CW, CH, paras, {
      font: T.bodyFont, color: T.text, max: 20, min: 9, bulletColor: T.accent, after: 0.5, lineH: 1.2
    })));
  }

  function slideToc(T, titles, els) {
    const items = titles.slice(0, 14);
    const two = items.length > 6;
    const gap = 0.6;
    const cw = two ? (CW - gap) / 2 : CW;
    const half = two ? Math.ceil(items.length / 2) : items.length;
    const cols = two ? [items.slice(0, half), items.slice(half)] : [items];
    const boxes = cols.map((col, ci) => text(CX + ci * (cw + gap), CY, cw, CH, col.map((t, i) => {
      const num = String(ci * half + i + 1).padStart(2, '0');
      return P([{ t: num + '   ', b: true, color: T.accent }, { t: plain(t) }], { after: 0.55 });
    }), { font: T.bodyFont, color: T.text, max: 24, min: 12 }));
    fitGroup(boxes).forEach(b => els.push(b));
  }

  /* ---------- сборка ---------- */
  function build(deck, meta, opts) {
    const T = (global.DeckThemes || []).find(t => t.id === opts.theme) || global.DeckThemes[0];
    const slides = [];
    let num = 1;

    function content(title, fn, notes, src) {
      const els = [];
      decorContent(T, els);
      if (title) header(T, title, els);
      fn(els);
      num++;
      footer(T, meta, num, opts, els);
      slides.push({ bg: T.bg, els, notes: notes || '', title, src });
    }

    // Титульный слайд
    {
      const els = [];
      const r = slideTitle(T, meta, deck, els);
      slides.push({ bg: r.bg, els, notes: deck.titleNotes || '', title: deck.title || meta.topic, src: { line: deck.titleLine } });
    }

    const body = deck.slides.filter(s => s.type !== 'end');
    if (opts.toc) {
      const titles = body.filter(s => s.type !== 'sources' && s.type !== 'quote' && s.title).map(s => s.title);
      if (titles.length >= 3) content('Содержание', els => slideToc(T, titles, els), '', null);
    }

    let sectionNo = 0;
    body.forEach(s => {
      if (s.type === 'section') {
        const els = [];
        sectionNo++;
        num++;
        const r = slideSection(T, s, sectionNo, els);
        slides.push({ bg: r.bg, els, notes: s.notes, title: s.title, src: s });
        return;
      }
      const fn = {
        bullets: els => slideBullets(T, s, els),
        text: els => slideText(T, s, els),
        columns: els => slideColumns(T, s, els),
        stats: els => slideStats(T, s, els),
        quote: els => slideQuote(T, s, els),
        timeline: els => slideTimeline(T, s, els),
        table: els => slideTable(T, s, els),
        sources: els => slideSources(T, s, els)
      }[s.type] || (els => slideBullets(T, s, els));
      content(s.type === 'quote' ? '' : s.title, fn, s.notes, s);
    });

    const endSlide = deck.slides.find(s => s.type === 'end');
    if (opts.end || endSlide) {
      const els = [];
      const r = slideEnd(T, endSlide, meta, els);
      slides.push({ bg: r.bg, els, notes: endSlide ? endSlide.notes : '', title: 'Спасибо за внимание', src: endSlide || null });
    }
    return { W, H, theme: T, slides };
  }

  global.DeckLayout = { build, fontStack, measure, W, H };
})(typeof window !== 'undefined' ? window : globalThis);
