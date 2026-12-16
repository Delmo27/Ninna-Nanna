'use strict';
/* =====================================================================
   NANNA - tracker sonno / pasti / cacche
   Dati: Firebase (login + Firestore). Se config.js non è compilato,
   parte in MODALITÀ PROVA con i dati solo sul telefono.
   ===================================================================== */
const VERSION = '1.3.1';
const NOTES = [ // dalla più recente
  { v: '1.3.1', t: [
    'Nuovo strumento in «Altro»: «Pisolini spezzati». Trova i pisolini che prima venivano staccati e riattaccati (con in mezzo una pausa contata come risveglio), mostra l\'anteprima e, se confermi, li unisce in un solo pisolino con i risvegli al posto delle pause.',
    'Prima dell\'unione viene scaricato in automatico un backup dei dati, e per qualche secondo compare «ANNULLA».'
  ] },
  { v: '1.3.0', t: [
    'Tasto indietro del telefono: chiude la finestra aperta, poi torna a «Oggi»; da «Oggi» chiude l\'app.',
    'Nuova sezione «Statistiche» (sostituisce «Settimana») con 6 viste: Settimana, Mese (calendario a colori), Andamenti (grafici a linee), Ritmo (giorni a confronto), Notti (tutte le notti in fila) e Obiettivi.',
    'Obiettivi con semaforo: notte con massimo 3 risvegli e pisolini senza risvegli (modificabili). Serie di notti consecutive nell\'obiettivo e percentuali.',
    'Risvegli anche nei pisolini, come per la notte: «Si è svegliato» / «Si è riaddormentato» e allattato sì/no. I pisolini con risvegli si aprono con il grafico.',
    'Nuova sezione «Cerca»: ricerche come «pisolino 2 ore», «notte meno di 3 risvegli», «secondo pisolino senza risvegli», «cacca ieri», «dentino». Ogni risultato mostra com\'è andata la notte dopo.',
    'Menu in basso a 5 voci: Oggi, Giorni, Statistiche, Cerca, Altro.'
  ] },
  { v: '1.2.0', t: [
    'Dettaglio della notte con grafico: tocca «Notte» (o un risveglio) nella cronologia, oppure «Vedi la notte» nel recap, per vedere sonno, risvegli e allattamenti lungo la notte.',
    'Nel grafico ogni risveglio ha un numero: blu se è stato allattato. Sotto trovi riepilogo e lista dei risvegli.',
    'Frecce per passare alla notte precedente o successiva, e pulsante «Modifica» per correggere.',
    'Durante la notte, in Oggi, pulsante «Vedi la notte finora».',
    'Include le novità della 1.1.1: «Mantieni l\'accesso» nel login.'
  ] },
  { v: '1.1.1', t: [
    'Login: casella «Mantieni l\'accesso» (attiva di default). Sul telefono resti dentro finché non premi Esci.',
    'L\'email dell\'ultimo accesso viene ricordata; compatibile con il salvataggio password di Android/Chrome.',
    'Richiesta al telefono di non cancellare i dati dell\'app per liberare spazio.'
  ] },
  { v: '1.1.0', t: [
    'Note del giorno (si salvano da sole), visibili anche nel recap settimanale.',
    'Suggerimento non vincolante per il prossimo pisolino o la buonanotte, calcolato sulle ultime giornate.',
    'In Oggi: da quanto tempo è sveglio.',
    'Documento per l\'assistente integrato nell\'app (Altro), per far modificare l\'app a un\'AI.'
  ] },
  { v: '1.0.0', t: ['Prima versione: pisolini, notte con risvegli e allattamento, contatori pasti e cacche, recap giornaliero e settimanale, modifica manuale.'] }
];
const FIREBASE_VERSION = '10.14.1';

/* ---------- utilità ---------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const MIN = 60e3, HOUR = 3600e3;
const ymd = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dayStart = (s) => parseYmd(s).getTime();
const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d.getTime()); };
const dayEnd = (s) => dayStart(addDays(s, 1));
const mondayOf = (s) => { const d = parseYmd(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d.getTime()); };
const monthStartOf = (s) => `${s.slice(0, 7)}-01`;
const fmtT = (ts) => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fmtDur = (ms) => { const m = Math.max(0, Math.round(ms / MIN)); const h = Math.floor(m / 60); return h ? `${h}h ${pad(m % 60)}m` : `${m}m`; };
const fmtMin = (m) => fmtDur(m * MIN);
const fmtHM = (m) => { const t = Math.round(m); return `${pad(Math.floor(t / 60) % 24)}:${pad(t % 60)}`; };
const fmtClock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`; };
const f1 = (v) => (v == null ? '–' : v.toFixed(1).replace('.', ','));
const toLocalInput = (ts) => `${ymd(ts)}T${fmtT(ts)}`;
const fromInput = (v) => (v ? new Date(v).getTime() : null);
const sum = (iv) => iv.reduce((a, i) => a + (i[1] - i[0]), 0);
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const hoursStr = (ms) => (ms / HOUR).toFixed(1).replace('.', ',');
const WD = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
const dayLong = (s) => parseYmd(s).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
const dayShort = (s) => parseYmd(s).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
const wdShort = (s) => `${WD[parseYmd(s).getDay()]} ${parseYmd(s).getDate()}`;
const todayStr = () => ymd(Date.now());
const relDay = (d) => { const t = todayStr(); return d === t ? 'oggi' : d === addDays(t, -1) ? 'ieri' : `${WD[parseYmd(d).getDay()]} ${dayShort(d)}`; };
const fold = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const buzz = () => { try { navigator.vibrate && navigator.vibrate(25); } catch (e) { /* noop */ } };

/* ---------- stato ---------- */
const S = {
  sleeps: [], events: [], notes: [], settings: { childName: '' },
  tab: 'today', day: todayStr(), weekStart: mondayOf(todayStr()),
  stat: 'week', range: 30, month: monthStartOf(todayStr()), cal: 'wakes', q: '',
  user: null, mode: 'demo', ready: false
};
let api = null;
let fb = null; // moduli firebase

/* ---------- obiettivi (semaforo) ---------- */
// Obiettivi modificabili in Statistiche > Obiettivi (salvati in settings/main): notte max risvegli, pisolino max risvegli
const goals = () => ({
  night: Number.isFinite(S.settings.goalNight) ? S.settings.goalNight : 3,
  nap: Number.isFinite(S.settings.goalNap) ? S.settings.goalNap : 0
});
// g = nell'obiettivo, y = un risveglio oltre, r = di più
const sem = (n, goal) => (n <= goal ? 'g' : n === goal + 1 ? 'y' : 'r');
const semDot = (c) => `<i class="sd ${c}"></i>`;

/* =====================================================================
   LAYER DATI  (api.add / set / update / remove / saveSettings)
   ===================================================================== */
function makeDemoApi(onData) {
  const KEY = 'nanna_demo_v1';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const state = Object.assign({ sleeps: {}, events: {}, notes: {}, settings: {} }, load());
  const save = () => localStorage.setItem(KEY, JSON.stringify(state));
  const list = (o) => Object.entries(o).map(([id, v]) => ({ id, ...v }));
  const push = () => onData({ sleeps: list(state.sleeps), events: list(state.events), notes: list(state.notes), settings: state.settings });
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  setTimeout(push, 0);
  return {
    add(col, data) { const id = uid(); state[col][id] = data; save(); push(); return id; },
    set(col, id, data) { state[col][id] = { ...(state[col][id] || {}), ...data }; save(); push(); },
    update(col, id, patch) { if (state[col][id]) { state[col][id] = { ...state[col][id], ...patch }; save(); push(); } },
    remove(col, id) { delete state[col][id]; save(); push(); },
    saveSettings(obj) { state.settings = { ...state.settings, ...obj }; save(); push(); }
  };
}

async function initFirebase(config) {
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;
  const [appM, authM, fsM] = await Promise.all([
    import(`${base}/firebase-app.js`), import(`${base}/firebase-auth.js`), import(`${base}/firebase-firestore.js`)
  ]);
  fb = { authM, fsM };
  const app = appM.initializeApp(config);
  const auth = authM.getAuth(app);
  let db;
  try {
    db = fsM.initializeFirestore(app, { localCache: fsM.persistentLocalCache({ tabManager: fsM.persistentMultipleTabManager() }) });
  } catch (e) { db = fsM.getFirestore(app); }
  fb.auth = auth; fb.db = db;

  const onErr = (e) => {
    console.error(e);
    if (e && e.code === 'permission-denied') toast('Permesso negato: controlla le regole di Firestore e l\'email usata.');
    else toast('Errore di sincronizzazione');
  };
  api = {
    add(col, data) { const ref = fsM.doc(fsM.collection(db, col)); fsM.setDoc(ref, data).catch(onErr); return ref.id; },
    set(col, id, data) { fsM.setDoc(fsM.doc(db, col, id), data, { merge: true }).catch(onErr); },
    update(col, id, patch) { fsM.updateDoc(fsM.doc(db, col, id), patch).catch(onErr); },
    remove(col, id) { fsM.deleteDoc(fsM.doc(db, col, id)).catch(onErr); },
    saveSettings(obj) { fsM.setDoc(fsM.doc(db, 'settings', 'main'), obj, { merge: true }).catch(onErr); }
  };

  let unsubs = [];
  const stop = () => { unsubs.forEach((u) => u()); unsubs = []; };
  const start = () => {
    stop();
    const mapDocs = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    unsubs.push(fsM.onSnapshot(fsM.collection(db, 'sleeps'), (s) => { S.sleeps = mapDocs(s); S.ready = true; render(); }, onErr));
    unsubs.push(fsM.onSnapshot(fsM.collection(db, 'events'), (s) => { S.events = mapDocs(s); render(); }, onErr));
    unsubs.push(fsM.onSnapshot(fsM.collection(db, 'notes'), (s) => { S.notes = mapDocs(s); render(); }, onErr));
    unsubs.push(fsM.onSnapshot(fsM.doc(db, 'settings', 'main'), (s) => { S.settings = s.exists() ? s.data() : { childName: '' }; render(); }, onErr));
  };
  authM.onAuthStateChanged(auth, (user) => {
    S.user = user;
    $('#boot').hidden = true;
    if (user) { $('#login').hidden = true; $('#app').hidden = false; start(); }
    else { stop(); S.sleeps = []; S.events = []; S.notes = []; S.ready = false; $('#app').hidden = true; showLogin(); }
  });
}

/* =====================================================================
   LOGICA SONNO  (notti e pisolini hanno la stessa struttura: wakes[])
   ===================================================================== */
const activeSleep = () => S.sleeps.filter((s) => s.end == null).sort((a, b) => b.start - a.start)[0];
// risvegli veri: esclude il "risveglio finale" (sveglia del mattino / fine pisolino chiuso mentre era sveglio)
const wakesOf = (s) => (s.wakes || []).filter((w) => !(w.end == null && s.end != null));
const noteOf = (d) => { const n = S.notes.find((x) => x.id === d); return n ? (n.text || '') : ''; };

function sleepIntervals(s, now) {
  const endT = s.end ?? now;
  const ws = [...(s.wakes || [])].sort((a, b) => a.start - b.start);
  if (!ws.length) return endT > s.start ? [[s.start, endT]] : [];
  const out = [];
  let cur = s.start;
  for (const w of ws) {
    if (cur != null) out.push([cur, Math.min(w.start, endT)]);
    cur = w.end ?? null;
    if (cur == null) break;
  }
  if (cur != null && cur < endT) out.push([cur, endT]);
  return out.filter((i) => i[1] > i[0]);
}

// La notte viene conteggiata nel giorno del risveglio (inizio + 12h cade nel giorno dopo se si parte la sera)
const nightDay = (s) => ymd(s.start + 12 * HOUR);

function dayStats(d) {
  const now = Date.now();
  const naps = S.sleeps.filter((s) => s.type === 'nap' && ymd(s.start) === d);
  const nights = S.sleeps.filter((s) => s.type === 'night' && nightDay(s) === d);
  const evs = S.events.filter((e) => ymd(e.ts) === d);
  let napMs = 0, longestNap = 0, napWakes = 0, napWakeMs = 0, napFed = 0, napsDone = 0, napsClean = 0, maxNapWakes = 0;
  let nightMs = 0, longestStretch = 0, wakes = 0, wakeMs = 0, nightFed = 0;
  naps.forEach((s) => {
    const l = sum(sleepIntervals(s, now)); napMs += l; longestNap = Math.max(longestNap, l);
    const w = wakesOf(s);
    napWakes += w.length; maxNapWakes = Math.max(maxNapWakes, w.length);
    w.forEach((x) => { if (x.end != null) napWakeMs += x.end - x.start; });
    napFed += (s.wakes || []).filter((x) => x.fed).length;
    if (s.end != null) { napsDone++; if (!w.length) napsClean++; }
  });
  nights.forEach((s) => {
    const iv = sleepIntervals(s, now);
    nightMs += sum(iv);
    iv.forEach((i) => { longestStretch = Math.max(longestStretch, i[1] - i[0]); });
    const nw = wakesOf(s);
    wakes += nw.length;
    nw.forEach((w) => { if (w.end != null) wakeMs += w.end - w.start; });
    nightFed += (s.wakes || []).filter((w) => w.fed).length;
  });
  const bedtime = nights.length ? Math.min(...nights.map((s) => s.start)) : null;
  const ended = nights.filter((s) => s.end != null);
  const wakeup = ended.length ? Math.max(...ended.map((s) => s.end)) : null;
  const breast = evs.filter((e) => e.kind === 'breast').length;
  const meal = evs.filter((e) => e.kind === 'meal').length;
  const poop = evs.filter((e) => e.kind === 'poop').length;
  return {
    d, naps, nights, evs,
    napMs, napCount: naps.length, longestNap, napWakes, napWakeMs, napFed, napsDone, napsClean, maxNapWakes,
    nightMs, longestStretch, wakes, wakeMs, nightFed, nightsEnded: ended.length,
    bedtime, wakeup, breast, meal, poop,
    totalMs: napMs + nightMs, feedsTotal: breast + nightFed + napFed,
    has: naps.length + nights.length + evs.length > 0
  };
}

// Medie su un insieme di giorni (settimana, mese…). Conta solo i giorni passati con dati (oggi escluso se ci sono altri giorni).
function aggDays(days) {
  const G = goals(), today = todayStr();
  let valid = days.filter((x) => x.has && x.d < today);
  if (!valid.length) valid = days.filter((x) => x.has && x.d <= today);
  const avg = (f, list = valid) => (list.length ? list.reduce((a, x) => a + f(x), 0) / list.length : null);
  const total = (f, list = valid) => list.reduce((a, x) => a + f(x), 0);
  const withNight = valid.filter((x) => x.nightsEnded > 0);
  const withNap = valid.filter((x) => x.napsDone > 0);
  return {
    days, n: valid.length,
    total: avg((x) => x.totalMs), night: avg((x) => x.nightMs, withNight), nap: avg((x) => x.napMs), napCount: avg((x) => x.napCount),
    wakes: avg((x) => x.wakes, withNight), napWakes: avg((x) => x.napWakes, withNap), feeds: avg((x) => x.feedsTotal),
    meal: avg((x) => x.meal), poop: avg((x) => x.poop), longest: avg((x) => x.longestStretch, withNight),
    nightsN: withNight.length, nightsOk: withNight.filter((x) => x.wakes <= G.night).length,
    napsDone: total((x) => x.napsDone), napsClean: total((x) => x.napsClean)
  };
}

/* =====================================================================
   SUGGERIMENTO PROSSIMO PISOLINO (indicativo, non vincolante)
   Si basa sugli ultimi 7 giorni completi: mediana delle finestre di
   veglia prima di ogni pisolino, durata dei pisolini, buonanotte.
   ===================================================================== */
