import { CATS, AMBIANCES, ENDPOINTS, QUERY, normalizeAll, simpleParse, status, openLate, openSunday, dayIntervals, hm } from './core.js';
import { ico, iconPath } from './icons.js';

/* ================= Réglages ================= */
const CARNOT = [-0.5468, 47.4752];
// Couleurs : toutes lues dans les jetons CSS (css/app.css), pour suivre le thème clair / sombre
const tok = n => getComputedStyle(document.body).getPropertyValue(n).trim();
const mapPal = () => ({bg:tok('--map-land'), water:tok('--map-water'), green:tok('--map-green'), road:tok('--map-road'), roadCase:tok('--map-road-case'),
  text:tok('--map-text'), halo:tok('--map-halo'), building:tok('--map-building'), ink:tok('--map-ink'), spot:tok('--map-spot'), sky:tok('--map-sky')});
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
const OFM = 'https://tiles.openfreemap.org';
const SAT = {version:8, glyphs:`${OFM}/fonts/{fontstack}/{range}.pbf`,
  sources:{
    sat:{type:'raster', tileSize:256, maxzoom:19, tiles:['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], attribution:'Imagerie © Esri, Maxar'},
    openmaptiles:{type:'vector', url:`${OFM}/planet`, attribution:'© OpenMapTiles © OpenStreetMap'}
  },
  layers:[
    {id:'sat', type:'raster', source:'sat', paint:{'raster-saturation':.15, 'raster-contrast':.06}},
    {id:'sat-roads', type:'symbol', source:'openmaptiles', 'source-layer':'transportation_name', minzoom:14,
      layout:{'symbol-placement':'line', 'text-field':['get','name'], 'text-font':['Noto Sans Regular'], 'text-size':12},
      paint:{'text-color':'#fdfaef', 'text-halo-color':'rgba(45,22,15,.7)', 'text-halo-width':1.4}},
    {id:'sat-places', type:'symbol', source:'openmaptiles', 'source-layer':'place', filter:['in',['get','class'],['literal',['city','town','village','suburb','quarter','neighbourhood']]],
      layout:{'text-field':['get','name'], 'text-font':['Noto Sans Bold'], 'text-size':['match',['get','class'],'city',18,13]},
      paint:{'text-color':'#fdfaef', 'text-halo-color':'rgba(45,22,15,.7)', 'text-halo-width':1.6}}
  ]};
const STYLES = {doux:`${OFM}/styles/positron`, couleur:`${OFM}/styles/liberty`, satellite:SAT};
const ST_ORDER = {o:4, s:3, u:2, n:1, c:0};

/* ================= Utilitaires ================= */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = {get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}}, set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const mobile = matchMedia('(max-width:900px)');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
function dist(a, b){
  const R = 6371e3, r = Math.PI/180, dLat = (b[1]-a[1])*r, dLon = (b[0]-a[0])*r;
  const h = Math.sin(dLat/2)**2 + Math.cos(a[1]*r)*Math.cos(b[1]*r)*Math.sin(dLon/2)**2;
  return 2*R*Math.asin(Math.sqrt(h));
}
const fmtD = m => m < 1000 ? Math.round(m/10)*10 + ' m' : (m/1000).toFixed(1).replace('.', ',') + ' km';
const walkMin = m => Math.max(1, Math.round(m / 75)) + ' min';
let tt; const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2600); };
const debounce = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
const throttle = (f, ms) => { let last = 0, t; return () => { const n = Date.now(); clearTimeout(t); if (n - last > ms) { last = n; f(); } else t = setTimeout(() => { last = Date.now(); f(); }, ms); }; };

/* ================= État ================= */
const P0 = store.get('am.prefs') || {};
const S = {
  places: [], byId: new Map(), cur: [], selId: null, nearId: null,
  cats: new Set((P0.cats || Object.keys(CATS)).filter(k => CATS[k])),
  open: P0.open ?? true, hideU: !!P0.hideU, amb: new Set(P0.amb || []), radius: P0.radius || 0,
  dark: !!P0.dark, is3D: P0.is3D !== false,
  mapStyle: STYLES[P0.mapStyle] ? P0.mapStyle : 'doux',
  ref: {pos: CARNOT, label: 'bd Carnot'}, meta: null, tinted: false, lucky: []
};
document.documentElement.dataset.theme = S.dark ? 'dark' : 'light';
const savePrefs = () => store.set('am.prefs', {cats:[...S.cats], open:S.open, hideU:S.hideU, amb:[...S.amb], radius:S.radius, dark:S.dark, is3D:S.is3D, mapStyle:S.mapStyle});

/* ================= Données ================= */
// Ordre : cache local (instantané) → data/places.json (GitHub, mis à jour chaque semaine) → Overpass en direct (secours)
async function loadData({force = false, live = false} = {}){
  const cached = store.get('am.data');
  if (cached?.places?.length && !force && !S.places.length) ingest(cached);
  if (!live) {
    try {
      const r = await fetch('data/places.json', {cache: force ? 'reload' : 'no-cache'});
      const j = r.ok ? await r.json() : null;
      if (j?.places?.length) {
        if (!cached || j.generatedAt !== cached.generatedAt || !S.places.length) { store.set('am.data', j); ingest(j); }
        if (force) toast(`${j.places.length} adresses · ${new Date(j.generatedAt).toLocaleDateString('fr-FR')}`);
        return;
      }
    } catch(e){}
    if (cached?.places?.length && !force) return;
  }
  // Secours : Overpass en direct — tous les miroirs en parallèle, le premier qui répond gagne
  setStatus('Récupération des adresses en direct sur OpenStreetMap…');
  const errs = [], ctls = ENDPOINTS.map(() => new AbortController());
  const to = setTimeout(() => ctls.forEach(c => c.abort()), 45000);
  try {
    const j = await Promise.any(ENDPOINTS.map(async (ep, i) => {
      const r = await fetch(ep + '?data=' + encodeURIComponent(QUERY), {signal: ctls[i].signal});
      if (!r.ok) throw new Error(new URL(ep).host + ' : HTTP ' + r.status);
      const j = await r.json(); if (!j.elements?.length) throw new Error(new URL(ep).host + ' : vide');
      ctls.forEach((c, k) => k !== i && c.abort());
      return j;
    }));
    clearTimeout(to);
    const data = {generatedAt: new Date().toISOString(), source: 'Overpass (direct)', places: normalizeAll(j.elements, raw => simpleParse(raw))};
    store.set('am.data', data); ingest(data);
    if (force || live) toast(data.places.length + ' adresses récupérées en direct');
    return;
  } catch(e){ clearTimeout(to); (e.errors || [e]).forEach(x => errs.push(x.name === 'AbortError' ? 'délai dépassé' : x.message)); }
  if (!S.places.length) {
    setStatus('Échec du chargement : ' + errs.join(', '));
    $('#list').innerHTML = '<div class="empty">Impossible de charger les adresses. Réessaie avec « Actualiser ».</div>';
  } else toast('OSM injoignable, données actuelles conservées');
}
function setStatus(t){ $('#status').textContent = t; $('#sData').textContent = t; }
function ingest(data){
  S.meta = data;
  S.places = data.places;
  S.byId = new Map(S.places.map(p => [p.id, p]));
  const d = data.generatedAt ? new Date(data.generatedAt).toLocaleDateString('fr-FR') : '?';
  setStatus(`${data.source?.includes('direct') ? 'OSM en direct' : 'OSM'}, mis à jour le ${d}`);
  $('#sTotal').textContent = S.places.length;
  refreshStatuses(true);
  if (!introDone) intro();
}

