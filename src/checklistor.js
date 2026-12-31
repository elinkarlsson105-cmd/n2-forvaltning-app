import {
  todayISO,
  daysBetween,
  MANADSNAMN,
  monthLabel,
  INTERVAL_NAMES,
  periodKey,
  gridIntervalFor,
} from "./datum.js";
import { uid } from "./hjalp.js";
import { startDatumFor } from "./data.js";
import { kravStatus } from "./kontroller.js";

/* ------------------------------ checklistor ------------------------------ */

/* --- Koppling driftrapport → checklista --- */

// Punkter som bockas av när föreningens driftrapport klarmarkeras: alla punkter som
// nämner driftrapporten, eller hela listan om den heter just "Driftrapport".
export const isDriftItem = (template, item) =>
  /^\s*driftrapport(en|er)?\s*$/i.test(template.title || "") || /driftrapport/i.test(item.text || "");

// Punkter som bockas av när den årliga övergripande tillsynen klarmarkeras under
// Tillsyner. Själva avprickningen görs i databasen (besiktning_arspunkt), och samma
// uttryck finns där i besiktning_ar_arspunkt.
const ARSPUNKT =
  "övergripande\\s+tillsyn|fastighets(besiktning|tillsyn)|års(besiktning|tillsyn)|(årlig|årliga|årets|gemensam|gemensamma)\\s+(okulär|okulära)?\\s*(tillsyn|besiktning)(en)?\\s*$|(tillsyn|besiktning|rundvandring|rond)(en)?\\s+(\\S+\\s+){0,3}med\\s+styrelsen";
export const isTillsynItem = (template, item) =>
  new RegExp(ARSPUNKT, "i").test(item.text || "") || new RegExp(`^\\s*(${ARSPUNKT})\\s*$`, "i").test(template.title || "");

// Är alla punkter i perioden då ibockade bekräftas perioden också. Bekräftade perioder
// rörs aldrig här. Låses rapporten upp eller raderas tar untickDriftItems tillbaka.
export function tickDriftItems(state, report, actor) {
  const av = actor || "Okänd";
  const propIds = new Set(state.properties.filter((p) => p.orgId === report.orgId).map((p) => p.id));
  const runs = [...state.checklistRuns];
  let ticked = 0;
  state.checklistTemplates.forEach((t) => {
    if (t.active === false || !propIds.has(t.propertyId)) return;
    const itemIds = t.items.filter((i) => isDriftItem(t, i)).map((i) => i.id);
    const interval = t.dagsberoende ? gridIntervalFor(t.dagintervall) : t.interval || "vecka";
    // Rapporten gäller en månad och pekar inte ut någon vecka, så en veckolista
    // bockas av för veckan då rapporten klarmarkeras.
    const period = interval === "vecka" ? periodKey(new Date(), interval) : periodKey(`${report.month}-15`, interval);
    const at = runs.findIndex((r) => r.templateId === t.id && (r.period || periodKey(r.date, interval)) === period);
    const run =
      at >= 0
        ? runs[at]
        : { id: uid(), templateId: t.id, propertyId: t.propertyId, period, date: todayISO(), doneBy: av, checkedItemIds: [], done: false };
    const added = itemIds.filter((id) => !run.checkedItemIds.includes(id));
    if (run.done || added.length === 0) return;
    ticked += added.length;
    const next = { ...run, checkedItemIds: [...run.checkedItemIds, ...added], driftManad: report.month };
    if (t.items.every((i) => next.checkedItemIds.includes(i.id))) {
      next.done = true;
      next.date = todayISO();
      next.doneBy = av;
      next.logg = [
        ...(run.logg || []),
        { datum: todayISO(), av, handelse: "Bekräftad", kommentar: `via driftrapport ${monthLabel(report.month)}` },
      ];
    }
    if (at >= 0) runs[at] = next;
    else runs.push(next);
  });
  return { state: ticked ? { ...state, checklistRuns: runs } : state, ticked };
}

