/**
 * Popup — la seule interface de l'extension.
 *
 * Elle n'a pas de logique métier non plus : elle lit l'état du serveur, envoie
 * un ordre, et laisse le content script exécuter sur l'onglet Carrefour.
 */
const $ = (s) => document.querySelector(s);
const envoyer = (type, corps) =>
  new Promise((res) => chrome.runtime.sendMessage({ type, corps }, res));

const eur = (n) => (n ?? 0).toFixed(2).replace('.', ',') + ' €';

async function ongletCarrefour() {
  const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
  return t?.url?.startsWith('https://www.carrefour.fr/') ? t : null;
}

async function peindre() {
  const [e, p] = await Promise.all([envoyer('etat'), envoyer('panier')]);

  if (e?.erreur) {
    $('#etat').textContent = 'serveur injoignable';
    $('#etat').className = 'pill err';
    $('#liste').innerHTML = '';
    return;
  }

  const etat = e.d;
  const panier = p?.ok ? p.d : [];
  const faits = new Set(); // le serveur coche au fil du run, l'état suffit ici

  $('#etat').className = 'pill' + (etat.actif ? ' actif' : '');
  $('#etat').textContent = etat.actif
    ? `▶ ${etat.i}/${etat.total}`
    : etat.total
      ? `${etat.ok} ajoutés · ${etat.rates.length} échecs`
      : 'au repos';

  $('#stop').hidden = !etat.actif;
  $('#liste').innerHTML = panier
    .map(
      (x) => `<li><span>○</span><span class="nom">${x.nom}</span>
              <span class="prix">${eur((x.prix ?? 0) * (x.qte ?? 1))}</span></li>`
    )
    .join('');
}

async function lancer(mode) {
  const onglet = await ongletCarrefour();
  if (!onglet) {
    // sans onglet Carrefour actif, le content script n'existe nulle part
    await chrome.tabs.create({ url: 'https://www.carrefour.fr/' });
    return;
  }
  if (mode === 'tout') await envoyer('reinitialiser');
  await envoyer('demarrer', { mode });
  chrome.tabs.sendMessage(onglet.id, { type: 'lancer' });
  window.close();
}

$('#manquants').onclick = () => lancer('manquants');
$('#tout').onclick = () => lancer('tout');
$('#stop').onclick = async () => { await envoyer('arreter'); peindre(); };

/* Réglage de l'API — localhost en développement, l'instance hébergée ensuite. */
chrome.storage.sync.get({ api: 'http://localhost:8765' }).then(({ api }) => {
  $('#api').value = api;
});
$('#api').onchange = (ev) => chrome.storage.sync.set({ api: ev.target.value.trim() });

peindre();
setInterval(peindre, 2000);
