import { addDays, fmtDateFull, todayISO } from "./datum.js";

/* ------------------------------ priser med startdatum ------------------------------ */

// Föreningens priser: org.rates är de senast inskrivna och gäller från org.prisFran
// (tomt = alltid). Äldre priser ligger i org.tidigarePriser: [{ fran, rates }].
export const PRISSLAG = ["FA", "TEK", "BIL"];
const siffror = (r) => Object.fromEntries(PRISSLAG.map((k) => [k, Number(r?.[k] || 0)]));

// Alla prisperioder, äldst först. Den första gäller även all tid före sitt datum.
export const prisPerioder = (org) =>
  [...(org?.tidigarePriser || []), { fran: org?.prisFran || "", rates: org?.rates }]
    .map((p) => ({ fran: p.fran || "", rates: siffror(p.rates) }))
    .sort((a, b) => a.fran.localeCompare(b.fran));

const periodIndex = (perioder, datum) => {
  let i = 0;
  perioder.forEach((p, n) => {
    if (p.fran <= datum) i = n;
  });
  return i;
};

export const priserVid = (org, datum) => {
  const perioder = prisPerioder(org);
  return perioder[periodIndex(perioder, datum)].rates;
};

// Priset som gällde den dag arbetet gjordes. Saknades pris då används det första
// som skrevs in efteråt, så att arbetet inte blir gratis. Äldre poster utan pris på
// föreningen kan ha det kvar på fastigheten.
export function rateFor(state, property, key, datum = todayISO()) {
  const org = (state?.organizations || []).find((o) => o.id === property?.orgId);
  const perioder = prisPerioder(org);
  const traff = perioder.slice(periodIndex(perioder, datum)).find((p) => p.rates[key] > 0);
  return traff ? traff.rates[key] : Number(property?.rates?.[key] || 0);
}

export const sammaPriser = (a, b) => PRISSLAG.every((k) => siffror(a)[k] === siffror(b)[k]);

// Nya priser från ett datum. Det som gällde före datumet sparas.
export const nyaPriserFran = (org, rates, fran) => {
  const tidigare = prisPerioder(org).filter((p) => p.fran < fran && PRISSLAG.some((k) => p.rates[k] > 0));
  return { rates: siffror(rates), prisFran: tidigare.length > 0 ? fran : "", tidigarePriser: tidigare };
};

export const prisText = (r) => `FA ${r.FA} kr/h · TEK ${r.TEK} kr/h · BIL ${r.BIL} kr/st`;

// Rader för visning: vilka priser som gällt när.
export const prisHistorik = (org) => {
  const perioder = prisPerioder(org);
  return perioder.map((p, i) => {
    const nasta = perioder[i + 1];
    const tom = nasta ? `till och med ${fmtDateFull(addDays(nasta.fran, -1))}` : "";
    const fran = p.fran ? `Från ${fmtDateFull(p.fran)}` : "";
    const nar = fran && tom ? `${fran} ${tom}` : fran || tom.replace(/^t/, "T");
    return { nyckel: p.fran || "start", fran: p.fran, nar, text: prisText(p.rates) };
  });
};
