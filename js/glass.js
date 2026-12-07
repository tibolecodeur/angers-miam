// Liquid Glass, en JS natif (d'après liquidglass.onemorethink.dev, sans React ni WebGL : la carte est un canvas
// WebGL que leur moteur ne sait pas lire, alors on s'appuie sur backdrop-filter, qui la voit).
//  1. Réfraction du bord : un filtre SVG feDisplacementMap par taille de verre (Chromium seulement ;
//     Safari n'accepte pas url() dans backdrop-filter et garde le verre givré).
//  2. Appui : le verre gonfle sur un ressort et s'éclaire au point touché.
//  3. Lentille : la sélection d'un groupe [data-lens] voyage d'une option à l'autre.
//  4. Interrupteur : la pastille devient une lentille claire en traversant.
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const lowGlass = matchMedia('(prefers-reduced-transparency: reduce)');

/* ---------- 1. Réfraction ---------- */
const canRefract = !!navigator.userAgentData?.brands?.some(b => /Chromium/.test(b.brand)) && CSS.supports('backdrop-filter', 'blur(1px)');
const REFRACT = '#navbar, #fab, #bMore, #bLoc, #bCompass, .mchip, #dock, #toast, #sheet, #coach .tip';
const NS = 'http://www.w3.org/2000/svg';
let defs = null;
const filters = new Map(); // "w×h×r" -> id

function ensureDefs(){
  if (defs) return defs;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  defs = document.createElementNS(NS, 'defs'); svg.appendChild(defs); document.body.appendChild(svg);
  return defs;
}
// Carte de déplacement d'un rectangle arrondi : neutre au centre, le bord tire l'image vers l'intérieur (comme une lentille).
function displacementMap(w, h, r){
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
  const bezel = Math.max(6, Math.min(24, Math.min(w, h) * .32));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // distance signée au bord (négative dedans) et normale sortante
    const px = x + .5 - w / 2, py = y + .5 - h / 2;
    const qx = Math.abs(px) - (w / 2 - r), qy = Math.abs(py) - (h / 2 - r);
    let nx, ny, sd;
    if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy) || 1; sd = l - r; nx = qx / l; ny = qy / l; }
    else if (qx > qy) { sd = qx - r; nx = 1; ny = 0; } else { sd = qy - r; nx = 0; ny = 1; }
    nx *= Math.sign(px) || 1; ny *= Math.sign(py) || 1;
    const t = Math.max(0, Math.min(1, 1 + sd / bezel)); // 1 au bord, 0 passé le biseau
    const m = t * t * (3 - 2 * t);                        // profil doux du biseau
    const i = (y * w + x) * 4;
    d[i] = 128 - nx * m * 127; d[i + 1] = 128 - ny * m * 127; d[i + 2] = 128; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return cv.toDataURL();
}
function filterFor(w, h, r){
  const key = `${w}x${h}x${r}`;
  if (filters.has(key)) return filters.get(key);
  const id = 'lg' + filters.size, scale = Math.round(Math.min(44, Math.max(14, Math.min(w, h) * .5)));
  const f = document.createElementNS(NS, 'filter');
  f.setAttribute('id', id); f.setAttribute('x', '0'); f.setAttribute('y', '0'); f.setAttribute('width', w); f.setAttribute('height', h);
  f.setAttribute('filterUnits', 'userSpaceOnUse'); f.setAttribute('color-interpolation-filters', 'sRGB');
  f.innerHTML = `<feImage href="${displacementMap(w, h, r)}" x="0" y="0" width="${w}" height="${h}" result="map" preserveAspectRatio="none"/>`
    + `<feDisplacementMap in="SourceGraphic" in2="map" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/>`;
  ensureDefs().appendChild(f); filters.set(key, id);
  return id;
}
function refract(el){
  if (!canRefract || lowGlass.matches) return;
  const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
  if (w < 8 || h < 8 || w * h > 600_000) return;
  const r = Math.min(Math.round(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0), Math.floor(Math.min(w, h) / 2));
  const frost = el.id === 'sheet' || el.matches('#coach .tip, #toast') ? 10 : 4;
  const v = `url(#${filterFor(w, h, r)}) blur(${frost}px) saturate(180%)`;
  el.style.backdropFilter = v; el.style.webkitBackdropFilter = v;
}
// une carte de déplacement par taille posée : on attend que la taille ne bouge plus (le panneau s'anime)
const later = el => { clearTimeout(el._lgR); el._lgR = setTimeout(() => refract(el), 140); };
const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(es => es.forEach(e => later(e.target))) : null;
const seen = new WeakSet();
function scan(root = document){
  if (!canRefract) return;
  root.querySelectorAll?.(REFRACT).forEach(el => { if (seen.has(el)) return; seen.add(el); ro ? ro.observe(el) : refract(el); });
}

