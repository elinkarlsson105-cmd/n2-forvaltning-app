import { todayISO, daysInMonth, thisMonthISO } from "./datum.js";
import { round1, pctDiff, fmtNum, fmtPct } from "./hjalp.js";
import { orgAtemp } from "./data.js";
import { utilityConsumption, meterConsumption } from "./matare.js";
import { VARNINGSGRANS, rullande } from "./analys.js";
import { raknaRiktvarden } from "./riktvarden.js";

/* ------------------------------ driftanalys: beräkningar ------------------------------ */

// Graddagar för en viss månad och förening. Normalt används den gemensamma
// serien (state.klimatdata) — men om föreningen har en annan leverantör och
// "egen graddagsserie" är påslagen används föreningens egen serie i stället.
export function klimatForMonth(state, org, ym) {
  const src = org?.useOwnKlimat ? org.klimatdata : state.klimatdata;
  const k = src?.[ym];
  const filled = (v) => v != null && v !== "";
  if (!k || !filled(k.faktisk) || !filled(k.normal)) return null;
  const faktisk = Number(k.faktisk);
  const normal = Number(k.normal);
  // Juni–augusti räknas som varmvattenmånader (se varmvattenBas) och har så få
  // graddagar, ibland inga, att kvoten mot normalåret inte säger något.
  const temp = k.temp ?? null;
  if (isSummer(ym)) return { faktisk, normal, temp, faktor: 1 };
  if (!(faktisk > 0) || !(normal > 0)) return null;
  return { faktisk, normal, temp, faktor: normal / faktisk };
}

/* Graddagar från SMHI:s öppna data. SMHI:s färdiga graddagar är en betaltjänst, men
   dygnsmedeltemperaturerna är fria. Graddagarna räknas därför fram här med SMHI:s
   metod: 17 grader minus dygnets medeltemperatur, och noll de dygn då medeltemperaturen
   når månadens gräns och huset antas klara sig utan uppvärmning. Normalåret är samma
   stations medelvärde 1991–2020, så att båda talen är räknade på samma sätt. */
const SMHI_URL = "https://opendata-download-metobs.smhi.se/api/version/1.0/parameter/2";
export const SMHI_STATION = "127310 Sundsvall-Timrå Flygplats";
const ELDNINGSGRANS = { "04": 12, "05": 10, "06": 10, "07": 10, "08": 11, "09": 12, 10: 13 };
const NORMALPERIOD = { from: 1991, to: 2020, minst: 25 };
export const isSummer = (ym) => ["06", "07", "08"].includes(ym.slice(5));

// { "2026-01-01": -3.2 } till { "2026-01": { gd: 640, temp: -3.6 } }. Högst tre dygn får saknas i en månad,
// och de räknas då som månadens övriga dygn. På sommaren får fler saknas, eftersom
// värdet ändå inte används i omräkningen. Pågående månader kommer inte med.
function graddagarPerManad(temps) {
  const sums = {};
  Object.entries(temps).forEach(([day, t]) => {
    const ym = day.slice(0, 7);
    const m = (sums[ym] = sums[ym] || { sum: 0, days: 0, temp: 0 });
    m.days += 1;
    m.temp += t;
    if (t < (ELDNINGSGRANS[ym.slice(5)] ?? 17)) m.sum += 17 - t;
  });
  return Object.fromEntries(
    Object.entries(sums)
      .filter(([ym, m]) => ym < thisMonthISO() && daysInMonth(ym) - m.days <= (isSummer(ym) ? 10 : 3))
      .map(([ym, m]) => [ym, { gd: (m.sum / m.days) * daysInMonth(ym), temp: m.temp / m.days }])
  );
}

// Månadens medeltemperatur ur en rad graddagar, så att de går att förstå. Från november
// till mars eldas det alla dygn, och då går den att räkna fram även ur graddagar som är
// ifyllda för hand.
export function manadstemp(k, ym) {
  if (!k) return null;
  if (k.temp != null) return { faktisk: k.temp, normal: k.tempNormal };
  if (!["11", "12", "01", "02", "03"].includes(ym.slice(5))) return null;
  const temp = (gd) => round1(17 - Number(gd) / daysInMonth(ym));
  return { faktisk: temp(k.faktisk), normal: temp(k.normal) };
}

