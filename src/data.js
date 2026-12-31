import { AVTALSNIVAER } from "./konstanter.js";
import { todayISO } from "./datum.js";
import { uid } from "./hjalp.js";

export const seedState = () => {
  const orgA = uid();
  const orgB = uid();
  return {
  // FÖRENINGEN = avtalsparten. Styrelse, e-postadress för rapportutskick,
  // timpriser och avtalsnivå hör hit. En förening har en eller flera fastigheter.
  organizations: [],
  // FASTIGHETEN = byggnaden. Atemp, mätvärden och driftdata hör hit, eftersom
  // det är den nivån nyckeltalen faktiskt beräknas på. Föreningsvyn summerar
  // fastigheterna — den lagrar ingenting eget.
  properties: [],
  tasks: [],
  checklistTemplates: [],
  checklistRuns: [],
  issues: [],
  billableOrders: [],
  billableTimeEntries: [],
  billablePurchases: [],
  invoiceBasis: [],
  nextOrderNumber: 1,
  utilityReports: [],
  // Graddagar (gemensam serie för alla föreningar): { "2026-01": { faktisk, normal } }.
  // Används för normalårskorrigering av fjärrvärmen i driftanalysen.
  klimatdata: {},
  // Logg över skickade driftrapporter:
  // { id, propertyId, orgId, scope, omfattning, typ, period, datum, av }
  // — så man alltid kan se när en förening senast fick sin rapport, och om den
  // gällde ett enskilt hus eller hela föreningen.
  rapportlogg: [],
  };
};

const normalizeOrganization = (o) => ({
  ...o,
  name: o.name || "",
  orgnr: o.orgnr || "",
  // Rapportmottagare: hit går driftrapporten när den skickas till styrelsen.
  email: o.email || "",
  kontaktperson: o.kontaktperson || "",
  // Dagen då förvaltningen börjar (ÅÅÅÅ-MM-DD). Före startdatum räknas inga
  // checklistor som ogjorda. Tomt = se raknasFran().
  startDatum: o.startDatum || "",
  // Standard = kvartalsrapport till styrelsen. Plus = månadsvis driftstatus.
  avtalsniva: AVTALSNIVAER.includes(o.avtalsniva) ? o.avtalsniva : "Standard",
  notes: o.notes || "",
  // Fylls i under Driftrapport → Inställningar.
  fastighet: o.fastighet || "",
  driftansvarig: o.driftansvarig || "",
  // Datum för OVK, energideklaration, hiss och brandskydd. Se kontroller.js.
  kontroller: o.kontroller || {},
  contacts: Array.isArray(o.contacts) ? o.contacts : [],
  rates: {
    FA: Number(o.rates?.FA || 0),
    TEK: Number(o.rates?.TEK || 0),
    BIL: Number(o.rates?.BIL || 0),
  },
  // Dagen då priserna ovan började gälla (tomt = alltid) och de som gällde före.
  // Se priser.js.
  prisFran: o.prisFran || "",
  tidigarePriser: Array.isArray(o.tidigarePriser) ? o.tidigarePriser : [],
  // Materialpåslag på inköp (%) — det pålägg som inköp räknas upp med när ett
  // faktureringsunderlag skapas. Kan bockas ur per inköpsrad i underlaget.
  // Standard 10 % om inget annat angetts för föreningen.
  purchaseMarkupPct: Number.isFinite(Number(o.purchaseMarkupPct)) ? Number(o.purchaseMarkupPct) : 10,
  // ENERGIN LIGGER PÅ FÖRENINGEN. Det finns en avläsning per energislag och
  // månad för hela föreningen — även när mätarna sitter i olika byggnader.
  // Därför beräknas Q/W, kWh/m² och normalårskorrigering en enda gång, här.
  //
  // Atemp för hela föreningen (nämnaren i kWh/m²). Anges direkt eller räknas
  // ut från BOA/LOA — samma sak oavsett hur många hus föreningen har.
  atemp: Number(o.atemp || 0),
  boa: Number(o.boa || 0),
  loa: Number(o.loa || 0),
  biytor: Number(o.biytor || 0),
  atempMode: o.atempMode === "beraknad" ? "beraknad" : "manual",
  // Antal lägenheter och boende — referensdata för nyckeltal (t.ex.
  // liter varmvatten/kallvatten per person och dygn).
  antalLgh: Number(o.antalLgh || 0),
  antalBoende: Number(o.antalBoende || 0),
  // Föreningens adresser. Har föreningen flera hus är det just adresserna som
  // skiljer dem åt — ingen egen byggnadsenhet behövs för det.
  addresses: Array.isArray(o.addresses) ? o.addresses : [],
  // Varmvatten: auto (skattas från sommarmånaderna) eller manuellt bastal.
  vvAuto: o.vvAuto !== false,
  vvBastal: Number(o.vvBastal || 0),
  // Egen graddagsserie när föreningen har annan fjärrvärmeleverantör än de övriga.
  useOwnKlimat: !!o.useOwnKlimat,
  klimatdata: o.klimatdata || {},
  // Var mätarna sitter. Rent referensinformation för dig som är ute och läser av
  // — den påverkar ingen beräkning, eftersom avläsningen ändå är en per förening.
  matarplatser: o.matarplatser || {},
  // Föreningens mätare, som fylls i en gång under Driftrapport → Mätare och sedan
  // ligger färdiga i varje ny rapport. null = inte ifyllt ännu.
  // { waterMeters: [{ id, nr, namn, plats }], elMeters: [...], ucNr, ucPlats, dolda: ["exp"] }
  matare: o.matare || null,
  // Förbrukning per månad från leverantörerna, för tiden före egna avläsningar.
  // { "2026-01": { mwh, m3, water, el } }. Se withHistory().
  historik: o.historik || {},
});

