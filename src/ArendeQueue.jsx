import { useEffect, useState } from "react";
import { todayISO, fmtDate } from "./datum.js";
import { sorteraTidrader, harFaktureradTid, mejladText } from "./underlag.js";
import { S } from "./utseende.js";
import { MarkeraKlar } from "./MarkeraKlar.jsx";
import { EmptyNote, PropertyPicker, useForening, CollapsibleSectionTitle } from "./gemensamt.jsx";
import { sortOrders, filterOrders, SortFilterBar } from "./SortFilterBar.jsx";
import { OrderDetail } from "./OrderDetail.jsx";
import { TidText } from "./TidText.jsx";
import { PrintableBasis } from "./Underlag.jsx";

/* ------------------------------ felanmälan / tilläggstjänster (delad kö) ------------------------------ */

// Visar var en felanmälan kommer ifrån: från en boende (med namn/kontaktuppgifter)
// eller registrerad manuellt av någon inloggad. Källan härleds ur om det finns
// uppgifter om en anmälare — inga extra fält behöver lagras.
export function KallaRad({ order }) {
  const franBoende = !!(order.reporterName || order.reporterContact || order.reporterAddress);
  const kontakt = [order.reporterName, order.reporterContact].filter(Boolean).join(" · ");
  return (
    <div style={{ ...S.rowSub, marginTop: 6, display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
      <span style={S.kallaTag}>{franBoende ? "Från boende" : "Registrerad manuellt"}</span>
      <span>
        {franBoende
          ? kontakt || "kontaktuppgifter saknas"
          : `av ${order.createdBy || "okänd"}`}
      </span>
    </div>
  );
}

export function ArendeQueue({ type, title, newLabel, titleFieldLabel, titlePlaceholder, emptyText, state, scopedProps, billing, notify, oppnaId, onOppnad }) {
  const [showForm, setShowForm] = useState(false);
  const [openOrderId, setOpenOrderId] = useState(null);
  // Vilka orderkort som är utfällda i listan (kompakt vy, som Ärenden-fliken).
  const [expandedRows, setExpandedRows] = useState(() => new Set());
  const toggleRow = (id) =>
    setExpandedRows((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  // Hanterade ordrar är dolda som standard och fälls ut aktivt.
  const [showHandled, setShowHandled] = useState(false);
  const [printingBasis, setPrintingBasis] = useState(null);
  const [sortBy, setSortBy] = useState("datum-senaste");
  const [filterCategory, setFilterCategory] = useState("alla");
  const [filterProperty, setFilterProperty] = useState("alla");
  const [filterOpen, setFilterOpen] = useState(false);
  const filterActive = filterCategory !== "alla" || filterProperty !== "alla";

  // Öppna ordern som valdes i sökningen.
  useEffect(() => {
    if (!oppnaId) return;
    setPrintingBasis(null);
    setFilterCategory("alla");
    setFilterProperty("alla");
    setOpenOrderId(oppnaId);
    onOppnad();
  }, [oppnaId]);

  const ids = new Set(scopedProps.map((p) => p.id));
  const showPropertyTag = scopedProps.length > 1;
  const propName = (id) => state.properties.find((p) => p.id === id)?.name || "";
  const propAddress = (id) => state.properties.find((p) => p.id === id)?.address || "";
  const invoiceBasis = state.invoiceBasis || [];

  // Alla ordrar av den här typen — inget filtreras bort permanent, bara
  // grupperas. Det är själva poängen: inget ska försvinna ur loggen.
  const allOrdersForType = (state.billableOrders || []).filter((o) => ids.has(o.propertyId) && o.type === type);
  const filteredAll = filterOrders(allOrdersForType, { category: filterCategory }).filter(
    (o) => !ids.has(filterProperty) || o.propertyId === filterProperty
  );

  const pending = filteredAll.filter((o) => o.status !== "Klar" && !o.cancelled);
  const handled = filteredAll.filter((o) => o.status === "Klar" || o.cancelled);

  const addOrder = (payload) => {
    billing.addOrder(type, payload);
    setShowForm(false);
  };

  const openOrder = openOrderId ? filteredAll.find((o) => o.id === openOrderId) : null;

  if (printingBasis && invoiceBasis.some((b) => b.id === printingBasis.basis.id)) {
    return (
      <PrintableBasis
        basis={printingBasis.basis}
        order={printingBasis.order}
        propertyName={propName(printingBasis.order.propertyId)}
        propertyAddress={propAddress(printingBasis.order.propertyId)}
        entries={printingBasis.entries}
        onClose={() => setPrintingBasis(null)}
        mejlad={mejladText(invoiceBasis.find((b) => b.id === printingBasis.basis.id))}
        onSent={() => billing.loggaMejl(printingBasis.basis.id)}
        notify={notify}
      />
    );
  }

  if (openOrder) {
    const canStillEdit = !openOrder.cancelled && openOrder.status !== "Klar";
    return (
      <OrderDetail
        key={openOrder.id}
        order={openOrder}
        propertyName={propName(openOrder.propertyId)}
        entries={sorteraTidrader(billing.entriesFor(openOrder.id), true)}
        purchases={billing.purchasesFor(openOrder.id).slice().sort((a, b) => (a.date < b.date ? 1 : -1))}
        basisList={invoiceBasis.filter((b) => b.orderId === openOrder.id).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))}
        invoicedHours={billing.invoicedHours(openOrder.id)}
        unbilledHours={billing.unbilledHours(openOrder.id)}
        unbilledPurchaseCost={billing.unbilledPurchaseCost(openOrder.id)}
        knownSuppliers={billing.knownSuppliers()}
        markupPct={billing.markupPctFor(openOrder)}
        rate={billing.rateFor(openOrder)}
        bilRate={billing.billRateFor(openOrder)}
        bilRateVid={(datum) => billing.billRateFor(openOrder, datum || undefined)}
        timRader={billing.unbilledTimRader(openOrder)}
        bilRader={billing.unbilledBilRader(openOrder)}
        onUpdateBillCount={canStillEdit ? (count) => billing.updateBillCount(openOrder, count) : undefined}
        onBack={() => setOpenOrderId(null)}
        onAddEntry={(payload) => billing.addTimeEntry(openOrder, payload)}
        onUpdateEntry={billing.updateTimeEntry}
        onRemoveEntry={billing.removeTimeEntry}
        onAddPurchase={(payload) => billing.addPurchase(openOrder, payload)}
        onRemovePurchase={billing.removePurchase}
        allProperties={state.properties}
        onUpdateOrder={canStillEdit ? (uppgifter) => billing.updateOrder(openOrder, uppgifter) : undefined}
        attFakturera={billing.harAttFakturera(openOrder.id)}
        onComplete={
          canStillEdit
            ? () => {
                billing.setOrderStatus(openOrder, "Klar");
                setOpenOrderId(null);
              }
            : undefined
        }
        onCancel={
          canStillEdit
            ? (reason) => {
                billing.cancelOrder(openOrder, reason);
                setOpenOrderId(null);
              }
            : undefined
        }
        onReopen={
          !openOrder.cancelled && openOrder.status === "Klar"
            ? (reason) => billing.setOrderStatus(openOrder, "Pågår", reason)
            : undefined
        }
        onCreateBasis={(...args) => billing.createBasis(openOrder, ...args)}
        onPrintBasis={(basis) => setPrintingBasis({ basis, order: openOrder, entries: billing.entriesFor(openOrder.id).filter((e) => (basis.entryIds || []).includes(e.id)) })}
      />
    );
  }

  // Statuspiller för orderlistan — samma färglogik som Ärenden-flikens pill.
  const ORDER_STATUS_PILL = {
    "Pågår": { background: "#96600A", color: "#FFFFFF", borderColor: "#96600A" },
    "Klar": { background: "#2F6B47", color: "#FFFFFF", borderColor: "#2F6B47" },
    "Makulerad": { background: "#A62F1E", color: "#FFFFFF", borderColor: "#A62F1E" },
  };

  // Kompakt, utfällbart orderkort — samma stil som Ärenden-fliken.
  // Klick på raden fäller ut detaljer, åtgärder och loggade timmar.
  const orderRow = (o) => {
    const logged = billing.loggedHours(o.id);
    const bilar = billing.invoicedBil(o.id) + billing.unbilledBil(o.id);
    const fixed = (o.fixedPrices || []).reduce((s, f) => s + Number(f.price || 0), 0);
    const isOpen = expandedRows.has(o.id);
    const statusLabel = o.cancelled ? "Makulerad" : o.status === "Klar" ? "Klar" : "Pågår";
    const cardTint = o.cancelled
      ? { background: "#FEF6F5", borderColor: "#F0C7C4" }
      : o.status === "Klar"
      ? { background: "#F5FBF6", borderColor: "#C3E4C6" }
      : {};

    const meta = o.cancelled
      ? `Inkom ${fmtDate(o.reportedDate)} · makulerad ${fmtDate(o.cancelledAt)} av ${o.cancelledBy}`
      : o.status === "Klar"
      ? `Inkom ${fmtDate(o.reportedDate)} · klarmarkerad ${fmtDate(o.completedAt)}`
      : `Inkom ${fmtDate(o.reportedDate)}`;
    // Pågående ordrar visar alltid sin tid på raden, klarmarkerade bara om
    // ordern är delfakturerad och har timmar kvar.
    const visaTid =
      !o.cancelled &&
      logged > 0 &&
      (o.status !== "Klar" || (billing.unbilledHours(o.id) > 0 && harFaktureradTid(billing, o.id)));

    return (
      <div key={o.id} style={{ ...S.issueCard, ...cardTint }}>
        {/* Kompakt rad — klicka för att fälla ut detaljer och åtgärder. */}
        <div style={S.issueRow} onClick={() => toggleRow(o.id)}>
          <span style={{ ...S.issueChevron, transform: isOpen ? "rotate(90deg)" : "none" }}>▸</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={S.issueTitle}>
              <span style={S.orderNumberTag}>#{o.orderNumber}</span> {o.title}
              {showPropertyTag && <span style={S.propertyTag}>{propName(o.propertyId)}</span>}
            </div>
            <div style={S.issueMeta}>
              {meta}
              {visaTid && <> · <TidText billing={billing} orderId={o.id} /></>}
            </div>
          </div>
          <span style={{ ...S.statusPill, ...ORDER_STATUS_PILL[statusLabel], whiteSpace: "nowrap" }}>
            {statusLabel}
          </span>
        </div>

        {isOpen && (
          <div style={S.issueDetails}>
            {o.reporterAddress && (
              <div style={{ ...S.rowSub, marginTop: 0 }}>
                <strong style={{ color: "#1C1915" }}>Adress:</strong> {o.reporterAddress}
              </div>
            )}
            {o.description && <div style={{ ...S.rowSub, marginTop: 6 }}>{o.description}</div>}
            {type === "felanmalan" && <KallaRad order={o} />}
            {o.cancelled && (
              <div style={{ ...S.rowSub, marginTop: 6 }}>Orsak: {o.cancelledReason}</div>
            )}

            <div style={{ ...S.rowSub, marginTop: 8 }}>
              {fixed > 0 && `Fast pris ${fixed.toLocaleString("sv-SE")} kr exkl. moms · `}
              <TidText billing={billing} orderId={o.id} />
              {o.priceCategory ? ` · ${o.priceCategory} (${billing.rateFor(o)} kr/h)` : ""}
              {bilar > 0 && ` · Bil ${bilar} st`}
            </div>

            <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
              <button style={S.stampBtn} className="fk-btn" onClick={() => setOpenOrderId(o.id)}>
                {o.cancelled || o.status === "Klar" ? "Visa" : "Öppna"}
              </button>
              {!o.cancelled && o.status !== "Klar" && (
                <MarkeraKlar
                  attFakturera={billing.harAttFakturera(o.id)}
                  harUnderlag={(state.invoiceBasis || []).some((b) => b.orderId === o.id)}
                  onConfirm={() => billing.setOrderStatus(o, "Klar")}
                />
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ animation: "fk-rise .25s ease" }}>
      <div style={S.sectionHead}>
        <h2 style={S.h2}>{title}</h2>
        <button style={showForm ? S.secondaryBtn : S.addBtn} className="fk-btn" onClick={() => setShowForm((s) => !s)}>
          {showForm ? "Avbryt" : newLabel}
        </button>
      </div>

      {showForm && (
        <ArendeForm
          properties={scopedProps}
          nextOrderNumber={state.nextOrderNumber || 1}
          titleFieldLabel={titleFieldLabel}
          titlePlaceholder={titlePlaceholder}
          onSubmit={addOrder}
          showReporter={type === "felanmalan"}
        />
      )}

      {allOrdersForType.length > 0 && (
        <div style={S.filterPanel}>
          <button
            type="button"
            className="fk-btn"
            onClick={() => setFilterOpen((v) => !v)}
            style={S.filterToggle}
          >
            <span style={{ ...S.issueChevron, transform: filterOpen ? "rotate(90deg)" : "none" }}>▸</span>
            Sortering &amp; filter
            {filterActive && (
              <span style={S.filterToggleActive}>· aktivt filter</span>
            )}
          </button>

          {filterOpen && (
            <div style={{ marginTop: 12 }}>
              <SortFilterBar
                sortBy={sortBy}
                setSortBy={setSortBy}
                filterCategory={filterCategory}
                setFilterCategory={setFilterCategory}
                filterProperty={filterProperty}
                setFilterProperty={setFilterProperty}
                properties={scopedProps}
                bare
              />
            </div>
          )}
        </div>
      )}

      <h3 style={S.panelTitle}>{title} att hantera</h3>
      {pending.length === 0 ? (
        <EmptyNote text={allOrdersForType.length > 0 ? "Inget att hantera just nu." : emptyText} />
      ) : (
        <div style={S.checklistStack}>
          {sortOrders(pending, sortBy, (o) => ({
            date: o.reportedDate,
            hours: billing.loggedHours(o.id),
            amount: billing.loggedAmount(o) + (o.fixedPrices || []).reduce((s, f) => s + Number(f.price || 0), 0),
          })).map(orderRow)}
        </div>
      )}

      {handled.length > 0 && (
        <>
          <CollapsibleSectionTitle
            label={`Hanterade ${title}`}
            count={handled.length}
            open={showHandled}
            onToggle={() => setShowHandled((s) => !s)}
            marginTop={28}
          />
          {showHandled && (
            <div style={S.checklistStack}>
              {sortOrders(handled, sortBy, (o) => ({
                date: o.cancelled ? o.cancelledAt : o.completedAt,
                hours: billing.loggedHours(o.id),
                amount: billing.loggedAmount(o) + (o.fixedPrices || []).reduce((s, f) => s + Number(f.price || 0), 0),
              })).map(orderRow)}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ArendeForm({ properties, nextOrderNumber, titleFieldLabel, titlePlaceholder, onSubmit, showReporter }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priceCategory, setPriceCategory] = useState("FA");
  const [reportedDate, setReportedDate] = useState(todayISO());
  const [propertyId, setPropertyId] = useForening(properties);
  const [debiterBil, setDebiterBil] = useState(false);
  const [billCount, setBillCount] = useState(1);
  // Valfritt: anmälan kommer från en boende (t.ex. via telefon). Är rutan av
  // registreras felanmälan som "manuell" och märks med den inloggade som källa.
  const [franBoende, setFranBoende] = useState(false);
  const [reporterName, setReporterName] = useState("");
  const [reporterContact, setReporterContact] = useState("");
  const [reporterAddress, setReporterAddress] = useState("");

  const submit = (e) => {
    e.preventDefault();
    if (!title.trim() || !propertyId) return;
    const boende =
      showReporter && franBoende
        ? {
            reporterName: reporterName.trim(),
            reporterContact: reporterContact.trim(),
            reporterAddress: reporterAddress.trim(),
          }
        : {};
    onSubmit({
      title: title.trim(),
      description: description.trim(),
      propertyId,
      priceCategory,
      reportedDate,
      billCount: debiterBil ? Math.max(1, Number(billCount) || 1) : 0,
      ...boende,
    });
  };

  return (
    <form onSubmit={submit} style={S.formPanel}>
      <div style={S.orderNumberPreview}>
        <span style={S.orderNumberPreviewLabel}>Ordernummer</span>
        <span style={S.orderNumberPreviewValue}>#{nextOrderNumber}</span>
        <span style={S.rowSub}>tilldelas automatiskt när ärendet sparas</span>
      </div>

      <div style={S.formRow} className="fk-form-row">
        <label style={S.label}>
          {titleFieldLabel}
          <input className="fk-input" style={S.input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={titlePlaceholder} required />
        </label>
        <PropertyPicker properties={properties} value={propertyId} onChange={setPropertyId} />
      </div>
      <div style={S.formRow} className="fk-form-row">
        <label style={S.label}>
          Datum inkommen
          <input className="fk-input" style={S.input} type="date" value={reportedDate} onChange={(e) => setReportedDate(e.target.value)} required />
        </label>
        <label style={S.label}>
          Kategori
          <select className="fk-input" style={S.input} value={priceCategory} onChange={(e) => setPriceCategory(e.target.value)}>
            <option value="FA">FA</option>
            <option value="TEK">TEK</option>
          </select>
        </label>
      </div>
      <label style={S.label}>
        Beskrivning
        <textarea
          className="fk-input"
          style={{ ...S.input, height: 110, resize: "vertical" }}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Beskriv jobbet, valfritt men bra att fylla i medan du är på plats"
        />
      </label>

      {showReporter && (
        <div style={{ ...S.formPanel, background: "#F9F4EA", padding: 14, marginTop: 4, marginBottom: 4 }}>
          <label style={S.checkRow}>
            <input
              type="checkbox"
              checked={franBoende}
              onChange={(e) => setFranBoende(e.target.checked)}
              style={S.checkbox}
            />
            Anmält av en boende (t.ex. via telefon)
          </label>
          {franBoende ? (
            <>
              <div style={{ ...S.rowSub, marginTop: 8, marginBottom: 4 }}>
                Notera vem som anmält. Lämnar du fälten tomma registreras felanmälan ändå som "från boende".
              </div>
              <div style={S.formRow} className="fk-form-row">
                <label style={S.label}>
                  Namn
                  <input className="fk-input" style={S.input} value={reporterName} onChange={(e) => setReporterName(e.target.value)} placeholder="t.ex. Anna Andersson" />
                </label>
                <label style={S.label}>
                  Kontaktuppgifter
                  <input className="fk-input" style={S.input} value={reporterContact} onChange={(e) => setReporterContact(e.target.value)} placeholder="telefon eller e-post" />
                </label>
              </div>
              <label style={S.label}>
                Adress / lägenhet
                <input className="fk-input" style={S.input} value={reporterAddress} onChange={(e) => setReporterAddress(e.target.value)} placeholder="t.ex. Storgatan 1 B, lgh 1102" />
              </label>
            </>
          ) : (
            <div style={{ ...S.rowSub, marginTop: 6 }}>
              Lämnas rutan tom registreras felanmälan som "registrerad manuellt" med dig som källa.
            </div>
          )}
        </div>
      )}

      <div style={S.bilRow}>
        <label style={S.checkRow}>
          <input
            type="checkbox"
            checked={debiterBil}
            onChange={(e) => {
              setDebiterBil(e.target.checked);
              if (e.target.checked) setBillCount(1);
            }}
            style={S.checkbox}
          />
          Debitera bil
        </label>
        {debiterBil && (
          <div style={S.bilStepper}>
            <button
              type="button"
              onClick={() => setBillCount((c) => Math.max(1, c - 1))}
              style={S.bilStepBtn}
              aria-label="Färre bilar"
            >
              −
            </button>
            <span style={S.bilCount}>{billCount} {billCount === 1 ? "bil" : "bilar"}</span>
            <button
              type="button"
              onClick={() => setBillCount((c) => c + 1)}
              style={S.bilStepBtn}
              aria-label="Fler bilar"
            >
              +
            </button>
          </div>
        )}
      </div>

      <button type="submit" style={S.addBtn} className="fk-btn">Spara</button>
    </form>
  );
}
