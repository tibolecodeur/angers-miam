// La carte MapLibre (WebGL) et tout ce qui vit dessus. Pilotée par l'état S (store.ts).
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { toast } from '@/components/liquid-glass/glass-toast'
import { HANDED_ON } from '@/components/liquid-glass/engine'
import { CATS, CARNOT, ST_ORDER, S, dist, emit, fmtD, landMQ, mobileMQ, onData, recompute, savePrefs, walkMin, whenFirstData, type MapStyle, type Place, type Sheet, type View } from './store'

const PALETTES = {
  clair: { bg: '#eef1e7', water: '#9fcdf0', green: '#c6e3b3', road: '#ffffff', roadCase: '#d9dccf', text: '#56645a', halo: '#eef1e7', building: '#f4efe6' },
  sombre: { bg: '#141a22', water: '#1b3550', green: '#18291f', road: '#2a3240', roadCase: '#1d232d', text: '#9fb0c2', halo: '#141a22', building: '#2a3342' },
}
const OFM = 'https://tiles.openfreemap.org'
const SAT: any = {
  version: 8, glyphs: `${OFM}/fonts/{fontstack}/{range}.pbf`,
  sources: {
    sat: { type: 'raster', tileSize: 256, maxzoom: 19, tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], attribution: 'Imagerie © Esri, Maxar' },
    openmaptiles: { type: 'vector', url: `${OFM}/planet`, attribution: '© OpenMapTiles © OpenStreetMap' },
  },
  layers: [
    { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-saturation': 0.15, 'raster-contrast': 0.06 } },
    { id: 'sat-roads', type: 'symbol', source: 'openmaptiles', 'source-layer': 'transportation_name', minzoom: 14,
      layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12 },
      paint: { 'text-color': '#fff', 'text-halo-color': 'rgba(0,0,0,.65)', 'text-halo-width': 1.4 } },
    { id: 'sat-places', type: 'symbol', source: 'openmaptiles', 'source-layer': 'place', filter: ['in', ['get', 'class'], ['literal', ['city', 'town', 'village', 'suburb', 'quarter', 'neighbourhood']]],
      layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': ['match', ['get', 'class'], 'city', 18, 13], 'text-transform': 'uppercase', 'text-letter-spacing': 0.08 },
      paint: { 'text-color': '#fff', 'text-halo-color': 'rgba(0,0,0,.6)', 'text-halo-width': 1.6 } },
  ],
}
const STYLES: Record<MapStyle, any> = { doux: `${OFM}/styles/positron`, couleur: `${OFM}/styles/liberty`, satellite: SAT }
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
const debounce = <A extends unknown[]>(f: (...a: A) => void, ms: number) => { let t: number; return (...a: A) => { clearTimeout(t); t = window.setTimeout(() => f(...a), ms) } }
const throttle = (f: () => void, ms: number) => { let last = 0, t: number; return () => { const n = Date.now(); clearTimeout(t); if (n - last > ms) { last = n; f() } else t = window.setTimeout(() => { last = Date.now(); f() }, ms) } }

export let map: maplibregl.Map
let tinted = false
/** Le style est chargé et nos calques ajoutés (isStyleLoaded() attend aussi les tuiles : trop tard pour le thème). */
let styleReady = false

/* ================= Le verre voit la carte, rafraîchi à l'arrêt =================
   Le verre Liquid Glass repeint la page derrière lui (canvas de la carte compris : preserveDrawingBuffer).
   Il reprend une image quand on le lui dit : on le prévient une fois la carte immobile.
   « idle » arrive aussi en plein geste (le doigt marque une pause, une tuile finit de charger) : relire la carte
   à ce moment-là, pour chaque verre, faisait saccader le glissé. On attend donc que la carte ne bouge plus du tout. */
let glassT = 0
/* Un doigt posé n'importe où sur la page allume le reflet du verre et le fait suivre : chaque verre visible se
   redessinait alors à chaque mouvement du doigt, pendant tout le glissé de la carte ou le défilement de la liste.
   Un appui sur la carte ou dans le contenu du panneau (hors verre) est « passé » au kit (HANDED_ON, son export
   prévu pour ça) : il ne l'éclaire pas. Écouteur posé avant ceux du kit (au chargement du module). */
