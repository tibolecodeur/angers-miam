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
| Carte | 3D (bâtiments en relief, ciel, lumière), 3 fonds : Papier, Couleur, Satellite |
| Épingles | Picto par catégorie ; le statut est imprimé sur l'épingle : pleine (ouvert), tramée (ferme bientôt), pointillés (ouvre bientôt), contour (fermé) |
| Sélection | Bâtiment du lieu surligné en 3D, trajet jusqu'à toi, temps à pied |
| Filtres | 15 catégories, ouvert maintenant, rayon (500 m / 1 km / 2 km), 7 ambiances, recherche |
| Fiche | Statut, horaires de la semaine, adresse, téléphone, site, badges, Google Maps, itinéraire |
| Extras | Tirage au hasard 🎲, repère personnalisé (appui long), géolocalisation, mode sombre, tutoriel |
| Mobile | Carte plein écran, bandeau papier (catégories, recherche), barre d'encre avec le dé, panneau à glisser |
| Ordinateur | Mise en page « bento grid » |
| Appli | Installable sur téléphone (PWA), fonctionne avec peu de réseau |

## Comment c'est construit

### Vue d'ensemble

```
OpenStreetMap ──(Overpass API)──► GitHub Action (chaque lundi)
                                     │  classe, nettoie, précalcule les horaires
                                     ▼
                              data/places.json ──► site statique (GitHub Pages)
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

### 2. La carte (`js/app.js`)

- **[MapLibre GL JS](https://maplibre.org/)** pour le rendu WebGL (3D, inclinaison, rotation).
- **Fonds de carte gratuits** : [OpenFreeMap](https://openfreemap.org/) (Papier = Positron recoloré aux couleurs du site, Couleur = Liberty) et [Esri World Imagery](https://www.arcgis.com/) pour le satellite, avec les noms de rues OpenFreeMap par-dessus.
- **Épingles en WebGL** : les icônes sont dessinées une seule fois dans un canvas (une par catégorie × statut), puis affichées par le GPU. Le HTML est réservé à quelques éléments : lieu sélectionné, plus proche, étiquettes (24 max, sans chevauchement), groupes.
- **Regroupement** natif de MapLibre, avec les icônes les plus présentes dans chaque groupe.
- **Carte de chaleur** quand on dézoome.
- **Bâtiment surligné** : on retrouve le bâtiment sous le lieu dans les tuiles vectorielles et on l'extrude à la couleur de la catégorie.

### 3. L'interface (`index.html` + `css/app.css`)

- HTML / CSS / JavaScript natifs (modules ES), **sans framework ni étape de build**.
- **Un seul DOM pour deux mises en page** : grille bento sur ordinateur, et sur mobile carte plein écran avec panneau à glisser (`display: contents` pour passer de l'une à l'autre).
- Design « Halftone » (skill [Hallmark](https://github.com/Nutlope/hallmark)) : papier crème, encre brun-noir, un seul vermillon, titres en [Ultra](https://fonts.google.com/specimen/Ultra) et texte en [Chivo](https://fonts.google.com/specimen/Chivo). Mode sombre « citron sur noir ».
- Toutes les couleurs et tous les espacements passent par des jetons CSS (`css/tokens.css`) ; la carte et les épingles lisent les mêmes jetons.
- 15 pictogrammes SVG faits main (`js/icons.js`), partagés entre le HTML et les épingles WebGL (`Path2D`).
- Préférences (filtres, thème, fond de carte) gardées dans le `localStorage`.

### 4. Appli installable (`sw.js` + `manifest.webmanifest`)

Service worker :

- appli et données : réseau d'abord, cache si hors ligne ;
- tuiles déjà vues : cache d'abord (600 max) ;
- librairies et polices : cache d'abord.

## Arborescence

```
├── index.html                  structure de la page
├── css/
│   ├── tokens.css              jetons Halftone (couleurs, typo, espacements)
│   ├── base.css                règles de base
│   └── app.css                 styles (bento, mobile, marqueurs, mode sombre)
├── js/
│   ├── core.js                 logique partagée : catégories, classement, horaires
│   ├── icons.js                pictogrammes SVG des catégories
│   └── app.js                  carte, filtres, fiche, panneau mobile, tutoriel
├── data/
│   ├── places.json             adresses (générées par l'Action)
│   └── report.md               rapport qualité de la dernière mise à jour
├── scripts/
│   ├── update-data.mjs         téléchargement + nettoyage + contrôles
│   └── hours.mjs               précalcul des horaires
├── .github/workflows/
│   └── update-data.yml         mise à jour chaque lundi
├── sw.js, manifest.webmanifest appli installable
└── icons/                      icônes de l'appli
```

## Lancer en local

```bash
npm install
npm run data    # met à jour data/places.json (besoin d'internet)
npm run serve   # http://localhost:3000
```

Le site doit être servi en http(s) (modules JS, service worker) : il ne fonctionne pas en ouvrant `index.html` en double-clic.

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
