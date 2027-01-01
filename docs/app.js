import * as L from './logic.js';
import * as R from './reminders.js';

const KEY = 'hydro-v1';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const nl = (n) => n.toLocaleString('nl-NL');
const ml = (n) => `${nl(n)}\u00a0ml`;
const count = (n) => `${nl(n)} ${n === 1 ? 'drankje' : 'drankjes'}`;
const fmt = (key, opts) => L.toDate(key).toLocaleDateString('nl-NL', opts);
const LONG = { weekday: 'long', day: 'numeric', month: 'long' };
const today = () => L.dayKey(new Date());

let loadError = false;
let data = load();
// sel = null betekent vandaag, zodat de app na middernacht vanzelf op de nieuwe dag staat
const ui = { tab: 'vandaag', sel: null, mode: 'dag', month: 0, hit: null, sheet: null };
let shownDay = today();
let toastTimer;

function load() {
  try {
    const text = localStorage.getItem(KEY);
    if (text === null) return L.emptyData();
    try { return L.parseData(text); } catch {
      localStorage.setItem(`${KEY}-onleesbaar`, text); // niet weggooien: mogelijk nog te herstellen
      loadError = true;
      return L.emptyData();
    }
  } catch { loadError = true; return L.emptyData(); }
}

// Bewaart eerst en toont daarna pas, zodat het scherm nooit iets laat zien wat niet is opgeslagen.
function save(next) {
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {
    toast('Bewaren is niet gelukt. Is er nog ruimte op je iPhone?');
    return false;
  }
  data = next;
  R.sync(data);
  return true;
}

const selDay = () => ui.sel ?? today();
const currentDrink = () => data.drinks.find((d) => d.name === ui.drink) ?? data.drinks.find((d) => d.name === data.last?.name) ?? data.drinks[0];
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