addEventListener('pointerdown', e => {
  const t = e.target as Element | null
  if (t?.closest?.('#map, #sheet .views') && !t.closest('[data-glass-host]')) HANDED_ON.add(e)
}, { capture: true, passive: true })
const refreshGlass = () => {
  clearTimeout(glassT)
  glassT = window.setTimeout(() => {
    if (map.isMoving()) return // le prochain « idle » s'en chargera
    document.querySelectorAll('[data-glass-host]').forEach(el => el.dispatchEvent(new Event('glass-measure')))
  }, 150)
}

/* ================= Panneau mobile ================= */
export function openSheet(view: View | null, state: Sheet = 'half') {
  // fiche ouverte depuis un autre onglet : le bouton retour y ramènera
  if (view === 'detail') { if (S.sheet === 'closed') backView = null; else if (S.view !== 'detail') backView = S.view }
  else if (view) backView = null
  if (view) S.view = view
  S.sheet = mobileMQ.matches ? state : 'closed'
  emit()
  syncHistory()
  setTimeout(() => map?.easeTo({ padding: mapPadding(), duration: 300 }), 10)
}
export const closeSheet = () => openSheet(null, 'closed')
export function mapPadding() {
  if (!mobileMQ.matches || S.sheet === 'closed') return { top: 0, bottom: 0, left: 0, right: 0 }
  const el = document.getElementById('sheet')
  // paysage : le panneau est une colonne à gauche
  if (landMQ.matches) return { top: 60, bottom: 0, left: (el?.offsetWidth || 300) + 16, right: 0 }
  return { top: 60, bottom: (el?.offsetHeight || 300) + 40, left: 0, right: 0 }
}

/* ===== Bouton retour (Android, geste retour) : il referme le panneau au lieu de quitter le site =====
   Une entrée d'historique tant que le panneau est ouvert ; la fiche ouverte depuis la liste revient à la liste. */
let histOpen = false, ignorePop = 0, backView: View | null = null
function syncHistory() {
  if (ignorePop) return // un retour est en cours : on reprend quand il est arrivé (sinon il défait la nouvelle entrée)
  const open = mobileMQ.matches && S.sheet !== 'closed'
  if (open && !histOpen) { history.pushState({ amSheet: 1 }, ''); histOpen = true }
  else if (!open && histOpen) { histOpen = false; ignorePop++; history.back() }
}
addEventListener('popstate', () => {
  if (ignorePop) { ignorePop--; syncHistory(); return }
  if (!histOpen) return
  histOpen = false
  if (S.sheet !== 'closed' && S.view === 'detail' && backView) { const v = backView; backView = null; openSheet(v, S.sheet) }
  else closeSheet()
})

/* ================= Actions ================= */
export function select(id: string, fly: boolean) {
  const p = S.byId.get(id); if (!p) return
  S.selId = id
  if (mobileMQ.matches) openSheet('detail', 'half'); else emit()
  updateSelectedMarker(); setPinFilter(); drawRoute()
  if (fly) map.flyTo({ center: [p.lon, p.lat], zoom: 17.4, pitch: S.is3D ? 62 : 0, bearing: map.getBearing() - 20, speed: 1.1, curve: 1.5, essential: true, padding: mapPadding() })
  map.once('idle', highlightBuilding); map.triggerRepaint()
}
export function luck() {
  if (!S.cur.length) { toast.warning('Aucun lieu avec ces filtres'); return }
  let pool = (S.radius ? S.cur : S.cur.slice(0, 40)).filter(p => !S.lucky.includes(p.id))
  if (!pool.length) { S.lucky = []; pool = S.cur.slice(0, 40) }
  const p = pool[Math.floor(Math.random() * pool.length)]
  S.lucky = [p.id, ...S.lucky].slice(0, 8)
  select(p.id, true)
  toast('🎲 ' + p.name, { id: 'luck', description: `${CATS[p.cat].label} · ${p.st.label}`, action: { label: 'Autre', onAction: luck } })
}
export function flyToRadius() {
  if (S.radius) map.flyTo({ center: S.ref.pos, zoom: S.radius <= 500 ? 16 : S.radius <= 1000 ? 15 : S.radius <= 2000 ? 14 : 13.4, essential: true, padding: mapPadding() })
}
export function setStyle(s: MapStyle) {
  if (s === S.mapStyle) return
  S.mapStyle = s; tinted = false; savePrefs(); resetClusters(); emit()
  styleReady = false; map.setStyle(STYLES[s], { diff: false })
}
export function toggle3D(on = !S.is3D) {
  S.is3D = on; savePrefs(); set3D(); emit()
  map.easeTo({ pitch: on ? 58 : 0, bearing: on ? -25 : 0 }); highlightBuilding()
}
export function setDark(on = !S.dark) { S.dark = on; savePrefs(); applyTheme(); emit() }
export function startPick() {
  S.picking = true; map.getCanvas().style.cursor = 'crosshair'
  if (mobileMQ.matches) closeSheet()
  toast.info('Touche la carte', { id: 'pick', description: 'pour placer ton repère', duration: 6000,
    action: { label: 'Annuler', onAction: () => { S.picking = false; map.getCanvas().style.cursor = '' } } })
}
export function locate() {
  if (!navigator.geolocation) { toast.error('Géolocalisation indisponible'); return }
  const id = toast.loading('Localisation…')
  navigator.geolocation.getCurrentPosition(
    g => { const pos: [number, number] = [g.coords.longitude, g.coords.latitude]; setRef(pos, 'ma position'); map.flyTo({ center: pos, zoom: 16, essential: true, padding: mapPadding() }); toast.update(id, { type: 'success', title: 'Position trouvée', duration: 2500 }) },
    () => toast.update(id, { type: 'error', title: 'Position refusée ou indisponible', duration: 4000 }), { enableHighAccuracy: true, timeout: 10000 })
}
export const resetNorth = () => map.easeTo({ bearing: 0, pitch: S.is3D ? map.getPitch() : 0, duration: 500 })

