import { todayISO, daysBetween, MANADSNAMN, gridIntervalFor } from "./datum.js";
import { uid } from "./hjalp.js";

/* ------------------------------ kontroller med datum ------------------------------ */

// Kontrollerna som varje förening ska ha ett svar på. Svaret sparas på föreningen:
//   kontroller: { ovk: { val, datum, vart } }
//   val    "datum" (datumet är känt), "vetinte" (ska kollas upp) eller "nej" (finns inte)
//   datum  dagen då den gjordes senast. För hissen i stället nästa gång, enligt skylten.
//   vart   antal år mellan gångerna
// Är datumet känt finns en checklista med kravId i föreningen. Den räknar från svaret
// här och från det som bockas av, så tiden behöver bara anges på ett ställe.
export const KONTROLLER = [
  {
    id: "ovk",
    namn: "Ventilationskontroll (OVK)",
    kort: "OVK",
    fraga: "Senast gjord",
    hjalp: "Datum och typ av ventilation står i protokollet.",
    varten: [
      { ar: 3, text: "FT, FTX: 3 år" },
      { ar: 6, text: "F, FX, självdrag: 6 år" },
    ],
    snart: 180,
    kanner: /\bovk\b|ventilationskontroll/i,
    punkter: ["Kontrollen är gjord", "Protokollet är sparat under föreningens dokument", "Anmärkningarna är åtgärdade eller inplanerade", "Intyget sitter uppe i trapphuset"],
  },
  {
    id: "energi",
    namn: "Energideklaration",
    kort: "Energideklaration",
    fraga: "Senast gjord",
    hjalp: "Den gäller i tio år.",
    vart: 10,
    snart: 180,
    kanner: /energideklaration/i,
    punkter: ["Deklarationen är gjord", "Den är sparad under föreningens dokument"],
  },
  {
    id: "hiss",
    namn: "Hissbesiktning",
    kort: "Hiss",
    fraga: "Nästa besiktning",
    hjalp: "Månaden står på skylten i hissen. Välj vilken dag som helst i den månaden.",
    vart: 1,
    nasta: true,
    snart: 60,
    kanner: /hissbesiktning|hisskontroll|besiktning av hiss|^\s*hiss(en|ar|arna)?\s*$/i,
    punkter: ["Besiktningen är gjord", "Protokollet är sparat under föreningens dokument", "Anmärkningarna är åtgärdade eller inplanerade", "Skylten i hissen visar rätt datum"],
  },
  {
    id: "brand",
    namn: "Genomgång av brandskyddet",
    kort: "Brandskydd",
    fraga: "Senast gjord",
    hjalp: "Appen räknar med en gång per år.",
    vart: 1,
    snart: 60,
    kanner: /brandskydd|\bsba\b/i,
    punkter: ["Dörrar, utrymningsvägar, skyltar och brandvarnare är genomgångna", "Bristerna är åtgärdade eller inplanerade", "Genomgången är dokumenterad och sparad under föreningens dokument"],
  },
];
const krav = (id) => KONTROLLER.find((k) => k.id === id);

