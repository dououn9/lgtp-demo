/* Accueil : diaporama de photos réelles avec barre de progression, pause et respect de prefers-reduced-motion. */
(() => {
  'use strict';
  const hero = document.querySelector('.hero');
  if (!hero) return;
  const slides = [...hero.querySelectorAll('[data-slide]')];
  const dots = [...hero.querySelectorAll('[data-dot]')];
  const pauseBtn = hero.querySelector('[data-hero-pause]');
  const DURATION = 6000;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let current = 0;
  let timer = null;
  let paused = reduced;
  let started = false;

  hero.style.setProperty('--slide-ms', `${DURATION}ms`);
  if (reduced) hero.classList.add('is-static');

  const show = (i) => {
    current = (i + slides.length) % slides.length;
    slides.forEach((s, n) => s.classList.toggle('is-active', n === current));
    dots.forEach((d, n) => {
      d.removeAttribute('aria-current');
      void d.offsetWidth; // relance l'animation de progression
      if (n === current) d.setAttribute('aria-current', 'true');
    });
  };
  const schedule = () => {
    clearTimeout(timer);
    if (!paused && started) timer = setTimeout(() => { show(current + 1); schedule(); }, DURATION);
  };
  const setPaused = (p) => {
    paused = p;
    hero.classList.toggle('is-paused', p);
    if (pauseBtn) {
      pauseBtn.setAttribute('aria-pressed', p);
      pauseBtn.textContent = p ? 'Lecture' : 'Pause';
      pauseBtn.setAttribute('aria-label', p ? 'Relancer le diaporama' : 'Mettre le diaporama en pause');
    }
    schedule();
  };

  dots.forEach((d, i) => d.addEventListener('click', () => { show(i); schedule(); }));
  pauseBtn?.addEventListener('click', () => setPaused(!paused));
  hero.addEventListener('mouseenter', () => !reduced && !pauseBtn?.matches('[aria-pressed="true"]') && (clearTimeout(timer), hero.classList.add('is-paused')));
  hero.addEventListener('mouseleave', () => { if (!paused) { hero.classList.remove('is-paused'); schedule(); } });
  document.addEventListener('visibilitychange', () => (document.hidden ? clearTimeout(timer) : schedule()));

  // Démarre après l'écran de chargement : la première photo se révèle puis le diaporama tourne.
  const start = () => { if (started) return; started = true; show(0); schedule(); };
  document.addEventListener('lgtp:ready', start, { once: true });
  setTimeout(start, 4000);
})();