export const fmtTemp = (t) => `${fmtNum(t, 1).replace("-", "−")} °C`;

async function smhiGet(path) {
  // Arkivfilen får annars ligga kvar i webbläsaren i en månad, och då uppstår en lucka
  // mellan den och filen med de senaste månaderna.
  const res = await fetch(`${SMHI_URL}${path}`, { cache: "no-cache" });
  if (!res.ok) throw new Error("SMHI svarade inte som väntat. Försök igen om en stund.");
  return res;
}

// Arkivet är kvalitetskontrollerat men saknar de senaste tre månaderna. De fylls på
// från SMHI:s fil med de senaste fyra.
async function hamtaGraddagar(stationId) {
  const [csv, latest] = await Promise.all([
    smhiGet(`/station/${stationId}/period/corrected-archive/data.csv`).then((r) => r.text()),
    smhiGet(`/station/${stationId}/period/latest-months/data.json`).then((r) => r.json()),
  ]);
  const temps = {};
  const put = (day, value) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(day || "") && value !== "" && Number.isFinite(Number(value))) temps[day] = Number(value);
  };
  (latest.value || []).forEach((v) => put(v.ref, v.value));
  csv.split(/\r?\n/).forEach((line) => {
    const [, , day, value] = line.split(";");
    if (value != null) put(day, value);
  });

  const months = graddagarPerManad(temps);
  const normal = (mm) => {
    const list = Object.entries(months)
      .filter(([ym]) => ym.slice(5) === mm && Number(ym.slice(0, 4)) >= NORMALPERIOD.from && Number(ym.slice(0, 4)) <= NORMALPERIOD.to)
      .map(([, v]) => v);
    const mean = (key) => list.reduce((a, v) => a + v[key], 0) / list.length;
    return list.length >= NORMALPERIOD.minst ? { gd: mean("gd"), temp: mean("temp") } : null;
  };
  const normals = Object.fromEntries(
    Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")).map((mm) => [mm, normal(mm)])
  );
  return Object.fromEntries(
    Object.entries(months)
      .filter(([ym]) => normals[ym.slice(5)] != null)
      .map(([ym, v]) => {
        const n = normals[ym.slice(5)];
        return [ym, { faktisk: Math.round(v.gd), normal: Math.round(n.gd), temp: round1(v.temp), tempNormal: round1(n.temp) }];
      })
  );
}

// Filerna är stora och innehåller alla månader, så de hämtas en gång per dag och station
// även om man trycker på flera månader efter varandra.
const graddagarCache = new Map();
export function graddagarFor(stationId) {
  const key = `${stationId} ${todayISO()}`;
  if (!graddagarCache.has(key)) {
    const job = hamtaGraddagar(stationId);
    job.catch(() => graddagarCache.delete(key));
    graddagarCache.set(key, job);
  }
  return graddagarCache.get(key);
}

// Stationer som mäter idag och har mätt under hela normalperioden.
export async function hamtaStationer() {
  const { station = [] } = await smhiGet(".json").then((r) => r.json());
  return station
    .filter((s) => s.active && s.from <= Date.UTC(NORMALPERIOD.from, 0, 2))
    .map((s) => `${s.id ?? s.key} ${s.name}`)
    .sort((a, b) => a.slice(a.indexOf(" ")).localeCompare(b.slice(b.indexOf(" ")), "sv"));
}

// Hittar samma förenings rapport för samma månad föregående år (för jämförelser).
export function reportPrevYear(allReports, report) {
  if (report.last) return report.last.ifjol;
  const [y, m] = report.month.split("-");
  const target = `${Number(y) - 1}-${m}`;
  return allReports.find((r) => r.orgId === report.orgId && r.month === target) || null;
}

