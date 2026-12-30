// Räknar ut förbrukningen för en viss mätartyp ("water"/"electricity"/"heating")
// för en given rapport, som mellanskillnaden mot närmast föregående månads
// mätarställning för samma förening och mätare. Returnerar null om det saknas
// en tidigare avläsning att jämföra med.
export function utilityConsumption(allReports, report, field) {
  const current = report[field];
  if (current == null) return null;
  const previous = allReports
    .filter((r) => r.orgId === report.orgId && r.month < report.month && r[field] != null)
    .sort((a, b) => (a.month < b.month ? 1 : -1))[0];
  if (!previous) return null;
  const diff = Math.round((current - previous[field]) * 100) / 100;
  // Bytt mätare i undercentralen: den nya börjar om, så skillnaden säger inget.
  if (diff < 0 && field.startsWith("dhMeter") && differentNr(report.dhMeterNr, previous.dhMeterNr)) return null;
  return diff;
}

// Förbrukning för EN mätare i en rapport = skillnaden mot samma mätare i
// närmast föregående månad för föreningen. Mätare matchas i första hand på
// nummer (robust mellan månader även om ordningen ändras), annars på position
// i listan. Returnerar null om det saknas en tidigare avläsning att jämföra mot.
export function previousMeter(allReports, report, kind, meter, index) {
  const prev = allReports
    .filter(
      (r) =>
        r.orgId === report.orgId &&
        r.month < report.month &&
        Array.isArray(r[kind]) &&
        r[kind].length
    )
    .sort((a, b) => (a.month < b.month ? 1 : -1))[0];
  if (!prev) return null;
  let match = null;
  if (meter.nr) match = prev[kind].find((m) => m.nr && m.nr === meter.nr);
  if (!match && meter.namn) match = prev[kind].find((m) => m.namn === meter.namn);
  if (!match) match = prev[kind][index];
  return match && match.value != null ? match : null;
}

export const differentNr = (a, b) => !!a && !!b && a !== b;

export function meterConsumption(allReports, report, kind, meter, index) {
  if (report.last) return report.last[kind]?.[index] ?? null;
  if (!meter || meter.value == null) return null;
  const match = previousMeter(allReports, report, kind, meter, index);
  if (!match) return null;
  const diff = Math.round((meter.value - match.value) * 100) / 100;
  // Bytt mätare: den nya börjar om från noll, så skillnaden säger inget.
  return diff < 0 && differentNr(meter.nr, match.nr) ? null : diff;
}

// Summerad förbrukning för alla mätare av ett slag ("waterMeters"/"elMeters")
// i en rapport. Returnerar null om ingen mätare kan jämföras mot förra månaden.
export function metersTotalConsumption(allReports, report, kind) {
  const meters = Array.isArray(report[kind]) ? report[kind] : [];
  let sum = null;
  meters.forEach((m, i) => {
    const c = meterConsumption(allReports, report, kind, m, i);
    if (c != null) sum = (sum || 0) + c;
  });
  if (sum == null) sum = (report.last || report).hist?.[kind] ?? null;
  return sum == null ? null : Math.round(sum * 100) / 100;
}

// Summerad mätarställning (Summa-raden i formulär och rapport).
export function metersTotalValue(report, kind) {
  const meters = Array.isArray(report[kind]) ? report[kind] : [];
  const vals = meters.map((m) => m.value).filter((v) => v != null);
  if (!vals.length) return null;
  return Math.round(vals.reduce((a, v) => a + v, 0) * 100) / 100;
}

/* --- Föreningens mätare --- */

export const METER_KINDS = [
  { kind: "waterMeters", title: "Vattenmätare", del: "vatten", add: "+ Lägg till vattenmätare" },
  { kind: "elMeters", title: "Elmätare", del: "el", add: "+ Lägg till elmätare" },
];
