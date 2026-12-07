// Prise en main : un trou dans un voile sombre autour de l'élément montré, et une GlassCard
// (« petite surface de contenu posée sur de l'image ») avec deux boutons de verre.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { GlassButton, GlassCard } from '@/components/liquid-glass'
import { S, emit, mobileMQ, storage, useStore } from '../store'
import { closeSheet } from '../map'
import { BLUE, QUIET } from './panels'

const STEPS = () => [
  { t: '#mchips', h: 'Choisis ton envie', p: 'Un tap sur une envie n’affiche qu’elle. Re-tape pour tout revoir. Le chiffre = lieux dispo.' },
  { t: mobileMQ.matches ? '#tabbar' : '#fOpenRow', h: 'Ouvert maintenant', p: 'Activé par défaut (onglet Filtres) : ce qui est fermé est caché. Pastille verte = ouvert, orange = ferme bientôt, bleue = ouvre bientôt.' },
  { t: '#map', center: true, h: 'Touche une épingle', p: 'Tu obtiens sa fiche : horaires de la semaine, temps à pied, itinéraire et Google Maps. Appui long sur la carte = placer ton repère.' },
  { t: '#luck', h: 'Pas d’idée ?', p: 'Le dé tire un lieu au hasard parmi ce qui est ouvert, sans retomber sur les derniers tirés.' },
]
let step = 0
export function startCoach() { if (mobileMQ.matches) closeSheet(); step = 0; S.coach = true; emit() }
export function endCoach() { S.coach = false; storage.set('am.coached', 1); emit() }

export function Coach() {
  const s = useStore()
  const [i, setI] = useState(0)
  const [r, setR] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  const tip = useRef<HTMLDivElement>(null)
  const [tipPos, setTipPos] = useState({ left: 12, top: 12 })
  useEffect(() => { if (s.coach) setI(step) }, [s.coach])
  useEffect(() => {
    if (!s.coach) return
    const place = () => {
      const st = STEPS()[i], el = document.querySelector(st.t)
      if (!el) { endCoach(); return }
      let b = el.getBoundingClientRect() as { left: number; top: number; width: number; height: number }
      // la boîte de contenu (la barre des envies a de grandes marges intérieures pour l'ombre du verre)
      const cs = getComputedStyle(el), px = (v: string) => parseFloat(v) || 0
      const pl = px(cs.paddingLeft), pt = px(cs.paddingTop)
      b = { left: b.left + pl, top: b.top + pt, width: b.width - pl - px(cs.paddingRight), height: b.height - pt - px(cs.paddingBottom) }
      if (st.center) b = { left: b.left + b.width / 2 - 70, top: b.top + b.height / 2 - 70, width: 140, height: 140 }
      setR(b)
    }
    place()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') endCoach() }
    addEventListener('resize', place); addEventListener('keydown', onKey)
    return () => { removeEventListener('resize', place); removeEventListener('keydown', onKey) }
  }, [s.coach, i])
  useLayoutEffect(() => {
    if (!r || !tip.current) return
    const tw = tip.current.offsetWidth, th = tip.current.offsetHeight, below = r.top + r.height + th + 28 < innerHeight
    setTipPos({ left: Math.max(12, Math.min(innerWidth - tw - 12, r.left + r.width / 2 - tw / 2)), top: below ? r.top + r.height + 16 : Math.max(12, r.top - 16 - th) })
  }, [r])
  if (!s.coach || !r) return null
  const steps = STEPS(), st = steps[i], last = i === steps.length - 1, pad = 6
  return (
    <div id="coach" className="fixed inset-0 z-50">
      <div className="hole" style={{ left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 }} />
      <div ref={tip} className="tip fixed w-[min(330px,calc(100vw-24px))]" style={tipPos}>
        <GlassCard tint={0.85} className="rounded-[32px] p-5" role="dialog" aria-label={st.h}>
          <h3 className="mb-1.5 text-lg font-bold tracking-tight">{st.h}</h3>
          <p className="mb-4 text-sm opacity-90">{st.p}</p>
          <div className="flex items-center gap-2">
            <div className="flex flex-1 gap-1.5" aria-hidden>
              {steps.map((_, k) => <i key={k} className={`h-[7px] rounded-full bg-current transition-all ${k === i ? 'w-[18px] opacity-100' : 'w-[7px] opacity-25'}`} />)}
            </div>
            <GlassButton size="lg" material="tinted" className={QUIET} onClick={endCoach}>Passer</GlassButton>
            <GlassButton size="lg" material="tinted" className={BLUE} onClick={() => last ? endCoach() : setI(i + 1)}>{last ? 'C’est parti' : 'Suivant'}</GlassButton>
          </div>
        </GlassCard>
      </div>
    </div>
  )
}
