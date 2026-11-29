/*
 * « Comment on traite votre demande ? » : petite vidéo motion design (20 s), dessinée et montée par le code.
 * Aucun fichier vidéo : une timeline pilote un canvas, et le navigateur fabrique le bruit de clavier (Web Audio).
 * Le son démarre au clic sur « Lancer la vidéo » (les navigateurs interdisent de le lancer tout seul).
 */
(() => {
  'use strict';
  const root = document.querySelector('[data-video]');
  if (!root) return;
  const canvas = root.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const bMute = root.querySelector('[data-video-mute]');

  const W = 1280;
  const H = 720;
  const DUR = 20.5;
  const START = 3.5; // la vidéo commence directement sur la première scène (sans carte-titre)
  canvas.width = W;
  canvas.height = H;

  const INK = '#14171a';
  const ORANGE = '#ff6a13';
  const TINT = '#f3efe7';
  const LINE = '#e6e1d6';
  const MUTED = '#5b6168';
  const cs = getComputedStyle(document.documentElement);
  const DISPLAY = cs.getPropertyValue('--font-display').trim() || 'sans-serif';
  const BODY = cs.getPropertyValue('--font-body').trim() || 'sans-serif';

  const P = {
    pin: new Path2D('M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z'),
    cal: new Path2D('M5 5h14v15H5zM5 10h14M9 3v4M15 3v4'),
    truck: new Path2D('M3 6h11v10H3zM14 9h4l3 3v4h-7M7 19a1.8 1.8 0 1 0 0-3.6A1.8 1.8 0 0 0 7 19zM17 19a1.8 1.8 0 1 0 0-3.6A1.8 1.8 0 0 0 17 19z'),
    tick: new Path2D('M5 12.5l4.5 4.5L19 7.5'),
    plane: new Path2D('M3 11l18-8-8 18-2-8z'),
  };
  const logo = new Image();
  logo.src = ((window.__R||'/')+'img/logo-lgtp.png');

  /* ---------- Utilitaires de dessin ---------- */
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const prog = (t, a, d) => clamp((t - a) / d);
  const out = (x) => 1 - Math.pow(1 - x, 3);
  const inOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const back = (x) => { const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  const font = (w, s, f = BODY) => { ctx.font = `${w} ${s}px ${f}`; };
  function rr(x, y, w, h, r, fill, stroke, lw = 2) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }
  function icon(path, cx, cy, size, color, lw = 2) {
    const k = size / 24;
    ctx.save();
    ctx.translate(cx - size / 2, cy - size / 2);
    ctx.scale(k, k);
    ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.stroke(path);
    ctx.restore();
  }
  function pop(cx, cy, p, fn) {
    if (p <= 0) return;
    const k = back(p);
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(k, k); ctx.translate(-cx, -cy);
    ctx.globalAlpha = clamp(p * 3);
    fn();
    ctx.restore();
  }

  /* ---------- Son (Web Audio) ---------- */
  let ac = null;
  let master = null;
  let muted = true;
  let noise = null;
  function initAudio() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = muted ? 0 : 0.7;
    master.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function env(g, t0, peak, dur) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }
  const live = () => ac && !muted && playing;
  function click() {
    if (!live()) return;
    const t0 = ac.currentTime;
    const s = ac.createBufferSource(); s.buffer = noise; s.playbackRate.value = 0.8 + Math.random() * 0.5;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800 + Math.random() * 1400; f.Q.value = 0.9;
    const g = ac.createGain(); env(g, t0, 0.16, 0.04);
    s.connect(f); f.connect(g); g.connect(master); s.start(t0, Math.random() * 0.5, 0.06);
    const o = ac.createOscillator(); o.type = 'square'; o.frequency.value = 140 + Math.random() * 40;
    const g2 = ac.createGain(); env(g2, t0, 0.025, 0.03);
    o.connect(g2); g2.connect(master); o.start(t0); o.stop(t0 + 0.04);
  }
  function whoosh(dur = 0.6, hi = 3200) {
    if (!live()) return;
    const t0 = ac.currentTime;
    const s = ac.createBufferSource(); s.buffer = noise; s.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(300, t0); f.frequency.exponentialRampToValueAtTime(hi, t0 + dur * 0.8);
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.28, t0 + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t0); s.stop(t0 + dur);
  }
  function blip(f0 = 620, f1 = 980) {
    if (!live()) return;
    const t0 = ac.currentTime;
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + 0.09);
    const g = ac.createGain(); env(g, t0, 0.2, 0.16);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + 0.2);
  }
  function chime() {
    if (!live()) return;
    const t0 = ac.currentTime;
    [880, 1320, 1760].forEach((fr, i) => {
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = fr;
      const g = ac.createGain(); env(g, t0 + i * 0.09, 0.17 / (i + 1), 0.9);
      o.connect(g); g.connect(master); o.start(t0 + i * 0.09); o.stop(t0 + 1.2);
    });
  }

  /* ---------- Texte « tapé » avec bruit de clavier ---------- */
  const last = {};
  function typed(id, str, t, start, cps) {
    const n = Math.max(0, Math.min(str.length, Math.floor((t - start) * cps)));
    if (n > (last[id] || 0)) click();
    last[id] = n;
    return str.slice(0, n);
  }
  function caret(x, y, h, t) {
    if (Math.floor(t * 2.2) % 2 === 0) { ctx.fillStyle = ORANGE; ctx.fillRect(x + 3, y - h * 0.8, 4, h); }
  }

  /* ---------- Montage : instants clés ---------- */
  const WIPES = [3.5, 9.1, 14.5, 18.7]; // centre de chaque transition (0,6 s de large)
  const CUES = [
    ...WIPES.map((w) => ({ t: w - 0.3, f: () => whoosh() })),
    { t: 3.8 + 2.35, f: () => blip() }, { t: 3.8 + 3.25, f: () => blip() }, { t: 3.8 + 4.45, f: () => blip() },
    { t: 9.4 + 2.9, f: () => whoosh(0.5, 4500) }, { t: 9.4 + 3.8, f: () => blip(500, 800) },
    { t: 14.8 + 2.0, f: () => chime() }, { t: 19.0, f: () => chime() },
  ].sort((a, b) => a.t - b.t);
  let cueIdx = 0;

  /* ---------- Décor commun ---------- */
  function bg(t) {
    ctx.fillStyle = INK; ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W * 0.85, 40, 10, W * 0.85, 40, 520);
    g.addColorStop(0, 'rgba(255,106,19,.22)'); g.addColorStop(1, 'rgba(255,106,19,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.globalAlpha = 0.07; ctx.fillStyle = '#fff';
    for (let i = -2; i < 20; i++) { ctx.fillRect(((i * 120 + t * 20) % (W + 240)) - 120, H - 10, 60, 10); }
    ctx.restore();
  }
  function head(num, text, s) {
    pop(150, 150, prog(s, 0, 0.45), () => {
      ctx.beginPath(); ctx.arc(150, 150, 42, 0, 7); ctx.fillStyle = ORANGE; ctx.fill();
      font(800, 46, DISPLAY); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(num), 150, 153);
    });
    const str = typed('h' + num, text, s, 0.35, 22);
    font(800, 56, DISPLAY); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(str, 220, 152);
    if (s > 0.3 && s < 3.5) caret(220 + ctx.measureText(str).width, 152, 52, s);
  }

  /* ---------- Scènes ---------- */
  function sceneTitle(t) {
    font(700, 22, BODY); ctx.letterSpacing = '5px'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.globalAlpha = out(prog(t, 0, 0.6)); ctx.fillStyle = ORANGE;
    ctx.fillText('LG-TP  ·  DÉMOLITION  ·  TERRASSEMENT  ·  LOCATION', W / 2, 215);
    ctx.globalAlpha = 1; ctx.letterSpacing = '0px';
    const l1 = 'Comment on traite ';
    const l2 = 'votre demande ?';
    const str = typed('title', l1 + l2, t, 0.35, 14);
    font(800, 92, DISPLAY);
    const w1 = ctx.measureText(l1.trim()).width;
    const w2 = ctx.measureText(l2).width;
    ctx.textAlign = 'left';
    const a = str.slice(0, l1.length);
    const b = str.slice(l1.length);
    const x1 = (W - w1) / 2;
    const x2 = (W - w2) / 2;
    ctx.fillStyle = '#fff';
    ctx.fillText(a.trimEnd(), x1, 320);
    ctx.fillText(b, x2, 430);
    if (str.length <= l1.length) caret(x1 + ctx.measureText(a.trimEnd()).width, 320, 86, t);
    else caret(x2 + ctx.measureText(b).width, 430, 86, t);
    const u = out(prog(t, 2.7, 0.6));
    ctx.fillStyle = ORANGE; ctx.fillRect(W / 2 - 110 * u, 500, 220 * u, 8);
  }

  function sceneOne(s) {
    head(1, 'Vous décrivez votre chantier', s);
    const cx = 290; const w = 700; const h = 420;
    const p = out(prog(s, 0.3, 0.55));
    const cy = 245 + (1 - p) * 90;
    ctx.save(); ctx.globalAlpha = p;
    ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
    rr(cx, cy, w, h, 26, '#fff');
    ctx.restore();
    ctx.save(); ctx.globalAlpha = p;
    const rows = [
      { id: 'r1', path: P.pin, label: 'Lieu du chantier', val: 'Cotonou, Port autonome', st: 0.9, cps: 16, tick: 2.35 },
      { id: 'r2', path: P.cal, label: 'Dates', val: '12 au 20 juin', st: 2.4, cps: 16, tick: 3.25 },
      { id: 'r3', path: P.truck, label: 'Engin souhaité', val: 'Pelle Liebherr 945', st: 3.3, cps: 17, tick: 4.45 },
    ];
    rows.forEach((r, i) => {
      const top = cy + 30 + i * 130;
      ctx.beginPath(); ctx.arc(cx + 72, top + 42, 30, 0, 7); ctx.fillStyle = TINT; ctx.fill();
      icon(r.path, cx + 72, top + 42, 34, INK, 2.2);
      font(600, 20, BODY); ctx.fillStyle = MUTED; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillText(r.label, cx + 130, top + 22);
      const str = typed(r.id, r.val, s, r.st, r.cps);
      font(700, 36, DISPLAY); ctx.fillStyle = INK;
      ctx.fillText(str, cx + 130, top + 66);
      if (s >= r.st && s < r.tick + 0.1) caret(cx + 130 + ctx.measureText(str).width, top + 66, 38, s);
      ctx.fillStyle = LINE; ctx.fillRect(cx + 130, top + 82, 430, 3);
      pop(cx + 640, top + 50, prog(s, r.tick, 0.4), () => {
        ctx.beginPath(); ctx.arc(cx + 640, top + 50, 24, 0, 7); ctx.fillStyle = ORANGE; ctx.fill();
        icon(P.tick, cx + 640, top + 50, 28, '#fff', 3);
      });
    });
    ctx.restore();
  }

  function pointer(x, y, press) {
    ctx.save(); ctx.translate(x, y); ctx.scale(1 - press * 0.12, 1 - press * 0.12);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 34); ctx.lineTo(9, 26); ctx.lineTo(16, 40); ctx.lineTo(22, 37); ctx.lineTo(15, 24); ctx.lineTo(26, 24); ctx.closePath();
    ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.restore();
  }

  function sceneTwo(s) {
    head(2, 'Vous envoyez votre demande', s);
    // Canaux d'envoi
    ['WhatsApp', 'SMS', 'Téléphone'].forEach((name, i) => {
      const p = out(prog(s, 0.5 + i * 0.2, 0.5));
      const hot = name === 'WhatsApp' && s > 2.9;
      ctx.save(); ctx.globalAlpha = p; ctx.translate((1 - p) * -60, 0);
      rr(130, 300 + i * 80, 210, 56, 28, hot ? ORANGE : null, ORANGE, 3);
      font(700, 24, BODY); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(name, 235, 329 + i * 80);
      ctx.restore();
    });
    // Téléphone
    const px = 490; const py = 205; const pw = 300; const ph = 480;
    const pp = out(prog(s, 0.1, 0.6));
    ctx.save(); ctx.globalAlpha = pp; ctx.translate(0, (1 - pp) * 60);
    rr(px, py, pw, ph, 40, '#1c2024', '#fff', 4);
    rr(px + 18, py + 18, pw - 36, ph - 36, 26, '#23282d');
    rr(px + 18, py + 18, pw - 36, 62, { upperLeft: 26, upperRight: 26, lowerLeft: 0, lowerRight: 0 }, ORANGE);
    font(800, 24, DISPLAY); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('LG-TP', px + 40, py + 50);
    // Zone de saisie
    const sent = s > 2.9;
    rr(px + 32, py + ph - 98, pw - 64 - 60, 52, 26, '#fff');
    const msg = 'Pelle à Cotonou du 12 au 20 juin';
    const str = sent ? '' : typed('msg', msg, s, 0.8, 18);
    font(500, 17, BODY); ctx.fillStyle = INK; ctx.textBaseline = 'middle';
    ctx.save(); ctx.beginPath(); ctx.rect(px + 46, py + ph - 98, pw - 64 - 90, 52); ctx.clip();
    const tw = ctx.measureText(str).width; const room = pw - 64 - 90;
    ctx.fillText(str, px + 46 - Math.max(0, tw - room + 12), py + ph - 72);
    ctx.restore();
    if (!sent && s > 0.7) caret(px + 46 + Math.min(tw, room - 12), py + ph - 72, 26, s);
    const bx = px + pw - 62; const by = py + ph - 72;
    ctx.beginPath(); ctx.arc(bx, by, 26, 0, 7); ctx.fillStyle = ORANGE; ctx.fill();
    icon(P.plane, bx, by, 26, '#fff', 2.4);
    // Message envoyé qui monte dans la conversation
    if (sent) {
      const q = out(prog(s, 2.9, 0.55));
      const my = py + ph - 100 - q * 250;
      ctx.save(); ctx.globalAlpha = clamp(q * 2);
      rr(px + 70, my, pw - 108, 74, 20, ORANGE);
      font(600, 18, BODY); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('Pelle à Cotonou', px + 90, my + 26);
      ctx.fillText('du 12 au 20 juin', px + 90, my + 52);
      font(600, 14, BODY); ctx.fillStyle = ORANGE; ctx.textAlign = 'right';
      ctx.fillText('✓✓ Envoyé', px + pw - 38, my + 92);
      ctx.restore();
    }
    // Réponse de LG-TP
    pop(px + 120, py + 330, prog(s, 3.8, 0.4), () => {
      rr(px + 36, py + 300, 170, 56, 18, '#fff');
      font(700, 19, BODY); ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('Bien reçu !', px + 58, py + 328);
    });
    ctx.restore();
    // Avion en papier
    const fp = prog(s, 2.9, 0.9);
    if (fp > 0 && fp < 1) {
      const e = inOut(fp);
      ctx.save(); ctx.globalAlpha = 1 - Math.pow(fp, 3);
      ctx.translate(bx + e * 420, by - e * 330); ctx.rotate(-0.6); ctx.scale(2 + e, 2 + e);
      ctx.translate(-12, -12); ctx.fillStyle = ORANGE; ctx.fill(P.plane);
      ctx.restore();
    }
    // Curseur
    if (s > 2.0 && s < 3.3) {
      const m = inOut(prog(s, 2.0, 0.8));
      pointer(980 - m * (980 - bx - 6), 640 - m * (640 - by - 6), prog(s, 2.9, 0.15) * (s < 3.1 ? 1 : 0));
    }
  }

  function sceneThree(s) {
    head(3, 'LG-TP vous confirme le devis', s);
    // Route
    ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 4; ctx.setLineDash([26, 22]); ctx.lineDashOffset = -s * 220;
    ctx.beginPath(); ctx.moveTo(0, 600); ctx.lineTo(W, 600); ctx.stroke(); ctx.setLineDash([]);
    // Camion-benne
    const e = out(prog(s, 0.1, 1.5));
    const tx = -330 + e * 480; const by = 575;
    ctx.save(); ctx.translate(tx, by);
    const k = 2;
    ctx.scale(k, k);
    rr(0, -78, 124, 64, 8, ORANGE);
    rr(128, -60, 52, 46, 8, '#fff');
    rr(146, -52, 24, 16, 4, 'rgba(20,23,26,.55)');
    [34, 96, 156].forEach((x) => {
      ctx.beginPath(); ctx.arc(x, -10, 14, 0, 7); ctx.fillStyle = INK; ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.stroke();
    });
    font(800, 22, DISPLAY); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('LG-TP', 62, -46);
    ctx.restore();
    // Carte devis
    const cx = 640; const cy = 245; const w = 560; const h = 250;
    pop(cx + w / 2, cy + h / 2, prog(s, 1.5, 0.55), () => {
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
      rr(cx, cy, w, h, 26, '#fff'); ctx.restore();
      ctx.beginPath(); ctx.arc(cx + 80, cy + 96, 42, 0, 7); ctx.fillStyle = ORANGE; ctx.fill();
      icon(P.tick, cx + 80, cy + 96, 50, '#fff', 3.5);
      font(800, 40, DISPLAY); ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillText('Devis confirmé', cx + 150, cy + 98);
      font(500, 22, BODY); ctx.fillStyle = MUTED;
      ctx.fillText('Prix · dates · acheminement', cx + 150, cy + 136);
      ['Prix', 'Dates', 'Camion'].forEach((l, i) => {
        const a = out(prog(s, 2.1 + i * 0.25, 0.4));
        ctx.save(); ctx.globalAlpha = a;
        rr(cx + 40 + i * 168, cy + 172 + (1 - a) * 14, 150, 44, 22, TINT);
        font(700, 20, BODY); ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(l + ' ✓', cx + 115 + i * 168, cy + 195 + (1 - a) * 14);
        ctx.restore();
      });
    });
  }

  function sceneEnd(s) {
    const a = out(prog(s, 0, 0.5));
    ctx.fillStyle = ORANGE; ctx.fillRect(0, 0, W, H);
    pop(W / 2, 300, prog(s, 0.1, 0.5), () => {
      rr(W / 2 - 270, 215, 540, 170, 30, '#fff');
      if (logo.complete && logo.naturalWidth) ctx.drawImage(logo, W / 2 - 220, 252, 440, 96);
    });
    ctx.globalAlpha = a;
    font(700, 32, BODY); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('Démolition · Terrassement · Location d’engins', W / 2, 460);
    font(600, 26, BODY);
    ctx.fillText('Cotonou, Bénin', W / 2, 508);
    ctx.globalAlpha = 1;
  }

  function wipe(t) {
    for (const w of WIPES) {
      const p = (t - (w - 0.3)) / 0.6;
      if (p > 0 && p < 1) {
        const x1 = inOut(clamp(p * 2)) * W;
        const x0 = p < 0.5 ? 0 : inOut((p - 0.5) * 2) * W;
        ctx.fillStyle = ORANGE; ctx.fillRect(x0, 0, x1 - x0, H);
      }
    }
  }

  function draw(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.letterSpacing = '0px';
    bg(t);
    if (t < WIPES[1]) sceneOne(t - 3.8);
    else if (t < WIPES[2]) sceneTwo(t - 9.4);
    else if (t < WIPES[3]) sceneThree(t - 14.8);
    else sceneEnd(t - 19.0);
    wipe(t);
    ctx.fillStyle = ORANGE; ctx.fillRect(0, H - 6, (W * (t - START)) / (DUR - START), 6);
  }
  root.__draw = draw;

  /* ---------- Lecture : démarre toute seule (sans son) dès que la vidéo est visible ---------- */
  let t = START;
  let prev = 0;
  let raf = 0;
  let playing = false;

  function reset() {
    t = START;
    cueIdx = CUES.findIndex((c) => c.t >= START);
    if (cueIdx < 0) cueIdx = CUES.length;
    Object.keys(last).forEach((k) => delete last[k]);
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - prev) / 1000 || 0.016);
    prev = now;
    t += dt;
    if (t >= DUR) reset();
    while (cueIdx < CUES.length && CUES[cueIdx].t <= t) { CUES[cueIdx].f(); cueIdx++; }
    draw(t);
    raf = playing ? requestAnimationFrame(frame) : 0;
  }
  function run() { if (playing) return; playing = true; prev = performance.now(); raf = requestAnimationFrame(frame); }
  function halt() { playing = false; cancelAnimationFrame(raf); raf = 0; }

  bMute.addEventListener('click', () => {
    if (muted) { initAudio(); muted = false; } else muted = true;
    if (master) master.gain.value = muted ? 0 : 0.7;
    bMute.setAttribute('aria-pressed', String(muted));
    bMute.setAttribute('aria-label', muted ? 'Activer le son' : 'Couper le son');
  });

  reset();
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((e) => { if (e[0].isIntersecting) run(); else halt(); }, { threshold: 0.35 }).observe(root);
  } else run();
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { if (!playing) draw(8.5); });
  logo.addEventListener('load', () => { if (!playing) draw(8.5); });
})();
