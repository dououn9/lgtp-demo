/*
 * Terrassement animé à partir d'une vraie photo de chantier LG-TP (pelle orange, plateforme de sable du port de Cotonou).
 *
 * La flèche et le bras avec son godet sont deux calques découpés dans la photo (data-fleche, data-bras). La scène
 * « sans bras » (data-fond) reste immobile. Chaque cycle imite une vraie manœuvre de pelle :
 * creuser (le bras ramène le godet vers la machine, au ras du sable), lever, déverser, revenir.
 * Aucune 3D, uniquement la photo.
 */
(() => {
  'use strict';
  const root = document.querySelector('[data-dig]');
  if (!root) return;

  const canvas = root.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const toggle = root.querySelector('[data-dig-toggle]');
  const status = root.querySelector('[data-dig-status]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ----- Réglages (coordonnées dans l'image source 742 x 408) ----- */
  const W = 742;
  const H = 408;
  const BOOM = { x: 96, y: 94 }; // position du calque de la flèche
  const STICK = { x: 262, y: 87 }; // position du calque du bras et du godet
  const FOOT = { x: 104, y: 168 }; // articulation de la flèche sur la cabine
  const ELBOW = { x: 272, y: 104 }; // articulation du bras sur la flèche
  const BUCKET = { x: 318, y: 178 }; // centre du godet au repos
  const GROUND = 196; // niveau du sable où retombe la terre
  const GRAVITY = 760;
  const CYCLE = 5.2; // durée d'un cycle complet, en secondes

  canvas.width = W;
  canvas.height = H;

  const load = (src) => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  const rand = (a, b) => a + Math.random() * (b - a);
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const lerp = (a, b, x) => a + (b - a) * x;

  let fond; let boom; let stick;
  let t = 0;
  let last = 0;
  let raf = 0;
  let playing = false;
  let visible = false;
  let grains = [];
  let cycles = 0;
  let load_ = 0; // quantité de terre dans le godet (0 à 1)
  let lastDump = -1;

  /* Poses successives : [fin de phase (s), angle de la flèche, angle du bras, terre dans le godet] */
  const POSES = [
    [0.0, 0.02, -0.14, 0],
    [1.35, 0.03, 0.52, 1], // creuse : le godet est ramené vers la machine, au ras du sable
    [2.15, -0.1, 0.4, 1], // lève la charge
    [2.45, -0.1, 0.4, 1], // marque un temps
    [3.25, -0.12, -0.3, 0], // déverse : le bras s'ouvre et la terre tombe
    [3.45, -0.12, -0.3, 0],
    [CYCLE, 0.02, -0.14, 0], // revient en position de départ
  ];

  function pose(time) {
    const c = time % CYCLE;
    for (let i = 1; i < POSES.length; i++) {
      if (c <= POSES[i][0]) {
        const a = POSES[i - 1]; const b = POSES[i];
        const x = ease((c - a[0]) / (b[0] - a[0] || 1));
        return { boom: lerp(a[1], b[1], x), stick: lerp(a[2], b[2], x), load: lerp(a[3], b[3], x), phase: i, c };
      }
    }
    return { boom: POSES[0][1], stick: POSES[0][2], load: 0, phase: 1, c };
  }

  const rot = (p, o, a) => ({
    x: o.x + (p.x - o.x) * Math.cos(a) - (p.y - o.y) * Math.sin(a),
    y: o.y + (p.x - o.x) * Math.sin(a) + (p.y - o.y) * Math.cos(a),
  });
  /** Position réelle d'un point du godet (repère du repos) après les mouvements de la flèche et du bras. */
  const bucketAt = (p, dx = 0, dy = 0) => rot(rot({ x: BUCKET.x + dx, y: BUCKET.y + dy }, ELBOW, p.stick), FOOT, p.boom);

  function emit(p, n, kind) {
    for (let i = 0; i < n; i++) {
      const pt = bucketAt(p, rand(-9, 9), rand(2, 12));
      const shade = Math.round(rand(96, 156));
      grains.push({
        x: pt.x, y: pt.y, r: rand(1, 2.6), life: 0,
        vx: kind === 'dump' ? rand(-12, 26) : rand(-70, -10),
        vy: kind === 'dump' ? rand(-4, 22) : rand(-80, -25),
        c: `rgb(${shade + 36},${shade + 8},${shade - 40})`,
        max: kind === 'dump' ? 2 : 0.9,
      });
    }
    if (grains.length > 260) grains.splice(0, grains.length - 260);
  }

  function step(dt) {
    t += dt;
    const p = pose(t);
    if (p.phase === 1 && Math.random() < dt * 34) emit(p, 1, 'dig'); // sable projeté pendant que le godet racle
    if (p.phase === 5 && Math.random() < dt * 120) emit(p, 3, 'dump'); // terre qui coule du godet
    for (const g of grains) {
      g.life += dt;
      g.vy += GRAVITY * dt;
      g.x += g.vx * dt; g.y += g.vy * dt;
      if (g.y > GROUND + rand(0, 14)) { g.y = Math.min(g.y, GROUND + 14); g.vy = 0; g.vx = 0; g.max = Math.min(g.max, g.life + 0.6); }
    }
    grains = grains.filter((g) => g.life < g.max);
    const n = Math.floor(t / CYCLE);
    if (n !== cycles) {
      cycles = n;
      if (status) status.textContent = `Cycle ${n + 1} : la pelle creuse, lève et déverse.`;
    }
    return p;
  }

  function draw(p) {
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(fond, 0, 0, W, H);
    // flèche, puis bras et godet (qui suivent la flèche)
    ctx.save();
    ctx.translate(FOOT.x, FOOT.y);
    ctx.rotate(p.boom);
    ctx.translate(-FOOT.x, -FOOT.y);
    ctx.drawImage(boom, BOOM.x, BOOM.y);
    ctx.translate(ELBOW.x, ELBOW.y);
    ctx.rotate(p.stick);
    ctx.translate(-ELBOW.x, -ELBOW.y);
    ctx.drawImage(stick, STICK.x, STICK.y);
    if (p.load > 0.02) {
      // La terre transportée dans le godet.
      ctx.fillStyle = `rgba(122,96,66,${Math.min(1, p.load * 1.4)})`;
      ctx.beginPath();
      ctx.ellipse(BUCKET.x - 4, BUCKET.y - 6, 13 * p.load, 6 * p.load, 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    for (const g of grains) {
      ctx.globalAlpha = Math.max(0, Math.min(1, (g.max - g.life) * 2));
      ctx.fillStyle = g.c;
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    const dt = Math.min(0.033, (now - last) / 1000 || 0.016);
    last = now;
    draw(step(dt));
    raf = playing && visible ? requestAnimationFrame(frame) : 0;
  }

  function play() {
    if (reduced || playing && raf) return;
    playing = true;
    toggle.setAttribute('aria-pressed', 'false');
    toggle.lastChild.textContent = ' Pause';
    if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }

  function pause() {
    playing = false;
    cancelAnimationFrame(raf); raf = 0;
    toggle.setAttribute('aria-pressed', 'true');
    toggle.lastChild.textContent = ' Reprendre';
  }

  toggle.addEventListener('click', () => (playing ? pause() : play()));

  Promise.all([load(root.dataset.fond), load(root.dataset.fleche), load(root.dataset.bras)])
    .then(([f, a, b]) => {
      fond = f; boom = a; stick = b;
      draw(pose(0));
      root.classList.add('is-ready');
      if (reduced) { toggle.hidden = true; status.textContent = 'Animation désactivée (réduction des animations).'; return; }
      // L'animation ne tourne que lorsque la scène est visible à l'écran.
      if ('IntersectionObserver' in window) {
        new IntersectionObserver((entries) => {
          visible = entries[0].isIntersecting;
          if (visible && playing && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
        }, { threshold: 0.3 }).observe(canvas);
      } else visible = true;
      playing = false;
      play();
    })
    .catch(() => { status.textContent = 'L’animation n’a pas pu se charger.'; toggle.hidden = true; });
})();
