// Rekenregels en gegevensformaat, zonder schermcode zodat ze los te testen zijn.

export const COLORS = [
  ['Rood', '#ec4647'], ['Oranje', '#f47230'], ['Geel', '#f2a600'], ['Groen', '#008a17'], ['Turquoise', '#00b894'],
  ['Blauw', '#257de0'], ['Paars', '#6a4ce2'], ['Roze', '#ee7fac'], ['Bruin', '#7a4a2b'], ['Zwart', '#33272a'],
];
export const GOAL = { min: 500, max: 5000, step: 100, start: 2000 };
export const SIZE = { min: 10, max: 2000 };
export const NAME_MAX = 24;

const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const timeKey = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const toDate = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
export const shiftDay = (key, n) => { const d = toDate(key); return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };

export function emptyData() {
  return {
    version: 1,
    goals: [], // [{ from: 'JJJJ-MM-DD', ml }], oplopend; een doel geldt vanaf die dag
    drinks: [{ name: 'Water', color: '#257de0' }, { name: 'Cola zero', color: '#33272a' }],
    sizes: [100, 250],
    log: [], // naam en kleur staan bij elk drankje, zodat een verwijderde drank in de geschiedenis blijft
    last: null,
    backupAt: null,
  };
}

export function goalOn(data, day) {
  let ml = data.goals[0]?.ml ?? GOAL.start;
  for (const g of data.goals) if (g.from <= day) ml = g.ml;
  return ml;
}

export function withGoal(data, today, ml) {
  const value = Math.max(GOAL.min, Math.min(GOAL.max, ml));
  return { ...data, goals: [...data.goals.filter((g) => g.from < today), { from: today, ml: value }] };
}

export function totals(data) {
  const map = new Map();
  for (const e of data.log) map.set(e.day, (map.get(e.day) ?? 0) + e.ml);
  return map;
}

// Afgeronde 100% zou "gehaald" suggereren terwijl er nog iets ontbreekt, dus naar beneden afronden.
export const percent = (total, goal) => Math.floor((total / goal) * 100);

export function dayEntries(data, day) {
  return data.log.filter((e) => e.day === day).sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : a.id - b.id));
}

export function perDrink(entries) {
  const map = new Map();
  for (const e of entries) {
    const m = map.get(e.name) ?? { name: e.name, color: e.color, ml: 0 };
    m.ml += e.ml;
    map.set(e.name, m);
  }
  return [...map.values()].sort((a, b) => b.ml - a.ml);
}

export const firstDay = (data) => data.log.reduce((min, e) => (min === null || e.day < min ? e.day : min), null);

// Een maand telt vanaf de eerste dag met een drankje. Vandaag telt pas mee als het doel gehaald is.
export function monthDays(data, year, month, today, sums = totals(data), start = firstDay(data)) {
  const n = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: n }, (_, i) => {
    const day = dayKey(new Date(year, month, i + 1));
    const total = sums.get(day) ?? 0, goal = goalOn(data, day), hit = total >= goal;
    const active = start !== null && day >= start && day <= today;
    return { day, total, goal, hit: active && hit, active, counts: active && (day < today || hit) };
  });
}

export function monthStats(days) {
  const c = days.filter((d) => d.counts), hit = c.filter((d) => d.hit).length;
  return {
    n: c.length, hit,
    pct: c.length ? Math.round((hit / c.length) * 100) : 0,
    avg: c.length ? Math.round(c.reduce((a, d) => a + d.total, 0) / c.length) : 0,
  };
}

const isDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && dayKey(toDate(s)) === s;
const isTime = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const isColor = (s) => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);
const isName = (s) => typeof s === 'string' && s.trim() !== '' && s.length <= NAME_MAX;
const isMl = (n, r) => Number.isInteger(n) && n >= r.min && n <= r.max;

// Geeft schone gegevens terug, of gooit een fout als het geen geldig bestand is.
export function parseData(text) {
  const raw = JSON.parse(text);
  const list = (v, ok) => { if (!Array.isArray(v) || !v.every(ok)) throw new Error('ongeldig'); return v; };
  if (raw?.version !== 1) throw new Error('ongeldig');
  const drinks = list(raw.drinks, (d) => isName(d?.name) && isColor(d.color)).map(({ name, color }) => ({ name, color }));
  const sizes = [...new Set(list(raw.sizes, (s) => isMl(s, SIZE)))].sort((a, b) => a - b);
  if (!drinks.length || !sizes.length) throw new Error('ongeldig');
  const last = raw.last && isName(raw.last.name) && isMl(raw.last.ml, SIZE) ? { name: raw.last.name, ml: raw.last.ml } : null;
  return {
    version: 1, drinks, sizes, last,
    goals: list(raw.goals, (g) => isDay(g?.from) && isMl(g.ml, GOAL)).map(({ from, ml }) => ({ from, ml })).sort((a, b) => (a.from < b.from ? -1 : 1)),
    log: list(raw.log, (e) => isDay(e?.day) && isTime(e.t) && isName(e.name) && isColor(e.color) && isMl(e.ml, SIZE))
      .map(({ day, t, name, color, ml }, i) => ({ id: i + 1, day, t, name, color, ml })),
    backupAt: isDay(raw.backupAt) ? raw.backupAt : null,
  };
}
