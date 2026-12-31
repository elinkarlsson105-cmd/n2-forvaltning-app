import { shiftMonth, monthName } from "./datum.js";
import { round1, pctDiff, fmtNum } from "./hjalp.js";
import { metersTotalConsumption, luckText } from "./matare.js";
import {
  reportPrevYear,
  dhKpis,
  vantadVarme,
  dT,
  dhDeviations,
  dhCauseAnalysis,
} from "./energi.js";

// Så många procent mer än samma månad i fjol som ger en varning.
export const VARNINGSGRANS = { heat: 10, cooling: 10, water: 20, el: 20 };

// Jämnt steg (1, 2, 2,5, 5, 10 × tiopotens) så att axeln får 4–5 nivåer.
export const niceStep = (max) => {
  const raw = (max || 1) / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  return [1, 2, 2.5, 5, 10].find((m) => raw <= m * mag) * mag;
};
export const chartAxis = (points) => {
  const nums = points.flatMap((p) => [p.now, p.before]).filter((v) => v != null);
  const hi = Math.max(...nums, 0), lo = Math.min(...nums, 0);
  const step = niceStep(hi - lo);
  const max = Math.max(Math.ceil(hi / step), 1) * step, min = Math.floor(lo / step) * step;
  const ticks = [];
  for (let v = min; v <= max + step / 1000; v += step) ticks.push(Math.round(v * 1000) / 1000);
  return { min, max, step, ticks };
};
export const CHART_NOW = "#8F5F00", CHART_BEFORE = "#8A9199", CHART_TEMP = "#2A5B8C", CHART_BAR = "#D3AE62";

// Månadens siffror mot förra månaden och samma månad i fjol, för alla medier.
export function mediaRows(state, allReports, org, report) {
  const prevReport = allReports
    .filter((r) => r.orgId === org.id && r.month < report.month)
    .sort((a, b) => (a.month < b.month ? 1 : -1))[0] || null;
  const yearReport = reportPrevYear(allReports, report);
  const heat = (r) => (r ? dhKpis(state, allReports, org, r) : null);
  const now = heat(report), year = heat(yearReport);
  // Omräknat till normalår bara när båda åren går att räkna om.
  const korr = now?.korr != null && (!year || year.korr != null);
  const meter = (kind) => (r) => (r ? metersTotalConsumption(allReports, r, kind) : null);
  return [
    { id: "water", label: "Vatten", unit: "m³", get: meter("waterMeters") },
    { id: "el", label: "El", unit: "kWh", get: meter("elMeters") },
    { id: "heat", korr, label: korr ? "Fjärrvärme, normalår" : "Fjärrvärme", unit: "MWh", get: (r) => { const k = heat(r); return k ? (korr ? k.korr : k.mwh) : null; } },
  ].map((m) => {
    const values = { now: m.get(report), prev: m.get(prevReport), year: m.get(yearReport) };
    return { ...m, ...values, diff: pctDiff(values.now, values.year) };
  });
}

// Jämförelse mellan månaderna, mot de senaste tolv (eller så många som finns).
// En månad flaggas när den ligger utanför alla de tidigare OCH långt från
// deras snitt. Årstiden får inte ge falska larm: fjärrvärmen jämförs per
// graddag, avkylningen inom samma halvår, och en månad som liknar samma månad i fjol
// flaggas inte. Resultatet låses med rapporten.
const MANADSGRANS = { procent: 30, grader: 8, minst: 3 };

const heating = (ym) => { const m = Number(ym.slice(5)); return m <= 4 || m >= 10; };

