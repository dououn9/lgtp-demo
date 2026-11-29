/* Accueil, « Louer un engin » : défilement horizontal automatique sur ordinateur et tablette,
   arrêté dès que la souris ou le doigt se pose dessus. Sur mobile, la petite grille reste. */
(() => {
  'use strict';
  const rail = document.querySelector('[data-rail]');
  if (!rail) return;
  const section = rail.closest('section');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wide = matchMedia('(min-width: 761px)');
  const SPEED = 38; // pixels par seconde
  let pos = 0;
  let last = 0;
  let raf = 0;
  let hold = false;
  let visible = false;
  let resume = 0;

  const clones = () => [...rail.querySelectorAll('.is-clone')];
  function sync() {
    clones().forEach((c) => c.remove());
    if (!wide.matches || reduced) { rail.classList.remove('is-auto'); return; }
    const vis = [...rail.children].filter((c) => !c.hidden);
    if (!vis.length) return;
    vis.forEach((c) => {
      const k = c.cloneNode(true);
      k.classList.add('is-clone'); k.setAttribute('aria-hidden', 'true');
      k.querySelectorAll('a, button').forEach((x) => { x.tabIndex = -1; });
      rail.append(k);
    });
    rail.classList.add('is-auto');
    pos = 0; rail.scrollLeft = 0;
  }
  function half() {
    const c = rail.querySelector('.is-clone');
    const f = [...rail.children].find((x) => !x.hidden && !x.classList.contains('is-clone'));
    return c && f ? c.offsetLeft - f.offsetLeft : 0;
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    if (!hold) {
      const h = half();
      pos += SPEED * dt;
      if (h && pos >= h) pos -= h;
      rail.scrollLeft = pos;
    }
    raf = visible && rail.classList.contains('is-auto') ? requestAnimationFrame(frame) : 0;
  }
  function go() { if (!raf && visible && rail.classList.contains('is-auto')) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function stop() { clearTimeout(resume); hold = true; }
  function release(delay = 0) { clearTimeout(resume); resume = setTimeout(() => { pos = rail.scrollLeft; hold = false; }, delay); }

  rail.addEventListener('pointerenter', stop);
  rail.addEventListener('pointerleave', () => release(200));
  rail.addEventListener('touchstart', stop, { passive: true });
  rail.addEventListener('touchend', () => release(2500), { passive: true });
  rail.addEventListener('focusin', stop);
  rail.addEventListener('focusout', () => release(200));
  section.addEventListener('lgtp:filter', () => { sync(); go(); });
  wide.addEventListener('change', () => { sync(); go(); });
  sync();
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((e) => { visible = e[0].isIntersecting; go(); }, { threshold: 0.1 }).observe(rail);
  } else { visible = true; go(); }
})();
