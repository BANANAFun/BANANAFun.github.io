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

  // Появление при прокрутке (с задержкой по очереди внутри группы)
  const SEL = '.section .section-head, .section .feature, .section .type, .step-card, .ai-card, .cmp, .checklist li, .faq details, .banner, .alt-ai, .section .cta, .contact';
  const els = Array.from(document.querySelectorAll(SEL));
  const groups = new Map();
  els.forEach(el => {
    const g = el.parentElement; const i = groups.get(g) || 0; groups.set(g, i + 1);
    el.style.setProperty('--d', Math.min(i * 0.08, 0.48) + 's');
    el.classList.add('reveal');
  });
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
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
