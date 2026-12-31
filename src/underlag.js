import { todayISO, fmtDate, fmtDateFull } from "./datum.js";
import { uid, fmtNum } from "./hjalp.js";
import { rateFor } from "./priser.js";

// Tidrader får sakna datum och visas då som "Övrig tid". De hamnar alltid sist,
// oavsett om listan visar nyaste eller äldsta först.
export const tidradDatum = (e) => (e.date ? fmtDate(e.date) : "Övrig tid");
export const sorteraTidrader = (list, nyastForst = false) => {
  const medDatum = list.filter((e) => e.date).sort((a, b) => a.date.localeCompare(b.date));
  if (nyastForst) medDatum.reverse();
  return [...medDatum, ...list.filter((e) => !e.date)];
};

/* ------------------------------ billing actions (shared) ------------------------------ */

export function createBillingActions(state, setState, actor, notify) {
  const timeEntries = state.billableTimeEntries || [];
  const purchases = state.billablePurchases || [];
  const invoiceBasis = state.invoiceBasis || [];

  const entriesFor = (orderId) => timeEntries.filter((e) => e.orderId === orderId);
  const loggedHours = (orderId) => entriesFor(orderId).reduce((s, e) => s + Number(e.hours || 0), 0);
  const unbilledHours = (orderId) =>
    entriesFor(orderId)
      .filter((e) => !e.invoicedInBasisId)
      .reduce((s, e) => s + Number(e.hours || 0), 0);

  // Timmar i orderns faktureringsunderlag, alltså efter eventuell justering.
  const invoicedHours = (orderId) =>
    invoiceBasis.filter((b) => b.orderId === orderId).reduce((s, b) => s + Number(b.adjustedHours || 0), 0);

  // Inköp fungerar spegelvänt mot tidrader: en egen lista, kopplad till order,
  // som "förbrukas" när den kommer med i ett faktureringsunderlag.
  const purchasesFor = (orderId) => purchases.filter((p) => p.orderId === orderId);
  const unbilledPurchases = (orderId) => purchasesFor(orderId).filter((p) => !p.invoicedInBasisId);
  const purchaseCost = (orderId) => purchasesFor(orderId).reduce((s, p) => s + Number(p.price || 0), 0);
  const unbilledPurchaseCost = (orderId) =>
    unbilledPurchases(orderId).reduce((s, p) => s + Number(p.price || 0), 0);

  // Fasta priser ligger på själva ordern och "förbrukas" i ett underlag precis som inköp.
  const unbilledFixedPrices = (orderId) =>
    ((state.billableOrders || []).find((o) => o.id === orderId)?.fixedPrices || []).filter((f) => !f.invoicedInBasisId);
  const unbilledFixedAmount = (orderId) =>
    unbilledFixedPrices(orderId).reduce((s, f) => s + Number(f.price || 0), 0);

  // Bilar läggs på tidraden för besöket (e.bil). En bil kan också ligga direkt på
  // ordern (billCount), t.ex. från registreringen innan någon tid finns.
  const bilUtanTidrad = (orderId) => ofaktureradOrderbil((state.billableOrders || []).find((x) => x.id === orderId));
  const bilPaTidrader = (orderId) =>
    entriesFor(orderId).filter((e) => !e.invoicedInBasisId).reduce((s, e) => s + Number(e.bil || 0), 0);
  // Alla bilar på ordern som ännu inte ligger i något underlag.
  const unbilledBil = (orderId) => bilUtanTidrad(orderId) + bilPaTidrader(orderId);
  // Bilar som redan ligger i orderns underlag.
  const invoicedBil = (orderId) =>
    invoiceBasis.filter((b) => b.orderId === orderId).reduce((s, b) => s + Number(b.billCount || 0), 0);

  // Tid och bil prissätts efter dagen då arbetet gjordes. Tid utan datum och
  // generella bilar får priset den dag ordern klarmarkerades.
  const prisdatum = (order, entry) => entry?.date || order?.completedAt || todayISO();
  const samlaPerPris = (rader) => {
    const grupper = new Map();
    rader.forEach(({ rate, antal }) => grupper.set(rate, (grupper.get(rate) || 0) + antal));
    return [...grupper].map(([rate, antal]) => ({ rate, antal }));
  };
  const timmarPerPris = (order, rader) =>
    samlaPerPris(
      sorteraTidrader(rader)
        .filter((e) => Number(e.hours || 0) > 0)
        .map((e) => ({ rate: rateForOrder(order, prisdatum(order, e)), antal: Number(e.hours) }))
    );
  const ofaktureradeRader = (orderId) => entriesFor(orderId).filter((e) => !e.invoicedInBasisId);
  // Ofakturerad tid och bil, en rad per pris: [{ rate, antal }].
  const unbilledTimRader = (order) => timmarPerPris(order, ofaktureradeRader(order.id));
  const unbilledBilRader = (order) =>
    samlaPerPris([
      ...sorteraTidrader(ofaktureradeRader(order.id))
        .filter((e) => Number(e.bil || 0) > 0)
        .map((e) => ({ rate: billRateFor(order, prisdatum(order, e)), antal: Number(e.bil) })),
      ...(ofaktureradOrderbil(order) > 0 ? [{ rate: billRateFor(order), antal: ofaktureradOrderbil(order) }] : []),
    ]);
  const summera = (rader) => rader.reduce((s, r) => s + r.antal * r.rate, 0);
  const loggedAmount = (order) => summera(timmarPerPris(order, entriesFor(order.id)));
  const unbilledHoursAmount = (order) => summera(unbilledTimRader(order));
  const unbilledBilAmount = (orderId) => {
    const order = (state.billableOrders || []).find((x) => x.id === orderId);
    return order ? summera(unbilledBilRader(order)) : 0;
  };

  // Sant när ordern har något ofakturerat och därför syns i Debitering när den är klar.
  const harAttFakturera = (orderId) =>
    unbilledHours(orderId) > 0 ||
    unbilledPurchaseCost(orderId) > 0 ||
    unbilledFixedAmount(orderId) > 0 ||
    unbilledBil(orderId) > 0;

  // Tidigare inskrivna leverantörer, unika och sorterade — matar rullistan så
  // att man slipper skriva in samma leverantör två gånger.
  const knownSuppliers = () => {
    const seen = new Map();
    purchases.forEach((p) => {
      const name = (p.supplier || "").trim();
      if (name && !seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name);
    });
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, "sv"));
  };

  // Materialpåslaget hämtas från föreningen (Översikt). Standard 10 %.
  const markupPctFor = (order) => {
    const property = state.properties.find((p) => p.id === order.propertyId);
    const org = (state.organizations || []).find((o) => o.id === property?.orgId);
    const pct = Number(org?.purchaseMarkupPct);
    return Number.isFinite(pct) ? pct : 10;
  };

  // Timpriset kommer från föreningens avtal och gäller den dag som anges.
  const rateForOrder = (order, datum = prisdatum(order)) => {
    const property = state.properties.find((p) => p.id === order.propertyId);
    return rateFor(state, property, order.priceCategory, datum);
  };

  const billRateFor = (order, datum = prisdatum(order)) => {
    const property = state.properties.find((p) => p.id === order.propertyId);
    return rateFor(state, property, "BIL", datum);
  };

  const addOrder = (type, payload) => {
    const orderNumber = state.nextOrderNumber || 1;
    const order = {
      id: uid(),
      ...payload,
      type,
      orderNumber,
      status: "Pågår",
      createdAt: todayISO(),
      createdBy: actor || "Okänd",
      completedAt: null,
      billCount: Number(payload.billCount || 0),
      billInvoicedInBasisId: null,
    };
    setState({
      ...state,
      billableOrders: [...(state.billableOrders || []), order],
      nextOrderNumber: orderNumber + 1,
    });
    notify(type === "felanmalan" ? "Felanmälan registrerad" : "Tilläggstjänst registrerad");
    return order;
  };

  // En order med underlag går inte att makulera, eftersom en del redan är fakturerad.
  const cancelOrder = (order, reason) => {
    if (invoiceBasis.some((b) => b.orderId === order.id)) {
      notify("Ärendet har ett underlag och kan inte makuleras");
      return;
    }
    setState({
      ...state,
      billableOrders: state.billableOrders.map((o) =>
        o.id === order.id
          ? { ...o, cancelled: true, cancelledAt: todayISO(), cancelledReason: reason.trim(), cancelledBy: actor || "Okänd" }
          : o
      ),
    });
    notify(`${order.title} makulerad`);
  };

  // Rättar rubrik, beskrivning, kategori och förening på en order som pågår. Finns det
  // ett underlag ändras inte kategori och förening. Det gamla sparas i orderns logg.
  const updateOrder = (order, uppgifter) => {
    if (order.cancelled || order.status === "Klar") {
      notify("Ärendet är låst och kan inte ändras");
      return;
    }
    const harUnderlag = invoiceBasis.some((b) => b.orderId === order.id);
    const { title, description, priceCategory, propertyId } = uppgifter;
    const nya = { title, description, ...(harUnderlag ? {} : { priceCategory, propertyId }) };
    const namn = (id) => state.properties.find((p) => p.id === id)?.name || "okänd";
    const andrat = [];
    if (title !== order.title) andrat.push(`rubriken var "${order.title}"`);
    if (nya.priceCategory && nya.priceCategory !== order.priceCategory) andrat.push(`kategori ${order.priceCategory} till ${nya.priceCategory}`);
    if (nya.propertyId && nya.propertyId !== order.propertyId) andrat.push(`förening ${namn(order.propertyId)} till ${namn(nya.propertyId)}`);
    if (description !== (order.description || ""))
      andrat.push(order.description ? `beskrivningen var "${order.description}"` : "beskrivning tillagd");
    if (andrat.length === 0) return;
    const entry = { datum: todayISO(), av: actor || "Okänd", handelse: "Uppgifter ändrade", kommentar: andrat.join(", ") };
    setState({
      ...state,
      billableOrders: state.billableOrders.map((o) =>
        o.id === order.id ? { ...o, ...nya, logg: [...(o.logg || []), entry] } : o
      ),
    });
    notify(
      nya.propertyId && nya.propertyId !== order.propertyId
        ? `Uppgifter ändrade, ärendet ligger nu på ${namn(nya.propertyId)}`
        : "Uppgifter ändrade"
    );
  };

  const setOrderStatus = (order, status, reason) => {
    const now = todayISO();
    const entry =
      status === "Klar"
        ? { datum: now, av: actor || "Okänd", handelse: "Klarmarkerad" }
        : { datum: now, av: actor || "Okänd", handelse: "Återöppnad", kommentar: (reason || "").trim() };
    setState({
      ...state,
      billableOrders: state.billableOrders.map((o) =>
        o.id === order.id
          ? { ...o, status, completedAt: status === "Klar" ? now : null, logg: [...(o.logg || []), entry] }
          : o
      ),
    });
    if (status === "Klar")
      notify(`${order.title} klarmarkerad${harAttFakturera(order.id) ? " — flyttad till Debitering" : ", inget att fakturera"}`);
    else notify(`${order.title} återöppnad — loggat`);
  };

  // billCount är bilarna utan tidrad som ännu inte fakturerats. Läggs en ny bil till efter ett
  // underlag släpps kopplingen till det. De fakturerade bilarna finns kvar i underlaget.
  const updateBillCount = (order, count) => {
    setState({
      ...state,
      billableOrders: state.billableOrders.map((o) =>
        o.id === order.id ? { ...o, billCount: Math.max(0, Number(count) || 0), billInvoicedInBasisId: null } : o
      ),
    });
  };

  // Ligger det redan en bil direkt på ordern flyttas den till tidraden i stället
  // för att räknas en gång till.
  const flyttaBilFranOrder = (orderId, antal) =>
    antal > 0 && bilUtanTidrad(orderId) > 0
      ? {
          billableOrders: state.billableOrders.map((o) =>
            o.id === orderId ? { ...o, billCount: Math.max(0, bilUtanTidrad(orderId) - antal) } : o
          ),
        }
      : {};

  const addTimeEntry = (order, payload) => {
    const entry = { id: uid(), orderId: order.id, ...payload, registeredBy: actor || "Okänd", invoicedInBasisId: null };
    setState({
      ...state,
      billableTimeEntries: [...timeEntries, entry],
      ...flyttaBilFranOrder(order.id, Number(entry.bil || 0)),
    });
    notify("Tid tillagd");
  };

  // Rättar en befintlig tidrad på plats. Ordern måste fortfarande pågå och raden får
  // inte ligga i ett faktureringsunderlag. Vem som registrerade tiden behålls.
  const updateTimeEntry = (id, { date, hours, note, bil }) => {
    const entry = timeEntries.find((e) => e.id === id);
    const order = (state.billableOrders || []).find((o) => o.id === entry?.orderId);
    if (!entry || entry.invoicedInBasisId || !order || order.cancelled || order.status === "Klar") {
      notify("Tidraden är låst och kan inte ändras");
      return;
    }
    setState({
      ...state,
      billableTimeEntries: timeEntries.map((e) => (e.id === id ? { ...e, date, hours, note, bil } : e)),
      ...flyttaBilFranOrder(order.id, Number(bil || 0) - Number(entry.bil || 0)),
    });
    notify("Tidrad ändrad");
  };

  const removeTimeEntry = (id) =>
    setState({ ...state, billableTimeEntries: timeEntries.filter((e) => e.id !== id) });

  const addPurchase = (order, payload) => {
    const entry = {
      id: uid(),
      orderId: order.id,
      supplier: (payload.supplier || "").trim(),
      article: (payload.article || "").trim(),
      price: Number(payload.price || 0),
      note: (payload.note || "").trim(),
      date: payload.date || todayISO(),
      registeredBy: actor || "Okänd",
      invoicedInBasisId: null,
    };
    setState({ ...state, billablePurchases: [...purchases, entry] });
    notify("Inköp tillagt");
  };

  const updatePurchase = (id, { date, supplier, article, price, note }) => {
    const purchase = purchases.find((p) => p.id === id);
    const order = (state.billableOrders || []).find((o) => o.id === purchase?.orderId);
    if (!purchase || purchase.invoicedInBasisId || !order || order.cancelled || order.status === "Klar") {
      notify("Inköpet är låst och kan inte ändras");
      return;
    }
    setState({
      ...state,
      billablePurchases: purchases.map((p) => (p.id === id ? { ...p, date, supplier, article, price, note } : p)),
    });
    notify("Inköp ändrat");
  };

  const removePurchase = (id) =>
    setState({ ...state, billablePurchases: purchases.filter((p) => p.id !== id) });

  // purchaseLines: [{ id, basePrice, markup }] — de inköp som tas med i underlaget.
  // Priset kan ha justerats ned, och påslaget kan vara urbockat per rad. Default
  // är att alla ej fakturerade inköp tas med, till fullt pris, med påslag på.
  // timmarPerRad: timmar att fakturera per pris, i samma ordning som unbilledTimRader.
  const createBasis = (order, adjustedHours, note, purchaseLines = null, timmarPerRad = null) => {
    const timRader = unbilledTimRader(order);
    const bilRader = unbilledBilRader(order);
    const unbilled = entriesFor(order.id).filter((e) => !e.invoicedInBasisId);
    const orderbil = ofaktureradOrderbil(order);
    const bilar = orderbil + unbilled.reduce((s, e) => s + Number(e.bil || 0), 0);
    const pct = markupPctFor(order);
    const availablePurchases = unbilledPurchases(order.id);
    const fixedPrices = unbilledFixedPrices(order.id).map((f) => ({ id: f.id, text: f.text || order.title, price: Number(f.price || 0) }));

    // Om anroparen inte skickar med rader tar vi som standard med alla ej
    // fakturerade inköp, fullt pris, med påslag — så äldre anropsvägar funkar.
    const lines =
      purchaseLines ||
      availablePurchases.map((p) => ({ id: p.id, basePrice: Number(p.price || 0), markup: true }));

    const purchaseRecords = lines
      .map((line) => {
        const src = availablePurchases.find((p) => p.id === line.id);
        if (!src) return null;
        const basePrice = Number(line.basePrice || 0);
        const markup = line.markup !== false;
        const amount = markup ? Math.round(basePrice * (1 + pct / 100)) : basePrice;
        return {
          id: uid(),
          purchaseId: src.id,
          supplier: src.supplier || "",
          article: src.article || "",
          note: src.note || "",
          basePrice,
          markup,
          markupPct: markup ? pct : 0,
          amount,
        };
      })
      .filter(Boolean);

    const consumedPurchaseIds = new Set(purchaseRecords.map((r) => r.purchaseId));

    const basisId = uid();
    const basis = {
      id: basisId,
      orderId: order.id,
      propertyId: order.propertyId,
      title: order.title,
      createdAt: todayISO(),
      createdBy: actor || "Okänd",
      rate: timRader.length > 0 ? timRader[timRader.length - 1].rate : rateForOrder(order),
      loggedHours: unbilled.reduce((s, e) => s + Number(e.hours || 0), 0),
      adjustedHours: Number(adjustedHours || 0),
      note: note.trim(),
      entryIds: unbilled.map((e) => e.id),
      billCount: bilar,
      billRate: bilar > 0 ? bilRader[bilRader.length - 1].rate : 0,
      // Bara när arbetet i underlaget har olika priser: en rad per pris.
      ...(timRader.length > 1 && timmarPerRad
        ? { timRader: timRader.map((r, i) => ({ rate: r.rate, logged: r.antal, hours: Number(timmarPerRad[i] || 0) })) }
        : {}),
      ...(bilRader.length > 1 ? { bilRader } : {}),
      // Så många av bilarna låg direkt på ordern, utan tidrad. Behövs när underlaget ångras.
      bilUtanTidrad: orderbil,
      // Inköpsrader med sitt eget påslag, sparade permanent i underlaget.
      purchases: purchaseRecords,
      purchaseIds: purchaseRecords.map((r) => r.purchaseId),
      fixedPrices,
    };
    setState({
      ...state,
      invoiceBasis: [...invoiceBasis, basis],
      billableTimeEntries: timeEntries.map((e) =>
        unbilled.find((u) => u.id === e.id) ? { ...e, invoicedInBasisId: basisId } : e
      ),
      billablePurchases: purchases.map((p) =>
        consumedPurchaseIds.has(p.id) ? { ...p, invoicedInBasisId: basisId } : p
      ),
      billableOrders: state.billableOrders.map((o) =>
        o.id === order.id
          ? {
              ...o,
              billInvoicedInBasisId: orderbil > 0 ? basisId : o.billInvoicedInBasisId,
              fixedPrices: (o.fixedPrices || []).map((f) =>
                fixedPrices.some((x) => x.id === f.id) ? { ...f, invoicedInBasisId: basisId } : f
              ),
            }
          : o
      ),
    });
    notify("Faktureringsunderlag sparat");
  };

  // Sparar när underlaget mejlades. Bygger på det senaste läget, eftersom annat kan ha
  // ändrats medan mejlet skickades.
  const loggaMejl = (basisId) =>
    setState((cur) => ({
      ...cur,
      invoiceBasis: (cur.invoiceBasis || []).map((b) =>
        b.id === basisId ? { ...b, mejlat: [...(b.mejlat || []), { datum: todayISO(), av: actor || "Okänd" }] } : b
      ),
    }));

  // Ett sparat underlag är låst. Blev det fel ångras hela underlaget med en orsak.
  // Tid, bil, inköp och fasta priser blir då ofakturerade igen, och det ångrade
  // underlaget sparas på ordern (angradeUnderlag) så att det går att följa upp.
  const undoBasis = (basis, reason) => {
    const orsak = (reason || "").trim();
    if (!orsak || !invoiceBasis.some((b) => b.id === basis.id)) return;
    const datum = todayISO();
    const av = actor || "Okänd";
    const free = (x) => (x.invoicedInBasisId === basis.id ? { ...x, invoicedInBasisId: null } : x);
    const ordern = (state.billableOrders || []).find((o) => o.id === basis.orderId);
    const orderbil = Number(
      (ordern?.billInvoicedInBasisId === basis.id ? ordern.billCount : basis.bilUtanTidrad ?? basis.billCount) || 0
    );
    const summa = `${fmtNum(basis.adjustedHours || 0, 2)} h, ${basisTotal(basis).toLocaleString("sv-SE")} kr`;
    setState({
      ...state,
      invoiceBasis: invoiceBasis.filter((b) => b.id !== basis.id),
      billableTimeEntries: timeEntries.map(free),
      billablePurchases: purchases.map(free),
      billableOrders: state.billableOrders.map((o) =>
        o.id === basis.orderId
          ? {
              ...o,
              // Bilar på tidrader följer med sin rad. Bilar utan tidrad läggs tillbaka på
              // ordern, ihop med eventuella nya som väntar på att faktureras.
              ...(orderbil > 0 || o.billInvoicedInBasisId === basis.id
                ? { billCount: bilUtanTidrad(o.id) + orderbil, billInvoicedInBasisId: null }
                : {}),
              fixedPrices: (o.fixedPrices || []).map(free),
              angradeUnderlag: [...(o.angradeUnderlag || []), { ...basis, angrat: { datum, av, orsak } }],
              logg: [...(o.logg || []), { datum, av, handelse: `Underlag från ${fmtDateFull(basis.createdAt)} ångrat (${summa})`, kommentar: orsak }],
            }
          : o
      ),
    });
    notify("Underlaget är ångrat och går att fakturera på nytt");
  };

  return {
    entriesFor,
    loggedHours,
    unbilledHours,
    invoicedHours,
    purchasesFor,
    unbilledPurchases,
    purchaseCost,
    unbilledPurchaseCost,
    unbilledFixedAmount,
    unbilledBil,
    bilUtanTidrad,
    invoicedBil,
    unbilledBilAmount,
    unbilledTimRader,
    unbilledBilRader,
    unbilledHoursAmount,
    loggedAmount,
    harAttFakturera,
    knownSuppliers,
    markupPctFor,
    // rateFor(order) — timpriset för den ordern. (Tidigare pekade den här på
    // den råa modulfunktionen som förväntar sig andra argument, vilket gav 0
    // kr/h i förhandsvisningarna. Nu används per-order-varianten.)
    rateFor: rateForOrder,
    billRateFor,
    addOrder,
    cancelOrder,
    updateOrder,
    setOrderStatus,
    updateBillCount,
    addTimeEntry,
    updateTimeEntry,
    removeTimeEntry,
    addPurchase,
    updatePurchase,
    removePurchase,
    createBasis,
    undoBasis,
    loggaMejl,
  };
}