// ---- Tekeningen ----
const GLASS = 'M5 3H27L23.5 31H8.5Z';
function glass(size, color, w) {
  const f = Math.max(0.2, Math.min(0.92, size / 380)), y = 31 - 28 * f, k = 3.5 * f;
  return `<svg width="${w}" height="${Math.round(w * 1.06)}" viewBox="0 0 32 34" aria-hidden="true"><path d="${GLASS}" fill="#fff"/><path d="M${8.5 - k} ${y}H${23.5 + k}L23.5 31H8.5Z" fill="${color}"/><path d="${GLASS}" fill="none" stroke="#0b2545" stroke-width="2" stroke-linejoin="round"/></svg>`;
}
const icon = (d, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 22 22" aria-hidden="true"><path d="${d}"/></svg>`;
const arc = (r, len, start, color, w, c) => `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${color}" stroke-width="${w}" stroke-dasharray="${len} ${2 * Math.PI * r}" stroke-dashoffset="${-start}" transform="rotate(-90 ${c} ${c})"/>`;

// ---- Schermen ----
function viewToday() {
  const now = today(), day = selDay(), sums = L.totals(data), entries = L.dayEntries(data, day);
  const total = sums.get(day) ?? 0, goal = L.goalOn(data, day), pct = L.percent(total, goal), span = Math.max(total, goal), C = 2 * Math.PI * 118;
  const parts = L.perDrink(entries);
  let run = 0;
  const arcs = parts.map((p) => { const len = (p.ml / span) * C, s = arc(118, Math.max(1, len - (parts.length > 1 || total < goal ? 4 : 0)), run, p.color, 28, 134); run += len; return s; }).join('');
  const week = [-6, -5, -4, -3, -2, -1, 0].map((o) => {
    const k = L.shiftDay(now, o), t = sums.get(k) ?? 0, g = L.goalOn(data, k), ok = t >= g;
    return `<button data-act="day" data-arg="${k}" aria-pressed="${k === day}" aria-label="${fmt(k, LONG)}, ${L.percent(t, g)}%">${fmt(k, { weekday: 'short' }).slice(0, 2)}
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13" fill="${ok ? '#0b5fd0' : 'none'}" stroke="#d5e3f2" stroke-width="4"/>${t ? arc(13, Math.min(1, t / g) * 2 * Math.PI * 13, 0, '#0b5fd0', 4, 16) : ''}${ok ? '<path d="M10.5 16.5l3.8 3.8 7.4-8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' : ''}</svg></button>`;
  }).join('');
  const title = day === now ? 'Vandaag' : day === L.shiftDay(now, -1) ? 'Gisteren' : fmt(day, LONG);
  const last = data.last && data.drinks.some((d) => d.name === data.last.name) ? data.last : null;
  return `<h1 class="day">${title}</h1><div class="week">${week}</div>
    ${day === now ? '' : '<button class="back" data-act="now">Naar vandaag</button>'}
    <div class="ring"><svg viewBox="0 0 268 268" role="img" aria-label="${pct}% van je doel${parts.length ? ': ' + esc(parts.map((p) => `${p.name} ${ml(p.ml)}`).join(', ')) : ''}"><circle cx="134" cy="134" r="118" fill="none" stroke="#e4edf7" stroke-width="28"/>${arcs}</svg>
      <div><strong class="${pct > 999 ? 'long' : ''}">${pct}%</strong><b>${ml(total)}</b><span>van ${ml(goal)}</span><em>${total >= goal ? 'Doel gehaald!' : `nog ${ml(goal - total)}`}</em></div></div>
    <div class="row"><button class="main" data-act="add">Drankje toevoegen</button>
      ${last ? `<button class="again" data-act="again" aria-label="Nog een keer ${ml(last.ml)} ${esc(last.name)}">+ ${ml(last.ml)}<span>${esc(last.name)}</span></button>` : ''}</div>
    <h2 class="log">Gedronken</h2>
    ${entries.length ? entries.reverse().map((e) => `<button class="entry" data-act="edit" data-arg="${e.id}" aria-label="${esc(e.name)}, ${ml(e.ml)}, ${e.t}. Aanpassen">${glass(e.ml, e.color, 30)}<span>${esc(e.name)}</span><b>${ml(e.ml)}</b><time>${e.t}</time></button>`).join('') : '<p class="soft">Nog niets. Voeg je eerste glas toe.</p>'}`;
}

function viewCharts() {
  const now = today(), base = L.toDate(now), sums = L.totals(data), start = L.firstDay(data);
  const month = (offset) => { const d = new Date(base.getFullYear(), base.getMonth() + offset, 1); return { key: L.dayKey(d), days: L.monthDays(data, d.getFullYear(), d.getMonth(), now, sums, start) }; };
  const byDay = ui.mode === 'dag';
  let bars, grid, title, readout, open = '', stats, nav = ['', ''];
  if (byDay) {
    const { key, days } = month(ui.month), s = L.monthStats(days);
    const max = Math.ceil((Math.max(...days.map((d) => Math.max(d.total, d.goal))) * 1.02) / 1000) * 1000, step = max > 4000 ? Math.ceil(max / 4000) * 1000 : 1000;
    grid = []; for (let v = 0; v <= max; v += step) grid.push([(v / max) * 100, v ? `${nl(v / 1000)} l` : '0']);
    bars = days.map((d, i) => ({ h: (d.total / max) * 100, hit: d.hit, goal: (d.goal / max) * 100, off: d.day > now, tick: i % 7 ? '' : i + 1, label: `${fmt(d.day, LONG)}: ${ml(d.total)} van ${ml(d.goal)}` }));
    const h = ui.hit !== null && days[ui.hit]?.day <= now ? days[ui.hit] : null;
    title = fmt(key, { month: 'long', year: 'numeric' });
    readout = h ? `${fmt(h.day, LONG)}: ${ml(h.total)} van ${ml(h.goal)}, ${L.percent(h.total, h.goal)}%` : 'Tik op een dag om te zien hoeveel je dronk.';
    if (h) open = `<button class="second" data-act="open-day" data-arg="${h.day}">Deze dag bekijken</button>`;
    stats = [[`${s.hit} van ${s.n}`, 'dagen doel gehaald'], [ml(s.avg), 'gemiddeld per dag']];
    const more = start !== null && start < key;
    nav = [`<button class="square" data-act="month" data-arg="-1" aria-label="Vorige maand" ${more ? '' : 'disabled'}>${icon('M13.5 5L7.5 11l6 6')}</button>`,
      `<button class="square" data-act="month" data-arg="1" aria-label="Volgende maand" ${ui.month < 0 ? '' : 'disabled'}>${icon('M8.5 5l6 6-6 6')}</button>`];
  } else {
    const ms = Array.from({ length: 12 }, (_, i) => { const m = month(i - 11); return { key: m.key, ...L.monthStats(m.days) }; });
    grid = [[0, '0%'], [50, '50%'], [100, '100%']];
    bars = ms.map((m) => ({ h: m.pct, hit: true, goal: null, off: false, tick: fmt(m.key, { month: 'short' })[0].toUpperCase(), label: `${fmt(m.key, { month: 'long', year: 'numeric' })}: doel gehaald op ${m.hit} van ${m.n} dagen` }));
    const h = ui.hit !== null ? ms[ui.hit] : null, n = ms.reduce((a, m) => a + m.n, 0), hits = ms.reduce((a, m) => a + m.hit, 0), best = ms.reduce((a, m) => (m.pct > a.pct ? m : a));
    title = 'Laatste 12 maanden';
    readout = h ? (h.n ? `${fmt(h.key, { month: 'long', year: 'numeric' })}: doel gehaald op ${h.hit} van ${h.n} dagen, ${h.pct}%` : `${fmt(h.key, { month: 'long', year: 'numeric' })}: geen gegevens`) : 'Deel van de dagen waarop je je doel haalde.';
    stats = [[`${n ? Math.round((hits / n) * 100) : 0}%`, 'van alle dagen gehaald'], best.pct ? [`${best.pct}%`, `beste maand: ${fmt(best.key, { month: 'long' })}`] : ['–', 'beste maand']];
  }
  return `<h1>Haal ik mijn doel?</h1>
    <div class="switch">${[['dag', 'Per dag'], ['maand', 'Per maand']].map(([id, t]) => `<button data-act="mode" data-arg="${id}" aria-pressed="${ui.mode === id}">${t}</button>`).join('')}</div>
    <div class="card"><div class="month">${nav[0]}<h2>${title}</h2>${nav[1]}</div><p class="readout" aria-live="polite">${readout}</p>
      <div class="plot"><div class="area">${grid.map(([p]) => `<i style="bottom:${p}%"></i>`).join('')}<div class="bars ${byDay ? '' : 'wide'}">${bars.map((b, i) => `<button data-act="bar" data-arg="${i}" aria-pressed="${ui.hit === i}" aria-label="${b.label}" ${b.off ? 'disabled' : ''}><span class="${b.hit ? 'hit' : ''}" style="height:${b.h}%"></span>${b.goal === null ? '' : `<i style="bottom:${b.goal}%"></i>`}</button>`).join('')}</div></div>
        <div class="axis">${grid.map(([p, t]) => `<span style="bottom:${p}%">${t}</span>`).join('')}</div></div>
      <div class="ticks" aria-hidden="true">${bars.map((b) => `<span>${b.tick}</span>`).join('')}</div>
      ${byDay ? '<div class="legend"><span><i></i>Gehaald</span><span><i class="miss"></i>Niet gehaald</span><span><i class="goal"></i>Doel</span></div>' : ''}${open}</div>
    <div class="stats">${stats.map(([a, b]) => `<div><b>${a}</b>${b}</div>`).join('')}</div>
    ${start === null ? '<p class="soft">Zodra je drankjes toevoegt, vullen de grafieken zich.</p>' : ''}`;
}

const stepper = () => {
  const g = L.goalOn(data, today());
  return `<div class="stepper"><button class="square" data-act="goal" data-arg="-1" aria-label="100 ml minder" ${g <= L.GOAL.min ? 'disabled' : ''}>${icon('M4 11h14')}</button><b aria-live="polite">${ml(g)}</b><button class="square" data-act="goal" data-arg="1" aria-label="100 ml meer" ${g >= L.GOAL.max ? 'disabled' : ''}>${icon('M4 11h14M11 4v14')}</button></div><button class="second" data-act="own-goal">Zelf een doel invullen</button>`;
};

function viewSettings() {
  const rows = (list, act, art, label) => list.map((x, i) => `<div class="item">${art(x)}<span>${esc(label(x))}</span><button data-act="${act}" data-arg="${i}" aria-label="${esc(label(x))} verwijderen" ${list.length < 2 ? 'disabled' : ''}>Verwijder</button></div>`).join('');
  return `<h1>Instellen</h1>
    <div class="card"><h2>Mijn dagdoel</h2>${stepper()}<p class="soft">Een nieuw doel geldt vanaf vandaag. Eerdere dagen houden hun oude doel.</p></div>
    ${R.available ? reminderCard() : ''}
    <div class="card"><h2>Mijn dranken</h2>${rows(data.drinks, 'del-drink', (d) => `<i class="dot" style="background:${d.color}"></i>`, (d) => d.name)}<button class="second" data-act="new-drink">Eigen drank toevoegen</button></div>
    <div class="card"><h2>Mijn glazen</h2>${rows(data.sizes, 'del-size', (s) => glass(s, '#257de0', 26), ml)}<button class="second" data-act="new-size">Eigen glas toevoegen</button></div>
    <div class="card"><h2>Back-up</h2><p class="soft">Je gegevens staan alleen op dit toestel. Maak af en toe een back-up en bewaar die in Bestanden of iCloud Drive.</p>
      <p class="soft"><b>${data.backupAt ? `Laatste back-up: ${fmt(data.backupAt, { day: 'numeric', month: 'long', year: 'numeric' })}` : 'Nog geen back-up gemaakt'}</b></p>
      <button class="second" data-act="backup">Back-up maken</button><button class="second" data-act="restore">Back-up terugzetten</button></div>
    ${standalone() ? '' : `<div class="card"><h2>Op je beginscherm</h2>${installSteps()}</div>`}`;
}
const clock = (min) => `${Math.floor(min / 60)}.${String(min % 60).padStart(2, '0')}`;
function reminderCard() {
  const plan = L.reminderPlan(L.goalOn(data, today())), on = R.isOn();
  let body;
  if (!R.supported()) body = standalone() ? '<p class="soft">Dit toestel ondersteunt geen meldingen. Op een iPhone heb je iOS 16.4 of nieuwer nodig.</p>' : '<p class="soft">Meldingen werken alleen in de app op je beginscherm.</p>';
  else if (R.blocked()) body = '<p class="soft">Meldingen staan uit voor Hydro. Zet ze aan in de app Instellingen van je iPhone, bij Meldingen, en open Hydro opnieuw.</p>';
  else body = `<button class="second" data-act="remind" ${ui.busy ? 'disabled' : ''}>${ui.busy ? 'Even geduld' : on ? 'Herinneringen uitzetten' : 'Herinneringen aanzetten'}</button>`;
  return `<div class="card"><h2>Herinneringen</h2>
    <p class="soft">${plan.length} momenten per dag van ongeveer ${ml(Math.round(plan[0].due / 10) * 10)}: ${plan.map((p) => clock(p.min)).join(', ')} uur.</p>
    <p class="soft">Heb je al genoeg gedronken, dan sla ik een moment over. Je drankjes blijven op je iPhone; alleen de tijden en het meldingsadres van je iPhone gaan naar de meldingsdienst.</p>${body}</div>`;
}
const installSteps = () => `<ol><li>Open deze pagina in Safari.</li><li>Tik op de deelknop.</li><li>Kies <b>Zet op beginscherm</b>.</li><li>Open de app daarna altijd via het pictogram.</li></ol>`;

const TABS = [['vandaag', 'Vandaag', 'M11 2.5C7.5 7.3 5 10.3 5 13.5a6 6 0 0 0 12 0C17 10.3 14.5 7.3 11 2.5Z', viewToday], ['grafieken', 'Grafieken', 'M4 18v-5M11 18V4M18 18V9', viewCharts], ['instellen', 'Instellen', 'M3 7h8M16 7h3M13.5 4.5v5M3 15h3M11 15h8M8.5 12.5v5', viewSettings]];

// ---- Panelen ----
const SHEETS = {
  welcome: () => ['Welkom', `${isIos() && !standalone() ? `<h3>Zet de app eerst op je beginscherm</h3><p>Doe dit voordat je begint. Wat je hier in Safari invult, komt niet mee naar de app op je beginscherm.</p>${installSteps()}` : ''}
    <h3 class="gap">Hoeveel wil je per dag drinken?</h3>${stepper()}<p class="soft">Je kunt dit later aanpassen bij Instellen.</p><button class="main gap" data-act="start">Beginnen</button>`],
  pick: () => {
    const e = data.log.find((x) => x.id === ui.sheet.edit), cur = e ?? currentDrink();
    return [e ? 'Drankje aanpassen' : 'Drankje toevoegen', `<h3>Wat drink je?</h3><div class="chips">${data.drinks.map((d) => `<button data-act="chip" data-arg="${esc(d.name)}" aria-pressed="${d.name === cur.name}"><i class="dot" style="background:${d.color}"></i>${esc(d.name)}</button>`).join('')}<button class="own" data-act="new-drink">Eigen drank</button></div>
      <h3>${e ? 'Welk glas?' : 'Tik op je glas om toe te voegen'}</h3><div class="tiles">${data.sizes.map((s) => `<button data-act="tile" data-arg="${s}" ${e ? `aria-pressed="${e.ml === s}"` : ''} aria-label="${ml(s)} ${esc(cur.name)}">${glass(s, cur.color, 44)}${ml(s)}</button>`).join('')}<button class="own" data-act="new-size">Eigen glas</button></div>
      ${e ? `<div class="gap"><label for="time">Tijd</label><input id="time" type="time" value="${e.t}"></div><div class="row gap"><button class="danger" data-act="remove">Verwijderen</button><button class="main" data-act="close">Klaar</button></div>` : ''}`];
  },
  drink: () => ['Eigen drank', `<label for="name">Naam</label><input id="name" type="text" maxlength="${L.NAME_MAX}" autocomplete="off" placeholder="Bijvoorbeeld thee"><p class="soft" id="hint"></p><h3 class="gap">Kleur in de ring</h3><div class="swatches">${L.COLORS.map(([n, c]) => `<button data-act="color" data-arg="${c}" aria-label="${n}" aria-pressed="${ui.sheet.color === c}" style="background:${c}"></button>`).join('')}</div><button class="main gap" id="ok" data-act="save-drink" disabled>Drank bewaren</button>`],
  size: () => ['Eigen glas', `<label for="ml">Inhoud in ml</label><input id="ml" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="Bijvoorbeeld 300"><p class="soft" id="hint">Tussen ${L.SIZE.min} en ${nl(L.SIZE.max)} ml.</p><button class="main gap" id="ok" data-act="save-size" disabled>Glas bewaren</button>`],
  goal: () => ['Mijn dagdoel', `<label for="goal-ml">Doel per dag in ml</label><input id="goal-ml" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="Bijvoorbeeld 2250"><p class="soft">Tussen ${nl(L.GOAL.min)} en ${nl(L.GOAL.max)} ml.</p><button class="main gap" id="ok" data-act="save-goal" disabled>Doel bewaren</button>`],
  restore: () => { const d = ui.sheet.data; return ['Back-up terugzetten', `<p>In deze back-up: ${count(d.log.length)}${d.log.length ? `, van ${fmt(L.firstDay(d), { day: 'numeric', month: 'long', year: 'numeric' })} tot en met ${fmt(d.log.reduce((a, e) => (e.day > a ? e.day : a), ''), { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}.</p><p><b>Dit vervangt alles wat nu in de app staat</b> (${count(data.log.length)}).</p><div class="row gap"><button class="second" data-act="close">Annuleren</button><button class="main" data-act="do-restore">Terugzetten</button></div>`]; },
};

function render() {
  shownDay = today();
  const f = document.activeElement?.dataset, tab = TABS.find((t) => t[0] === ui.tab);
  $('screen').innerHTML = tab[3]();
  document.body.classList.toggle('tinted', ui.tab !== 'vandaag');
  $('nav').innerHTML = TABS.map(([id, t, d]) => `<button data-act="tab" data-arg="${id}" ${ui.tab === id ? 'aria-current="page"' : ''}>${icon(d, 26)}${t}</button>`).join('');
  if (!ui.sheet) focusAgain(document, f);
}
// Na opnieuw tekenen blijft de focus op dezelfde knop, voor VoiceOver en toetsenbord.
function focusAgain(root, f) {
  if (f?.act) [...root.querySelectorAll(`[data-act="${f.act}"]`)].find((b) => b.dataset.arg === f.arg)?.focus({ preventScroll: true });
}
function renderSheet(fresh) {
  const el = $('sheet');
  if (!ui.sheet) { if (el.open) el.close(); return; }
  const f = document.activeElement?.dataset, [title, body] = SHEETS[ui.sheet.name]();
  el.innerHTML = `<header><h2 id="sheet-title" tabindex="-1" autofocus>${title}</h2>${ui.sheet.name === 'welcome' ? '' : `<button class="close" data-act="close" aria-label="Sluiten">${icon('M5 5l12 12M17 5L5 17', 20)}</button>`}</header>${body}`;
  if (!el.open) el.showModal();
  if (fresh) { el.scrollTop = 0; $('sheet-title').focus(); } else focusAgain(el, f);
}
function openSheet(sheet) { ui.sheet = sheet; hideToast(); renderSheet(true); }
function closeSheet() { const back = ui.sheet?.back ?? null; ui.sheet = back; renderSheet(true); if (!back) render(); }

// Vraag in de stijl van een iOS-melding, boven een eventueel open paneel. Alleen de knoppen (of Escape) sluiten hem, net als op iOS.
let onConfirm = null;
function askDelete(title, what, action) {
  onConfirm = action;
  const el = $('confirm');
  el.innerHTML = `<h2 id="confirm-title" tabindex="-1" autofocus>${esc(title)}</h2><p id="confirm-text">Weet je zeker dat je ${esc(what)} wilt verwijderen?</p><div><button data-act="confirm-no">Annuleer</button><button data-act="confirm-yes">Verwijder</button></div>`;
  if (!el.open) el.showModal();
}

function hideToast() { clearTimeout(toastTimer); $('toast').innerHTML = ''; }
function toast(text) {
  hideToast();
  $('toast').innerHTML = `<div><span>${esc(text)}</span></div>`;
  toastTimer = setTimeout(hideToast, 7000);
}

// ---- Handelingen ----
const newId = () => data.log.reduce((a, e) => Math.max(a, e.id), 0) + 1;
function addEntry(drink, size) {
  const day = selDay();
  const e = { id: newId(), day, t: day === today() ? L.timeKey(new Date()) : '12:00', name: drink.name, color: drink.color, ml: size };
  if (!save({ ...data, log: [...data.log, e], last: { name: drink.name, ml: size } })) return;
  ui.sheet = null; ui.drink = drink.name;
  renderSheet(); render(); scrollTo(0, 0);
  toast(`${ml(size)} ${drink.name.toLowerCase()} toegevoegd`);
}
function change(patch) {
  save({ ...data, log: data.log.map((e) => (e.id === ui.sheet.edit ? { ...e, ...patch } : e)) });
}
const typedName = () => $('name').value.trim().replace(/\s+/g, ' ');
const typedMl = (id = 'ml') => (/^\d+$/.test($(id).value.trim()) ? Number($(id).value) : NaN);
const nameTaken = (n) => data.drinks.some((d) => d.name.toLowerCase() === n.toLowerCase());
const mlOk = (n, range = L.SIZE) => n >= range.min && n <= range.max;

async function backup() {
  const day = today(), next = { ...data, backupAt: day };
  const file = new File([JSON.stringify(next)], `hydro-${day}.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (e) {
      if (e.name !== 'AbortError') toast('De back-up is niet gelukt. Probeer het nog eens.');
      return;
    }
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  if (save({ ...data, backupAt: day })) render();
}
function restore() {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = '.json,application/json'; input.id = 'file';
  document.body.append(input); // iOS negeert een bestandskiezer die niet in de pagina staat
  input.addEventListener('cancel', () => input.remove());
  input.addEventListener('change', async () => {
    const file = input.files[0];
    input.remove();
    try { openSheet({ name: 'restore', data: L.parseData(await file.text()) }); } catch { toast('Dit is geen geldige back-up van de Hydro.'); }
  });
  input.click();
}

const ACTS = {
  tab: (a) => { ui.tab = a; ui.hit = null; if (a === 'vandaag') ui.sel = null; render(); scrollTo(0, 0); },
  day: (a) => { ui.sel = a === today() ? null : a; render(); },
  now: () => { ui.sel = null; render(); },
  'open-day': (a) => { ui.tab = 'vandaag'; ui.sel = a === today() ? null : a; render(); scrollTo(0, 0); },
  mode: (a) => { ui.mode = a; ui.hit = null; render(); },
  month: (a) => { ui.month += Number(a); ui.hit = null; render(); },
  bar: (a) => { ui.hit = Number(a); render(); },
  add: () => openSheet({ name: 'pick' }),
  again: () => addEntry(data.drinks.find((d) => d.name === data.last.name), data.last.ml),
  edit: (a) => openSheet({ name: 'pick', edit: Number(a) }),
  chip: (a) => { const d = data.drinks.find((x) => x.name === a); if (ui.sheet.edit) change({ name: d.name, color: d.color }); else ui.drink = d.name; renderSheet(); },
  tile: (a) => { if (ui.sheet.edit) { change({ ml: Number(a) }); renderSheet(); } else addEntry(currentDrink(), Number(a)); },
  remove: () => {
    const e = data.log.find((x) => x.id === ui.sheet.edit);
    askDelete('Drankje verwijderen?', `${ml(e.ml)} ${e.name.toLowerCase()} van ${e.t} uur`, () => { if (save({ ...data, log: data.log.filter((x) => x.id !== e.id) })) closeSheet(); });
  },
  'confirm-no': () => $('confirm').close(),
  'confirm-yes': () => { $('confirm').close(); onConfirm(); },
  close: closeSheet,
  goal: (a) => { const t = today(); if (save(L.withGoal(data, t, L.goalOn(data, t) + Number(a) * L.GOAL.step))) { if (ui.sheet) renderSheet(); render(); } },
  'own-goal': () => openSheet({ name: 'goal', back: ui.sheet }),
  'save-goal': () => { const n = typedMl('goal-ml'); if (mlOk(n, L.GOAL) && save(L.withGoal(data, today(), n))) closeSheet(); },
  start: () => { const t = today(); if (save(L.withGoal(data, t, L.goalOn(data, t)))) closeSheet(); navigator.storage?.persist?.().catch(() => {}); },
  'new-drink': () => openSheet({ name: 'drink', color: L.COLORS.find(([, c]) => !data.drinks.some((d) => d.color === c))?.[1] ?? L.COLORS[0][1], back: ui.sheet }),
  'new-size': () => openSheet({ name: 'size', back: ui.sheet }),
  color: (a) => { ui.sheet.color = a; for (const b of document.querySelectorAll('[data-act=color]')) b.setAttribute('aria-pressed', b.dataset.arg === a); },
  'save-drink': () => {
    const name = typedName(); if (!name || nameTaken(name)) return;
    const d = { name, color: ui.sheet.color }; if (!save({ ...data, drinks: [...data.drinks, d] })) return;
    const back = ui.sheet.back; closeSheet();
    if (back) ACTS.chip(name);
  },
  'save-size': () => { const n = typedMl(); if (!mlOk(n) || data.sizes.includes(n)) return; if (save({ ...data, sizes: [...data.sizes, n].sort((a, b) => a - b) })) closeSheet(); },
  'del-drink': (a) => { const d = data.drinks[a]; askDelete('Drank verwijderen?', d.name, () => { if (save({ ...data, drinks: data.drinks.filter((x) => x !== d) })) render(); }); },
  'del-size': (a) => { const s = data.sizes[a]; askDelete('Glas verwijderen?', `het glas van ${ml(s)}`, () => { if (save({ ...data, sizes: data.sizes.filter((x) => x !== s) })) render(); }); },
  backup, restore,
  remind: async () => {
    const on = R.isOn();
    ui.busy = true;
    const work = on ? R.turnOff() : R.turnOn(data); // meteen starten: iOS vraagt alleen toestemming direct na een tik
    render();
    const ok = await work.catch(() => false);
    ui.busy = false; render();
    toast(on ? 'Herinneringen staan uit' : ok ? 'Herinneringen staan aan. Je krijgt zo een eerste melding als proef.' : R.blocked() ? 'Hydro mag geen meldingen sturen' : 'Aanzetten is niet gelukt. Heb je internet?');
  },
  'do-restore': () => { if (save(ui.sheet.data)) { ui.sel = null; ui.month = 0; closeSheet(); toast('Je back-up is teruggezet'); } },
};

document.addEventListener('click', (e) => {
  if (e.target === $('sheet') && ui.sheet?.name !== 'welcome') { // tik naast het paneel
    const r = $('sheet').getBoundingClientRect();
    if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right) closeSheet();
    return;
  }
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) ACTS[b.dataset.act](b.dataset.arg);
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'name') { const n = typedName(), dup = nameTaken(n); $('ok').disabled = !n || dup; $('hint').textContent = dup ? 'Deze drank heb je al.' : ''; }
  if (e.target.id === 'ml') { const n = typedMl(), dup = data.sizes.includes(n); $('ok').disabled = !mlOk(n) || dup; $('hint').textContent = dup ? 'Dit glas heb je al.' : `Tussen ${L.SIZE.min} en ${nl(L.SIZE.max)} ml.`; }
  if (e.target.id === 'goal-ml') $('ok').disabled = !mlOk(typedMl('goal-ml'), L.GOAL);
  if (e.target.id === 'time' && e.target.value) change({ t: e.target.value.slice(0, 5) });
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && ['name', 'ml', 'goal-ml'].includes(e.target.id)) { e.preventDefault(); $('ok').click(); } }); // anders tikt Enter ook de knop aan die daarna de focus krijgt
$('sheet').addEventListener('cancel', (e) => { e.preventDefault(); if (ui.sheet?.name !== 'welcome') closeSheet(); });
document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false }); // iOS negeert soms het zoomverbod in de viewport

// Nieuwe dag, of gegevens gewijzigd in een ander tabblad
const refresh = () => { if (shownDay !== today()) { ui.month = 0; ui.hit = null; hideToast(); render(); } };
setInterval(refresh, 30000);
addEventListener('storage', (e) => { if (e.key === KEY) { data = load(); ui.sheet = null; $('confirm').close(); hideToast(); renderSheet(); render(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(); R.sync(data); navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {}); } });

render();
if (!data.goals.length) openSheet({ name: 'welcome' });
if (loadError) toast('Je gegevens konden niet worden gelezen. Zet bij Instellen een back-up terug.');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
R.sync(data);
addEventListener('online', () => R.sync(data));