// Alla fjärrvärme-nyckeltal för en månadsrapport. Q/W normalårskorrigeras
// medvetet INTE — det är ett driftmått (avkylning) — medan energin (MWh,
// kWh/m²) korrigeras mot graddagarna så att år blir jämförbara oavsett väder.
// Varmvattnets bastal (MWh/månad) för en förening. Tappvarmvattnet är i
// stort sett konstant över året och HELT oberoende av vädret — därför ska
// det hållas utanför graddagskorrigeringen. Bastalet skattas bäst från
// sommarmånaderna (jun–aug), då nästan ingen uppvärmning sker och nästan
// hela förbrukningen är varmvatten. Alternativt anges det manuellt.
// Fjärrvärmens "effektiva" förbrukning för en månad: i första hand
// energibolagets faktura (dhMwh/dhM3, om ifyllt), annars beräknad förbrukning
// från undercentralens EGNA mätarställning (dhMeterMwh/dhMeterM3 — samma
// differensberäkning som vatten/el/värme). Det gör att hela analysen
// (Q/W, kWh/m², normalårskorrigering, Flerårsöversikten) fungerar även om man
// bara läser av undercentralen på plats och inte har fakturauppgifter.
// Returnerar null om ingen av källorna ger något värde att räkna på.
export function dhEffective(allReports, report) {
  if (!report) return null;
  if (report.last) return report.last.kpis && { mwh: report.last.kpis.mwh, m3: report.last.kpis.m3 };
  const mwh = report.dhMwh != null ? report.dhMwh : utilityConsumption(allReports, report, "dhMeterMwh");
  if (mwh == null) return report.hist?.mwh != null ? { mwh: report.hist.mwh, m3: report.hist.m3 } : null;
  const m3 = report.dhM3 != null ? report.dhM3 : utilityConsumption(allReports, report, "dhMeterM3");
  return { mwh, m3 };
}

export function varmvattenBas(allReports, org) {
  if (!org) return 0;
  if (org.vvAuto === false) return org.vvBastal || 0;
  const sommar = (allReports || [])
    .filter((r) => r.orgId === org.id && ["06", "07", "08"].includes(r.month.slice(5, 7)))
    .map((r) => dhEffective(allReports, r))
    .filter((e) => e != null);
  if (sommar.length === 0) return org.vvBastal || 0;
  return sommar.reduce((a, e) => a + e.mwh, 0) / sommar.length;
}

export function dhKpis(state, allReports, org, report) {
  if (report.last) return report.last.kpis;
  const eff = dhEffective(allReports, report);
  if (!eff) return null;
  const { mwh, m3 } = eff;
  const klimat = klimatForMonth(state, org, report.month);
  // Korrekt normalårskorrigering: endast UPPVÄRMNINGSDELEN korrigeras mot
  // graddagarna — varmvattnet (bastalet) läggs tillbaka okorrigerat.
  //   E_korr = E_vv + (E_total − E_vv) × (GD_normal / GD_faktisk)
  const vv = Math.min(varmvattenBas(allReports, org), mwh);
  const uppv = mwh - vv;
  const korr = klimat ? vv + uppv * klimat.faktor : null;
  const summaAtemp = orgAtemp(state, org);
  const atemp = summaAtemp > 0 ? summaAtemp : null;
  return {
    mwh,
    m3,
    klimat,
    vv,
    uppv,
    qw: m3 != null && mwh > 0 ? m3 / mwh : null,
    korr,
    kwhm2: atemp ? (mwh * 1000) / atemp : null,
    kwhm2Korr: korr != null && atemp ? (korr * 1000) / atemp : null,
  };
}

// Vad vädret borde ha gett: fjolårets uppvärmning i samma takt som graddagarna, och
// varmvattnet oförändrat. Det som skiljer därutöver beror på något annat än vädret.
export function vantadVarme(year, klimat, ym) {
  if (!year?.klimat || !klimat || isSummer(ym) || !(year.mwh > 0)) return null;
  return year.vv + year.uppv * (klimat.faktisk / year.klimat.faktisk);
}

