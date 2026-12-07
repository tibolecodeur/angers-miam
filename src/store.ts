// État de l'appli + chargement des données. Un seul objet `S` (comme avant), lu par React
// via useStore() et par la carte (map.ts) directement. `emit()` après chaque changement.
import { useSyncExternalStore } from 'react'
import { CATS as CATS_JS, AMBIANCES as AMB_JS, ENDPOINTS, QUERY, normalizeAll, simpleParse, status, openLate, openSunday } from '../js/core.js'
import { toast } from '@/components/liquid-glass/glass-toast'

export type Cat = { label: string; em: string; color: string }
export type St = { s: 'o' | 's' | 'n' | 'c' | 'u'; label: string }
export type Place = {
  id: string; name: string; lat: number; lon: number; cat: string; cuisine?: string[]; address?: string
  phone?: string; website?: string; hours?: any; takeaway?: boolean; delivery?: boolean; terrace?: boolean
  veg?: boolean; vegan?: boolean; access?: boolean; st: St; late?: boolean; sun?: boolean; d: number
}
export const CATS: Record<string, Cat> = CATS_JS
export const AMBIANCES: Record<string, { label: string; em: string }> = AMB_JS
export const CAT_KEYS = Object.keys(CATS)
export const CARNOT: [number, number] = [-0.5468, 47.4752]
export const ST_ORDER: Record<string, number> = { o: 4, s: 3, u: 2, n: 1, c: 0 }
export type View = 'list' | 'filters' | 'detail' | 'settings'
export type Sheet = 'closed' | 'half' | 'full'
export type MapStyle = 'doux' | 'couleur' | 'satellite'

const store = {
  get(k: string) { try { return JSON.parse(localStorage.getItem(k) as string) } catch { return null } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* plein ou privé */ } },
}
export { store as storage }
// Mobile : écran étroit, ou téléphone tenu en paysage (un grand iPhone dépasse 900 px de large mais pas 500 px de haut).
// Même requête que dans index.css.
export const mobileMQ = matchMedia('(max-width:900px), (max-height:500px) and (pointer:coarse)')
/** Téléphone en paysage : le panneau se range sur le côté gauche au lieu du bas. */
export const landMQ = matchMedia('(max-height:500px) and (orientation:landscape) and (max-width:900px), (max-height:500px) and (orientation:landscape) and (pointer:coarse)')

const P0 = store.get('am.prefs') || {}
export const S = {
  places: [] as Place[], byId: new Map<string, Place>(), cur: [] as Place[], base: [] as Place[],
  counts: {} as Record<string, number>, openN: 0, curOpen: 0, curU: 0, selId: null as string | null, nearId: null as string | null,
  cats: new Set<string>((P0.cats || CAT_KEYS).filter((k: string) => CATS[k])),
  open: P0.open ?? true, hideU: !!P0.hideU, amb: new Set<string>(P0.amb || []), radius: (P0.radius || 0) as number,
  dark: !!P0.dark, is3D: P0.is3D !== false,
  mapStyle: (['doux', 'couleur', 'satellite'].includes(P0.mapStyle) ? P0.mapStyle : (mobileMQ.matches ? 'satellite' : 'doux')) as MapStyle,
  ref: { pos: CARNOT, label: 'bd Carnot' }, meta: null as any, statusText: 'Chargement des adresses…', loaded: false, failed: false,
  lucky: [] as string[], bearing: 0, view: 'list' as View, sheet: 'closed' as Sheet, picking: false, coach: false,
}

/* ---------- abonnement ---------- */
let version = 0
const subs = new Set<() => void>()
export const emit = () => { version++; subs.forEach(f => f()) }
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export function useStore() { useSyncExternalStore(subscribe, () => version); return S }
// la carte écoute les changements de données (pas l'UI)
const dataSubs = new Set<() => void>()
export const onData = (f: () => void) => { dataSubs.add(f); return () => { dataSubs.delete(f) } }

export const savePrefs = () => store.set('am.prefs', { cats: [...S.cats], open: S.open, hideU: S.hideU, amb: [...S.amb], radius: S.radius, dark: S.dark, is3D: S.is3D, mapStyle: S.mapStyle })

/* ---------- utilitaires ---------- */
export function dist(a: number[], b: number[]) {
  const R = 6371e3, r = Math.PI / 180, dLat = (b[1] - a[1]) * r, dLon = (b[0] - a[0]) * r
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}
export const fmtD = (m: number) => m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km'
export const walkMin = (m: number) => Math.max(1, Math.round(m / 75)) + ' min'

