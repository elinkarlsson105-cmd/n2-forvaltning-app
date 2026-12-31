import { useEffect, useState } from "react";
import { fmtDate } from "./datum.js";
import {
  sorteraTidrader,
  harFaktureradTid,
  avrundaTimmar,
  basisHoursAmount,
  basisLoggedAmount,
  basisBilAmount,
  basisPurchaseAmount,
  basisFixedAmount,
  basisTotal,
  mejladText,
} from "./underlag.js";
import { S } from "./utseende.js";
import { EmptyNote } from "./gemensamt.jsx";
import { sortOrders, filterOrders, SortFilterBar } from "./SortFilterBar.jsx";
import { OrderDetail } from "./OrderDetail.jsx";
import { TidText } from "./TidText.jsx";
import { PrintableBasis } from "./Underlag.jsx";

/* ------------------------------ debitering ------------------------------ */

export function Debitering({ state, scopedProps, billing, notify, oppnaId, onOppnad }) {
  const [openOrderId, setOpenOrderId] = useState(null);
  const [printingBasis, setPrintingBasis] = useState(null); // { basis, order }
  const [sortBy, setSortBy] = useState("datum-senaste");
  const [filterType, setFilterType] = useState("alla");
  const [filterCategory, setFilterCategory] = useState("alla");
  const [filterProperty, setFilterProperty] = useState("alla");
  const [nyckeltalOpen, setNyckeltalOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  // Vilka orderkort som är utfällda i listorna (kompakt vy, som Ärenden-fliken).
  const [expandedRows, setExpandedRows] = useState(() => new Set());
  const toggleRow = (id) =>
    setExpandedRows((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  // Öppna ordern som valdes i sökningen.
  useEffect(() => {
    if (!oppnaId) return;
    setPrintingBasis(null);
    setFilterType("alla");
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
  const propertyBasis = invoiceBasis.filter((b) => ids.has(b.propertyId));
  const hasBasis = (orderId) => invoiceBasis.some((b) => b.orderId === orderId);
  // Klara ordrar, och alla med underlag även om de har öppnats igen.
  const orders = (state.billableOrders || []).filter((o) => ids.has(o.propertyId) && (o.status === "Klar" || hasBasis(o.id)));

  const filteredOrders = filterOrders(orders, { type: filterType, category: filterCategory }).filter(
    (o) => !ids.has(filterProperty) || o.propertyId === filterProperty
  );
  const filteredOrderIds = new Set(filteredOrders.map((o) => o.id));
  const klara = filteredOrders.filter((o) => o.status === "Klar" && !o.cancelled);
  const toInvoice = klara.filter(
    (o) => billing.harAttFakturera(o.id)
  );
  const alreadyInvoiced = filteredOrders.filter((o) => hasBasis(o.id));

  const totalUnbilled = klara.reduce((s, o) => s + billing.unbilledHours(o.id), 0);
  const totalUnbilledAmount = klara.reduce(
    (s, o) => s + billing.unbilledHoursAmount(o),
    0
  );
  // Inköp som ännu inte tagits med i något underlag (exkl. påslag) — en egen
  // faktor i debiteringen vid sidan av timmarna.
  const totalUnbilledPurchase = klara.reduce((s, o) => s + billing.unbilledPurchaseCost(o.id), 0);

  const totalUnbilledBil = klara.reduce((s, o) => s + billing.unbilledBilAmount(o.id), 0);

  const totalUnbilledFixed = klara.reduce((s, o) => s + billing.unbilledFixedAmount(o.id), 0);

  const filteredBasis = propertyBasis.filter((b) => filteredOrderIds.has(b.orderId));
  const totalLogged = filteredBasis.reduce((s, b) => s + Number(b.loggedHours || 0), 0);
  const totalInvoiced = filteredBasis.reduce((s, b) => s + Number(b.adjustedHours || 0), 0);
  const writtenOff = Math.max(0, totalLogged - totalInvoiced);
  const debiteringsgrad = totalLogged > 0 ? Math.round((totalInvoiced / totalLogged) * 1000) / 10 : null;
  const filterActive = filterType !== "alla" || filterCategory !== "alla" || filterProperty !== "alla";

  const loggedAmountKr = filteredBasis.reduce((s, b) => s + basisLoggedAmount(b), 0);
  const invoicedAmountKr = filteredBasis.reduce((s, b) => s + basisHoursAmount(b), 0);
  const writtenOffAmountKr = Math.max(0, loggedAmountKr - invoicedAmountKr);
  const bilTotalKr = filteredBasis.reduce((s, b) => s + basisBilAmount(b), 0);
  // Fakturerade inköp inkl. påslag, summerat över underlagen i urvalet.
  const purchaseTotalKr = filteredBasis.reduce((s, b) => s + basisPurchaseAmount(b), 0);

  const fixedTotalKr = filteredBasis.reduce((s, b) => s + basisFixedAmount(b), 0);

  const orderInvoicedAmount = (orderId) =>
    invoiceBasis.filter((b) => b.orderId === orderId).reduce((s, b) => s + basisTotal(b), 0);
  const orderInvoicedHours = (orderId) =>
    invoiceBasis.filter((b) => b.orderId === orderId).reduce((s, b) => s + Number(b.adjustedHours || 0), 0);
  const orderInvoicedPurchase = (orderId) =>
    invoiceBasis.filter((b) => b.orderId === orderId).reduce((s, b) => s + basisPurchaseAmount(b), 0);

  const senasteUnderlag = (orderId) =>
    invoiceBasis.filter((b) => b.orderId === orderId).reduce((d, b) => (b.createdAt > d ? b.createdAt : d), "");

  const openOrder = openOrderId ? orders.find((o) => o.id === openOrderId) : null;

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
        onUpdateBillCount={(count) => billing.updateBillCount(openOrder, count)}
        allowInvoicing
        onBack={() => setOpenOrderId(null)}
        onAddEntry={(payload) => billing.addTimeEntry(openOrder, payload)}
        onUpdateEntry={billing.updateTimeEntry}
        onRemoveEntry={billing.removeTimeEntry}
        onAddPurchase={(payload) => billing.addPurchase(openOrder, payload)}
        onRemovePurchase={billing.removePurchase}
        onReopen={openOrder.status === "Klar" ? (reason) => billing.setOrderStatus(openOrder, "Pågår", reason) : undefined}
        attFakturera={billing.harAttFakturera(openOrder.id)}
        onComplete={openOrder.status !== "Klar" ? () => billing.setOrderStatus(openOrder, "Klar") : undefined}
        onCreateBasis={(...args) => billing.createBasis(openOrder, ...args)}
        onUndoBasis={billing.undoBasis}
        onPrintBasis={(basis) => setPrintingBasis({ basis, order: openOrder, entries: billing.entriesFor(openOrder.id).filter((e) => (basis.entryIds || []).includes(e.id)) })}
      />
    );
  }

  return (
    <div style={{ animation: "fk-rise .25s ease" }}>
      <div style={S.sectionHead}>
        <h2 style={S.h2}>Debitering</h2>
      </div>

      {orders.length > 0 && (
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
                filterType={filterType}
                setFilterType={setFilterType}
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

      <div style={S.panel}>
        <button
          type="button"
          className="fk-btn"
          onClick={() => setNyckeltalOpen((v) => !v)}
          style={{
            ...S.panelTitle,
            margin: 0,
            display: "flex",
            alignItems: "center",
            gap: 8,
            background: "transparent",
            border: "none",
            padding: 0,
            cursor: "pointer",
            width: "100%",
            textAlign: "left",
            fontSize: 23,
          }}
        >
          <span style={{ ...S.issueChevron, transform: nyckeltalOpen ? "rotate(90deg)" : "none" }}>▸</span>
          Nyckeltal
        </button>

        {nyckeltalOpen && (
          <div style={{ marginTop: 14 }}>
            {/* Grupp 1: översikt */}
            <div style={{ ...S.statGrid, marginBottom: 0 }}>
              <div style={S.statCard}>
                <div style={{ ...S.statValue, color: "#86641F" }}>{totalUnbilled}</div>
                <div style={S.statLabel}>Ofakturerade timmar</div>
              </div>
              <div style={S.statCard}>
                <div style={{ ...S.statValue, color: "#1C1915" }}>{totalUnbilledAmount.toLocaleString("sv-SE")} kr</div>
                <div style={S.statLabel}>Ofakturerat belopp (ca)</div>
              </div>
              <div style={S.statCard}>
                <div style={{ ...S.statValue, fontSize: 22, color: "#86641F" }}>{totalUnbilledPurchase.toLocaleString("sv-SE")} kr</div>
                <div style={S.statLabel}>Ofakturerade inköp (exkl. påslag)</div>
              </div>
              {totalUnbilledBil > 0 && (
                <div style={S.statCard}>
                  <div style={{ ...S.statValue, fontSize: 22, color: "#86641F" }}>{totalUnbilledBil.toLocaleString("sv-SE")} kr</div>
                  <div style={S.statLabel}>Ofakturerad bil</div>
                </div>
              )}
              {totalUnbilledFixed > 0 && (
                <div style={S.statCard}>
                  <div style={{ ...S.statValue, fontSize: 22, color: "#86641F" }}>{totalUnbilledFixed.toLocaleString("sv-SE")} kr</div>
                  <div style={S.statLabel}>Ofakturerade fasta priser</div>
                </div>
              )}
              <div style={S.statCard}>
                <div style={S.statValue}>{klara.length}</div>
                <div style={S.statLabel}>Klarmarkerade ärenden</div>
              </div>
            </div>

            <div style={S.kpiDivider} />

            {/* Grupp 2: debiteringsgrad */}
            <h4 style={{ ...S.panelTitle, fontSize: 19, margin: "0 0 12px" }}>
              Debiteringsgrad{filterActive ? " — filtrerat urval" : " — föreningen totalt"}
            </h4>
            <div style={S.kpiRow}>
              <div style={S.kpiBlock}>
                <div style={S.kpiValue}>{totalLogged}</div>
                <div style={S.kpiLabel}>Totalt registrerad tid (h)</div>
              </div>
              <div style={S.kpiBlock}>
                <div style={{ ...S.kpiValue, color: "#2F6B47" }}>{totalInvoiced}</div>
                <div style={S.kpiLabel}>Fakturerad tid (h)</div>
              </div>
              <div style={S.kpiBlock}>
                <div style={{ ...S.kpiValue, color: "#A62F1E" }}>{writtenOff}</div>
                <div style={S.kpiLabel}>Debiterad men ej fakturerad tid (h)</div>
              </div>
              <div style={S.kpiBlock}>
                <div style={{ ...S.kpiValue, color: "#86641F" }}>
                  {debiteringsgrad === null ? "–" : `${debiteringsgrad}%`}
                </div>
                <div style={S.kpiLabel}>Debiteringsgrad</div>
              </div>
            </div>

            <div style={S.kpiDivider} />

            <div style={S.kpiRow}>
              <div style={S.kpiBlock}>
                <div style={{ ...S.kpiValue, color: "#2F6B47" }}>{invoicedAmountKr.toLocaleString("sv-SE")} kr</div>
                <div style={S.kpiLabel}>Fakturerat belopp</div>
              </div>
              <div style={S.kpiBlock}>
                <div style={{ ...S.kpiValue, color: "#A62F1E" }}>{writtenOffAmountKr.toLocaleString("sv-SE")} kr</div>
                <div style={S.kpiLabel}>Debiterbart men ej fakturerat belopp</div>
              </div>
              <div style={S.kpiBlock}>
                <div style={{ ...S.kpiValue, color: "#1C1915" }}>{bilTotalKr.toLocaleString("sv-SE")} kr</div>
                <div style={S.kpiLabel}>Totalt för Bil</div>
              </div>
              <div style={S.kpiBlock}>
                <div style={{ ...S.kpiValue, color: "#2F6B47" }}>{purchaseTotalKr.toLocaleString("sv-SE")} kr</div>
                <div style={S.kpiLabel}>Fakturerade inköp (inkl. påslag)</div>
              </div>
              {fixedTotalKr > 0 && (
                <div style={S.kpiBlock}>
                  <div style={{ ...S.kpiValue, color: "#2F6B47" }}>{fixedTotalKr.toLocaleString("sv-SE")} kr</div>
                  <div style={S.kpiLabel}>Fakturerade fasta priser</div>
                </div>
              )}
            </div>

            {totalLogged === 0 && (
              <div style={{ ...S.rowSub, marginTop: 10 }}>
                Nyckeltalen fylls i allt eftersom faktureringsunderlag skapas nedan.
              </div>
            )}
          </div>
        )}
      </div>


      <h3 style={{ ...S.panelTitle, marginTop: 20 }}>Klarmarkerade ärenden att fakturera</h3>
      {toInvoice.length === 0 ? (
        <EmptyNote text={filterActive ? "Inga ärenden matchar filtret." : "Inga klarmarkerade ärenden, tidrader eller inköp väntar på fakturering just nu."} />
      ) : (
        <div style={S.checklistStack}>
          {sortOrders(toInvoice, sortBy, (o) => ({
            date: o.completedAt,
            hours: billing.loggedHours(o.id),
            amount: billing.unbilledHoursAmount(o) + billing.unbilledPurchaseCost(o.id) + billing.unbilledFixedAmount(o.id) + billing.unbilledBilAmount(o.id),
          })).map((o) => (
            <DebiteringOrderCard
              key={o.id}
              order={o}
              billing={billing}
              propertyName={showPropertyTag ? propName(o.propertyId) : null}
              isOpen={expandedRows.has(o.id)}
              onToggle={() => toggleRow(o.id)}
              onOpen={() => setOpenOrderId(o.id)}
            />
          ))}
        </div>
      )}

      <h3 style={{ ...S.panelTitle, marginTop: 28 }}>Fakturerade ärenden</h3>
      {alreadyInvoiced.length === 0 ? (
        <EmptyNote text={filterActive ? "Inga ärenden matchar filtret." : "Inga fakturerade ärenden ännu. Ärenden hamnar här så fort ett faktureringsunderlag skapats."} />
      ) : (
        <div style={S.checklistStack}>
          {sortOrders(alreadyInvoiced, sortBy, (o) => ({
            date: o.completedAt || senasteUnderlag(o.id),
            hours: orderInvoicedHours(o.id),
            amount: orderInvoicedAmount(o.id),
          })).map((o) => {
              const isOpen = expandedRows.has(o.id);
              const stillUnbilled = billing.harAttFakturera(o.id);
              return (
                <div key={o.id} style={{ ...S.issueCard, background: "#F5FBF6", borderColor: "#C3E4C6" }}>
                  {/* Kompakt rad — klicka för att fälla ut underlaget. */}
                  <div style={S.issueRow} onClick={() => toggleRow(o.id)}>
                    <span style={{ ...S.issueChevron, transform: isOpen ? "rotate(90deg)" : "none" }}>▸</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={S.issueTitle}>
                        <span style={S.orderNumberTag}>#{o.orderNumber}</span> {o.title}
                        <span style={S.typeTag}>{o.type === "felanmalan" ? "Felanmälan" : "Tilläggstjänst"}</span>
                        {showPropertyTag && <span style={S.propertyTag}>{propName(o.propertyId)}</span>}
                      </div>
                      <div style={S.issueMeta}>
                        Inkom {fmtDate(o.reportedDate)}
                        {o.completedAt ? ` · klarmarkerad ${fmtDate(o.completedAt)}` : ` · senaste underlag ${fmtDate(senasteUnderlag(o.id))}`}
                        {billing.unbilledHours(o.id) > 0 && harFaktureradTid(billing, o.id) && (
                          <> · <TidText billing={billing} orderId={o.id} /></>
                        )}
                      </div>
                    </div>
                    {o.cancelled || o.status !== "Klar" ? (
                      <span style={{ ...S.statusPill, background: o.cancelled ? "#A62F1E" : "#96600A", color: "#FFFFFF", borderColor: o.cancelled ? "#A62F1E" : "#96600A", whiteSpace: "nowrap" }}>
                        {o.cancelled ? "Makulerad" : "Återöppnad"}
                      </span>
                    ) : stillUnbilled ? (
                      <span style={{ ...S.statusPill, whiteSpace: "nowrap" }}>Delvis fakturerat</span>
                    ) : (
                      <span style={{ ...S.statusPill, background: "#2F6B47", color: "#FFFFFF", borderColor: "#2F6B47", whiteSpace: "nowrap" }}>
                        Fakturerat
                      </span>
                    )}
                  </div>

                  {isOpen && (
                    <div style={S.issueDetails}>
                      <div style={{ ...S.rowSub, marginTop: 0 }}>
                        {orderInvoicedHours(o.id)} h totalt fakturerat · {orderInvoicedAmount(o.id).toLocaleString("sv-SE")} kr
                        {billing.invoicedBil(o.id) > 0 && ` · Bil ${billing.invoicedBil(o.id)} st`}
                        {orderInvoicedPurchase(o.id) > 0 && ` · varav inköp ${orderInvoicedPurchase(o.id).toLocaleString("sv-SE")} kr`}
                        {billing.unbilledHours(o.id) > 0 && ` · ${avrundaTimmar(billing.unbilledHours(o.id))} h loggat`}
                        {billing.unbilledPurchaseCost(o.id) > 0 && ` · inköp kvar att fakturera`}
                        {billing.unbilledFixedAmount(o.id) > 0 && ` · fast pris kvar att fakturera`}
                        {billing.unbilledBil(o.id) > 0 && ` · bil kvar att fakturera`}
                      </div>
                      <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                        <button style={S.stampBtn} className="fk-btn" onClick={() => setOpenOrderId(o.id)}>
                          Visa underlag
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      )}
    </div>
  );
}

function DebiteringOrderCard({ order: o, billing, propertyName, isOpen, onToggle, onOpen }) {
  const unbilled = billing.unbilledHours(o.id);
  const unbilledPurchase = billing.unbilledPurchaseCost(o.id);
  const unbilledFixed = billing.unbilledFixedAmount(o.id);
  const unbilledAmount = billing.unbilledHoursAmount(o) + unbilledPurchase + unbilledFixed + billing.unbilledBilAmount(o.id);
  return (
    <div style={{ ...S.issueCard, background: "#FFFDF3", borderColor: "#F0E4A8" }}>
      {/* Kompakt rad — klicka för att fälla ut detaljer och åtgärd. */}
      <div style={S.issueRow} onClick={onToggle}>
        <span style={{ ...S.issueChevron, transform: isOpen ? "rotate(90deg)" : "none" }}>▸</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={S.issueTitle}>
            <span style={S.orderNumberTag}>#{o.orderNumber}</span> {o.title}
            <span style={S.typeTag}>{o.type === "felanmalan" ? "Felanmälan" : "Tilläggstjänst"}</span>
            {propertyName && <span style={S.propertyTag}>{propertyName}</span>}
          </div>
          <div style={S.issueMeta}>
            Inkom {fmtDate(o.reportedDate)} · klarmarkerad {fmtDate(o.completedAt)}
            {unbilled > 0 && harFaktureradTid(billing, o.id) && <> · <TidText billing={billing} orderId={o.id} /></>}
          </div>
        </div>
        <span style={{ ...S.statusPill, whiteSpace: "nowrap", fontWeight: 600 }}>
          {unbilledAmount.toLocaleString("sv-SE")} kr
        </span>
      </div>

      {isOpen && (
        <div style={S.issueDetails}>
          {o.description && <div style={{ ...S.rowSub, marginTop: 0 }}>{o.description}</div>}
          <div style={{ ...S.rowSub, marginTop: 8 }}>
            <TidText billing={billing} orderId={o.id} />
            {o.priceCategory ? ` · ${o.priceCategory} (${billing.rateFor(o)} kr/h)` : ""}
            {billing.unbilledBil(o.id) > 0 && ` · Bil ${billing.unbilledBil(o.id)} st`}
            {unbilledPurchase > 0 && ` · Inköp ${unbilledPurchase.toLocaleString("sv-SE")} kr att fakturera`}
            {unbilledFixed > 0 && ` · Fast pris ${unbilledFixed.toLocaleString("sv-SE")} kr att fakturera`}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            <button style={S.stampBtn} className="fk-btn" onClick={onOpen}>
              Hantera fakturering
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