/* ================= Carte ================= */
export function initMap(container: HTMLElement) {
  if (map) return // StrictMode monte deux fois en dev
  map = new maplibregl.Map({
    container, style: STYLES[S.mapStyle], center: CARNOT, zoom: 12.4, pitch: 0, bearing: 0, maxPitch: 78,
    fadeDuration: 250, attributionControl: { compact: true }, renderWorldCopies: false,
    preserveDrawingBuffer: true, // le verre doit pouvoir relire le canvas de la carte
    // un iPhone affiche 3 pixels par point : la carte 3D en dessinerait 2,25 fois plus qu'à 2, sans différence visible
    pixelRatio: Math.min(devicePixelRatio || 1, 2),
  } as any)
  map.on('style.load', onStyle)
  // le style « Couleur » (OpenFreeMap Liberty) appelle des icônes que son sprite n'a pas (bureau, piscine…) :
  // une image vide évite un avertissement par icône et par tuile. Jamais pour nos épingles (« pin-… »).
  map.on('styleimagemissing', e => { if (!e.id.startsWith('pin-') && !map.hasImage(e.id)) map.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) }) })
  map.on('click', 'pins', e => { if (!S.picking && Date.now() - lpAt > 800) select(e.features![0].properties.id, false) })
  map.on('mouseenter', 'pins', () => { map.getCanvas().style.cursor = 'pointer' })
  map.on('mouseleave', 'pins', () => { map.getCanvas().style.cursor = '' })
  map.on('move', throttle(updateClusters, 140))
  map.on('moveend', scheduleOverlays)
  map.on('sourcedata', e => { if ((e as any).sourceId === 'places' && (e as any).isSourceLoaded) scheduleOverlays() })
  map.on('movestart', () => { if (map.getZoom() < 16) for (const [id, m] of labels) { m.remove(); labels.delete(id) } })
  map.on('idle', refreshGlass)
  map.on('movestart', () => clearTimeout(glassT))
  map.on('rotate', () => { S.bearing = map.getBearing(); emitBearing() })
  map.on('click', e => {
    if (!S.picking) return
    S.picking = false; map.getCanvas().style.cursor = ''
    // un nouveau message : celui « Touche la carte » (même id) garderait sa description et son bouton Annuler
    setRef([e.lngLat.lng, e.lngLat.lat], 'ton repère'); toast.dismiss('pick'); toast.success('Repère placé', { description: 'Les distances partent de là' })
  })
  map.on('contextmenu', e => longPress(e.lngLat))
  // Safari iOS n'envoie pas « contextmenu » sur un appui long : on le détecte nous-mêmes (un doigt, immobile 550 ms)
  let lpT = 0, p0: maplibregl.Point | null = null
  const stop = () => { clearTimeout(lpT); p0 = null }
  map.on('touchstart', e => {
    stop()
    if (e.originalEvent.touches.length !== 1 || S.picking) return
    p0 = e.point; const ll = e.lngLat
    lpT = window.setTimeout(() => { p0 = null; longPress(ll) }, 550)
  })
  map.on('touchmove', e => { if (p0 && (e.originalEvent.touches.length !== 1 || e.point.dist(p0) > 10)) stop() })
  map.on('touchend', stop); map.on('touchcancel', stop)
  map.on('movestart', stop)
  refMarker.addTo(map)
  onData(() => { pushData(); drawRadius(); if (S.selId && S.byId.has(S.selId)) updateSelectedMarker() })
  whenFirstData(intro)
  mobileMQ.addEventListener('change', () => { S.sheet = 'closed'; emit(); syncHistory(); setTimeout(() => map.resize(), 50) })
  landMQ.addEventListener('change', () => setTimeout(() => { map.resize(); map.easeTo({ padding: mapPadding(), duration: 0 }) }, 50))
}
/** Appui long (ou clic droit) : place le repère. Android envoie aussi « contextmenu » : un seul repère par geste. */
let lpAt = 0
function longPress(ll: maplibregl.LngLat) {
  if (Date.now() - lpAt < 1500) return
  lpAt = Date.now(); navigator.vibrate?.(15)
  setRef([ll.lng, ll.lat], 'ton repère'); toast.success('Repère placé', { description: 'appui long sur la carte' })
}
// boussole : la rotation va vite, on ne passe pas par emit() (tout React) mais par un petit abonnement
const bearingSubs = new Set<(b: number) => void>()
const emitBearing = () => bearingSubs.forEach(f => f(S.bearing))
export const onBearing = (f: (b: number) => void) => { bearingSubs.add(f); return () => { bearingSubs.delete(f) } }

