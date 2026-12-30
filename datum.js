// Datum i svensk tid. toISOString() räknar i UTC och ger gårdagens datum strax efter midnatt.
const localISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const todayISO = () => localISO(new Date());
export const addDays = (iso, n) => {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return localISO(d);
};
export const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
export const fmtDate = (iso) =>
  new Date(iso + "T00:00:00").toLocaleDateString("sv-SE", { day: "numeric", month: "short" });
// Datum med årtal — används där det är viktigt att veta vilket år (t.ex. årliga
// dagsberoende kontroller som brandskydd).
export const fmtDateFull = (iso) =>
  new Date(iso + "T00:00:00").toLocaleDateString("sv-SE", { day: "numeric", month: "short", year: "numeric" });

export const daysInMonth = (ym) => new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)), 0).getDate();

export const MANADSNAMN = ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"];

/* ------------------------------ driftrapporter ------------------------------ */

export const monthLabel = (ym) => {
  if (!ym) return "";
  const [y, m] = ym.split("-");
  const d = new Date(Number(y), Number(m) - 1, 1);
  return d.toLocaleDateString("sv-SE", { month: "long", year: "numeric" });
};
export const thisMonthISO = () => todayISO().slice(0, 7);

/* --- Perioder för återkommande checklistor (vecka/månad/år) --- */
export const CHECKLIST_INTERVALS = ["vecka", "månad", "kvartal", "år"];
export const INTERVAL_NAMES = { vecka: "Varje vecka", månad: "Varje månad", kvartal: "Varje kvartal", år: "Varje år" };
// Antal perioder som visas i rutnätet. Veckochecklistor visar innevarande
// vecka + 4 veckor bakåt (räcker gott — äldre historik behöver inte synas här).
export const periodCount = (interval) =>
  interval === "år" ? 5 : interval === "kvartal" ? 8 : interval === "månad" ? 12 : 5;

// ISO-veckonummer (måndag som veckans start, torsdagsregeln).
function isoWeek(d) {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
  const firstDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNum + 3);
  const week = 1 + Math.round((date - firstThursday) / (7 * 86400000));
  return { year: date.getUTCFullYear(), week };
}

// Nyckel för perioden ett datum tillhör (t.ex. "2026-v30", "2026-08", "2026").
export function periodKey(dateLike, interval) {
  const d = typeof dateLike === "string" ? new Date(dateLike) : dateLike;
  if (interval === "år") return `${d.getFullYear()}`;
  if (interval === "kvartal") return `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`;
  if (interval === "månad") return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  const { year, week } = isoWeek(d);
  return `${year}-v${String(week).padStart(2, "0")}`;
}

// Kort etikett till kolumnrutorna.
export function shortPeriodLabel(key, interval) {
  if (interval === "år") return key;
  if (interval === "kvartal") return `Q${key.split("-Q")[1]}`;
  if (interval === "månad") {
    const [y, m] = key.split("-");
    return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString("sv-SE", { month: "short" });
  }
  return `v.${Number(key.split("-v")[1])}`;
}

// Lång etikett (t.ex. i "senast bekräftad").
export function periodLabel(key, interval) {
  if (interval === "år") return key;
  if (interval === "kvartal") {
    const [y, q] = key.split("-Q");
    return `Q${q} ${y}`;
  }
  if (interval === "månad") return monthLabel(key);
  const [y, w] = key.split("-v");
  return `v.${Number(w)} ${y}`;
}

// De senaste `count` perioderna, äldst först och innevarande sist.
export function recentPeriods(interval, count) {
  const keys = [];
  const now = new Date();
  for (let i = count - 1; i >= 0; i--) {
    // Månader räknas från den första. Den 29-31 finns inte i alla månader, och då
    // hoppar datumet annars över till månaden efter.
    let d = new Date(now);
    if (interval === "år") d = new Date(now.getFullYear() - i, 0, 1);
    else if (interval === "kvartal") d = new Date(now.getFullYear(), now.getMonth() - i * 3, 1);
    else if (interval === "månad") d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    else d.setDate(now.getDate() - i * 7);
    keys.push(periodKey(d, interval));
  }
  return keys;
}

// Vilken rutnätsindelning en dagsberoende checklista ska ritas i, utifrån hur
// många dagar det är mellan kontrollerna. En årlig kontroll (t.ex. brandskydd)
// visas år för år; tätare kontroller får finare rutor.
export function gridIntervalFor(dagintervall) {
  const d = Number(dagintervall) || 365;
  if (d >= 150) return "år";
  if (d >= 45) return "kvartal";
  if (d >= 12) return "månad";
  return "vecka";
}

export const shiftMonth = (ym, by) => {
  const [y, m] = ym.split("-").map(Number);
  const i = y * 12 + m - 1 + by;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
};
export const monthShort = (ym) => new Date(`${ym}-01T12:00:00`).toLocaleDateString("sv-SE", { month: "short" }).slice(0, 3);
export const monthName = (ym) => monthLabel(ym).split(" ")[0];