const median = (a) => { if (!a.length) return null; const t = [...a].sort((x, y) => x - y), m = t.length >> 1; return t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2; };
const quant = (a, p) => { const t = [...a].sort((x, y) => x - y), i = (t.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return t[lo] + (t[hi] - t[lo]) * (i - lo); };
const spread = (a) => (a.length >= 4 ? [quant(a, 0.25), quant(a, 0.75)] : [Math.min(...a), Math.max(...a)]);
const lastWakeTs = () => { const e = S.sleeps.filter((s) => s.end != null).map((s) => s.end); const m = e.length ? Math.max(...e) : null; return m && Date.now() - m < 14 * HOUR ? m : null; };

function napHistory() {
  const out = [];
  for (let i = 1; i <= 7; i++) {
    const d = addDays(todayStr(), -i);
    const naps = S.sleeps.filter((s) => s.type === 'nap' && s.end != null && ymd(s.start) === d).sort((a, b) => a.start - b.start);
    if (!naps.length) continue;
    const morning = S.sleeps.filter((s) => s.type === 'night' && s.end != null && nightDay(s) === d).map((s) => s.end).sort((a, b) => b - a)[0];
    const lastEnd = naps[naps.length - 1].end;
    const eve = S.sleeps.filter((s) => s.type === 'night' && ymd(s.start) === d && s.start > lastEnd).sort((a, b) => a.start - b.start)[0];
    out.push({
      naps: naps.length,
      dur: naps.map((n) => n.end - n.start),
      win: naps.map((n, k) => { const from = k === 0 ? morning : naps[k - 1].end; return from != null ? n.start - from : null; }),
      bed: eve ? eve.start - lastEnd : null,
      bedClock: eve ? eve.start - dayStart(d) : null
    });
  }
  return out;
}

function suggestion() {
  if (localStorage.getItem('nanna_sugg_off') === '1') return null;
  const valid = napHistory().filter((x) => x.naps >= 2);
  if (valid.length < 3) return { title: 'Suggerimenti', soft: true, lines: [`Servono almeno 3 giorni completi con i pisolini per calcolare i suoi ritmi (finora ${valid.length}).`] };
  const foot = `Indicativo e non vincolante · basato sugli ultimi ${valid.length} giorni.`;
  const typicalNaps = Math.round(median(valid.map((x) => x.naps)));
  const pick = (key, i) => { const a = valid.map((x) => x[key][i]).filter((v) => v != null); return a.length >= 2 ? a : valid.flatMap((x) => x[key]).filter((v) => v != null); };
  const a = activeSleep();
  const todayNaps = S.sleeps.filter((s) => s.type === 'nap' && s.start >= dayStart(todayStr())).sort((x, y) => x.start - y.start);

  if (a && a.type === 'nap') {
    const k = Math.max(0, todayNaps.findIndex((s) => s.id === a.id));
    const d = pick('dur', k); if (!d.length) return null;
    const med = median(d), [lo, hi] = spread(d);
    return { title: `Pisolino n. ${k + 1} in corso`, foot, lines: [`Di solito dura circa ${fmtDur(med)}: sveglia verso le ${fmtT(a.start + med)} (tra le ${fmtT(a.start + lo)} e le ${fmtT(a.start + hi)}).`] };
  }
  if (a) return null; // di notte nessun suggerimento
  const last = lastWakeTs(); if (!last) return null;
  const k = todayNaps.length;
  if (k < typicalNaps) {
    const w = pick('win', k); if (!w.length) return null;
    const med = median(w), [lo, hi] = spread(w);
    return { title: `Prossimo pisolino (n. ${k + 1})`, foot, lines: [`Di solito dopo circa ${fmtDur(med)} di veglia: verso le ${fmtT(last + med)} (tra le ${fmtT(last + lo)} e le ${fmtT(last + hi)}).`] };
  }
  const b = valid.map((x) => x.bed).filter((v) => v != null), c = valid.map((x) => x.bedClock).filter((v) => v != null);
  const lines = [];
  if (b.length >= 2) { const [lo, hi] = spread(b); lines.push(`Buonanotte: di solito circa ${fmtDur(median(b))} dopo l'ultimo pisolino, quindi verso le ${fmtT(last + median(b))} (tra le ${fmtT(last + lo)} e le ${fmtT(last + hi)}).`); }
  if (c.length >= 2) lines.push(`Orario tipico di buonanotte: ${fmtT(dayStart(todayStr()) + median(c))}.`);
  if (!lines.length) lines.push('Pisolini tipici della giornata completati.');
  return { title: 'Verso la notte', foot, lines };
}

function suggestionHTML() {
  const s = suggestion(); if (!s) return '';
  return `<div class="card sugg ${s.soft ? 'soft' : ''}"><h2>💡 ${esc(s.title)}</h2>${s.lines.map((l) => `<p class="sl">${esc(l)}</p>`).join('')}${s.foot ? `<p class="muted small" style="margin-bottom:0">${esc(s.foot)}</p>` : ''}</div>`;
}

/* =====================================================================
   NAVIGAZIONE E TASTO INDIETRO DEL TELEFONO
   - finestra aperta  -> indietro la chiude
   - altra schermata  -> indietro torna a «Oggi»
   - «Oggi» senza finestre -> indietro chiude l'app (comportamento normale)
   Per farlo si aggiungono voci alla cronologia del browser solo quando
   serve (apro una finestra, esco da «Oggi») e le si toglie al ritorno.
   ===================================================================== */
const NAV = { tabPushed: false, modalOpen: false, modalPushed: false, ignore: 0 };

function goTab(v) {
  if (v === S.tab) { render(); window.scrollTo(0, 0); return; }
  if (v === 'today') {
    if (NAV.tabPushed) { NAV.tabPushed = false; NAV.ignore++; try { history.back(); } catch (e) { NAV.ignore = 0; } }
  } else if (!NAV.tabPushed) {
    try { history.pushState({ nanna: 1 }, ''); NAV.tabPushed = true; } catch (e) { /* noop */ }
  }
  S.tab = v;
  render();
  window.scrollTo(0, 0);
}

window.addEventListener('popstate', () => {
  if (NAV.ignore > 0) { NAV.ignore--; return; } // l'abbiamo provocato noi
  if (NAV.modalOpen) { NAV.modalPushed = false; hideModal(); return; }
  if (NAV.tabPushed) { NAV.tabPushed = false; S.tab = 'today'; render(); window.scrollTo(0, 0); }
});

/* =====================================================================
   AZIONI
   ===================================================================== */
const who = () => (S.user && S.user.email) || 'demo';
let toastTimer = null;
function toast(msg, undo) {
  const el = $('#toast');
  el.innerHTML = `<div class="t"><span>${esc(msg)}</span>${undo ? '<button data-act="undo">ANNULLA</button>' : ''}</div>`;
  el.hidden = false;
  toast.undo = undo || null;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; toast.undo = null; }, undo ? 7000 : 4000);
}

function endActive() {
  const a = activeSleep(); if (!a) return;
  const open = (a.wakes || []).find((w) => w.end == null);
  api.update('sleeps', a.id, { end: open ? open.start : Date.now() }); buzz();
  toast(a.type === 'nap' ? 'Pisolino terminato' : 'Notte terminata ☀️', () => api.update('sleeps', a.id, { end: null }));
}

const A = {
  tab(el) { goTab(el.dataset.v); },
  undo() { if (toast.undo) toast.undo(); $('#toast').hidden = true; toast.undo = null; },

  startNap() { const id = api.add('sleeps', { type: 'nap', start: Date.now(), end: null, wakes: [], by: who() }); buzz(); toast('Pisolino iniziato', () => api.remove('sleeps', id)); },
  startNight() { const id = api.add('sleeps', { type: 'night', start: Date.now(), end: null, wakes: [], by: who() }); buzz(); toast('Notte iniziata 🌙', () => api.remove('sleeps', id)); },
  endNap() { endActive(); },
  endNight() { endActive(); },
  // risvegli: valgono sia per la notte sia per i pisolini
  wake() {
    const a = activeSleep(); if (!a) return;
    const prev = a.wakes || [];
    api.update('sleeps', a.id, { wakes: [...prev, { start: Date.now(), end: null, fed: false }] }); buzz();
    toast('Risveglio segnato', () => api.update('sleeps', a.id, { wakes: prev }));
  },
  resleep() {
    const a = activeSleep(); if (!a) return;
    const prev = a.wakes || [];
    api.update('sleeps', a.id, { wakes: prev.map((w) => (w.end == null ? { ...w, end: Date.now() } : w)) }); buzz();
    toast('Riaddormentato', () => api.update('sleeps', a.id, { wakes: prev }));
  },
  fed(el) {
    const a = activeSleep(); if (!a) return;
    const val = el.dataset.v === '1';
    api.update('sleeps', a.id, { wakes: (a.wakes || []).map((w) => (w.end == null ? { ...w, fed: val } : w)) }); buzz();
  },

  add(el) {
    const kind = el.dataset.k;
    const id = api.add('events', { kind, ts: Date.now(), by: who() }); buzz();
    toast({ breast: 'Allattamento +1', meal: 'Pasto +1', poop: 'Cacca +1' }[kind], () => api.remove('events', id));
  },
  sub(el) {
    const kind = el.dataset.k, d = todayStr();
    const last = S.events.filter((e) => e.kind === kind && ymd(e.ts) === d).sort((a, b) => b.ts - a.ts)[0];
    if (!last) return;
    api.remove('events', last.id);
    toast('Rimosso l\'ultimo', () => api.add('events', { kind: last.kind, ts: last.ts, by: last.by || who() }));
  },

  dayPrev() { S.day = addDays(S.day, -1); render(); },
  dayNext() { S.day = addDays(S.day, 1); render(); },
  dayToday() { S.day = todayStr(); render(); },
  openDay(el) { S.day = el.dataset.d; goTab('days'); },
  weekPrev() { S.weekStart = addDays(S.weekStart, -7); render(); },
  weekNext() { S.weekStart = addDays(S.weekStart, 7); render(); },
  weekToday() { S.weekStart = mondayOf(todayStr()); render(); },
  monthPrev() { const d = parseYmd(S.month); S.month = ymd(new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime()); render(); },
  monthNext() { const d = parseYmd(S.month); S.month = ymd(new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime()); render(); },
  monthToday() { S.month = monthStartOf(todayStr()); render(); },
  stat(el) { S.stat = el.dataset.v; render(); window.scrollTo(0, 0); },
  range(el) { S.range = Number(el.dataset.v); render(); },
  calm(el) { S.cal = el.dataset.v; render(); },
  ask(el) { S.q = el.dataset.q || ''; render(); window.scrollTo(0, 0); },

  editSleep(el) { const s = S.sleeps.find((x) => x.id === el.dataset.id); if (s) openSleepModal(s); },
  openNight(el) { const s = S.sleeps.find((x) => x.id === el.dataset.id); if (s) openNightModal(s); },
  editEvent(el) { const e = S.events.find((x) => x.id === el.dataset.id); if (e) openEventModal(e); },
  manual() { openChooser(); },
  fixNaps() { openFixNapsModal(30); },
  saveName() { const v = $('#nameInput').value.trim(); api.saveSettings({ childName: v }); toast('Nome salvato'); },
  logout() { if (confirm('Uscire dall\'account? Al prossimo accesso servirà di nuovo la password.')) fb.authM.signOut(fb.auth); },
  async copyDoc() {
    const t = await loadDoc(); if (!t) return;
    try { await navigator.clipboard.writeText(t); toast('Documento copiato ✅'); } catch (e) { A.showDoc(); }
  },
  async showDoc() {
    const t = await loadDoc(); if (!t) return;
    openModal(`<h3>Documento per l'assistente</h3><textarea class="docbox" readonly>${esc(t)}</textarea>
      <div class="btns"><button class="btn" data-m="close">Chiudi</button><button class="btn primary" data-m="copy">📋 Copia</button></div>`, {
      copy() {
        const ta = $('.docbox'); ta.select(); ta.setSelectionRange(0, 999999);
        let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* noop */ }
        toast(ok ? 'Copiato ✅' : 'Seleziona il testo e copialo a mano');
      }
    });
  },
  export() {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), settings: S.settings, sleeps: S.sleeps, events: S.events, notes: S.notes }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `nanna-backup-${todayStr()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
};

async function loadDoc() {
  try { const r = await fetch('assistente.md', { cache: 'no-store' }); if (!r.ok) throw new Error('x'); return await r.text(); }
  catch (e) { toast('Documento non disponibile (serve la connessione)'); return null; }
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el && A[el.dataset.act]) { e.preventDefault(); A[el.dataset.act](el); }
});

/* note del giorno: salvataggio automatico (dopo 1,2 s senza digitare, e all'uscita dal campo) */
let noteTimer = null, searchTimer = null;
function saveNote(el, quiet) {
  const d = el.dataset.d, text = el.value.trim();
  if (noteOf(d) === text) return;
  if (text) api.set('notes', d, { text, by: who(), updated: Date.now() }); else api.remove('notes', d);
  if (!quiet) toast('Nota salvata');
}
document.addEventListener('input', (e) => {
  const note = e.target.closest('textarea.note');
  if (note) { clearTimeout(noteTimer); noteTimer = setTimeout(() => saveNote(note, true), 1200); return; }
  if (e.target.id === 'q') { // ricerca in tempo reale
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { S.q = e.target.value; const r = $('#results'); if (r) r.innerHTML = searchHTML(); }, 250);
  }
});
document.addEventListener('submit', (e) => {
  if (e.target.id === 'sform') {
    e.preventDefault();
    clearTimeout(searchTimer);
    S.q = $('#q').value; $('#q').blur();
    const r = $('#results'); if (r) r.innerHTML = searchHTML();
  }
});
document.addEventListener('change', (e) => {
  const pick = e.target.closest('[data-change="pickDay"]');
  if (pick && pick.value) { S.day = pick.value; render(); return; }
  const note = e.target.closest('textarea.note');
  if (note) { clearTimeout(noteTimer); saveNote(note, false); return; }
  if (e.target.matches('[data-change="toggleSugg"]')) { localStorage.setItem('nanna_sugg_off', e.target.checked ? '0' : '1'); render(); return; }
  if (e.target.matches('[data-change="goalNight"]')) { api.saveSettings({ goalNight: Number(e.target.value) }); return; }
  if (e.target.matches('[data-change="goalNap"]')) { api.saveSettings({ goalNap: Number(e.target.value) }); }
});

/* =====================================================================
   RENDER
   ===================================================================== */
function setHTML(el, html) { if (el.__h !== html) { el.innerHTML = html; el.__h = html; } }

const TABS = [['today', '🏠', 'Oggi'], ['days', '📅', 'Giorni'], ['stats', '📊', 'Statistiche'], ['search', '🔍', 'Cerca'], ['more', '⚙️', 'Altro']];

function render() {
  if (!api) return;
  const view = $('#view');
  if (!view) return;
  const focused = document.activeElement;
  if (focused && view.contains(focused) && (focused.tagName === 'TEXTAREA' || (focused.tagName === 'INPUT' && (focused.type === 'text' || focused.type === 'search')))) return; // non disturbare chi sta scrivendo
  const y = window.scrollY;
  const active = activeSleep();
  document.body.classList.toggle('night', !!(active && active.type === 'night'));

  const name = (S.settings.childName || '').trim();
  setHTML($('#hdr'), `<div><h1>🌙 ${esc(name || 'Nanna')}</h1><div class="sub">${esc(dayLong(todayStr()))}</div></div>
    <span class="badge ${S.mode === 'firebase' ? 'ok' : ''}">${S.mode === 'firebase' ? 'sincronizzato' : 'modalità prova'}</span>`);

  setHTML($('#nav'), TABS.map(([v, i, l]) => `<button data-act="tab" data-v="${v}" class="${S.tab === v ? 'on' : ''}"><span>${i}</span>${l}</button>`).join(''));

  let html = '';
  if (S.tab === 'today') html = todayHTML();
  else if (S.tab === 'days') html = daysHTML();
  else if (S.tab === 'stats') html = statsHTML();
  else if (S.tab === 'search') html = searchViewHTML();
  else html = moreHTML();
  setHTML(view, html);
  window.scrollTo(0, y);
  tick();
}

function tick() {
  const now = Date.now();
  document.querySelectorAll('[data-since]').forEach((el) => { el.textContent = fmtClock(now - Number(el.dataset.since)); });
}

/* ---------- Oggi ---------- */
function heroHTML() {
  const a = activeSleep();
  if (!a) {
    const lw = lastWakeTs();
    return `<div class="card hero"><div class="state">${lw ? `Sveglio da <b data-since="${lw}">0:00</b>` : 'Al momento è sveglio'}</div>
      <div class="stack" style="margin-top:12px">
        <button class="btn nap big" data-act="startNap">☀️ Inizia pisolino</button>
        <button class="btn primary big" data-act="startNight">🌙 Inizia notte (si addormenta)</button>
      </div></div>`;
  }
  const isNap = a.type === 'nap';
  const ws = a.wakes || [];
  const open = ws.find((w) => w.end == null);
  const nW = ws.length;
  const seeBtn = (isNap && !nW) ? '' : `<button class="btn small" data-act="openNight" data-id="${a.id}">📊 Vedi ${isNap ? 'il pisolino' : 'la notte'} finora</button>`;
  const fedBox = open ? `<div class="muted small" style="margin-bottom:6px">Allattato in questo risveglio?</div>
      <div class="seg-toggle">
        <button class="${open.fed ? 'on' : ''}" data-act="fed" data-v="1">🤱 Sì</button>
        <button class="off ${!open.fed ? 'on' : ''}" data-act="fed" data-v="0">No</button>
      </div>` : '';

  if (isNap) {
    if (open) {
      return `<div class="card hero"><div class="state">🔔 Sveglio durante il pisolino dalle ${fmtT(open.start)}</div>
        <div class="timer" data-since="${open.start}">00:00</div>
        <div class="meta">Pisolino iniziato alle ${fmtT(a.start)} · risveglio n. ${nW}</div>
        ${fedBox}
        <div class="stack">
          <button class="btn nap big" data-act="resleep">😴 Si è riaddormentato</button>
          <button class="btn" data-act="endNap">⏰ Fine pisolino</button>
          ${seeBtn}
        </div></div>`;
    }
    return `<div class="card hero"><div class="state">☀️ Pisolino in corso dalle ${fmtT(a.start)}</div>
      <div class="timer" data-since="${a.start}">00:00</div>
      ${nW ? `<div class="meta">${nW} ${nW === 1 ? 'risveglio' : 'risvegli'} finora</div>` : ''}
      <div class="stack">
        <button class="btn nap big" data-act="endNap">⏰ Fine pisolino (si è svegliato)</button>
        <button class="btn" data-act="wake">🔔 Si è svegliato, ma può riprendere</button>
        ${seeBtn}
      </div></div>`;
  }
  if (open) {
    return `<div class="card hero"><div class="state">🔔 Sveglio di notte dalle ${fmtT(open.start)}</div>
      <div class="timer" data-since="${open.start}">00:00</div>
      <div class="meta">Notte iniziata alle ${fmtT(a.start)} · risveglio n. ${nW}</div>
      ${fedBox}
      <div class="stack">
        <button class="btn primary big" data-act="resleep">😴 Si è riaddormentato</button>
        <button class="btn" data-act="endNight">☀️ Fine notte (risveglio del mattino)</button>
        ${seeBtn}
      </div></div>`;
  }
  return `<div class="card hero"><div class="state">🌙 Dorme dalle ${fmtT(a.start)}</div>
    <div class="timer" data-since="${a.start}">00:00</div>
    <div class="meta">${nW ? `${nW} risvegli finora` : 'Nessun risveglio finora'}</div>
    <div class="stack">
      <button class="btn primary big" data-act="wake">🔔 Si è svegliato</button>
      <button class="btn" data-act="endNight">☀️ Fine notte (risveglio del mattino)</button>
      ${seeBtn}
    </div></div>`;
}

function countersHTML() {
  const st = dayStats(todayStr());
  const c = (k, ic, n, l) => `<div class="cwrap"><button class="counter" data-act="add" data-k="${k}"><div class="ic">${ic}</div><div class="n">${n}</div><div class="l">${l}</div></button>
    <button class="minus" data-act="sub" data-k="${k}" aria-label="Togli l'ultimo">−</button></div>`;
  return `<div class="card"><h2>Oggi, tocca per aggiungere</h2><div class="row3">
    ${c('breast', '🤱', st.breast, 'Allattamento')}${c('meal', '🥣', st.meal, 'Pasto')}${c('poop', '💩', st.poop, 'Cacca')}</div></div>`;
}

function todayHTML() {
  const name = (S.settings.childName || '').trim();
  const nameCard = name ? '' : `<div class="card"><h2>Benvenuto!</h2><label>Come si chiama il piccolo?<input type="text" id="nameInput" placeholder="Nome" maxlength="30"></label><button class="btn primary block" data-act="saveName">Salva</button></div>`;
  const banner = S.mode === 'demo' ? `<div class="card small muted">⚠️ Modalità prova: i dati restano solo su questo telefono. Compila <b>config.js</b> con i dati Firebase per condividerli con tua moglie.</div>` : '';
  return nameCard + banner + heroHTML() + suggestionHTML() + countersHTML() + recapHTML(todayStr(), true);
}

/* ---------- recap giornaliero ---------- */
function noteCardHTML(d) {
  return `<div class="card"><h2>📝 Note del giorno</h2>
    <textarea class="note" rows="3" data-d="${d}" placeholder="Es. primi dentini, vaccino, giornata agitata, nuovo alimento…">${esc(noteOf(d))}</textarea>
    <p class="muted small" style="margin-bottom:0">Si salva da sola.</p></div>`;
}

function barHTML(d) {
  const now = Date.now(), a = dayStart(d), b = dayEnd(d), span = b - a;
  let h = '';
  S.sleeps.forEach((s) => sleepIntervals(s, now).forEach(([x, y]) => {
    const lo = Math.max(x, a), hi = Math.min(y, b);
    if (hi > lo) h += `<div class="s ${s.type === 'night' ? 'night' : 'nap'}" style="left:${((lo - a) / span * 100).toFixed(2)}%;width:${((hi - lo) / span * 100).toFixed(2)}%"></div>`;
  }));
  S.events.forEach((e) => { if (e.ts >= a && e.ts < b) h += `<div class="m ${e.kind}" style="left:${((e.ts - a) / span * 100).toFixed(2)}%"></div>`; });
  return `<div class="bar">${h}</div><div class="ticks"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div>`;
}

function recapHTML(d, withList) {
  const st = dayStats(d), G = goals();
  if (!st.has) {
    return `<div class="card"><h2>Recap ${d === todayStr() ? 'di oggi' : esc(dayShort(d))}</h2><p class="muted">Ancora nessun dato per questo giorno.</p>${barHTML(d)}</div>${withList ? noteCardHTML(d) : ''}`;
  }
  const stat = (k, v, dsc = '') => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div>${dsc ? `<div class="d">${dsc}</div>` : ''}</div>`;
  const nightBtns = st.nights.slice().sort((a, b) => a.start - b.start).map((n) => `<button class="btn small block" style="margin-top:10px" data-act="openNight" data-id="${n.id}">📊 Vedi la notte (${fmtT(n.start)} → ${n.end ? fmtT(n.end) : 'in corso'})</button>`).join('');
  const goalRow = (st.nights.length || st.napsDone) ? `<div class="goalrow">
      ${st.nights.length ? `<div class="g">${semDot(sem(st.wakes, G.night))}Notte: <b>${st.wakes}</b> ${st.wakes === 1 ? 'risveglio' : 'risvegli'} <span class="muted">(obiettivo max ${G.night})</span></div>` : ''}
      ${st.napsDone ? `<div class="g">${semDot(sem(st.maxNapWakes, G.nap))}Pisolini senza risvegli: <b>${st.napsClean}/${st.napsDone}</b></div>` : ''}</div>` : '';
  return `<div class="card"><h2>Recap ${d === todayStr() ? 'di oggi' : esc(dayShort(d))}</h2>
    <div class="total"><span class="v">${fmtDur(st.totalMs)}</span><span class="muted">di sonno</span></div>
    <div class="legend"><span><i class="dot night"></i>Notte ${fmtDur(st.nightMs)}</span><span><i class="dot nap"></i>Pisolini ${fmtDur(st.napMs)} (${st.napCount})</span></div>
    ${barHTML(d)}
    <div class="legend"><span><i class="dot feed"></i>Allattamento</span><span><i class="dot meal"></i>Pasto</span><span><i class="dot poop"></i>Cacca</span></div>
    ${goalRow}
    <div class="grid">
      ${stat('🔔 Risvegli di notte', st.wakes, st.wakeMs ? `svegli per ${fmtDur(st.wakeMs)}` : '')}
      ${stat('🤱 Allattato di notte', `${st.nightFed}`, 'volte nei risvegli')}
      ${stat('🌙 Tratto più lungo', st.longestStretch ? fmtDur(st.longestStretch) : '–')}
      ${stat('☀️ Pisolino più lungo', st.longestNap ? fmtDur(st.longestNap) : '–')}
      ${stat('🔔 Risvegli nei pisolini', st.napWakes, st.napWakeMs ? `svegli per ${fmtDur(st.napWakeMs)}` : '')}
      ${stat('🤱 Allattamenti giorno', st.breast, `totale con notte e pisolini: ${st.feedsTotal}`)}
      ${stat('🥣 Pasti', st.meal)}
      ${stat('💩 Cacche', st.poop)}
      ${stat('🛏️ Buonanotte / sveglia', `${st.bedtime ? fmtT(st.bedtime) : '–'} → ${st.wakeup ? fmtT(st.wakeup) : '–'}`, 'notte conteggiata nel giorno del risveglio')}
    </div>${nightBtns}</div>
    ${withList ? noteCardHTML(d) + timelineHTML(d, d === todayStr() ? 'desc' : 'asc') : ''}`;
}