function intro() {
  const o = { center: CARNOT, zoom: 15.6, pitch: S.is3D ? 58 : 0, bearing: S.is3D ? -28 : 0 }
  if (reduce) map.jumpTo(o); else map.flyTo({ ...o, duration: 3200, curve: 1.3, essential: true })
}

// --- Icônes des épingles (dessinées une fois en canvas, rendues en WebGL) ---
const ICON_W = 46, ICON_H = 60, PR = 2
const DOT: Record<string, string> = { o: '#22c55e', s: '#f59e0b', n: '#2f7cf6' }
const EMOJI = '"Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji"'
let iconCache: Record<string, ImageData> | null = null
// La police d'emojis (Android, ordinateur) peut arriver après la carte : on ne l'attend que 800 ms,
// puis on redessine les épingles quand elle est là (sinon elles restaient vides toute la session).
const emojiFont = (document.fonts?.load(`20px "Noto Color Emoji"`, Object.values(CATS).map(c => c.em).join('')) ?? Promise.resolve()).then(() => { fontReady = true }, () => { fontReady = true })
let fontReady = false, redrawQueued = false
async function buildIcons() {
  if (iconCache) return iconCache
  await Promise.race([emojiFont, new Promise(r => setTimeout(r, 800))])
  if (!fontReady && !redrawQueued) {
    redrawQueued = true
    emojiFont.then(async () => {
      iconCache = null
      const fresh = await buildIcons()
      for (const [name, img] of Object.entries(fresh)) if (map?.hasImage(name)) map.updateImage(name, img)
    })
  }
  const cache: Record<string, ImageData> = {}
  const cv = document.createElement('canvas'); cv.width = ICON_W * PR; cv.height = ICON_H * PR
  const ctx = cv.getContext('2d', { willReadFrequently: true })!
  for (const [k, c] of Object.entries(CATS)) for (const s of ['o', 's', 'n', 'c', 'u']) {
    ctx.setTransform(PR, 0, 0, PR, 0, 0); ctx.clearRect(0, 0, ICON_W, ICON_H)
    const closed = s === 'c' || s === 'n', cx = ICON_W / 2, cy = 21
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(cx, ICON_H - 3, 7, 2.5, 0, 0, 7); ctx.fill()
    const g = ctx.createLinearGradient(0, 38, 0, ICON_H - 4); g.addColorStop(0, closed ? '#9ca3af' : c.color); g.addColorStop(1, 'rgba(255,255,255,.9)')
    ctx.fillStyle = g; ctx.fillRect(cx - 1.5, 37, 3, ICON_H - 41)
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 3
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, cy, 18, 0, 7); ctx.fill(); ctx.restore()
    ctx.lineWidth = 3; ctx.strokeStyle = closed ? '#a3a3a3' : c.color; ctx.beginPath(); ctx.arc(cx, cy, 17, 0, 7); ctx.stroke()
    ctx.globalAlpha = closed ? 0.45 : 1
    ctx.font = `20px ${EMOJI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText(c.em, cx, cy + 1.5); ctx.globalAlpha = 1
    if (DOT[s]) { ctx.fillStyle = DOT[s]; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx + 13, cy - 13, 5.5, 0, 7); ctx.fill(); ctx.stroke() }
    cache[`pin-${k}-${s}`] = ctx.getImageData(0, 0, cv.width, cv.height)
  }
  return (iconCache = cache)
}

// --- Thème / ciel / 3D ---
function applySky() {
  try {
    (map as any).setSky(S.dark
      ? { 'sky-color': '#0b1526', 'horizon-color': '#1d2c44', 'fog-color': '#141a22', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.25, 'atmosphere-blend': 0.6 }
      : { 'sky-color': '#8cc8ff', 'horizon-color': '#eef3f7', 'fog-color': '#eef1e7', 'sky-horizon-blend': 0.55, 'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.2, 'atmosphere-blend': 0.65 })
  } catch { /* */ }
}
const OWN = /^(b-|b3d|bsel|radius|route|heat|pins|sat)/
export function applyTheme() {
  document.documentElement.classList.toggle('dark', S.dark)
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', S.dark ? '#0c0c0e' : '#ecebe7')
  if (!map || !styleReady) return
  applySky()
  if (S.mapStyle === 'satellite') { try { map.setPaintProperty('sat', 'raster-brightness-max', S.dark ? 0.55 : 1) } catch { /* */ } return }
  if (S.mapStyle === 'couleur' && !S.dark) { if (tinted) { tinted = false; styleReady = false; map.setStyle(STYLES.couleur, { diff: false }) } return }
  const P = S.dark ? PALETTES.sombre : PALETTES.clair
  tinted = true
  for (const l of map.getStyle().layers as any[]) {
    const id = l.id, set = (k: string, v: unknown) => { try { map.setPaintProperty(id, k, v) } catch { /* */ } }
    if (OWN.test(id)) continue
    if (l.type === 'background') set('background-color', P.bg)
    else if (l.type === 'fill') set('fill-color', /water/.test(id) ? P.water : /park|wood|grass|landcover|landuse/.test(id) ? P.green : /building/.test(id) ? P.building : P.bg)
    else if (l.type === 'line') {
      if (/water|river|stream/.test(id)) set('line-color', P.water)
      else if (/casing/.test(id)) set('line-color', P.roadCase)
      else if (/road|highway|street|path|bridge|tunnel/.test(id)) set('line-color', P.road)
    } else if (l.type === 'symbol' && l.layout?.['text-field']) { set('text-color', P.text); set('text-halo-color', P.halo) }
  }
  if (map.getLayer('b3d')) map.setPaintProperty('b3d', 'fill-extrusion-color', P.building)
}
function set3D() { if (map.getLayer('b3d')) map.setLayoutProperty('b3d', 'visibility', S.is3D ? 'visible' : 'none') }

// --- Calques de l'appli (ajoutés à chaque changement de style) ---
async function onStyle() {
  const icons = await buildIcons()
  for (const [name, img] of Object.entries(icons)) if (!map.hasImage(name)) map.addImage(name, img, { pixelRatio: PR })
  const layers = map.getStyle().layers as any[], firstSym = layers.find(l => l.type === 'symbol' && !OWN.test(l.id))?.id
  if (map.getSource('openmaptiles')) {
    layers.filter(l => l.type === 'fill-extrusion').forEach(l => map.setLayoutProperty(l.id, 'visibility', 'none'))
    map.addLayer({ id: 'b-hit', type: 'fill', source: 'openmaptiles', 'source-layer': 'building', minzoom: 14, paint: { 'fill-opacity': 0.01, 'fill-color': '#000' } }, firstSym)
    if (S.mapStyle !== 'satellite')
      map.addLayer({ id: 'b3d', type: 'fill-extrusion', source: 'openmaptiles', 'source-layer': 'building', minzoom: 13,
        paint: { 'fill-extrusion-color': S.mapStyle === 'couleur' ? '#e3d9cb' : PALETTES.clair.building,
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': 0.92, 'fill-extrusion-vertical-gradient': true } }, firstSym)
  }
  const empty: any = { type: 'FeatureCollection', features: [] }
  map.addSource('bsel', { type: 'geojson', data: empty })
  map.addLayer({ id: 'bsel', type: 'fill-extrusion', source: 'bsel', paint: { 'fill-extrusion-color': ['get', 'c'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': ['get', 'b'], 'fill-extrusion-opacity': 0.88 } })
  map.addSource('radius', { type: 'geojson', data: empty })
  map.addLayer({ id: 'radius-fill', type: 'fill', source: 'radius', paint: { 'fill-color': '#2f7cf6', 'fill-opacity': 0.07 } })
  map.addLayer({ id: 'radius-line', type: 'line', source: 'radius', paint: { 'line-color': '#2f7cf6', 'line-width': 2, 'line-dasharray': [2, 2] } })
  map.addSource('route', { type: 'geojson', data: empty })
  map.addLayer({ id: 'route-glow', type: 'line', source: 'route', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#2f7cf6', 'line-width': 12, 'line-opacity': 0.2, 'line-blur': 4 } })
  map.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#2f7cf6', 'line-width': 3.5, 'line-dasharray': [1, 2] } })
  map.addSource('heat', { type: 'geojson', data: empty })
  map.addLayer({ id: 'heat', type: 'heatmap', source: 'heat', maxzoom: 15,
    paint: { 'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 10, 12, 14, 30], 'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 10, 0.7, 14, 1.4],
      'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(255,255,255,0)', 0.2, 'rgba(253,230,138,.55)', 0.45, 'rgba(251,146,60,.7)', 0.7, 'rgba(239,68,68,.8)', 1, 'rgba(159,18,57,.9)'],
      'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0.85, 13.5, 0.45, 14.8, 0] } })
  const props: any = {}; for (const k of Object.keys(CATS)) props[k] = ['+', ['case', ['==', ['get', 'cat'], k], 1, 0]]
  map.addSource('places', { type: 'geojson', data: empty, cluster: true, clusterRadius: 58, clusterMaxZoom: 15, clusterProperties: props })
  map.addLayer({ id: 'pins', type: 'symbol', source: 'places', filter: ['!', ['has', 'point_count']],
    layout: { 'icon-image': ['get', 'icon'], 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-ignore-placement': true,
      'icon-size': ['interpolate', ['linear'], ['zoom'], 13, 0.62, 15.5, 0.82, 17.5, 1], 'symbol-sort-key': ['get', 'w'], 'symbol-z-order': 'source' } })
  try { (map as any).setLight({ anchor: 'map', position: [1.3, 210, 35], intensity: 0.38, color: '#ffffff' }) } catch { /* */ }
  styleReady = true; applyTheme(); set3D()
  pushData(); drawRadius(); drawRoute(); setPinFilter()
}

function pushData() {
  const src = map?.getSource('places') as maplibregl.GeoJSONSource | undefined; if (!src) return
  const feats: any[] = S.cur.map(p => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
    properties: { id: p.id, cat: p.cat, icon: `pin-${p.cat}-${p.st.s}`, w: ST_ORDER[p.st.s] } }))
  src.setData({ type: 'FeatureCollection', features: feats })
  ;(map.getSource('heat') as maplibregl.GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: feats })
  for (const m of labels.values()) m.remove(); labels.clear()
  setPinFilter(); resetClusters(); updateNearMarker()
}
// les épingles sélectionnée / plus proche sont dessinées en HTML (plus grandes) : on les masque en WebGL
function setPinFilter() {
  if (!map.getLayer('pins')) return
  map.setFilter('pins', ['all', ['!', ['has', 'point_count']], ['!', ['in', ['get', 'id'], ['literal', [S.selId, S.nearId].filter(Boolean)]]]] as any)
  scheduleOverlays()
}

// --- Rayon / trajet / bâtiment ---
function circle(c: number[], r: number) {
  const pts = [], k = r / 6371e3, lat = c[1] * Math.PI / 180
  for (let i = 0; i <= 64; i++) { const a = i / 64 * 2 * Math.PI; pts.push([c[0] + k * Math.cos(a) * 180 / Math.PI / Math.cos(lat), c[1] + k * Math.sin(a) * 180 / Math.PI]) }
  return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [pts] }, properties: {} }
}
export function drawRadius() { (map?.getSource('radius') as any)?.setData({ type: 'FeatureCollection', features: S.radius ? [circle(S.ref.pos, S.radius)] : [] }) }
const walkEl = document.createElement('div'); walkEl.innerHTML = '<div class="walk"></div>'
const walkMarker = new maplibregl.Marker({ element: walkEl })
function drawRoute() {
  const s = map.getSource('route') as any, p = S.byId.get(S.selId!); if (!s) return
  if (!p) { s.setData({ type: 'FeatureCollection', features: [] }); walkMarker.remove(); return }
  const a = S.ref.pos, b = [p.lon, p.lat], d = dist(a, b)
  const mid = [(a[0] + b[0]) / 2 - (b[1] - a[1]) * 0.18, (a[1] + b[1]) / 2 + (b[0] - a[0]) * 0.18], pts: number[][] = []
  for (let i = 0; i <= 40; i++) { const t = i / 40, u = 1 - t; pts.push([u * u * a[0] + 2 * u * t * mid[0] + t * t * b[0], u * u * a[1] + 2 * u * t * mid[1] + t * t * b[1]]) }
  s.setData({ type: 'Feature', geometry: { type: 'LineString', coordinates: pts }, properties: {} })
  ;(walkEl.firstChild as HTMLElement).textContent = `🚶 ${walkMin(d)} · ${fmtD(d)}`
  walkMarker.setLngLat(pts[20] as [number, number]).addTo(map)
}
function highlightBuilding() {
  const src = map.getSource('bsel') as any, p = S.byId.get(S.selId!); if (!src) return
  src.setData({ type: 'FeatureCollection', features: [] })
  if (!p || !map.getLayer('b-hit')) return
  const pt = map.project([p.lon, p.lat])
  // le bâtiment qui contient vraiment le point (et non tout ce qui touche la zone) : le plus petit
  const fs = map.queryRenderedFeatures(pt, { layers: ['b-hit'] })
  const f = fs.sort((x: any, y: any) => area(x.geometry) - area(y.geometry))[0]
  if (!f || area(f.geometry) > 2e-6) return
  const h = f.properties.render_height || 10
  src.setData({ type: 'Feature', geometry: f.geometry, properties: { c: CATS[p.cat].color, h: S.is3D ? h + 0.5 : 0.5, b: S.is3D ? (f.properties.render_min_height || 0) : 0 } })
}
// aire approchée en degrés² (pour écarter les grands ensembles et les morceaux de tuile)
function area(g: any) {
  const rings = g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map((p: any) => p[0]) : []
  let s = 0
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1])
  return Math.abs(s / 2)
}

// --- Overlays HTML : groupes, sélection, plus proche, étiquettes ---
const pinHTML = (p: Place) => `<div class="disk" data-s="${p.st.s}">${CATS[p.cat].em}</div><div class="stem"></div><div class="dot"></div>`
const labHTML = (p: Place) => `<b>${esc(p.name)}</b><small><i data-s="${p.st.s}"></i>${esc(p.st.label.split(' · ')[0])} · ${fmtD(p.d)}</small>`
function makeMk() {
  const root = document.createElement('div'), el = document.createElement('div')
  root.appendChild(el); el.className = 'mk'
  root.addEventListener('click', e => { e.stopPropagation(); const i = el.dataset.id; if (!S.picking && i) select(i, false) })
  return { root, el, marker: new maplibregl.Marker({ element: root, anchor: 'bottom' }) }
}
const selMk = makeMk(), nearMk = makeMk()
// au-dessus des groupes et des épingles HTML (ajoutés après eux dans le DOM) : sélection > repère > plus proche
selMk.root.style.zIndex = '4'; nearMk.root.style.zIndex = '2'
function updateSelectedMarker() {
  const p = S.byId.get(S.selId!)
  if (!p) { selMk.marker.remove(); return }
  selMk.el.className = 'mk big'; selMk.el.dataset.id = p.id; selMk.el.style.setProperty('--c', CATS[p.cat].color)
  selMk.el.innerHTML = pinHTML(p) + `<div class="lab">${labHTML(p)}</div>`
  selMk.marker.setLngLat([p.lon, p.lat]).addTo(map)
  if (S.nearId === S.selId) nearMk.marker.remove(); else updateNearMarker()
}
function updateNearMarker() {
  const p = S.byId.get(S.nearId!)
  if (!p || p.id === S.selId || !S.cur.length) { nearMk.marker.remove(); return }
  nearMk.el.className = 'mk'; nearMk.el.dataset.id = p.id; nearMk.el.style.setProperty('--c', CATS[p.cat].color)
  nearMk.el.innerHTML = `<span class="near">Le + proche</span>` + pinHTML(p) + `<div class="lab">${labHTML(p)}</div>`
  nearMk.marker.setLngLat([p.lon, p.lat]).addTo(map)
}
let clusters = new Map<number, maplibregl.Marker>()
function resetClusters() { for (const m of clusters.values()) m.remove(); clusters = new Map() }
function updateClusters() {
  if (!map.getSource('places') || !map.isSourceLoaded('places')) return
  const next = new Map<number, maplibregl.Marker>()
  for (const f of map.querySourceFeatures('places', { filter: ['has', 'point_count'] as any })) {
    const pr: any = f.properties, key = pr.cluster_id
    if (next.has(key)) continue
    let m = clusters.get(key)
    if (!m) {
      const top = Object.keys(CATS).map(k => [k, pr[k] || 0] as [string, number]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 3)
      const root = document.createElement('div')
      root.innerHTML = `<div class="cl"><div class="em">${top.map(([k]) => `<span style="border-color:${CATS[k].color}">${CATS[k].em}</span>`).join('')}</div><b>${pr.point_count}</b></div>`
      const coords = (f.geometry as any).coordinates
      root.addEventListener('click', async e => {
        e.stopPropagation()
        const z = await (map.getSource('places') as any).getClusterExpansionZoom(key)
        map.easeTo({ center: coords, zoom: z + 0.4, duration: 650 })
      })
      m = new maplibregl.Marker({ element: root }).setLngLat(coords)
    }
    next.set(key, m)
    if (!clusters.has(key)) m.addTo(map)
  }
  for (const [k, m] of clusters) if (!next.has(k)) m.remove()
  clusters = next
}
const labels = new Map<string, maplibregl.Marker>()
function updateLabels() {
  const want = new Map<string, Place>()
  if (map.getZoom() >= 16 && map.getLayer('pins')) {
    const seen = new Set<string>(), items: Place[] = []
    for (const f of map.queryRenderedFeatures({ layers: ['pins'] })) {
      const id = f.properties.id; if (seen.has(id)) continue; seen.add(id)
      const p = S.byId.get(id); if (p) items.push(p)
    }
    items.sort((a, b) => ST_ORDER[b.st.s] - ST_ORDER[a.st.s] || a.d - b.d)
    const boxes: number[][] = []
    { const me = map.project(S.ref.pos); boxes.push([me.x - 60, me.y - 64, me.x + 60, me.y + 8]) } // l'étiquette « bd Carnot » / « Toi »
    for (const id of [S.selId, S.nearId]) { const p = S.byId.get(id!); if (p) { const pt = map.project([p.lon, p.lat]); boxes.push([pt.x - 30, pt.y - 90, pt.x + 240, pt.y]) } }
    for (const p of items) {
      if (want.size >= 24) break
      const pt = map.project([p.lon, p.lat]), w = Math.min(230, 46 + p.name.length * 7.2)
      const box = [pt.x - 20, pt.y - 62, pt.x + 18 + w, pt.y - 20]
      if (boxes.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue
      boxes.push(box); want.set(p.id, p)
    }
  }
  for (const [id, m] of labels) if (!want.has(id)) { m.remove(); labels.delete(id) }
  for (const [id, p] of want) {
    if (labels.has(id)) continue
    const el = document.createElement('div')
    el.className = 'lab'; el.innerHTML = labHTML(p)
    el.addEventListener('click', e => { e.stopPropagation(); select(id, false) })
    labels.set(id, new maplibregl.Marker({ element: el, anchor: 'left', offset: [16, -34] }).setLngLat([p.lon, p.lat]).addTo(map))
  }
}
const scheduleOverlays = debounce(() => { updateClusters(); updateLabels() }, 60)

// --- Toi / repère ---
const meEl = document.createElement('div')
meEl.style.zIndex = '3'
meEl.innerHTML = '<div class="me"><span>bd Carnot</span><i></i></div>'
const refMarker = new maplibregl.Marker({ element: meEl, anchor: 'bottom' }).setLngLat(CARNOT)
export function setRef(pos: [number, number], label: string) {
  S.ref = { pos, label }; refMarker.setLngLat(pos)
  ;(meEl.querySelector('span') as HTMLElement).textContent = label === 'ma position' ? 'Toi' : label
  recompute(); drawRoute()
  if (S.selId) select(S.selId, false)
}