// Bilar direkt på ordern som inte ligger i ett underlag.
export const ofaktureradOrderbil = (o) => (o && !o.billInvoicedInBasisId ? Number(o.billCount || 0) : 0);

// Sant när ordern har tid som redan ligger i ett faktureringsunderlag.
export const harFaktureradTid = (billing, orderId) =>
  billing.invoicedHours(orderId) > 0 ||
  billing.entriesFor(orderId).some((e) => e.invoicedInBasisId && Number(e.hours) > 0);

// "Mejlat 31 dec. av …", med antal om det har skickats flera gånger. Tomt om det inte är mejlat.
export const mejladText = (basis) => {
  const m = basis?.mejlat || [];
  if (m.length === 0) return "";
  const sist = m[m.length - 1];
  return `${m.length > 1 ? `Mejlat ${m.length} gånger, senast` : "Mejlat"} ${fmtDate(sist.datum)} av ${sist.av}`;
};

export const avrundaTimmar = (h) => Math.round(h * 100) / 100;

/* ------------------------------ beloppsberäkning (underlag) ------------------------------ */

// Delbeloppen i ett faktureringsunderlag räknas på ett enda ställe så att
// skärmvy, PDF och nyckeltal alltid är överens.
// Har arbetet i underlaget olika priser finns en rad per pris, annars en enda.
export const basisTimRader = (b) =>
  b.timRader || [{ rate: Number(b.rate || 0), logged: Number(b.loggedHours || 0), hours: Number(b.adjustedHours || 0) }];
export const basisBilRader = (b) =>
  b.bilRader || (Number(b.billCount || 0) > 0 ? [{ rate: Number(b.billRate || 0), antal: Number(b.billCount) }] : []);
export const basisHoursAmount = (b) => basisTimRader(b).reduce((s, r) => s + r.hours * r.rate, 0);
export const basisLoggedAmount = (b) => basisTimRader(b).reduce((s, r) => s + r.logged * r.rate, 0);
export const basisBilAmount = (b) => basisBilRader(b).reduce((s, r) => s + r.antal * r.rate, 0);
export const basisPurchaseAmount = (b) => (b.purchases || []).reduce((s, p) => s + Number(p.amount || 0), 0);
export const basisFixedAmount = (b) => (b.fixedPrices || []).reduce((s, f) => s + Number(f.price || 0), 0);
export const basisTotal = (b) => basisHoursAmount(b) + basisBilAmount(b) + basisPurchaseAmount(b) + basisFixedAmount(b);
