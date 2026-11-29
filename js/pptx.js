/* Запись свёрстанной презентации в .pptx (Office Open XML) без внешних библиотек. */
(function (global) {
  'use strict';

  const EMU = 914400;
  const e = v => Math.round(v * EMU);
  const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

  function esc(s) {
    return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }
  function clr(hex, alpha) {
    return '<a:srgbClr val="' + hex + '">' + (alpha !== undefined && alpha < 1 ? '<a:alpha val="' + Math.round(alpha * 100000) + '"/>' : '') + '</a:srgbClr>';
  }
  function fill(hex, alpha) { return '<a:solidFill>' + clr(hex, alpha) + '</a:solidFill>'; }

  /* ---------- ZIP (без сжатия) ---------- */
  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

  function zip(files) {
    const enc = new TextEncoder();
    const d = new Date();
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const parts = [], central = [];
    let offset = 0;
    files.forEach(f => {
      const name = enc.encode(f.name);
      const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true);
      h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true);
      c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true);
      c.setUint32(42, offset, true);
      central.push(new Uint8Array(c.buffer), name);
      offset += 30 + name.length + data.length;
    });
    const cdSize = central.reduce((a, b) => a + b.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    const all = parts.concat(central, [new Uint8Array(end.buffer)]);
    const out = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
    let p = 0; all.forEach(a => { out.set(a, p); p += a.length; });
    return out;
  }

  /* ---------- фигуры ---------- */
  function rPr(r, el, size) {
    const b = r.b || el.bold;
    const color = r.color || el.color;
    return '<a:rPr lang="ru-RU" sz="' + Math.round(size * 100) + '"' + (b ? ' b="1"' : ' b="0"') + (el.italic ? ' i="1"' : '') + ' dirty="0">' +
      fill(color, el.alpha) + '<a:latin typeface="' + esc(el.font) + '"/><a:ea typeface="' + esc(el.font) + '"/><a:cs typeface="' + esc(el.font) + '"/></a:rPr>';
  }

  function parasXml(el) {
    const size = el.size || el.max;
    const algn = { l: 'l', ctr: 'ctr', r: 'r', just: 'just' }[el.align || 'l'];
    return el.paras.map((p, i) => {
      const ps = size * (p.scale || 1);
      const after = i < el.paras.length - 1 ? ps * (p.after !== undefined ? p.after : (el.after || 0)) : 0;
      const level = p.level || 0;
      let marL = level * ps * 1.3, indent = 0, bu = '<a:buNone/>';
      if (p.bullet) {
        const bw = ps * (p.bullet === 'num' ? 1.6 : 1.1);
        marL += bw; indent = -bw;
        bu = '<a:buClr>' + clr(el.bulletColor || el.color) + '</a:buClr><a:buSzPct val="100000"/>' +
          (p.bullet === 'num' ? '<a:buFont typeface="' + esc(el.font) + '"/><a:buAutoNum type="arabicPeriod"/>' : '<a:buFont typeface="Arial"/><a:buChar char="•"/>');
      }
      const pr = '<a:pPr marL="' + Math.round(marL * 12700) + '" indent="' + Math.round(indent * 12700) + '" algn="' + algn + '">' +
        '<a:lnSpc><a:spcPts val="' + Math.round(ps * (el.lineH || 1.15) * 100) + '"/></a:lnSpc>' +
        '<a:spcBef><a:spcPts val="0"/></a:spcBef><a:spcAft><a:spcPts val="' + Math.round(after * 100) + '"/></a:spcAft>' + bu + '</a:pPr>';
      const elp = p.bold !== undefined ? Object.assign({}, el, { bold: p.bold }) : el;
      const rs = p.runs.map(r => '<a:r>' + rPr(r, elp, ps) + '<a:t>' + esc(r.t) + '</a:t></a:r>').join('');
      return '<a:p>' + pr + rs + '<a:endParaRPr lang="ru-RU" sz="' + Math.round(ps * 100) + '" dirty="0"/></a:p>';
    }).join('');
  }

  function xfrm(el) {
    return '<a:xfrm><a:off x="' + e(el.x) + '" y="' + e(el.y) + '"/><a:ext cx="' + Math.max(0, e(el.w)) + '" cy="' + Math.max(0, e(el.h)) + '"/></a:xfrm>';
  }

  function shapeXml(el, id) {
    if (el.kind === 'text') {
      const ph = el.isTitle ? '<p:nvPr><p:ph type="title"/></p:nvPr>' : '<p:nvPr/>';
      return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + (el.isTitle ? 'Заголовок ' : 'Текст ') + id + '"/><p:cNvSpPr' + (el.isTitle ? '><a:spLocks noGrp="1"/></p:cNvSpPr>' : ' txBox="1"/>') + ph + '</p:nvSpPr>' +
        '<p:spPr>' + xfrm(el) + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>' +
        '<p:txBody><a:bodyPr vert="horz" wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" rtlCol="0" anchor="' + (el.valign || 't') + '"><a:noAutofit/></a:bodyPr><a:lstStyle/>' +
        parasXml(el) + '</p:txBody></p:sp>';
    }
    if (el.kind === 'line') {
      return '<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="' + id + '" name="Линия ' + id + '"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr>' + xfrm(el) +
        '<a:prstGeom prst="line"><a:avLst/></a:prstGeom><a:ln w="' + Math.round(el.lw * 12700) + '">' + fill(el.color) + '</a:ln></p:spPr></p:cxnSp>';
    }
    if (el.kind === 'table') return tableXml(el, id);
    let geom;
    if (el.kind === 'ellipse') geom = '<a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom>';
    else if (el.radius && el.topOnly) geom = '<a:prstGeom prst="round2SameRect"><a:avLst><a:gd name="adj1" fmla="val ' + Math.round(el.radius / Math.min(el.w, el.h) * 100000) + '"/><a:gd name="adj2" fmla="val 0"/></a:avLst></a:prstGeom>';
    else if (el.radius) geom = '<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ' + Math.round(el.radius / Math.min(el.w, el.h) * 100000) + '"/></a:avLst></a:prstGeom>';
    else geom = '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>';
    const ln = el.lineColor ? '<a:ln w="' + Math.round((el.lineW || 1) * 12700) + '">' + fill(el.lineColor) + '</a:ln>' : '<a:ln><a:noFill/></a:ln>';
    return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="Фигура ' + id + '"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>' + xfrm(el) + geom +
      fill(el.fill, el.alpha) + ln + '</p:spPr><p:txBody><a:bodyPr rtlCol="0" anchor="ctr"/><a:lstStyle/><a:p><a:endParaRPr lang="ru-RU" dirty="0"/></a:p></p:txBody></p:sp>';
  }

  function tableXml(el, id) {
    const totalH = el.rowH.reduce((a, b) => a + b, 0);
    const lnSide = tag => '<a:' + tag + ' w="9525">' + fill(el.lineColor) + '</a:' + tag + '>';
    let x = '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="' + id + '" name="Таблица ' + id + '"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>' +
      '<p:xfrm><a:off x="' + e(el.x) + '" y="' + e(el.y) + '"/><a:ext cx="' + e(el.w) + '" cy="' + e(totalH) + '"/></p:xfrm>' +
      '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>';
    el.colW.forEach(w => { x += '<a:gridCol w="' + e(w) + '"/>'; });
    x += '</a:tblGrid>';
    el.rows.forEach((r, ri) => {
      x += '<a:tr h="' + e(el.rowH[ri]) + '">';
      const head = ri === 0;
      const bg = head ? el.headFill : (ri % 2 === 0 ? el.bandFill : el.fill);
      r.forEach(c => {
        const tel = { font: el.font, color: head ? el.headColor : el.color, bold: head, size: el.size, lineH: 1.15, paras: [{ runs: c }] };
        x += '<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>' + parasXml(tel) + '</a:txBody>' +
          '<a:tcPr marL="' + e(el.padX) + '" marR="' + e(el.padX) + '" marT="' + e(el.padY) + '" marB="' + e(el.padY) + '" anchor="ctr">' +
          lnSide('lnL') + lnSide('lnR') + lnSide('lnT') + lnSide('lnB') + fill(bg) + '</a:tcPr></a:tc>';
      });
      x += '</a:tr>';
    });
    return x + '</a:tbl></a:graphicData></a:graphic></p:graphicFrame>';
  }

  const GRP = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';

  function slideXml(s) {
    let id = 2;
    const shapes = s.els.map(el => shapeXml(el, id++)).join('');
    return XML + '<p:sld ' + NS + '><p:cSld><p:bg><p:bgPr>' + fill(s.bg) + '<a:effectLst/></p:bgPr></p:bg><p:spTree>' + GRP + shapes +
      '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
  }

  function notesXml(text, n) {
    const paras = String(text || '').split(/\n+/).map(t =>
      '<a:p><a:r><a:rPr lang="ru-RU" sz="1400" dirty="0"/><a:t>' + esc(t) + '</a:t></a:r></a:p>').join('') || '<a:p><a:endParaRPr lang="ru-RU" dirty="0"/></a:p>';
    return XML + '<p:notes ' + NS + '><p:cSld><p:spTree>' + GRP +
      '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Образ слайда"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp>' +
      '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Заметки"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/>' +
      '<p:txBody><a:bodyPr/><a:lstStyle/>' + paras + '</p:txBody></p:sp>' +
      '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>';
  }

  function themeXml(T, name) {
    const c = (tag, v) => '<a:' + tag + '><a:srgbClr val="' + v + '"/></a:' + tag + '>';
    const fs = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
    return XML + '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="' + esc(name) + '"><a:themeElements>' +
      '<a:clrScheme name="' + esc(name) + '"><a:dk1><a:srgbClr val="' + (T.dark ? T.bg : T.text) + '"/></a:dk1><a:lt1><a:srgbClr val="' + (T.dark ? T.text : T.bg) + '"/></a:lt1>' +
      c('dk2', T.dark ? T.surface : T.accent) + c('lt2', T.dark ? T.muted : T.surface) + c('accent1', T.accent) + c('accent2', T.accent2) +
      c('accent3', T.muted) + c('accent4', T.surface) + c('accent5', T.text) + c('accent6', T.bg) + c('hlink', T.accent) + c('folHlink', T.muted) + '</a:clrScheme>' +
      '<a:fontScheme name="' + esc(name) + '"><a:majorFont><a:latin typeface="' + T.titleFont + '"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>' +
      '<a:minorFont><a:latin typeface="' + T.bodyFont + '"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>' +
      '<a:fmtScheme name="Office"><a:fillStyleLst>' + fs + fs + fs + '</a:fillStyleLst>' +
      '<a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>' +
      '<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>' +
      '<a:bgFillStyleLst>' + fs + fs + fs + '</a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>';
  }

  function lvl(sz, font) {
    return '<a:lvl1pPr><a:defRPr sz="' + sz + '"><a:latin typeface="' + font + '"/></a:defRPr></a:lvl1pPr>';
  }

  function masterXml(T) {
    return XML + '<p:sldMaster ' + NS + '><p:cSld><p:bg><p:bgPr>' + fill(T.bg) + '<a:effectLst/></p:bgPr></p:bg><p:spTree>' + GRP +
      '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Заголовок"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>' +
      '<p:spPr><a:xfrm><a:off x="685800" y="411480"/><a:ext cx="10820400" cy="1051560"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>' +
      '<p:txBody><a:bodyPr anchor="b"><a:noAutofit/></a:bodyPr><a:lstStyle/><a:p><a:endParaRPr lang="ru-RU"/></a:p></p:txBody></p:sp>' +
      '</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>' +
      '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>' +
      '<p:txStyles><p:titleStyle>' + '<a:lvl1pPr><a:defRPr sz="3400" b="1"><a:solidFill><a:srgbClr val="' + T.text + '"/></a:solidFill><a:latin typeface="' + T.titleFont + '"/></a:defRPr></a:lvl1pPr>' +
      '</p:titleStyle><p:bodyStyle>' + lvl(2000, T.bodyFont) + '</p:bodyStyle><p:otherStyle>' + lvl(1800, T.bodyFont) + '</p:otherStyle></p:txStyles></p:sldMaster>';
  }

  function layoutXml() {
    return XML + '<p:sldLayout ' + NS + ' type="titleOnly" preserve="1"><p:cSld name="Только заголовок"><p:spTree>' + GRP +
      '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Заголовок"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr/>' +
      '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="ru-RU"/></a:p></p:txBody></p:sp>' +
      '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>';
  }

  function notesMasterXml() {
    return XML + '<p:notesMaster ' + NS + '><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>' + GRP +
      '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Образ слайда"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr>' +
      '<p:spPr><a:xfrm><a:off x="381000" y="685800"/><a:ext cx="6096000" cy="3429000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln w="12700"><a:solidFill><a:srgbClr val="000000"/></a:solidFill></a:ln></p:spPr></p:sp>' +
      '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Заметки"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" sz="quarter" idx="3"/></p:nvPr></p:nvSpPr>' +
      '<p:spPr><a:xfrm><a:off x="685800" y="4343400"/><a:ext cx="5486400" cy="4114800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>' +
      '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="ru-RU"/></a:p></p:txBody></p:sp>' +
      '</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>' +
      '<p:notesStyle><a:lvl1pPr marL="0" algn="l"><a:defRPr sz="1400"><a:solidFill><a:srgbClr val="000000"/></a:solidFill><a:latin typeface="Calibri"/></a:defRPr></a:lvl1pPr></p:notesStyle></p:notesMaster>';
  }

  function rels(list) {
    return XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      list.map(r => '<Relationship Id="' + r[0] + '" Type="' + (r[1].startsWith('http') ? r[1] : REL + '/' + r[1]) + '" Target="' + r[2] + '"/>').join('') + '</Relationships>';
  }

  function build(layout, meta) {
    const T = layout.theme;
    const n = layout.slides.length;
    const files = [];
    const ov = [];
    const add = (name, data, type) => { files.push({ name, data }); if (type) ov.push('<Override PartName="/' + name + '" ContentType="application/vnd.openxmlformats-' + type + '+xml"/>'); };

    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const title = esc(layout.slides[0] && layout.slides[0].title || 'Презентация');

    files.push({ name: '[Content_Types].xml', data: '' }); // заполним в конце
    add('_rels/.rels', rels([['rId1', 'officeDocument', 'ppt/presentation.xml'],
      ['rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'],
      ['rId3', 'extended-properties', 'docProps/app.xml']]));
    add('docProps/core.xml', XML + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>' + title + '</dc:title><dc:creator>' + esc(meta.student || '') + '</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">' + now + '</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">' + now + '</dcterms:modified></cp:coreProperties>',
      'package.core-properties');
    add('docProps/app.xml', XML + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Office PowerPoint</Application><Slides>' + n + '</Slides><Notes>' + n + '</Notes></Properties>',
      'officedocument.extended-properties');

    const presRels = [['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'notesMaster', 'notesMasters/notesMaster1.xml'],
      ['rId3', 'presProps', 'presProps.xml'], ['rId4', 'viewProps', 'viewProps.xml'], ['rId5', 'theme', 'theme/theme1.xml'], ['rId6', 'tableStyles', 'tableStyles.xml']];
    let sldIds = '';
    layout.slides.forEach((s, i) => { presRels.push(['rId' + (10 + i), 'slide', 'slides/slide' + (i + 1) + '.xml']); sldIds += '<p:sldId id="' + (256 + i) + '" r:id="rId' + (10 + i) + '"/>'; });

    add('ppt/presentation.xml', XML + '<p:presentation ' + NS + ' saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>' +
      '<p:notesMasterIdLst><p:notesMasterId r:id="rId2"/></p:notesMasterIdLst><p:sldIdLst>' + sldIds + '</p:sldIdLst>' +
      '<p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle>' + lvl(1800, T.bodyFont) + '</p:defaultTextStyle></p:presentation>',
      'officedocument.presentationml.presentation.main');
    add('ppt/_rels/presentation.xml.rels', rels(presRels));
    add('ppt/presProps.xml', XML + '<p:presentationPr ' + NS + '/>', 'officedocument.presentationml.presProps');
    add('ppt/viewProps.xml', XML + '<p:viewPr ' + NS + '><p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="80000"/></p:normalViewPr><p:gridSpacing cx="76200" cy="76200"/></p:viewPr>', 'officedocument.presentationml.viewProps');
    add('ppt/tableStyles.xml', XML + '<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>', 'officedocument.presentationml.tableStyles');
    add('ppt/theme/theme1.xml', themeXml(T, T.name), 'officedocument.theme');
    add('ppt/theme/theme2.xml', themeXml(DeckThemes[0], 'Заметки'), 'officedocument.theme');
    add('ppt/slideMasters/slideMaster1.xml', masterXml(T), 'officedocument.presentationml.slideMaster');
    add('ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']]));
    add('ppt/slideLayouts/slideLayout1.xml', layoutXml(), 'officedocument.presentationml.slideLayout');
    add('ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]));
    add('ppt/notesMasters/notesMaster1.xml', notesMasterXml(), 'officedocument.presentationml.notesMaster');
    add('ppt/notesMasters/_rels/notesMaster1.xml.rels', rels([['rId1', 'theme', '../theme/theme2.xml']]));

    layout.slides.forEach((s, i) => {
      const k = i + 1;
      add('ppt/slides/slide' + k + '.xml', slideXml(s), 'officedocument.presentationml.slide');
      add('ppt/slides/_rels/slide' + k + '.xml.rels', rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'notesSlide', '../notesSlides/notesSlide' + k + '.xml']]));
      add('ppt/notesSlides/notesSlide' + k + '.xml', notesXml(s.notes, k), 'officedocument.presentationml.notesSlide');
      add('ppt/notesSlides/_rels/notesSlide' + k + '.xml.rels', rels([['rId1', 'notesMaster', '../notesMasters/notesMaster1.xml'], ['rId2', 'slide', '../slides/slide' + k + '.xml']]));
    });

    files[0].data = XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' + ov.join('') + '</Types>';
    return zip(files);
  }

  global.DeckPptx = { build };
})(typeof window !== 'undefined' ? window : globalThis);
