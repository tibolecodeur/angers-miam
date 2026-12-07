// Logique partagée entre le site (navigateur) et le script de mise à jour (Node).
// Aucune dépendance au DOM ici.

export const BBOX = [47.405, -0.655, 47.525, -0.465]; // sud, ouest, nord, est (Angers + 1re couronne)
export const QUERY = `[out:json][timeout:90];nwr["amenity"~"^(restaurant|fast_food|food_court)$"](${BBOX.join(',')});out center tags;`;
export const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];

/* ---------- Catégories ---------- */
export const CATS = {
  restaurant:{label:'Restaurant',  em:'🍽️', color:'#e11d48'},
  burger:    {label:'Burger',      em:'🍔', color:'#7c3aed'},
  pizza:     {label:'Pizzeria',    em:'🍕', color:'#16a34a'},
  kebab:     {label:'Kebab',       em:'🥙', color:'#a16207'},
  tacos:     {label:'Tacos',       em:'🌮', color:'#f97316'},
  poulet:    {label:'Poulet',      em:'🍗', color:'#b91c1c'},
  sushi:     {label:'Sushi',       em:'🍣', color:'#ec4899'},
  asia:      {label:'Asiatique',   em:'🍜', color:'#0891b2'},
  indien:    {label:'Indien',      em:'🍛', color:'#ca8a04'},
  oriental:  {label:'Oriental',    em:'🧆', color:'#65a30d'},
  italien:   {label:'Italien',     em:'🍝', color:'#15803d'},
  crepe:     {label:'Crêperie',    em:'🥞', color:'#d97706'},
  sandwich:  {label:'Sandwich',    em:'🥪', color:'#0284c7'},
  healthy:   {label:'Healthy',     em:'🥗', color:'#10b981'},
  fastfood:  {label:'Fast-food',   em:'🍟', color:'#f59e0b'}
};

export const AMBIANCES = {
  takeaway: {label:'À emporter',     em:'🥡'},
  delivery: {label:'Livraison',      em:'🛵'},
  terrace:  {label:'Terrasse',       em:'☀️'},
  veg:      {label:'Végé',           em:'🌱'},
  late:     {label:'Ouvert tard',    em:'🌙'},
  sunday:   {label:'Ouvert dimanche',em:'📅'},
  access:   {label:'Accessible',     em:'♿'}
};

