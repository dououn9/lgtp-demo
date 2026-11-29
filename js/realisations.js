/* Réalisations : filtre initial par ?type=, mur de photos qui défile en colonnes, visionneuse photo. */
(() => {
  'use strict';
  const wall = document.querySelector('[data-wall]');
  const section = wall && wall.closest('section');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let data = [];
  try { data = JSON.parse(document.getElementById('wall-data').textContent); } catch (e) { /* grille statique */ }
  const mq = matchMedia('(max-width: 760px)');
  let filter = 'tout';

  function item(w) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'wall-item'; b.dataset.zoom = w.src; b.dataset.type = w.type;
    b.setAttribute('aria-label', `Agrandir : ${w.title}`);
    const i = document.createElement('img');
    i.src = w.src; i.alt = w.title; i.loading = 'eager';
    const c = document.createElement('span'); c.textContent = w.title;
    b.append(i, c);
    return b;
  }
  function build() {
    if (!wall || !data.length || reduced) return;
    const list = data.filter((w) => filter === 'tout' || w.type === filter);
    wall.querySelectorAll('.wall-cols').forEach((n) => n.remove());
    wall.querySelector('.wall-static').hidden = true;
    const n = mq.matches ? 2 : 3;
    const cols = document.createElement('div');
    cols.className = 'wall-cols';
    for (let c = 0; c < n; c++) {
      const mine = list.filter((_, i) => i % n === c);
      if (!mine.length) continue;
      let seq = [...mine];
      while (seq.length < 6) seq = seq.concat(mine);
      const col = document.createElement('div');
      col.className = `wall-col ${c % 2 ? 'down' : 'up'}`;
      col.style.setProperty('--dur', `${seq.length * (9 + c * 2)}s`);
      const track = document.createElement('div');
      track.className = 'wall-track';
      [0, 1].forEach((k) => {
        const half = document.createElement('div');
        half.className = 'wall-half';
        if (k) half.setAttribute('aria-hidden', 'true');
        seq.forEach((w, i) => {
          const el = item(w);
          el.style.setProperty('--r', ['4 / 5', '1 / 1', '4 / 3'][(i + c) % 3]);
          if (k) el.tabIndex = -1;
          half.append(el);
        });
        track.append(half);
      });
      col.append(track);
      cols.append(col);
    }
    wall.prepend(cols);
    wall.classList.add('is-live');
  }
  if (wall) {
    section.addEventListener('lgtp:filter', (e) => { filter = e.detail; build(); });
    mq.addEventListener('change', build);
    build();
  }
  const type = new URLSearchParams(location.search).get('type');
  if (type) document.querySelector(`.chips button[data-filter="${type}"]`)?.click();

  const box = document.querySelector('.lightbox');
  if (!box) return;
  const big = box.querySelector('img');
  box.classList.add('single');
  document.addEventListener('click', (e) => {
    const z = e.target.closest('[data-zoom]');
    if (z) {
      big.src = z.dataset.zoom;
      big.alt = z.querySelector('img') ? z.querySelector('img').alt : '';
      box.showModal();
    } else if (e.target === box || e.target.closest('.lightbox-close')) box.close();
  });
})();
