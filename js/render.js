/* Предпросмотр: рисует свёрстанный слайд в HTML (1280×720 px = 13,333×7,5 дюйма, 1pt CSS = 1pt слайда). */
(function (global) {
  'use strict';
  const DPI = 96;

  function rgba(hex, a) {
    const n = parseInt(hex, 16);
    return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + (a === undefined ? 1 : a) + ')';
  }
  function px(v) { return (v * DPI).toFixed(2) + 'px'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function box(el) { return 'left:' + px(el.x) + ';top:' + px(el.y) + ';width:' + px(el.w) + ';height:' + px(el.h) + ';'; }

  function runsHtml(rs, el) {
    return rs.map(r => {
      let st = '';
      if (r.b) st += 'font-weight:700;';
      if (r.color) st += 'color:#' + r.color + ';';
      return st ? '<span style="' + st + '">' + esc(r.t) + '</span>' : esc(r.t);
    }).join('');
  }

  function textHtml(el) {
    const size = el.size || el.max;
    const fs = global.DeckLayout.fontStack(el.font);
    const jc = { t: 'flex-start', ctr: 'center', b: 'flex-end' }[el.valign || 't'];
    const align = { l: 'left', ctr: 'center', r: 'right', just: 'justify' }[el.align || 'l'];
    let num = 0;
    const paras = el.paras.map((p, i) => {
      const ps = size * (p.scale || 1);
      const lh = ps * (el.lineH || 1.15);
      const after = i < el.paras.length - 1 ? ps * (p.after !== undefined ? p.after : (el.after || 0)) : 0;
      const level = p.level || 0;
      let indent = level * ps * 1.3, bullet = '';
      if (p.bullet) {
        const bw = ps * (p.bullet === 'num' ? 1.6 : 1.1);
        const label = p.bullet === 'num' ? (++num) + '.' : '•';
        bullet = '<span class="b" style="left:' + indent.toFixed(2) + 'pt;color:#' + (el.bulletColor || el.color) + ';font-family:' +
          (p.bullet === 'num' ? fs : 'Arial,sans-serif') + '">' + label + '</span>';
        indent += bw;
      }
      const bold = p.bold !== undefined ? p.bold : el.bold;
      return '<div class="p" style="font-size:' + ps.toFixed(2) + 'pt;line-height:' + lh.toFixed(2) + 'pt;margin-bottom:' + after.toFixed(2) +
        'pt;padding-left:' + indent.toFixed(2) + 'pt;text-align:' + align + ';' + (bold ? 'font-weight:700;' : '') + '">' + bullet + runsHtml(p.runs, el) + '</div>';
    }).join('');
    return '<div class="t" style="' + box(el) + 'justify-content:' + jc + ';font-family:' + fs + ';color:#' + el.color + ';' +
      (el.italic ? 'font-style:italic;' : '') + (el.alpha !== undefined ? 'opacity:' + el.alpha + ';' : '') + '">' + paras + '</div>';
  }

  function tableHtml(el) {
    const fs = global.DeckLayout.fontStack(el.font);
    let h = '<table class="tb" style="left:' + px(el.x) + ';top:' + px(el.y) + ';width:' + px(el.w) + ';font-family:' + fs + ';font-size:' + el.size + 'pt;line-height:' + (el.size * 1.15).toFixed(2) + 'pt;color:#' + el.color + '"><colgroup>';
    el.colW.forEach(w => { h += '<col style="width:' + px(w) + '">'; });
    h += '</colgroup>';
    el.rows.forEach((r, ri) => {
      const bg = ri === 0 ? el.headFill : (ri % 2 === 0 ? el.bandFill : el.fill);
      h += '<tr style="height:' + px(el.rowH[ri]) + '">';
      r.forEach(c => {
        h += '<td style="background:#' + bg + ';border:1px solid #' + el.lineColor + ';padding:' + px(el.padY) + ' ' + px(el.padX) + ';' +
          (ri === 0 ? 'color:#' + el.headColor + ';font-weight:700;' : '') + '">' + runsHtml(c, el) + '</td>';
      });
      h += '</tr>';
    });
    return h + '</table>';
  }

  function elHtml(el) {
    if (el.kind === 'text') return textHtml(el);
    if (el.kind === 'table') return tableHtml(el);
    if (el.kind === 'line') {
      return '<div class="s" style="left:' + px(el.x) + ';top:' + px(el.y) + ';width:' + px(Math.max(el.w, 0.01)) + ';height:' + (el.lw * 4 / 3).toFixed(2) + 'px;background:#' + el.color + '"></div>';
    }
    let st = box(el) + 'background:' + rgba(el.fill, el.alpha) + ';';
    if (el.kind === 'ellipse') st += 'border-radius:50%;';
    else if (el.radius) st += el.topOnly ? 'border-radius:' + px(el.radius) + ' ' + px(el.radius) + ' 0 0;' : 'border-radius:' + px(el.radius) + ';';
    if (el.lineColor) st += 'box-shadow:0 0 0 ' + ((el.lineW || 1) * 4 / 3).toFixed(2) + 'px #' + el.lineColor + (el.kind === 'ellipse' ? '' : ' inset') + ';';
    return '<div class="s" style="' + st + '"></div>';
  }

  function slideHtml(slide) {
    return '<div class="slide" style="background:#' + slide.bg + '">' + slide.els.map(elHtml).join('') + '</div>';
  }

  global.DeckRender = { slideHtml };
})(typeof window !== 'undefined' ? window : globalThis);
