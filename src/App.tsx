import { useEffect, useRef, useSyncExternalStore, type PointerEvent as RPE } from 'react'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassButtonGroupSeparator, GlassTabs } from '@/components/liquid-glass'
import { GlassMenu, GlassMenuCheckboxItem, GlassMenuContent, GlassMenuGroup, GlassMenuItem, GlassMenuLabel, GlassMenuRadioGroup, GlassMenuRadioItem, GlassMenuSeparator, GlassMenuTrigger } from '@/components/liquid-glass/glass-menu'
import { MapGlassButton } from './ui/MapGlass'
import { GlassToaster } from '@/components/liquid-glass/glass-toast'
import { CATS, CAT_KEYS, S, landMQ, mobileMQ, update, useStore, type MapStyle, type View } from './store'
import { closeSheet, initMap, locate, luck, onBearing, openSheet, resetNorth, setDark, setStyle, startPick, toggle3D } from './map'
import { DetailPanel, FiltersPanel, ListPanel, LuckButton, QUIET, SettingsPanel, STYLE_OPTIONS } from './ui/panels'
import { Coach, startCoach } from './ui/Coach'
import { IcClose, IcCompass, IcCube, IcDice, IcExplore, IcFilter, IcHelp, IcLayers, IcList, IcLocate, IcMoon, IcPin } from './ui/icons'

