# Angers Miam

Carte 3D des adresses où manger à Angers, 100 % gratuite (OpenStreetMap, OpenFreeMap, Esri).

## Mise en ligne (GitHub Pages)
1. Pousse ce dossier dans un repo GitHub.
2. **Settings → Pages** : Source = *Deploy from a branch*, branche `main`, dossier `/ (root)`.
3. **Settings → Actions → General → Workflow permissions** : *Read and write*.
4. **Actions → « Mise à jour des adresses » → Run workflow** pour générer `data/places.json` une première fois.
   Ensuite elle tourne seule chaque lundi matin.

## En local
```
npm install
npm run data    # récupère les adresses (besoin d'internet)
npm run serve   # http://localhost:3000
```
Le site doit être servi en http(s) (modules JS, service worker), pas ouvert en double-clic.

## Fichiers
- `js/core.js` : catégories, classement, nettoyage, statut d'ouverture (partagé site + script)
- `scripts/update-data.mjs` + `scripts/hours.mjs` : téléchargement OSM, horaires précalculés, contrôles
- `data/places.json` : les adresses ; `data/report.md` : rapport qualité de chaque mise à jour
- `js/app.js`, `css/app.css`, `index.html` : le site ; `sw.js` + `manifest.webmanifest` : appli installable
