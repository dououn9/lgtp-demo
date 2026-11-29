/* Galerie de la fiche engin : vignettes, changement de vue et zoom au survol (ou au toucher). */
(() => {
  'use strict';
  const root = document.querySelector('[data-gallery]');
  if (!root) return;
  const main = root.querySelector('[data-main]');
  const img = root.querySelector('[data-main-img]');
  const caption = root.querySelector('[data-caption]');
  const thumbs = [...root.querySelectorAll('.pdp-thumb')];
  let view = { z: 1, x: 50, y: 50 };
  let zoomed = false;

  const apply = (extra = 1, ox = view.x, oy = view.y) => {
    img.style.transformOrigin = `${ox}% ${oy}%`;
    img.style.transform = `scale(${view.z * extra})`;
  };

  function select(btn) {
    thumbs.forEach((t) => t.setAttribute('aria-pressed', String(t === btn)));
    view = { z: Number(btn.dataset.z), x: Number(btn.dataset.x), y: Number(btn.dataset.y) };
    caption.textContent = btn.dataset.label;
    zoomed = false;
    apply();
  }
  thumbs.forEach((t) => {
    t.addEventListener('click', () => select(t));
    t.addEventListener('mouseenter', () => select(t));
  });

  const point = (e) => {
    const r = main.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100];
  };
  main.addEventListener('mousemove', (e) => { const [x, y] = point(e); apply(1.7, x, y); });
  main.addEventListener('mouseleave', () => { zoomed = false; apply(); });
  main.addEventListener('click', (e) => {
    if (e.pointerType === 'mouse') return;
    zoomed = !zoomed;
    const [x, y] = point(e);
    if (zoomed) apply(1.7, x, y); else apply();
  });
})();
