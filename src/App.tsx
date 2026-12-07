import { useEffect, useRef, useSyncExternalStore, type PointerEvent as RPE } from 'react'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassButtonGroupSeparator, GlassTabs } from '@/components/liquid-glass'
import { GlassMenu, GlassMenuCheckboxItem, GlassMenuContent, GlassMenuGroup, GlassMenuItem, GlassMenuLabel, GlassMenuRadioGroup, GlassMenuRadioItem, GlassMenuSeparator, GlassMenuTrigger } from '@/components/liquid-glass/glass-menu'
import { MapGlassButton } from './ui/MapGlass'
import { GlassToaster } from '@/components/liquid-glass/glass-toast'
import { CATS, CAT_KEYS, S, mobileMQ, update, useStore, type MapStyle, type View } from './store'
import { closeSheet, initMap, locate, luck, onBearing, openSheet, resetNorth, setDark, setStyle, startPick, toggle3D } from './map'
import { DetailPanel, FiltersPanel, ListPanel, LuckButton, QUIET, SettingsPanel, STYLE_OPTIONS } from './ui/panels'
import { Coach, startCoach } from './ui/Coach'
import { IcClose, IcCompass, IcCube, IcDice, IcExplore, IcFilter, IcHelp, IcLayers, IcList, IcLocate, IcMoon, IcPin } from './ui/icons'

const useMobile = () => useSyncExternalStore(f => { mobileMQ.addEventListener('change', f); return () => mobileMQ.removeEventListener('change', f) }, () => mobileMQ.matches)
const ROSE = 'bg-rose-600 text-white'

export default function App() {
  const mobile = useMobile()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key === '/' && !/INPUT|TEXTAREA/.test(t.tagName)) {
        e.preventDefault()
        if (mobileMQ.matches) openSheet('list', 'full')
        setTimeout(() => (document.querySelector('#search input') as HTMLInputElement | null)?.focus(), 60)
      }
    }
    addEventListener('keydown', onKey); return () => removeEventListener('keydown', onKey)
  }, [])
  return (
    <>
      <main id="app" data-mobile={mobile || undefined}>
        <MapCard key="map" mobile={mobile} />
        {mobile ? <MobileUI key="m" /> : <DesktopUI key="d" />}
      </main>
      <Coach />
      <GlassToaster side="top" align={mobile ? 'center' : 'end'} offset={mobile ? 72 : 16} aria-label="Notifications" title="Notifications" labels={{ less: 'Moins', clear: 'Effacer' }} />
    </>
  )
}

/* ================= Carte + contrôles posés dessus ================= */
function MapCard({ mobile }: { mobile: boolean }) {
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => { initMap(el.current!) }, [])
  return (
    <section id="mapCard" className="card">
      <div id="map" ref={el} aria-label="Carte des restaurants" />
      <div className="topbar">
        <CatChips />
        <MapMenu />
      </div>
      <div className="fabs">
        <MapButtons />
        {mobile && <GlassButton id="luck" size="lg" material="tinted" aria-label="Je sais pas quoi manger" className={`w-12 !px-0 ${ROSE}`} onClick={luck}><IcDice /></GlassButton>}
      </div>
      {!mobile && <Dock />}
    </section>
  )
}

/** Envies : un bouton de verre par catégorie (clair = disponible, teinté bleu = choisie). */
function CatChips() {
  const s = useStore()
  const all = s.cats.size === CAT_KEYS.length
  const order = CAT_KEYS.filter(k => s.counts[k] || (s.cats.has(k) && !all)).sort((x, y) => (s.counts[y] || 0) - (s.counts[x] || 0))
  const pick = (k: string) => {
    update(() => { S.cats = k === 'all' || (S.cats.size === 1 && S.cats.has(k)) ? new Set(CAT_KEYS) : new Set([k]) })
    if (mobileMQ.matches && S.sheet === 'closed' && k !== 'all') openSheet('list')
  }
  const chip = (k: string, label: string, n: number, on: boolean) => {
    const inner = <>{label}<span className="ms-1.5 rounded-full bg-black/10 px-1.5 text-xs font-bold tabular-nums dark:bg-white/15">{n}</span></>
    // choisie : verre teinté bleu (sa couleur, pas la carte) ; sinon verre clair qui suit la carte en direct
    return on
      ? <GlassButton key={k} size="lg" material="tinted" pull={false} aria-pressed className="shrink-0 bg-[#007aff] text-white" onClick={() => pick(k)}>{inner}</GlassButton>
      : <MapGlassButton key={k} pull={false} aria-pressed={false} className="shrink-0" onClick={() => pick(k)}>{inner}</MapGlassButton>
  }
  return (
    <div id="mchips" role="toolbar" aria-label="Envies" className="mchips" onScroll={e => { if (e.currentTarget.scrollTop) e.currentTarget.scrollTop = 0 }}>
      {chip('all', 'Tout', s.base.length, all)}
      {order.map(k => chip(k, `${CATS[k].em} ${CATS[k].label}`, s.counts[k] || 0, !all && s.cats.has(k)))}
    </div>
  )
}