function timelineHTML(d, order) {
  const now = Date.now();
  const items = [];
  const st = dayStats(d);
  const kids = (s) => [...(s.wakes || [])].sort((a, b) => a.start - b.start).forEach((w) => items.push({ t: w.start, html: wakeRow(s, w) }));
  st.naps.forEach((s) => { items.push({ t: s.start, html: napRow(s, now) }); kids(s); });
  st.nights.forEach((s) => { items.push({ t: s.start, html: nightRow(s, d, now) }); kids(s); });
  st.evs.forEach((e) => items.push({ t: e.ts, html: eventRow(e) }));
  if (!items.length) return '';
  items.sort((a, b) => (order === 'desc' ? b.t - a.t : a.t - b.t));
  return `<div class="card"><h2>Cronologia · tocca una voce</h2><ul class="tl">${items.map((i) => i.html).join('')}</ul></div>`;
}
const napRow = (s, now) => {
  const nw = wakesOf(s).length, has = (s.wakes || []).length > 0;
  return `<li data-act="${has ? 'openNight' : 'editSleep'}" data-id="${s.id}"><span class="ic">☀️</span><div>
  <div class="t">Pisolino${nw ? ` <span class="muted small">· ${semDot(sem(nw, goals().nap))}${nw} ${nw === 1 ? 'risveglio' : 'risvegli'}</span>` : ''}</div>
  <div class="sub">${fmtT(s.start)} → ${s.end ? fmtT(s.end) : 'in corso'} · ${fmtDur(sum(sleepIntervals(s, now)))}${has ? ' di sonno effettivo' : ''}</div>${has ? '<div class="sub">📊 tocca per vedere il grafico</div>' : ''}</div></li>`;
};
const nightRow = (s, d, now) => {
  const dur = sum(sleepIntervals(s, now)), nw = wakesOf(s).length;
  const startLbl = ymd(s.start) !== d ? `${esc(dayShort(ymd(s.start)))} ${fmtT(s.start)}` : fmtT(s.start);
  return `<li data-act="openNight" data-id="${s.id}"><span class="ic">🌙</span><div><div class="t">Notte <span class="muted small">· ${semDot(sem(nw, goals().night))}${nw} ${nw === 1 ? 'risveglio' : 'risvegli'}</span></div>
  <div class="sub">${startLbl} → ${s.end ? fmtT(s.end) : 'in corso'} · ${fmtDur(dur)} di sonno effettivo</div><div class="sub">📊 tocca per vedere il grafico</div></div></li>`;
};
const wakeRow = (s, w) => `<li class="child" data-act="openNight" data-id="${s.id}"><span class="ic">🔔</span><div><div class="t">Risveglio ${fmtT(w.start)}${w.end ? ' → ' + fmtT(w.end) : ''}</div>
  <div class="sub">${w.end ? 'sveglio per ' + fmtDur(w.end - w.start) : (s.end != null ? (s.type === 'nap' ? 'fine del pisolino' : 'risveglio del mattino') : 'ancora sveglio')} · ${w.fed ? '🤱 allattato' : 'non allattato'}</div></div></li>`;
const eventRow = (e) => {
  const m = { breast: ['🤱', 'Allattamento'], meal: ['🥣', 'Pasto'], poop: ['💩', 'Cacca'] }[e.kind] || ['•', e.kind];
  return `<li data-act="editEvent" data-id="${e.id}"><span class="ic">${m[0]}</span><div><div class="t">${m[1]}</div><div class="sub">${fmtT(e.ts)}</div></div></li>`;
};

/* ---------- Giorni ---------- */
function daysHTML() {
  const d = S.day, isToday = d === todayStr();
  return `<div class="nav-row">
      <button class="iconbtn" data-act="dayPrev" aria-label="Giorno precedente">◀</button>
      <div class="mid">${isToday ? 'Oggi' : esc(dayLong(d))}<input type="date" value="${d}" data-change="pickDay"></div>
      <button class="iconbtn" data-act="dayNext" aria-label="Giorno successivo">▶</button>
    </div>
    ${isToday ? '' : '<button class="btn small block" data-act="dayToday">Torna a oggi</button>'}
    ${recapHTML(d, true)}
    <button class="btn block" data-act="manual">➕ Aggiungi a mano</button>`;
}

/* =====================================================================
   STATISTICHE  (Settimana · Mese · Andamenti · Ritmo · Notti · Obiettivi)
   ===================================================================== */
function daysBack(n, end = todayStr()) { return Array.from({ length: n }, (_, i) => addDays(end, -(n - 1 - i))); } // dal più vecchio al più recente
function makeCache() { const c = new Map(); return (d) => { let v = c.get(d); if (!v) { v = dayStats(d); c.set(d, v); } return v; }; }

function statsHTML() {
  const subs = [['week', 'Settimana'], ['month', 'Mese'], ['trend', 'Andamenti'], ['rhythm', 'Ritmo'], ['nights', 'Notti'], ['goals', 'Obiettivi']];
  const nav = `<div class="chips">${subs.map(([k, l]) => `<button class="chip ${S.stat === k ? 'on' : ''}" data-act="stat" data-v="${k}">${l}</button>`).join('')}</div>`;
  const rng = ['trend', 'rhythm', 'nights'].includes(S.stat)
    ? `<div class="chips wrap">${[14, 30, 90].map((n) => `<button class="chip sm ${S.range === n ? 'on' : ''}" data-act="range" data-v="${n}">Ultimi ${n} giorni</button>`).join('')}</div>` : '';
  const body = { week: weekHTML, month: monthHTML, trend: trendHTML, rhythm: rhythmHTML, nights: nightsHTML, goals: goalsHTML }[S.stat] || weekHTML;
  return nav + rng + body();
}

function delta(cur, prev, type, label = 'sett. prec.') {
  if (cur == null || prev == null) return '';
  const diff = cur - prev;
  if (type === 'dur') {
    if (Math.abs(diff) < 5 * MIN) return `<span class="delta">= come ${label}</span>`;
    return `<span class="delta">${diff > 0 ? '▲ +' : '▼ −'}${fmtDur(Math.abs(diff))} vs ${label}</span>`;
  }
  if (Math.abs(diff) < 0.05) return `<span class="delta">= come ${label}</span>`;
  return `<span class="delta">${diff > 0 ? '▲ +' : '▼ −'}${Math.abs(diff).toFixed(1).replace('.', ',')} vs ${label}</span>`;
}

