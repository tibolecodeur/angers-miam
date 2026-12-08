// Bouton de verre posé SUR LA CARTE.
// On assemble exactement ce que fait GlassButton (bouton UI SDK + GlassLayer + mêmes classes, taille lg),
// sans toucher aux fichiers du kit. `material` comme GlassButton : teinté = la couleur de votre classe bg-*.
// Pas de `live` : le verre en direct relisait la page (carte comprise) à chaque image, même carte immobile,
// et rendait la carte et les listes saccadées sur iPhone. Le verre reprend une image de la carte quand elle
// s'arrête (refreshGlass, map.ts).
import { Button } from '@ui-sdk/react/button'
import type { ComponentProps, ReactNode } from 'react'
import { GlassLayer, GlassSwap } from '@/components/liquid-glass'

// Classes de GlassButton (size="lg", material="clear"), recopiées telles quelles.
const BASE = 'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full font-semibold whitespace-nowrap select-none outline-none focus-visible:ring-2 focus-visible:ring-[#3291FF] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 aria-disabled:opacity-40 [&_svg]:shrink-0 h-12 gap-2 px-6 text-[15px] [&_svg]:size-[18px]'
const CLEAR = 'border border-black/10 bg-white/60 text-neutral-900 shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-white/10 dark:text-white data-[glass-tone=dark]:text-white data-[glass-tone=light]:text-neutral-900'

type Props = { children?: ReactNode; material?: 'clear' | 'tinted'; tint?: number; pull?: boolean; className?: string } & Omit<ComponentProps<typeof Button>, 'children' | 'className' | 'render'>

export function MapGlassButton({ children, material = 'clear', tint = 0.3, pull = true, className = '', type = 'button', ...rest }: Props) {
  return (
    <Button data-glass-host="" type={type} className={`${BASE} ${material === 'clear' ? CLEAR : ''} ${className}`} {...rest}>
      <GlassLayer material={material} tint={tint} pull={pull} />
      <GlassSwap>{children}</GlassSwap>
    </Button>
  )
}