// Rapporterna plus föreningarnas historik, så att jämförelsen med i fjol fungerar
// innan det finns ett års egna avläsningar. En månad utan rapport blir en post med
// historik: true. En månad med rapport använder historiken bara där rapporten
// själv saknar förbrukning, vilket är fallet vid den allra första avläsningen.
export function withHistory(state) {
  const reports = state.utilityReports || [];
  return (state.organizations || []).reduce((all, org) => {
    const rows = Object.entries(org.historik || {});
    if (!rows.length) return all;
    const histOf = ({ mwh = null, m3 = null, water = null, el = null }) => ({ mwh, m3, waterMeters: water, elMeters: el });
    const own = new Set(reports.filter((r) => r.orgId === org.id).map((r) => r.month));
    return [
      ...all.map((r) => (r.orgId === org.id && org.historik[r.month] ? { ...r, hist: histOf(org.historik[r.month]) } : r)),
      ...rows
        .filter(([month]) => !own.has(month))
        .map(([month, h]) => ({ id: `historik-${org.id}-${month}`, orgId: org.id, month, historik: true, waterMeters: [], elMeters: [], hist: histOf(h) })),
    ];
  }, reports);
}

/* Låsta rapporter. En klarmarkerad rapport bär med sig det som räknades fram vid
   klarmarkeringen (report.last), även jämförelsemånaden i fjol. Funktionerna ovan
   läser därifrån, så att ändrade graddagar, yta, varmvatten eller andra månader
   inte slår igenom på en rapport som redan kan vara skickad. Vid upplåsning tas
   underlaget bort och räknas fram på nytt vid nästa klarmarkering. */
function lockedValues(state, org, report) {
  const all = withHistory(state);
  const own = (r) => ({
    hist: r.hist || null,
    kpis: dhKpis(state, all, org, r),
    waterMeters: (r.waterMeters || []).map((m, i) => meterConsumption(all, r, "waterMeters", m, i)),
    elMeters: (r.elMeters || []).map((m, i) => meterConsumption(all, r, "elMeters", m, i)),
  });
  const y = reportPrevYear(all, report);
  return {
    ...own(all.find((r) => r.id === report.id) || report),
    datum: todayISO(),
    riktvarden: raknaRiktvarden(state, all, org, all.find((r) => r.id === report.id) || report),
    rullande: rullande(state, all, org, all.find((r) => r.id === report.id) || report),
    ifjol: y && {
      id: y.id, orgId: y.orgId, month: y.month,
      waterMeters: y.waterMeters || [], elMeters: y.elMeters || [],
      last: { ...own(y), ifjol: null },
    },
  };
}

// Körs vid varje sparning. Rapporter som klarmarkerats innan låsningen fanns låses
// med läget FÖRE den ändring som just sparas.
export function lockReports(prev, next) {
  const complete = (r) => !r.raknaOm && (r.klar ? !!r.last?.rullande : !r.last);
  if (!next?.utilityReports || next.utilityReports.every(complete)) return next;
  const before = new Map((prev?.utilityReports || []).map((r) => [r.id, r]));
  return {
    ...next,
    utilityReports: next.utilityReports.map(({ raknaOm, ...r }) => {
      if (!raknaOm && complete(r)) return r;
      if (!r.klar) {
        const { last, ...open } = r;
        return open;
      }
      const old = before.get(r.id);
      // raknaOm: någon har själv ändrat den låsta rapporten, så det nya gäller.
      const [base, source] = old?.klar && !raknaOm ? [prev, old] : [next, r];
      const org = (base.organizations || []).find((o) => o.id === r.orgId);
      if (!org) return r;
      // Låst innan månadsjämförelsen fanns: behåll siffrorna, lägg bara till den.
      return { ...r, last: { ...lockedValues(base, org, source), ...r.last } };
    }),
  };
}

// Avkylning (ΔT) i grader ur Q/W. Energi (kWh) = m³ × 1,163 × ΔT, alltså
// ΔT = 860 / (m³/MWh). Q/W 18 ≈ 48 °C, Q/W 24 ≈ 36 °C.
//
// OBS riktningen: Q/W är m³ per levererad MWh. Mer vatten per MWh betyder att
// fjärrvärmevattnet kyls av sämre — LÄGRE Q/W är alltså bättre. Avkylning i
// grader är mer intuitivt att visa för en styrelse, och gör tecknet
// självförklarande.
export const dT = (qw) => (qw > 0 ? 860 / qw : null);

