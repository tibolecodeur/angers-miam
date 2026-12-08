# 🍽️ Angers Miam

**Carte 3D des adresses où manger à Angers : ce qui est ouvert maintenant, autour de toi.**

👉 Site : https://tibolecodeur.github.io/angers-miam/

---

## But du site

Répondre vite à la question « où je mange, là, maintenant ? » :

- voir sur une carte tous les restaurants, fast-foods, kebabs, pizzerias… d'Angers et de la première couronne ;
- savoir **ce qui est ouvert maintenant** (et ce qui ferme bientôt) ;
- filtrer par envie (catégorie) et par ambiance (à emporter, terrasse, végé, ouvert tard…) ;
- avoir la distance, le temps à pied et un lien direct vers Google Maps pour les avis et l'itinéraire.

Contraintes du projet : **100 % gratuit**, sans clé API, sans compte, sans serveur.

## Fonctionnalités

| | |
|---|---|
| Carte | 3D (bâtiments en relief, ciel, lumière), 3 fonds : Doux, Couleur, Satellite |
| Épingles | Icône par catégorie, pastille d'ouverture (vert ouvert, orange ferme bientôt, bleu ouvre bientôt) |
| Sélection | Bâtiment du lieu surligné en 3D, trajet jusqu'à toi, temps à pied |
| Filtres | 15 catégories, ouvert maintenant, rayon (500 m / 1 km / 2 km), 7 ambiances, recherche |
| Fiche | Statut, horaires de la semaine, adresse, téléphone, site, badges, Google Maps, itinéraire |
| Extras | Tirage au hasard 🎲, repère personnalisé (appui long), géolocalisation, mode sombre, tutoriel |
| Mobile | Style iOS « Liquid Glass » : carte plein écran, envies et onglets en verre, panneau à glisser (aussi depuis la liste), bouton retour qui referme le panneau, appui long sur iPhone, mise en page paysage (panneau à gauche) |
| Ordinateur | Mise en page « bento grid » |
| Appli | Installable sur téléphone (PWA), fonctionne avec peu de réseau |

## Comment c'est construit

### Vue d'ensemble

```
OpenStreetMap ──(Overpass API)──► GitHub Action (chaque lundi)
                                     │  classe, nettoie, précalcule les horaires
                                     ▼
                              data/places.json ──► site React construit par Vite (GitHub Pages)
                                                     │  MapLibre GL + tuiles OpenFreeMap / Esri
                                                     ▼
                                                navigateur / appli installée
```

### 1. Les données (`scripts/` + `js/core.js`)

Les adresses viennent d'**OpenStreetMap** via l'API **Overpass** (`amenity=restaurant|fast_food|food_court` sur Angers et alentours).
Une **GitHub Action** (`.github/workflows/update-data.yml`) tourne chaque lundi et :