export const startDatumFor = (state, propertyId) => {
  const orgId = state.properties.find((p) => p.id === propertyId)?.orgId;
  return state.organizations.find((o) => o.id === orgId)?.startDatum || "";
};

// Dagen som checklistorna räknas från. Saknar föreningen startdatum räknas de från
// den första bekräftade kontrollen, och utan sådan från i dag, så att perioder
// innan föreningen fördes in aldrig ser missade ut.
export const raknasFran = (state, propertyId) => {
  const start = startDatumFor(state, propertyId);
  if (start) return start;
  const orgId = state.properties.find((p) => p.id === propertyId)?.orgId;
  const ids = new Set(state.properties.filter((p) => p.id === propertyId || (orgId && p.orgId === orgId)).map((p) => p.id));
  // En kontroll kan ha gjorts tidigare än den fördes in, och då räknas dagen den fördes in.
  return state.checklistRuns.reduce((a, r) => {
    const dag = r.bekraftad || r.date;
    return r.done && dag && ids.has(r.propertyId) && dag < a ? dag : a;
  }, todayISO());
};

// Föreningens uppvärmda area: summan av fastigheternas Atemp, om du inte angett
// en total direkt på föreningen. Detta är nämnaren i kWh/m².
export function orgAtemp(state, org) {
  return Number(org?.atemp || 0);
}

// Fastigheter som saknar Atemp gör föreningens kWh/m² för högt, eftersom energin
// finns i täljaren men arean saknas i nämnaren. Därför flaggas de.


