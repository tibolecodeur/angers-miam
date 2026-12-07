// Met à jour data/places.json depuis OpenStreetMap (Overpass).
// Lancé chaque semaine par la GitHub Action, ou à la main : `npm run data`.
// Doit tourner avec TZ=Europe/Paris (horaires calculés en heure locale).
import fs from 'node:fs/promises';
import { QUERY, ENDPOINTS, BBOX, CATS, normalizeAll } from '../js/core.js';
import { parseHours } from './hours.mjs';

const OUT = new URL('../data/places.json', import.meta.url);
const REPORT = new URL('../data/report.md', import.meta.url);
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- 1. Téléchargement avec miroirs + nouvelles tentatives ---------- */
async function fetchOverpass(){
  const errors = [];
  for (let attempt = 0; attempt < 3; attempt++) {
    for (const ep of ENDPOINTS) {
      try {
        const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 120_000);
        const r = await fetch(ep, {method:'POST', signal: ctl.signal,
          headers:{'Content-Type':'application/x-www-form-urlencoded', 'User-Agent':'AngersMiam/1.0 (carte perso, GitHub Action)'},
          body: 'data=' + encodeURIComponent(QUERY)});
        clearTimeout(to);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json();
        if (!Array.isArray(j.elements)) throw new Error('réponse invalide');
        console.log(`✓ ${new URL(ep).host} : ${j.elements.length} éléments`);
        return j.elements;
      } catch (e) { errors.push(`${new URL(ep).host} (essai ${attempt + 1}) : ${e.message}`); console.warn('✗', errors.at(-1)); }
    }
    await sleep(15_000 * (attempt + 1));
  }
  throw new Error('Overpass injoignable :\n' + errors.join('\n'));
}

/* ---------- 3. Contrôles + écriture ---------- */
const pct = (n, t) => Math.round(n / t * 100) + ' %';

const elements = await fetchOverpass();
const places = normalizeAll(elements, parseHours);

let previous = null;
try { previous = JSON.parse(await fs.readFile(OUT, 'utf8')); } catch {}
const prevCount = previous?.places?.length || 0;
if (places.length < 100 || (prevCount && places.length < prevCount * 0.6)) {
  console.error(`✗ Seulement ${places.length} lieux (avant : ${prevCount}). Données jugées incomplètes : fichier conservé.`);
  process.exit(1);
}

const byCat = Object.fromEntries(Object.keys(CATS).map(k => [k, places.filter(p => p.cat === k).length]));
const out = {generatedAt: new Date().toISOString(), source:'OpenStreetMap (Overpass)', license:'ODbL © contributeurs OpenStreetMap', bbox: BBOX, count: places.length, byCat, places};
await fs.mkdir(new URL('../data/', import.meta.url), {recursive: true});
await fs.writeFile(OUT, JSON.stringify(out));

/* ---------- 4. Rapport qualité (pour améliorer les règles de classement) ---------- */
const withHours = places.filter(p => p.hours), parsed = places.filter(p => p.hours?.wk);
const unparsed = withHours.filter(p => !p.hours.wk);
const defaults = places.filter(p => (p.cat === 'fastfood' || p.cat === 'restaurant') && !p.cuisine);
const added = previous ? places.filter(p => !previous.places.some(q => q.id === p.id)) : [];
const removed = previous ? previous.places.filter(q => !places.some(p => p.id === q.id)) : [];
const report = `# Rapport données — ${new Date().toLocaleString('fr-FR', {timeZone:'Europe/Paris'})}

| | |
|---|---|
| Lieux | **${places.length}** (avant : ${prevCount || '—'}) |
| Nouveaux / disparus | +${added.length} / −${removed.length} |
| Avec horaires | ${pct(withHours.length, places.length)} (lisibles : ${pct(parsed.length, places.length)}) |
| Avec adresse | ${pct(places.filter(p => p.address).length, places.length)} |
| Avec téléphone / site | ${pct(places.filter(p => p.phone).length, places.length)} / ${pct(places.filter(p => p.website).length, places.length)} |

## Par catégorie
${Object.entries(byCat).map(([k, n]) => `- ${CATS[k].em} ${CATS[k].label} : ${n}`).join('\n')}

## Classés « par défaut » sans cuisine (à vérifier, ${defaults.length})
${defaults.slice(0, 60).map(p => `- ${p.name} → ${CATS[p.cat].label} — https://www.openstreetmap.org/${{n:'node', w:'way', r:'relation'}[p.id[0]]}/${p.id.slice(1)}`).join('\n') || '—'}

## Horaires illisibles (${unparsed.length})
${unparsed.slice(0, 40).map(p => `- ${p.name} : \`${p.hours.raw}\``).join('\n') || '—'}

## Nouveaux lieux
${added.slice(0, 40).map(p => `- ${CATS[p.cat].em} ${p.name}`).join('\n') || '—'}
`;
await fs.writeFile(REPORT, report);
console.log(`✓ ${places.length} lieux écrits (${pct(parsed.length, places.length)} avec horaires lisibles).`);
