// Bouton de verre posé SUR LA CARTE (envies, menu, boussole, localisation, dé).
//
// Le verre du kit est une image de la page, peinte dans un canvas : il ne peut suivre une carte qui bouge
// qu'en la relisant à chaque image (`live`), ce qui saccadait tout sur iPhone, et sans `live` il montrait
// une carte figée pendant le glissé. Apple fait son verre dans le compositeur du système, en direct et pour
// presque rien. Sur le web, l'équivalent est `backdrop-filter`, que Safari calcule lui-même sur le GPU.
// On garde donc le bouton du kit (UI SDK) et sa couche de verre avec `disabled` (option du kit : « garde
// l'aspect CSS de l'hôte »), et l'aspect est la matière « regular » d'Apple décrite dans index.css (.mglass).
import { Button } from '@ui-sdk/react/button'
import type { ComponentProps, ReactNode } from 'react'
import { GlassLayer, GlassSwap } from '@/components/liquid-glass'

// Mesures de GlassButton size="lg" (48 px de haut, texte 15 px, icônes 18 px), recopiées telles quelles.
const BASE = 'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full font-semibold whitespace-nowrap select-none outline-none focus-visible:ring-2 focus-visible:ring-[#3291FF] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 aria-disabled:opacity-40 [&_svg]:shrink-0 h-12 gap-2 px-6 text-[15px] [&_svg]:size-[18px]'

/** `tint` : la teinte d'Apple pour ce qui est choisi ou principal (une couleur CSS) ; sans, le verre est neutre. */
type Props = { children?: ReactNode; tint?: string; className?: string } & Omit<ComponentProps<typeof Button>, 'children' | 'className' | 'render'>

export function MapGlassButton({ children, tint, className = '', type = 'button', style, ...rest }: Props) {
  return (
    <Button data-glass-host="" type={type} data-tint={tint ? '' : undefined} className={`mglass ${BASE} ${className}`}
      style={tint ? { ...style, '--tint': tint } as React.CSSProperties : style} {...rest}>
      <GlassLayer disabled />
      <GlassSwap>{children}</GlassSwap>
    </Button>
  )
}