const normalizeProperty = (p) => ({
  ...p,
  // Vilken förening fastigheten tillhör. Sätts automatiskt av migreringen i
  // normalize() för data som skapades innan föreningslagret fanns.
  orgId: p.orgId || null,
  rates: {
    FA: Number(p.rates?.FA || 0),
    TEK: Number(p.rates?.TEK || 0),
    BIL: Number(p.rates?.BIL || 0),
  },
  // Atemp (uppvärmd area, m²) — krävs för energiindex kWh/m² i driftanalysen.
  atemp: Number(p.atemp || 0),
  // Underlag för Atemp-beräkningen (sparas så de kan justeras senare):
  // BOA = boarea, LOA = lokalarea, biytor = övriga uppvärmda ytor (trapphus,
  // källare, garage ≥ 10 °C). Saknas biytor används Boverkets schablon
  // Atemp ≈ 1,25 × (BOA + LOA) för flerbostadshus.
  boa: Number(p.boa || 0),
  loa: Number(p.loa || 0),
  biytor: Number(p.biytor || 0),
  atempMode: p.atempMode === "beraknad" ? "beraknad" : "manual",
  // OBS: varmvattenbastal och graddagsserie ligger på FÖRENINGEN, inte här.
  // Det finns en fjärrvärmeavläsning per förening, så normalårskorrigeringen
  // görs en gång — inte en gång per byggnad. Fälten läses ändå ut vid
  // migreringen, därför lämnas de kvar orörda på gamla poster.
});

const normalizeOrder = (o) => ({
  ...o,
  type: o.type === "felanmalan" || o.type === "tillaggstjanst" ? o.type : "tillaggstjanst",
  status: o.status === "Klar" || o.status === "Avslutad" ? "Klar" : "Pågår",
  reportedDate: o.reportedDate || o.createdAt || todayISO(),
  priceCategory: o.priceCategory === "FA" || o.priceCategory === "TEK" ? o.priceCategory : "FA",
  billCount: Number(o.billCount || 0),
  billInvoicedInBasisId: o.billInvoicedInBasisId || null,
  // Fasta priser exkl. moms, t.ex. från en överlåtelsetillsyn. Räknas aldrig
  // upp med materialpåslag och räknas inte som timmar.
  fixedPrices: Array.isArray(o.fixedPrices) ? o.fixedPrices : [],
  cancelled: !!o.cancelled,
  cancelledAt: o.cancelledAt || null,
  cancelledReason: o.cancelledReason || null,
  cancelledBy: o.cancelledBy || null,
  // Händelselogg: klarmarkering och återöppning (med orsak). Återöppning av
  // ett klarmarkerat ärende kräver en kommentar som sparas här.
  logg: Array.isArray(o.logg) ? o.logg : [],
  reporterName: o.reporterName || "",
  reporterContact: o.reporterContact || "",
  reporterAddress: o.reporterAddress || "",
});

// Normaliserar en mätarlista (vatten eller el). Faller tillbaka på det gamla
// enskilda mätarfältet (t.ex. waterMeterNr/water) om listan saknas, så att
// äldre rapporter migreras automatiskt utan att någon avläsning tappas. Rader
// helt utan både nummer och värde rensas bort.
const normalizeMeters = (list, legacyNr, legacyValue) => {
  const hasLegacy = legacyNr || (legacyValue != null && legacyValue !== "");
  const source = Array.isArray(list) && list.length
    ? list
    : hasLegacy
    ? [{ nr: legacyNr, value: legacyValue }]
    : [];
  return source
    .map((m) => ({
      id: m.id || uid(),
      nr: (m.nr || "").toString(),
      namn: m.namn || "",
      value: m.value === "" || m.value == null ? null : Number(m.value),
    }))
    .filter((m) => m.nr !== "" || m.value != null);
};

