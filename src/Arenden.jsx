import { useEffect, useState } from "react";
import { STATUSES, STATUS_COLORS } from "./konstanter.js";
import { todayISO, fmtDate } from "./datum.js";
import { uid } from "./hjalp.js";
import { orderAvArende } from "./koppling.js";
import { S } from "./utseende.js";
import { EmptyNote, PropertyPicker, useForening, CollapsibleSectionTitle } from "./gemensamt.jsx";

export function Arenden({ state, setState, scopedProps, actor, notify, oppnaId, onOppnad, onOppnaOrder }) {
  const [showForm, setShowForm] = useState(false);
  // Vilket ärende som just nu klarmarkeras (då krävs en lösningskommentar).
  const [resolveTarget, setResolveTarget] = useState(null);
  const [resolveComment, setResolveComment] = useState("");
  // Vilket ärende som just nu återöppnas (då krävs en orsak som loggas, samma
  // logik som vid återöppning av period/order). reopenStatus minns vilken status
  // ärendet ska tillbaka till (Öppen eller Pågår).
  const [reopenTarget, setReopenTarget] = useState(null);
  const [reopenStatus, setReopenStatus] = useState(null);
  const [reopenReason, setReopenReason] = useState("");
  // Vilket ärende som just nu görs om till en felanmälan (skapar order + klarmarkerar).
  const [felanmalanTarget, setFelanmalanTarget] = useState(null);
  const [felanmalanNote, setFelanmalanNote] = useState("");
  const [felanmalanCategory, setFelanmalanCategory] = useState("FA");
  const [felanmalanBil, setFelanmalanBil] = useState(false);
  const [felanmalanBilCount, setFelanmalanBilCount] = useState(1);
  // Vilka ärenden som är utfällda (visar beskrivning, logg m.m.). Radvyn är
  // kompakt som standard och detaljerna fälls ut vid behov.
  const [expanded, setExpanded] = useState(() => new Set());
  const toggleExpand = (id) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  // Hanterade ärenden är dolda som standard och fälls ut aktivt.
  const [showDoneIssues, setShowDoneIssues] = useState(false);

  // Fäll ut ärendet som valdes i sökningen och rulla fram till det.
  useEffect(() => {
    if (!oppnaId) return;
    setExpanded((prev) => new Set(prev).add(oppnaId));
    if (state.issues.find((i) => i.id === oppnaId)?.status === "Klar") setShowDoneIssues(true);
    onOppnad();
    requestAnimationFrame(() => document.getElementById(`arende-${oppnaId}`)?.scrollIntoView({ block: "center" }));
  }, [oppnaId]);

  const ids = new Set(scopedProps.map((p) => p.id));
  const showPropertyTag = scopedProps.length > 1;
  const propName = (id) => state.properties.find((p) => p.id === id)?.name || "";

  const issues = state.issues
    .filter((i) => ids.has(i.propertyId))
    .sort((a, b) => (a.reportedAt < b.reportedAt ? 1 : -1));

  const activeIssues = issues.filter((i) => i.status !== "Klar");
  const doneIssues = issues.filter((i) => i.status === "Klar");

  const addIssue = (payload) => {
    const now = todayISO();
    const issue = {
      id: uid(),
      ...payload,
      status: "Öppen",
      reportedBy: actor || "Okänd",
      reportedAt: now,
      logg: [{ datum: now, av: actor || "Okänd", handelse: "Registrerad" }],
    };
    setState({ ...state, issues: [...state.issues, issue] });
    setShowForm(false);
    notify("Ärende registrerat");
  };

  // Statusbyte. Att sätta ett ärende till "Klar" kräver en lösningskommentar och
  // går via klarmarkeringsrutan. Att återöppna ett klart ärende kräver en orsak
  // och går via återöppningsrutan. Övriga byten (Öppen ↔ Pågår) sker direkt.
  const setStatus = (issue, status) => {
    if (status === issue.status) return;
    if (status === "Klar") {
      setResolveTarget(issue.id);
      setResolveComment("");
      setReopenTarget(null);
      setFelanmalanTarget(null);
      setExpanded((prev) => new Set(prev).add(issue.id));
      return;
    }
    if (issue.status === "Klar") {
      // Återöppning — kräver en orsak innan den genomförs.
      setReopenTarget(issue.id);
      setReopenStatus(status);
      setReopenReason("");
      setResolveTarget(null);
      setFelanmalanTarget(null);
      setExpanded((prev) => new Set(prev).add(issue.id));
      return;
    }
    const now = todayISO();
    const entry = { datum: now, av: actor || "Okänd", handelse: `Status ändrad till ${status}` };
    setState({
      ...state,
      issues: state.issues.map((i) =>
        i.id === issue.id ? { ...i, status, resolvedAt: null, logg: [...(i.logg || []), entry] } : i
      ),
    });
    notify(`${issue.title} → ${status}`);
  };

  // Genomför återöppningen när en orsak fyllts i. Orsaken sparas i loggen
  // tillsammans med vem och när, precis som vid återöppning av period/order.
  const confirmReopen = (issue) => {
    const reason = reopenReason.trim();
    if (!reason) return;
    const now = todayISO();
    const status = reopenStatus || "Öppen";
    const entry = { datum: now, av: actor || "Okänd", handelse: "Återöppnad", kommentar: reason };
    setState({
      ...state,
      issues: state.issues.map((i) =>
        i.id === issue.id ? { ...i, status, resolvedAt: null, logg: [...(i.logg || []), entry] } : i
      ),
    });
    setReopenTarget(null);
    setReopenStatus(null);
    setReopenReason("");
    notify(`${issue.title} återöppnad — loggat`);
  };

  const confirmResolve = (issue) => {
    const comment = resolveComment.trim();
    if (!comment) return;
    const now = todayISO();
    const entry = { datum: now, av: actor || "Okänd", handelse: "Klarmarkerad", kommentar: comment };
    setState({
      ...state,
      issues: state.issues.map((i) =>
        i.id === issue.id ? { ...i, status: "Klar", resolvedAt: now, logg: [...(i.logg || []), entry] } : i
      ),
    });
    setResolveTarget(null);
    setResolveComment("");
    notify(`${issue.title} klarmarkerad`);
  };

  const openFelanmalan = (issue) => {
    setFelanmalanTarget(issue.id);
    setFelanmalanNote("");
    setFelanmalanCategory("FA");
    setFelanmalanBil(false);
    setFelanmalanBilCount(1);
    setResolveTarget(null);
    setReopenTarget(null);
    setExpanded((prev) => new Set(prev).add(issue.id));
  };

  // Skapar en felanmälan (debiterbar order) av ärendet och klarmarkerar ärendet
  // i samma steg. Båda ändringarna görs i EN setState så inget skrivs över.
  const createFelanmalan = (issue) => {
    const note = felanmalanNote.trim();
    const now = todayISO();
    const orderNumber = state.nextOrderNumber || 1;
    const billCount = felanmalanBil ? Math.max(1, Number(felanmalanBilCount) || 1) : 0;
    const order = {
      id: uid(),
      arendeId: issue.id,
      title: issue.title,
      description: issue.description || "",
      propertyId: issue.propertyId,
      type: "felanmalan",
      orderNumber,
      status: "Pågår",
      priceCategory: felanmalanCategory === "TEK" ? "TEK" : "FA",
      reportedDate: issue.reportedAt || now,
      createdAt: now,
      createdBy: actor || "Okänd",
      completedAt: null,
      billCount,
      billInvoicedInBasisId: null,
      cancelled: false,
      cancelledAt: null,
      cancelledReason: null,
      cancelledBy: null,
      logg: [],
      // Anmälaruppgifter följer med om ärendet kom från en boende.
      reporterName: issue.reporterName || "",
      reporterContact: issue.reporterContact || "",
      reporterAddress: issue.reporterAddress || "",
    };
    // Sammanfatta vad som skapades i ärendets logg — kategori och ev. bil syns
    // så man i efterhand ser vad som gick vidare till faktureringsunderlaget.
    const bilText = billCount > 0 ? `, bil ${billCount} st` : "";
    const bas = `Felanmälan #${orderNumber} skapad (${order.priceCategory}${bilText})`;
    const kommentar = note ? `${bas} — ${note}` : bas;
    const entry = { datum: now, av: actor || "Okänd", handelse: "Klarmarkerad", kommentar };
    setState({
      ...state,
      billableOrders: [...(state.billableOrders || []), order],
      nextOrderNumber: orderNumber + 1,
      issues: state.issues.map((i) =>
        i.id === issue.id ? { ...i, orderId: order.id, status: "Klar", resolvedAt: now, logg: [...(i.logg || []), entry] } : i
      ),
    });
    setFelanmalanTarget(null);
    setFelanmalanNote("");
    notify(`Felanmälan #${orderNumber} skapad — ärendet klarmarkerat`);
  };

  const renderCard = (i, done) => {
    const isOpen = expanded.has(i.id);
    const order = isOpen ? orderAvArende(state, i) : null;
    return (
      <div
        key={i.id}
        id={`arende-${i.id}`}
        style={{
          ...S.issueCard,
          ...(done
            ? { background: "#F5FBF6", borderColor: "#C3E4C6" }
            : { borderColor: "#DDD2BD" }),
        }}
      >
        {/* Kompakt rad — klicka för att fälla ut detaljer/logg. */}
        <div style={S.issueRow} onClick={() => toggleExpand(i.id)}>
          <span style={{ ...S.issueChevron, transform: isOpen ? "rotate(90deg)" : "none" }}>▸</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={S.issueTitle}>
              {i.title}
              {showPropertyTag && <span style={S.propertyTag}>{propName(i.propertyId)}</span>}
            </div>
            <div style={S.issueMeta}>
              Anmält {fmtDate(i.reportedAt)} av {i.reportedBy}
            </div>
          </div>
          <span style={{ ...S.statusPill, ...(STATUS_COLORS[i.status] || S.statusPillActive), whiteSpace: "nowrap" }}>
            {i.status}
          </span>
        </div>

        {isOpen && (
          <div style={S.issueDetails}>
            {i.reporterAddress && (
              <div style={{ ...S.rowSub, marginTop: 0 }}>
                <strong style={{ color: "#1C1915" }}>Adress:</strong> {i.reporterAddress}
              </div>
            )}
            {i.description && <div style={{ ...S.rowSub, marginTop: 6 }}>{i.description}</div>}
            {(i.reporterName || i.reporterContact) && (
              <div style={{ ...S.rowSub, marginTop: 4, fontStyle: "italic" }}>
                Anmält av: {[i.reporterName, i.reporterContact].filter(Boolean).join(" · ")}
              </div>
            )}

            {order && (
              <button type="button" style={{ ...S.felanmalanBtn, marginTop: 10 }} className="fk-btn" onClick={() => onOppnaOrder(order)}>
                Öppna felanmälan #{order.orderNumber} · {order.cancelled ? "Makulerad" : order.status}
              </button>
            )}

            <div style={{ ...S.issueFooter, justifyContent: "flex-end", marginTop: 12 }}>
              <div style={S.statusRow}>
                {STATUSES.map((s) => (
                  <button
                    key={s}
                    onClick={() => setStatus(i, s)}
                    style={{ ...S.statusPill, ...(i.status === s ? (STATUS_COLORS[s] || S.statusPillActive) : {}) }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {!done && resolveTarget !== i.id && felanmalanTarget !== i.id && (
              <div style={{ marginTop: 10 }}>
                <button style={S.felanmalanBtn} className="fk-btn" onClick={() => openFelanmalan(i)}>
                  Skapa felanmälan av ärendet
                </button>
              </div>
            )}

            {felanmalanTarget === i.id && (
              <div style={{ marginTop: 10, padding: "10px 12px", border: "1px solid #DDD2BD", borderRadius: 6, background: "#FFFCF6" }}>
                <div style={{ ...S.rowSub, marginBottom: 6 }}>
                  En felanmälan skapas under fliken Felanmälan med ärendets uppgifter, och ärendet
                  klarmarkeras. Skriv gärna en notering — annars loggas bara att felanmälan skapades.
                </div>
                <textarea
                  className="fk-input"
                  style={{ ...S.input, height: 70, resize: "vertical" }}
                  value={felanmalanNote}
                  onChange={(e) => setFelanmalanNote(e.target.value)}
                  placeholder="Valfri notering, t.ex. Kräver rörmokare — vidarebefordrat till jour"
                  autoFocus
                />
                <div style={{ ...S.formRow, marginTop: 8 }}>
                  <label style={S.label}>
                    Kategori
                    <select
                      className="fk-input"
                      style={S.input}
                      value={felanmalanCategory}
                      onChange={(e) => setFelanmalanCategory(e.target.value)}
                    >
                      <option value="FA">FA</option>
                      <option value="TEK">TEK</option>
                    </select>
                  </label>
                </div>
                <div style={{ ...S.bilRow, marginTop: 4 }}>
                  <label style={S.checkRow}>
                    <input
                      type="checkbox"
                      checked={felanmalanBil}
                      onChange={(e) => {
                        setFelanmalanBil(e.target.checked);
                        if (e.target.checked) setFelanmalanBilCount(1);
                      }}
                      style={S.checkbox}
                    />
                    Debitera bil
                  </label>
                  {felanmalanBil && (
                    <div style={S.bilStepper}>
                      <button
                        type="button"
                        onClick={() => setFelanmalanBilCount((c) => Math.max(1, c - 1))}
                        style={S.bilStepBtn}
                        aria-label="Färre bilar"
                      >
                        −
                      </button>
                      <span style={S.bilCount}>{felanmalanBilCount} {felanmalanBilCount === 1 ? "bil" : "bilar"}</span>
                      <button
                        type="button"
                        onClick={() => setFelanmalanBilCount((c) => c + 1)}
                        style={S.bilStepBtn}
                        aria-label="Fler bilar"
                      >
                        +
                      </button>
                    </div>
                  )}
                </div>
                <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                  <button style={S.primaryBtnSmall} className="fk-btn" onClick={() => createFelanmalan(i)}>
                    Skapa felanmälan
                  </button>
                  <button style={S.linkBtn} className="fk-btn" onClick={() => { setFelanmalanTarget(null); setFelanmalanNote(""); }}>
                    Avbryt
                  </button>
                </div>
              </div>
            )}

            {resolveTarget === i.id && (
              <div style={{ marginTop: 10, padding: "10px 12px", border: "1px solid #DDD2BD", borderRadius: 6 }}>
                <div style={{ ...S.rowSub, marginBottom: 6 }}>
                  Beskriv hur ärendet lösts — det sparas i loggen tillsammans med vem och när.
                </div>
                <textarea
                  className="fk-input"
                  style={{ ...S.input, height: 80, resize: "vertical" }}
                  value={resolveComment}
                  onChange={(e) => setResolveComment(e.target.value)}
                  placeholder="t.ex. Bytte packning och kontrollerade att läckaget upphört"
                  autoFocus
                />
                <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                  <button
                    style={{ ...S.primaryBtnSmall, opacity: resolveComment.trim() ? 1 : 0.5 }}
                    className="fk-btn"
                    disabled={!resolveComment.trim()}
                    onClick={() => confirmResolve(i)}
                  >
                    Markera som klar
                  </button>
                  <button style={S.linkBtn} className="fk-btn" onClick={() => { setResolveTarget(null); setResolveComment(""); }}>
                    Avbryt
                  </button>
                </div>
              </div>
            )}

            {reopenTarget === i.id && (
              <div style={{ marginTop: 10, padding: "10px 12px", border: "1px solid #DDD2BD", borderRadius: 6 }}>
                <div style={{ ...S.rowSub, marginBottom: 6 }}>
                  Ange varför ärendet öppnas igen — det sparas i loggen tillsammans med vem och när.
                </div>
                <textarea
                  className="fk-input"
                  style={{ ...S.input, height: 80, resize: "vertical" }}
                  value={reopenReason}
                  onChange={(e) => setReopenReason(e.target.value)}
                  placeholder="t.ex. Felet kvarstår — behöver kompletteras"
                  autoFocus
                />
                <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                  <button
                    style={{ ...S.primaryBtnSmall, opacity: reopenReason.trim() ? 1 : 0.5 }}
                    className="fk-btn"
                    disabled={!reopenReason.trim()}
                    onClick={() => confirmReopen(i)}
                  >
                    Återöppna ärendet
                  </button>
                  <button style={S.linkBtn} className="fk-btn" onClick={() => { setReopenTarget(null); setReopenStatus(null); setReopenReason(""); }}>
                    Avbryt
                  </button>
                </div>
              </div>
            )}

            {(i.logg || []).length > 0 && (
              <div style={{ ...S.rowSub, marginTop: 12, fontSize: 12 }}>
                <div style={{ fontWeight: 600, marginBottom: 2 }}>Logg</div>
                {(i.logg || []).map((l, idx) => (
                  <div key={idx} style={{ marginBottom: 2 }}>
                    {l.handelse} {fmtDate(l.datum)} av {l.av}
                    {l.kommentar ? <span style={{ color: "#96600A" }}> — {l.kommentar}</span> : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ animation: "fk-rise .25s ease" }}>
      <div style={S.sectionHead}>
        <h2 style={S.h2}>Ärenden</h2>
        <button style={showForm ? S.secondaryBtn : S.addBtn} className="fk-btn" onClick={() => setShowForm((s) => !s)}>
          {showForm ? "Avbryt" : "+ Nytt ärende"}
        </button>
      </div>

      {showForm && <IssueForm properties={scopedProps} onSubmit={addIssue} />}

      {issues.length === 0 ? (
        <EmptyNote text="Inga ärenden registrerade." />
      ) : (
        <>
          <h3 style={S.panelTitle}>Att hantera</h3>
          {activeIssues.length === 0 ? (
            <EmptyNote text="Inga öppna ärenden just nu." />
          ) : (
            <div style={S.checklistStack}>{activeIssues.map((i) => renderCard(i, false))}</div>
          )}

          {doneIssues.length > 0 && (
            <>
              <CollapsibleSectionTitle
                label="Hanterade ärenden"
                count={doneIssues.length}
                open={showDoneIssues}
                onToggle={() => setShowDoneIssues((s) => !s)}
              />
              {showDoneIssues && (
                <div style={S.checklistStack}>{doneIssues.map((i) => renderCard(i, true))}</div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

function IssueForm({ properties, onSubmit }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [propertyId, setPropertyId] = useForening(properties);

  const submit = (e) => {
    e.preventDefault();
    if (!title.trim() || !propertyId) return;
    onSubmit({ title: title.trim(), description: description.trim(), propertyId });
  };

  return (
    <form onSubmit={submit} style={S.formPanel}>
      <div style={S.formRow} className="fk-form-row">
        <label style={S.label}>
          Vad är felet?
          <input className="fk-input" style={S.input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="t.ex. Läckande diskmaskin" required />
        </label>
        <PropertyPicker properties={properties} value={propertyId} onChange={setPropertyId} />
      </div>
      <label style={S.label}>
        Beskrivning
        <textarea
          className="fk-input"
          style={{ ...S.input, height: 110, resize: "vertical" }}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Beskriv felet, valfritt men bra att fylla i medan du är på plats"
        />
      </label>
      <button type="submit" style={S.addBtn} className="fk-btn">Registrera ärende</button>
    </form>
  );
}
