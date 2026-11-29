/*
 * Démolition animée à partir d'une vraie photo de chantier LG-TP.
 *
 * Le bâtiment (isolé en comparant la photo à la même scène sans bâtiment) est découpé en blocs. Le bras de la pelle
 * est formé de deux calques découpés dans la photo : la flèche (pied -> coude) et le bras (coude -> bout). Un petit
 * calcul de cinématique inverse articule les deux pour amener l'outil, un brise-roche (le « piquet »), au contact
 * de la façade. La pelle démolit niveau par niveau, de haut en bas : à chaque coup du piquet, les blocs touchés
 * se détachent et tombent en gravats ; quand un étage est abattu, le bras descend au suivant. Aucune 3D.
 */
(() => {
  'use strict';
  const root = document.querySelector('[data-demolition]');
  if (!root) return;

  const canvas = root.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const startBtn = root.querySelector('[data-demo-start]');
  const resetBtn = root.querySelector('[data-demo-reset]');
  const status = root.querySelector('[data-demo-status]');
  const pill = root.querySelector('[data-demo-pct]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ----- Réglages (coordonnées dans l'image source 1185 x 798) ----- */
  const W = 1185;
  const H = 798;
  const REGION = { x: 20, y: 20, w: 830, h: 535 }; // zone où se trouve le bâtiment
  const COLS = 27;
  const ROWS = 18;
  const LEVELS = ROWS / 3; // étages de blocs (3 rangées de cases chacun)
  const GROUND = 540; // sol au pied du bâtiment
  const GRAVITY = 1500; // px/s²
  const BIN = 24; // largeur des colonnes du tas de gravats
  const PILE_CENTER = 470;
  const pileCap = (x) => 34 + 86 * Math.max(0, 1 - Math.pow((x - PILE_CENTER) / 470, 2));

  /* Bras : pied de flèche, coude et bout de bras au repos, et position des calques dans la photo. */
  const PIVOT = { x: 940, y: 402 };
  const ELBOW0 = { x: 866, y: 172 };
  const END0 = { x: 733, y: 116 };
  const BOOM_POS = { x: 855, y: 167 };
  const STICK_POS = { x: 731, y: 113 };
  const L1 = Math.hypot(ELBOW0.x - PIVOT.x, ELBOW0.y - PIVOT.y);
  const L2 = Math.hypot(END0.x - ELBOW0.x, END0.y - ELBOW0.y);
  const ANG_E0 = Math.atan2(ELBOW0.y - PIVOT.y, ELBOW0.x - PIVOT.x);
  const ANG_L2 = Math.atan2(END0.y - ELBOW0.y, END0.x - ELBOW0.x);
  const TOOL = { len: 56, dx: -0.993, dy: 0.12 }; // brise-roche : longueur et direction (vers la façade)
  const BLOWS_PER_LEVEL = 2;

  canvas.width = W;
  canvas.height = H;

  const mk = () => Object.assign(document.createElement('canvas'), { width: W, height: H });
  const load = (src) => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  const rand = (a, b) => a + Math.random() * (b - a);

  let photo, fond, boomImg, stickImg;
  let layer; // bâtiment seul, fond transparent
  let reveal; // scène vide visible uniquement là où se trouvait le bâtiment
  const base = mk(); const baseCtx = base.getContext('2d');
  const pile = mk(); const pileCtx = pile.getContext('2d');
  let tiles = [];
  let order = [];
  let heap = [];
  let dust = [];
  let t = 0;
  let last = 0;
  let raf = 0;
  let state = 'idle'; // idle | playing | done
  let shake = 0;
  let keys = []; // trajectoire de la pointe de l'outil
  let blows = [];
  let arm = { boom: 0, stick: 0, E: ELBOW0, S: END0, shake: 0 };
  let endTime = 0;
  let hammer = 0;
  let faces = []; // abscisse de la façade pour chaque étage
  let removed = 0;

  /* ----- Préparation : isole le bâtiment en comparant la photo à la scène vide ----- */
  function buildLayer() {
    const a = mk(); const b = mk();
    a.getContext('2d').drawImage(photo, 0, 0, W, H);
    b.getContext('2d').drawImage(fond, 0, 0, W, H);
    const pa = a.getContext('2d').getImageData(0, 0, W, H).data;
    const pb = b.getContext('2d').getImageData(0, 0, W, H).data;
    layer = mk();
    const lctx = layer.getContext('2d');
    const out = lctx.createImageData(W, H);
    const o = out.data;
    const x1 = REGION.x + REGION.w;
    const y1 = REGION.y + REGION.h;
    for (let y = REGION.y; y < y1; y++) {
      for (let x = REGION.x; x < x1; x++) {
        const i = (y * W + x) * 4;
        const diff = Math.abs(pa[i] - pb[i]) + Math.abs(pa[i + 1] - pb[i + 1]) + Math.abs(pa[i + 2] - pb[i + 2]);
        const alpha = Math.max(0, Math.min(255, (diff - 55) * 5));
        if (alpha) {
          // Les vides des fenêtres, très sombres, tombent en gros carrés noirs : on les ramène vers un ton béton.
          const lum = 0.3 * pa[i] + 0.59 * pa[i + 1] + 0.11 * pa[i + 2];
          const k = lum < 95 ? ((95 - lum) / 95) * 0.8 : 0;
          o[i] = pa[i] + (150 - pa[i]) * k;
          o[i + 1] = pa[i + 1] + (141 - pa[i + 1]) * k;
          o[i + 2] = pa[i + 2] + (128 - pa[i + 2]) * k;
          o[i + 3] = alpha;
        }
      }
    }
    lctx.putImageData(out, 0, 0);
    // Scène vide limitée à l'empreinte du bâtiment (dilatée de quelques pixels pour effacer les halos).
    const mask = mk();
    const mctx = mask.getContext('2d');
    for (const [dx, dy] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, 2], [2, -2], [-2, -2]]) mctx.drawImage(layer, dx, dy);
    reveal = mk();
    const rctx = reveal.getContext('2d');
    rctx.drawImage(fond, 0, 0, W, H);
    rctx.globalCompositeOperation = 'destination-in';
    rctx.drawImage(mask, 0, 0);
    // Compte les pixels utiles de chaque bloc pour ignorer les blocs vides.
    const tw = REGION.w / COLS;
    const th = REGION.h / ROWS;
    tiles = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const x = Math.round(REGION.x + c * tw);
        const y = Math.round(REGION.y + r * th);
        const w = Math.round(REGION.x + (c + 1) * tw) - x;
        const h = Math.round(REGION.y + (r + 1) * th) - y;
        let solid = 0;
        for (let yy = y; yy < y + h; yy += 2) for (let xx = x; xx < x + w; xx += 2) if (o[(yy * W + xx) * 4 + 3] > 128) solid++;
        tiles.push({ c, r, x, y, w, h, solid: solid / ((w * h) / 4) });
      }
    }
    // Pour chaque étage, abscisse médiane du bord droit du bâtiment : c'est là que le piquet vient frapper.
    faces = [];
    const bandH = REGION.h / LEVELS;
    for (let lv = 0; lv < LEVELS; lv++) {
      const edges = [];
      for (let y = Math.round(REGION.y + lv * bandH + bandH * 0.25); y < REGION.y + (lv + 0.75) * bandH; y += 4) {
        for (let x = REGION.x + REGION.w - 1; x > REGION.x; x--) if (o[(y * W + x) * 4 + 3] > 128) { edges.push(x); break; }
      }
      edges.sort((a, b) => a - b);
      faces.push(edges.length ? edges[Math.floor(edges.length / 2)] : null);
    }
  }

  /* ----- Réinitialisation ----- */
  function reset() {
    cancelAnimationFrame(raf);
    state = 'idle'; t = 0; shake = 0; removed = 0; dust = []; hammer = 0;
    root.classList.remove('is-playing', 'is-done', 'is-shaking');
    heap = Array.from({ length: Math.ceil(W / BIN) + 2 }, () => GROUND);
    baseCtx.clearRect(0, 0, W, H);
    baseCtx.drawImage(photo, 0, 0, W, H);
    pileCtx.clearRect(0, 0, W, H);

    // Les blocs sont regroupés par 3 x 3 cases ; chaque groupe appartient à un étage.
    const chunks = new Map();
    for (const k of tiles) {
      const key = `${Math.floor(k.c / 3)}-${Math.floor(k.r / 3)}`;
      if (!chunks.has(key)) {
        chunks.set(key, {
          level: Math.floor(k.r / 3),
          cx: REGION.x + (Math.floor(k.c / 3) * 3 + 1.5) * (REGION.w / COLS),
          cy: REGION.y + (Math.floor(k.r / 3) * 3 + 1.5) * (REGION.h / ROWS),
          solid: 0, released: false,
        });
      }
      k.chunk = chunks.get(key);
      k.chunk.solid += k.solid;
      k.t0 = Infinity; // le bloc ne bouge que lorsqu'un coup l'atteint
      k.s = 0; // 0 en place, 1 en chute, 2 posé
      k.px = k.x + k.w / 2; k.py = k.y + k.h / 2; k.vx = 0; k.vy = 0; k.rot = 0; k.vr = 0;
    }
    planBlows([...chunks.values()]);
    solveArm(REST_TIP, false);
    setUi(0);
    status.textContent = 'La pelle est prête. Lancez la démolition.';
    startBtn.disabled = false;
    draw();
  }

  /* ----- Simulation ----- */
  function puff(x, y, size = 1, alpha = 0.4) {
    if (dust.length > 170) dust.shift();
    dust.push({ x, y, r: rand(10, 20) * size, grow: rand(14, 28) * size, vx: rand(-26, 18), vy: rand(-46, -12), a: alpha, life: 0, max: rand(1.1, 2.1) });
  }

  function land(k) {
    // Le bloc roule vers la colonne voisine la plus basse, ce qui remplit le tas de façon naturelle.
    let bin = Math.max(0, Math.min(heap.length - 1, Math.floor(k.px / BIN)));
    for (let n = Math.max(0, bin - 3); n <= Math.min(heap.length - 1, bin + 3); n++) if (heap[n] - rand(0, 14) > heap[bin]) bin = n;
    const top = heap[bin];
    k.px = bin * BIN + BIN / 2 + rand(-6, 6);
    k.s = 2;
    k.py = top - k.h / 2 + rand(-2, 5);
    k.rot = rand(-0.8, 0.8);
    pileCtx.save();
    pileCtx.translate(k.px, k.py);
    pileCtx.rotate(k.rot);
    pileCtx.drawImage(layer, k.x, k.y, k.w, k.h, -k.w / 2, -k.h / 2, k.w, k.h);
    pileCtx.restore();
    const cap = (n) => GROUND - pileCap(n * BIN);
    heap[bin] = Math.max(cap(bin), top - 8);
    for (const n of [bin - 1, bin + 1]) if (n >= 0 && n < heap.length) heap[n] = Math.min(heap[n], Math.max(cap(n), heap[bin] + 16));
    if (Math.random() < 0.38) puff(k.px, top - 4, 1, 0.34);
    shake = Math.min(1.6, shake + 0.22);
  }

  const easeIn = (x) => x * x * x;
  const easeOut = (x) => 1 - Math.pow(1 - x, 3);
  const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const toolDir = Math.hypot(TOOL.dx, TOOL.dy);
  const DX = TOOL.dx / toolDir; const DY = TOOL.dy / toolDir;
  const REST_TIP = { x: END0.x + DX * TOOL.len, y: END0.y + DY * TOOL.len };

  /**
   * Planning des coups : étage par étage, de haut en bas. Chaque coup a un point d'approche, un recul (prise d'élan),
   * une frappe rapide (l'impact) et un retour ; le bras se déplace ensuite jusqu'au coup suivant.
   */
  function planBlows(allChunks) {
    keys = []; blows = [];
    let at = 0.5;
    let pos = REST_TIP;
    keys.push({ t: 0, p: REST_TIP, ease: easeInOut });
    for (let lv = 0; lv < LEVELS; lv++) {
      const list = allChunks.filter((c) => c.level === lv && c.solid > 0.3);
      if (!list.length || faces[lv] == null) continue;
      list.sort((a, b) => b.cx - a.cx); // du plus proche de la pelle au plus éloigné
      for (let j = 0; j < BLOWS_PER_LEVEL; j++) {
        const face = { x: Math.max(560, faces[lv] - j * 55), y: REGION.y + (lv + 0.5) * (REGION.h / LEVELS) + (j ? 14 : -16) };
        const approach = { x: face.x - DX * 20, y: face.y - DY * 20 };
        const back = { x: face.x - DX * 34, y: face.y - DY * 34 };
        const travel = 0.4 + Math.hypot(approach.x - pos.x, approach.y - pos.y) / 420;
        const tA = at + travel; const tB = tA + 0.18; const tC = tB + 0.13; const tD = tC + 0.3;
        keys.push({ t: tA, p: approach, ease: easeInOut }, { t: tB, p: back, ease: easeInOut }, { t: tC, p: face, ease: easeIn }, { t: tD, p: approach, ease: easeOut });
        blows.push({ t: tC, face, lv, j, last: j === BLOWS_PER_LEVEL - 1, done: false, list });
        at = tD; pos = approach;
      }
    }
    keys.push({ t: at + 1.0, p: REST_TIP, ease: easeInOut });
    endTime = at + 1.0;
  }

  /** Position voulue de la pointe de l'outil à l'instant donné. */
  function tipAt(time) {
    if (time >= keys[keys.length - 1].t) return keys[keys.length - 1].p;
    let n = 1;
    while (keys[n].t < time) n++;
    const a = keys[n - 1]; const b = keys[n];
    const x = b.ease((time - a.t) / (b.t - a.t || 1));
    return { x: a.p.x + (b.p.x - a.p.x) * x, y: a.p.y + (b.p.y - a.p.y) * x };
  }

  /** Cinématique inverse à deux segments : calcule les angles de la flèche et du bras pour que l'outil touche le point visé. */
  function solveArm(tip, vibrate) {
    const v = vibrate ? Math.sin(t * 150) * 1.6 : 0;
    const S = { x: tip.x - DX * TOOL.len + v, y: tip.y - DY * TOOL.len };
    let dx = S.x - PIVOT.x; let dy = S.y - PIVOT.y;
    const d = Math.min(L1 + L2 - 4, Math.max(Math.abs(L1 - L2) + 12, Math.hypot(dx, dy)));
    const phi = Math.atan2(dy, dx);
    const alpha = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
    const eDir = phi + alpha; // le coude reste au-dessus, comme sur la photo
    const E = { x: PIVOT.x + L1 * Math.cos(eDir), y: PIVOT.y + L1 * Math.sin(eDir) };
    const Sc = { x: PIVOT.x + d * Math.cos(phi), y: PIVOT.y + d * Math.sin(phi) };
    arm = { boom: eDir - ANG_E0, stick: Math.atan2(Sc.y - E.y, Sc.x - E.x) - ANG_L2, E, S: Sc };
  }

  /** Impact du piquet : poussière, secousse, détachement des blocs. */
  function impact(b) {
    b.done = true;
    for (let n = 0; n < 5; n++) puff(b.face.x + rand(-10, 18), b.face.y + rand(-22, 22), 1.1 + n * 0.1, 0.5);
    shake = Math.min(1.8, shake + 1.0);
    hammer = t + 0.35;
    const todo = b.list.filter((c) => !c.released);
    const take = b.last ? todo : todo.slice(0, Math.max(1, Math.ceil(todo.length * 0.5)));
    for (const c of take) {
      c.released = true;
      // Le choc se propage depuis le point frappé : les blocs voisins cèdent les premiers.
      const delay = 0.05 + (Math.hypot(c.cx - b.face.x, c.cy - b.face.y) / 700) * 0.9;
      for (const k of tiles) if (k.chunk === c) k.t0 = t + delay + rand(0, 0.2);
    }
  }

  function done() {
    return t > endTime && blows.every((b) => b.done) && !tiles.some((k) => k.s === 0 || k.s === 1);
  }

  function step(dt) {
    t += dt;
    solveArm(tipAt(t), t < hammer);
    for (const b of blows) if (!b.done && t >= b.t) impact(b);
    let falling = 0;
    let waiting = 0;
    for (const k of tiles) {
      if (k.s === 0) {
        if (t >= k.t0) {
          baseCtx.drawImage(reveal, k.x, k.y, k.w, k.h, k.x, k.y, k.w, k.h); // le bâtiment disparaît de la case
          removed++;
          if (k.solid > 0.06) {
            k.s = 1;
            k.vx = rand(-30, 36); k.vy = rand(-90, 10); k.vr = rand(-3.2, 3.2);
            if (Math.random() < 0.14) puff(k.px, k.py, 1.1, 0.3);
          } else {
            k.s = 2; // case sans matière : simplement effacée
          }
        } else waiting++;
      }
      if (k.s === 1) {
        falling++;
        k.vy += GRAVITY * dt;
        k.px += k.vx * dt; k.py += k.vy * dt; k.rot += k.vr * dt;
        const bin = Math.max(0, Math.min(heap.length - 1, Math.floor(k.px / BIN)));
        if (k.py + k.h / 2 >= heap[bin]) land(k);
      }
    }
    for (const d of dust) { d.life += dt; d.x += d.vx * dt; d.y += d.vy * dt; d.r += d.grow * dt; d.vy *= 0.985; }
    dust = dust.filter((d) => d.life < d.max);
    shake = Math.max(0, shake - dt * 1.6);
    return { falling, waiting };
  }

  /* ----- Dessin ----- */
  /** Flèche, bras, puis le brise-roche (dessiné : un corps d'acier et un long piquet pointu). */
  function drawArm() {
    ctx.save();
    ctx.translate(PIVOT.x, PIVOT.y); ctx.rotate(arm.boom); ctx.translate(-PIVOT.x, -PIVOT.y);
    ctx.drawImage(boomImg, BOOM_POS.x, BOOM_POS.y);
    ctx.restore();
    ctx.save();
    ctx.translate(arm.E.x, arm.E.y); ctx.rotate(arm.stick); ctx.translate(-ELBOW0.x, -ELBOW0.y);
    ctx.drawImage(stickImg, STICK_POS.x, STICK_POS.y);
    ctx.restore();
    ctx.save();
    ctx.translate(arm.S.x, arm.S.y);
    ctx.rotate(Math.atan2(DY, DX));
    const g = ctx.createLinearGradient(0, -8, 0, 8);
    g.addColorStop(0, '#6b727a'); g.addColorStop(0.45, '#3d434a'); g.addColorStop(1, '#22262b');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.roundRect(-4, -8, 30, 16, 3); ctx.fill(); // corps du brise-roche
    ctx.fillStyle = '#ffb400';
    ctx.fillRect(2, -8, 4, 16); // bague jaune
    const s = ctx.createLinearGradient(0, -3.5, 0, 3.5);
    s.addColorStop(0, '#c9ced3'); s.addColorStop(0.5, '#8b9299'); s.addColorStop(1, '#4b5258');
    ctx.fillStyle = s;
    ctx.beginPath(); ctx.moveTo(26, -3.6); ctx.lineTo(TOOL.len - 8, -3); ctx.lineTo(TOOL.len, 0); ctx.lineTo(TOOL.len - 8, 3); ctx.lineTo(26, 3.6); ctx.closePath(); ctx.fill(); // piquet
    ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(base, 0, 0);
    ctx.drawImage(pile, 0, 0);
    for (const k of tiles) {
      if (k.s !== 1) continue;
      ctx.save();
      ctx.translate(k.px, k.py);
      ctx.rotate(k.rot);
      ctx.drawImage(layer, k.x, k.y, k.w, k.h, -k.w / 2, -k.h / 2, k.w, k.h);
      ctx.restore();
    }
    drawArm();
    for (const d of dust) {
      const p = d.life / d.max;
      const a = d.a * (1 - p) * Math.min(1, d.life * 6);
      const g = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r);
      g.addColorStop(0, `rgba(206,190,164,${a})`);
      g.addColorStop(1, 'rgba(206,190,164,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function setUi(pct) {
    pill.textContent = `${pct} % démoli`;
    if (state !== 'playing') return;
    status.textContent = pct < 20 ? 'Le piquet attaque l’étage supérieur…' : pct < 60 ? 'La pelle descend étage par étage.' : pct < 92 ? 'Le bâtiment s’effondre.' : 'Il ne reste presque rien.';
  }

  function finish() {
    state = 'done';
    root.classList.remove('is-playing', 'is-shaking');
    root.classList.add('is-done');
    setUi(100);
    status.textContent = 'Démolition terminée. Un chantier à démolir ? Demandez votre devis.';
    startBtn.disabled = false;
    startBtn.lastChild.textContent = ' Rejouer';
  }

  function frame(now) {
    const dt = Math.min(0.033, (now - last) / 1000 || 0.016);
    last = now;
    const { falling, waiting } = step(dt);
    draw();
    setUi(Math.min(100, Math.round((removed / tiles.length) * 100)));
    root.classList.toggle('is-shaking', shake > 0.6);
    if (done() && dust.length < 4) return finish();
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (state === 'playing') return;
    if (state === 'done') reset();
    state = 'playing';
    root.classList.add('is-playing');
    startBtn.disabled = true;
    status.textContent = 'La pelle attaque la façade…';
    if (reduced) {
      for (let i = 0; i < 4000 && !done(); i++) step(1 / 30);
      dust = []; draw(); finish();
      return;
    }
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  startBtn.addEventListener('click', start);
  resetBtn.addEventListener('click', () => { startBtn.lastChild.textContent = ' Lancer la démolition'; reset(); });

  Promise.all([load(root.dataset.photo), load(root.dataset.fond), load(root.dataset.boom), load(root.dataset.stick)])
    .then(([p, f, a, b]) => {
      photo = p; fond = f; boomImg = a; stickImg = b;
      buildLayer();
      reset();
      root.classList.add('is-ready');
      // La machine travaille d'elle-même dès que la scène est bien visible.
      if (!reduced && 'IntersectionObserver' in window) {
        const io = new IntersectionObserver((entries) => {
          if (entries[0].isIntersecting) { io.disconnect(); setTimeout(() => state === 'idle' && start(), 700); }
        }, { threshold: 0.65 });
        io.observe(canvas);
      }
    })
    .catch(() => { status.textContent = 'La simulation n’a pas pu se charger.'; startBtn.disabled = true; });
})();
