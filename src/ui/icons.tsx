// Icônes Hugeicons (celles qu'utilise la doc Liquid Glass). Le kit dimensionne lui-même l'icône d'un bouton.
import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowUpRight01Icon, Call02Icon, Cancel01Icon, Copy01Icon, DiscoverCircleIcon, DatabaseSync01Icon, DiceIcon, FilterHorizontalIcon, Globe02Icon, HelpCircleIcon, Layers01Icon, LeftToRightListBulletIcon, MapsIcon, Moon02Icon, MoreHorizontalIcon, Navigation03Icon, PinLocation01Icon, Refresh01Icon, Restaurant02Icon, Route01Icon, Search01Icon, SparklesIcon, Tag01Icon, ThreeDViewIcon } from '@hugeicons/core-free-icons'

type P = { className?: string; size?: number }
const make = (icon: any) => ({ className, size }: P) => <HugeiconsIcon icon={icon} className={className} size={size} strokeWidth={1.8} />

// boussole : un cadran à aiguille (tourné par la carte, voir NEEDLE dans App.tsx) ; plus le compas à dessin
export const IcCompass = make(DiscoverCircleIcon)
export const IcLocate = make(Navigation03Icon)
export const IcMore = make(MoreHorizontalIcon)
export const IcSearch = make(Search01Icon)
export const IcClose = make(Cancel01Icon)
export const IcPlace = make(Restaurant02Icon)
export const IcList = make(LeftToRightListBulletIcon)
export const IcFilter = make(FilterHorizontalIcon)
export const IcLayers = make(Layers01Icon)
export const IcDice = make(DiceIcon)
export const IcMap = make(MapsIcon)
export const IcCall = make(Call02Icon)
export const IcGlobe = make(Globe02Icon)
export const IcRoute = make(Route01Icon)
export const IcCopy = make(Copy01Icon)
export const IcTag = make(Tag01Icon)
export const IcRefresh = make(Refresh01Icon)
export const IcHelp = make(HelpCircleIcon)
export const IcPin = make(PinLocation01Icon)
export const IcMoon = make(Moon02Icon)
export const IcCube = make(ThreeDViewIcon)
export const IcSparkles = make(SparklesIcon)
// Explorer = la carte seule
export const IcExplore = make(MapsIcon)
export const IcArrow = make(ArrowUpRight01Icon)
export const IcSync = make(DatabaseSync01Icon)