// Avvikelsekontroll för den senaste månaden med fjärrvärmedata — den "interna
// övervakningen": tyst när allt är normalt, tydlig flagga när något sticker ut.
export function dhDeviations(state, allReports, org) {
  const withDh = allReports
    .filter((r) => r.orgId === org.id && dhEffective(allReports, r) != null)
    .sort((a, b) => (a.month < b.month ? 1 : -1));
  const latest = withDh[0];
  if (!latest) return { month: null, warnings: [], infos: [] };
  const now = dhKpis(state, allReports, org, latest);
  const prevReport = reportPrevYear(allReports, latest);
  const prev = prevReport ? dhKpis(state, allReports, org, prevReport) : null;
  const warnings = [];
  const infos = [];
  // Normalårskorrigerat bara när båda månaderna har graddagar — annars jämförs
  // ett korrigerat värde med ett okorrigerat.
  const dKorr = pctDiff(now.korr, prev?.korr);
  const dEnergi = dKorr ?? pctDiff(now.mwh, prev?.mwh);
  if (dEnergi != null && dEnergi > VARNINGSGRANS.heat) {
    warnings.push(
      `Fjärrvärmen är ${fmtNum(dEnergi, 0)} % högre än samma månad föregående år${dKorr != null ? " (normalårskorrigerat)" : ""} — kontroll rekommenderas.`
    );
  }
  // Q/W = m³/MWh. STIGANDE Q/W = mer fjärrvärmevatten per levererad MWh
  // = sämre avkylning. Sjunkande Q/W är alltså en förbättring.
  const dQw = pctDiff(now.qw, prev?.qw);
  if (dQw != null && dQw > VARNINGSGRANS.cooling) {
    warnings.push(
      `Fjärrvärmen tas till vara sämre än i fjol. Avkylningen är ${fmtNum(dT(now.qw), 0)} °C, mot ${fmtNum(dT(prev.qw), 0)} °C i fjol. Kontrollera returtemperatur och värmekurva.`
    );
  }
  if (dQw != null && dQw < -10) {
    infos.push(
      `Fjärrvärmen tas till vara bättre än i fjol. Avkylningen är ${fmtNum(dT(now.qw), 0)} °C, mot ${fmtNum(dT(prev.qw), 0)} °C i fjol.`
    );
  }
  if (!now.klimat) {
    infos.push(
      latest.month >= thisMonthISO()
        ? "Vädret är inte borträknat ännu. Månadens graddagar kan hämtas när månaden är slut."
        : "Graddagar saknas för månaden, så vädret är inte borträknat. Hämta dem under Inställningar."
    );
  }
  if (now.klimat && !(now.vv > 0) && !isSummer(latest.month)) {
    infos.push(
      "Föreningens varmvatten är inte känt ännu, så värmen räknas om efter vädret som om allt gick till uppvärmning. Det kan slå fel, mest på våren och hösten. Fyll i ett värde för varmvatten under Redigera förening, eller vänta till efter sommaren."
    );
  }
  if (now.kwhm2 == null) {
    infos.push("Atemp saknas — kWh/m² kan inte räknas. Fyll i Atemp under Redigera förening.");
  }
  return { month: latest.month, warnings, infos };
}

