// Contenu des panneaux : liste, filtres, fiche, réglages. Mêmes composants sur ordinateur (cartes bento)
// et sur mobile (dans le panneau à glisser). Règle du kit : les panneaux sont des éléments simples,
// le verre est pour les contrôles ; sur un panneau uni, le verre est teinté (`material="tinted"` + bg-*).
import { useMemo } from 'react'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassActionButton, GlassSlideToConfirm, GlassTabs } from '@/components/liquid-glass'
import { GlassSearch, type GlassSearchLayer } from '@/components/liquid-glass/glass-search'
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { dayIntervals, hm } from '../../js/core.js'
import { AMBIANCES, CATS, CAT_KEYS, S, dist, fmtD, loadData, mobileMQ, update, useStore, walkMin, type Place } from '../store'
import { flyToRadius, luck, openSheet, select, setDark, setStyle, startPick, toggle3D } from '../map'
import { startCoach } from './Coach'
import { IcArrow, IcCall, IcCopy, IcDice, IcGlobe, IcHelp, IcPin, IcPlace, IcRefresh, IcRoute, IcSync, IcTag, IcSparkles } from './icons'

/** Gris du verre teinté posé sur un panneau uni ; bleu iOS pour ce qui est choisi. */
export const QUIET = 'bg-neutral-200/80 text-neutral-900 dark:bg-neutral-700/80 dark:text-white'
export const BLUE = 'bg-[#007aff] text-white'
const ROSE = 'bg-rose-600 text-white'

/** Interrupteur iOS : le libellé à gauche, l'interrupteur au bord droit (règle du kit : sur les deux bords du panneau). */
const Row2 = ({ children }: { children: React.ReactNode }) => <div className="[&>div]:flex [&>div]:w-full [&>div]:justify-between">{children}</div>

/* ---------------- Recherche (GlassSearch : lieux, envies, ambiances) ---------------- */
export function SearchField({ className = '' }: { className?: string }) {
  const s = useStore()
  const layers = useMemo<GlassSearchLayer[]>(() => [
    { value: 'lieux', label: 'Lieux', icon: <IcPlace />,
      items: s.places.map(p => ({ value: p.id, label: p.name, description: [CATS[p.cat].label, p.address].filter(Boolean).join(' · '),
        keywords: [...(p.cuisine || []), p.address || ''] })) },
    { value: 'envies', label: 'Envies', icon: <IcTag />,
      items: CAT_KEYS.map(k => ({ value: k, label: `${CATS[k].em} ${CATS[k].label}`, description: 'Afficher seulement cette envie' })) },
    { value: 'ambiances', label: 'Ambiances', icon: <IcSparkles />,
      items: Object.entries(AMBIANCES).map(([k, a]) => ({ value: k, label: `${a.em} ${a.label}`, description: 'Ajouter ce filtre' })) },
  ], [s.places])
  return (
    <GlassSearch
      label="Rechercher"
      placeholder="Rechercher"
      empty="Rien ne correspond"
      className={className}
      layers={layers}
      limit={30}
      onAction={(item, layer) => {
        if (layer.value === 'lieux') select(item.value, true)
        else if (layer.value === 'envies') update(() => { S.cats = new Set([item.value]) })
        else update(() => { S.amb.add(item.value) })
      }}
    />
  )
}

