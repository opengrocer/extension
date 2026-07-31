# OpenGrocer — extension

Remplit le panier du drive à partir d'une liste composée ailleurs.

**Elle ne contient aucune logique métier.** À chaque page, le content script envoie
un instantané au serveur — l'URL et les boutons visibles — et exécute l'unique
action renvoyée : aller quelque part, cliquer, ou ne rien faire.

C'est ce découpage qui la rend stable : les sélecteurs, les quantités, la
détection des doublons évoluent côté serveur, **sans nouvelle version à faire
valider par les stores**. Une validation prend de quelques heures à plusieurs
semaines ; on ne veut pas en dépendre pour corriger un sélecteur.

## Pourquoi une extension plutôt qu'une automatisation serveur

Le remplissage s'exécute **dans le navigateur de l'utilisateur, avec sa session**.
Ce n'est pas un robot qui se fait passer pour quelqu'un, c'est le navigateur qui
exécute ce qu'on lui demande — il n'y a rien à détecter.

Les trois murs rencontrés en tentant l'inverse sont documentés dans
[`docs/decisions.md`](https://github.com/opengrocer/docs/blob/main/decisions.md) : SSO Google, transfert de cookies, Cloudflare Turnstile.

## Construire

```bash
node build.mjs          # dist/chrome, dist/firefox
node build.mjs --zip    # + les archives à téléverser
```

Une source unique, un manifeste par cible. Ce qui diffère réellement :

| | Chromium (Chrome, Edge, Opera) | Firefox |
|---|---|---|
| Arrière-plan | `service_worker` | `background.scripts` |
| Identifiant | implicite | `browser_specific_settings.gecko.id` requis par AMO |

L'API `chrome.*` fonctionne des deux côtés — Firefox l'expose en alias de
`browser.*`. Le code n'a pas à connaître sa cible.

## Charger en développement

**Chrome / Edge** — `chrome://extensions` → mode développeur → « Charger l'extension non empaquetée » → `dist/chrome`

**Firefox** — `about:debugging#/runtime/this-firefox` → « Charger un module temporaire » → `dist/firefox/manifest.json`

Puis régler l'adresse de l'API dans la popup (`http://localhost:8765` en développement).

## Publier

| Store | Compte | Note |
|---|---|---|
| Chrome Web Store | 5 $ une fois | archive `chrome` |
| Firefox AMO | gratuit | archive `firefox`, **code source exigé** si le code est minifié |
| Edge Add-ons | gratuit | accepte l'archive `chrome` telle quelle |
| Opera | gratuit | idem |

Safari demande une conversion Xcode et un compte développeur Apple payant —
hors périmètre pour l'instant.

**Ce que les revues regardent de près, et nos réponses :**

- **Étendue des permissions** — `host_permissions` limité à `carrefour.fr` et à l'API. Aucune permission `tabs` large, aucun accès à toutes les URL.
- **Justification de chaque permission** — à écrire dans le formulaire, pas à improviser.
- **Absence de code distant** — MV3 l'interdit, et on n'en charge aucun.
- **Politique de confidentialité** — obligatoire dès qu'on touche à des données utilisateur. L'extension n'envoie que ce qui est nécessaire à l'action en cours.

## Fichiers

| | |
|---|---|
| `manifest.base.json` | commun aux cibles |
| `build.mjs` | génère `dist/<cible>` et les archives |
| `background.js` | service worker — le seul à parler à l'API |
| `content.js` | exécuteur sur les pages Carrefour |
| `popup.*` | liste, état, démarrage, réglage de l'API |

Les appels réseau passent tous par le service worker : les content scripts sont
soumis à la CSP de la page, lui non — et c'est lui qui porte les
`host_permissions`.

## Le contrat avec l'app

Ce dépôt et [`app`](https://github.com/opengrocer/app) sont liés par le
[protocole agent v1](https://github.com/opengrocer/docs/blob/main/protocole.md).

Comme les deux vivent dans des dépôts séparés, **ce document est leur seul point
de synchronisation**. Toute évolution incompatible incrémente la version, et les
deux côtés la déclarent.

Conséquence utile : ajouter un sélecteur ou changer une règle métier se fait
**côté app seulement** — sans nouvelle version à faire valider par les stores.
