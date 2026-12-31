import { todayISO, monthLabel } from "./datum.js";
import { klimatForMonth } from "./energi.js";
import { tickDriftItems, untickDriftItems } from "./checklistor.js";

/* Sparar en avläsning som utkast eller klarmarkerad. Checklistan och loggen följer
   alltid med, så att de aldrig säger något annat än rapporten.
   old = rapporten före ändringen, eller null om den är ny. */
export function sparaRapport(state, old, report, { klar, actor, handelse, kommentar = "" }) {
  const av = actor || "Okänd";
  const datum = todayISO();
  // Bocken hör till månaden, så den tas bort om rapporten blir utkast eller byter månad.
  const lossa = old?.klar && (!klar || old.month !== report.month);
  const fore = lossa ? untickDriftItems(state, old, actor, klar ? "bytte månad" : "låstes upp") : { state, unticked: 0 };
  const { last, ...rest } = report;
  const next = {
    ...rest,
    klar: !!klar,
    klarAt: klar ? datum : null,
    klarAv: klar ? av : null,
    // Siffrorna i en rapport som redan var låst ska räknas fram på nytt. Se lockReports().
    ...(klar && old?.klar ? { raknaOm: true } : {}),
    laslogg: [...(old?.laslogg || []), { datum, av, handelse, ...(kommentar.trim() ? { kommentar: kommentar.trim() } : {}) }],
  };
  const efter = klar ? tickDriftItems(fore.state, next, actor) : { state: fore.state, ticked: 0 };
  const reports = state.utilityReports || [];
  return {
    state: {
      ...efter.state,
      utilityReports: old ? reports.map((r) => (r.id === old.id ? next : r)) : [...reports, next],
    },
    ticked: efter.ticked,
    unticked: fore.unticked,
  };
}

// Graddagar som hämtats först efter klarmarkeringen: rapporten är låst utan dem.
export const saknarGraddagar = (report) => !!report.klar && !!report.last?.kpis && !report.last.kpis.klimat;
export const graddagarAttTaMed = (state, org, report) => saknarGraddagar(report) && !!klimatForMonth(state, org, report.month);

export const medGraddagar = (state, report, actor) =>
  sparaRapport(state, report, report, {
    klar: true,
    actor,
    handelse: "Graddagar tillagda",
    kommentar: `för ${monthLabel(report.month)}`,
  }).state;