/* ================= Statuts d'ouverture ================= */
function refreshStatuses(force){
  const now = new Date();
  let changed = force;
  for (const p of S.places) {
    const st = status(p, now);
    if (!p.st || p.st.s !== st.s || p.st.label !== st.label) changed = true;
    p.st = st; p.late = openLate(p, now); p.sun = openSunday(p);
  }
  if (changed) render();
}
setInterval(() => { if (!document.hidden) refreshStatuses(false); }, 60_000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshStatuses(false); });

/* ================= Filtres ================= */
function passesAmb(p){
  for (const a of S.amb) {
    if (a === 'takeaway' && !p.takeaway) return false;
    if (a === 'delivery' && !p.delivery) return false;
    if (a === 'terrace' && !p.terrace) return false;
    if (a === 'veg' && !p.veg) return false;
    if (a === 'late' && !p.late) return false;
    if (a === 'sunday' && !p.sun) return false;
    if (a === 'access' && !p.access) return false;
  }
  return true;
}
function base(){
  const q = $('#q').value.trim().toLowerCase();
  const out = [];
  for (const p of S.places) {
    p.d = dist(S.ref.pos, [p.lon, p.lat]);
    if (S.radius && p.d > S.radius) continue;
    const s = p.st?.s || 'u';
    if (S.open && !(s === 'o' || s === 's' || (s === 'u' && !S.hideU))) continue;
    if (!S.open && S.hideU && s === 'u') continue;
    if (!passesAmb(p)) continue;
    if (q && !(p.name + ' ' + (p.cuisine || []).join(' ') + ' ' + (p.address || '') + ' ' + CATS[p.cat].label).toLowerCase().includes(q)) continue;
    out.push(p);
  }
  return out;
}

/* ================= Rendu (panneaux) ================= */
function render(){
  if (!S.places.length) return;
  const b = base();
  S.cur = b.filter(p => S.cats.has(p.cat)).sort((x, y) => (ST_ORDER[y.st.s] >= 3) - (ST_ORDER[x.st.s] >= 3) || x.d - y.d);
  S.nearId = S.cur.find(p => p.st.s === 'o' || p.st.s === 's')?.id || S.cur[0]?.id || null;
  const counts = Object.fromEntries(Object.keys(CATS).map(k => [k, 0]));
  for (const p of b) counts[p.cat]++;
  const all = S.cats.size === Object.keys(CATS).length;

  // chips catégories sur la carte (triées par nombre)
  const order = Object.keys(CATS).sort((x, y) => counts[y] - counts[x]);
  $('#mchips').innerHTML = `<button type="button" class="mchip all${all ? ' on' : ''}" data-k="all" aria-pressed="${all}">Tout<em>${b.length}</em></button>`
    + order.filter(k => counts[k] || S.cats.has(k) && !all).map(k => `<button type="button" class="mchip${!all && S.cats.has(k) ? ' on' : ''}" data-k="${k}" aria-pressed="${!all && S.cats.has(k)}">${ico(k, 18)}${CATS[k].label}<em>${counts[k]}</em></button>`).join('');
  // ambiances
  $('#amb').innerHTML = Object.entries(AMBIANCES).map(([k, a]) => `<button type="button" class="chip${S.amb.has(k) ? ' on' : ''}" data-a="${k}" aria-pressed="${S.amb.has(k)}">${a.label}</button>`).join('');
  $('#fOpen').checked = S.open; $('#fHideU').checked = S.hideU;
  $$('#radius button').forEach(x => x.classList.toggle('on', +x.dataset.r === S.radius));
  // stats + répartition
  const openN = S.places.filter(p => p.st.s === 'o' || p.st.s === 's').length;
  $('#sOpen').textContent = openN;
  const openCur = S.cur.filter(p => p.st.s === 'o' || p.st.s === 's').length;
  $('#mOpen').textContent = `${openCur} ${openCur > 1 ? 'ouverts' : 'ouvert'}`;
  const near = S.byId.get(S.nearId);
  $('#sNear').textContent = near ? fmtD(near.d) : 'aucune';
  const max = Math.max(1, ...Object.values(counts));
  $('#bars').innerHTML = order.map(k => `<div class="bar"><span>${ico(k, 16)}${CATS[k].label}</span><div><i style="--v:${(counts[k]/max).toFixed(3)}"></i></div><em>${counts[k]}</em></div>`).join('');
  // liste
  $('#refName').textContent = S.ref.label;
  $('#lCount').textContent = S.cur.length > 150 ? `150 / ${S.cur.length}` : S.cur.length + (S.cur.length > 1 ? ' lieux' : ' lieu');
  $('#list').innerHTML = S.cur.length ? S.cur.slice(0, 150).map(itemHTML).join('')
    : `<div class="empty">Aucun lieu avec ces filtres.${S.open ? ' Beaucoup ferment l\'après-midi : désactive « Ouvert maintenant » pour tout voir.' : ''}</div>`;
  $('#sheetTitle').textContent = sheetTitle();
  pushData();
  drawRadius();
  if (S.selId && S.byId.has(S.selId)) updateSelectedMarker();
}
const itemHTML = p => {
  const c = CATS[p.cat], st = p.st;
  return `<button type="button" class="it${p.id === S.selId ? ' sel' : ''}${st.s === 'c' || st.s === 'n' ? ' closed' : ''}" data-id="${esc(p.id)}">
    <span class="ico" data-s="${st.s}">${ico(p.cat, 20)}</span>
    <span><b>${esc(p.name)}</b><small><span class="st st-${st.s}">${esc(st.label)}</span><span>${esc((p.cuisine || [])[0] || c.label)}</span></small></span>
    <em>${fmtD(p.d)}</em></button>`;
};
function sheetTitle(){
  const v = document.body.dataset.view;
  if (v === 'filters') return 'Filtres';
  if (v === 'settings') return 'Carte';
  if (v === 'detail') return 'Fiche du lieu';
  return 'Autour de toi';
}

