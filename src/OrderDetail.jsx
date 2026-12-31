import { useState } from "react";
import { fmtDate } from "./datum.js";
import {
  tidradDatum,
  avrundaTimmar,
  basisTimRader,
  basisBilRader,
  basisBilAmount,
  basisPurchaseAmount,
  basisFixedAmount,
  basisTotal,
  mejladText,
  ofaktureradOrderbil,
} from "./underlag.js";
import { S } from "./utseende.js";
import { OrderUppgifter } from "./OrderUppgifter.jsx";
import { MarkeraKlar } from "./MarkeraKlar.jsx";
import { EmptyNote, TaBortKnapp } from "./gemensamt.jsx";
import { KallaRad } from "./ArendeQueue.jsx";
import { TimeEntryForm } from "./TimeEntryForm.jsx";
import { PurchaseEntryForm } from "./PurchaseEntryForm.jsx";
import { BasisForm } from "./BasisForm.jsx";

export function OrderDetail({
  order,
  propertyName,
  entries,
  purchases = [],
  basisList,
  invoicedHours,
  unbilledHours,
  unbilledPurchaseCost = 0,
  knownSuppliers = [],
  markupPct = 10,
  rate,
  bilRate,
  bilRateVid,
  timRader,
  bilRader,
  allowInvoicing,
  onBack,
  arende,
  onOppnaArende,
  onAddEntry,
  onUpdateEntry,
  onRemoveEntry,
  onAddPurchase,
  onUpdatePurchase,
  onRemovePurchase,
  onUpdateOrder,
  allProperties = [],
  onComplete,
  attFakturera,
  onReopen,
  onCancel,
  onCreateBasis,
  onUndoBasis,
  onPrintBasis,
  onUpdateBillCount,
}) {
  const [showEntryForm, setShowEntryForm] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState(null);
  const [showPurchaseForm, setShowPurchaseForm] = useState(false);
  const [editingPurchaseId, setEditingPurchaseId] = useState(null);
  // Inköpsavsnittet är dolt tills man bockar i det — men fälls ut automatiskt
  // om ärendet redan har inköp registrerade.
  const [showPurchaseSection, setShowPurchaseSection] = useState(purchases.length > 0);
  const [showBasisForm, setShowBasisForm] = useState(false);
  const [confirmingReopen, setConfirmingReopen] = useState(false);
  const [reopenReason, setReopenReason] = useState("");
  const [andrarUppgifter, setAndrarUppgifter] = useState(false);
  const [showCancelPanel, setShowCancelPanel] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  // Bilar i sparade underlag är låsta. Nya bilar, t.ex. vid återbesök, räknas för sig.
  const fakturerade = basisList.filter((b) => Number(b.billCount || 0) > 0);
  const nyaBilar = ofaktureradOrderbil(order);
  const bilarAttFakturera = nyaBilar + entries.filter((e) => !e.invoicedInBasisId).reduce((s, e) => s + Number(e.bil || 0), 0);
  const readOnly = order.cancelled;
  // Tidredovisningen får bara redigeras när ärendet fortfarande är "Pågår" —
  // aldrig när det är klarmarkerat (oavsett varifrån man tittar på det).
  // Vill man ändra tid på ett klarmarkerat ärende måste man återöppna det först.
  const canEditTime = !readOnly && order.status !== "Klar";
  // Inköp följer samma regel som tidrader.
  const canEditPurchases = canEditTime;
  const unbilledPurchases = purchases.filter((p) => !p.invoicedInBasisId);
  const fixedPrices = order.fixedPrices || [];
  const unbilledFixed = fixedPrices.filter((f) => !f.invoicedInBasisId).reduce((s, f) => s + Number(f.price || 0), 0);
  const hasExistingBasis = basisList.length > 0;

  const confirmCancel = () => {
    if (!cancelReason.trim()) return;
    onCancel(cancelReason);
  };

  const confirmReopen = () => {
    if (!reopenReason.trim()) return;
    setConfirmingReopen(false);
    onReopen(reopenReason);
    setReopenReason("");
  };

  return (
    <div style={{ animation: "fk-rise .25s ease" }}>
      <button onClick={onBack} style={S.linkBtn}>‹ Tillbaka</button>

      <div style={{ ...S.sectionHead, marginTop: 8 }}>
        <div>
          <h2 style={{ ...S.h2, fontFamily: "'Inter', sans-serif", fontStyle: "normal", fontSize: 23, lineHeight: 1.3 }}>
            <span style={S.orderNumberTag}>#{order.orderNumber}</span> {order.title}
            <span style={S.typeTag}>{order.type === "felanmalan" ? "Felanmälan" : "Tilläggstjänst"}</span>
            {readOnly && <span style={{ ...S.typeTag, color: "#A62F1E", background: "#FDEDEC", borderColor: "#F0B8B8" }}>Makulerad</span>}
          </h2>
          <div style={S.taskCardProp}>
            {propertyName}{order.priceCategory ? ` · ${order.priceCategory} (${rate} kr/h)` : ""} · Inkom {fmtDate(order.reportedDate)}
          </div>
          {order.reporterAddress && (
            <div style={{ ...S.rowSub, marginTop: 4 }}>
              <strong style={{ color: "#1C1915" }}>Adress:</strong> {order.reporterAddress}
            </div>
          )}
          {order.description && <div style={{ ...S.rowSub, marginTop: 4 }}>{order.description}</div>}
          {order.type === "felanmalan" && <KallaRad order={order} />}
          {arende && (
            <div style={{ ...S.rowSub, marginTop: 6 }}>
              Skapad från ärendet{" "}
              <button type="button" style={{ ...S.linkBtn, fontSize: 13, textDecoration: "underline" }} onClick={() => onOppnaArende(arende)}>{arende.title}</button>
            </div>
          )}
          {onUpdateOrder && !andrarUppgifter && (
            <button type="button" style={{ ...S.linkBtn, marginTop: 6 }} onClick={() => setAndrarUppgifter(true)}>Ändra uppgifter</button>
          )}
        </div>
        {!readOnly && onComplete && (
          <MarkeraKlar attFakturera={attFakturera} harUnderlag={hasExistingBasis} onConfirm={onComplete} />
        )}
        {!readOnly && onReopen && !confirmingReopen && (
          <button style={S.secondaryBtn} className="fk-btn" onClick={() => setConfirmingReopen(true)}>
            Återöppna ärendet
          </button>
        )}
      </div>

      {onUpdateOrder && andrarUppgifter && (
        <OrderUppgifter
          order={order}
          properties={allProperties}
          harUnderlag={hasExistingBasis}
          onSubmit={(uppgifter) => {
            onUpdateOrder(uppgifter);
            setAndrarUppgifter(false);
          }}
          onCancel={() => setAndrarUppgifter(false)}
        />
      )}

      {readOnly && (
        <div style={{ ...S.checklistCardCancelled, marginBottom: 18 }}>
          <div style={S.rowTitle}>Makulerad {fmtDate(order.cancelledAt)} av {order.cancelledBy}</div>
          <div style={{ ...S.rowSub, marginTop: 4 }}>Orsak: {order.cancelledReason}</div>
        </div>
      )}

      {confirmingReopen && (
        <div style={{ ...S.checklistCardPending, marginBottom: 18 }}>
          <div style={S.rowTitle}>Återöppna ärendet</div>
          {hasExistingBasis && (
            <div style={{ ...S.rowSub, marginTop: 6 }}>
              Ärendet är redan delvis fakturerat. Det som fakturerats påverkas inte och förblir låst.
              Ny tid du loggar efter återöppning går att fakturera separat senare, som ett eget underlag.
            </div>
          )}
          <div style={{ ...S.rowSub, marginTop: 8, marginBottom: 4 }}>
            Ange varför ärendet återöppnas — det sparas i ärendets logg tillsammans med vem och när.
          </div>
          <input
            className="fk-input"
            style={S.input}
            value={reopenReason}
            onChange={(e) => setReopenReason(e.target.value)}
            placeholder="t.ex. Kompletterande arbete efter återbesök"
            autoFocus
          />
          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            <button
              style={{ ...S.secondaryBtn, opacity: reopenReason.trim() ? 1 : 0.5 }}
              className="fk-btn"
              disabled={!reopenReason.trim()}
              onClick={confirmReopen}
            >
              Bekräfta återöppning
            </button>
            <button style={S.linkBtn} onClick={() => { setConfirmingReopen(false); setReopenReason(""); }}>
              Avbryt
            </button>
          </div>
        </div>
      )}

      {(order.logg || []).length > 0 && (
        <div style={{ ...S.rowSub, marginBottom: 14, fontSize: 12 }}>
          <div style={{ fontWeight: 600, marginBottom: 2 }}>Logg</div>
          {(order.logg || []).map((l, i) => (
            <div key={i} style={{ marginBottom: 2 }}>
              {l.handelse} {fmtDate(l.datum)} av {l.av}
              {l.kommentar ? <span style={{ color: "#96600A" }}> — {l.kommentar}</span> : null}
            </div>
          ))}
        </div>
      )}

      {allowInvoicing && !readOnly && order.status !== "Klar" && (
        <div style={{ ...S.rowSub, marginBottom: 14 }}>
          Ärendet är återöppnat. Markera det klar när du vill skapa ett nytt underlag.
        </div>
      )}

      {!allowInvoicing && !readOnly && order.status !== "Klar" && (
        <div style={{ ...S.rowSub, marginBottom: 14 }}>
          Tidredovisningen redigeras här. När ärendet är klarmarkerat och flyttat till Debitering
          går det inte längre att lägga till, ändra eller ta bort tid där — då återöppnas ärendet istället.
        </div>
      )}

      <div style={S.statGrid}>
        <div style={S.statCard}>
          <div style={S.statValue}>{avrundaTimmar(invoicedHours)}</div>
          <div style={S.statLabel}>Totalt fakturerat (h)</div>
        </div>
        <div style={S.statCard}>
          <div style={{ ...S.statValue, color: "#86641F" }}>{avrundaTimmar(unbilledHours)}</div>
          <div style={S.statLabel}>Loggat (h)</div>
        </div>
        {purchases.length > 0 && (
          <div style={S.statCard}>
            <div style={{ ...S.statValue, fontSize: 20, color: "#86641F" }}>
              {Number(unbilledPurchaseCost).toLocaleString("sv-SE")} kr
            </div>
            <div style={S.statLabel}>Inköp att fakturera (exkl. påslag)</div>
          </div>
        )}
        {fixedPrices.length > 0 && (
          <div style={S.statCard}>
            <div style={{ ...S.statValue, fontSize: 20, color: "#86641F" }}>{unbilledFixed.toLocaleString("sv-SE")} kr</div>
            <div style={S.statLabel}>Fast pris att fakturera (exkl. moms)</div>
          </div>
        )}
      </div>

      {fixedPrices.length > 0 && (
        <div style={{ ...S.panel, marginBottom: 18 }}>
          <h3 style={S.panelTitle}>Fast pris</h3>
          {fixedPrices.map((f) => (
            <div key={f.id} style={S.rowSub}>
              {f.text || order.title} · <strong style={{ color: "#1C1915" }}>{Number(f.price || 0).toLocaleString("sv-SE")} kr</strong> exkl. moms
              {f.invoicedInBasisId ? " · med i ett underlag" : ""}
            </div>
          ))}
        </div>
      )}

      {onUpdateBillCount && (
        <div style={{ ...S.panel, marginBottom: 18 }}>
          <h3 style={S.panelTitle}>Bil</h3>
          {!readOnly && order.status !== "Klar" && (
            <div style={{ ...S.rowSub, marginBottom: 8 }}>Hör bilen till ett visst besök lägger du den på tidraden. Annars lägger du den här som generell bil.</div>
          )}
          {fakturerade.map((b) => (
            <div key={b.id} style={{ ...S.rowSub, marginBottom: 8 }}>
              Bil {b.billCount} st redan med i underlaget från {fmtDate(b.createdAt)} ({basisBilRader(b).map((r) => r.rate).join(" och ")} kr/st), låst.
            </div>
          ))}
          {readOnly ? (
            (nyaBilar > 0 || fakturerade.length === 0) && (
              <div style={S.rowSub}>{nyaBilar > 0 ? `Bil ${nyaBilar} st markerat` : "Ingen bil debiterad"}</div>
            )
          ) : fakturerade.length > 0 && nyaBilar === 0 && order.status === "Klar" ? (
            <div style={S.rowSub}>Återöppna ärendet för att lägga till en ny bil.</div>
          ) : (
            <div style={S.bilRow}>
              <label style={S.checkRow}>
                <input
                  type="checkbox"
                  checked={nyaBilar > 0}
                  onChange={(e) => onUpdateBillCount(e.target.checked ? 1 : 0)}
                  style={S.checkbox}
                />
                Debitera generell bil ({bilRate} kr/st)
              </label>
              {nyaBilar > 0 && (
                <div style={S.bilStepper}>
                  <button
                    type="button"
                    onClick={() => onUpdateBillCount(Math.max(1, nyaBilar - 1))}
                    style={S.bilStepBtn}
                    aria-label="Färre bilar"
                  >
                    −
                  </button>
                  <span style={S.bilCount}>{nyaBilar} {nyaBilar === 1 ? "bil" : "bilar"}</span>
                  <button
                    type="button"
                    onClick={() => onUpdateBillCount(nyaBilar + 1)}
                    style={S.bilStepBtn}
                    aria-label="Fler bilar"
                  >
                    +
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div style={S.sectionHead}>
        <h3 style={S.panelTitle}>Tidrader</h3>
        {canEditTime && (
          <button style={showEntryForm ? S.secondaryBtnSmall : S.primaryBtnSmall} className="fk-btn" onClick={() => setShowEntryForm((s) => !s)}>
            {showEntryForm ? "Avbryt" : "+ Lägg till tid"}
          </button>
        )}
      </div>

      {showEntryForm && canEditTime && (
        <TimeEntryForm
          bilRateVid={bilRateVid}
          bilPaOrder={nyaBilar}
          onSubmit={(payload) => {
            onAddEntry(payload);
            setShowEntryForm(false);
          }}
        />
      )}

      {entries.length === 0 ? (
        <EmptyNote text="Ingen tid registrerad ännu på det här ärendet." />
      ) : (
        <div style={S.checklistStack}>
          {entries.map((e) => canEditTime && !e.invoicedInBasisId && editingEntryId === e.id ? (
            <TimeEntryForm
              key={e.id}
              initial={e}
              bilRateVid={bilRateVid}
              bilPaOrder={nyaBilar}
              onSubmit={(payload) => {
                onUpdateEntry(e.id, payload);
                setEditingEntryId(null);
              }}
              onCancel={() => setEditingEntryId(null)}
            />
          ) : (
            <div key={e.id} style={S.entryRow}>
              <div>
                <div style={S.rowTitle}>
                  {tidradDatum(e)} · {e.hours} h{Number(e.bil || 0) > 0 && ` · Bil ${e.bil} st`}
                  {e.invoicedInBasisId && <span style={S.invoicedTag}>fakturerad</span>}
                </div>
                {e.note && <div style={S.rowSub}>{e.note}</div>}
                <div style={S.rowSub}>{e.registeredBy}</div>
              </div>
              {canEditTime && !e.invoicedInBasisId && (
                <div style={{ display: "flex", alignItems: "center", gap: 14, flexShrink: 0, marginLeft: 12 }}>
                  <button style={S.secondaryBtnSmall} className="fk-btn" onClick={() => setEditingEntryId(e.id)}>Ändra</button>
                  <TaBortKnapp label="Ta bort tidrad" onConfirm={() => onRemoveEntry(e.id)} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ------- Inköp (separat del, egen till/från-brytare) ------- */}
      {/* Till/från-brytaren visas bara när man faktiskt kan lägga till inköp.
          Finns det redan inköp visas avsnittet ändå (även på klarmarkerade
          ärenden), precis som tidraderna. */}
      {onAddPurchase && canEditPurchases && (
        <div style={{ ...S.panel, marginTop: 20 }}>
          <label style={{ ...S.checkRow, fontWeight: 600 }}>
            <input
              type="checkbox"
              style={S.checkbox}
              checked={showPurchaseSection}
              onChange={(e) => setShowPurchaseSection(e.target.checked)}
              disabled={purchases.length > 0}
            />
            Registrera inköp på det här ärendet
          </label>
          <div style={{ ...S.rowSub, marginTop: 4 }}>
            Inköp hålls separat från tiden. De faktureras med föreningens materialpåslag
            ({markupPct} %), som går att bocka ur per rad när underlaget skapas.
          </div>
        </div>
      )}

      {onAddPurchase && (showPurchaseSection || purchases.length > 0) && (
        <>
          <div style={S.sectionHead}>
            <h3 style={S.panelTitle}>Inköp</h3>
            {canEditPurchases && (
              <button
                style={showPurchaseForm ? S.secondaryBtnSmall : S.primaryBtnSmall}
                className="fk-btn"
                onClick={() => setShowPurchaseForm((s) => !s)}
              >
                {showPurchaseForm ? "Avbryt" : "+ Lägg till inköp"}
              </button>
            )}
          </div>

          {showPurchaseForm && canEditPurchases && (
            <PurchaseEntryForm
              knownSuppliers={knownSuppliers}
              markupPct={markupPct}
              onSubmit={(payload) => {
                onAddPurchase(payload);
                setShowPurchaseForm(false);
              }}
            />
          )}

          {purchases.length === 0 ? (
            <EmptyNote text="Inga inköp registrerade ännu på det här ärendet." />
          ) : (
            <div style={S.checklistStack}>
              {purchases.map((p) => canEditPurchases && !p.invoicedInBasisId && editingPurchaseId === p.id ? (
                <PurchaseEntryForm
                  key={p.id}
                  initial={p}
                  knownSuppliers={knownSuppliers}
                  markupPct={markupPct}
                  onSubmit={(payload) => {
                    onUpdatePurchase(p.id, payload);
                    setEditingPurchaseId(null);
                  }}
                  onCancel={() => setEditingPurchaseId(null)}
                />
              ) : (
                <div key={p.id} style={S.entryRow}>
                  <div>
                    <div style={S.rowTitle}>
                      {p.article || "Inköp"} · {Number(p.price || 0).toLocaleString("sv-SE")} kr
                      {p.invoicedInBasisId && <span style={S.invoicedTag}>fakturerad</span>}
                    </div>
                    {p.supplier && <div style={S.rowSub}>Leverantör: {p.supplier}</div>}
                    {p.note && <div style={S.rowSub}>{p.note}</div>}
                    <div style={S.rowSub}>{fmtDate(p.date)} · {p.registeredBy}</div>
                  </div>
                  {canEditPurchases && !p.invoicedInBasisId && (
                    <div style={{ display: "flex", alignItems: "center", gap: 14, flexShrink: 0, marginLeft: 12 }}>
                      <button style={S.secondaryBtnSmall} className="fk-btn" onClick={() => setEditingPurchaseId(p.id)}>Ändra</button>
                      <TaBortKnapp label="Ta bort inköp" onConfirm={() => onRemovePurchase(p.id)} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {allowInvoicing && (
        <div style={{ ...S.sectionHead, marginTop: 24 }}>
          <h3 style={S.panelTitle}>Faktureringsunderlag</h3>
          {order.status === "Klar" && (unbilledHours > 0 || unbilledPurchases.length > 0 || unbilledFixed > 0 || bilarAttFakturera > 0) && (
            <button style={showBasisForm ? S.secondaryBtnSmall : S.primaryBtnSmall} className="fk-btn" onClick={() => setShowBasisForm((s) => !s)}>
              {showBasisForm ? "Avbryt" : "Skapa underlag"}
            </button>
          )}
        </div>
      )}

      {allowInvoicing && order.status === "Klar" && showBasisForm && (
        <BasisForm
          // Ändras tid, pris eller inköp medan formuläret är öppet börjar det om med det nya.
          key={JSON.stringify([timRader, bilRader, unbilledPurchases, unbilledFixed, markupPct])}
          suggestedHours={unbilledHours}
          timRader={timRader}
          bilRader={bilRader}
          purchases={unbilledPurchases}
          fixedAmount={unbilledFixed}
          markupPct={markupPct}
          onSubmit={(...args) => {
            onCreateBasis(...args);
            setShowBasisForm(false);
          }}
        />
      )}

      {allowInvoicing && basisList.length === 0 && (
        <div style={S.checklistCardPending}>
          <div style={S.rowSub}>Inget faktureringsunderlag skapat ännu.</div>
        </div>
      )}

      {!allowInvoicing && hasExistingBasis && (
        <h3 style={{ ...S.panelTitle, marginTop: 24 }}>Faktureringshistorik</h3>
      )}

      {hasExistingBasis && (
        <div style={S.checklistStack}>
          {basisList.map((b) => (
            <div key={b.id} style={S.checklistCardInvoiced}>
              <div style={S.checklistHead}>
                <div>
                  <div style={S.taskCardTitle}>Underlag {fmtDate(b.createdAt)}</div>
                  <div style={S.rowSub}>
                    Registrerat {b.loggedHours} h · av {b.createdBy}
                    {basisBilRader(b).map((r) => ` · Bil ${r.antal} st à ${r.rate} kr`)}
                    {(b.purchases || []).length > 0 &&
                      ` · ${b.purchases.length} inköp (${basisPurchaseAmount(b).toLocaleString("sv-SE")} kr)`}
                    {basisFixedAmount(b) > 0 && ` · Fast pris ${basisFixedAmount(b).toLocaleString("sv-SE")} kr`}
                  </div>
                  {b.note && <div style={{ ...S.rowSub, marginTop: 4 }}>{b.note}</div>}
                  {mejladText(b) && <div style={{ ...S.rowSub, marginTop: 4, color: "#2F6B47" }}>{mejladText(b)}</div>}
                </div>
              </div>
              <div style={S.issueFooter}>
                  <span style={S.rowSub}>
                    {basisTimRader(b).map((r) => `${r.hours} h × ${r.rate} kr/h`).join(" + ")}
                    {b.billCount > 0 && ` + ${basisBilAmount(b).toLocaleString("sv-SE")} kr bil`}
                    {(b.purchases || []).length > 0 && ` + ${basisPurchaseAmount(b).toLocaleString("sv-SE")} kr inköp`}
                    {basisFixedAmount(b) > 0 && ` + ${basisFixedAmount(b).toLocaleString("sv-SE")} kr fast pris`}
                    {" · totalt "}{basisTotal(b).toLocaleString("sv-SE")} kr exkl. moms
                  </span>
                <button style={S.stampBtn} className="fk-btn" onClick={() => onPrintBasis(b)}>
                  Öppna underlag
                </button>
              </div>
              {allowInvoicing && onUndoBasis && <AngraUnderlag onConfirm={(orsak) => onUndoBasis(b, orsak)} />}
            </div>
          ))}
        </div>
      )}

      {onCancel && hasExistingBasis && (
        <div style={{ ...S.dangerZone, ...S.rowSub }}>
          Ärendet har ett faktureringsunderlag och kan inte makuleras. Ångra underlaget under Debitering först,
          eller markera ärendet klar.
        </div>
      )}

      {onCancel && !hasExistingBasis && (
        <div style={S.dangerZone}>
          {showCancelPanel ? (
            <div style={S.cancelPanel}>
              <label style={S.label}>
                Orsak till makulering
                <textarea
                  className="fk-input"
                  style={{ ...S.input, height: 70, resize: "vertical" }}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Beskriv varför ärendet makuleras…"
                  autoFocus
                />
              </label>
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <button
                  style={{ ...S.primaryBtnSmall, background: "#A62F1E" }}
                  className="fk-btn"
                  disabled={!cancelReason.trim()}
                  onClick={confirmCancel}
                >
                  Bekräfta makulering
                </button>
                <button style={S.secondaryBtn} className="fk-btn" onClick={() => setShowCancelPanel(false)}>
                  Avbryt
                </button>
              </div>
            </div>
          ) : (
            <button style={S.linkDangerBtn} onClick={() => setShowCancelPanel(true)}>
              Makulera ärendet…
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// Ett sparat underlag går inte att ändra, bara att ångra i sin helhet.
function AngraUnderlag({ onConfirm }) {
  const [open, setOpen] = useState(false);
  const [orsak, setOrsak] = useState("");
  if (!open) return <button type="button" style={S.linkDangerBtn} onClick={() => setOpen(true)}>Ångra underlag…</button>;
  return (
    <form
      style={{ ...S.cancelPanel, marginTop: 10 }}
      onSubmit={(e) => {
        e.preventDefault();
        if (orsak.trim()) onConfirm(orsak);
      }}
    >
      <div style={{ ...S.rowSub, marginTop: 0, marginBottom: 8 }}>
        Tid, bil, inköp och fast pris i underlaget blir ofakturerade igen. Är fakturan redan skickad behöver den krediteras för sig.
      </div>
      <label style={S.label}>
        Varför ångras underlaget?
        <input className="fk-input" style={S.input} value={orsak} onChange={(e) => setOrsak(e.target.value)} placeholder="t.ex. Fel antal timmar" autoFocus />
      </label>
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <button type="submit" style={{ ...S.primaryBtnSmall, background: "#A62F1E", color: "#FFFFFF", opacity: orsak.trim() ? 1 : 0.5 }} className="fk-btn" disabled={!orsak.trim()}>Ångra underlaget</button>
        <button type="button" style={S.secondaryBtnSmall} className="fk-btn" onClick={() => { setOpen(false); setOrsak(""); }}>Avbryt</button>
      </div>
    </form>
  );
}