export const plusAr = (iso, n) => {
  const ar = Number(iso.slice(0, 4)) + n;
  return `${ar}${iso.slice(5) === "02-29" ? "-02-28" : iso.slice(4)}`;
};
const minusManader = (iso, n) => {
  const i = Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1 - n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}-01`;
};
const manadsslut = (iso) => {
  const [ar, manad] = iso.split("-").map(Number);
  return `${iso.slice(0, 7)}-${String(new Date(ar, manad, 0).getDate()).padStart(2, "0")}`;
};
export const manadAr = (iso) => `${MANADSNAMN[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

// Dagarna då checklistan är bekräftad, äldst först. Har ett tidigare år bockats av i
// efterhand räknas slutet av det året, inte dagen då det bockades av.
const gjordaDagar = (state, templateId) =>
  state.checklistRuns
    .filter((r) => r.templateId === templateId && r.done)
    .map((r) => (r.period && r.period.length === 4 && r.period !== r.date.slice(0, 4) ? `${r.period}-12-31` : r.date))
    .sort();

// Dagen som nästa gång räknas från, och nästa gång (sista dagen i månaden).
function rakna(k, svar, dagar) {
  const vart = Number(svar.vart) || k.vart || 1;
  if (!k.nasta) {
    const senast = [svar.datum, ...dagar].sort().at(-1);
    return { vart, senast, nasta: manadsslut(plusAr(senast, vart)) };
  }
  // Hissens tid räknas från förra tidens slut, och besiktningen får göras upp till sex månader före.
  let nasta = svar.datum;
  dagar.forEach((dag) => {
    if (dag < minusManader(nasta, 6)) return;
    do nasta = plusAr(nasta, vart);
    while (nasta <= dag);
  });
  return { vart, senast: dagar.at(-1) || null, nasta: manadsslut(nasta), datum: nasta };
}

const foreningFor = (state, propertyId) => {
  const orgId = state.properties.find((p) => p.id === propertyId)?.orgId;
  return state.organizations.find((o) => o.id === orgId);
};

// Läget för en checklista med kravId, i samma form som senastStatus().
export function kravStatus(state, tmpl) {
  const k = krav(tmpl.kravId);
  const svar = foreningFor(state, tmpl.propertyId)?.kontroller?.[tmpl.kravId];
  if (!k || svar?.val !== "datum" || !svar.datum) return null;
  const { vart, nasta } = rakna(k, svar, gjordaDagar(state, tmpl.id));
  const gjorda = state.checklistRuns.filter((r) => r.templateId === tmpl.id && r.done).map((r) => Number(String(r.period || r.date).slice(0, 4)));
  const kvar = daysBetween(todayISO(), nasta);
  const bas = { nasta: Number(nasta.slice(0, 4)), nastaDag: nasta, vart, ruta: (y) => gjorda.includes(y) };
  if (kvar < 0) return { ...bas, lage: "sen", text: `Försenad · skulle gjorts senast i ${manadAr(nasta)}` };
  if (kvar <= k.snart) return { ...bas, lage: "snart", text: `Senast i ${manadAr(nasta)} · ${kvar === 1 ? "1 dag" : `${kvar} dagar`} kvar` };
  return { ...bas, lage: gjorda.includes(Number(todayISO().slice(0, 4))) ? "klar" : "lugn", text: `Nästa senast i ${manadAr(nasta)}` };
}

const iForening = (state, orgId) => {
  const ids = new Set(state.properties.filter((p) => p.orgId === orgId).map((p) => p.id));
  return (t) => ids.has(t.propertyId);
};
// En lista som någon har lagt upp för hand för samma kontroll. Bara listor som räknas
// i år, så att till exempel en månatlig brandrond får vara kvar som den är.
const egenLista = (state, orgId, k) =>
  state.checklistTemplates
    .filter(iForening(state, orgId))
    .find(
      (t) =>
        !t.kravId && t.active !== false && k.kanner.test(t.title) && (t.dagsberoende ? gridIntervalFor(t.dagintervall) : t.interval) === "år"
    );

// Svaren som formuläret börjar med. Har kontrollen bockats av sedan sist visas det datumet.
export function kontrollSvar(state, org) {
  return Object.fromEntries(
    KONTROLLER.map((k) => {
      const svar = org?.kontroller?.[k.id] || {};
      const bas = { val: svar.val || "", datum: svar.datum || "", vart: svar.vart || k.vart || "" };
      if (!org) return [k.id, bas];
      const lista = state.checklistTemplates.filter(iForening(state, org.id)).find((t) => t.kravId === k.id) || (svar.val ? null : egenLista(state, org.id, k));
      const dagar = lista ? gjordaDagar(state, lista.id) : [];
      if (bas.val === "datum") {
        const r = rakna(k, bas, dagar);
        return [k.id, { ...bas, datum: k.nasta ? r.datum : r.senast }];
      }
      if (!bas.val && dagar.length) {
        const vart = k.vart || (k.varten.some((v) => v.ar === lista.senastVartAr) ? lista.senastVartAr : "");
        return [k.id, { val: "datum", datum: k.nasta ? plusAr(dagar.at(-1), k.vart) : dagar.at(-1), vart }];
      }
      return [k.id, bas];
    })
  );
}

// Lägger upp, återaktiverar eller stänger av föreningens checklistor efter svaren.
// Bekräftade kontroller tas aldrig bort.
export function synkaKontroller(state, orgId) {
  const org = state.organizations.find((o) => o.id === orgId);
  const post = state.properties.find((p) => p.orgId === orgId);
  if (!org || !post) return state;
  let mallar = state.checklistTemplates;
  KONTROLLER.forEach((k) => {
    const svar = org.kontroller?.[k.id];
    if (!svar?.val) return;
    const nu = { ...state, checklistTemplates: mallar };
    const lista = mallar.filter(iForening(state, orgId)).find((t) => t.kravId === k.id);
    if (svar.val !== "datum") {
      if (lista) mallar = mallar.map((t) => (t.id === lista.id ? { ...t, active: false } : t));
      return;
    }
    // Fälten för tid finns kvar så att listan räknas per år även i äldre versioner av appen.
    const { vart, nasta } = rakna(k, svar, lista ? gjordaDagar(state, lista.id) : []);
    const falt = {
      kravId: k.id,
      active: true,
      interval: "år",
      dagsberoende: false,
      dagintervall: null,
      senastManad: Number(nasta.slice(5, 7)),
      senastVartAr: vart,
      senastFran: Number(nasta.slice(0, 4)),
      senastGjordDa: null,
    };
    const finns = lista || egenLista(nu, orgId, k);
    mallar = finns
      ? mallar.map((t) => (t.id === finns.id ? { ...t, ...falt } : t))
      : [...mallar, { id: uid(), propertyId: post.id, title: k.namn, comment: "", items: k.punkter.map((text) => ({ id: uid(), text })), ...falt }];
  });
  return { ...state, checklistTemplates: mallar };
}

// Kontroller utan datum i föreningen: inte ifyllda eller "vet inte än".
export const attKollaUpp = (org) => KONTROLLER.filter((k) => !["datum", "nej"].includes(org.kontroller?.[k.id]?.val));

// Kontroller med datum, år för år. Nästa gång visas alltid, och det som återkommer
// tätare visas till och med nästa år. poster: [{ tmpl, dag, vart }]
export function kommandeAr(poster) {
  const slut = Number(todayISO().slice(0, 4)) + 1;
  const rader = [];
  poster.forEach(({ tmpl, dag, vart }) => {
    let d = dag;
    do {
      rader.push({ tmpl, dag: d, ar: d.slice(0, 4), sen: d < todayISO() });
      if (!vart) break;
      d = plusAr(d, vart);
    } while (Number(d.slice(0, 4)) <= slut);
  });
  rader.sort((a, b) => (a.dag < b.dag ? -1 : a.dag > b.dag ? 1 : a.tmpl.title.localeCompare(b.tmpl.title, "sv")));
  return [...new Set(rader.map((r) => r.ar))].map((ar) => ({ ar, rader: rader.filter((r) => r.ar === ar) }));
}