// Tar bort driftrapportens bockar när rapporten inte längre är klarmarkerad, och
// öppnar perioden igen om den var bekräftad. Övriga punkter behåller sina bockar.
export function untickDriftItems(state, report, actor, handelse) {
  const propIds = new Set(state.properties.filter((p) => p.orgId === report.orgId).map((p) => p.id));
  const templates = new Map(state.checklistTemplates.filter((t) => propIds.has(t.propertyId)).map((t) => [t.id, t]));
  const via = `via driftrapport ${monthLabel(report.month)}`;
  let unticked = 0;
  const checklistRuns = state.checklistRuns.map((run) => {
    const t = templates.get(run.templateId);
    if (!t) return run;
    const interval = t.dagsberoende ? gridIntervalFor(t.dagintervall) : t.interval || "vecka";
    const periodOf = (month) => periodKey(`${month}-15`, interval);
    const period = run.period || periodKey(run.date, interval);
    // En veckolista bockades av veckan då rapporten klarmarkerades, så där behövs
    // spåret från avprickningen. I längre perioder kan en annan månads rapport räcka.
    const mine =
      interval === "vecka"
        ? run.driftManad === report.month || (run.logg || []).some((l) => l.kommentar === via)
        : period === periodOf(report.month) &&
          !(state.utilityReports || []).some(
            (r) => r.id !== report.id && r.orgId === report.orgId && r.klar && periodOf(r.month) === period
          );
    if (!mine) return run;
    const drift = new Set(t.items.filter((i) => isDriftItem(t, i)).map((i) => i.id));
    const left = run.checkedItemIds.filter((id) => !drift.has(id));
    if (left.length === run.checkedItemIds.length) return run;
    unticked += 1;
    const { driftManad, ...rest } = run;
    return {
      ...rest,
      checkedItemIds: left,
      ...(run.done && {
        done: false,
        logg: [
          ...(run.logg || []),
          { datum: todayISO(), av: actor || "Okänd", handelse: "Öppnad igen", kommentar: `driftrapporten för ${monthLabel(report.month)} ${handelse}` },
        ],
      }),
    };
  });
  return { state: unticked ? { ...state, checklistRuns } : state, unticked };
}

export const sameTitle = (a, b) => a.title.trim().toLowerCase() === b.title.trim().toLowerCase();

// Checklistorna som är standard, en per namn.
export const standardTemplates = (state) =>
  state.checklistTemplates
    .filter((t) => t.standard && t.active !== false)
    .filter((t, i, all) => all.findIndex((x) => sameTitle(x, t)) === i);

// Checklistor markerade som standard kopieras till varje ny förening. Kommentaren
// följer inte med, eftersom den gäller föreningen där listan skrevs.
export function standardChecklistsFor(state, propertyId) {
  return standardTemplates(state).map(({ standard, kravId, ...t }) => ({
    ...t,
    id: uid(),
    propertyId,
    // En ny förening börjar med nästa månad som kommer, inte med den andra föreningens år.
    ...(t.senastManad ? { senastFran: kommandeAr(t.senastManad), senastGjordDa: null } : {}),
    comment: "",
    items: t.items.map((i) => ({ ...i, id: uid() })),
  }));
}

// Checklistor som ska göras senast en viss månad har senastManad (1-12) och intervallet
// "år", så avprickningen fungerar som i andra årslistor. Övriga fält:
//   senastVartAr   år mellan gångerna, t.ex. 6 för OVK (saknas = varje år)
//   senastFran     året för nästa gång när tiden valdes, så att ändringen gäller framåt
//   senastGjordDa  det senaste bekräftade året när tiden valdes
export const senastDag = (ar, manad) => {
  const sista = new Date(ar, manad, 0).getDate();
  return `${ar}-${String(manad).padStart(2, "0")}-${sista}`;
};
const SENAST_INFORT = "2026-12-28";
export const VART_AR = { 1: "Varje år", 2: "Vartannat år", 3: "Vart tredje år", 4: "Vart fjärde år", 5: "Vart femte år", 6: "Vart sjätte år", 7: "Vart sjunde år", 8: "Vart åttonde år", 9: "Vart nionde år", 10: "Vart tionde år" };

