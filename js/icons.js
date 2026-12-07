// Pictogrammes des catégories (24 × 24, au trait). Navigateur seulement : core.js garde ses emoji pour le rapport Node.
// Les mêmes tracés servent au HTML (<svg>) et aux épingles WebGL (Path2D dans un canvas).
export const ICONS = {
  restaurant:'M7 3v18M4.5 3v5a2.5 2.5 0 0 0 5 0V3M17 21V3c-2.2 1.4-3.5 4-3.5 7.5H17',
  burger:    'M4 11a8 6.5 0 0 1 16 0zM3 14.5h18M5 18h14a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 18z',
  pizza:     'M12 21 3.2 6a17 17 0 0 1 17.6 0zM5.4 9.6a13 13 0 0 1 13.2 0M10 12.5h.01M14 11.5h.01M12 16.2h.01',
  kebab:     'M12 2v20M7 5h10l-1.6 12H8.6zM9 21h6',
  tacos:     'M3 18a9 9 0 0 1 18 0zM6.5 13.5c1.5-1 2.6.6 4-.3s2.6.6 4-.3 2.2.4 3 .2',
  poulet:    'M18.4 12.6A6 6 0 1 0 10.1 5.4c-.9 1.5-1 3.3-.4 4.9l-3.3 3.3M18.4 12.6c-1.5 1.3-3.4 1.6-5 1.1l-3.3 3.3M6.4 13.6a2 2 0 1 0-1.6 3.6 2 2 0 1 0 3.6-1.6M10.1 17l-1.7-1.8',
  sushi:     'M5 8a7 3 0 1 0 14 0a7 3 0 1 0-14 0M5 8v8a7 3 0 0 0 14 0V8M10 8a2 1 0 1 0 4 0a2 1 0 1 0-4 0',
  asia:      'M3 11h18a9 8.5 0 0 1-18 0zM9 21h6M13 3l-3.5 8M19 4l-5.5 7',
  indien:    'M4 12h16a8 7.5 0 0 1-16 0zM2 12h20M9 8.5c0-1.6 1.2-1.6 1.2-3.5M14 8.5c0-1.6 1.2-1.6 1.2-3.5',
  oriental:  'M3 19h18M5 16h14M7 16c1-5.5 3-9 5-9s4 3.5 5 9M12 4.5V7',
  italien:   'M3 12h18a9 8 0 0 1-18 0zM8 12c0-2.6 1.8-4 4-4s4 1.4 4 4M10.5 12c0-1 .6-1.6 1.5-1.6s1.5.6 1.5 1.6M18 3l-3 6',
  crepe:     'M4 20V8a12 12 0 0 1 12 12zM4 14a6 6 0 0 1 6 6',
  sandwich:  'M3 16 12 4l9 12zM3 16v3.5h18V16M7.5 12.5h9',
  healthy:   'M5 19c0-8.5 6-14 15-14 0 9-5.5 14.5-14 14.5zM5 19l8.5-8.5',
  fastfood:  'M6 9h12l-1.6 12H7.6zM8.5 9 7.4 3.5M11 9V2.5M13.6 9l.9-5.5M16 9l1.6-4'
};
const FALLBACK = ICONS.restaurant;
/** <svg> au trait pour un pictogramme de catégorie (décoratif : le nom est toujours écrit à côté). */
export const ico = (k, size = 20) => `<svg class="pic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[k] || FALLBACK}"/></svg>`;
export const iconPath = k => ICONS[k] || FALLBACK;
