/* Мини-игра «Поймай факты»: ловите факты и источники, пропускайте «воду» и фейки. Canvas 2D, мышь / палец / стрелки. */
(function () {
  'use strict';
  const wrap = document.getElementById('gameWrap');
  if (!wrap) return;
  const canvas = wrap.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const ui = {
    score: wrap.querySelector('[data-g=score]'), best: wrap.querySelector('[data-g=best]'), lives: wrap.querySelector('[data-g=lives]'),
    overlay: wrap.querySelector('.g-overlay'), title: wrap.querySelector('.g-title'), text: wrap.querySelector('.g-text'), btn: wrap.querySelector('.g-btn')
  };
  const GOOD = [
    { e: '📚', t: 'Факт', p: 10 }, { e: '🔗', t: 'Источник', p: 10 }, { e: '📅', t: 'Дата', p: 10 },
    { e: '📊', t: 'Цифры', p: 10 }, { e: '🎓', t: 'Термин', p: 10 }, { e: '✓', t: 'Википедия', p: 15 }
  ];
  const BAD = [{ e: '💧', t: 'Вода' }, { e: '❌', t: 'Фейк' }, { e: '🙈', t: 'Выдумка' }, { e: '🌀', t: 'Клише' }];
  const GOLD = { e: '⭐', t: 'A+', p: 50, gold: true };

  let W = 0, H = 0, dpr = 1;
  let state = 'idle', score = 0, lives = 3, best = 0, items = [], parts = [], floats = [];
  let player = { x: 0, w: 110, h: 22, target: 0 }, last = 0, spawnT = 0, elapsed = 0, keys = {}, visible = true, raf = 0;
  try { best = +localStorage.getItem('sl.game.best') || 0; } catch (e) { best = 0; }

  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#4f46e5';

  function resize() {
    const r = wrap.querySelector('.g-stage').getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    player.w = Math.max(80, Math.min(130, W * 0.18));
    if (!player.x) player.x = player.target = W / 2;
    if (state !== 'play') draw();
  }

  function hud() {
    ui.score.textContent = score;
    ui.best.textContent = best;
    ui.lives.textContent = '❤️'.repeat(Math.max(lives, 0)) + '🤍'.repeat(Math.max(3 - lives, 0));
  }

  function start() {
    state = 'play'; score = 0; lives = 3; items = []; parts = []; floats = []; elapsed = 0; spawnT = 0; camp = 0;
    player.x = player.target = W / 2;
    ui.overlay.classList.add('hide');
    hud();
    last = performance.now();
    loop(last);
  }

  function over() {
    state = 'over';
    const rec = score > best;
    if (rec) { best = score; try { localStorage.setItem('sl.game.best', String(best)); } catch (e) { /* ignore */ } }
    hud();
    ui.title.textContent = rec ? 'Новый рекорд! 🏆' : 'Игра окончена';
    ui.text.textContent = 'Вы набрали ' + score + ' ' + plural(score, ['очко', 'очка', 'очков']) + '. ' + (rec ? 'Так держать!' : 'Рекорд: ' + best + '.');
    ui.btn.textContent = 'Ещё раз';
    ui.overlay.classList.remove('hide');
  }

  function plural(n, f) { const a = n % 10, b = n % 100; return f[a === 1 && b !== 11 ? 0 : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 1 : 2]; }

  function spawn() {
    const level = 1 + elapsed / 20;
    const r = Math.random();
    const badChance = 0.36 + Math.min(0.18, elapsed / 300) + (camp > 2 ? 0.25 : 0);
    const kind = r < 0.04 ? GOLD : r < badChance ? BAD[(Math.random() * BAD.length) | 0] : GOOD[(Math.random() * GOOD.length) | 0];
    const bad = BAD.indexOf(kind) >= 0;
    ctx.font = '600 14px Inter, system-ui, sans-serif';
    const w = ctx.measureText(kind.t).width + 52;
    const minX = w / 2 + 10, maxX = W - w / 2 - 10;
    // «вода» и фейки появляются над папкой (с небольшим разбросом), факты — в случайном месте поля
    const x = bad ? player.x + (Math.random() - 0.5) * Math.min(260, W * 0.35) : minX + Math.random() * (maxX - minX);
    items.push({ k: kind, bad, w, h: 34, x: Math.max(minX, Math.min(maxX, x)), y: -30, vx: 0, vy: (70 + Math.random() * 40) * level, rot: (Math.random() - 0.5) * 0.3, t: 0, home: bad ? 0.9 + Math.random() * 0.8 + Math.min(1, elapsed / 60) : 0 });
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 60 + Math.random() * 180;
      parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, life: 1, c: color, r: 2 + Math.random() * 3 });
    }
  }

  function update(dt) {
    elapsed += dt;
    const sp = 900 * dt;
    if (keys.ArrowLeft || keys.a) player.target -= sp;
    if (keys.ArrowRight || keys.d) player.target += sp;
    player.target = Math.max(player.w / 2, Math.min(W - player.w / 2, player.target));
    const prevX = player.x;
    player.x += (player.target - player.x) * Math.min(1, dt * 14);
    // сколько секунд игрок стоит почти на месте
    camp = Math.abs(player.x - prevX) < 40 * dt ? camp + dt : Math.max(0, camp - dt * 2);

    spawnT -= dt;
    if (spawnT <= 0) { spawn(); spawnT = Math.max(0.38, 1.05 - elapsed / 60); }

    const py = H - 40;
    items = items.filter(it => {
      if (it.home) {
        // плавно сворачивает к папке, пока не опустится слишком низко
        const dx = player.x - it.x;
        const want = Math.max(-1, Math.min(1, dx / 120)) * 160 * it.home;
        if (it.y < py - 60) it.vx += (want - it.vx) * Math.min(1, dt * 2.5);
        it.x = Math.max(it.w / 2 + 6, Math.min(W - it.w / 2 - 6, it.x + it.vx * dt));
      }
      it.y += it.vy * dt; it.t += dt;
      const hit = it.y + it.h / 2 >= py - 4 && it.y - it.h / 2 <= py + 26 && Math.abs(it.x - player.x) < (it.w + player.w) / 2 - 8;
      if (hit) {
        if (it.bad) { lives--; burst(it.x, py, '#ef4444', 18); floats.push({ x: it.x, y: py - 20, t: '−1 ❤️', c: '#ef4444', life: 1 }); shake = 0.35; }
        else { score += it.k.p; burst(it.x, py, it.k.gold ? '#f59e0b' : css('--accent'), it.k.gold ? 30 : 14); floats.push({ x: it.x, y: py - 20, t: '+' + it.k.p, c: it.k.gold ? '#f59e0b' : css('--ok'), life: 1 }); bump = 1; }
        hud();
        return false;
      }
      return it.y < H + 40;
    });
    parts = parts.filter(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.life -= dt * 1.6; return p.life > 0; });
    floats = floats.filter(f => { f.y -= 50 * dt; f.life -= dt * 1.2; return f.life > 0; });
    bump = Math.max(0, bump - dt * 5);
    shake = Math.max(0, shake - dt);
    if (lives <= 0) over();
  }
  let bump = 0, shake = 0, camp = 0;

  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  function draw() {
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    if (shake > 0) ctx.translate((Math.random() - 0.5) * 10 * shake, (Math.random() - 0.5) * 10 * shake);
    const dark = matchMedia('(prefers-color-scheme: dark)').matches && document.documentElement.dataset.theme !== 'light';
    // фон-сетка
    ctx.strokeStyle = dark ? 'rgba(255,255,255,.04)' : 'rgba(20,24,40,.05)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    // предметы
    items.forEach(it => {
      ctx.save();
      ctx.translate(it.x, it.y);
      ctx.rotate(Math.sin(it.t * 3) * it.rot);
      ctx.shadowColor = 'rgba(0,0,0,.18)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
      rr(-it.w / 2, -it.h / 2, it.w, it.h, 17);
      ctx.fillStyle = it.k.gold ? '#fef3c7' : it.bad ? (dark ? '#3b1d24' : '#fee2e2') : (dark ? '#1f2547' : '#ffffff');
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 1.5; ctx.strokeStyle = it.k.gold ? '#f59e0b' : it.bad ? '#f87171' : css('--accent'); ctx.stroke();
      ctx.font = '18px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(it.k.e, -it.w / 2 + 12, 1);
      ctx.font = '600 14px Inter, system-ui, sans-serif';
      ctx.fillStyle = it.bad ? '#dc2626' : it.k.gold ? '#b45309' : (dark ? '#e5e7ff' : '#1e1b4b');
      ctx.fillText(it.k.t, -it.w / 2 + 40, 1);
      ctx.restore();
    });
    // игрок — ровная плашка «Моя работа»
    const py = H - 40;
    const px = Math.round(player.x - player.w / 2), pw = Math.round(player.w), ph = 30, top = Math.round(py - 4);
    ctx.save();
    const g = ctx.createLinearGradient(px, 0, px + pw, 0);
    g.addColorStop(0, css('--accent')); g.addColorStop(1, css('--accent2'));
    ctx.shadowColor = 'rgba(79,70,229,' + (0.35 + bump * 0.4).toFixed(2) + ')';
    ctx.shadowBlur = 16 + bump * 18; ctx.shadowOffsetY = 6;
    rr(px, top, pw, ph, ph / 2); ctx.fillStyle = g; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,.25)'; rr(px + 0.5, top + 0.5, pw - 1, ph - 1, ph / 2 - 0.5); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 12.5px Inter, system-ui, sans-serif';
    ctx.fillText('📁 МОЯ РАБОТА', px + pw / 2, top + ph / 2 + 1);
    ctx.restore();
    // частицы и всплывающие очки
    parts.forEach(p => { ctx.globalAlpha = Math.max(p.life, 0); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); });
    floats.forEach(f => { ctx.globalAlpha = Math.max(f.life, 0); ctx.fillStyle = f.c; ctx.font = '800 18px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(f.t, f.x, f.y); });
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function loop(t) {
    if (state !== 'play') return;
    const dt = Math.min(0.033, (t - last) / 1000);
    last = t;
    if (visible && !document.hidden) { update(dt); draw(); }
    raf = requestAnimationFrame(loop);
  }

  // управление
  const stage = wrap.querySelector('.g-stage');
  function pointer(e) {
    const r = stage.getBoundingClientRect();
    const x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
    player.target = x;
  }
  stage.addEventListener('mousemove', pointer);
  stage.addEventListener('touchstart', pointer, { passive: true });
  stage.addEventListener('touchmove', e => { pointer(e); if (state === 'play') e.preventDefault(); }, { passive: false });
  addEventListener('keydown', e => {
    if (state !== 'play') return;
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) { keys[e.key] = true; e.preventDefault(); }
  });
  addEventListener('keyup', e => { keys[e.key] = false; });
  ui.btn.addEventListener('click', start);

  // пауза, когда игру не видно
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(es => es.forEach(en => { visible = en.isIntersecting; if (visible && state === 'play') last = performance.now(); }), { threshold: 0.2 }).observe(wrap);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) last = performance.now(); });
  addEventListener('resize', resize);
  resize();
  hud();
})();
