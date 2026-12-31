import { todayISO, shiftMonth } from "./datum.js";

export const RAPPORTDELAR = [
  { id: "vatten", label: "Vatten" },
  { id: "el", label: "El" },
  { id: "uc", label: "Undercentral" },
  { id: "rad", label: "Radiatorkrets", under: "uc" },
  { id: "tapp", label: "Tappvattenkrets", under: "uc" },
  { id: "exp", label: "Expansionskärl", under: "uc" },
];

/* --- Flikarna i en förenings driftrapport --- */

export const DRIFT_TABS = [
  { id: "", label: "Guide" },
  { id: "installningar", label: "Inställningar" },
  { id: "avlasning", label: "Avläsning" },
  { id: "analys", label: "Analys" },
  { id: "rapport", label: "Rapport" },
];

// Månaden som står på tur. Mätarna läses av kring månadsskiftet, och avläsningen hör
// till månaden som tar slut: läst 2 januari är december. Från den 25:e räknas den
// innevarande månaden.
export const manadAttLasaAv = (datum = todayISO()) =>
  Number(datum.slice(8)) >= 25 ? datum.slice(0, 7) : shiftMonth(datum.slice(0, 7), -1);

// Läget för månaden på tur, oberoende av äldre rapporter. null = föreningen har inte börjat.
export function manadsLage(state, org) {
  const month = manadAttLasaAv();
  const reports = orgReports(state, org);
  if (!reports.length || (org.startDatum || "").slice(0, 7) > month) return null;
  const report = reports.find((r) => r.month === month) || null;
  return { month, report, lage: !report ? "saknas" : report.klar ? "klar" : "utkast" };
}

export const orgReports = (state, org) =>
  (state.utilityReports || []).filter((r) => r.orgId === org.id).sort((a, b) => (a.month < b.month ? 1 : -1));

export const rapportMottagare = (org, scopedProps) =>
  org.email ||
  (org.contacts || []).find((c) => c.email)?.email ||
  (scopedProps[0]?.contacts || []).find((c) => c.email)?.email ||
  "";

export const senastSkickad = (state, org, period) =>
  (state.rapportlogg || [])
    .filter((l) => l.orgId === org.id && (!period || l.period === period))
    .sort((a, b) => (a.datum < b.datum ? 1 : -1))[0] || null;
