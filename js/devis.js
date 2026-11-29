/* Page devis : liste des engins choisis et envoi par WhatsApp ou SMS (aucune donnée stockée côté serveur). */
(() => {
  'use strict';
  const form = document.querySelector('[data-quote-form]');
  if (!form) return;
  const list = document.querySelector('[data-quote-list]');
  const emptyMsg = document.querySelector('[data-quote-empty]');
  const error = form.querySelector('[data-form-error]');
  let engins = [];
  let config = { whatsapp: '', sms: '' };

  const need = new URLSearchParams(location.search).get('besoin');
  if (need) form.elements.besoin.value = need;

  const names = () => window.lgtpDevis.get().map((id) => engins.find((e) => e.id === id)?.nom).filter(Boolean);
  const render = () => {
    const ids = window.lgtpDevis.get();
    list.innerHTML = ids.map((id) => {
      const e = engins.find((x) => x.id === id);
      return e ? `<li><span>${e.nom}</span><button type="button" data-remove="${id}" aria-label="Retirer ${e.nom}">Retirer</button></li>` : '';
    }).join('');
    emptyMsg.hidden = ids.length > 0;
    const badge = document.querySelector('[data-count-devis]');
    if (badge) { badge.textContent = ids.length; badge.hidden = !ids.length; }
  };
  list.addEventListener('click', (e) => {
    const b = e.target.closest('[data-remove]');
    if (!b) return;
    window.lgtpDevis.set(window.lgtpDevis.get().filter((x) => x !== b.dataset.remove));
    render();
  });

  const message = () => {
    const f = Object.fromEntries(new FormData(form));
    const lines = [
      'Bonjour LG-TP, je souhaite un devis.',
      `Type de travaux : ${f.besoin}`,
      names().length ? `Engins : ${names().join(', ')}` : '',
      `Lieu : ${f.lieu}`,
      f.debut ? `Début souhaité : ${f.debut}` : '',
      f.duree ? `Durée : ${f.duree}` : '',
      f.message ? `Détails : ${f.message}` : '',
      `Nom : ${f.nom}`,
      `Téléphone : ${f.tel}`,
    ];
    return lines.filter(Boolean).join('\n');
  };

  form.addEventListener('click', (e) => {
    const b = e.target.closest('[data-send]');
    if (!b) return;
    let valid = true;
    form.querySelectorAll('[required]').forEach((el) => {
      const bad = !el.value.trim();
      el.classList.toggle('is-invalid', bad);
      if (bad) valid = false;
    });
    error.hidden = valid;
    if (!valid) return form.querySelector('.is-invalid')?.focus();
    const text = message();
    if (b.dataset.send === 'wa') window.open(`https://wa.me/${config.whatsapp}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    else location.href = `sms:${config.sms}?body=${encodeURIComponent(text)}`;
  });

  Promise.all([fetch((window.__R||'/')+'data/engins.json').then((r) => r.json()), fetch((window.__R||'/')+'data/site.json').then((r) => r.json())])
    .then(([e, c]) => { engins = e; config = c; render(); })
    .catch(() => render());
})();