/* ================= Interactions panneaux ================= */
$('#mchips').addEventListener('click', e => {
  const b = e.target.closest('.mchip'); if (!b) return;
  const k = b.dataset.k, keys = Object.keys(CATS);
  S.cats = k === 'all' || (S.cats.size === 1 && S.cats.has(k)) ? new Set(keys) : new Set([k]);
  savePrefs(); render();
  if (mobile.matches && document.body.dataset.sheet === 'closed' && k !== 'all') openSheet('list');
});
$('#amb').addEventListener('click', e => {
  const b = e.target.closest('.chip'); if (!b) return;
  const k = b.dataset.a; S.amb.has(k) ? S.amb.delete(k) : S.amb.add(k);
  savePrefs(); render();
});
$('#fOpen').addEventListener('change', e => { S.open = e.target.checked; savePrefs(); render(); });
$('#fHideU').addEventListener('change', e => { S.hideU = e.target.checked; savePrefs(); render(); });
$('#radius').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  S.radius = +b.dataset.r; savePrefs(); render();
  if (S.radius) map.flyTo({center: S.ref.pos, zoom: S.radius <= 500 ? 16 : S.radius <= 1000 ? 15 : 14, essential:true});
});
$('#fReset').addEventListener('click', () => { S.amb.clear(); S.radius = 0; S.open = true; S.hideU = false; S.cats = new Set(Object.keys(CATS)); $('#q').value = ''; savePrefs(); render(); toast('Filtres réinitialisés'); });
$('#q').addEventListener('input', debounce(render, 120));
$('#list').addEventListener('click', e => { const it = e.target.closest('.it'); if (it) select(it.dataset.id, true); });
document.addEventListener('keydown', e => {
  if (e.key === '/' && document.activeElement !== $('#q')) { e.preventDefault(); if (mobile.matches) openSheet('list', 'full'); $('#q').focus(); }
  if (e.key === 'Escape') { if ($('#coach')) return endCoach(); $('#q').value = ''; render(); $('#q').blur(); }
});

/* ================= Fiche lieu ================= */
const DAYS = ['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'];
function hoursHTML(p){
  const h = p.hours; if (!h) return '';
  if (!h.wk) return `<div class="row"><span>Horaires</span><div>${esc(h.raw)}<br><small>Format non reconnu, à vérifier</small></div></div>`;
  const today = (new Date().getDay() + 6) % 7, monday = new Date(); monday.setDate(monday.getDate() - today);
  const lines = DAYS.map((d, i) => {
    const date = new Date(monday); date.setDate(monday.getDate() + i);
    const ivs = dayIntervals(h, date) || [];
    const txt = ivs.length ? ivs.map(([a, b]) => b - a >= 1440 ? '24h/24' : hm(a) + '–' + hm(b)).join(', ') : 'Fermé';
    return `<span class="${i === today ? 'today' : ''}">${d}</span><span class="${i === today ? 'today' : ''}">${txt}</span>`;
  }).join('');
  return `<div class="row"><span>Horaires</span><div class="hrs">${lines}</div></div>`;
}
function select(id, fly){
  const p = S.byId.get(id); if (!p) return;
  S.selId = id;
  const c = CATS[p.cat], d = dist(S.ref.pos, [p.lon, p.lat]);
  const q = encodeURIComponent(p.name + ' ' + (p.address || '') + ' Angers');
  const badges = [p.takeaway && 'À emporter', p.delivery && 'Livraison', p.terrace && 'Terrasse', p.vegan ? 'Vegan' : p.veg && 'Végé', p.late && 'Ouvert tard', p.sun && 'Dimanche', p.access && 'Accessible'].filter(Boolean);
  const rows = [
    p.address && `<div class="row"><span>Adresse</span><div>${esc(p.address)}</div></div>`,
    hoursHTML(p),
    p.phone && `<div class="row"><span>Tél.</span><div><a href="tel:${esc(p.phone.replace(/\s/g, ''))}">${esc(p.phone)}</a></div></div>`,
    p.website && `<div class="row"><span>Site</span><div><a href="${esc(p.website)}" target="_blank" rel="noopener">${esc(p.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a></div></div>`
  ].filter(Boolean).join('');
  $('#detail').innerHTML = `<span class="tag">${ico(p.cat, 16)}${c.label}</span>
    <h2>${esc(p.name)}</h2>
    <div class="stline st-${p.st.s}">${esc(p.st.label)}</div>
    <div class="sub">${p.cuisine?.length ? `<span>${(p.cuisine || []).map(esc).join(', ')}</span>` : ''}<span>${fmtD(d)}</span><span>${walkMin(d)} à pied</span></div>
    ${badges.length ? `<div class="badges">${badges.map(b => `<span>${b}</span>`).join('')}</div>` : ''}
    <div class="rows">${rows || '<div class="row"><span>Infos</span><div>Peu d\'infos dans OSM : vois Google Maps.</div></div>'}</div>
    <div class="acts">
      <a class="act main" href="https://www.google.com/maps/search/?api=1&query=${q}" target="_blank" rel="noopener">Voir sur Google Maps</a>
      <a class="act" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}&travelmode=walking" target="_blank" rel="noopener">Itinéraire</a>
      <button type="button" class="act" id="bCopy">Copier l'adresse</button>
    </div>`;
  $('#bCopy').onclick = async () => { try { await navigator.clipboard.writeText(p.name + ', ' + (p.address || '') + ' Angers'); toast('Adresse copiée'); } catch(e){ toast('Copie impossible'); } };
  $$('.it').forEach(el => el.classList.toggle('sel', el.dataset.id === id));
  if (mobile.matches) openSheet('detail', 'half');
  updateSelectedMarker(); setPinFilter(); drawRoute();
  if (fly) map.flyTo({center:[p.lon, p.lat], zoom:17.4, pitch: S.is3D ? 62 : 0, bearing: map.getBearing() - 20, speed:1.1, curve:1.5, essential:true, padding: mapPadding()});
  map.once('idle', highlightBuilding); map.triggerRepaint();
}
function luck(){
  if (!S.cur.length) return toast('Aucun lieu avec ces filtres');
  let pool = (S.radius ? S.cur : S.cur.slice(0, 40)).filter(p => !S.lucky.includes(p.id));
  if (!pool.length) { S.lucky = []; pool = S.cur.slice(0, 40); }
  const p = pool[Math.floor(Math.random() * pool.length)];
  S.lucky = [p.id, ...S.lucky].slice(0, 8);
  select(p.id, true); toast('Au hasard : ' + p.name);
}
$('#luck').onclick = luck; $('#fab').onclick = luck;