/* ---------- 2. Appui : gonfle et s'éclaire au point touché ---------- */
const PRESS = '.glass, .lg-press';
let downEl = null, downAt = 0;
document.addEventListener('pointerdown', e => {
  const el = e.target.closest(PRESS); if (!el || el.closest('[data-glass-skip]')) return;
  const r = el.getBoundingClientRect();
  el.style.setProperty('--lx', (e.clientX - r.left) + 'px'); el.style.setProperty('--ly', (e.clientY - r.top) + 'px');
  downEl = el; downAt = performance.now(); el.classList.add('is-down');
}, {passive: true});
const release = () => {
  const el = downEl; if (!el) return; downEl = null;
  setTimeout(() => el.classList.remove('is-down'), Math.max(0, 140 - (performance.now() - downAt)));
};
['pointerup', 'pointercancel', 'dragstart'].forEach(t => document.addEventListener(t, release, {passive: true}));

/* ---------- 3. Lentilles des sélecteurs ---------- */
function placeLens(group, animate){
  const lens = group.querySelector(':scope > .lens'), on = group.querySelector(':scope > .on');
  if (!lens) return;
  if (!on || !group.offsetWidth) { lens.style.opacity = '0'; return; }
  const t = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`;
  if (!animate || reduce.matches) { lens.style.transition = 'none'; requestAnimationFrame(() => lens.style.transition = ''); }
  else if (lens.style.transform && lens.style.transform !== t) {
    group.setAttribute('data-moving', ''); clearTimeout(group._lgT);
    group._lgT = setTimeout(() => group.removeAttribute('data-moving'), 320);
  }
  Object.assign(lens.style, {opacity: '1', transform: t, width: on.offsetWidth + 'px', height: on.offsetHeight + 'px'});
}
function lensify(group){
  if (group._lg) return; group._lg = true;
  const lens = document.createElement('i'); lens.className = 'lens'; lens.setAttribute('aria-hidden', 'true');
  group.prepend(lens);
  new MutationObserver(() => placeLens(group, true)).observe(group, {subtree: true, attributes: true, attributeFilter: ['class']});
  placeLens(group, false);
}
const lensRO = typeof ResizeObserver === 'function' ? new ResizeObserver(es => es.forEach(e => placeLens(e.target, false))) : null;

/* ---------- 4. Interrupteurs ---------- */
document.addEventListener('change', e => {
  const i = e.target; if (!i.matches?.('.sw input')) return;
  i.classList.remove('x'); void i.offsetWidth; i.classList.add('x');
  setTimeout(() => i.classList.remove('x'), 520);
});

/* ---------- Démarrage + éléments ajoutés plus tard (chips, toasts, tutoriel) ---------- */
function boot(){
  document.querySelectorAll('[data-lens]').forEach(g => { lensify(g); lensRO?.observe(g); });
  scan();
  new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { scan(n.parentNode || n); } })
    .observe(document.body, {childList: true, subtree: true});
  lowGlass.addEventListener?.('change', () => location.reload());
}
document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', boot) : boot();