/* ---------------- Liste ---------------- */
export function ListPanel({ withSearch = true }: { withSearch?: boolean }) {
  const s = useStore()
  const n = s.cur.length
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* sur mobile, la recherche prend tout le panneau : le clavier laisse alors la place aux résultats */}
      {withSearch && <div id="search" className="px-4 pt-1 pb-3" onFocusCapture={() => { if (mobileMQ.matches && S.sheet === 'half') openSheet(null, 'full') }}><SearchField className="w-full" /></div>}
      <p className="mb-1 flex flex-wrap justify-between gap-x-3 px-4 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
        <span>Autour de {s.ref.label}</span>
        <span>{n > 150 ? `150 / ${n}` : `${n} ${n > 1 ? 'lieux' : 'lieu'}`}{s.curU ? ` · ${s.curU} sans horaires` : ''}</span>
      </p>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
        {!s.loaded && !s.failed && Array.from({ length: 6 }, (_, i) => <div key={i} className="sk" />)}
        {s.failed && <p className="p-5 text-sm text-neutral-500">Impossible de charger les adresses. Réessaie avec « Actualiser ».</p>}
        {s.loaded && !n && <p className="p-5 text-sm text-neutral-500">Aucun lieu avec ces filtres.{s.open && ' Beaucoup ferment l’après-midi : désactive « Ouvert maintenant » pour tout voir.'}</p>}
        {s.cur.slice(0, 150).map(p => <Row key={p.id} p={p} />)}
      </div>
    </div>
  )
}
function Row({ p }: { p: Place }) {
  const c = CATS[p.cat], st = p.st
  return (
    <button onClick={() => select(p.id, true)} className={`it ${p.id === S.selId ? 'sel' : ''} ${st.s === 'c' || st.s === 'n' ? 'closed' : ''}`}>
      <span className="ico" style={{ '--c': c.color } as any} data-s={st.s}>{c.em}</span>
      <span><b>{p.name}</b><small><i className={`st-${st.s}`}>{st.label}</i> · {(p.cuisine || [])[0] || c.label}</small></span>
      <em>{fmtD(p.d)}</em>
    </button>
  )
}

/* ---------------- Filtres ---------------- */
const radiusLabel = (r: number) => r ? 'Moins de ' + fmtD(r) : 'Partout'
let flyT = 0
export function FiltersPanel() {
  const s = useStore()
  const hasFilters = s.amb.size || s.radius || !s.open || s.hideU || s.cats.size !== CAT_KEYS.length
  return (
    <div className="flex flex-col gap-3 px-4 pb-4">
      <div id="fOpenRow" className="flex flex-col gap-3">
        <Row2><Switch label="Ouvert maintenant" description="Cache ce qui est fermé" labelSide="left" color="#34c759"
          checked={s.open} onChange={v => update(() => { S.open = v })} /></Row2>
        <Row2><Switch label="Masquer les horaires inconnus" description="Lieux sans horaires dans OSM" labelSide="left" color="#34c759"
          checked={s.hideU} onChange={v => update(() => { S.hideU = v })} /></Row2>
      </div>
      {/* le libellé du kit nomme le curseur ; la valeur lisible (« Partout », « Moins de 1 km ») se pose à sa place habituelle */}
      {/* data-nodrag : un glissé sur le curseur règle le rayon, il ne redimensionne pas le panneau */}
      <div className="relative mt-1" data-nodrag>
        <span aria-hidden className="absolute top-0 right-1 text-[13px] font-medium text-neutral-500 tabular-nums dark:text-neutral-400">{radiusLabel(s.radius)}</span>
        <RangeSlider label="Rayon" showValue={false} min={0} max={3000} step={100} value={s.radius} color="#007aff"
          onChange={v => { update(() => { S.radius = v }); clearTimeout(flyT); flyT = window.setTimeout(flyToRadius, 450) }} />
      </div>
      <div className="mt-1 flex items-center justify-between">
        <p className="text-sm font-semibold">Ambiance</p>
        <GlassButton size="sm" material="tinted" className={`hit ${QUIET}`} disabled={!hasFilters}
          onClick={() => update(() => { S.amb.clear(); S.radius = 0; S.open = true; S.hideU = false; S.cats = new Set(CAT_KEYS) })}>
          Réinitialiser
        </GlassButton>
      </div>
      <div className="flex flex-wrap gap-2">
        {Object.entries(AMBIANCES).map(([k, a]) => {
          const on = s.amb.has(k)
          return (
            <GlassButton key={k} size="sm" material="tinted" aria-pressed={on} className={`hit ${on ? BLUE : QUIET}`}
              onClick={() => update(() => { on ? S.amb.delete(k) : S.amb.add(k) })}>
              {a.em} {a.label}
            </GlassButton>
          )
        })}
      </div>
    </div>
  )
}