/* ================= Feuille mobile (bottom sheet) ================= */
const SHEET_TITLES = {list:1, filters:1, settings:1, detail:1};
function openSheet(view, state = 'half'){
  if (!mobile.matches) return;
  const changed = view && SHEET_TITLES[view] && document.body.dataset.view !== view;
  if (view && SHEET_TITLES[view]) document.body.dataset.view = view;
  document.body.dataset.sheet = state;
  $$('#navbar button[data-nav]').forEach(b => {
    const on = state === 'closed' ? b.dataset.nav === 'explore' : b.dataset.nav === document.body.dataset.view;
    b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  });
  $('#sheetTitle').textContent = sheetTitle();
  if (changed || view === 'detail') $('#views').scrollTop = 0;
  setTimeout(() => map.easeTo({padding: mapPadding(), duration: 300}), 10);
}
const closeSheet = () => openSheet(null, 'closed');
// hauteur visible du panneau, d'après son état (il glisse en transform : sa hauteur réelle ne change pas)
function sheetVisible(){
  const st = document.body.dataset.sheet, sh = $('#sheet');
  if (st === 'closed') return 0;
  if (st === 'full') return sh.offsetHeight;
  return Math.min(sh.offsetHeight, innerHeight * .46);
}
function mapPadding(){
  if (!mobile.matches) return {top:0, bottom:0, left:0, right:0};
  return {top: $('#topbar').offsetHeight, bottom: $('#navbar').offsetHeight + sheetVisible() + 24, left: 0, right: 0};
}
// le bandeau et la barre mesurent leur hauteur (encoches, polices) : le panneau s'y cale
{
  const root = document.documentElement;
  const sync = () => { if (!mobile.matches) return; root.style.setProperty('--top-h', $('#topbar').offsetHeight + 'px'); root.style.setProperty('--bar-h', $('#navbar').offsetHeight + 'px'); };
  new ResizeObserver(sync).observe($('#topbar')); new ResizeObserver(sync).observe($('#navbar'));
  mobile.addEventListener('change', sync); sync();
}
$('#navbar').addEventListener('click', e => {
  const b = e.target.closest('button[data-nav]'); if (!b) return;
  const v = b.dataset.nav;
  if (v === 'explore') return closeSheet();
  if (document.body.dataset.view === v && document.body.dataset.sheet !== 'closed') return closeSheet();
  openSheet(v, v === 'filters' || v === 'settings' ? 'half' : 'half');
});
$('#bMore').onclick = () => openSheet('settings', 'half');
$('#bSearch').onclick = () => { openSheet('list', 'full'); $('#q').focus(); };
$('#sheetClose').onclick = closeSheet;
// glisser la poignée
{
  const sh = $('#sheet'), grab = $('#grab');
  let y0 = 0, v0 = 0, v = 0, drag = false;
  grab.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; drag = true; y0 = e.clientY; v = v0 = sheetVisible(); sh.classList.add('dragging'); grab.setPointerCapture(e.pointerId); });
  grab.addEventListener('pointermove', e => {
    if (!drag) return;
    v = Math.max(60, Math.min(sh.offsetHeight, v0 + (y0 - e.clientY)));
    sh.style.transform = `translateY(${sh.offsetHeight - v}px)`;
  });
  const end = () => {
    if (!drag) return; drag = false; sh.classList.remove('dragging'); sh.style.transform = '';
    const vh = innerHeight;
    openSheet(null, v < vh * .22 ? 'closed' : v > vh * .6 ? 'full' : 'half');
  };
  grab.addEventListener('pointerup', end); grab.addEventListener('pointercancel', end);
}
mobile.addEventListener('change', () => { document.body.dataset.sheet = 'closed'; map.resize(); });

/* ================= Carte ================= */
const map = new maplibregl.Map({container:'map', style: STYLES[S.mapStyle], center: CARNOT, zoom: 12.4, pitch: 0, bearing: 0, maxPitch: 78,
  fadeDuration: 250, attributionControl: {compact: true}, renderWorldCopies: false});
map.addControl(new maplibregl.NavigationControl({visualizePitch: true, showCompass: false}), 'top-right');
let introDone = false;
queueMicrotask(() => loadData()); // ne pas attendre la carte : la liste s'affiche dès que les données arrivent
function intro(){
  introDone = true;
  const o = {center: CARNOT, zoom: 15.6, pitch: S.is3D ? 58 : 0, bearing: S.is3D ? -28 : 0};
  reduce ? map.jumpTo(o) : map.flyTo({...o, duration: 3200, curve: 1.3, essential: true});
}