const useMobile = () => useSyncExternalStore(f => { mobileMQ.addEventListener('change', f); return () => mobileMQ.removeEventListener('change', f) }, () => mobileMQ.matches)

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
  const { mapStyle } = useStore()
  useEffect(() => { initMap(el.current!) }, [])
  return (
    // data-map : le verre posé sur la carte passe en sombre sur la photo satellite (index.css, .mglass)
    <section id="mapCard" className="card" data-map={mapStyle}>
      <div id="map" ref={el} aria-label="Carte des restaurants" />
      <div className="topbar">
        <CatChips />
        <MapMenu />
      </div>
      <div className="fabs">
        <MapButtons />
        {mobile && <MapGlassButton id="luck" tint="#e11d48" aria-label="Je sais pas quoi manger" className="w-12 !px-0" onClick={luck}><IcDice /></MapGlassButton>}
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
    // un seul composant pour les deux états : un clic change la teinte, il ne recrée pas le bouton
    return <MapGlassButton key={k} tint={on ? '#007aff' : undefined} aria-pressed={on} onClick={() => pick(k)}>{inner}</MapGlassButton>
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
  useEffect(() => {
    // l'aiguille de l'icône penche de 45° (nord-est) : on la redresse pour qu'elle montre le nord
    const turn = (b: number) => { if (needle.current) needle.current.style.transform = `rotate(${-b - 45}deg)` }
    turn(S.bearing); return onBearing(turn)
  }, [])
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
  const views = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y0: number; h0: number } | null>(null)
  // « ouverts » ne compte que les lieux vraiment ouverts (les horaires inconnus sont comptés à part, sous la recherche)
  const title = s.view === 'list' ? (s.open ? `${s.curOpen} ${s.curOpen > 1 ? 'ouverts' : 'ouvert'} autour de toi` : `${s.cur.length} lieux autour de toi`) : TITLES[s.view]
  // le geste qui redimensionne le panneau (en-tête, ou liste déjà en haut tirée vers le bas)
  const begin = (y: number) => {
    if (landMQ.matches) return false // en paysage le panneau est une colonne de hauteur fixe
    drag.current = { y0: y, h0: sheet.current!.offsetHeight }
    sheet.current!.classList.add('dragging'); return true
  }
  const follow = (y: number) => { if (drag.current) sheet.current!.style.height = Math.max(80, drag.current.h0 + (drag.current.y0 - y)) + 'px' }
  const end = () => {
    if (!drag.current) return; drag.current = null
    const el = sheet.current!, h = el.offsetHeight, vh = innerHeight
    el.classList.remove('dragging'); el.style.height = ''
    openSheet(null, h < vh * 0.25 ? 'closed' : h > vh * 0.6 ? 'full' : 'half')
  }
  const down = (e: RPE) => {
    if ((e.target as HTMLElement).closest('button')) return
    if (begin(e.clientY)) (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  // Tirer la liste vers le bas quand elle est déjà en haut fait descendre le panneau (comme une feuille iOS).
  // Écouteurs natifs non passifs : il faut empêcher le défilement de la page pendant ce geste.
  useEffect(() => {
    const v = views.current!
    let y0 = 0, armed = false
    const ts = (e: TouchEvent) => { armed = e.touches.length === 1 && v.scrollTop <= 0 && !(e.target as HTMLElement).closest('input,[role=slider],[role=switch],[data-nodrag]'); y0 = e.touches[0].clientY }
    const tm = (e: TouchEvent) => {
      const y = e.touches[0].clientY
      if (!drag.current) {
        if (!armed || y - y0 < 8 || v.scrollTop > 0) { if (Math.abs(y - y0) > 8) armed = false; return }
        if (!begin(y0)) { armed = false; return }
      }
      e.preventDefault(); follow(y)
    }
    const te = () => { armed = false; end() }
    v.addEventListener('touchstart', ts, { passive: true })
    v.addEventListener('touchmove', tm, { passive: false })
    v.addEventListener('touchend', te); v.addEventListener('touchcancel', te)
    return () => { v.removeEventListener('touchstart', ts); v.removeEventListener('touchmove', tm); v.removeEventListener('touchend', te); v.removeEventListener('touchcancel', te) }
  }, [])
  const tab = s.sheet === 'closed' ? 'explore' : s.view === 'detail' ? null : s.view
  const tabLabel = (icon: React.ReactNode, t: string) => <span className="flex flex-col items-center gap-0.5 leading-none">{icon}<span className="text-[10px]">{t}</span></span>
  // Retoucher l'onglet déjà ouvert referme le panneau (le contrôle segmenté ne signale que les changements).
  // L'état est lu à l'appui, avant que le contrôle ne réagisse.
  const openAtPress = useRef<View | null>(null)
  const press = () => { openAtPress.current = S.sheet !== 'closed' && S.view !== 'detail' ? S.view : null }
  const retap = (e: React.MouseEvent) => {
    const label = (e.target as Element).closest('[role=radio]')?.getAttribute('aria-label')
    const v = ({ Liste: 'list', Filtres: 'filters', Carte: 'settings' } as Record<string, View>)[label || '']
    if (v && openAtPress.current === v && S.sheet !== 'closed' && S.view === v) { e.stopPropagation(); closeSheet() } // le contrôle ne doit pas le rouvrir
    openAtPress.current = null
  }
  return (
    <>
      {/* fermé : inert (ni clavier ni lecteur d'écran n'y entrent) */}
      <div id="sheet" ref={sheet} data-state={s.sheet} inert={s.sheet === 'closed'}>
        <div className="grab" onPointerDown={down} onPointerMove={e => follow(e.clientY)} onPointerUp={end} onPointerCancel={end}>
          <i />
          <b>{title}</b>
          <GlassButton size="sm" material="tinted" aria-label="Fermer" className={`w-8 !px-0 hit ${QUIET}`} onClick={closeSheet}><IcClose /></GlassButton>
        </div>
        <div className="views" ref={views}>
          {s.view === 'list' && <ListPanel />}
          {s.view === 'filters' && <FiltersPanel />}
          {s.view === 'detail' && <DetailPanel />}
          {s.view === 'settings' && <SettingsPanel />}
        </div>
      </div>
      <nav id="tabbar" aria-label="Navigation" onPointerDownCapture={press} onClickCapture={retap}>
        <GlassTabs aria-label="Navigation" size="lg" value={tab} className="w-full justify-between [&>*]:flex-1"
          onValueChange={v => v === 'explore' ? closeSheet() : openSheet(v as View, S.sheet === 'full' ? 'full' : 'half')}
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