// Automatisk orsaksanalys: tolkar KOMBINATIONEN av nyckeltal och föreslår
// troliga orsaker till differenser mot föregående år — det en driftcontroller
// hade resonerat sig fram till. Returnerar en lista textrader (tom när det
// inte finns någon väsentlig differens att förklara).
export function dhCauseAnalysis(state, allReports, org, report) {
  const now = dhKpis(state, allReports, org, report);
  if (!now) return [];
  const prevReport = reportPrevYear(allReports, report);
  const prev = prevReport ? dhKpis(state, allReports, org, prevReport) : null;
  if (!prev) return [];

  const dFakt = pctDiff(now.mwh, prev.mwh);
  const dKorr = pctDiff(now.korr, prev.korr);
  const dEnergi = dKorr ?? dFakt; // korrigerat om möjligt, annars faktiskt
  const dQw = pctDiff(now.qw, prev.qw);
  const dFlow = pctDiff(now.m3, prev.m3);

  const lines = [];

  // 1. Ökning som i huvudsak förklaras av vädret (faktiskt upp, korrigerat normalt).
  if (dFakt != null && dFakt > 10 && dKorr != null && dKorr <= 10) {
    lines.push(
      dKorr < 3
        ? `Den faktiska förbrukningen är ${fmtNum(dFakt, 0)} % högre, men normalårskorrigerat endast ${fmtPct(dKorr)} — ökningen förklaras av kallare väder än i fjol, inte av driften.`
        : `Den faktiska förbrukningen är ${fmtNum(dFakt, 0)} % högre än i fjol. Kallare väder förklarar en del av ökningen, men ${fmtNum(dKorr, 0)} % är kvar när vädret är borträknat.`
    );
  }

  // 2. Verklig ökning (korrigerat) — orsaken beror på hur Q/W samtidigt rört sig.
  if (dEnergi != null && dEnergi > 10) {
    if (dQw != null && dQw > 10) {
      lines.push(
        `Förbrukningen har ökat ${fmtNum(dEnergi, 0)} % samtidigt som avkylningen försämrats (${fmtNum(dT(prev.qw), 0)} → ${fmtNum(dT(now.qw), 0)} °C). Trolig orsak: sämre avkylning i värmesystemet — t.ex. hög returtemperatur, felinställd värmekurva, ventiler som står öppna eller cirkulationsproblem i undercentralen.`
      );
    } else if (dQw != null) {
      lines.push(
        `Förbrukningen har ökat ${fmtNum(dEnergi, 0)} % trots att avkylningen inte har försämrats. Trolig orsak: ökat värmebehov snarare än driftfel — t.ex. höjd inomhustemperatur, ökad varmvattenanvändning, ändrad ventilation/vädring eller byggåtgärder som påverkat klimatskalet.`
      );
    } else {
      lines.push(
        `Förbrukningen har ökat ${fmtNum(dEnergi, 0)} %. Avkylningen kan inte jämföras — fyll i m³ för båda åren för att kunna skilja driftorsaker från ökat värmebehov.`
      );
    }
  }

  // 3. Verklig minskning — bekräfta om den beror på bättre drift.
  if (dEnergi != null && dEnergi < -10) {
    if (dQw != null && dQw < 0) {
      lines.push(
        `Förbrukningen har minskat ${fmtNum(Math.abs(dEnergi), 0)} % och avkylningen har samtidigt förbättrats (${fmtNum(dT(prev.qw), 0)} → ${fmtNum(dT(now.qw), 0)} °C) — minskningen förefaller bero på bättre energiutnyttjande i värmesystemet, t.ex. injustering eller optimerad värmekurva.`
      );
    } else if (dQw != null && dQw > 10) {
      lines.push(
        `Förbrukningen har minskat ${fmtNum(Math.abs(dEnergi), 0)} % men avkylningen har försämrats — kontrollera att avläsningen stämmer och att undercentralen fungerar som avsett (minskning i kombination med sämre avkylning är ovanligt).`
      );
    }
  }

  // 4. Flödet sticker iväg utan motsvarande energiökning — klassiskt returtemperatur-tecken.
  if (dFlow != null && dFlow > 15 && (dFakt == null || dFakt < 5)) {
    lines.push(
      `Flödet (m³) har ökat ${fmtNum(dFlow, 0)} % utan motsvarande energiökning — tyder på försämrad avkylning: kontrollera returtemperatur och att styrventiler stänger som de ska.`
    );
  }

  // 6. Väderjustering saknas — flagga att vädret inte kunnat uteslutas som orsak.
  if (lines.length > 0 && dKorr == null) {
    lines.push(
      "Observera: graddagar saknas för någon av månaderna, så väderpåverkan har inte kunnat räknas bort ur jämförelsen."
    );
  }

  return lines;
}