// --- Icônes des épingles (dessinées une fois en canvas, rendues en WebGL) ---
// Une seule encre : ouvert = disque plein vermillon, ferme bientôt = trame de points, fermé / ouvre bientôt = contour.
const ICON_W = 46, ICON_H = 60, PR = 2;
let iconCache = null;
function buildIcons(){
  if (iconCache) return iconCache;
  const ink = tok('--color-ink'), paper = tok('--color-paper'), paper2 = tok('--color-paper-2'), spot = tok('--color-accent'),
        spotInk = tok('--color-accent-ink'), muted = tok('--color-muted');
  iconCache = {};
  const cv = document.createElement('canvas'); cv.width = ICON_W * PR; cv.height = ICON_H * PR;
  const ctx = cv.getContext('2d', {willReadFrequently: true});
  for (const k of Object.keys(CATS)) for (const s of ['o','s','n','c','u']) {
    ctx.setTransform(PR, 0, 0, PR, 0, 0); ctx.clearRect(0, 0, ICON_W, ICON_H);
    const off = s === 'c' || s === 'u', cx = ICON_W / 2, cy = 21, R = 17;
    // ombre portée au sol + tige
    ctx.globalAlpha = .3; ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(cx, ICON_H - 3, 6, 2.2, 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = off ? muted : ink; ctx.fillRect(cx - 1.5, cy + R, 3, ICON_H - cy - R - 4);
    // disque
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7);
    ctx.fillStyle = s === 'o' ? spot : off ? paper2 : paper; ctx.fill();
    if (s === 's') { // trame : points vermillon, puis un rond papier sous le picto
      ctx.save(); ctx.clip(); ctx.fillStyle = spot;
      for (let y = cy - R; y <= cy + R; y += 4.5) for (let x = cx - R; x <= cx + R; x += 4.5) { ctx.beginPath(); ctx.arc(x, y, 1.25, 0, 7); ctx.fill(); }
      ctx.restore(); ctx.fillStyle = paper; ctx.beginPath(); ctx.arc(cx, cy, 11.5, 0, 7); ctx.fill();
    }
    ctx.lineWidth = 2.5; ctx.strokeStyle = s === 'o' || s === 's' ? (s === 'o' ? ink : spot) : off ? muted : ink;
    if (s === 'n') ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.arc(cx, cy, R - 1.25, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    // pictogramme (tracé SVG 24 × 24 ramené à 18 px)
    ctx.save(); ctx.translate(cx - 9, cy - 9); ctx.scale(.75, .75);
    ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = s === 'o' ? spotInk : off ? muted : ink; ctx.stroke(new Path2D(iconPath(k))); ctx.restore();
    iconCache[`pin-${k}-${s}`] = ctx.getImageData(0, 0, cv.width, cv.height);
  }
  return iconCache;
}
function refreshIcons(){
  iconCache = null; const icons = buildIcons();
  for (const [name, img] of Object.entries(icons)) map.hasImage(name) ? map.updateImage(name, img) : map.addImage(name, img, {pixelRatio: PR});
}

// --- Thème / ciel / 3D ---
function applySky(){
  const P = mapPal();
  try { map.setSky({'sky-color': P.sky, 'horizon-color': P.bg, 'fog-color': P.bg, 'sky-horizon-blend':.55, 'horizon-fog-blend':.7, 'fog-ground-blend':.2, 'atmosphere-blend':.5}); } catch(e){}
}
// couleurs des calques de l'appli (trajet, rayon, chaleur, bâtiment choisi)
function paintOwn(){
  const P = mapPal(), set = (id, k, v) => { try { if (map.getLayer(id)) map.setPaintProperty(id, k, v); } catch(e){} };
  set('radius-fill', 'fill-color', P.ink); set('radius-line', 'line-color', P.ink);
  set('route', 'line-color', P.ink);
  set('heat', 'heatmap-color', ['interpolate',['linear'],['heatmap-density'], 0, rgba(P.spot, 0), .2, rgba(P.spot, .18), .5, rgba(P.spot, .42), .8, rgba(P.spot, .66), 1, rgba(P.spot, .85)]);
  document.querySelector('meta[name=theme-color]').content = P.bg;
}
const OWN = /^(b-|b3d|bsel|radius|route|heat|pins|sat)/;
function applyTheme(){
  const was = document.documentElement.dataset.theme === 'dark';
  document.documentElement.dataset.theme = S.dark ? 'dark' : 'light';
  $('#sDark').checked = S.dark;
  $$('[data-act=dark]').forEach(b => b.classList.toggle('on', S.dark));
  if (was !== S.dark && map.hasImage('pin-restaurant-o')) refreshIcons();
  applySky(); paintOwn();
  if (S.mapStyle === 'satellite') { try { map.setPaintProperty('sat', 'raster-brightness-max', S.dark ? .55 : 1); } catch(e){} return; }
  if (S.mapStyle === 'couleur' && !S.dark) { if (S.tinted) { S.tinted = false; map.setStyle(STYLES.couleur, {diff: false}); } return; }
  const P = mapPal();
  S.tinted = true;
  for (const l of map.getStyle().layers) {
    const id = l.id, set = (k, v) => { try { map.setPaintProperty(id, k, v); } catch(e){} };
    if (OWN.test(id)) continue;
    if (l.type === 'background') set('background-color', P.bg);
    else if (l.type === 'fill') set('fill-color', /water/.test(id) ? P.water : /park|wood|grass|landcover|landuse/.test(id) ? P.green : /building/.test(id) ? P.building : P.bg);
    else if (l.type === 'line') {
      if (/water|river|stream/.test(id)) set('line-color', P.water);
      else if (/casing/.test(id)) set('line-color', P.roadCase);
      else if (/road|highway|street|path|bridge|tunnel/.test(id)) set('line-color', P.road);
    }
    else if (l.type === 'symbol' && l.layout?.['text-field']) { set('text-color', P.text); set('text-halo-color', P.halo); }
  }
  if (map.getLayer('b3d')) map.setPaintProperty('b3d', 'fill-extrusion-color', P.building);
}
function set3D(){
  if (map.getLayer('b3d')) map.setLayoutProperty('b3d', 'visibility', S.is3D ? 'visible' : 'none');
  $('#s3d').checked = S.is3D;
  $$('[data-act="3d"]').forEach(b => { b.classList.toggle('on', S.is3D); b.textContent = S.is3D ? '3D' : '2D'; });
}
const syncStyles = () => $$('.styles button').forEach(b => b.classList.toggle('on', b.dataset.s === S.mapStyle));

// --- Calques de l'appli (ajoutés à chaque changement de style) ---
let first = true;
map.on('style.load', () => {
  const icons = buildIcons();
  for (const [name, img] of Object.entries(icons)) if (!map.hasImage(name)) map.addImage(name, img, {pixelRatio: PR});
  const layers = map.getStyle().layers, firstSym = layers.find(l => l.type === 'symbol' && !OWN.test(l.id))?.id;
  const vector = !!map.getSource('openmaptiles');
  if (vector) {
    layers.filter(l => l.type === 'fill-extrusion').forEach(l => map.setLayoutProperty(l.id, 'visibility', 'none'));
    map.addLayer({id:'b-hit', type:'fill', source:'openmaptiles', 'source-layer':'building', minzoom:14, paint:{'fill-opacity':0.01, 'fill-color':'#000'}}, firstSym);
    if (S.mapStyle !== 'satellite')
      map.addLayer({id:'b3d', type:'fill-extrusion', source:'openmaptiles', 'source-layer':'building', minzoom:13,
        paint:{'fill-extrusion-color': mapPal().building,
          'fill-extrusion-height':['coalesce',['get','render_height'],8], 'fill-extrusion-base':['coalesce',['get','render_min_height'],0],
          'fill-extrusion-opacity':.92, 'fill-extrusion-vertical-gradient':true}}, firstSym);
  }
  map.addSource('bsel', {type:'geojson', data:{type:'FeatureCollection', features:[]}});
  map.addLayer({id:'bsel', type:'fill-extrusion', source:'bsel',
    paint:{'fill-extrusion-color':['get','c'], 'fill-extrusion-height':['get','h'], 'fill-extrusion-base':['get','b'], 'fill-extrusion-opacity':.88}});
  map.addSource('radius', {type:'geojson', data:{type:'FeatureCollection', features:[]}});
  const P = mapPal();
  map.addLayer({id:'radius-fill', type:'fill', source:'radius', paint:{'fill-color':P.ink, 'fill-opacity':.05}});
  map.addLayer({id:'radius-line', type:'line', source:'radius', paint:{'line-color':P.ink, 'line-width':2, 'line-dasharray':[2,2]}});
  map.addSource('route', {type:'geojson', data:{type:'FeatureCollection', features:[]}});
  map.addLayer({id:'route', type:'line', source:'route', layout:{'line-cap':'round'}, paint:{'line-color':P.ink, 'line-width':3.5, 'line-dasharray':[1,2]}});
  // carte de chaleur de loin
  map.addSource('heat', {type:'geojson', data:{type:'FeatureCollection', features:[]}});
  map.addLayer({id:'heat', type:'heatmap', source:'heat', maxzoom:15,
    paint:{'heatmap-radius':['interpolate',['linear'],['zoom'],10,12,14,30], 'heatmap-intensity':['interpolate',['linear'],['zoom'],10,.7,14,1.4],
      'heatmap-color':['interpolate',['linear'],['heatmap-density'],0,rgba(P.spot,0),1,rgba(P.spot,.85)],
      'heatmap-opacity':['interpolate',['linear'],['zoom'],11,.85,13.5,.45,14.8,0]}});
  // épingles (WebGL) + groupes
  const props = {}; for (const k of Object.keys(CATS)) props[k] = ['+', ['case', ['==', ['get','cat'], k], 1, 0]];
  map.addSource('places', {type:'geojson', data:{type:'FeatureCollection', features:[]}, cluster:true, clusterRadius:58, clusterMaxZoom:15, clusterProperties:props});
  map.addLayer({id:'pins', type:'symbol', source:'places', filter:['!',['has','point_count']],
    layout:{'icon-image':['get','icon'], 'icon-anchor':'bottom', 'icon-allow-overlap':true, 'icon-ignore-placement':true,
      'icon-size':['interpolate',['linear'],['zoom'],13,.62,15.5,.82,17.5,1], 'symbol-sort-key':['get','w'], 'symbol-z-order':'source'}});
  try { map.setLight({anchor:'map', position:[1.3, 210, 35], intensity:.38, color: P.road}); } catch(e){}
  applyTheme(); set3D(); syncStyles();
  first = false; pushData(); drawRadius(); drawRoute(); setPinFilter();
});
map.on('click', 'pins', e => { if (!picking) select(e.features[0].properties.id, false); });
map.on('mouseenter', 'pins', () => map.getCanvas().style.cursor = 'pointer');
map.on('mouseleave', 'pins', () => map.getCanvas().style.cursor = '');

function pushData(){
  const src = map.getSource('places'); if (!src) return;
  const feats = S.cur.map(p => ({type:'Feature', geometry:{type:'Point', coordinates:[p.lon, p.lat]},
    properties:{id: p.id, cat: p.cat, icon: `pin-${p.cat}-${p.st.s}`, w: ST_ORDER[p.st.s]}}));
  src.setData({type:'FeatureCollection', features: feats});
  map.getSource('heat')?.setData({type:'FeatureCollection', features: feats});
  for (const m of labels.values()) m.remove(); labels.clear();
  setPinFilter(); resetClusters(); updateNearMarker();
}
// les épingles sélectionnée / plus proche sont dessinées en HTML (plus grandes) : on les masque en WebGL
function setPinFilter(){
  if (!map.getLayer('pins')) return;
  map.setFilter('pins', ['all', ['!', ['has','point_count']], ['!', ['in', ['get','id'], ['literal', [S.selId, S.nearId].filter(Boolean)]]]]);
  scheduleOverlays();
}

// --- Rayon / trajet / bâtiment ---
function circle(c, r){
  const pts = [], k = r / 6371e3, lat = c[1] * Math.PI/180;
  for (let i = 0; i <= 64; i++) { const a = i / 64 * 2 * Math.PI; pts.push([c[0] + k * Math.cos(a) * 180/Math.PI / Math.cos(lat), c[1] + k * Math.sin(a) * 180/Math.PI]); }
  return {type:'Feature', geometry:{type:'Polygon', coordinates:[pts]}};
}
function drawRadius(){ map.getSource('radius')?.setData({type:'FeatureCollection', features: S.radius ? [circle(S.ref.pos, S.radius)] : []}); }
const walkEl = document.createElement('div'); walkEl.innerHTML = '<div class="walk"></div>';
const walkMarker = new maplibregl.Marker({element: walkEl});
function drawRoute(){
  const s = map.getSource('route'), p = S.byId.get(S.selId); if (!s) return;
  if (!p) { s.setData({type:'FeatureCollection', features:[]}); walkMarker.remove(); return; }
  const a = S.ref.pos, b = [p.lon, p.lat], d = dist(a, b);
  const mid = [(a[0]+b[0])/2 - (b[1]-a[1])*.18, (a[1]+b[1])/2 + (b[0]-a[0])*.18], pts = [];
  for (let i = 0; i <= 40; i++) { const t = i/40, u = 1-t; pts.push([u*u*a[0]+2*u*t*mid[0]+t*t*b[0], u*u*a[1]+2*u*t*mid[1]+t*t*b[1]]); }
  s.setData({type:'Feature', geometry:{type:'LineString', coordinates:pts}});
  walkEl.firstChild.textContent = `${walkMin(d)} à pied, ${fmtD(d)}`;
  walkMarker.setLngLat(pts[20]).addTo(map);
}
function highlightBuilding(){
  const src = map.getSource('bsel'), p = S.byId.get(S.selId); if (!src) return;
  src.setData({type:'FeatureCollection', features:[]});
  if (!p || !map.getLayer('b-hit')) return;
  const pt = map.project([p.lon, p.lat]);
  const f = map.queryRenderedFeatures([[pt.x - 3, pt.y - 3], [pt.x + 3, pt.y + 3]], {layers:['b-hit']})[0];
  if (!f) return;
  const h = f.properties.render_height || 10;
  src.setData({type:'Feature', geometry: f.geometry, properties:{c: mapPal().spot, h: S.is3D ? h + .5 : .5, b: S.is3D ? (f.properties.render_min_height || 0) : 0}});
}

// --- Overlays HTML : groupes, sélection, plus proche, étiquettes ---
function pinHTML(p, big){
  return `<div class="disk" data-s="${p.st.s}">${ico(p.cat, big ? 30 : 22)}</div><div class="stem"></div><div class="dot"></div>`;
}
const labHTML = p => `<b>${esc(p.name)}</b><small><span class="st st-${p.st.s}">${esc(p.st.label.split(' · ')[0])}</span><span>${fmtD(p.d)}</span></small>`;
function makeMk(id){
  const root = document.createElement('div'), el = document.createElement('div');
  root.appendChild(el); el.className = 'mk';
  root.addEventListener('click', e => { e.stopPropagation(); const i = el.dataset.id; if (!picking && i) select(i, false); });
  return {root, el, marker: new maplibregl.Marker({element: root, anchor:'bottom'})};
}
const selMk = makeMk(), nearMk = makeMk();
function updateSelectedMarker(){
  const p = S.byId.get(S.selId);
  if (!p) return selMk.marker.remove();
  selMk.el.className = 'mk big'; selMk.el.dataset.id = p.id;
  selMk.el.innerHTML = pinHTML(p, true) + `<div class="lab">${labHTML(p)}</div>`;
  selMk.marker.setLngLat([p.lon, p.lat]).addTo(map);
  if (S.nearId === S.selId) nearMk.marker.remove(); else updateNearMarker();
}
function updateNearMarker(){
  const p = S.byId.get(S.nearId);
  if (!p || p.id === S.selId || !S.cur.length) return nearMk.marker.remove();
  nearMk.el.className = 'mk'; nearMk.el.dataset.id = p.id;
  nearMk.el.innerHTML = `<span class="near">Le plus proche</span>` + pinHTML(p) + `<div class="lab">${labHTML(p)}</div>`;
  nearMk.marker.setLngLat([p.lon, p.lat]).addTo(map);
}
// groupes (clusters)
let clusters = new Map();
function resetClusters(){ for (const m of clusters.values()) m.remove(); clusters = new Map(); }
function updateClusters(){
  if (!map.getSource('places') || !map.isSourceLoaded('places')) return;
  const next = new Map();
  for (const f of map.querySourceFeatures('places', {filter:['has','point_count']})) {
    const pr = f.properties, key = pr.cluster_id;
    if (next.has(key)) continue;
    let m = clusters.get(key);
    if (!m) {
      const top = Object.keys(CATS).map(k => [k, pr[k] || 0]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 3);
      const root = document.createElement('div');
      root.innerHTML = `<div class="cl" title="${pr.point_count} lieux"><div class="em">${top.map(([k]) => `<span>${ico(k, 16)}</span>`).join('')}</div><b>${pr.point_count}</b></div>`;
      const coords = f.geometry.coordinates;
      root.addEventListener('click', async e => {
        e.stopPropagation();
        const z = await map.getSource('places').getClusterExpansionZoom(key);
        map.easeTo({center: coords, zoom: z + .4, duration: 650});
      });
      m = new maplibregl.Marker({element: root}).setLngLat(coords);
    }
    next.set(key, m);
    if (!clusters.has(key)) m.addTo(map);
  }
  for (const [k, m] of clusters) if (!next.has(k)) m.remove();
  clusters = next;
}
// étiquettes en verre sans chevauchement (uniquement de près)
const labels = new Map();
function updateLabels(){
  const want = new Map();
  if (map.getZoom() >= 16 && map.getLayer('pins')) {
    const seen = new Set(), items = [];
    for (const f of map.queryRenderedFeatures({layers:['pins']})) {
      const id = f.properties.id; if (seen.has(id)) continue; seen.add(id);
      const p = S.byId.get(id); if (p) items.push(p);
    }
    items.sort((a, b) => ST_ORDER[b.st.s] - ST_ORDER[a.st.s] || a.d - b.d);
    const boxes = [];
    for (const id of [S.selId, S.nearId]) { const p = S.byId.get(id); if (p) { const pt = map.project([p.lon, p.lat]); boxes.push([pt.x - 30, pt.y - 90, pt.x + 240, pt.y]); } }
    for (const p of items) {
      if (want.size >= 24) break;
      const pt = map.project([p.lon, p.lat]), w = Math.min(230, 46 + p.name.length * 7.2);
      const box = [pt.x - 20, pt.y - 62, pt.x + 18 + w, pt.y - 20];
      if (boxes.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
      boxes.push(box); want.set(p.id, p);
    }
  }
  for (const [id, m] of labels) if (!want.has(id)) { m.remove(); labels.delete(id); }
  for (const [id, p] of want) {
    if (labels.has(id)) continue;
    const el = document.createElement('div');
    el.className = 'lab'; el.innerHTML = labHTML(p);
    el.addEventListener('click', e => { e.stopPropagation(); select(id, false); });
    labels.set(id, new maplibregl.Marker({element: el, anchor:'left', offset:[16, -34]}).setLngLat([p.lon, p.lat]).addTo(map));
  }
}
const scheduleOverlays = debounce(() => { updateClusters(); updateLabels(); }, 60);
map.on('move', throttle(updateClusters, 140));
map.on('moveend', scheduleOverlays);
map.on('sourcedata', e => { if (e.sourceId === 'places' && e.isSourceLoaded) scheduleOverlays(); });
map.on('movestart', () => { if (map.getZoom() < 16) for (const [id, m] of labels) { m.remove(); labels.delete(id); } });

// --- Toi / repère ---
const meEl = document.createElement('div');
meEl.innerHTML = '<div class="me"><span id="meLab">bd Carnot</span><i></i></div>';
const refMarker = new maplibregl.Marker({element: meEl, anchor:'bottom'}).setLngLat(CARNOT).addTo(map);
function setRef(pos, label){
  S.ref = {pos, label}; refMarker.setLngLat(pos);
  $('#meLab').textContent = label === 'ma position' ? 'Toi' : label;
  render(); drawRoute();
  if (S.selId) select(S.selId, false);
}
let picking = false;
function startPick(){ picking = true; map.getCanvas().style.cursor = 'crosshair'; if (mobile.matches) closeSheet(); toast('Touche la carte pour placer ton repère'); }
map.on('click', e => {
  if (!picking) return;
  picking = false; map.getCanvas().style.cursor = '';
  setRef([e.lngLat.lng, e.lngLat.lat], 'ton repère'); toast('Repère placé');
});
map.on('contextmenu', e => { setRef([e.lngLat.lng, e.lngLat.lat], 'ton repère'); toast('Repère placé (appui long)'); });
$('#bLoc').onclick = () => {
  if (!navigator.geolocation) return toast('Géolocalisation indisponible');
  toast('Localisation…');
  navigator.geolocation.getCurrentPosition(
    g => { const pos = [g.coords.longitude, g.coords.latitude]; setRef(pos, 'ma position'); map.flyTo({center: pos, zoom: 16, essential: true, padding: mapPadding()}); toast('Position trouvée'); },
    () => toast('Position refusée ou indisponible'), {enableHighAccuracy: true, timeout: 10000});
};
const compass = $('#bCompass svg');
map.on('rotate', () => { compass.style.transform = `rotate(${-map.getBearing()}deg)`; });
$('#bCompass').onclick = () => map.easeTo({bearing: 0, duration: 500});

// --- Actions (dock + réglages) ---
function act(a){
  if (a === '3d') { S.is3D = !S.is3D; set3D(); savePrefs(); map.easeTo({pitch: S.is3D ? 58 : 0, bearing: S.is3D ? -25 : 0}); highlightBuilding(); }
  if (a === 'dark') { S.dark = !S.dark; savePrefs(); applyTheme(); }
  if (a === 'reload') loadData({force: true});
  if (a === 'live') loadData({force: true, live: true});
  if (a === 'ref') startPick();
  if (a === 'help') { if (mobile.matches) closeSheet(); startCoach(); }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) act(b.dataset.act); });
