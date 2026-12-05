/* Анимации: появление блоков при прокрутке, тень шапки, «печатающийся» промпт на главной. */
(function () {
  'use strict';
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;

  // Тень шапки при прокрутке
  const onScroll = () => { const h = document.querySelector('.site-header'); if (h) h.classList.toggle('scrolled', scrollY > 8); };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  if (reduce || !('IntersectionObserver' in window)) return;
  root.classList.add('js-anim');

  // Заголовки появляются по словам из размытия (как на сайтах Apple)
  function splitWords(el, baseDelay) {
    const walk = node => Array.from(node.childNodes).forEach(n => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
          const w = document.createElement('span'); w.className = 'w'; w.textContent = part; frag.appendChild(w);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1 && !n.classList.contains('w')) walk(n);
    });
    walk(el);
    el.querySelectorAll('.w').forEach((w, i) => w.style.setProperty('--wd', (baseDelay + i * 0.06).toFixed(2) + 's'));
    el.classList.add('words');
  }
  const h1 = document.querySelector('.hero h1');
  if (h1) { splitWords(h1, 0.15); requestAnimationFrame(() => h1.classList.add('in')); }
  document.querySelectorAll('.section-head h2').forEach(h => splitWords(h, 0));

  // Плавный параллакс первого экрана при прокрутке
  const mock = document.querySelector('.mock-wrap');
  const heroText = document.querySelector('.hero .container > div:first-child');
  const blobs = document.querySelector('.blobs');
  let ticking = false;
  function onParallax() {
    ticking = false;
    const y = Math.min(scrollY, 900);
    const k = y / 900;
    if (mock) { mock.style.transform = 'translateY(' + (y * 0.12).toFixed(1) + 'px) scale(' + (1 - k * 0.12).toFixed(3) + ')'; mock.style.opacity = String(Math.max(0, 1 - k * 1.3)); }
    if (heroText) { heroText.style.transform = 'translateY(' + (y * 0.25).toFixed(1) + 'px)'; heroText.style.opacity = String(Math.max(0, 1 - k * 1.6)); }
    if (blobs) blobs.style.transform = 'translateY(' + (y * 0.4).toFixed(1) + 'px)';
  }
  // На телефонах параллакс отключён: на iPhone и слабых Android он даёт рывки при прокрутке.
  const light = window.matchMedia && (matchMedia('(hover: none)').matches || matchMedia('(max-width: 900px)').matches);
  if (!light) addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onParallax); } }, { passive: true });

  // Появление при прокрутке (с задержкой по очереди внутри группы)
  const SEL = '.section .section-head, .game, .section .feature, .section .type, .step-card, .ai-card, .cmp, .checklist li, .faq details, .banner, .alt-ai, .section .cta, .contact';
  const els = Array.from(document.querySelectorAll(SEL));
  const groups = new Map();
  els.forEach(el => {
    const g = el.parentElement; const i = groups.get(g) || 0; groups.set(g, i + 1);
    el.style.setProperty('--d', Math.min(i * 0.08, 0.48) + 's');
    el.classList.add('reveal');
  });
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); e.target.querySelectorAll('.words').forEach(w => w.classList.add('in')); io.unobserve(e.target); }
  }), { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  els.forEach(el => io.observe(el));

  // «Печатающийся» промпт в окне чата
  const t = document.getElementById('typeText');
  if (t) {
    const full = t.textContent;
    const ai = document.querySelector('.cm-msg.ai');
    const caret = document.querySelector('.caret');
    // Резервируем место под весь текст, чтобы окно не меняло высоту во время печати
    const wrap = document.createElement('span'); wrap.className = 'type-wrap';
    const ghost = document.createElement('span'); ghost.className = 'ghost'; ghost.textContent = full;
    t.parentNode.insertBefore(wrap, t); wrap.appendChild(ghost); wrap.appendChild(t); t.classList.add('typed');
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    (async function loop() {
      for (;;) {
        ai.classList.add('wait'); t.textContent = ''; if (caret) caret.style.display = '';
        await sleep(600);
        for (let i = 1; i <= full.length; i++) { t.textContent = full.slice(0, i); if (caret) t.appendChild(caret); await sleep(full[i - 1] === ' ' ? 18 : 28); }
        if (caret) caret.style.display = 'none';
        await sleep(450);
        ai.classList.remove('wait');
        await sleep(5200);
      }
    })();
  }
})();
