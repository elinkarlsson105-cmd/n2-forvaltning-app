import { daysInMonth, shiftMonth } from "./datum.js";
import { fmtNum, pctDiff } from "./hjalp.js";
import { dhKpis, dT } from "./energi.js";
import { metersTotalConsumption } from "./matare.js";

/* Riktvärden utifrån, att jämföra föreningen med.
   varme     kWh per m² och år för värme och varmvatten i flerbostadshus med fjärrvärme, hela
             landet 2024, temperaturkorrigerat (Energimyndigheten, tabell EN0101_10). Ytan är
             bostadsarea + lokalarea, inte Atemp. Därför räknas Atemp om med 0,8, samma
             förhållande som när Atemp räknas ut under Redigera förening.
   avkylning grader över året, mål hos Luleå Energi (Energiforsk 2024:1059, avsnitt 3.1.3).
   vatten    liter per person och dygn i hushåll (Svenskt Vatten, M151). */
export const RIKTVARDEN = { varme: 131.5, avkylning: 40, vatten: 140 };
const MINST = 3;

export const riktYta = (org) => Number(org.boa || 0) + Number(org.loa || 0) || Number(org.atemp || 0) * 0.8;

// Månaderna i följd bakåt från rapporten som har ett värde, högst tolv. Saknas
// avläsningen månaden innan gäller förbrukningen flera månader, och då tar det slut.
function iFoljd(allReports, org, report, get) {
  const byMonth = new Map(allReports.filter((r) => r.orgId === org.id).map((r) => [r.month, r]));
  const rows = [];
  for (let i = 0; i < 12; i++) {
    const ym = shiftMonth(report.month, -i);
    const r = byMonth.get(ym);
    if (!r || !(byMonth.has(shiftMonth(ym, -1)) || r.hist || r.last?.hist)) break;
    const v = get(r);
    if (v == null) break;
    rows.push({ ym, v });
  }
  return rows;
}
const summa = (rows, get) => rows.reduce((a, r) => a + get(r), 0);

// Själva värdena. De som gick att räkna ut låses med rapporten, se lockedValues().
export function raknaRiktvarden(state, allReports, org, report) {
  const varme = iFoljd(allReports, org, report, (r) => {
    const k = dhKpis(state, allReports, org, r);
    return k && k.mwh >= 0 ? k : null;
  });
  const vatten = iFoljd(allReports, org, report, (r) => {
    const v = metersTotalConsumption(allReports, r, "waterMeters");
    return v >= 0 ? v : null;
  });
  const flode = varme.slice(0, (varme.findIndex(({ v }) => v.m3 == null) + 1 || varme.length + 1) - 1);
  const yta = riktYta(org), boende = Number(org.antalBoende || 0);
  const korr = varme.every(({ v }) => v.korr != null);
  const kyl = flode.length >= MINST ? dT(summa(flode, ({ v }) => v.m3) / summa(flode, ({ v }) => v.mwh)) : null;
  return {
    antal: { heat: varme.length, cooling: flode.length, water: vatten.length },
    heat: yta && varme.length === 12 ? { varde: (summa(varme, ({ v }) => (korr ? v.korr : v.mwh)) * 1000) / yta, korr } : null,
    cooling: kyl ? { varde: kyl, manader: flode.length } : null,
    water: boende && vatten.length >= MINST
      ? { varde: (summa(vatten, (r) => r.v) * 1000) / summa(vatten, (r) => daysInMonth(r.ym)) / boende, manader: vatten.length }
      : null,
  };
}

const mot = (pct, slut) => (Math.abs(pct) < 3 ? `Ungefär som ${slut}` : `${fmtNum(Math.abs(pct), 0)} % ${pct > 0 ? "över" : "under"} ${slut}`);
const finns = (n) => (n === 0 ? "Nu finns ingen." : `Nu finns ${n}.`);

// Rubrik och text per kort i analysen.
export function riktvarden(state, allReports, org, report) {
  const last = report.last?.riktvarden || {};
  const nu = raknaRiktvarden(state, allReports, org, report);
  const heat = last.heat || nu.heat, cooling = last.cooling || nu.cooling, water = last.water || nu.water;
  const fyllI = (vad) => `Fyll i ${vad} i N2-appen under Översikt, Redigera förening.`;
  return {
    heat: heat
      ? {
          rubrik: mot(pctDiff(heat.varde, RIKTVARDEN.varme), "snittet i landet"),
          text: `${fmtNum(heat.varde, 0)} kWh per m² senaste 12 månaderna, mot ${fmtNum(RIKTVARDEN.varme, 0)} i snitt för flerbostadshus med fjärrvärme.${heat.korr ? "" : " Vädret är inte borträknat."}`,
        }
      : {
          rubrik: "Värme per m² går inte att räkna ännu",
          text: [!riktYta(org) && fyllI("ytan"), nu.antal.heat < 12 && `Det behövs 12 månader i följd. ${finns(nu.antal.heat)}`].filter(Boolean).join(" "),
        },
    cooling: cooling
      ? {
          rubrik: Math.round(cooling.varde) >= RIKTVARDEN.avkylning ? `Når riktvärdet ${RIKTVARDEN.avkylning} °C` : `Under riktvärdet ${RIKTVARDEN.avkylning} °C`,
          text: `${fmtNum(cooling.varde, 0)} °C i snitt för de senaste ${cooling.manader} månaderna. Riktvärdet är minst ${RIKTVARDEN.avkylning} °C över ett helt år.`,
        }
      : { rubrik: "Riktvärde: minst 40 °C över året", text: `Jämförelsen visas när det finns ${MINST} månader i följd. ${finns(nu.antal.cooling)}` },
    water: water
      ? {
          rubrik: mot(pctDiff(water.varde, RIKTVARDEN.vatten), "snittet per person"),
          text: `${fmtNum(water.varde, 0)} liter per person och dygn de senaste ${water.manader} månaderna, mot cirka ${RIKTVARDEN.vatten} i svenska hushåll.`,
        }
      : {
          rubrik: "Vatten per person går inte att räkna ännu",
          text: [!Number(org.antalBoende) && fyllI("antal boende"), nu.antal.water < MINST && `Det behövs ${MINST} månader i följd. ${finns(nu.antal.water)}`].filter(Boolean).join(" "),
        },
  };
}