/* ---------------- Fiche d'un lieu ---------------- */
const DAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
function Hours({ p }: { p: Place }) {
  const h = p.hours; if (!h) return null
  if (!h.wk) return <div className="row"><span>Horaires</span><div>{h.raw}<br /><small className="text-neutral-500">Format non reconnu, à vérifier</small></div></div>
  const today = (new Date().getDay() + 6) % 7, monday = new Date(); monday.setDate(monday.getDate() - today)
  return (
    <div className="row"><span>Horaires</span><div className="hrs">
      {DAYS.map((d, i) => {
        const date = new Date(monday); date.setDate(monday.getDate() + i)
        const ivs: number[][] = dayIntervals(h, date) || []
        const txt = ivs.length ? ivs.map(([a, b]) => b - a >= 1440 ? '24h/24' : hm(a) + '–' + hm(b)).join(', ') : 'Fermé'
        return [<span key={d} className={i === today ? 'today' : ''}>{d}</span>, <span key={d + 't'} className={i === today ? 'today' : ''}>{txt}</span>]
      })}
    </div></div>
  )
}
export function DetailPanel() {
  const s = useStore()
  const p = s.selId ? s.byId.get(s.selId) : null
  if (!p) return (
    <div className="grid min-h-44 flex-1 place-items-center px-4 text-center text-sm text-neutral-500 dark:text-neutral-400">
      <div><IcPin className="mx-auto mb-2" size={40} />Choisis un lieu sur la carte<br />ou dans la liste.</div>
    </div>
  )
  const c = CATS[p.cat], d = dist(s.ref.pos, [p.lon, p.lat])
  const q = encodeURIComponent(p.name + ' ' + (p.address || '') + ' Angers')
  const badges = [p.takeaway && '🥡 À emporter', p.delivery && '🛵 Livraison', p.terrace && '☀️ Terrasse', p.vegan ? '🌱 Vegan' : p.veg && '🌱 Végé', p.late && '🌙 Ouvert tard', p.sun && '📅 Dimanche', p.access && '♿ Accessible'].filter(Boolean) as string[]
  return (
    <div className="flex flex-col px-4 pb-4" key={p.id}>
      <span className="tag" style={{ background: c.color }}>{c.em} {c.label}</span>
      <h2 className="mt-3 mb-1.5 text-2xl leading-tight font-bold tracking-tight text-balance">{p.name}</h2>
      <div className={`stline st-${p.st.s}`}>{p.st.label}</div>
      <div className="mt-1 mb-3 text-[13px] text-neutral-500 dark:text-neutral-400">{(p.cuisine || []).join(', ')}{p.cuisine ? ' · ' : ''}{fmtD(d)} · 🚶 {walkMin(d)}</div>
      {!!badges.length && <div className="badges">{badges.map(b => <span key={b}>{b}</span>)}</div>}
      <div className="acts">
        <GlassButton asChild size="lg" material="tinted" className={`w-full ${ROSE}`} icon={<IcArrow />}>
          <a href={`https://www.google.com/maps/search/?api=1&query=${q}`} target="_blank" rel="noopener">Voir sur Google Maps</a>
        </GlassButton>
        <GlassButtonGroup size="lg" material="tinted" aria-label="Contacter et y aller" className={`w-full ${QUIET}`}>
          <GlassButtonGroupItem asChild className="flex-1">
            <a href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}&travelmode=walking`} target="_blank" rel="noopener"><IcRoute /> Itinéraire</a>
          </GlassButtonGroupItem>
          {p.phone && <GlassButtonGroupItem asChild><a href={'tel:' + p.phone.replace(/\s/g, '')} aria-label="Appeler"><IcCall /></a></GlassButtonGroupItem>}
          {p.website && <GlassButtonGroupItem asChild><a href={p.website} target="_blank" rel="noopener" aria-label="Site web"><IcGlobe /></a></GlassButtonGroupItem>}
        </GlassButtonGroup>
        <GlassActionButton size="lg" material="tinted" className={`justify-self-start self-start ${QUIET}`} icon={<IcCopy />} resetAfter={2200} resetKey={p.id}
          pendingLabel="Copie" successLabel="Copiée" errorLabel="Réessayer"
          onAction={() => navigator.clipboard.writeText(p.name + ', ' + (p.address || '') + ' Angers')}>
          Copier l’adresse
        </GlassActionButton>
      </div>
      <div className="rows">
        {p.address && <div className="row"><span>Adresse</span><div>{p.address}</div></div>}
        <Hours p={p} />
        {p.phone && <div className="row"><span>Tél.</span><div><a href={'tel:' + p.phone.replace(/\s/g, '')}>{p.phone}</a></div></div>}
        {p.website && <div className="row"><span>Site</span><div><a href={p.website} target="_blank" rel="noopener">{p.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</a></div></div>}
        {!p.address && !p.hours && !p.phone && !p.website && <div className="row"><span>Infos</span><div>Peu d’infos dans OSM : vois Google Maps.</div></div>}
      </div>
    </div>
  )
}

/* ---------------- Réglages de la carte ---------------- */
export const STYLE_OPTIONS = [
  { value: 'doux', label: 'Doux' }, { value: 'couleur', label: 'Couleur' }, { value: 'satellite', label: 'Satellite' },
] as const
export function SettingsPanel() {
  const s = useStore()
  return (
    <div className="flex flex-col gap-3 px-4 pb-4">
      <p className="text-sm font-semibold">Fond de carte</p>
      <GlassTabs aria-label="Fond de carte" size="lg" className="w-full [&>*]:flex-1" value={s.mapStyle} onValueChange={setStyle} options={STYLE_OPTIONS} />
      <Row2><Switch label="Bâtiments en 3D" labelSide="left" color="#34c759" checked={s.is3D} onChange={toggle3D} /></Row2>
      <Row2><Switch label="Mode sombre" labelSide="left" color="#34c759" checked={s.dark} onChange={setDark} /></Row2>
      <div className="grid grid-cols-2 gap-2">
        <GlassButton size="lg" material="tinted" className={QUIET} icon={<IcPin />} iconPosition="start" onClick={startPick}>Mon repère</GlassButton>
        <GlassButton size="lg" material="tinted" className={QUIET} icon={<IcHelp />} iconPosition="start" onClick={startCoach}>Tutoriel</GlassButton>
      </div>
      <GlassActionButton size="lg" material="tinted" className={`justify-self-start self-start ${QUIET}`} icon={<IcRefresh />} resetAfter={2500}
        pendingLabel="Actualisation" successLabel="À jour" errorLabel="Échec, réessayer" onAction={() => loadData({ force: true })}>
        Actualiser
      </GlassActionButton>
      <div data-nodrag><GlassSlideToConfirm size="md" className="w-full" icon={<IcSync />} resetAfter={3000} fillClassName={BLUE}
        pendingLabel="Téléchargement depuis OSM" successLabel="Adresses à jour" errorLabel="Échec, glisse pour réessayer"
        onConfirm={() => loadData({ force: true, live: true })}>
        Glisse pour forcer depuis OSM
      </GlassSlideToConfirm></div>
      <p className="text-xs text-neutral-500 dark:text-neutral-400">{s.statusText}</p>
    </div>
  )
}

/* ---------------- Ordinateur : « Je sais pas quoi manger » ---------------- */
export function LuckButton() {
  return (
    <GlassButton size="xl" material="tinted" className={`w-full ${ROSE}`} icon={<IcDice />} iconPosition="start" onClick={luck}>
      Je sais pas quoi manger
    </GlassButton>
  )
}