1. **Télécharge** les lieux : 4 serveurs miroirs, 3 tentatives.
2. **Classe** chaque lieu dans une des 15 catégories, par ordre de priorité : enseigne connue (ex. O'Tacos → Tacos, même si OSM dit « kebab »), puis tag `cuisine`, puis mots du nom, puis type de lieu.
3. **Nettoie** : supprime les doublons (même nom à moins de 40 m), normalise les adresses, traduit les cuisines en français.
4. **Précalcule les horaires** avec la librairie officielle [`opening_hours`](https://github.com/opening-hours/opening_hours.js) : jours fériés français, ouvertures après minuit, sur 4 semaines. Le résultat est une semaine type et des exceptions datées. Le site n'a plus qu'à lire ces horaires, sans embarquer la librairie (1,1 Mo).
5. **Contrôle** : si on récupère moins de 60 % des lieux de la fois précédente, le fichier n'est pas remplacé (protection contre une panne d'Overpass).
6. **Écrit** `data/places.json` et un rapport qualité `data/report.md` : lieux classés par défaut, horaires illisibles, nouveaux lieux.

`js/core.js` contient la logique partagée entre le script Node et le site (catégories, classement, statut d'ouverture). Les deux classent et calculent de la même façon.

**Chargement côté site**, du plus rapide au plus lent :

1. cache du navigateur (affichage instantané) ;
2. `data/places.json` (le fichier de l'Action) ;
3. Overpass en direct, tous les miroirs en parallèle (secours).

### 2. La carte (`src/map.ts`)

- **[MapLibre GL JS](https://maplibre.org/)** pour le rendu WebGL (3D, inclinaison, rotation).
- **Fonds de carte gratuits** : [OpenFreeMap](https://openfreemap.org/) (Doux = Positron recoloré, Couleur = Liberty) et [Esri World Imagery](https://www.arcgis.com/) pour le satellite, avec les noms de rues OpenFreeMap par-dessus.
- **Épingles en WebGL** : les icônes sont dessinées une seule fois dans un canvas (une par catégorie × statut), puis affichées par le GPU. Le HTML est réservé à quelques éléments : lieu sélectionné, plus proche, étiquettes (24 max, sans chevauchement), groupes.
- **Regroupement** natif de MapLibre, avec les icônes les plus présentes dans chaque groupe.
- **Carte de chaleur** quand on dézoome.
- **Bâtiment surligné** : on retrouve le bâtiment sous le lieu dans les tuiles vectorielles (le plus petit qui contient le point) et on l'extrude à la couleur de la catégorie.

### 3. L'interface (`src/` : React + [Liquid Glass UI](https://liquidglass.onemorethink.dev/))

- **React 19 + Vite + Tailwind CSS v4**. `npm run build` produit un site statique dans `dist/`, publié par l'Action `deploy.yml`. Les librairies (MapLibre, React, le reste) sont dans des fichiers à part, gardés en cache d'une mise en ligne à l'autre.
- **Règle : les composants viennent au maximum de [Liquid Glass UI](https://liquidglass.onemorethink.dev/).** Avant d'écrire un bouton, un menu, des onglets, un champ, un curseur ou une notification, on cherche d'abord le composant du kit qui fait ce travail ([docs](https://liquidglass.onemorethink.dev/docs), [llms-full.txt](https://liquidglass.onemorethink.dev/llms-full.txt)) et on l'utilise comme la doc le montre. On l'installe avec `npx shadcn@latest add https://liquidglass.onemorethink.dev/r/<composant>.json` dans `src/components/liquid-glass/`, et **on ne modifie jamais ces fichiers** : on règle tout par les props et les classes. On suit aussi le guide « [Building a screen](https://liquidglass.onemorethink.dev/docs/layout) » (rangées de 40 ou 48 px, 8 px entre deux verres, icônes Hugeicons, panneaux simples et verre pour les contrôles). On n'écrit un élément maison que si aucun composant du kit ne convient, et dans ce cas on l'assemble avec les briques publiques du kit.
- **Où servent les composants du kit :**
  - `GlassButton` : dé, Google Maps, boutons des panneaux ; `GlassButtonGroup` : Itinéraire / Appeler / Site, barre du bas sur ordinateur ;
  - `GlassTabs` : barre d'onglets mobile, fond de carte ; `GlassMenu` : réglages de la carte (choix du fond, cases 3D / sombre, actions) ;
  - `GlassSearch` : recherche dans trois couches (lieux, envies, ambiances) ; `RangeSlider` : rayon ; `Switch` : ouvert maintenant, horaires inconnus, 3D, sombre ;
  - `GlassActionButton` : copier l'adresse, actualiser ; `GlassSlideToConfirm` : forcer le téléchargement depuis OSM ; `GlassCard` : tutoriel ; `GlassToaster` + `toast()` : messages (le dé propose « Autre »).
- **Le verre posé sur la carte suit la carte en direct, comme chez Apple** : Apple calcule Liquid Glass dans le compositeur du système ; sur le web, l'équivalent est `backdrop-filter`, que Safari calcule sur le GPU. Le verre du kit, lui, est une image de la page peinte dans un canvas : sur une carte qui bouge, il fallait la relire à chaque image (saccades) ou la laisser figée (verre faux pendant le glissé). `src/ui/MapGlass.tsx` garde donc le bouton du kit et sa couche de verre avec `disabled` (option du kit : garder l'aspect CSS), et la classe `.mglass` (`src/index.css`) reprend la matière « regular » d'Apple (HIG Materials, WWDC25 « Meet Liquid Glass ») : flou et luminosité relevée pour la lisibilité, bord éclairé, ombre douce, appui qui gonfle le verre et l'éclaire de l'intérieur, teinte translucide réservée à ce qui est choisi, verre sombre sur la carte sombre et sur le satellite, réglages d'accessibilité (transparence réduite, contraste accru, animations réduites). Pas de `mask-image` sur la barre des envies : il empêcherait le flou de voir la carte. Les autres verres du kit (panneau, onglets) reprennent une image de la carte quand elle s'arrête (`refreshGlass`), et un appui sur la carte ou dans la liste est passé au kit (`HANDED_ON`) pour que son reflet ne fasse pas tout redessiner.
- Les panneaux (fiche, liste, panneau mobile) sont des éléments simples givrés en CSS, comme le demande le guide du kit ; le verre est réservé aux contrôles.
- Sans WebGL2, chaque composant garde son aspect CSS. Mode sombre via la classe `dark` sur `<html>`.
- Icônes [Hugeicons](https://hugeicons.com/) (celles des exemples du kit), emojis [Noto Color Emoji](https://fonts.google.com/noto/specimen/Noto+Color+Emoji) réduits aux seuls emojis de l'appli (paramètre `text=` dans `index.html`, environ 30 Ko au lieu d'environ 900 Ko) : **un nouvel emoji (catégorie, ambiance) s'ajoute aussi à cette liste**.
- Mobile = `(max-width:900px), (max-height:500px) and (pointer:coarse)` (`mobileMQ` dans `store.ts`, même requête dans `index.css`) ; téléphone en paysage = `landMQ`.
- Préférences (filtres, thème, fond de carte) gardées dans le `localStorage`.

### 4. Appli installable (`sw.js` + `manifest.webmanifest`)

Service worker :

- page et données : réseau d'abord, cache si hors ligne ;
- JS/CSS construits (`assets/`, nom à empreinte) : cache d'abord (jamais périmés) ;
- tuiles, polices et sprites de la carte déjà vus : cache d'abord (600 max) ;
- styles et description des tuiles d'OpenFreeMap (`/styles/…`, `/planet`) : réseau d'abord, car ils pointent vers une version datée des tuiles qu'OpenFreeMap retire au bout de quelques semaines ;
- librairies et polices : cache d'abord.

## Arborescence

```
├── index.html                  point d'entrée (Vite)
├── src/
│   ├── main.tsx, App.tsx       mise en page : bento (ordinateur), carte plein écran + panneau (mobile)
│   ├── store.ts                état, filtres, chargement des données
│   ├── map.ts                  carte MapLibre, épingles, groupes, étiquettes, trajet
│   ├── ui/                     panneaux, tutoriel, icônes, verre en direct sur la carte (MapGlass)
│   ├── components/liquid-glass/  composants Liquid Glass UI (copiés tels quels, jamais modifiés)
│   └── index.css               Tailwind + styles de l'appli
├── js/core.js                  logique partagée site + script Node : catégories, classement, horaires
├── data/
│   ├── places.json             adresses (générées par l'Action)
│   └── report.md               rapport qualité de la dernière mise à jour
├── scripts/
│   ├── update-data.mjs         téléchargement + nettoyage + contrôles
│   └── hours.mjs               précalcul des horaires
├── public/                     sw.js, manifest, icônes (copiés tels quels)
└── .github/workflows/
    ├── update-data.yml         mise à jour des adresses chaque lundi
    └── deploy.yml              construction + mise en ligne sur GitHub Pages
```

## Lancer en local

```bash
npm install
npm run dev     # http://localhost:5173
npm run build   # site final dans dist/ (npm run preview pour le tester)
npm run data    # met à jour data/places.json (besoin d'internet)
```

Mise en ligne : l'Action **Mise en ligne** construit et publie le site à chaque push sur `main` et après chaque mise à jour des adresses. Réglage à faire une fois dans le dépôt : **Settings → Pages → Source : GitHub Actions**.

Pour forcer une mise à jour des adresses : onglet **Actions → Mise à jour des adresses → Run workflow**.

## Limites connues

- Les données dépendent d'OpenStreetMap : environ la moitié des lieux ont des horaires et une adresse renseignés. Les lieux absents d'OSM n'apparaissent pas (le mieux est de les [ajouter sur OSM](https://www.openstreetmap.org/)).
- Le trajet affiché est à vol d'oiseau. Le bouton « Itinéraire » ouvre le vrai trajet dans Google Maps.
- Pas de notes ni d'avis (données propriétaires) : le bouton Google Maps renvoie vers les avis.

## Pistes

Favoris et « à tester », ajout manuel de lieux, vrai itinéraire piéton (OSRM), arrêts de tram et bus Irigo à proximité.

## Crédits et licences

- Données : © contributeurs [OpenStreetMap](https://www.openstreetmap.org/copyright), licence ODbL
- Tuiles : [OpenFreeMap](https://openfreemap.org/), © OpenMapTiles ; imagerie © Esri, Maxar
- Rendu : [MapLibre GL JS](https://maplibre.org/) (BSD) ; horaires : [opening_hours.js](https://github.com/opening-hours/opening_hours.js) (LGPL)
- Interface : [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) (MIT), [UI SDK](https://www.npmjs.com/package/@ui-sdk/react) (Apache-2.0), [Hugeicons](https://hugeicons.com/) (MIT)