/* ---------- filtres + calculs ---------- */
function passesAmb(p: Place) {
  for (const a of S.amb) {
    if (a === 'takeaway' && !p.takeaway) return false
    if (a === 'delivery' && !p.delivery) return false
    if (a === 'terrace' && !p.terrace) return false
    if (a === 'veg' && !p.veg) return false
    if (a === 'late' && !p.late) return false
    if (a === 'sunday' && !p.sun) return false
    if (a === 'access' && !p.access) return false
  }
  return true
}
export function recompute() {
  if (!S.places.length) { emit(); return }
  const b: Place[] = []
  for (const p of S.places) {
    p.d = dist(S.ref.pos, [p.lon, p.lat])
    if (S.radius && p.d > S.radius) continue
    const s = p.st?.s || 'u'
    if (S.open && !(s === 'o' || s === 's' || (s === 'u' && !S.hideU))) continue
    if (!S.open && S.hideU && s === 'u') continue
    if (!passesAmb(p)) continue
    b.push(p)
  }
  S.base = b
  S.cur = b.filter(p => S.cats.has(p.cat)).sort((x, y) => (+(ST_ORDER[y.st.s] >= 3) - +(ST_ORDER[x.st.s] >= 3)) || x.d - y.d)
  S.curOpen = S.cur.filter(p => p.st.s === 'o' || p.st.s === 's').length
  S.curU = S.cur.filter(p => p.st.s === 'u').length
  S.nearId = S.cur.find(p => p.st.s === 'o' || p.st.s === 's')?.id || S.cur[0]?.id || null
  S.counts = Object.fromEntries(CAT_KEYS.map(k => [k, 0]))
  for (const p of b) S.counts[p.cat]++
  S.openN = S.places.filter(p => p.st.s === 'o' || p.st.s === 's').length
  dataSubs.forEach(f => f())
  emit()
}
/** Modifie l'état, enregistre les préférences et recalcule. */
export function update(f: () => void) { f(); savePrefs(); recompute() }

/* ---------- statuts d'ouverture ---------- */
function refreshStatuses(force: boolean) {
  const now = new Date()
  let changed = force
  for (const p of S.places) {
    const st = status(p, now)
    if (!p.st || p.st.s !== st.s || p.st.label !== st.label) changed = true
    p.st = st as St; p.late = openLate(p, now); p.sun = openSunday(p)
  }
  if (changed) recompute()
}
setInterval(() => { if (!document.hidden) refreshStatuses(false) }, 60_000)
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshStatuses(false) })

/* ---------- données ---------- */
// Ordre : cache local (instantané) → data/places.json (mis à jour chaque semaine par l'Action) → Overpass en direct (secours)
const DATA_URL = import.meta.env.BASE_URL + 'data/places.json'
let onFirstData: (() => void) | null = null
export const whenFirstData = (f: () => void) => { onFirstData = f; if (S.places.length) f() }

function setStatus(t: string) { S.statusText = t; emit() }
function ingest(data: any) {
  S.meta = data; S.places = data.places; S.loaded = true; S.failed = false
  S.byId = new Map(S.places.map(p => [p.id, p]))
  const d = data.generatedAt ? new Date(data.generatedAt).toLocaleDateString('fr-FR') : '?'
  S.statusText = `${data.source?.includes('direct') ? 'OSM en direct' : 'OSM'} · mis à jour le ${d}`
  refreshStatuses(true)
  if (onFirstData) { const f = onFirstData; onFirstData = null; f() }
}
/** Renvoie une promesse : les boutons « Actualiser » restent en attente jusqu'à la fin. Rejette si rien n'a pu être chargé. */
export async function loadData({ force = false, live = false } = {}) {
  const cached = store.get('am.data')
  if (cached?.places?.length && !force && !S.places.length) ingest(cached)
  if (!live) {
    try {
      const r = await fetch(DATA_URL, { cache: force ? 'reload' : 'no-cache' })
      const j = r.ok ? await r.json() : null
      if (j?.places?.length) {
        if (!cached || j.generatedAt !== cached.generatedAt || !S.places.length || force) { store.set('am.data', j); ingest(j) }
        if (force) toast.success(`${j.places.length} adresses`, { description: 'Données du ' + new Date(j.generatedAt).toLocaleDateString('fr-FR') })
        return
      }
    } catch { /* hors ligne */ }
    if (cached?.places?.length && !force) return
  }
  // Secours : Overpass en direct — tous les miroirs en parallèle, le premier qui répond gagne
  setStatus('Récupération des adresses en direct sur OpenStreetMap…')
  const errs: string[] = [], ctls = ENDPOINTS.map(() => new AbortController())
  const to = setTimeout(() => ctls.forEach((c: AbortController) => c.abort()), 45000)
  try {
    const j = await Promise.any(ENDPOINTS.map(async (ep: string, i: number) => {
      const r = await fetch(ep + '?data=' + encodeURIComponent(QUERY), { signal: ctls[i].signal })
      if (!r.ok) throw new Error(new URL(ep).host + ' : HTTP ' + r.status)
      const j = await r.json(); if (!j.elements?.length) throw new Error(new URL(ep).host + ' : vide')
      ctls.forEach((c: AbortController, k: number) => k !== i && c.abort())
      return j
    }))
    clearTimeout(to)
    const data = { generatedAt: new Date().toISOString(), source: 'Overpass (direct)', places: normalizeAll(j.elements, (raw: string) => simpleParse(raw)) }
    store.set('am.data', data); ingest(data)
    if (force || live) toast.success(data.places.length + ' adresses récupérées en direct')
    return
  } catch (e: any) { clearTimeout(to); (e.errors || [e]).forEach((x: any) => errs.push(x.name === 'AbortError' ? 'délai dépassé' : x.message)) }
  if (!S.places.length) { S.failed = true; setStatus('Échec du chargement — ' + errs.join(' · ')) }
  else toast.error('OSM injoignable', { description: 'Données actuelles conservées' })
  throw new Error(errs.join(' · '))
}