const strip = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// 1) Enseignes connues (prioritaires : leur tag cuisine est souvent faux ou absent)
const CHAINS = [
  [/\bmc ?do(nald'?s)?\b|burger king|\bquick\b|five guys|big fernand|king marcel|b ?chef|black (and|&) white burger|burger/, 'burger'],
  [/\bkfc\b|popeyes|chicken|poulet|wings?\b|\bpfk\b/, 'poulet'],
  [/o'? ?tacos|tacos|taco ?bell|chipotle|burrito/, 'tacos'],
  [/domino'?s|pizza hut|\bpizz/, 'pizza'],
  [/del arte|pasta|trattoria|osteria|\bpates\b/, 'italien'],
  [/subway|\bpaul\b|brioche doree|pomme de pain|class'? ?croute|boulangerie|sandwich|bagel|panini|marie blachere/, 'sandwich'],
  [/sushi|maki|\bjapon|matsuri|yatai/, 'sushi'],
  [/pitaya|\bwok\b|\bpho\b|ramen|\bbao\b|dim sum|asia|thai|banh/, 'asia'],
  [/kebab|doner|\bdurum\b/, 'kebab'],
  [/creperie|crepe|galette|ble noir/, 'crepe'],
  [/\bpoke\b|salad|\bbowl\b|healthy|cojean/, 'healthy'],
  [/indien|curry|tandoori|\bnaan\b|bombay|taj mahal/, 'indien'],
  [/libanais|couscous|falafel|oriental|\bpita\b|mezze|marrakech/, 'oriental'],
  [/buffalo grill|hippopotamus|courtepaille|flunch|\bleon\b|brasserie|bistro/, 'restaurant']
];

// Chaînes reconnues par leur nom, même sans tag brand (passent avant cuisine=*)
const BRANDS = [
  [/\bmc ?do(nald'?s)?\b|burger king|\bquick\b|five guys|big fernand|king marcel/, 'burger'],
  [/\bkfc\b|popeyes/, 'poulet'],
  [/o'? ?tacos|tacos avenue|chamas tacos/, 'tacos'],
  [/domino'?s|pizza hut|le kiosque a pizzas/, 'pizza'],
  [/subway|brioche doree|pomme de pain|class'? ?croute|marie blachere/, 'sandwich'],
  [/sushi shop|planet sushi|matsuri/, 'sushi'],
  [/pitaya/, 'asia'],
  [/del arte/, 'italien'],
  [/buffalo grill|hippopotamus|courtepaille|flunch/, 'restaurant']
];

// 2) Valeurs OSM de cuisine=*
const CUISINE_CAT = {
  burger:'burger', american:'burger', hot_dog:'burger',
  pizza:'pizza', italian:'italien', pasta:'italien', italian_pizza:'pizza',
  kebab:'kebab', turkish:'kebab', doner:'kebab',
  tacos:'tacos', mexican:'tacos', 'tex-mex':'tacos', french_tacos:'tacos', burrito:'tacos',
  chicken:'poulet', fried_chicken:'poulet', wings:'poulet',
  sushi:'sushi', japanese:'sushi',
  chinese:'asia', thai:'asia', vietnamese:'asia', asian:'asia', korean:'asia', ramen:'asia', noodle:'asia', wok:'asia', cambodian:'asia', laotian:'asia', malaysian:'asia', indonesian:'asia', dim_sum:'asia', bubble_tea:'asia',
  indian:'indien', pakistani:'indien', sri_lankan:'indien', nepalese:'indien', bangladeshi:'indien',
  lebanese:'oriental', moroccan:'oriental', mediterranean:'oriental', greek:'oriental', middle_eastern:'oriental', couscous:'oriental', falafel:'oriental', syrian:'oriental', tunisian:'oriental', algerian:'oriental', oriental:'oriental', arab:'oriental', afghan:'oriental', persian:'oriental',
  crepe:'crepe', 'crêpe':'crepe', galette:'crepe', breton:'crepe', pancake:'crepe',
  sandwich:'sandwich', bagel:'sandwich', bakery:'sandwich', baguette:'sandwich', panini:'sandwich', deli:'sandwich',
  salad:'healthy', poke:'healthy', healthy:'healthy', bowl:'healthy', vegan:'healthy', juice:'healthy',
  french:'restaurant', regional:'restaurant', traditional:'restaurant', steak_house:'restaurant', brasserie:'restaurant', seafood:'restaurant', grill:'restaurant', bistro:'restaurant', african:'restaurant', senegalese:'restaurant', spanish:'restaurant', portuguese:'restaurant', fine_dining:'restaurant', international:'restaurant', fish:'restaurant', meat:'restaurant', local:'restaurant', european:'restaurant', brazilian:'restaurant', peruvian:'restaurant', caribbean:'restaurant'
};

export const CUISINE_FR = {
  burger:'Burger', american:'Américain', pizza:'Pizza', italian:'Italien', pasta:'Pâtes', kebab:'Kebab', turkish:'Turc',
  tacos:'Tacos', mexican:'Mexicain', 'tex-mex':'Tex-mex', chicken:'Poulet', fried_chicken:'Poulet frit', sushi:'Sushi',
  japanese:'Japonais', chinese:'Chinois', thai:'Thaï', vietnamese:'Vietnamien', asian:'Asiatique', korean:'Coréen',
  ramen:'Ramen', noodle:'Nouilles', indian:'Indien', pakistani:'Pakistanais', lebanese:'Libanais', moroccan:'Marocain',
  mediterranean:'Méditerranéen', greek:'Grec', middle_eastern:'Moyen-Orient', couscous:'Couscous', falafel:'Falafel',
  crepe:'Crêpes', galette:'Galettes', breton:'Breton', sandwich:'Sandwichs', bagel:'Bagels', salad:'Salades', poke:'Poké',
  healthy:'Healthy', vegan:'Vegan', vegetarian:'Végétarien', french:'Français', regional:'Régional', traditional:'Traditionnel',
  steak_house:'Grill', grill:'Grill', brasserie:'Brasserie', bistro:'Bistrot', seafood:'Fruits de mer', fish:'Poisson',
  african:'Africain', spanish:'Espagnol', portuguese:'Portugais', coffee_shop:'Café', ice_cream:'Glaces', bubble_tea:'Bubble tea',
  dim_sum:'Dim sum', bakery:'Boulangerie', international:'International', fine_dining:'Gastronomique', hot_dog:'Hot-dog'
};

export function classify(t){
  const name = strip(t.name), brand = strip(t.brand || t['brand:fr'] || '');
  const cuisines = strip(t.cuisine).split(/[;,]/).map(s => s.trim()).filter(Boolean);
  // a. enseigne (tag brand ou nom d'une chaîne connue) : très fiable
  if (brand) for (const [re, c] of CHAINS) if (re.test(brand)) return c;
  for (const [re, c] of BRANDS) if (re.test(name)) return c;
  // b. cuisine OSM (la première qui a un sens)
  for (const c of cuisines) if (CUISINE_CAT[c] && CUISINE_CAT[c] !== 'restaurant') return CUISINE_CAT[c];
  // c. mots-clés dans le nom
  for (const [re, c] of CHAINS) if (re.test(name)) return c;
  // d. cuisine "générique" (française, brasserie…)
  if (cuisines.some(c => CUISINE_CAT[c] === 'restaurant')) return 'restaurant';
  // e. par défaut selon le type de lieu
  return t.amenity === 'fast_food' ? 'fastfood' : 'restaurant';
}

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
export const cuisineLabels = raw => [...new Set(String(raw || '').split(/[;,]/).map(s => s.trim().toLowerCase()).filter(Boolean)
  .map(c => CUISINE_FR[c] || cap(c.replace(/_/g, ' '))))].slice(0, 3);

function address(t){
  const street = t['addr:street'] || t['addr:place'] || '';
  const line = [t['addr:housenumber'], street].filter(Boolean).join(' ');
  if (!line) return '';
  const city = t['addr:city'] && strip(t['addr:city']) !== 'angers' ? ' ' + t['addr:city'] : '';
  return line + (t['addr:postcode'] ? ', ' + t['addr:postcode'] + city : city);
}
const yes = v => v === 'yes' || v === 'only' || v === 'designated';
const url = u => !u ? '' : /^https?:\/\//i.test(u) ? u : 'https://' + u;

/** Élément Overpass -> lieu compact. parseHours(raw, lat, lon) renvoie {wk, ex} ou null. */
export function normalize(e, parseHours){
  const t = e.tags || {}; if (!t.name) return null;
  const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon; if (lat == null) return null;
  const raw = t.opening_hours || '';
  let hours = null;
  if (raw) { let p = null; try { p = parseHours ? parseHours(raw, lat, lon) : null; } catch(_){} hours = p ? {raw, ...p} : {raw}; }
  const p = {
    id: e.type[0] + e.id, name: t.name.trim(), lat: +lat.toFixed(6), lon: +lon.toFixed(6),
    cat: classify(t), cuisine: cuisineLabels(t.cuisine), address: address(t),
    hours, phone: t.phone || t['contact:phone'] || '', website: url(t.website || t['contact:website'] || ''),
    takeaway: yes(t.takeaway), delivery: yes(t.delivery), terrace: yes(t.outdoor_seating),
    veg: yes(t['diet:vegetarian']) || yes(t['diet:vegan']), vegan: yes(t['diet:vegan']),
    access: t.wheelchair === 'yes', brand: t.brand || ''
  };
  for (const k of Object.keys(p)) if (p[k] === '' || p[k] === false || p[k] === null || (Array.isArray(p[k]) && !p[k].length)) delete p[k];
  return p;
}

const score = p => Object.keys(p).length + (p.hours?.wk ? 3 : 0);
function distM(a, b){
  const r = Math.PI/180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r;
  return Math.sqrt(x*x + y*y) * 6371e3;
}
/** Supprime les doublons (même nom à moins de 40 m : nœud + bâtiment, etc.). */
export function dedupe(list){
  const groups = new Map();
  for (const p of list) { const k = strip(p.name).replace(/[^a-z0-9]/g, ''); (groups.get(k) || groups.set(k, []).get(k)).push(p); }
  const out = [];
  for (const g of groups.values()) {
    g.sort((a, b) => score(b) - score(a));
    const kept = [];
    for (const p of g) if (!kept.some(k => distM(k, p) < 40)) kept.push(p);
    out.push(...kept);
  }
  return out;
}

export function normalizeAll(elements, parseHours){
  return dedupe(elements.map(e => normalize(e, parseHours)).filter(Boolean)).sort((a, b) => a.id < b.id ? -1 : 1);
}

/* ---------- Horaires ---------- */
const DAYS = ['mo','tu','we','th','fr','sa','su'];
/** Parseur léger (secours si les données viennent d'Overpass en direct). Gère les cas courants. */
export function simpleParse(raw){
  const s = raw.trim().toLowerCase();
  const wk = [[],[],[],[],[],[],[]];
  if (s === '24/7') return {wk: wk.map(() => [[0, 1440]])};
  for (let rule of s.split(';')) {
    rule = rule.trim(); if (!rule) continue;
    if (/\b(ph|sh)\b/.test(rule) && !/^(mo|tu|we|th|fr|sa|su)/.test(rule)) continue;
    const m = rule.match(/^((?:(?:mo|tu|we|th|fr|sa|su)(?:\s*-\s*(?:mo|tu|we|th|fr|sa|su))?\s*,?\s*)+)?(.*)$/);
    if (!m) return null;
    let days = [0,1,2,3,4,5,6];
    if (m[1]) {
      days = [];
      for (const part of m[1].split(',').map(x => x.trim()).filter(Boolean)) {
        const [a, b] = part.split('-').map(x => DAYS.indexOf(x.trim()));
        if (a < 0 || (b !== undefined && b < 0)) return null;
        if (b === undefined) days.push(a); else for (let i = a; ; i = (i + 1) % 7) { days.push(i); if (i === b) break; }
      }
    }
    const rest = m[2].replace(/\bph\b.*$/, '').trim();
    if (rest === 'off' || rest === 'closed') { for (const d of days) wk[d] = []; continue; }
    const ivs = [];
    for (const span of rest.split(',').map(x => x.trim()).filter(Boolean)) {
      const t = span.match(/^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})\+?$/); if (!t) return null;
      const a = +t[1]*60 + +t[2]; let b = +t[3]*60 + +t[4]; if (b <= a) b += 1440;
      ivs.push([a, b]);
    }
    if (!ivs.length) return null;
    for (const d of days) wk[d] = ivs;
  }
  return {wk};
}

export const ymd = d => d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
export const hm = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m/60)).padStart(2,'0') + ':' + String(m%60).padStart(2,'0'); };
const DAY_FR = ['dim.','lun.','mar.','mer.','jeu.','ven.','sam.'];

export function dayIntervals(h, date){
  if (!h?.wk) return null;
  return h.ex?.[ymd(date)] ?? h.wk[(date.getDay() + 6) % 7];
}
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

/**
 * Statut d'ouverture : s = o (ouvert) | s (ferme bientôt) | n (ouvre bientôt) | c (fermé) | u (inconnu)
 */
export function status(p, now = new Date(), soon = 45){
  const h = p.hours;
  if (!h?.wk) return {s:'u', label: h?.raw ? 'Horaires à vérifier' : 'Horaires inconnus'};
  const m = now.getHours()*60 + now.getMinutes();
  const today = dayIntervals(h, now) || [], yest = dayIntervals(h, addDays(now, -1)) || [];
  let end = null;
  for (const [a, b] of today) if (a <= m && m < b) end = b;
  for (const [, b] of yest) if (b > 1440 && m + 1440 < b) end = b - 1440;
  if (end != null) {
    // enchaîne avec le lendemain si ça continue après minuit
    let total = end;
    if (end >= 1440) { const nx = (dayIntervals(h, addDays(now, 1)) || []).find(([a]) => a === end - 1440); if (nx) total = 1440 + nx[1]; }
    if (total - m >= 1440) return {s:'o', label:'Ouvert 24h/24'};
    const left = total - m;
    return left <= soon ? {s:'s', label:'Ferme bientôt · ' + hm(total), end: total} : {s:'o', label:'Ouvert · ferme à ' + hm(total), end: total};
  }
  for (let i = 0; i < 8; i++) {
    const d = addDays(now, i), ivs = (dayIntervals(h, d) || []).filter(([a]) => i > 0 || a > m).sort((x, y) => x[0] - y[0]);
    if (ivs.length) {
      const a = ivs[0][0];
      if (i === 0) return a - m <= soon ? {s:'n', label:'Ouvre bientôt · ' + hm(a)} : {s:'c', label:'Fermé · ouvre à ' + hm(a)};
      return {s:'c', label:'Fermé · ouvre ' + (i === 1 ? 'demain' : DAY_FR[d.getDay()]) + ' ' + hm(a)};
    }
  }
  return {s:'c', label:'Fermé'};
}
export const isOpenAt = (p, date) => { const m = date.getHours()*60 + date.getMinutes(); return (dayIntervals(p.hours, date) || []).some(([a, b]) => a <= m && m < b); };
export const openLate = (p, now = new Date()) => (dayIntervals(p.hours, now) || []).some(([a, b]) => a <= 1350 && b > 1350); // 22h30
export const openSunday = p => !!p.hours?.wk?.[6]?.length;