/** Menu de la carte (GlassMenu : choix unique, cases, actions). */
function MapMenu() {
  const s = useStore()
  return (
    <GlassMenu>
      {/* déclencheur : un bouton de verre clair qui suit la carte en direct, comme les envies */}
      <GlassMenuTrigger asChild>
        <MapGlassButton aria-label="Réglages de la carte" className="w-12 !px-0"><IcLayers /></MapGlassButton>
      </GlassMenuTrigger>
      <GlassMenuContent align="end">
        <GlassMenuGroup>
          <GlassMenuLabel>Fond de carte</GlassMenuLabel>
          <GlassMenuRadioGroup value={s.mapStyle} onValueChange={v => setStyle(v as MapStyle)}>
            {STYLE_OPTIONS.map(o => <GlassMenuRadioItem key={o.value} value={o.value}>{o.label}</GlassMenuRadioItem>)}
          </GlassMenuRadioGroup>
        </GlassMenuGroup>
        <GlassMenuSeparator />
        <GlassMenuCheckboxItem value="3d" checked={s.is3D} onCheckedChange={v => toggle3D(v)}>Bâtiments en 3D</GlassMenuCheckboxItem>
        <GlassMenuCheckboxItem value="dark" checked={s.dark} onCheckedChange={v => setDark(v)}>Mode sombre</GlassMenuCheckboxItem>
        <GlassMenuSeparator />
        <GlassMenuItem onSelect={startPick}>Placer mon repère</GlassMenuItem>
        <GlassMenuItem onSelect={locate}>Me localiser</GlassMenuItem>
        <GlassMenuItem onSelect={startCoach}>Revoir le tutoriel</GlassMenuItem>
      </GlassMenuContent>
    </GlassMenu>
  )
}

/** Boussole + localisation, en verre clair qui suit la carte. */
function MapButtons() {
  const needle = useRef<HTMLSpanElement>(null)
  useEffect(() => onBearing(b => { if (needle.current) needle.current.style.transform = `rotate(${-b}deg)` }), [])
  return (
    // deux boutons de verre clair en direct, à 8 px l'un de l'autre (la règle du kit)
    <div role="toolbar" aria-label="Vue de la carte" className="flex flex-col gap-2">
      <MapGlassButton aria-label="Remettre le nord en haut" className="w-12 !px-0" onClick={resetNorth}><span ref={needle} className="flex"><IcCompass /></span></MapGlassButton>
      <MapGlassButton aria-label="Me localiser" className="w-12 !px-0" onClick={locate}><IcLocate /></MapGlassButton>
    </div>
  )
}

/** Ordinateur : la barre posée en bas de la carte. */
function Dock() {
  const s = useStore()
  return (
    <div className="dock">
      <GlassTabs aria-label="Fond de carte" value={s.mapStyle} onValueChange={setStyle} options={STYLE_OPTIONS} highlightClassName="bg-white dark:bg-neutral-600" className="bg-white/55 backdrop-blur-md dark:bg-neutral-900/55" />
      <GlassButtonGroup aria-label="Carte">
        <GlassButtonGroupItem reveal={s.is3D ? 'Passer en 2D' : 'Passer en 3D'} aria-pressed={s.is3D} onClick={() => toggle3D()}><IcCube /></GlassButtonGroupItem>
        <GlassButtonGroupItem reveal={s.dark ? 'Mode clair' : 'Mode sombre'} aria-pressed={s.dark} onClick={() => setDark()}><IcMoon /></GlassButtonGroupItem>
        <GlassButtonGroupSeparator />
        <GlassButtonGroupItem reveal="Placer mon repère" onClick={startPick}><IcPin /></GlassButtonGroupItem>
        <GlassButtonGroupItem reveal="Tutoriel" onClick={startCoach}><IcHelp /></GlassButtonGroupItem>
      </GlassButtonGroup>
    </div>
  )
}

