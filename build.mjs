#!/usr/bin/env node
/**
 * Construit une extension par navigateur depuis une source unique.
 *
 *   node build.mjs            → dist/chrome, dist/firefox
 *   node build.mjs --zip      → + les archives à téléverser
 *
 * Ce qui diffère réellement entre les cibles :
 *
 *  · Chromium (Chrome, Edge, Opera) — MV3 avec `service_worker`.
 *  · Firefox — MV3 aussi, mais `background.scripts` reste le plus compatible,
 *    et AMO exige un identifiant d'extension dans `browser_specific_settings`.
 *
 * L'API `chrome.*` fonctionne dans les deux : Firefox l'expose en alias de
 * `browser.*`. Le code n'a donc pas à connaître sa cible.
 */
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';

const run = promisify(execFile);
const ICI = import.meta.dirname;
const DIST = path.join(ICI, 'dist');
const FICHIERS = ['background.js', 'content.js', 'popup.html', 'popup.js', 'popup.css', 'icons'];

const CIBLES = {
  chrome: (m) => ({
    ...m,
    background: { service_worker: 'background.js', type: 'module' }
  }),
  firefox: (m) => ({
    ...m,
    background: { scripts: ['background.js'], type: 'module' },
    browser_specific_settings: {
      gecko: { id: 'opengrocer@opengrocer.org', strict_min_version: '121.0' }
    }
  })
};

const base = JSON.parse(await readFile(path.join(ICI, 'manifest.base.json'), 'utf8'));
await rm(DIST, { recursive: true, force: true });

for (const [cible, adapter] of Object.entries(CIBLES)) {
  const dossier = path.join(DIST, cible);
  await mkdir(dossier, { recursive: true });
  for (const f of FICHIERS) {
    await cp(path.join(ICI, f), path.join(dossier, f), { recursive: true }).catch(() => {});
  }
  await writeFile(
    path.join(dossier, 'manifest.json'),
    JSON.stringify(adapter(base), null, 2) + '\n'
  );
  console.log(`✓ dist/${cible}`);

  if (process.argv.includes('--zip')) {
    // `zipfile` de Python plutôt que la commande `zip` : présent partout,
    // et les stores veulent le manifest à la racine de l'archive.
    const zip = path.join(DIST, `opengrocer-${cible}-${base.version}.zip`);
    await run('python3', ['-c', `
import zipfile, pathlib, sys
racine = pathlib.Path(sys.argv[1])
with zipfile.ZipFile(sys.argv[2], 'w', zipfile.ZIP_DEFLATED) as z:
    for f in sorted(racine.rglob('*')):
        if f.is_file():
            z.write(f, f.relative_to(racine))
`, dossier, zip]);
    console.log(`  → ${path.relative(ICI, zip)}`);
  }
}
