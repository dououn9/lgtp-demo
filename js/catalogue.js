/* Catalogue de location : filtre par famille + recherche texte (?q=) + compteur de résultats. */
(() => {
  'use strict';
  const section = document.querySelector('.catalog');
  if (!section) return;
  const cards = [...section.querySelectorAll('.card-engin')];
  const count = section.querySelector('[data-result-count]');
  const empty = section.querySelector('[data-empty]');
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  let family = 'tout';
  let query = norm(new URLSearchParams(location.search).get('q') || '').trim();

  const apply = () => {
    let n = 0;
    cards.forEach((c) => {
      const ok = (family === 'tout' || c.dataset.fam === family) && (!query || norm(c.dataset.name).includes(query));
      c.hidden = !ok;
      if (ok) n++;
    });
    count.textContent = `${n} fiche${n > 1 ? 's' : ''}${query ? ` pour « ${new URLSearchParams(location.search).get('q')} »` : ''}`;
    empty.hidden = n > 0;
  };
  // Le filtrage par pastille est géré par main.js ; on resynchronise le compteur et la recherche.
  section.addEventListener('lgtp:filter', (e) => { family = e.detail; apply(); });
  apply();
})();