/* ================= Ordinateur : grille bento ================= */
function DesktopUI() {
  const s = useStore()
  const near = s.nearId ? s.byId.get(s.nearId) : null
  return (
    <>
      <section className="card" id="brand">
        <h1>Angers <span>Miam</span></h1>
        <div id="status">{s.statusText}</div>
        <div className="stats">
          <div><b>{s.places.length || '–'}</b><small>adresses</small></div>
          <div><b>{s.loaded ? s.openN : '–'}</b><small>ouvertes</small></div>
          <div><b>{near ? (near.d < 1000 ? Math.round(near.d / 10) * 10 + ' m' : (near.d / 1000).toFixed(1).replace('.', ',') + ' km') : '–'}</b><small>la + proche</small></div>
        </div>
      </section>
      <section className="card" id="filters"><FiltersPanel /></section>
      <section className="card" id="listCard"><ListPanel /></section>
      <section className="card" id="detail"><DetailPanel /></section>
      <aside id="side">
        <LuckButton />
        <section className="card"><p className="lbl">Répartition</p><Bars /></section>
      </aside>
    </>
  )
}
function Bars() {
  const s = useStore()
  const order = [...CAT_KEYS].sort((x, y) => (s.counts[y] || 0) - (s.counts[x] || 0))
  const max = Math.max(1, ...order.map(k => s.counts[k] || 0))
  return (
    <div className="bars" tabIndex={0} role="region" aria-label="Répartition par catégorie">
      {order.map(k => <div className="bar" key={k}><span>{CATS[k].em} {CATS[k].label}</span><div><i style={{ width: `${(s.counts[k] || 0) / max * 100}%`, background: CATS[k].color }} /></div><em>{s.counts[k] || 0}</em></div>)}
    </div>
  )
}

/* ================= Mobile : panneau à glisser + barre d'onglets ================= */
const TITLES: Record<View, string> = { list: '', filters: 'Filtres', detail: 'Fiche du lieu', settings: 'Carte' }
function MobileUI() {
  const s = useStore()
  const sheet = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y0: number; h0: number } | null>(null)
  const title = s.view === 'list' ? `${s.cur.length} ${s.open ? 'ouverts' : 'lieux'} autour de toi` : TITLES[s.view]
  const down = (e: RPE) => {
    if ((e.target as HTMLElement).closest('button')) return
    drag.current = { y0: e.clientY, h0: sheet.current!.offsetHeight }
    sheet.current!.classList.add('dragging'); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const move = (e: RPE) => { if (drag.current) sheet.current!.style.height = Math.max(80, drag.current.h0 + (drag.current.y0 - e.clientY)) + 'px' }
  const up = () => {
    if (!drag.current) return; drag.current = null
    const el = sheet.current!, h = el.offsetHeight, vh = innerHeight
    el.classList.remove('dragging'); el.style.height = ''
    openSheet(null, h < vh * 0.25 ? 'closed' : h > vh * 0.6 ? 'full' : 'half')
  }
  const tab = s.sheet === 'closed' ? 'explore' : s.view === 'detail' ? null : s.view
  const tabLabel = (icon: React.ReactNode, t: string) => <span className="flex flex-col items-center gap-0.5 leading-none">{icon}<span className="text-[10px]">{t}</span></span>
  return (
    <>
      <div id="sheet" ref={sheet} data-state={s.sheet} aria-hidden={s.sheet === 'closed'}>
        <div className="grab" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <i />
          <b>{title}</b>
          <GlassButton size="sm" material="tinted" aria-label="Fermer" className={`w-8 !px-0 ${QUIET}`} onClick={closeSheet}><IcClose /></GlassButton>
        </div>
        <div className="views">
          {s.view === 'list' && <ListPanel />}
          {s.view === 'filters' && <FiltersPanel />}
          {s.view === 'detail' && <DetailPanel />}
          {s.view === 'settings' && <SettingsPanel />}
        </div>
      </div>
      <nav id="tabbar" aria-label="Navigation">
        <GlassTabs aria-label="Navigation" size="lg" value={tab} className="w-full justify-between [&>*]:flex-1"
          onValueChange={v => v === 'explore' ? closeSheet() : openSheet(v as View)}
          options={[
            { value: 'explore', label: tabLabel(<IcExplore />, 'Explorer'), 'aria-label': 'Explorer' },
            { value: 'list', label: tabLabel(<IcList />, 'Liste'), 'aria-label': 'Liste' },
            { value: 'filters', label: tabLabel(<IcFilter />, 'Filtres'), 'aria-label': 'Filtres' },
            { value: 'settings', label: tabLabel(<IcLayers />, 'Carte'), 'aria-label': 'Carte' },
          ]} />
      </nav>
    </>
  )
}