// griglia delle medie, usata da Settimana e Mese
function avgGrid(w, p, label) {
  const stat = (k, v, dl) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div>${dl || ''}</div>`;
  const num = (v) => (v == null ? '–' : f1(v));
  const dur = (v) => (v == null ? '–' : fmtDur(v));
  const hp = p.n > 0;
  const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '');
  return `<div class="grid">
    ${stat('😴 Sonno totale', dur(w.total), hp ? delta(w.total, p.total, 'dur', label) : '')}
    ${stat('🌙 Notte', dur(w.night), hp ? delta(w.night, p.night, 'dur', label) : '')}
    ${stat('☀️ Pisolini (durata)', dur(w.nap), hp ? delta(w.nap, p.nap, 'dur', label) : '')}
    ${stat('☀️ Pisolini (numero)', num(w.napCount), hp ? delta(w.napCount, p.napCount, 'num', label) : '')}
    ${stat('🔔 Risvegli di notte', num(w.wakes), hp ? delta(w.wakes, p.wakes, 'num', label) : '')}
    ${stat('🔔 Risvegli nei pisolini', num(w.napWakes), hp ? delta(w.napWakes, p.napWakes, 'num', label) : '')}
    ${stat('🌙 Tratto più lungo', dur(w.longest), hp ? delta(w.longest, p.longest, 'dur', label) : '')}
    ${stat('🤱 Allattamenti (tutti)', num(w.feeds), hp ? delta(w.feeds, p.feeds, 'num', label) : '')}
    ${stat('🟢 Notti nell\'obiettivo', w.nightsN ? `${w.nightsOk}/${w.nightsN}` : '–', w.nightsN ? `<div class="d">${pct(w.nightsOk, w.nightsN)}${p.nightsN ? ` · prima ${pct(p.nightsOk, p.nightsN)}` : ''}</div>` : '')}
    ${stat('🟢 Pisolini senza risvegli', w.napsDone ? `${w.napsClean}/${w.napsDone}` : '–', w.napsDone ? `<div class="d">${pct(w.napsClean, w.napsDone)}${p.napsDone ? ` · prima ${pct(p.napsClean, p.napsDone)}` : ''}</div>` : '')}
    ${stat('🥣 Pasti', num(w.meal), hp ? delta(w.meal, p.meal, 'num', label) : '')}
    ${stat('💩 Cacche', num(w.poop), hp ? delta(w.poop, p.poop, 'num', label) : '')}
  </div>`;
}

function miniChart(days, f, color, fmt) {
  const vals = days.map(f);
  const max = Math.max(...vals, 1);
  return `<div class="chart mini">${days.map((x, i) => `<div class="col" data-act="openDay" data-d="${x.d}"><div class="val">${vals[i] ? fmt(vals[i]) : ''}</div>
    <div class="stack single" style="--c:${color}"><div style="height:${(vals[i] / max * 100).toFixed(0)}%"></div></div><div class="lbl">${WD[parseYmd(x.d).getDay()]}</div></div>`).join('')}</div>`;
}

/* ---------- Settimana ---------- */
function weekHTML() {
  const mk = (start) => aggDays(Array.from({ length: 7 }, (_, i) => dayStats(addDays(start, i))));
  const w = mk(S.weekStart), p = mk(addDays(S.weekStart, -7));
  const isCur = S.weekStart === mondayOf(todayStr());
  const label = `${dayShort(S.weekStart)} – ${dayShort(addDays(S.weekStart, 6))}`;
  const scale = Math.max(...w.days.map((x) => x.totalMs), 12 * HOUR);
  const chart = `<div class="chart">${w.days.map((x) => `<div class="col" data-act="openDay" data-d="${x.d}">
    <div class="val">${x.totalMs ? hoursStr(x.totalMs) : ''}</div>
    <div class="stack"><div class="nap" style="height:${(x.napMs / scale * 100).toFixed(1)}%"></div><div class="night" style="height:${(x.nightMs / scale * 100).toFixed(1)}%"></div></div>
    <div class="lbl">${wdShort(x.d)}</div></div>`).join('')}</div>`;
  const noteItems = w.days.filter((x) => noteOf(x.d)).map((x) => `<li data-act="openDay" data-d="${x.d}"><span class="ic">📝</span><div><div class="t">${wdShort(x.d)}</div><div class="sub pre">${esc(noteOf(x.d))}</div></div></li>`).join('');
  const notesCard = noteItems ? `<div class="card"><h2>Note della settimana</h2><ul class="tl">${noteItems}</ul></div>` : '';
  const rows = w.days.map((x) => `<tr class="clk" data-act="openDay" data-d="${x.d}"><td>${wdShort(x.d)}</td>
    <td>${x.has ? fmtDur(x.totalMs) : '–'}</td><td>${x.has ? fmtDur(x.nightMs) : '–'}</td><td>${x.has ? x.napCount : '–'}</td>
    <td>${x.has ? x.wakes : '–'}</td><td>${x.has ? x.napWakes : '–'}</td><td>${x.has ? x.feedsTotal : '–'}</td><td>${x.has ? x.meal : '–'}</td><td>${x.has ? x.poop : '–'}</td></tr>`).join('');
  return `<div class="nav-row">
      <button class="iconbtn" data-act="weekPrev" aria-label="Settimana precedente">◀</button>
      <div class="mid">${isCur ? 'Questa settimana' : 'Settimana'}<div class="muted small" style="font-weight:400">${esc(label)}</div></div>
      <button class="iconbtn" data-act="weekNext" aria-label="Settimana successiva">▶</button>
    </div>
    ${isCur ? '' : '<button class="btn small block" data-act="weekToday">Torna a questa settimana</button>'}
    ${w.n === 0 ? `<div class="card"><p class="muted">Nessun dato in questa settimana.</p></div>${notesCard}` : `
    <div class="card"><h2>Medie giornaliere (${w.n} ${w.n === 1 ? 'giorno' : 'giorni'}${isCur ? ', oggi escluso' : ''})</h2>${avgGrid(w, p, 'sett. prec.')}</div>
    ${notesCard}
    <div class="card"><h2>Ore di sonno per giorno</h2>${chart}
      <div class="legend"><span><i class="dot night"></i>Notte</span><span><i class="dot nap"></i>Pisolini</span></div></div>
    <div class="card"><h2>Risvegli di notte</h2>${miniChart(w.days, (x) => x.wakes, 'var(--night)', (v) => v)}</div>
    <div class="card"><h2>Risvegli nei pisolini</h2>${miniChart(w.days, (x) => x.napWakes, 'var(--nap)', (v) => v)}</div>
    <div class="card"><h2>Allattamenti (giorno + notte)</h2>${miniChart(w.days, (x) => x.feedsTotal, 'var(--feed)', (v) => v)}</div>
    <div class="card"><h2>Cacche</h2>${miniChart(w.days, (x) => x.poop, 'var(--poop)', (v) => v)}</div>
    <div class="card"><h2>Tabella della settimana</h2>
      <table><thead><tr><th>Giorno</th><th>Totale</th><th>Notte</th><th>Pisol.</th><th>🔔N</th><th>🔔P</th><th>🤱</th><th>🥣</th><th>💩</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="muted small">🔔N risvegli notte · 🔔P risvegli nei pisolini · 🤱 allattamenti giorno+notte · 🥣 pasti · 💩 cacche. Tocca una riga per aprire il giorno.</p></div>`}`;
}

/* ---------- Mese (calendario a colori) ---------- */
function monthHTML() {
  const G = goals(), today = todayStr(), cache = makeCache();
  const first = parseYmd(S.month), y = first.getFullYear(), mo = first.getMonth();
  const dim = new Date(y, mo + 1, 0).getDate();
  const days = Array.from({ length: dim }, (_, i) => addDays(S.month, i));
  const pStart = ymd(new Date(y, mo - 1, 1).getTime()), pDim = new Date(y, mo, 0).getDate();
  const pDays = Array.from({ length: pDim }, (_, i) => addDays(pStart, i));
  const sts = days.map(cache);
  const w = aggDays(sts), p = aggDays(pDays.map(cache));
  const label = first.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  const isCur = S.month === monthStartOf(today);
  const off = (first.getDay() + 6) % 7;

  let cells = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'].map((x) => `<div class="h">${x}</div>`).join('');
  for (let i = 0; i < off; i++) cells += '<div class="c e"></div>';
  sts.forEach((st) => {
    let cls = '', txt = '', style = '';
    if (S.cal === 'wakes') { if (st.nightsEnded) { cls = sem(st.wakes, G.night); txt = st.wakes; } }
    else if (S.cal === 'sleep') {
      if (st.d < today && st.totalMs > 0) { const a = Math.min(0.85, Math.max(0.12, ((st.totalMs / HOUR - 8) / 7) * 0.85)); cls = 'i'; style = `--a:${a.toFixed(2)}`; txt = hoursStr(st.totalMs); }
    } else if (st.napsDone) { cls = sem(st.maxNapWakes, G.nap); txt = `${st.napsClean}/${st.napsDone}`; }
    cells += `<div class="c ${cls} ${st.d === today ? 'today' : ''} ${st.d > today ? 'fut' : ''}" style="${style}" data-act="openDay" data-d="${st.d}"><b>${parseYmd(st.d).getDate()}</b>${txt !== '' ? `<span>${txt}</span>` : ''}</div>`;
  });
  const legend = S.cal === 'wakes'
    ? `<span>${semDot('g')}fino a ${G.night}</span><span>${semDot('y')}${G.night + 1}</span><span>${semDot('r')}${G.night + 2} o più</span><span class="muted">numero = risvegli di notte</span>`
    : S.cal === 'naps'
      ? `<span>${semDot('g')}${G.nap === 0 ? 'nessun risveglio' : `max ${G.nap} per pisolino`}</span><span>${semDot('y')}${G.nap + 1}</span><span>${semDot('r')}${G.nap + 2} o più</span><span class="muted">numero = pisolini senza risvegli</span>`
      : '<span class="muted">più è scuro, più ha dormito (ore totali)</span>';

  const nights = sts.flatMap((s) => s.nights.filter((n) => n.end != null));
  let extra = '';
  if (nights.length >= 2) {
    const nw = (s) => wakesOf(s).length;
    const best = [...nights].sort((a, b) => nw(a) - nw(b) || sum(sleepIntervals(b, 0)) - sum(sleepIntervals(a, 0)))[0];
    const worst = [...nights].sort((a, b) => nw(b) - nw(a))[0];
    const line = (ic, s) => `<li data-act="openNight" data-id="${s.id}"><span class="ic">${ic}</span><div><div class="t">${esc(relDay(nightDay(s)))}</div><div class="sub">${semDot(sem(nw(s), G.night))}${nw(s)} ${nw(s) === 1 ? 'risveglio' : 'risvegli'} · ${fmtDur(sum(sleepIntervals(s, 0)))} di sonno</div></div></li>`;
    extra = `<div class="card"><h2>Notti del mese</h2><ul class="tl">${line('🏆', best)}${line('😟', worst)}</ul></div>`;
  }

  return `<div class="nav-row">
      <button class="iconbtn" data-act="monthPrev" aria-label="Mese precedente">◀</button>
      <div class="mid">${esc(label)}</div>
      <button class="iconbtn" data-act="monthNext" aria-label="Mese successivo">▶</button>
    </div>
    ${isCur ? '' : '<button class="btn small block" data-act="monthToday">Torna a questo mese</button>'}
    <div class="card"><h2>Calendario</h2>
      <div class="chips wrap" style="margin-top:2px">${[['wakes', '🔔 Risvegli notte'], ['naps', '☀️ Pisolini'], ['sleep', '😴 Sonno totale']].map(([k, l]) => `<button class="chip sm ${S.cal === k ? 'on' : ''}" data-act="calm" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="cal">${cells}</div>
      <div class="legend">${legend}</div></div>
    ${w.n === 0 ? '<div class="card"><p class="muted">Nessun dato in questo mese.</p></div>' : `<div class="card"><h2>Medie giornaliere (${w.n} ${w.n === 1 ? 'giorno' : 'giorni'})</h2>${avgGrid(w, p, 'mese prec.')}</div>`}
    ${extra}`;
}

/* ---------- Andamenti (grafici a linee) ---------- */
const fN = (v) => (Number.isInteger(v) ? String(v) : f1(v));
const bedMin = (ts) => { const t = (ts - dayStart(ymd(ts))) / MIN; return t < 12 * 60 ? t + 1440 : t; };
const METRICS = [
  { sec: 'Notte', k: 'wakes', ic: '🔔', l: 'Risvegli di notte', col: 'var(--wake)', f: fN, fa: f1, better: -1, eps: 0.05, goal: 'night', zero: true, get: (s) => (s.nightsEnded ? s.wakes : null) },
  { k: 'night', ic: '🌙', l: 'Sonno notturno', col: 'var(--night)', f: fmtMin, better: 1, eps: 5, get: (s) => (s.nightsEnded ? s.nightMs / MIN : null) },
  { k: 'longest', ic: '⏳', l: 'Tratto più lungo di notte', col: 'var(--night)', f: fmtMin, better: 1, eps: 5, get: (s) => (s.nightsEnded ? s.longestStretch / MIN : null) },
  { k: 'bed', ic: '🛏️', l: 'Orario di buonanotte', col: 'var(--night)', f: fmtHM, df: (v) => `${Math.round(Math.abs(v))} min`, eps: 5, get: (s) => (s.bedtime && s.nightsEnded ? bedMin(s.bedtime) : null) },
  { k: 'wakeup', ic: '☀️', l: 'Orario di sveglia', col: 'var(--nap)', f: fmtHM, df: (v) => `${Math.round(Math.abs(v))} min`, eps: 5, get: (s) => (s.wakeup ? (s.wakeup - dayStart(s.d)) / MIN : null) },
  { k: 'nfed', ic: '🤱', l: 'Allattamenti notturni', col: 'var(--feed)', f: fN, fa: f1, eps: 0.05, zero: true, get: (s) => (s.nightsEnded ? s.nightFed : null) },
  { sec: 'Pisolini', k: 'napw', ic: '🔔', l: 'Risvegli nei pisolini', col: 'var(--wake)', f: fN, fa: f1, better: -1, eps: 0.05, goal: 'nap', zero: true, get: (s, t) => (!t && s.napsDone ? s.napWakes : null) },
  { k: 'napn', ic: '☀️', l: 'Numero di pisolini', col: 'var(--nap)', f: fN, fa: f1, eps: 0.05, zero: true, get: (s, t) => (!t && (s.napCount || s.nightsEnded) ? s.napCount : null) },
  { k: 'napt', ic: '☀️', l: 'Sonno diurno totale', col: 'var(--nap)', f: fmtMin, eps: 5, get: (s, t) => (!t && s.napCount ? s.napMs / MIN : null) },
  { k: 'napd', ic: '⏱️', l: 'Durata media di un pisolino', col: 'var(--nap)', f: fmtMin, better: 1, eps: 5, get: (s, t) => (!t && s.napCount ? s.napMs / s.napCount / MIN : null) },
  { sec: 'Giornata', k: 'total', ic: '😴', l: 'Sonno totale', col: 'var(--night)', f: fmtMin, better: 1, eps: 5, get: (s, t) => (!t && s.nightsEnded && s.totalMs ? s.totalMs / MIN : null) },
  { k: 'feeds', ic: '🤱', l: 'Allattamenti (giorno + notte)', col: 'var(--feed)', f: fN, fa: f1, eps: 0.05, zero: true, get: (s, t) => (!t && s.has ? s.feedsTotal : null) },
  { k: 'meal', ic: '🥣', l: 'Pasti', col: 'var(--meal)', f: fN, fa: f1, eps: 0.05, zero: true, get: (s, t) => (!t && s.has ? s.meal : null) },
  { k: 'poop', ic: '💩', l: 'Cacche', col: 'var(--poop)', f: fN, fa: f1, eps: 0.05, zero: true, get: (s, t) => (!t && s.has ? s.poop : null) }
];

// Grafico a linee: punti giornalieri + media mobile a 7 giorni + eventuale linea dell'obiettivo
function lineChart(pts, o) {
  if (pts.length < 2) return `<p class="muted small" style="margin:8px 0 0">${pts.length ? 'Un solo dato nel periodo: servono più giorni per il grafico.' : 'Nessun dato nel periodo.'}</p>`;
  const W = 340, H = 128, PL = 40, PR = 8, PT = 8, PB = 20, n = o.n;
  const vs = pts.map((p) => p.v);
  let lo = Math.min(...vs), hi = Math.max(...vs);
  if (o.goal != null) { lo = Math.min(lo, o.goal); hi = Math.max(hi, o.goal); }
  if (o.zero) lo = Math.min(lo, 0);
  if (hi - lo < 1e-9) { hi += 1; if (!o.zero) lo -= 1; }
  const padv = (hi - lo) * 0.1;
  hi += padv; if (!(o.zero && lo === 0)) lo -= padv;
  const X = (i) => PL + (i / (n - 1)) * (W - PL - PR);
  const Y = (v) => PT + (1 - (v - lo) / (hi - lo)) * (H - PT - PB);
  const c1 = (v) => v.toFixed(1);
  let g = '';
  [0, 0.5, 1].forEach((t) => {
    const v = lo + (hi - lo) * t, y = Y(v);
    g += `<line class="lc-grid" x1="${PL}" x2="${W - PR}" y1="${c1(y)}" y2="${c1(y)}"/><text class="lc-lbl" x="${PL - 5}" y="${c1(y + 3)}" text-anchor="end">${esc(o.fmt(v))}</text>`;
  });
  if (o.goal != null) g += `<line class="lc-goal" x1="${PL}" x2="${W - PR}" y1="${c1(Y(o.goal))}" y2="${c1(Y(o.goal))}"/>`;
  const raw = pts.map((p) => `${c1(X(p.i))},${c1(Y(p.v))}`).join(' ');
  const avg = pts.map((p) => { const w = pts.filter((q) => q.i <= p.i && q.i > p.i - 7); return `${c1(X(p.i))},${c1(Y(mean(w.map((q) => q.v))))}`; }).join(' ');
  const dots = pts.map((p) => `<circle class="lc-dot" cx="${c1(X(p.i))}" cy="${c1(Y(p.v))}" r="2.3"/>`).join('');
  const xl = [0, Math.floor((n - 1) / 2), n - 1].map((i, k) => `<text class="lc-lbl" x="${c1(X(i))}" y="${H - 5}" text-anchor="${k === 0 ? 'start' : k === 2 ? 'end' : 'middle'}">${esc(dayShort(o.days[i]))}</text>`).join('');
  return `<svg class="lc" viewBox="0 0 ${W} ${H}" role="img">${g}<polyline class="lc-raw" points="${raw}"/>${dots}<polyline class="lc-avg" style="stroke:${o.color}" points="${avg}"/>${xl}</svg>`;
}

function trendHTML() {
  const n = S.range, today = todayStr(), cache = makeCache(), G = goals();
  const days = daysBack(n), prev = daysBack(n, addDays(today, -n));
  let sec = '', out = `<p class="muted small" style="margin:6px 2px">Punti = ogni giorno · linea colorata = media mobile a 7 giorni${'' } · linea verde tratteggiata = obiettivo. Confronto con i ${n} giorni precedenti.</p>`;
  METRICS.forEach((m) => {
    if (m.sec && m.sec !== sec) { sec = m.sec; out += `<h3 class="sech">${m.sec}</h3>`; }
    const pts = [];
    days.forEach((d, i) => { const v = m.get(cache(d), d === today); if (v != null) pts.push({ i, v, d }); });
    const pv = prev.map((d) => m.get(cache(d), false)).filter((v) => v != null);
    const avg = mean(pts.map((p) => p.v)), pavg = mean(pv);
    const fa = m.fa || m.f;
    let dl = '';
    if (avg != null && pavg != null) {
      const diff = avg - pavg;
      if (Math.abs(diff) < m.eps) dl = '<span class="delta">= come il periodo prec.</span>';
      else {
        const good = m.better ? (diff * m.better > 0 ? 'good' : 'bad') : '';
        dl = `<span class="delta ${good}">${diff > 0 ? '▲ +' : '▼ −'}${(m.df || ((v) => fa(Math.abs(v))))(diff)} vs periodo prec.</span>`;
      }
    }
    out += `<div class="card"><div class="mhead"><b>${m.ic} ${esc(m.l)}</b><span><span class="big2">${avg != null ? esc(fa(avg)) : '–'}</span> <span class="muted small">media</span></span></div>
      ${dl ? `<div>${dl}</div>` : ''}
      ${lineChart(pts, { n, days, fmt: m.f, color: m.col, goal: m.goal ? G[m.goal] : null, zero: m.zero })}</div>`;
  });
  return out;
}

/* ---------- Ritmo (ogni riga è un giorno, 0-24) ---------- */
function rhythmHTML() {
  const n = S.range, now = Date.now(), days = daysBack(n).reverse(); // dal più recente
  const iv = [];
  S.sleeps.forEach((s) => sleepIntervals(s, now).forEach(([a, b]) => iv.push([a, b, s.type])));
  const W = 340, PL = 46, PR = 6, pw = W - PL - PR, rowH = n <= 30 ? 14 : 5, gap = n <= 30 ? 3 : 1, top = 14;
  const H = top + days.length * (rowH + gap) + 4;
  let svg = '';
  [0, 6, 12, 18, 24].forEach((h) => {
    const x = (PL + (h / 24) * pw).toFixed(1);
    svg += `<line class="rh-g" x1="${x}" x2="${x}" y1="${top - 3}" y2="${H - 4}"/><text class="rh-l" x="${x}" y="9" text-anchor="middle">${h}</text>`;
  });
  days.forEach((d, i) => {
    const y = top + i * (rowH + gap), a = dayStart(d), b = dayEnd(d);
    svg += `<rect class="rh-bg" x="${PL}" y="${y}" width="${pw}" height="${rowH}" rx="2"/>`;
    iv.forEach(([s0, e0, type]) => {
      const lo = Math.max(s0, a), hi = Math.min(e0, b);
      if (hi > lo) svg += `<rect class="${type === 'night' ? 'rh-n' : 'rh-p'}" x="${(PL + ((lo - a) / (b - a)) * pw).toFixed(1)}" y="${y}" width="${Math.max(((hi - lo) / (b - a)) * pw, 0.8).toFixed(1)}" height="${rowH}"/>`;
    });
    if (n <= 30 || i % 7 === 0) svg += `<text class="rh-l" x="${PL - 4}" y="${y + rowH - (n <= 30 ? 3 : 0)}" text-anchor="end">${esc(wdShort(d))}</text>`;
    svg += `<rect x="0" y="${y}" width="${W}" height="${rowH + gap}" fill="transparent" data-act="openDay" data-d="${d}"/>`;
  });
  return `<div class="card"><h2>Ritmo dei giorni</h2>
    <p class="muted small" style="margin-top:0">Ogni riga è un giorno (da 0 a 24). I vuoti dentro le barre sono i risvegli. Tocca una riga per aprire il giorno.</p>
    <svg class="rh" viewBox="0 0 ${W} ${H}" role="img" aria-label="Ritmo dei giorni">${svg}</svg>
    <div class="legend"><span><i class="dot night"></i>Notte</span><span><i class="dot nap"></i>Pisolini</span></div></div>`;
}

/* ---------- Notti in fila ---------- */
function nightStrip(s, now) {
  const W = 200, base = dayStart(nightDay(s)) - 6 * HOUR, span = 15 * HOUR; // asse fisso 18:00 → 09:00 per confrontare le notti
  const X = (t) => Math.max(0, Math.min(W, ((t - base) / span) * W));
  const end = s.end ?? now;
  let h = '<rect x="0" y="2" width="200" height="16" rx="3" fill="var(--card2)"/>';
  [2, 6, 10, 14].forEach((k) => { h += `<rect x="${((k / 15) * W).toFixed(1)}" y="2" width="0.8" height="16" fill="var(--line)"/>`; });
  sleepIntervals(s, now).forEach(([a, b]) => { h += `<rect x="${X(a).toFixed(1)}" y="2" width="${Math.max(X(b) - X(a), 1).toFixed(1)}" height="16" fill="var(--night)"/>`; });
  wakesOf(s).forEach((w) => {
    const e = w.end ?? end; if (e <= w.start) return;
    h += `<rect x="${X(w.start).toFixed(1)}" y="2" width="${Math.max(X(e) - X(w.start), 1.6).toFixed(1)}" height="16" fill="var(--wake)"/>`;
    if (w.fed) h += `<rect x="${X(w.start).toFixed(1)}" y="18" width="${Math.max(X(e) - X(w.start), 1.6).toFixed(1)}" height="4" fill="var(--feed)"/>`;
  });
  return h;
}

function nightsHTML() {
  const G = goals(), now = Date.now(), from = now - S.range * 24 * HOUR;
  const list = S.sleeps.filter((s) => s.type === 'night' && s.start >= from).sort((a, b) => b.start - a.start);
  if (!list.length) return '<div class="card"><p class="muted">Nessuna notte nel periodo.</p></div>';
  const done = list.filter((s) => s.end != null);
  const nw = (s) => wakesOf(s).length;
  const ok = done.filter((s) => nw(s) <= G.night).length;
  const rows = list.map((s) => { const c = nw(s); return `<div class="nrow" data-act="openNight" data-id="${s.id}"><span class="d">${esc(wdShort(nightDay(s)))}</span>
    <svg viewBox="0 0 200 22" preserveAspectRatio="none">${nightStrip(s, now)}</svg><span class="b ${sem(c, G.night)}">${c}</span></div>`; }).join('');
  return `<div class="card"><h2>Notti in fila · ${list.length}</h2>
    ${done.length ? `<p style="margin:0 0 6px">Media <b>${f1(mean(done.map(nw)))}</b> risvegli · <b>${ok}</b> notti su ${done.length} nell'obiettivo (max ${G.night}).</p>` : ''}
    <div class="nrow hd" style="cursor:default"><span class="d"></span><div class="axl"><span>18</span><span>21</span><span>00</span><span>03</span><span>06</span><span>09</span></div><span class="b"></span></div>
    ${rows}
    <div class="legend"><span><i class="dot night"></i>Dorme</span><span><i class="dot wake"></i>Sveglio</span><span><i class="dot feed"></i>Allattato</span><span class="muted">numero = risvegli · tocca per aprire</span></div></div>`;
}

/* ---------- Obiettivi (semaforo) ---------- */
function goalsHTML() {
  const G = goals(), now = Date.now();
  const nights = S.sleeps.filter((s) => s.type === 'night' && s.end != null).sort((a, b) => a.start - b.start);
  const naps = S.sleeps.filter((s) => s.type === 'nap' && s.end != null).sort((a, b) => a.start - b.start);
  const nw = (s) => wakesOf(s).length;
  const streak = (arr, goal) => { let c = 0; for (let i = arr.length - 1; i >= 0 && nw(arr[i]) <= goal; i--) c++; return c; };
  const best = (arr, goal) => { let b = 0, c = 0; arr.forEach((s) => { if (nw(s) <= goal) { c++; b = Math.max(b, c); } else c = 0; }); return b; };
  const within = (arr, goal, days) => { const l = arr.filter((s) => s.start >= now - days * 24 * HOUR); return { n: l.length, ok: l.filter((s) => nw(s) <= goal).length }; };
  const bar = (label, r) => `<div style="margin:10px 0 2px"><div class="mhead"><span>${label}</span><b>${r.n ? `${r.ok}/${r.n} · ${Math.round((r.ok / r.n) * 100)}%` : '–'}</b></div><div class="pbar"><i style="width:${r.n ? (r.ok / r.n) * 100 : 0}%"></i></div></div>`;
  const dots = (arr, goal, k) => `<div class="dots">${arr.slice(-21).map((s) => `<div class="dt ${sem(nw(s), goal)}" data-act="openNight" data-id="${s.id}">${nw(s)}</div>`).join('')}</div>`;

  const block = (title, ic, arr, goal, unit, rule) => {
    if (!arr.length) return `<div class="card"><h2>${ic} ${title}</h2><p class="muted">Ancora nessun dato.</p></div>`;
    const last = arr[arr.length - 1], c = nw(last), s = sem(c, goal), isNight = last.type === 'night', lastDay = isNight ? nightDay(last) : ymd(last.start);
    const l7 = arr.slice(-7), p7 = arr.slice(-14, -7);
    const a7 = mean(l7.map(nw)), ap7 = p7.length ? mean(p7.map(nw)) : null;
    const trend = ap7 == null ? '' : (Math.abs(a7 - ap7) < 0.05 ? 'come i 7 precedenti' : `${a7 < ap7 ? '▼ meglio' : '▲ peggio'} dei 7 precedenti (${f1(ap7)})`);
    return `<div class="card"><h2>${ic} ${title}</h2>
      <div class="bigsem"><div class="circle ${s}">${c}</div><div><b>${isNight ? `Ultima notte: ${lastDay === todayStr() ? 'stanotte' : esc(relDay(lastDay))}` : `Ultimo pisolino: ${esc(relDay(lastDay))}`}</b><div class="muted small">${c} ${c === 1 ? 'risveglio' : 'risvegli'} · ${rule}</div></div></div>
      <div class="grid"><div class="stat"><div class="k">🔥 Serie in corso</div><div class="v">${streak(arr, goal)}</div><div class="d">${unit} di fila nell'obiettivo</div></div>
        <div class="stat"><div class="k">🏆 Serie migliore</div><div class="v">${best(arr, goal)}</div><div class="d">${unit} di fila</div></div>
        <div class="stat"><div class="k">Media ultimi 7</div><div class="v">${f1(a7)}</div><div class="d">${trend}</div></div>
        <div class="stat"><div class="k">Totale registrato</div><div class="v">${arr.length}</div><div class="d">${unit}</div></div></div>
      ${bar('Ultimi 7 giorni', within(arr, goal, 7))}${bar('Ultimi 14 giorni', within(arr, goal, 14))}${bar('Ultimi 30 giorni', within(arr, goal, 30))}
      <div class="muted small" style="margin-top:10px">Ultimi ${Math.min(21, arr.length)} (numero = risvegli, tocca per aprire)</div>${dots(arr, goal)}</div>`;
  };
  const opt = (max, cur) => Array.from({ length: max + 1 }, (_, i) => `<option value="${i}" ${i === cur ? 'selected' : ''}>${i}</option>`).join('');
  return `${block('Notti', '🌙', nights, G.night, 'notti', `obiettivo max ${G.night}`)}
    ${block('Pisolini', '☀️', naps, G.nap, 'pisolini', G.nap === 0 ? 'obiettivo: nessun risveglio' : `obiettivo max ${G.nap}`)}
    <div class="card"><h2>Modifica obiettivi</h2>
      <p class="muted small" style="margin-top:0">Semaforo: 🟢 nell'obiettivo · 🟡 un risveglio in più · 🔴 di più. Gli obiettivi valgono per entrambi i telefoni.</p>
      <div class="r2"><label>Notte: massimo risvegli<select data-change="goalNight">${opt(8, G.night)}</select></label>
      <label>Pisolino: massimo risvegli<select data-change="goalNap">${opt(3, G.nap)}</select></label></div></div>`;
}

/* =====================================================================
   CERCA  (ricerca testuale in italiano, tutta sul telefono: nessun servizio esterno)
   Frasi capite: «pisolino 2 ore», «pisolino più di 90 minuti», «secondo pisolino
   senza risvegli», «notte meno di 3 risvegli», «notte allattato», «cacca ieri»,
   «pasto ultima settimana», «dentino» (cerca nelle note), «ultima volta».
   ===================================================================== */
const NUMW = { uno: 1, una: 1, un: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10 };
const STOP = new Set(('come era erano andata andato andati andate stato stata stati durato durata dura durare quando quanto quanta quante quanti volte volta sono hanno fatto fatti nelle negli nella nello dello della delle degli dei del con senza per che cosa dopo tutti tutte tutto ogni dalle dalla alle alla mia suo sua suoi lui giorno giorni ore ora minuti minuto circa piu meno oltre almeno massimo molto poco quello quella questo questa cerca trova mostra fammi dammi vedi vedere dimmi ricorda ricordi fra tra sul sulla sulle nel nei fino anche ero allora poi pure ancora sempre dentro fuori').split(' '));
const OPW = '(piu di|oltre|almeno|sopra|superiore a|maggiore di|meno di|sotto|massimo|al massimo|fino a|entro|max|circa|intorno a|di)';
const opOf = (w) => {
  if (!w) return 'eq';
  if (/piu di|oltre|sopra|superiore|maggiore/.test(w)) return 'gt';
  if (/almeno/.test(w)) return 'ge';
  if (/meno di|sotto/.test(w)) return 'lt';
  if (/massimo|fino a|entro|max/.test(w)) return 'le';
  return 'eq';
};
const OPLBL = { gt: 'più di', ge: 'almeno', lt: 'meno di', le: 'al massimo', eq: 'circa' };

function parseQuery(raw) {
  let t = ` ${fold(raw).replace(/[’`´]/g, "'")} `;
  const P = { ent: null, dur: null, wk: null, from: null, to: null, days: null, ord: null, tod: null, last: false, fed: false, noteTerms: [] };
  const cut = (re, fn) => { const m = t.match(re); if (!m) return false; t = t.replace(re, ' '); if (fn) fn(m); return true; };
  const today = todayStr();

  t = t.replace(/\bun'? ?ora e mezza\b|\bora e mezza\b/g, ' 90 minuti ')
    .replace(/\bmezz'? ?ora\b|\bmezzora\b/g, ' 30 minuti ')
    .replace(/\bun'ora\b/g, ' 1 ora ')
    .replace(/'/g, ' ');
  t = t.replace(/\b(uno|una|un|due|tre|quattro|cinque|sei|sette|otto|nove|dieci)\b(?=\s*(?:ore\b|ora\b|h\b|minut|min\b|risvegl|giorni\b))/g, (m) => NUMW[m]);

  // periodo
  if (!cut(/\bieri\b/, () => { P.from = P.to = addDays(today, -1); })
    && !cut(/\boggi\b/, () => { P.from = P.to = today; })
    && !cut(/\bultim[ie]\s+(\d+)\s+giorni\b/, (m) => { P.days = +m[1]; })
    && !cut(/\bultim[ie]\s+(\d+)\s+mesi\b/, (m) => { P.days = +m[1] * 30; })
    && !cut(/\b(?:ultima settimana|settimana scorsa|questa settimana|ultimi giorni)\b/, () => { P.days = 7; })) {
    cut(/\b(?:ultimo mese|mese scorso|questo mese)\b/, () => { P.days = 30; });
  }
  if (P.days) { P.from = addDays(today, -(P.days - 1)); P.to = today; }
  cut(/\bultim[oa]\b(?:\s+volta\b)?/, () => { P.last = true; });

  // ordinale del pisolino, momento della giornata
  if (/pisolin/.test(t)) cut(/\b(primo|prima|secondo|seconda|terzo|terza|quarto|quarta)\b/, (m) => { P.ord = { primo: 1, prima: 1, secondo: 2, seconda: 2, terzo: 3, terza: 3, quarto: 4, quarta: 4 }[m[1]]; });
  if (!cut(/\bmattin\w*/, () => { P.tod = 'm'; }) && !cut(/\bpomerigg\w*/, () => { P.tod = 'p'; })) cut(/\b(?:sera|serata)\b/, () => { P.tod = 'e'; });

  // risvegli
  cut(/\b(?:senza|nessun|nessuno|zero)\s+(?:risvegl\w*|interruzion\w*)/, () => { P.wk = { op: 'eq', n: 0 }; })
    || cut(/\b(?:ininterrott\w*|filat\w*|di fila|senza interruzion\w*)/, () => { P.wk = { op: 'eq', n: 0 }; })
    || cut(new RegExp(`\\b${OPW}?\\s*(\\d+)\\s*risvegl\\w*`), (m) => { P.wk = { op: opOf(m[1]), n: +m[2] }; })
    || cut(/\bcon\s+(?:dei\s+)?risvegl\w*/, () => { P.wk = { op: 'gt', n: 0 }; });

  // durata
  const setDur = (w, mins) => { P.dur = { op: opOf(w), min: mins }; };
  cut(new RegExp(`\\b${OPW}?\\s*(\\d+)\\s*h\\s*(\\d{1,2})\\b`), (m) => setDur(m[1], +m[2] * 60 + +m[3]))
    || cut(new RegExp(`\\b${OPW}?\\s*(\\d+)\\s*(?:ore|ora)\\s+e\\s+(\\d{1,2})\\b(?:\\s*(?:minuti|min)\\b)?`), (m) => setDur(m[1], +m[2] * 60 + +m[3]))
    || cut(new RegExp(`\\b${OPW}?\\s*(\\d+)\\s*(?:ore|ora)\\s+(\\d{1,2})\\s*(?:minuti|min)\\b`), (m) => setDur(m[1], +m[2] * 60 + +m[3]))
    || cut(new RegExp(`\\b${OPW}?\\s*(\\d+(?:[.,]\\d+)?)\\s*(?:ore|ora|h)\\b`), (m) => setDur(m[1], Math.round(parseFloat(m[2].replace(',', '.')) * 60)))
    || cut(new RegExp(`\\b${OPW}?\\s*(\\d+)\\s*(?:minuti|minuto|min)\\b`), (m) => setDur(m[1], +m[2]));

  // cosa si cerca
  if (/pisolin/.test(t)) P.ent = 'nap';
  else if (/\bnott\w*/.test(t)) P.ent = 'night';
  else if (/\bcacc\w*/.test(t)) P.ent = 'poop';
  else if (/\bpast[oi]\b|svezzament\w*|\bpapp[ae]\b/.test(t)) P.ent = 'meal';
  else if (/allattament\w*|poppat\w*/.test(t)) P.ent = 'breast';
  t = t.replace(/pisolin\w*|\bnott\w*|\bcacc\w*|\bpast[oi]\b|svezzament\w*|\bpapp[ae]\b|allattament\w*|poppat\w*/g, ' ');
  if (cut(/\ballattat\w*/)) { if (P.ent === 'nap' || P.ent === 'night') P.fed = true; else if (!P.ent) P.ent = 'breast'; }
  if (cut(/\brisvegl\w*/) && !P.ent) P.ent = 'night';

  P.noteTerms = t.split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w) && !/^\d+$/.test(w));
  if (!P.ent) { if (P.noteTerms.length) P.ent = 'note'; else if (P.from) P.ent = 'day'; }
  return P;
}

function chipsOf(P) {
  const c = [];
  c.push({ nap: '☀️ Pisolini', night: '🌙 Notti', poop: '💩 Cacche', meal: '🥣 Pasti', breast: '🤱 Allattamenti', note: '📝 Note', day: '📅 Giorni' }[P.ent]);
  if (P.ord) c.push(`${P.ord}º pisolino del giorno`);
  if (P.tod) c.push({ m: 'mattina', p: 'pomeriggio', e: 'sera' }[P.tod]);
  if (P.dur) c.push(`durata ${OPLBL[P.dur.op]} ${fmtMin(P.dur.min)}`);
  if (P.wk) c.push(P.wk.op === 'eq' && P.wk.n === 0 ? 'senza risvegli' : `${P.wk.op === 'eq' ? '' : OPLBL[P.wk.op] + ' '}${P.wk.n} ${P.wk.n === 1 ? 'risveglio' : 'risvegli'}`.replace(/^circa /, ''));
  if (P.fed) c.push('allattato');
  if (P.from) c.push(P.from === P.to ? relDay(P.from) : `ultimi ${P.days || '…'} giorni`);
  if (P.last) c.push('ultima volta');
  if (P.ent !== 'note') P.noteTerms.forEach((w) => c.push(`nota: “${w}”`)); else P.noteTerms.forEach((w) => c.push(`“${w}”`));
  return c;
}

function runSearch(P) {
  const G = goals(), cache = makeCache();
  const inP = (d) => (!P.from || d >= P.from) && (!P.to || d <= P.to);
  const cmp = (op, v, n, tol) => (op === 'gt' ? v > n : op === 'ge' ? v >= n : op === 'lt' ? v < n : op === 'le' ? v <= n : Math.abs(v - n) <= tol);
  const noteOk = (d) => !P.noteTerms.length || P.noteTerms.every((w) => fold(noteOf(d)).includes(w));
  const nights = S.sleeps.filter((s) => s.type === 'night' && s.end != null).sort((a, b) => a.start - b.start);
  const napsAll = S.sleeps.filter((s) => s.type === 'nap').sort((a, b) => a.start - b.start);
  const byDay = {};
  napsAll.forEach((s) => { const d = ymd(s.start); (byDay[d] = byDay[d] || []).push(s.id); });
  const nightAfter = (ts) => { const n = nights.find((x) => x.start >= ts); return n && n.start - ts <= 20 * HOUR ? n : null; };
  const nwk = (s) => wakesOf(s).length;
  const eff = (s) => sum(sleepIntervals(s, 0)) / MIN;
  const noteLine = (d) => { const n = noteOf(d); return n ? `<div class="sub">📝 ${esc(n.length > 140 ? `${n.slice(0, 140)}…` : n)}</div>` : ''; };
  const baseW = nights.length ? mean(nights.map(nwk)) : null;
  const lines = [];
  let all = [], render = () => '';
  const rv = (n) => (n === 1 ? 'risveglio' : 'risvegli');
  // «Trovato 1 pisolino» / «Trovati 5 pisolini» (f = femminile)
  const found = (n, one, many, f = false) => (n === 1 ? `Trovat${f ? 'a' : 'o'} <b>1</b> ${one}` : `Trovat${f ? 'e' : 'i'} <b>${n}</b> ${many}`);

  if (P.ent === 'nap') {
    all = napsAll.filter((s) => {
      if (s.end == null) return false;
      const d = ymd(s.start);
      if (!inP(d) || !noteOk(d)) return false;
      if (P.ord && byDay[d].indexOf(s.id) + 1 !== P.ord) return false;
      if (P.tod) { const h = new Date(s.start).getHours(); if ((P.tod === 'm' && h >= 12) || (P.tod === 'p' && (h < 12 || h >= 17)) || (P.tod === 'e' && h < 17)) return false; }
      if (P.dur && !cmp(P.dur.op, eff(s), P.dur.min, 15)) return false;
      if (P.wk && !cmp(P.wk.op, nwk(s), P.wk.n, 0)) return false;
      if (P.fed && !(s.wakes || []).some((w) => w.fed)) return false;
      return true;
    }).sort((a, b) => b.start - a.start);
    if (all.length) {
      lines.push(`${found(all.length, 'pisolino', 'pisolini')}, durata media <b>${fmtMin(mean(all.map(eff)))}</b>.`);
      if (!P.wk) lines.push(`<b>${all.filter((s) => !nwk(s)).length}</b> su ${all.length} senza risvegli.`);
      const fol = all.map((s) => nightAfter(s.end)).filter(Boolean);
      if (fol.length) {
        const ok = fol.filter((n) => nwk(n) <= G.night).length;
        lines.push(`🌙 La notte dopo: in media <b>${f1(mean(fol.map(nwk)))}</b> risvegli${baseW != null ? ` (su tutte le notti: ${f1(baseW)})` : ''} · ${ok} notti su ${fol.length} entro l'obiettivo.${fol.length < 5 ? ' <span class="muted">Campione piccolo.</span>' : ''}`);
      }
    }
    render = (s) => {
      const d = ymd(s.start), idx = byDay[d].indexOf(s.id) + 1, nw = nwk(s), st = cache(d), nx = nightAfter(s.end);
      let nxl = '<div class="sub">Notte dopo: non ancora registrata</div>';
      if (nx) { const c = nwk(nx), iv = sleepIntervals(nx, 0); nxl = `<div class="nx" data-act="openNight" data-id="${nx.id}">🌙 Notte dopo: ${semDot(sem(c, G.night))}<b>${c} ${c === 1 ? 'risveglio' : 'risvegli'}</b> · ${fmtDur(sum(iv))} di sonno · tratto più lungo ${fmtDur(Math.max(0, ...iv.map((i) => i[1] - i[0])))}</div>`; }
      return `<div class="res" data-act="openNight" data-id="${s.id}"><div class="t">☀️ ${esc(relDay(d))} · ${idx}º pisolino</div>
        <div class="sub">${fmtT(s.start)} → ${fmtT(s.end)} · ${fmtDur(sum(sleepIntervals(s, 0)))} · ${semDot(sem(nw, G.nap))}${nw ? `${nw} ${nw === 1 ? 'risveglio' : 'risvegli'}` : 'senza risvegli'}</div>
        <div class="sub">Giornata: ${st.napCount} pisolini · ${fmtDur(st.napMs)} di sonno diurno${st.napWakes ? ` · ${st.napWakes} ${rv(st.napWakes)} nei pisolini` : ''}</div>${nxl}${noteLine(d)}</div>`;
    };
  } else if (P.ent === 'night') {
    all = nights.filter((s) => {
      const d = nightDay(s);
      if (!inP(d) || !noteOk(d)) return false;
      if (P.dur && !cmp(P.dur.op, eff(s), P.dur.min, 15)) return false;
      if (P.wk && !cmp(P.wk.op, nwk(s), P.wk.n, 0)) return false;
      if (P.fed && !(s.wakes || []).some((w) => w.fed)) return false;
      return true;
    }).sort((a, b) => b.start - a.start);
    if (all.length) {
      const ok = all.filter((s) => nwk(s) <= G.night).length;
      lines.push(`${found(all.length, 'notte', 'notti', true)}: in media <b>${f1(mean(all.map(nwk)))}</b> risvegli${baseW != null ? ` (su tutte le notti: ${f1(baseW)})` : ''} · ${ok} entro l'obiettivo (max ${G.night}) · sonno medio <b>${fmtMin(mean(all.map(eff)))}</b>.`);
      const nap0 = (s) => cache(ymd(s.start)).napMs;
      lines.push(`☀️ Il giorno prima: in media <b>${fmtDur(mean(all.map(nap0)))}</b> di pisolini${nights.length ? ` (su tutte le notti: ${fmtDur(mean(nights.map(nap0)))})` : ''}.`);
    }
    render = (s) => {
      const d = nightDay(s), iv = sleepIntervals(s, 0), c = nwk(s), fed = (s.wakes || []).filter((w) => w.fed).length, st0 = cache(ymd(s.start));
      return `<div class="res" data-act="openNight" data-id="${s.id}"><div class="t">🌙 ${esc(relDay(d))} · ${fmtT(s.start)} → ${fmtT(s.end)}</div>
        <div class="sub">${semDot(sem(c, G.night))}${c} ${c === 1 ? 'risveglio' : 'risvegli'} · 🤱 ${fed} · ${fmtDur(sum(iv))} di sonno · tratto più lungo ${fmtDur(Math.max(0, ...iv.map((i) => i[1] - i[0])))}</div>
        <div class="sub">Il giorno prima: ${st0.napCount} pisolini · ${fmtDur(st0.napMs)}${st0.napWakes ? ` · ${st0.napWakes} ${rv(st0.napWakes)} nei pisolini` : ''}</div>${noteLine(d)}</div>`;
    };
  } else if (P.ent === 'poop' || P.ent === 'meal' || P.ent === 'breast') {
    const nm = { poop: ['cacca', 'cacche', '💩', true], meal: ['pasto', 'pasti', '🥣', false], breast: ['allattamento', 'allattamenti', '🤱', false] }[P.ent];
    const evs = S.events.filter((e) => e.kind === P.ent).sort((a, b) => a.ts - b.ts);
    all = evs.filter((e) => inP(ymd(e.ts)) && noteOk(ymd(e.ts))).sort((a, b) => b.ts - a.ts);
    if (all.length) {
      const span = P.from ? Math.round((dayStart(P.to || todayStr()) - dayStart(P.from)) / (24 * HOUR)) + 1 : Math.max(1, Math.round((dayStart(todayStr()) - dayStart(ymd(evs[0].ts))) / (24 * HOUR)) + 1);
      lines.push(`${found(all.length, nm[0], nm[1], nm[3])} · circa <b>${f1(all.length / span)}</b> al giorno.`);
      lines.push(`Ultima volta: <b>${esc(relDay(ymd(all[0].ts)))}</b> alle ${fmtT(all[0].ts)}.`);
    }
    render = (e) => {
      const d = ymd(e.ts), st = cache(d), idx = evs.filter((x) => ymd(x.ts) === d && x.ts <= e.ts).length;
      return `<div class="res" data-act="openDay" data-d="${d}"><div class="t">${nm[2]} ${esc(relDay(d))} · ${fmtT(e.ts)}</div>
        <div class="sub">n. ${idx} del giorno · giornata: ${fmtDur(st.totalMs)} di sonno${st.nightsEnded ? ` · notte ${st.wakes} risvegli` : ''}</div>${noteLine(d)}</div>`;
    };
  } else if (P.ent === 'note') {
    all = S.notes.filter((n) => inP(n.id) && noteOk(n.id)).sort((a, b) => (a.id < b.id ? 1 : -1));
    if (all.length) lines.push(`${found(all.length, 'nota', 'note', true)}.`);
    render = (n) => {
      const st = cache(n.id);
      return `<div class="res" data-act="openDay" data-d="${n.id}"><div class="t">📝 ${esc(relDay(n.id))}</div><div class="sub pre">${esc(n.text)}</div>
        <div class="sub">Quel giorno: ${fmtDur(st.totalMs)} di sonno${st.nightsEnded ? ` · notte ${semDot(sem(st.wakes, G.night))}${st.wakes} risvegli` : ''}${st.napsDone ? ` · pisolini ${st.napsClean}/${st.napsDone} senza risvegli` : ''}</div></div>`;
    };
  } else if (P.ent === 'day') {
    const from = P.from, to = P.to || todayStr();
    all = [];
    for (let d = to; d >= from && all.length < 60; d = addDays(d, -1)) if (cache(d).has) all.push(d);
    if (all.length) lines.push(`<b>${all.length}</b> ${all.length === 1 ? 'giorno' : 'giorni'} con dati.`);
    render = (d) => {
      const st = cache(d);
      return `<div class="res" data-act="openDay" data-d="${d}"><div class="t">📅 ${esc(relDay(d))} · ${fmtDur(st.totalMs)} di sonno</div>
        <div class="sub">${st.nightsEnded ? `${semDot(sem(st.wakes, G.night))}notte ${st.wakes} risvegli` : 'notte non registrata'} · pisolini ${st.napsDone ? `${st.napsClean}/${st.napsDone} senza risvegli` : '–'} · 🤱 ${st.feedsTotal} · 💩 ${st.poop}</div>${noteLine(d)}</div>`;
    };
  }
  const limit = P.last ? 1 : 30;
  return { total: all.length, lines, items: all.slice(0, limit).map(render), more: Math.max(0, all.length - limit), last: P.last };
}

const EXAMPLES = ['pisolino 2 ore', 'pisolino senza risvegli', 'secondo pisolino più di 1 ora', 'notte meno di 3 risvegli', 'notte allattato', 'ultimo pisolino di 90 minuti', 'cacca ieri', 'pasto ultima settimana', 'ieri', 'dentino'];

function searchHTML() {
  const q = (S.q || '').trim();
  const ex = `<div class="chips wrap">${EXAMPLES.map((e) => `<button class="chip sm" data-act="ask" data-q="${esc(e)}">${esc(e)}</button>`).join('')}</div>`;
  if (!q) {
    return `<div class="card"><h2>Cosa puoi chiedere</h2>
      <p class="muted small" style="margin-top:0">Scrivi una frase corta: l'app cerca tra i dati già registrati e, per ogni risultato, ti fa vedere com'è andata la giornata e <b>la notte dopo</b>. Tocca un esempio:</p>${ex}
      <p class="muted small">Parole utili: <b>pisolino, notte, cacca, pasto, allattamento</b> · durata (<b>2 ore, 90 minuti, più di, meno di</b>) · <b>risvegli</b> (<b>senza risvegli, 3 risvegli, massimo 3</b>) · <b>primo/secondo/terzo</b> pisolino · <b>mattina/pomeriggio/sera</b> · <b>ieri, ultima settimana, ultimo mese, ultima volta</b> · qualsiasi altra parola cerca nelle note del giorno.</p></div>`;
  }
  const P = parseQuery(q);
  if (!P.ent) return `<div class="card"><p>Non ho capito la richiesta. Prova con una frase come queste:</p>${ex}</div>`;
  const chips = `<div class="chips wrap">${chipsOf(P).map((c) => `<span class="chip sm info">${esc(c)}</span>`).join('')}</div>`;
  const R = runSearch(P);
  if (!R.total) return `${chips}<div class="card"><p class="muted" style="margin:0">Nessun risultato. Prova ad allargare la ricerca (meno filtri o un periodo più lungo).</p></div>`;
  return `${chips}<div class="sumbox">${R.lines.map((l) => `<p>${l}</p>`).join('')}${R.last ? '<p class="muted small">Mostro solo l\'ultima volta; il riepilogo conta tutte.</p>' : ''}</div>
    <div class="card">${R.items.join('')}${R.more ? `<p class="muted small" style="margin:10px 0 0">…e altri ${R.more}. Restringi la ricerca per vederli.</p>` : ''}</div>`;
}

function searchViewHTML() {
  return `<form id="sform" class="sbox"><input type="text" id="q" value="${esc(S.q)}" placeholder="Es. pisolino 2 ore, notte meno di 3 risvegli…" autocomplete="off" enterkeyhint="search"><button class="btn primary" type="submit">Cerca</button></form>
    ${S.q ? '<div style="margin:-2px 0 4px"><button class="btn small" data-act="ask" data-q="">✖ Cancella ricerca</button></div>' : ''}
    <div id="results">${searchHTML()}</div>`;
}

/* ---------- Altro ---------- */
function moreHTML() {
  return `<div class="card"><h2>Nome del piccolo</h2>
      <label><input type="text" id="nameInput" value="${esc(S.settings.childName || '')}" maxlength="30" placeholder="Nome"></label>
      <button class="btn primary block" data-act="saveName">Salva nome</button></div>
    <div class="card"><h2>Suggerimenti</h2>
      <label class="chk"><input type="checkbox" data-change="toggleSugg" ${localStorage.getItem('nanna_sugg_off') === '1' ? '' : 'checked'}> Mostra il suggerimento sul prossimo pisolino (solo su questo telefono)</label></div>
    <div class="card"><h2>Account</h2>
      <p>${S.mode === 'firebase' ? `Collegato come <b>${esc(who())}</b>` : 'Modalità prova (nessun account)'}</p>
      ${S.mode === 'firebase' ? `<p class="muted small">${localStorage.getItem('nanna_remember') === '0' ? 'Accesso non mantenuto: uscirai chiudendo l\'app.' : 'Accesso mantenuto su questo telefono finché non premi Esci.'}</p><button class="btn block" data-act="logout">Esci</button>` : ''}</div>
    <div class="card"><h2>Pisolini spezzati</h2><p class="muted small" style="margin-top:0">Se prima i pisolini venivano staccati e riattaccati, qui puoi unirli in un solo pisolino con i risvegli. Vedi l'anteprima prima di confermare.</p>
      <button class="btn block" data-act="fixNaps">🧩 Cerca pisolini da unire</button></div>
    <div class="card"><h2>Documento per l'assistente</h2><p class="muted small">Descrive come è fatta l'app. Dallo a un'AI insieme ai file quando vuoi farla modificare.</p>
      <div class="row2"><button class="btn" data-act="copyDoc">📋 Copia</button><button class="btn" data-act="showDoc">👁️ Leggi</button></div></div>
    <div class="card"><h2>Backup</h2><p class="muted small">Scarica una copia di tutti i dati in un file.</p>
      <button class="btn block" data-act="export">⬇️ Scarica backup (JSON)</button></div>
    <div class="card"><h2>Novità · versione ${VERSION}</h2>
      ${NOTES.map((n) => `<p><b>v${n.v}</b></p><ul>${n.t.map((t) => `<li class="small">${esc(t)}</li>`).join('')}</ul>`).join('')}</div>`;
}

/* =====================================================================
   DETTAGLIO NOTTE / PISOLINO (grafico): sonno, risvegli e allattamenti
   ===================================================================== */
// Prepara i dati: tratti di sonno, risvegli numerati, sveglia finale
function nightModel(s) {
  const now = Date.now(), end = s.end ?? now;
  const sleeps = sleepIntervals(s, now);
  const ws = [...(s.wakes || [])].sort((a, b) => a.start - b.start);
  const wakes = [];
  let morning = null; // risveglio finale: la notte (o il pisolino) è stata chiusa mentre era sveglio
  ws.forEach((w) => {
    if (w.end == null && s.end != null) morning = w;
    else wakes.push({ start: w.start, end: w.end ?? end, fed: !!w.fed, open: w.end == null });
  });
  let prevEnd = s.start;
  wakes.forEach((w) => { w.before = Math.max(0, w.start - prevEnd); prevEnd = w.end; }); // sonno di fila prima di quel risveglio
  const stretches = sleeps.map((i) => i[1] - i[0]);
  return {
    start: s.start, end, ended: s.end != null, sleeps, wakes, morning,
    awakeMs: wakes.reduce((a, w) => a + (w.end - w.start), 0),
    sleepMs: sum(sleeps), first: stretches[0] || 0, longest: Math.max(0, ...stretches),
    fedCount: wakes.filter((w) => w.fed).length
  };
}

// Grafico SVG: corsia alta = sveglio, corsia bassa = dorme; i numeri sono i risvegli (blu = allattato)
function nightSVG(m) {
  const W = 340, PL = 8, PR = 8, pw = W - PL - PR;
  const t0 = m.start, t1 = Math.max(m.end, t0 + 30 * MIN), span = t1 - t0;
  const X = (t) => PL + ((Math.min(Math.max(t, t0), t1) - t0) / span) * pw;
  const yAw = 30, hAw = 22, ySl = 64, hSl = 30, yAx = 104;
  const f = (n) => n.toFixed(1);
  let grid = '', axis = '', blocks = '', conn = '', badges = '';

  // ore sull'asse: ogni 30 minuti, 1 ora o 2 ore a seconda della durata
  const stepMin = span <= 3 * HOUR ? 30 : span <= 9 * HOUR ? 60 : 120;
  const d0 = new Date(t0), mins = d0.getHours() * 60 + d0.getMinutes();
  let tk = t0 - d0.getSeconds() * 1000 - d0.getMilliseconds() + (Math.ceil(mins / stepMin) * stepMin - mins) * MIN;
  for (; tk <= t1; tk += stepMin * MIN) {
    if (tk < t0) continue;
    const x = f(X(tk));
    grid += `<line class="nt-grid" x1="${x}" x2="${x}" y1="24" y2="98"/>`;
    axis += `<text class="nt-lbl" x="${x}" y="${yAx + 10}" text-anchor="middle">${fmtT(tk)}</text>`;
  }

  m.sleeps.forEach(([a, c]) => { blocks += `<rect class="nt-sl" x="${f(X(a))}" y="${ySl}" width="${f(Math.max(X(c) - X(a), 2))}" height="${hSl}" rx="4"/>`; });
  m.wakes.forEach((w) => {
    const x = X(w.start), wd = Math.max(X(w.end) - x, 4);
    blocks += `<rect class="nt-aw" x="${f(x)}" y="${yAw}" width="${f(wd)}" height="${hAw}" rx="4"/>`;
    conn += `<line class="nt-conn" x1="${f(x)}" x2="${f(x)}" y1="${yAw + hAw}" y2="${ySl}"/>`;
    if (!w.open) conn += `<line class="nt-conn" x1="${f(x + wd)}" x2="${f(x + wd)}" y1="${yAw + hAw}" y2="${ySl}"/>`;
  });
  if (m.morning && m.end > m.morning.start + MIN) { // sveglio fino alla fine
    const x = X(m.morning.start);
    blocks += `<rect class="nt-aw" x="${f(x)}" y="${yAw}" width="${f(Math.max(X(m.end) - x, 4))}" height="${hAw}" rx="4"/>`;
  }

  // numeri dei risvegli, distanziati per non sovrapporsi
  const bx = m.wakes.map((w) => X((w.start + w.end) / 2));
  for (let i = 1; i < bx.length; i++) bx[i] = Math.max(bx[i], bx[i - 1] + 17);
  const maxX = W - PR - 8;
  if (bx.length && bx[bx.length - 1] > maxX) {
    bx[bx.length - 1] = maxX;
    for (let i = bx.length - 2; i >= 0; i--) bx[i] = Math.min(bx[i], bx[i + 1] - 17);
  }
  m.wakes.forEach((w, i) => {
    badges += `<circle class="nt-b ${w.fed ? 'fed' : ''}" cx="${f(bx[i])}" cy="14" r="8"/><text class="nt-bn" x="${f(bx[i])}" y="14">${i + 1}</text>`;
  });

  return `<svg class="nt" viewBox="0 0 ${W} 142" role="img" aria-label="Grafico">
    <rect class="nt-bg" x="${PL}" y="${yAw}" width="${pw}" height="${hAw}" rx="4"/>
    <rect class="nt-bg" x="${PL}" y="${ySl}" width="${pw}" height="${hSl}" rx="4"/>
    ${grid}${conn}${blocks}${badges}${axis}
    <text class="nt-tm" x="${PL}" y="136" text-anchor="start">${fmtT(m.start)}</text>
    <text class="nt-tm" x="${W - PR}" y="136" text-anchor="end">${m.ended ? fmtT(m.end) : 'ora'}</text></svg>`;
}

function openNightModal(s) {
  const isNap = s.type === 'nap';
  const list = S.sleeps.filter((x) => x.type === s.type && (!isNap || x.end != null)).sort((a, b) => a.start - b.start);
  const i = list.findIndex((x) => x.id === s.id);
  const prev = list[i - 1], next = list[i + 1];
  const m = nightModel(s), G = goals();
  const a = ymd(s.start), z = ymd(m.end);
  const title = a === z ? dayShort(a) : `${dayShort(a)} → ${dayShort(z)}`;
  const stat = (k, v, d = '') => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div>${d ? `<div class="d">${d}</div>` : ''}</div>`;
  const n = m.wakes.length;
  const inBed = isNap ? 'di pisolino' : 'a letto';

  const rows = m.wakes.map((w, k) => `<li><span class="nb ${w.fed ? 'fed' : ''}">${k + 1}</span><div>
      <div class="t">${fmtT(w.start)} → ${w.open ? 'ancora sveglio' : fmtT(w.end)}</div>
      <div class="sub">sveglio per ${fmtDur(w.end - w.start)} · ${w.fed ? '🤱 allattato' : 'non allattato'} · dopo ${fmtDur(w.before)} di sonno</div></div></li>`).join('');
  const morningRow = m.morning ? `<li><span class="nb sun">☀️</span><div><div class="t">${isNap ? 'Fine del pisolino' : 'Sveglia del mattino'} ${fmtT(m.morning.start)}</div>
      <div class="sub">${m.morning.fed ? '🤱 allattato' : 'non allattato'}</div></div></li>` : '';

  openModal(`<div class="nav-row">
      <button class="iconbtn" data-m="prev" ${prev ? '' : 'disabled'} aria-label="Precedente">◀</button>
      <div class="mid">${isNap ? '☀️ Pisolino' : '🌙 Notte'} ${esc(title)}<div class="muted small" style="font-weight:400;text-transform:none">${fmtT(m.start)} → ${m.ended ? fmtT(m.end) : 'in corso'} · ${fmtDur(m.end - m.start)} ${m.ended ? inBed : 'finora'}</div></div>
      <button class="iconbtn" data-m="next" ${next ? '' : 'disabled'} aria-label="Successivo">▶</button>
    </div>
    ${nightSVG(m)}
    <div class="legend" style="margin-top:0"><span><i class="dot night"></i>Dorme</span><span><i class="dot wake"></i>Sveglio</span><span><i class="dot feed"></i>Numero blu = allattato</span></div>
    <div class="grid">
      ${stat('😴 Sonno effettivo', fmtDur(m.sleepMs), `su ${fmtDur(m.end - m.start)} ${m.ended ? inBed : 'finora'}`)}
      ${stat('🔔 Risvegli', `${semDot(sem(n, isNap ? G.nap : G.night))}${n}`, n ? `svegli per ${fmtDur(m.awakeMs)}` : 'nessuno')}
      ${stat('🤱 Allattato', n ? `${m.fedCount} su ${n}` : '–', m.morning && m.morning.fed ? (isNap ? 'più la fine del pisolino' : 'più la sveglia del mattino') : '')}
      ${stat(isNap ? '☀️ Primo tratto' : '🌙 Primo tratto', m.sleeps.length ? fmtDur(m.first) : '–', n ? 'prima del 1º risveglio' : (m.ended ? (isNap ? 'tutto di fila' : 'tutta la notte di fila') : 'finora senza risvegli'))}
      ${stat('⏳ Tratto più lungo', m.sleeps.length ? fmtDur(m.longest) : '–')}
      ${stat(isNap ? '⏰ Fine' : '☀️ Sveglia', m.ended ? fmtT(m.end) : 'in corso', `${isNap ? 'iniziato' : 'a letto'} dalle ${fmtT(m.start)}`)}
    </div>
    <h3 style="font-size:15px;margin:16px 0 4px">Risvegli</h3>
    ${n || m.morning ? `<ul class="tl static">${rows}${morningRow}</ul>` : `<p class="muted">${m.ended ? (isNap ? 'Nessun risveglio registrato: ha dormito di fila.' : 'Nessun risveglio registrato: ha dormito tutta la notte di fila.') : 'Nessun risveglio finora.'}</p>`}
    <div class="btns"><button class="btn" data-m="close">Chiudi</button><button class="btn primary" data-m="edit">✏️ Modifica</button></div>`, {
    edit() { openSleepModal(s); },
    prev() { if (prev) openNightModal(prev); },
    next() { if (next) openNightModal(next); }
  });
}

/* =====================================================================
   PISOLINI SPEZZATI: unisce i pisolini «staccati e riattaccati»
   Due pisolini consecutivi separati da una pausa breve diventano un solo
   pisolino, con la pausa registrata come risveglio.
   ===================================================================== */
function napGroups(gapMin) {
  const naps = S.sleeps.filter((s) => s.type === 'nap' && s.end != null).sort((a, b) => a.start - b.start);
  const groups = []; let cur = null;
  naps.forEach((n) => {
    const last = cur && cur[cur.length - 1];
    if (last && n.start >= last.end && n.start - last.end <= gapMin * MIN) cur.push(n);
    else { cur = [n]; groups.push(cur); }
  });
  return groups.filter((g) => g.length > 1);
}

// risultato dell'unione di un gruppo: un solo pisolino con i risvegli (quelli già presenti + le pause)
function mergeNaps(g) {
  const wakes = [];
  g.forEach((n, i) => {
    const next = g[i + 1];
    const ws = [...(n.wakes || [])].sort((a, b) => a.start - b.start);
    const tail = ws.length && ws[ws.length - 1].end == null && ws[ws.length - 1].start === n.end; // pisolino chiuso da sveglio
    ws.forEach((w, k) => wakes.push({ start: w.start, end: (tail && k === ws.length - 1 && next) ? next.start : w.end, fed: !!w.fed }));
    if (next && !tail) wakes.push({ start: n.end, end: next.start, fed: false });
  });
  return { start: g[0].start, end: g[g.length - 1].end, wakes };
}

function openFixNapsModal(gap) {
  const groups = napGroups(gap), now = Date.now();
  const total = groups.reduce((a, g) => a + g.length, 0);
  const items = groups.map((g, i) => {
    const m = mergeNaps(g), tmp = { type: 'nap', ...m };
    const pause = m.wakes.filter((w) => w.end != null).map((w) => fmtDur(w.end - w.start)).join(' + ');
    return `<label class="chk fixrow"><input type="checkbox" checked data-i="${i}"><div><div class="t">${esc(relDay(ymd(g[0].start)))} · ${g.length} pisolini → 1</div>
      <div class="sub">${g.map((n) => `${fmtT(n.start)}–${fmtT(n.end)}`).join('  +  ')}</div>
      <div class="sub">Dopo l'unione: ${fmtT(m.start)} → ${fmtT(m.end)} · ${fmtDur(sum(sleepIntervals(tmp, now)))} di sonno · ${m.wakes.length} ${m.wakes.length === 1 ? 'risveglio' : 'risvegli'} (${esc(pause)})</div></div></label>`;
  }).join('');
  openModal(`<h3>🧩 Pisolini spezzati</h3>
    <p class="muted small" style="margin-top:0">Unisco due o più pisolini quando tra la fine di uno e l'inizio del successivo passa poco tempo. La pausa diventa un <b>risveglio</b> (allattato: no, lo puoi cambiare dopo toccando il pisolino).</p>
    <label>Pausa massima tra i pezzi<select id="fix-gap">${[10, 20, 30, 45, 60].map((n) => `<option value="${n}" ${n === gap ? 'selected' : ''}>${n} minuti</option>`).join('')}</select></label>
    ${groups.length ? `<p><b>${groups.length}</b> ${groups.length === 1 ? 'gruppo' : 'gruppi'} trovati (${total} pisolini → ${groups.length}). Togli la spunta a quelli che <b>non</b> vanno uniti.</p><div id="fixlist">${items}</div>
      <p class="muted small">Prima di unire viene scaricato un backup di tutti i dati. Dopo l'unione hai alcuni secondi per premere ANNULLA.</p>
      <div class="btns"><button class="btn" data-m="close">Annulla</button><button class="btn primary" data-m="apply">Unisci i selezionati</button></div>`
      : `<p class="muted">Nessun pisolino da unire con questa pausa massima. Prova ad aumentarla.</p><div class="btns"><button class="btn" data-m="close">Chiudi</button></div>`}`, {
    apply() {
      const picked = [...document.querySelectorAll('#fixlist input:checked')].map((c) => groups[+c.dataset.i]);
      if (!picked.length) return alert('Seleziona almeno un gruppo.');
      if (!confirm(`Unire ${picked.length} ${picked.length === 1 ? 'gruppo' : 'gruppi'} di pisolini? Verrà scaricato un backup dei dati.`)) return;
      A.export(); // copia di sicurezza prima di modificare
      const originals = picked.map((g) => g.map((n) => ({ ...n })));
      picked.forEach((g) => {
        const m = mergeNaps(g);
        api.update('sleeps', g[0].id, { end: m.end, wakes: m.wakes });
        g.slice(1).forEach((n) => api.remove('sleeps', n.id));
      });
      closeModal();
      toast(`Uniti ${picked.length} ${picked.length === 1 ? 'gruppo' : 'gruppi'} di pisolini`, () => {
        originals.forEach((orig) => {
          api.update('sleeps', orig[0].id, { end: orig[0].end, wakes: orig[0].wakes || [] });
          orig.slice(1).forEach((n) => { const { id, ...data } = n; api.add('sleeps', data); });
        });
      });
    }
  });
}
document.addEventListener('change', (e) => { if (e.target.id === 'fix-gap') openFixNapsModal(Number(e.target.value)); });

/* =====================================================================
   MODALI
   ===================================================================== */
const modalEl = () => $('#modal');
let M = {};
function openModal(html, handlers) {
  M = handlers || {};
  modalEl().innerHTML = `<div class="sheet">${html}</div>`;
  modalEl().hidden = false;
  if (!NAV.modalOpen) { // una voce nella cronologia: il tasto indietro del telefono chiuderà la finestra
    NAV.modalOpen = true;
    try { history.pushState({ nanna: 2 }, ''); NAV.modalPushed = true; } catch (e) { NAV.modalPushed = false; }
  }
}
function hideModal() { modalEl().hidden = true; modalEl().innerHTML = ''; M = {}; NAV.modalOpen = false; render(); }
function closeModal() {
  if (NAV.modalPushed) { NAV.modalPushed = false; NAV.ignore++; try { history.back(); } catch (e) { NAV.ignore = 0; } }
  hideModal();
}

document.addEventListener('click', (e) => {
  const m = e.target.closest('[data-m]');
  if (m) {
    const k = m.dataset.m;
    if (k === 'close') closeModal();
    else if (k === 'save') M.save && M.save();
    else if (k === 'del') M.del && M.del();
    else if (k === 'copy') M.copy && M.copy();
    else if (k === 'addwake') { $('#wakes').insertAdjacentHTML('beforeend', wakeEditRow({ start: Date.now(), end: null, fed: false })); }
    else if (k === 'rmwake') m.closest('.wrow').remove();
    else if (k === 'new') newItem(m.dataset.k);
    else if (typeof M[k] === 'function') M[k](m); // edit, prev, next (dettaglio)
    return;
  }
  if (e.target === modalEl()) closeModal();
});

const wakeEditRow = (w) => `<div class="wrow">
  <div class="r2"><label>Sveglio da<input type="datetime-local" class="w-s" value="${w.start ? toLocalInput(w.start) : ''}"></label>
  <label>Riaddormentato<input type="datetime-local" class="w-e" value="${w.end ? toLocalInput(w.end) : ''}"></label></div>
  <div class="r2"><label class="chk"><input type="checkbox" class="w-f" ${w.fed ? 'checked' : ''}> 🤱 Allattato</label>
  <button type="button" class="btn small danger" data-m="rmwake">Rimuovi</button></div></div>`;

function openSleepModal(s, defaults) {
  const isNew = !s;
  const cur = s || defaults;
  openModal(`<h3>${isNew ? 'Aggiungi sonno' : 'Modifica sonno'}</h3>
    <label>Tipo<select id="f-type"><option value="nap" ${cur.type === 'nap' ? 'selected' : ''}>☀️ Pisolino</option><option value="night" ${cur.type === 'night' ? 'selected' : ''}>🌙 Notte</option></select></label>
    <div class="r2"><label>Inizio (si addormenta)<input type="datetime-local" id="f-start" value="${toLocalInput(cur.start)}"></label>
    <label>Fine (si sveglia)<input type="datetime-local" id="f-end" value="${cur.end ? toLocalInput(cur.end) : ''}"></label></div>
    <p class="muted small" style="margin-top:-4px">Lascia la fine vuota se sta ancora dormendo.</p>
    <div id="wakes-box"><h3 style="font-size:15px">Risvegli</h3>
      <div id="wakes">${(cur.wakes || []).slice().sort((a, b) => a.start - b.start).map(wakeEditRow).join('')}</div>
      <button type="button" class="btn small block" data-m="addwake">➕ Aggiungi risveglio</button></div>
    <div class="btns">${isNew ? '' : '<button class="btn danger" data-m="del">Elimina</button>'}<button class="btn" data-m="close">Annulla</button><button class="btn primary" data-m="save">Salva</button></div>`, {
    save() {
      const type = $('#f-type').value, start = fromInput($('#f-start').value), end = fromInput($('#f-end').value);
      if (!start) return alert('Inserisci l\'ora di inizio.');
      if (end && end <= start) return alert('La fine deve essere dopo l\'inizio.');
      const wakes = [];
      for (const row of document.querySelectorAll('#wakes .wrow')) {
        const ws = fromInput($('.w-s', row).value), we = fromInput($('.w-e', row).value);
        if (!ws) return alert('Ogni risveglio deve avere l\'ora di inizio.');
        if (we && we <= ws) return alert('Un risveglio finisce prima di iniziare.');
        wakes.push({ start: ws, end: we, fed: $('.w-f', row).checked });
      }
      wakes.sort((a, b) => a.start - b.start);
      const data = { type, start, end, wakes };
      if (isNew) api.add('sleeps', { ...data, by: who() });
      else api.update('sleeps', s.id, data);
      closeModal();
    },
    del() { if (confirm('Eliminare questo sonno?')) { api.remove('sleeps', s.id); closeModal(); } }
  });
}

function openEventModal(e, defaults) {
  const isNew = !e;
  const cur = e || defaults;
  openModal(`<h3>${isNew ? 'Aggiungi' : 'Modifica'}</h3>
    <label>Tipo<select id="f-kind"><option value="breast" ${cur.kind === 'breast' ? 'selected' : ''}>🤱 Allattamento</option><option value="meal" ${cur.kind === 'meal' ? 'selected' : ''}>🥣 Pasto</option><option value="poop" ${cur.kind === 'poop' ? 'selected' : ''}>💩 Cacca</option></select></label>
    <label>Ora<input type="datetime-local" id="f-ts" value="${toLocalInput(cur.ts)}"></label>
    <div class="btns">${isNew ? '' : '<button class="btn danger" data-m="del">Elimina</button>'}<button class="btn" data-m="close">Annulla</button><button class="btn primary" data-m="save">Salva</button></div>`, {
    save() {
      const kind = $('#f-kind').value, ts = fromInput($('#f-ts').value);
      if (!ts) return alert('Inserisci l\'ora.');
      if (isNew) api.add('events', { kind, ts, by: who() }); else api.update('events', e.id, { kind, ts });
      closeModal();
    },
    del() { if (confirm('Eliminare?')) { api.remove('events', e.id); closeModal(); } }
  });
}

function openChooser() {
  openModal(`<h3>Aggiungi a mano</h3><p class="muted small">Per il giorno ${esc(dayLong(S.day))}</p>
    <div class="stack" style="display:grid;gap:10px">
      <button class="btn big" style="min-height:56px;font-size:17px" data-m="new" data-k="nap">☀️ Pisolino</button>
      <button class="btn big" style="min-height:56px;font-size:17px" data-m="new" data-k="night">🌙 Notte</button>
      <button class="btn big" style="min-height:56px;font-size:17px" data-m="new" data-k="breast">🤱 Allattamento</button>
      <button class="btn big" style="min-height:56px;font-size:17px" data-m="new" data-k="meal">🥣 Pasto</button>
      <button class="btn big" style="min-height:56px;font-size:17px" data-m="new" data-k="poop">💩 Cacca</button>
    </div><div class="btns"><button class="btn" data-m="close">Annulla</button></div>`, {});
}

function newItem(kind) {
  const d = S.day;
  const baseTs = d === todayStr() ? Date.now() : dayStart(d) + 12 * HOUR;
  if (kind === 'nap') openSleepModal(null, { type: 'nap', start: baseTs - HOUR, end: baseTs, wakes: [] });
  else if (kind === 'night') openSleepModal(null, { type: 'night', start: dayStart(addDays(d, -1)) + 20 * HOUR, end: dayStart(d) + 7 * HOUR, wakes: [] });
  else openEventModal(null, { kind, ts: baseTs });
}

/* =====================================================================
   LOGIN  ("Mantieni l'accesso": persistenza locale oppure di sessione)
   ===================================================================== */
function showLogin() {
  const el = $('#login');
  el.hidden = false;
  const lastEmail = localStorage.getItem('nanna_last_email') || '';
  const remember = localStorage.getItem('nanna_remember') !== '0'; // di default attivo
  el.innerHTML = `<form id="loginForm"><div class="moon">🌙</div><h1>Nanna</h1>
    <label>Email<input type="email" id="lg-email" autocomplete="username" value="${esc(lastEmail)}" required></label>
    <label>Password<input type="password" id="lg-pass" autocomplete="current-password" required></label>
    <label class="chk" style="margin:4px 0 8px"><input type="checkbox" id="lg-remember" ${remember ? 'checked' : ''}> Mantieni l'accesso su questo telefono</label>
    <div class="err" id="lg-err"></div>
    <button class="btn primary block" type="submit" id="lg-go">Entra</button>
    <p class="muted small" style="text-align:center">Accesso riservato alla famiglia.</p></form>`;
  if (lastEmail) $('#lg-pass').focus();
  $('#loginForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const err = $('#lg-err'), btn = $('#lg-go');
    err.textContent = '';
    const email = $('#lg-email').value.trim(), keep = $('#lg-remember').checked;
    btn.disabled = true;
    try {
      // La persistenza va impostata PRIMA dell'accesso: locale = resta dopo la chiusura dell'app, sessione = si perde alla chiusura
      await fb.authM.setPersistence(fb.auth, keep ? fb.authM.browserLocalPersistence : fb.authM.browserSessionPersistence);
      await fb.authM.signInWithEmailAndPassword(fb.auth, email, $('#lg-pass').value);
      localStorage.setItem('nanna_remember', keep ? '1' : '0');
      localStorage.setItem('nanna_last_email', email);
    } catch (e) {
      const m = { 'auth/invalid-credential': 'Email o password non corrette.', 'auth/wrong-password': 'Password non corretta.', 'auth/user-not-found': 'Utente non trovato.', 'auth/too-many-requests': 'Troppi tentativi, riprova tra poco.', 'auth/network-request-failed': 'Nessuna connessione.' };
      err.textContent = m[e.code] || `Errore: ${e.code || e.message}`;
      btn.disabled = false;
    }
  });
}

/* =====================================================================
   AVVIO
   ===================================================================== */
async function boot() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  try { history.replaceState({ nanna: 0 }, ''); } catch (e) { /* noop */ } // voce di base della cronologia
  // Chiede al telefono di non cancellare i dati dell'app (login incluso) quando serve spazio
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* noop */ }
  let config = null;
  try { config = (await import('./config.js')).firebaseConfig; } catch (e) { console.warn('config.js non trovato', e); }
  const configured = config && config.apiKey && !String(config.apiKey).startsWith('INCOLLA');
  if (configured) {
    S.mode = 'firebase';
    try { await initFirebase(config); }
    catch (e) {
      console.error(e);
      $('#boot').innerHTML = '<div class="moon">📡</div><p style="padding:0 30px;text-align:center">Non riesco a caricare Firebase.<br>Serve la connessione la prima volta. Riprova.</p>';
    }
  } else {
    S.mode = 'demo';
    api = makeDemoApi((data) => { S.sleeps = data.sleeps; S.events = data.events; S.notes = data.notes; S.settings = data.settings; S.ready = true; render(); });
    $('#boot').hidden = true;
    $('#app').hidden = false;
  }
  setInterval(tick, 1000);
  setInterval(() => { if (!modalEl().hidden) return; render(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && modalEl().hidden) render(); });
}
boot();
