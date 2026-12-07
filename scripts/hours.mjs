import opening_hours from 'opening_hours';
import { ymd } from '../js/core.js';

const DAYS_AHEAD = 28;
/* ---------- 2. Horaires : précalcul sur 4 semaines ---------- */
const midnight = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const minutesFrom = (day, date) => Math.round((midnight(date) - day) / 864e5) * 1440 + date.getHours() * 60 + date.getMinutes();

export function parseHours(raw, lat, lon){
  const oh = new opening_hours(raw, {lat, lon, address:{country_code:'fr', state:'Pays de la Loire'}}, {tag_key:'opening_hours'});
  const start = midnight(new Date()), end = new Date(start); end.setDate(end.getDate() + DAYS_AHEAD);
  const perDay = Array.from({length: DAYS_AHEAD}, () => []);
  const dayIdx = d => Math.round((midnight(d) - start) / 864e5);
  for (const [a, b, unknown] of oh.getOpenIntervals(start, end)) {
    // découpe à chaque minuit…
    const pieces = [];
    for (let cur = new Date(a); cur < b; ) {
      const next = midnight(cur); next.setDate(next.getDate() + 1);
      const stop = b < next ? b : next, i = dayIdx(cur);
      const p = [cur.getHours() * 60 + cur.getMinutes(), stop === next ? 1440 : stop.getHours() * 60 + stop.getMinutes(), i];
      if (unknown) p.push(1);
      if (i >= 0 && i < DAYS_AHEAD && p[1] > p[0]) pieces.push(p);
      cur = stop;
    }
    // …puis recolle « 19:00-24:00 + 00:00-02:00 » en [1140, 1560] sur le jour de départ (sauf journées pleines : 24/7)
    for (let k = 0; k < pieces.length; k++) {
      const p = pieces[k], nx = pieces[k + 1];
      if (nx && p[1] === 1440 && !(p[0] === 0) && nx[0] === 0 && nx[1] < 1440) { p[1] = 1440 + nx[1]; pieces.splice(k + 1, 1); }
      const [s, e, i, u] = p; perDay[i].push(u ? [s, e, 1] : [s, e]);
    }
  }
  // Semaine type = configuration la plus fréquente pour chaque jour de la semaine ; le reste = exceptions datées.
  const wk = [], ex = {};
  for (let w = 0; w < 7; w++) {
    const occ = perDay.map((ivs, i) => ({ivs, i})).filter(({i}) => { const d = new Date(start); d.setDate(d.getDate() + i); return (d.getDay() + 6) % 7 === w; });
    const counts = new Map();
    for (const o of occ) { const k = JSON.stringify(o.ivs); counts.set(k, (counts.get(k) || 0) + 1); }
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    wk[w] = JSON.parse(best);
    for (const o of occ) if (JSON.stringify(o.ivs) !== best) { const d = new Date(start); d.setDate(d.getDate() + o.i); ex[ymd(d)] = o.ivs; }
  }
  return Object.keys(ex).length ? {wk, ex} : {wk};
}