export function rullande(state, allReports, org, report) {
  if (report.last?.rullande) return report.last.rullande;
  const byMonth = new Map(allReports.filter((r) => r.orgId === org.id).map((r) => [r.month, r]));
  const back = (n) => byMonth.get(shiftMonth(report.month, -n)) || null;
  const kpis = (r) => (r ? dhKpis(state, allReports, org, r) : null);
  const rows = Object.fromEntries(mediaRows(state, allReports, org, report).map((m) => [m.id, m]));
  const total = (kind) => (r) => (r ? metersTotalConsumption(allReports, r, kind) : null);
  const perGraddag = (r) => {
    const k = kpis(r);
    // Kräver att varmvattnet är känt och att det faktiskt eldas, annars säger kvoten inget.
    return k?.klimat && k.vv > 0 && k.klimat.faktisk >= 100 ? k.uppv / k.klimat.faktisk : null;
  };
  const cool = (r) => (r && heating(r.month) === heating(report.month) ? dT(kpis(r)?.qw) : null);

  const judge = (id, get, yearDiff) => {
    const now = get(report);
    const prior = Array.from({ length: 12 }, (_, i) => get(back(i + 1))).filter((v) => v != null && v >= 0).sort((a, b) => a - b);
    if (now == null || now < 0 || prior.length < MANADSGRANS.minst) return null;
    const snitt = prior.reduce((a, v) => a + v, 0) / prior.length;
    if (!(snitt > 0)) return null;
    const pct = pctDiff(now, snitt);
    const far = id === "cooling" ? now <= snitt - MANADSGRANS.grader : Math.abs(pct) >= MANADSGRANS.procent;
    const outside = now > prior[prior.length - 1] || now < prior[0];
    const known = yearDiff != null && (Math.abs(yearDiff) < 10 || yearDiff > VARNINGSGRANS[id]);
    return { now, snitt, pct, count: prior.length, flag: far && outside && !known };
  };
  const year = kpis(reportPrevYear(allReports, report));
  const out = {
    heat: judge("heat", perGraddag, rows.heat.diff),
    cooling: judge("cooling", cool, pctDiff(kpis(report)?.qw, year?.qw)),
    water: judge("water", total("waterMeters"), rows.water.diff),
    el: judge("el", total("elMeters"), rows.el.diff),
  };

  const texts = {
    heat: (j) => j.pct > 0
      ? `Fjärrvärmen är ${fmtNum(j.pct, 0)} % högre än snittet för de ${j.count} månaderna innan, med vädret borträknat. Kontrollera värmekurva och inomhustemperatur.`
      : `Fjärrvärmen är ${fmtNum(-j.pct, 0)} % lägre än snittet för de ${j.count} månaderna innan, med vädret borträknat. Kontrollera avläsningen.`,
    cooling: (j) => `Avkylningen är ${fmtNum(j.now, 0)} °C, mot i snitt ${fmtNum(j.snitt, 0)} °C för jämförbara månader. Kontrollera returtemperatur och värmekurva.`,
    water: (j) => j.pct > 0
      ? `Vatten är ${fmtNum(j.pct, 0)} % högre än snittet för de ${j.count} månaderna innan. Kontrollera om något läcker.`
      : `Vatten är ${fmtNum(-j.pct, 0)} % lägre än snittet för de ${j.count} månaderna innan. Kontrollera avläsningen och att mätaren fungerar.`,
    el: (j) => j.pct > 0
      ? `El är ${fmtNum(j.pct, 0)} % högre än snittet för de ${j.count} månaderna innan. Kontrollera om något står på i onödan.`
      : `El är ${fmtNum(-j.pct, 0)} % lägre än snittet för de ${j.count} månaderna innan. Kontrollera avläsningen och att mätaren fungerar.`,
  };

  // Rullande tolv månader mot de tolv innan, och snittet som månaden jämförs med.
  const sum = (get, from) => {
    const v = Array.from({ length: 12 }, (_, i) => get(back(from + i)));
    return v.every((x) => x != null) ? v.reduce((a, x) => a + x, 0) : null;
  };
  const num = (v) => fmtNum(v, Math.abs(v) < 100 ? 1 : 0);
  const trend = (unit, get, note = "") => {
    const now = sum(get, 0), before = sum(get, 12);
    if (now == null) return "";
    const d = pctDiff(now, before);
    const size = d == null ? 0 : Math.round(Math.abs(d));
    const compare = d == null ? "" : size === 0 ? ", lika mycket som de 12 innan" : `, ${size} % ${d > 0 ? "mer" : "mindre"} än de 12 innan`;
    return `Rullande 12 månader: ${num(now)} ${unit}${compare}${note}.`;
  };
  const snitt = (j, unit) => (j ? `Snitt för de ${j.count} månaderna innan: ${num(j.snitt)} ${unit} per månad.` : "");
  const span = Array.from({ length: 24 }, (_, i) => kpis(back(i))).filter(Boolean);
  const allKorr = span.length > 0 && span.every((k) => k.korr != null);
  const lines = {
    heat: [out.heat?.flag ? "Snittet är räknat per graddag, så att vädret inte påverkar." : "", trend("MWh", (r) => { const k = kpis(r); return k ? (allKorr ? k.korr : k.mwh) : null; }, allKorr ? ", med vädret borträknat" : "")].filter(Boolean).join("\n"),
    cooling: out.cooling ? `Snitt för jämförbara månader innan: ${fmtNum(out.cooling.snitt, 0)} °C.` : "",
    water: [snitt(out.water, "m³"), trend("m³", total("waterMeters"))].filter(Boolean).join("\n"),
    el: [snitt(out.el, "kWh"), trend("kWh", total("elMeters"))].filter(Boolean).join("\n"),
  };
  return Object.fromEntries(Object.keys(out).map((id) => {
    const j = out[id];
    return [id, { compared: !!j, flag: !!j?.flag, pct: j ? j.pct : null, snitt: j ? j.snitt : null, warning: j?.flag ? texts[id](j) : "", trend: lines[id] }];
  }));
}

