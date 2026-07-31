/**
 * Content script — l'exécuteur, sur les pages Carrefour.
 *
 * Il ne connaît ni les produits, ni les quantités, ni ce qui reste à faire.
 * À chaque chargement il envoie un instantané de la page au serveur (via le
 * service worker) et exécute l'unique action renvoyée.
 *
 * C'est ce découpage qui rend l'extension stable : toute la logique évolue
 * côté serveur, sans nouvelle version à faire valider par le store.
 */
const PAUSE_PAGE = 2500;
const PAUSE_CLIC = 1400;

const dors = (ms) => new Promise((r) => setTimeout(r, ms));
const envoyer = (type, corps) =>
  new Promise((res) => chrome.runtime.sendMessage({ type, corps }, res));

/** Ce que le serveur a besoin de savoir de la page, et rien de plus. */
function instantane() {
  const tous = [...document.querySelectorAll('button')];
  const boutons = [];
  let boutonPlus = null;
  let moins = false;

  tous.forEach((b, i) => {
    const l = b.getAttribute('aria-label') || '';
    if (l.startsWith('Ajouter le produit')) boutons.push({ i, label: l });
    else if (boutonPlus === null && /augmenter|ajouter une unit|incr[ée]menter/i.test(l))
      boutonPlus = i;
    else if (/diminuer|retirer une unit|d[ée]cr[ée]menter/i.test(l)) moins = true;
  });

  return {
    url: location.href,
    boutons,
    boutonPlus,
    dejaAuPanier:
      moins || !!document.querySelector('input[type="number"][aria-label*="uantit"]')
  };
}

const cliquer = (i) => document.querySelectorAll('button')[i]?.click();

let occupe = false;

async function boucle() {
  if (occupe) return;
  occupe = true;
  try {
    await dors(PAUSE_PAGE);
    for (;;) {
      const r = await envoyer('suivant', instantane());
      if (r?.erreur) break;
      const a = r.d;
      badge(a.etat);
      if (a.action === 'idle' || a.action === 'done') break;
      if (a.action === 'goto') {
        location.href = a.url;
        return; // la page se recharge, le script repart de zéro
      }
      if (a.action === 'click') {
        cliquer(a.index);
        await dors(PAUSE_CLIC);
      }
    }
  } finally {
    occupe = false;
  }
}

/** Petit indicateur discret, seulement pendant un run. */
function badge(etat) {
  let d = document.getElementById('og-badge');
  if (!etat?.actif) {
    d?.remove();
    return;
  }
  if (!d) {
    d = document.createElement('div');
    d.id = 'og-badge';
    d.style.cssText = `position:fixed;bottom:16px;right:16px;z-index:2147483647;
      background:#1f6f3f;color:#fff;font:13px/1.5 system-ui,sans-serif;
      padding:8px 14px;border-radius:999px;box-shadow:0 3px 14px rgba(0,0,0,.35)`;
    document.body.appendChild(d);
  }
  d.textContent = `🛒 ${etat.i}/${etat.total}`;
}

/* Au chargement : si un run est en cours côté serveur, on reprend. */
(async () => {
  const r = await envoyer('etat');
  if (r?.ok && r.d.actif) boucle();
})();

/* Carrefour navigue en SPA — le content script n'est pas réinjecté. */
let derniere = location.href;
setInterval(async () => {
  if (location.href === derniere) return;
  derniere = location.href;
  const r = await envoyer('etat');
  if (r?.ok && r.d.actif) boucle();
}, 1200);

/* Démarrage demandé depuis la popup. */
chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'lancer') boucle();
});
