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
  // Самонаводящиеся враги с «так себе» управлением: рулят рывками, по инерции проскакивают мимо и виляют.
  const HOMING = [
    { e: '🧲', t: 'Плагиат', acc: 260, maxV: 170, wobble: 300, vy: 70 },
    { e: '🐝', t: 'Спам', acc: 430, maxV: 230, wobble: 1100, vy: 115 }
  ];

  let W = 0, H = 0, dpr = 1;
  let state = 'idle', score = 0, lives = 3, best = 0, items = [], parts = [], floats = [];
  let player = { x: 0, w: 110, h: 22, target: 0 }, last = 0, spawnT = 0, elapsed = 0, keys = {}, visible = true, raf = 0;
  try { best = +localStorage.getItem('sl.game.best') || 0; } catch (e) { best = 0; }

  const T = s => (window.I18N ? window.I18N.t(s) : s);
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#4f46e5';

  function resize() {
    const r = wrap.querySelector('.g-stage').getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    player.w = W < 600 ? 82 : Math.max(80, Math.min(130, W * 0.2));
    S = Math.max(0.55, Math.min(1, W / 900));   // 1 — компьютер, ~0.55 — телефон
    small = W < 600;
    FS = small ? 12 : 14;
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
    if (window.Auth && Auth.track) Auth.track('game', { score });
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

  function spawnHoming() {
    const kind = HOMING[(Math.random() * HOMING.length) | 0];
    ctx.font = '600 ' + FS + 'px Inter, system-ui, sans-serif';
    const w = small ? 36 : ctx.measureText(T(kind.t)).width + 52;
    const minX = w / 2 + 10, maxX = W - w / 2 - 10;
    const x = minX + Math.random() * (maxX - minX);
    items.push({ k: kind, bad: true, homing: true, warn: 0.7, w, h: small ? 36 : 34, x, y: -30, vx: 0, vy: kind.vy * (1 + elapsed / 90) * (0.7 + 0.3 * S), rot: 0, t: 0 });
  }

  function spawn() {
    const level = 1 + elapsed / 20;
    if (elapsed > (small ? 14 : 8) && items.filter(i => i.homing).length < (small ? 1 : 2) && Math.random() < (small ? 0.08 : 0.12) + Math.min(0.08, elapsed / 600)) { spawnHoming(); return; }
    const r = Math.random();
    const badChance = (small ? 0.3 : 0.36) + Math.min(small ? 0.12 : 0.18, elapsed / 300) + (camp > 2 ? 0.15 : 0);
    const kind = r < 0.04 ? GOLD : r < badChance ? BAD[Math.random() < 0.5 ? 0 : (Math.random() * BAD.length) | 0] : GOOD[(Math.random() * GOOD.length) | 0];
    const bad = BAD.indexOf(kind) >= 0;
    ctx.font = '600 ' + FS + 'px Inter, system-ui, sans-serif';
    const w = small ? 36 : ctx.measureText(T(kind.t)).width + 52;
    const minX = w / 2 + 10, maxX = W - w / 2 - 10;
    // Только «Вода» целится в папку — один раз, ещё за кадром, и с большим промахом (честно).
    // Дальше всё падает строго вниз, ничего не сворачивает в полёте.
    const aimed = kind === BAD[0];
    const x = aimed ? player.x + (Math.random() * 2 - 1) * Math.min(160, W * (small ? 0.4 : 0.25)) : minX + Math.random() * (maxX - minX);
    items.push({ k: kind, bad, w, h: small ? 36 : 34, x: Math.max(minX, Math.min(maxX, x)), y: -30, vy: (70 + Math.random() * 40) * level * (0.7 + 0.3 * S) * Math.max(0.85, Math.min(1.1, H / 440)), rot: (Math.random() - 0.5) * 0.3, t: 0 });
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
    if (spawnT <= 0) { spawn(); spawnT = Math.max(0.38, 1.05 - elapsed / 60) / (0.55 + 0.45 * S); }

    const py = H - 40;
    items = items.filter(it => {
      if (it.homing) {
        if (it.warn > 0) { it.warn -= dt; it.t += dt; return true; }   // сначала мигает ⚠ наверху
        const dx = player.x - it.x;
        if (it.y < py - 90 - (1 - S) * 160) it.vx += Math.sign(dx) * it.k.acc * S * dt;  // рулит рывками — отсюда перелёты
        it.vx += (Math.random() - 0.5) * it.k.wobble * S * dt;            // и виляет
        it.vx *= 1 - 0.6 * dt;
        it.vx = Math.max(-it.k.maxV * S, Math.min(it.k.maxV * S, it.vx));
        it.x += it.vx * dt;
        if (it.x < it.w / 2 + 4 || it.x > W - it.w / 2 - 4) { it.vx *= -0.6; it.x = Math.max(it.w / 2 + 4, Math.min(W - it.w / 2 - 4, it.x)); }
        if (Math.random() < dt * 30) parts.push({ x: it.x + (Math.random() - 0.5) * it.w * 0.5, y: it.y - it.h / 2, vx: -it.vx * 0.2, vy: -30, life: 0.5, c: it.k.e === '🐝' ? '#f59e0b' : '#a855f7', r: 2 });
      }
      it.y += it.vy * dt; it.t += dt;
      const hit = it.y + it.h / 2 >= py - 4 && it.y - it.h / 2 <= py + 26 && Math.abs(it.x - player.x) < (it.w + player.w) / 2 - (small && it.bad ? 12 : 8);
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
  let bump = 0, shake = 0, camp = 0, S = 1, small = false, FS = 14;

  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  function draw() {
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    if (shake > 0) ctx.translate((Math.random() - 0.5) * 10 * shake, (Math.random() - 0.5) * 10 * shake);
    const th = document.documentElement.dataset.theme;
    const dark = th === 'dark' || (th !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
    // фон-сетка
    ctx.strokeStyle = dark ? 'rgba(255,255,255,.04)' : 'rgba(20,24,40,.05)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    // предметы
    items.forEach(it => {
      if (it.warn > 0) {
        // предупреждение: мигающий ⚠ у верхнего края там, где появится враг
        if (Math.floor(it.t * 8) % 2 === 0) {
          ctx.save(); ctx.font = '22px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
          ctx.fillText('⚠️', it.x, 6); ctx.restore();
        }
        return;
      }
      ctx.save();
      ctx.translate(it.x, it.y);
      ctx.rotate(Math.sin(it.t * 3) * it.rot);
      ctx.shadowColor = 'rgba(0,0,0,.18)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
      rr(-it.w / 2, -it.h / 2, it.w, it.h, it.h / 2);
      ctx.fillStyle = it.k.gold ? '#fef3c7' : it.homing ? (dark ? '#2e1f47' : '#f3e8ff') : it.bad ? (dark ? '#3b1d24' : '#fee2e2') : (dark ? '#1f2547' : '#ffffff');
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = it.homing ? 2 : 1.5; ctx.strokeStyle = it.k.gold ? '#f59e0b' : it.homing ? '#a855f7' : it.bad ? '#f87171' : css('--accent'); ctx.stroke();
      ctx.font = (small ? 19 : 18) + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
      ctx.textBaseline = 'middle';
      if (small) { ctx.textAlign = 'center'; ctx.fillText(it.k.e, 0, 1); ctx.restore(); return; }
      ctx.textAlign = 'left';
      ctx.fillText(it.k.e, -it.w / 2 + 12, 1);
      ctx.font = '600 ' + FS + 'px Inter, system-ui, sans-serif';
      ctx.fillStyle = it.homing ? (dark ? '#e9d5ff' : '#7e22ce') : it.bad ? '#dc2626' : it.k.gold ? '#b45309' : (dark ? '#e5e7ff' : '#1e1b4b');
      ctx.fillText(T(it.k.t), -it.w / 2 + 40, 1);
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
    const label = T(small ? '📁 РАБОТА' : '📁 МОЯ РАБОТА');
    let fs = small ? 11.5 : 12.5;
    ctx.font = '700 ' + fs + 'px Inter, system-ui, sans-serif';
    while (fs > 9 && ctx.measureText(label).width > pw - 14) { fs -= 0.5; ctx.font = '700 ' + fs + 'px Inter, system-ui, sans-serif'; }
    ctx.fillText(label, px + pw / 2, top + ph / 2 + 1);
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