// En fråga per del, med svaret i klartext och de senaste 12 månaderna mot året
// innan. Används både i fliken Analys och i PDF:en.
export function driftSvar(state, allReports, org, report) {
  const byMonth = new Map(allReports.filter((r) => r.orgId === org.id).map((r) => [r.month, r]));
  const heatCache = new Map();
  const heat = (r) => {
    if (!r) return null;
    if (!heatCache.has(r.id)) heatCache.set(r.id, dhKpis(state, allReports, org, r));
    return heatCache.get(r.id);
  };
  const months = Array.from({ length: 12 }, (_, i) => shiftMonth(report.month, i - 11));
  if (report.last) byMonth.set(shiftMonth(report.month, -12), report.last.ifjol);
  const series = (get) =>
    months.map((ym) => ({ ym, now: get(byMonth.get(ym)), before: get(byMonth.get(shiftMonth(ym, -12))) }));
  const rows = Object.fromEntries(mediaRows(state, allReports, org, report).map((m) => [m.id, m]));
  // För rapporter som låstes innan snittet sparades med. Samma snitt som i texten: de tolv månaderna innan, eller så många som finns (minst tre).
  const snittAv = (points, include = () => true) => {
    const prior = [...points.slice(0, -1).map((p) => [p.ym, p.now]), [shiftMonth(report.month, -12), points.at(-1).before]]
      .filter(([ym, v]) => v != null && v >= 0 && include(ym))
      .map(([, v]) => v);
    return prior.length < MANADSGRANS.minst ? null : prior.reduce((a, v) => a + v, 0) / prior.length;
  };
  const num = (v) => fmtNum(v, Math.abs(v) < 100 ? 1 : 0);
  const roll = rullande(state, allReports, org, report);

  const usage = (id, title, get, extra = "") => {
    const { now, year, diff, unit } = rows[id];
    if (now == null) return null;
    const back = now < 0;
    const size = diff == null ? null : Math.round(Math.abs(diff));
    return {
      id, title, unit,
      flag: back || roll[id].flag || (diff != null && diff > VARNINGSGRANS[id]),
      trend: back ? "" : roll[id].trend,
      verdict: back
        ? "Mätaren har gått bakåt"
        : size == null && roll[id].flag
        ? `${fmtNum(Math.abs(roll[id].pct), 0)} % ${roll[id].pct > 0 ? "mer" : "mindre"} än snittet`
        : size == null
        ? `${num(now)} ${unit}`
        : size < 3
        ? "Ungefär som i fjol"
        : `${size} % ${diff > 0 ? "mer" : "mindre"} än i fjol`,
      detail: back
        ? "Mätarställningen är lägre än förra månaden. Kontrollera avläsningen."
        : year == null
        ? `${roll[id].flag ? `${num(now)} ${unit}` : "Förbrukning"} i ${monthName(report.month)}. Samma månad i fjol saknas.`
        : `${num(now)} ${unit} i ${monthName(report.month)}, mot ${num(year)} ${unit} i fjol.${extra}`,
      points: series(get),
    };
  };

  // Diagrammet räknar bort vädret bara om det går för alla månader som visas.
  const shown = [...months, ...months.map((ym) => shiftMonth(ym, -12))].map((ym) => heat(byMonth.get(ym))).filter(Boolean);
  const allKorr = shown.every((k) => k.korr != null);
  const now = heat(report), year = heat(reportPrevYear(allReports, report));
  const cool = (k) => dT(k?.qw);
  const dCool = cool(now) != null && cool(year) != null ? Math.round(cool(now)) - Math.round(cool(year)) : null;
  const cooling = cool(now) == null ? null : {
    id: "cooling",
    title: "Tas fjärrvärmen till vara?",
    unit: "°C",
    flag: roll.cooling.flag || (pctDiff(now.qw, year?.qw) ?? 0) > VARNINGSGRANS.cooling,
    trend: roll.cooling.trend,
    verdict: dCool == null
      ? `${fmtNum(cool(now), 0)} graders avkylning`
      : dCool === 0
      ? "Lika bra som i fjol"
      : `${Math.abs(dCool)} ${Math.abs(dCool) === 1 ? "grad" : "grader"} ${dCool > 0 ? "bättre" : "sämre"} än i fjol`,
    detail: `Vattnet kyldes av ${fmtNum(cool(now), 0)} °C i undercentralen innan det gick tillbaka${dCool == null ? "" : `, mot ${fmtNum(cool(year), 0)} °C i fjol`}. Fler grader är bättre, för då har mer av värmen använts.`,
    points: series((r) => cool(heat(r))),
  };
  if (cooling) cooling.snitt = roll.cooling.snitt !== undefined ? roll.cooling.snitt : snittAv(cooling.points, (ym) => heating(ym) === heating(report.month));

  const expected = () => {
    const mwh = vantadVarme(year, now?.klimat, report.month);
    if (mwh == null) return "";
    const a = now.klimat, b = year.klimat;
    const want = Math.round(pctDiff(mwh, year.mwh)), got = Math.round(pctDiff(now.mwh, year.mwh));
    const change = (v, up, down, same) => (v === 0 ? same : `${v > 0 ? up : down} med ${Math.abs(v)} %`);
    const grader = a.temp != null && b.temp != null ? round1(a.temp - b.temp) : null;
    const colder = grader != null && Math.abs(grader) >= 0.1
      ? `${fmtNum(Math.abs(grader), 1)} ${Math.abs(grader) === 1 ? "grad" : "grader"} ${grader < 0 ? "kallare" : "varmare"} än`
      : Math.round(pctDiff(a.faktisk, b.faktisk)) === 0 ? "ungefär lika kall som" : a.faktisk > b.faktisk ? "kallare än" : "varmare än";
    const left = now.mwh - mwh;
    const month = monthName(report.month);
    return [
      `${month[0].toUpperCase()}${month.slice(1)} var ${colder} i fjol (${fmtNum(a.faktisk, 0)} graddagar mot ${fmtNum(b.faktisk, 0)}).`,
      `Då väntas fjärrvärmen ${change(want, "öka", "minska", "vara oförändrad")}, till ${num(mwh)} MWh.`,
      `Den ${change(got, "ökade", "minskade", "var oförändrad")}.`,
      Math.abs(pctDiff(now.mwh, mwh)) < 3
        ? "Förändringen förklaras alltså av vädret."
        : `Det är ${num(Math.abs(left))} MWh ${left > 0 ? "mer" : "mindre"} än vädret förklarar.`,
    ].join(" ");
  };

  const heatItem = usage("heat", "Hur mycket fjärrvärme går det åt?", (r) => { const k = heat(r); return k ? (allKorr ? k.korr : k.mwh) : null; },
      rows.heat.korr ? " Vädret är borträknat." : " Vädret är inte borträknat.");

  return [
    heatItem && { ...heatItem, expected: expected() },
    cooling,
    usage("water", "Hur mycket vatten går det åt?", (r) => (r ? metersTotalConsumption(allReports, r, "waterMeters") : null)),
    usage("el", "Hur mycket el går det åt?", (r) => (r ? metersTotalConsumption(allReports, r, "elMeters") : null)),
  ].filter(Boolean).map((item) => ({
    ...item,
    // Fjärrvärmen följer årstiden, så ett snitt över året säger inget om en enskild månad.
    ...(item.id === "water" || item.id === "el" ? { snitt: roll[item.id].snitt !== undefined ? roll[item.id].snitt : snittAv(item.points) } : {}),
    kommentar: report.kommentarer?.[item.id] || null,
  }));
}

