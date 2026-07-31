/**
 * Service worker — le seul à parler à l'API.
 *
 * Les content scripts vivent dans la page et sont soumis à sa CSP ; le service
 * worker ne l'est pas et porte les host_permissions. Tous les appels réseau
 * passent donc par ici, et le content script se contente d'un sendMessage.
 *
 * Aucun état n'est gardé ici : la machine à états de l'agent vit sur le
 * serveur, le service worker ne fait que transporter.
 */
const DEFAUT = 'http://localhost:8765';

const base = async () =>
  (await chrome.storage.sync.get({ api: DEFAUT })).api.replace(/\/+$/, '');

async function appel(chemin, corps) {
  const r = await fetch((await base()) + chemin, {
    method: corps === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: corps === undefined ? undefined : JSON.stringify(corps)
  });
  if (!r.ok) throw new Error(`${chemin} → ${r.status}`);
  return r.json();
}

chrome.runtime.onMessage.addListener((msg, _exp, repondre) => {
  const { type, corps } = msg ?? {};
  const routes = {
    etat: () => appel('/agent/etat'),
    suivant: () => appel('/agent/next', corps),
    demarrer: () => appel('/agent/start', corps),
    arreter: () => appel('/agent/stop', {}),
    reinitialiser: () => appel('/agent/reset', {}),
    panier: () => appel('/api/panier')
  };
  const fn = routes[type];
  if (!fn) {
    repondre({ erreur: `type inconnu : ${type}` });
    return false;
  }
  fn()
    .then((d) => repondre({ ok: true, d }))
    .catch((e) => repondre({ erreur: e.message }));
  return true; // réponse asynchrone
});