const normalizeUtilityReport = (r) => ({
  ...r,
  // Avläsningen gäller HELA föreningen — en rapport per månad, oavsett hur
  // många byggnader föreningen har eller var mätarna råkar sitta.
  orgId: r.orgId || null,
  // Vatten- och elmätare lagras som LISTOR — en förening kan ha flera mätare
  // (t.ex. Övre/Undre vattenmätare, eller en elmätare per byggnad). Varje
  // mätare har ett nummer och en mätarställning (det absoluta värdet på
  // mätaren). Förbrukningen lagras INTE utan tas fram automatiskt som
  // mellanskillnaden mot SAMMA mätare föregående månad — se meterConsumption().
  // Man fyller alltså bara i en siffra per mätare och månad, men får både
  // ställning och förbrukning. Äldre rapporter med ett enda water/electricity-
  // fält migreras automatiskt in i listan av normalizeMeters().
  waterMeters: normalizeMeters(r.waterMeters, r.waterMeterNr, r.water),
  elMeters: normalizeMeters(r.elMeters, r.electricityMeterNr, r.electricity),
  // Fjärrvärme från energibolaget (t.ex. Sundsvall Energi). OBS: till skillnad
  // från mätarställningarna ovan är detta FÖRBRUKNING per månad, direkt från
  // faktura/portal — MWh (energi) och m³ (flöde). Ur dessa räknar
  // driftanalysen automatiskt fram Q/W (m³/MWh), kWh/m² (mot Atemp) och
  // normalårskorrigerad förbrukning (mot graddagarna).
  dhMwh: r.dhMwh === "" || r.dhMwh == null ? null : Number(r.dhMwh),
  dhM3: r.dhM3 === "" || r.dhM3 == null ? null : Number(r.dhM3),
  // Undercentralens egen driftrapport (den handskrivna blanketten från
  // fjärrvärmecentralen) — avläst PÅ PLATS, till skillnad från dhMwh/dhM3 som
  // kommer från energibolagets faktura. dhMeterMwh/dhMeterM3 är mätarställningar
  // (kumulativa) precis som water/electricity/heating ovan, så förbrukningen
  // räknas ut automatiskt via utilityConsumption() och kan stämmas av mot fakturan.
  dhMeterNr: r.dhMeterNr || "",
  dhMeterMwh: r.dhMeterMwh === "" || r.dhMeterMwh == null ? null : Number(r.dhMeterMwh),
  dhMeterM3: r.dhMeterM3 === "" || r.dhMeterM3 == null ? null : Number(r.dhMeterM3),
  dhFramledn: r.dhFramledn === "" || r.dhFramledn == null ? null : Number(r.dhFramledn),
  dhReturledn: r.dhReturledn === "" || r.dhReturledn == null ? null : Number(r.dhReturledn),
  dhUtetemp: r.dhUtetemp === "" || r.dhUtetemp == null ? null : Number(r.dhUtetemp),
  // Dagen då mätarna lästes av (ÅÅÅÅ-MM-DD). recordedAt är dagen då det skrevs in.
  avlast: r.avlast || "",
  dhKl: r.dhKl || "",
  radFramledn: r.radFramledn === "" || r.radFramledn == null ? null : Number(r.radFramledn),
  radReturledn: r.radReturledn === "" || r.radReturledn == null ? null : Number(r.radReturledn),
  tappvattenTemp: r.tappvattenTemp === "" || r.tappvattenTemp == null ? null : Number(r.tappvattenTemp),
  expansionTryck: r.expansionTryck || "",
  paafyllt: r.paafyllt || "",
  // Till styrelserapporten: vad som gjorts under månaden och vad som rekommenderas.
  utfort: r.utfort || "",
  atgard: r.atgard || "",
  note: r.note || "",
  // Klarmarkering: rapporten är ett justerbart utkast tills den klarmarkeras.
  // Först då kan den skickas/laddas ner, och raden visas ljusgrön.
  klar: !!r.klar,
  klarAt: r.klarAt || null,
  klarAv: r.klarAv || null,
  // Händelselogg för klarmarkering: varje klarmarkering OCH upplåsning loggas
  // med datum och person, så det alltid går att se om en färdig rapport
  // låsts upp i efterhand. [{ datum, av, handelse }]
  laslogg: Array.isArray(r.laslogg) ? r.laslogg : [],
});