// Det som bör kontrolleras för en månad. Fjärrvärmen har egna regler i dhDeviations;
// vatten och el flaggas vid mer än 20 % ökning mot i fjol eller minskad ställning.
export function monthFindings(state, allReports, org, report) {
  const upTo = allReports.filter((r) => r.month <= report.month);
  const dev = dhDeviations(state, upTo, org);
  const heat = dev.month === report.month ? dev : { warnings: [], infos: [] };
  const warnings = [...heat.warnings];
  mediaRows(state, upTo, org, report).slice(0, 2).forEach((m) => {
    if (m.now != null && m.now < 0) warnings.push(`${m.label}: mätarställningen är lägre än förra månaden. Kontrollera avläsningen.`);
    else if (m.diff != null && m.diff > VARNINGSGRANS[m.id]) warnings.push(`${m.label} är ${fmtNum(m.diff, 0)} % högre än samma månad i fjol. Kontrollera om ${m.label === "Vatten" ? "något läcker" : "något står på i onödan"}.`);
  });
  const roll = Object.values(rullande(state, allReports, org, report));
  warnings.push(...roll.map((m) => m.warning).filter(Boolean));
  return { warnings, monthsCompared: roll.some((m) => m.compared), infos: [luckText(allReports, report), ...heat.infos].filter(Boolean), causes: dhCauseAnalysis(state, upTo, org, report), kommentar: report.analysKommentar || null };
}