$('#s3d').addEventListener('change', () => act('3d'));
$('#sDark').addEventListener('change', () => act('dark'));
$$('.styles').forEach(g => g.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.dataset.s === S.mapStyle) return;
  S.mapStyle = b.dataset.s; S.tinted = false; savePrefs(); syncStyles(); resetClusters();
  map.setStyle(STYLES[S.mapStyle], {diff: false});
}));

/* ================= Prise en main ================= */
const STEPS = () => [
  {t:'#mchips', h:'Choisis ton envie', p:'Un tap sur une catégorie n’affiche qu’elle. Re-tape pour tout revoir. Le chiffre = lieux dispo.'},
  {t: mobile.matches ? '#navFilters' : '#fOpenRow', h:'Ouvert maintenant', p:'Activé par défaut : ce qui est fermé est caché. Épingle rouge pleine = ouvert, tramée de points = ferme bientôt, en pointillés = ouvre bientôt.'},
  {t:'#map', center:true, h:'Touche une épingle', p:'Tu obtiens sa fiche : horaires de la semaine, temps à pied, itinéraire et Google Maps. Appui long sur la carte = placer ton repère.'},
  {t: mobile.matches ? '#fab' : '#luck', h:'Pas d’idée ?', p:'Le dé tire un lieu au hasard parmi ce qui est ouvert, sans retomber sur les derniers tirés.'}
];
let coachI = 0;
function startCoach(){
  endCoach(); coachI = 0;
  const c = document.createElement('div'); c.id = 'coach';
  c.innerHTML = '<div class="hole"></div><div class="tip" role="dialog" aria-live="polite"><h3></h3><p></p><footer><div class="dots" aria-hidden="true"></div><button type="button" class="skip">Passer</button><button type="button" class="next">Suivant</button></footer></div>';
  document.body.appendChild(c);
  c.querySelector('.skip').onclick = endCoach;
  c.querySelector('.next').onclick = () => { coachI++; coachI >= STEPS().length ? endCoach() : showStep(); };
  showStep();
}
function showStep(){
  const c = $('#coach'); if (!c) return;
  const st = STEPS()[coachI], el = $(st.t); if (!el) return endCoach();
  let r = el.getBoundingClientRect();
  if (st.center) r = {left: r.left + r.width/2 - 70, top: r.top + r.height/2 - 70, width: 140, height: 140};
  const pad = 6, hole = c.querySelector('.hole'), tip = c.querySelector('.tip');
  Object.assign(hole.style, {left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad*2 + 'px', height: r.height + pad*2 + 'px'});
  tip.querySelector('h3').textContent = st.h; tip.querySelector('p').textContent = st.p;
  tip.querySelector('.dots').innerHTML = STEPS().map((_, i) => `<i class="${i === coachI ? 'on' : ''}"></i>`).join('');
  tip.querySelector('.next').textContent = coachI === STEPS().length - 1 ? 'C’est parti' : 'Suivant';
  const tw = Math.min(320, innerWidth - 24), below = r.top + r.height + 170 < innerHeight;
  tip.style.left = Math.max(12, Math.min(innerWidth - tw - 12, r.left + r.width/2 - tw/2)) + 'px';
  tip.style.top = (below ? r.top + r.height + 16 : Math.max(12, r.top - 16 - tip.offsetHeight)) + 'px';
}
function endCoach(){ $('#coach')?.remove(); store.set('am.coached', 1); }
addEventListener('resize', debounce(showStep, 100));
if (!store.get('am.coached')) setTimeout(startCoach, reduce ? 300 : 3600);

/* ================= Application installable ================= */
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
