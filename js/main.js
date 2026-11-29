/* LG-TP : comportements communs (menu, recherche, devis, filtres, révélations, compteurs). */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = {
    get() { try { return JSON.parse(localStorage.getItem('lgtp-devis')) || []; } catch { return []; } },
    set(v) { try { localStorage.setItem('lgtp-devis', JSON.stringify(v)); } catch { /* stockage indisponible */ } },
  };
  window.lgtpDevis = store;

  /* ----- Écran de chargement (accueil, une fois par session) ----- */
  const loader = $('.loader');
  if (loader && document.documentElement.classList.contains('intro')) {
    const t0 = performance.now();
    const done = () => {
      setTimeout(() => {
        loader.classList.add('is-done');
        try { sessionStorage.setItem('lgtp-intro', '1'); } catch { /* ignore */ }
        document.dispatchEvent(new Event('lgtp:ready'));
      }, Math.max(0, 1500 - (performance.now() - t0)));
    };
    document.readyState === 'complete' ? done() : addEventListener('load', done, { once: true });
  } else {
    document.dispatchEvent(new Event('lgtp:ready'));
  }

  /* ----- Menu « Nos expertises » ----- */
  const megaBtn = $('.has-mega > button');
  const mega = $('#mega');
  if (megaBtn && mega) {
    const set = (open) => { megaBtn.setAttribute('aria-expanded', open); mega.hidden = !open; };
    megaBtn.addEventListener('click', () => set(mega.hidden));
    $('.has-mega').addEventListener('mouseenter', () => matchMedia('(hover: hover)').matches && set(true));
    $('.site-header').addEventListener('mouseleave', () => set(false));
    document.addEventListener('keydown', (e) => e.key === 'Escape' && set(false));
    document.addEventListener('click', (e) => !e.target.closest('.has-mega') && set(false));
  }

  /* ----- Tiroir mobile ----- */
  const drawer = $('#drawer');
  const back = $('.drawer-back');
  const openBtn = $('.menu-open');
  if (drawer && openBtn) {
    const toggle = (open) => {
      drawer.hidden = back.hidden = !open;
      openBtn.setAttribute('aria-expanded', open);
      document.body.style.overflow = open ? 'hidden' : '';
      (open ? $('.menu-close', drawer) : openBtn).focus();
    };
    openBtn.addEventListener('click', () => toggle(true));
    $('.menu-close', drawer).addEventListener('click', () => toggle(false));
    back.addEventListener('click', () => toggle(false));
    document.addEventListener('keydown', (e) => e.key === 'Escape' && !drawer.hidden && toggle(false));
  }

  /* ----- Recherche avec suggestions ----- */
  const input = $('#q');
  const list = $('#suggest');
  if (input && list) {
    let index = null;
    let active = -1;
    const load = () => index || (index = fetch(((window.__R||'/')+'data/index.json')).then((r) => r.json()).catch(() => []));
    const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const render = async () => {
      const q = norm(input.value.trim());
      const data = await load();
      const hits = q ? data.filter((d) => norm(`${d.t} ${d.k} ${d.c}`).includes(q)).slice(0, 7) : [];
      list.innerHTML = hits.map((h, i) => `<li role="option"><a href="${(window.__R||'/')+h.u.replace(/^\//,'')+(h.u.endsWith('/')?'index.html':'')}" data-i="${i}">${h.t}<small>${h.c}</small></a></li>`).join('');
      list.hidden = !hits.length;
      input.setAttribute('aria-expanded', !list.hidden);
      active = -1;
    };
    input.addEventListener('input', render);
    input.addEventListener('focus', load);
    input.addEventListener('keydown', (e) => {
      const items = $$('a', list);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!items.length) return;
        e.preventDefault();
        active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items.forEach((a, i) => a.setAttribute('aria-selected', i === active));
      } else if (e.key === 'Enter' && active > -1) {
        e.preventDefault();
        items[active].click();
      } else if (e.key === 'Escape') {
        list.hidden = true;
      }
    });
    document.addEventListener('click', (e) => !e.target.closest('.search') && (list.hidden = true));
  }

  /* ----- Mon devis : ajout et retrait d'engins ----- */
  const syncDevis = () => {
    const ids = store.get();
    const badge = $('[data-count-devis]');
    if (badge) { badge.textContent = ids.length; badge.hidden = !ids.length; }
    $$('[data-add]').forEach((btn) => {
      const on = ids.includes(btn.dataset.add);
      btn.setAttribute('aria-pressed', on);
      const label = $('[data-add-label]', btn);
      if (label) label.textContent = on ? 'Ajouté au devis ✓' : 'Ajouter au devis';
    });
  };
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-add]');
    if (!btn) return;
    const ids = store.get();
    const id = btn.dataset.add;
    store.set(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
    syncDevis();
  });
  syncDevis();
  addEventListener('storage', syncDevis);

  /* ----- Filtres par pastilles (accueil, catalogue, réalisations) ----- */
  $$('.chips').forEach((chips) => {
    const scope = chips.closest('section') || document;
    const items = $$('[data-fam], [data-type]', scope).filter((n) => !n.closest('.chips'));
    if (!items.length) return;
    chips.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-filter]');
      if (!b) return;
      $$('button', chips).forEach((x) => x.setAttribute('aria-pressed', x === b));
      const f = b.dataset.filter;
      items.forEach((n) => { n.hidden = !(f === 'tout' || (n.dataset.fam || n.dataset.type) === f); });
      scope.dispatchEvent(new CustomEvent('lgtp:filter', { detail: f }));
    });
  });

  /* ----- Apparition au défilement ----- */
  const targets = $$('.act-card, .card-chantier, .advice-card, .figures li, .feature-grid li, .steps li, .timeline li, .task-grid li, .card-engin');
  if ('IntersectionObserver' in window && !reduced) {
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    }), { rootMargin: '0px 0px -8% 0px' });
    targets.forEach((el, i) => {
      el.dataset.reveal = '';
      el.style.transitionDelay = `${(i % 4) * 70}ms`;
      io.observe(el);
    });
  }

  /* ----- Compteurs ----- */
  const fmt = new Intl.NumberFormat('fr-FR');
  const counters = $$('[data-count]:not([data-plain])');
  if (counters.length && 'IntersectionObserver' in window && !reduced) {
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (!en.isIntersecting) return;
      io.unobserve(en.target);
      const end = Number(en.target.dataset.count);
      const t0 = performance.now();
      const tick = (t) => {
        const p = Math.min(1, (t - t0) / 1400);
        en.target.textContent = fmt.format(Math.round(end * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }), { threshold: 0.6 });
    counters.forEach((c) => io.observe(c));
  }
})();

/* Mode jour / nuit : automatique selon l'heure (nuit de 18 h à 7 h), modifiable à la main. */
(() => {
  document.querySelectorAll('[data-theme-toggle]').forEach((b) => b.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'night' ? 'day' : 'night';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('lgtp-theme', next); } catch (e) { /* sans stockage */ }
  }));
})();
