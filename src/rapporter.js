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