export const normalize = (loaded) => {
  const orders = (loaded.billableOrders || []).map(normalizeOrder);
  let counter = loaded.nextOrderNumber || 1;
  const numberedOrders = orders.map((o) => {
    if (o.orderNumber) return o;
    const numbered = { ...o, orderNumber: counter };
    counter += 1;
    return numbered;
  });
  let organizations = (loaded.organizations || []).map(normalizeOrganization);
  let properties = (loaded.properties || seedState().properties).map(normalizeProperty);

  // ENGÅNGSMIGRERING. Innan föreningslagret fanns var varje post i appen både
  // avtalspart och byggnad. Här skapas en förening per befintlig post, och
  // fastigheten kopplas dit. Ingen data går förlorad — har en förening flera
  // hus flyttar du bara fastigheterna till rätt förening efteråt (Föreningar →
  // Flytta fastighet) och raderar de tomma föreningarna.
  if (organizations.length === 0 && properties.length > 0) {
    organizations = properties.map((p) =>
      normalizeOrganization({
        id: `org-${p.id}`,
        name: p.name,
        email: (p.contacts || []).find((c) => c.email)?.email || "",
        kontaktperson: (p.contacts || []).find((c) => c.name)?.name || "",
        contacts: p.contacts || [],
        rates: p.rates,
      })
    );
    properties = properties.map((p) => ({ ...p, orgId: `org-${p.id}` }));
    // Energiinställningarna satt tidigare på posten. De följer med till
    // föreningen, som numera är nivån all energiuppföljning sker på.
    const propById = new Map(properties.map((p) => [`org-${p.id}`, p]));
    organizations = organizations.map((o) => {
      const src = propById.get(o.id);
      if (!src) return o;
      return {
        ...o,
        vvAuto: src.vvAuto !== false,
        vvBastal: Number(src.vvBastal || 0),
        useOwnKlimat: !!src.useOwnKlimat,
        klimatdata: src.klimatdata || {},
        // Area och adress hörde tidigare till posten. De hör hemma på
        // föreningen nu, eftersom det är den nivå energin följs upp på.
        atemp: Number(src.atemp || 0),
        boa: Number(src.boa || 0),
        loa: Number(src.loa || 0),
        biytor: Number(src.biytor || 0),
        atempMode: src.atempMode === "beraknad" ? "beraknad" : "manual",
        address: src.address || "",
        addresses: src.address ? [{ id: `adr-${src.id}`, text: src.address }] : [],
      };
    });
  }

  // Befintliga driftrapporter pekade på en fastighet. De flyttas till den
  // fastighetens förening. Eftersom migreringen ger en förening per gammal post
  // kan två rapporter aldrig krocka på samma månad här.
  const orgIdByProp = new Map(properties.map((p) => [p.id, p.orgId]));
  const reports = (loaded.utilityReports || []).map(normalizeUtilityReport).map((r) =>
    r.orgId ? r : { ...r, orgId: orgIdByProp.get(r.propertyId) || null }
  );

  // Skyddsnät: en fastighet utan giltig förening ska aldrig försvinna ur vyn.
  // Den hamnar i en synlig uppsamlingsförening i stället.
  const orgIds = new Set(organizations.map((o) => o.id));
  const orphanIds = new Set(
    properties.filter((p) => !p.orgId || !orgIds.has(p.orgId)).map((p) => p.id)
  );
  if (orphanIds.size > 0) {
    const fallbackId = "org-utan-forening";
    if (!orgIds.has(fallbackId)) {
      organizations = [
        ...organizations,
        normalizeOrganization({ id: fallbackId, name: "Ej kopplade fastigheter" }),
      ];
    }
    properties = properties.map((p) =>
      orphanIds.has(p.id) ? { ...p, orgId: fallbackId } : p
    );
  }

  return {
    ...seedState(),
    ...loaded,
    organizations,
    properties,
    billableOrders: numberedOrders,
    billableTimeEntries: loaded.billableTimeEntries || [],
    billablePurchases: loaded.billablePurchases || [],
    invoiceBasis: loaded.invoiceBasis || [],
    nextOrderNumber: counter,
    utilityReports: reports,
    klimatdata: loaded.klimatdata || {},
    rapportlogg: loaded.rapportlogg || [],
  };
};