// Bekräftade år för en årslista, äldst först.
export const gjordaAr = (state, templateId) =>
  state.checklistRuns
    .filter((r) => r.templateId === templateId && r.done)
    .map((r) => Number(String(r.period || r.date).slice(0, 4)))
    .sort((a, b) => a - b);

// Första året vars sista dag inte har passerat.
const kommandeAr = (manad, fran = todayISO()) => {
  const ar = Number(fran.slice(0, 4));
  return senastDag(ar, manad) >= fran ? ar : ar + 1;
};

export function senastStatus(state, tmpl) {
  const kontroll = tmpl.kravId && kravStatus(state, tmpl);
  if (kontroll) return kontroll;
  const gjorda = gjordaAr(state, tmpl.id);
  const start = startDatumFor(state, tmpl.propertyId);
  const ar = Number(todayISO().slice(0, 4));
  const vart = tmpl.senastVartAr || 1;
  const manad = MANADSNAMN[tmpl.senastManad - 1];
  // Listor som sparades innan år för nästa gång fanns räknas från dagen då valet infördes.
  const fran =
    Math.max(tmpl.senastFran || 0, tmpl.senastFran && start ? kommandeAr(tmpl.senastManad, start) : 0) ||
    kommandeAr(tmpl.senastManad, start > SENAST_INFORT ? start : SENAST_INFORT);
  // En kontroll som gjorts året innan räknas också, men inte det som redan var
  // bekräftat när tiden valdes.
  const raknas = gjorda.filter((y) => y >= fran || (y >= fran - 1 && y > (tmpl.senastGjordDa || 0)));
  const nasta = raknas.length ? raknas[raknas.length - 1] + vart : fran;
  const kvar = daysBetween(todayISO(), senastDag(nasta, tmpl.senastManad));
  const klar = gjorda.includes(ar);
  // Åren som ska synas som rutor: de bekräftade, och för årliga listor även de som saknas.
  const ruta = (y) => gjorda.includes(y) || (vart === 1 && y >= fran);
  const bas = { nasta, ruta };
  if (kvar < 0) return { ...bas, lage: "sen", text: `Försenad · skulle gjorts senast i ${manad} ${nasta}` };
  if (kvar <= 60) return { ...bas, lage: "snart", text: `Senast i ${manad} ${nasta} · ${dagarText(kvar)} kvar` };
  if (klar) return { ...bas, lage: "klar", text: `Klar för ${ar} · nästa senast i ${manad} ${nasta}` };
  return { ...bas, lage: "lugn", text: `Nästa senast i ${manad} ${nasta}${nasta === ar ? ` · ${dagarText(kvar)} kvar` : ""}` };
}
export const dagarText = (n) => (n === 1 ? "1 dag" : `${n} dagar`);

// Hur ofta en checklista ska göras, i ord.
export const narText = (t) => {
  if (t.kravId) return VART_AR[t.senastVartAr || 1];
  if (t.senastManad) return `${VART_AR[t.senastVartAr || 1]}, senast i ${MANADSNAMN[t.senastManad - 1]}`;
  if (!t.dagsberoende) return INTERVAL_NAMES[t.interval || "vecka"] || "Varje vecka";
  const d = Number(t.dagintervall) || 365;
  return d === 365 ? "Ett år efter förra gången" : `${dagarText(d)} efter förra gången`;
};

// Val av när en checklista ska göras. baraAr = listan har redan bekräftade år, så
// bara de val som räknar år för år visas och historiken ligger kvar. senastGjord =
// senast bekräftade år, som förslaget på nästa år räknas från.
export const nastaForslag = (v, senastGjord) =>
  Math.max(kommandeAr(v.senastManad), senastGjord ? senastGjord + (v.senastVartAr || 1) : 0);
