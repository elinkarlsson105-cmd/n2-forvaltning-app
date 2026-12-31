import { useState, useEffect } from "react";
import { todayISO, fmtDate, fmtDateFull, monthLabel, thisMonthISO, shiftMonth } from "./datum.js";
import { uid, fmtNum } from "./hjalp.js";
import { metersTotalConsumption, metersTotalValue } from "./matare.js";
import { dhEffective, dhKpis } from "./energi.js";
import { untickDriftItems } from "./checklistor.js";
import { sparaRapport } from "./klarmarkera.js";
import { S } from "./utseende.js";
import { EmptyNote } from "./gemensamt.jsx";
import { GraddagarPanel } from "./GraddagarPanel.jsx";
import { ForeningPanel } from "./ForeningPanel.jsx";
import { MatarePanel } from "./MatarePanel.jsx";
import { HistorikPanel } from "./HistorikPanel.jsx";
import { UtilityReportForm } from "./UtilityReportForm.jsx";

// Det som ställs in en gång per förening, skilt från det månatliga arbetet.
export function DriftInstallningar({ state, setState, org, notify }) {
  const latest = (state.utilityReports || [])
    .filter((r) => r.orgId === org.id)
    .reduce((a, r) => (!a || r.month > a.month ? r : a), null);
  return (
    <div>
      <div style={S.sectionHead}>
        <h2 style={S.h2}>Inställningar</h2>
      </div>
      <ForeningPanel
        org={org}
        onSave={(uppgifter) => {
          setState({
            ...state,
            organizations: state.organizations.map((o) => (o.id === org.id ? { ...o, ...uppgifter } : o)),
            properties: state.properties.map((p) => (p.orgId === org.id ? { ...p, address: uppgifter.address || p.address } : p)),
          });
          notify(`Uppgifterna är sparade för ${org.name}`);
        }}
      />
      <MatarePanel
        org={org}
        latest={latest}
        onSave={(matare) => {
          setState({ ...state, organizations: state.organizations.map((o) => (o.id === org.id ? { ...o, matare } : o)) });
          notify(`Mätare sparade för ${org.name}`);
        }}
      />
      <GraddagarPanel state={state} setState={setState} org={org} notify={notify} />
      <HistorikPanel
        state={state}
        org={org}
        onSave={(historik) => {
          setState({ ...state, organizations: state.organizations.map((o) => (o.id === org.id ? { ...o, historik } : o)) });
          notify(`Historik sparad för ${org.name}`);
        }}
      />
    </div>
  );
}

export function Driftrapporter({ state, setState, scopedProps, selectedOrg, actor, notify, goTab }) {
  // Föreningen för det aktuella urvalet. Rapporten adresseras alltid till
  // föreningen — även när den bara omfattar en av dess fastigheter.
  const org =
    selectedOrg ||
    (state.organizations || []).find((o) => o.id === scopedProps[0]?.orgId) ||
    null;
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);

  // Formuläret ska ALDRIG vara öppet av sig självt — det visas först när man
  // trycker "+ Ny avläsning" (eller Redigera). Byter man förening
  // högst upp stängs ett ev. öppet formulär så inget hänger kvar felaktigt.
  const scopeKey = scopedProps.map((p) => p.id).join(",");
  useEffect(() => {
    setShowForm(false);
    setEditingId(null);
    setConfirmDeleteId(null);
  }, [scopeKey]);

  // En driftrapport per förening och månad — inget urval per fastighet behövs.
  const showPropertyTag = false;
  const propName = (id) => state.properties.find((p) => p.id === id)?.name || "";

  const allReports = state.utilityReports || [];
  const reports = allReports
    .filter((r) => org && r.orgId === org.id)
    .sort((a, b) => (a.month < b.month ? 1 : -1));

  const editingReport = editingId ? reports.find((r) => r.id === editingId) : null;

  // klar = klarmarkera direkt, annars sparas ett utkast.
  const saveReport = (payload, { klar, kommentar }) => {
    // Spärr: går inte att rapportera en månad som inte inträffat ännu —
    // gäller både nya rapporter och när man redigerar en befintlig.
    if (payload.month > thisMonthISO()) {
      notify(`${monthLabel(payload.month)} ligger i framtiden — det går bara att rapportera till och med innevarande månad`);
      return;
    }
    if (editingId) {
      const collision = (state.utilityReports || []).find(
        (r) => r.id !== editingId && r.orgId === payload.orgId && r.month === payload.month
      );
      if (collision) {
        notify(`${monthLabel(payload.month)} finns redan registrerad för föreningen — välj en annan månad`);
        return;
      }
      const old = state.utilityReports.find((r) => r.id === editingId);
      if (!old) return;
      const res = sparaRapport(state, old, { ...old, ...payload }, {
        klar,
        actor,
        kommentar,
        handelse: old.klar ? (klar ? "Ändrad" : "Ändrad till utkast") : klar ? "Klarmarkerad" : "Utkast sparat",
      });
      setState(res.state);
      notify(savedMsg(payload.month, klar, res));
    } else {
      // Skydda historiken: varje förening får EN rapport per månad. Finns
      // månaden redan skapas ingen dubblett — redigera den befintliga i stället.
      const exists = (state.utilityReports || []).find(
        (r) => r.orgId === payload.orgId && r.month === payload.month
      );
      if (exists) {
        notify(`${monthLabel(payload.month)} finns redan registrerad — öppna den i listan i stället`);
        return;
      }
      const report = { id: uid(), ...payload, recordedBy: actor || "Okänd", recordedAt: todayISO() };
      const res = sparaRapport(state, null, report, { klar, actor, handelse: klar ? "Sparad och klarmarkerad" : "Utkast sparat" });
      setState(res.state);
      notify(savedMsg(payload.month, klar, res));
    }
    setShowForm(false);
    setEditingId(null);
  };

  const savedMsg = (month, klar, res) =>
    klar
      ? `${monthLabel(month)} är klar${res.ticked ? " och avprickad i checklistan" : ""}`
      : `${monthLabel(month)} är sparad som utkast${res.unticked ? " och avprickningen i checklistan är borttagen" : ""}`;

  const startEdit = (r) => {
    setEditingId(r.id);
    setShowForm(true);
    // Formuläret ligger ovanför listan — scrolla dit så det syns att
    // redigeringen faktiskt öppnats (annars ser knappen "död" ut på långa listor).
    setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 50);
  };

  const markKlar = (r) => {
    const res = sparaRapport(state, r, r, { klar: true, actor, handelse: "Klarmarkerad" });
    setState(res.state);
    notify(savedMsg(r.month, true, res));
  };

  const unlockKlar = (r, reason) => {
    const res = sparaRapport(state, r, r, { klar: false, actor, handelse: "Upplåst", kommentar: reason });
    setState(res.state);
    setUnlockingId(null);
    setUnlockReason("");
    notify(`${monthLabel(r.month)} upplåst för justering${res.unticked ? " och avprickningen i checklistan är borttagen" : ""}`);
  };

  // Upplåsning kräver en orsak (visas i loggen). unlockingId styr vilket kort
  // som visar orsaksfältet just nu.
  const [unlockingId, setUnlockingId] = useState(null);
  const [unlockReason, setUnlockReason] = useState("");

  // Radering av en enskild driftrapport (t.ex. felaktigt inmatade testvärden).
  // Klarmarkerade rapporter måste låsas upp först — annars kan en styrelse-
  // rapporterad månad försvinna spårlöst.
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  // Vilka rapportkort som är utfällda i listan (kompakt vy, som övriga flikar).
  const [expandedRows, setExpandedRows] = useState(() => new Set());
  const toggleRow = (id) =>
    setExpandedRows((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  const removeReport = (r) => {
    if (r.klar) {
      notify("Rapporten är klarmarkerad — lås upp den först innan den kan raderas");
      return;
    }
    const res = untickDriftItems(state, r, actor, "raderades");
    setState({
      ...res.state,
      utilityReports: state.utilityReports.filter((x) => x.id !== r.id),
    });
    notify(`${monthLabel(r.month)} raderad${res.unticked ? " och avprickningen i checklistan är borttagen" : ""}`);
    setConfirmDeleteId(null);
  };

  return (
    <div style={{ animation: "fk-rise .25s ease" }}>
      <div style={S.sectionHead}>
        <h2 style={S.h2}>Avläsning</h2>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            style={showForm ? S.secondaryBtn : S.addBtn}
            className="fk-btn"
            onClick={() => {
              if (showForm) {
                setShowForm(false);
                setEditingId(null);
              } else {
                setShowForm(true);
              }
            }}
          >
            {showForm ? "Avbryt" : "+ Ny avläsning"}
          </button>
        </div>
      </div>

      {showForm && (
        <UtilityReportForm
          key={editingId || "ny"}
          org={org}
          initial={editingReport}
          allReports={allReports}
          goTab={goTab}
          onSubmit={saveReport}
          onCancel={() => {
            setShowForm(false);
            setEditingId(null);
          }}
        />
      )}

      {showForm ? null : reports.length === 0 ? (
        <EmptyNote text="Inga avläsningar ännu." />
      ) : (
        <div style={S.checklistStack}>
          {reports.map((r) => {
            const waterCons = metersTotalConsumption(allReports, r, "waterMeters");
            const elCons = metersTotalConsumption(allReports, r, "elMeters");
            const waterTot = metersTotalValue(r, "waterMeters");
            const elTot = metersTotalValue(r, "elMeters");
            const dhK = dhEffective(allReports, r) != null ? dhKpis(state, allReports, org, r) : null;
            const summaryParts = [];
            if (waterTot != null) summaryParts.push(`Vatten ${waterTot} m³`);
            if (elTot != null) summaryParts.push(`El ${elTot} kWh`);
            if (dhK) summaryParts.push(`Fjärrvärme ${fmtNum(dhK.mwh)} MWh`);
            const summaryLine = summaryParts.join(" · ") || "Ingen avläsning registrerad";
            const isOpen = expandedRows.has(r.id);
            return (
              <div
                key={r.id}
                style={{
                  ...S.issueCard,
                  ...(r.klar ? { background: "#F5FBF6", borderColor: "#C3E4C6" } : {}),
                }}
              >
                {/* Kompakt rad — klicka för att fälla ut alla mätvärden och åtgärder. */}
                <div style={S.issueRow} onClick={() => toggleRow(r.id)}>
                  <span style={{ ...S.issueChevron, transform: isOpen ? "rotate(90deg)" : "none" }}>▸</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={S.issueTitle}>
                      {monthLabel(r.month)}
                      {showPropertyTag && <span style={S.propertyTag}>{propName(r.propertyId)}</span>}
                    </div>
                    <div style={S.issueMeta}>{r.avlast ? `Avläst ${fmtDateFull(r.avlast)} · ` : ""}{summaryLine}</div>
                  </div>
                  {r.klar ? (
                    <span style={{ ...S.statusPill, background: "#2F6B47", color: "#FFFFFF", borderColor: "#2F6B47", whiteSpace: "nowrap" }}>
                      Klarmarkerad
                    </span>
                  ) : (
                    <span style={{ ...S.statusPill, whiteSpace: "nowrap" }}>Utkast</span>
                  )}
                </div>

                {isOpen && (
                  <div style={S.issueDetails}>
                    {r.klar && (
                      <div style={{ ...S.rowSub, marginTop: 0, color: "#2F6B47", fontWeight: 600 }}>
                        ✓ Klarmarkerad{r.klarAt ? ` ${fmtDate(r.klarAt)}` : ""}{r.klarAv ? ` av ${r.klarAv}` : ""}
                      </div>
                    )}
                    <div style={{ ...S.rowSub, marginTop: r.klar ? 6 : 0 }}>
                      {waterTot != null && (
                        <><strong>Vatten:</strong> {waterTot} m³{(r.waterMeters || []).length > 1 ? ` (${r.waterMeters.length} mätare)` : ""}{waterCons != null ? ` · ${waterCons >= 0 ? "+" : ""}${waterCons} m³ sedan förra mån.` : ""}<br /></>
                      )}
                      {elTot != null && (
                        <><strong>El:</strong> {elTot} kWh{(r.elMeters || []).length > 1 ? ` (${r.elMeters.length} mätare)` : ""}{elCons != null ? ` · ${elCons >= 0 ? "+" : ""}${elCons} kWh sedan förra mån.` : ""}<br /></>
                      )}
                      {dhK && (() => {
                        const parts = [`${fmtNum(dhK.mwh)} MWh`];
                        if (dhK.m3 != null) parts.push(`${fmtNum(dhK.m3, 0)} m³`);
                        if (dhK.qw != null) parts.push(`Q/W ${fmtNum(dhK.qw)}`);
                        return <><strong>Fjärrvärme:</strong> {parts.join(" · ")}</>;
                      })()}
                    </div>
                    {(r.dhFramledn != null || r.dhReturledn != null || r.dhUtetemp != null || r.radFramledn != null || r.tappvattenTemp != null || r.expansionTryck) && (
                      <div style={{ ...S.rowSub, marginTop: 4 }}>
                        <strong>Undercentral:</strong>{" "}
                        {[
                          r.dhMeterNr && `mätarnr ${r.dhMeterNr}`,
                          r.dhFramledn != null && `framledn. ${r.dhFramledn}°`,
                          r.dhReturledn != null && `returledn. ${r.dhReturledn}°`,
                          r.dhUtetemp != null && `utetemp ${r.dhUtetemp}°`,
                          (r.radFramledn != null || r.radReturledn != null) && `radiatorkrets ${r.radFramledn ?? "—"}°/${r.radReturledn ?? "—"}°`,
                          r.tappvattenTemp != null && `tappvatten ${r.tappvattenTemp}°`,
                          r.expansionTryck && `expansionskärl ${r.expansionTryck}`,
                        ].filter(Boolean).join(" · ")}
                        {r.paafyllt && <><br />Påfyllt: {r.paafyllt}</>}
                      </div>
                    )}
                    {r.utfort && <div style={{ ...S.rowSub, marginTop: 4 }}>Utfört: {r.utfort}</div>}
                    {r.atgard && <div style={{ ...S.rowSub, marginTop: 4 }}>Rekommenderad åtgärd: {r.atgard}</div>}
                    {r.note && <div style={{ ...S.rowSub, marginTop: 4 }}>{r.note}</div>}
                    <div style={{ ...S.rowSub, marginTop: 4 }}>
                      {r.avlast ? `Avläst ${fmtDateFull(r.avlast)}${r.dhKl ? ` kl. ${r.dhKl}` : ""}. ` : ""}
                      Registrerad{r.recordedAt ? ` ${fmtDateFull(r.recordedAt)}` : ""} av {r.recordedBy}
                    </div>

                    {(r.laslogg || []).length > 0 && (
                      <div style={{ ...S.rowSub, marginTop: 8, fontSize: 12 }}>
                        <div style={{ fontWeight: 600, marginBottom: 2 }}>Logg</div>
                        {(r.laslogg || []).map((l, i) => (
                          <div key={i} style={{ marginBottom: 2 }}>
                            {l.handelse} {fmtDate(l.datum)} av {l.av}
                            {l.kommentar ? <span style={{ color: "#96600A" }}> — {l.kommentar}</span> : null}
                          </div>
                        ))}
                      </div>
                    )}

                    {unlockingId === r.id && (
                      <div style={{ marginTop: 10, padding: "10px 12px", border: "1px solid #DDD2BD", borderRadius: 6 }}>
                        <div style={{ ...S.rowSub, marginBottom: 6 }}>
                          Rapporten blir ett utkast igen. Ange varför — det sparas i loggen tillsammans med vem och när.
                          När du klarmarkerar igen räknas månaden om med dagens inställningar.
                          {allReports.some((x) => x.orgId === r.orgId && x.klar && x.month === shiftMonth(r.month, 1)) &&
                            ` Rättar du en mätarställning behöver även ${monthLabel(shiftMonth(r.month, 1))} låsas upp och klarmarkeras igen, för den ändras inte av sig själv.`}
                        </div>
                        <input
                          className="fk-input"
                          style={S.input}
                          value={unlockReason}
                          onChange={(e) => setUnlockReason(e.target.value)}
                          placeholder="t.ex. Justering av felavläst mätarställning"
                          autoFocus
                        />
                        <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                          <button
                            style={{ ...S.stampBtn, background: "#2F6B47", opacity: unlockReason.trim() ? 1 : 0.5 }}
                            className="fk-btn"
                            disabled={!unlockReason.trim()}
                            onClick={() => unlockKlar(r, unlockReason)}
                          >
                            Bekräfta upplåsning
                          </button>
                          <button style={S.linkBtn} className="fk-btn" onClick={() => { setUnlockingId(null); setUnlockReason(""); }}>
                            Avbryt
                          </button>
                        </div>
                      </div>
                    )}

                    <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                      {r.klar ? (
                        <>
                          <button style={S.stampBtn} className="fk-btn" onClick={() => startEdit(r)}>
                            Ändra
                          </button>
                          <button style={S.secondaryBtnSmall} className="fk-btn" onClick={() => { setUnlockingId(r.id); setUnlockReason(""); }}>
                            Lås upp
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            style={{ ...S.stampBtn, background: "#2F6B47" }}
                            className="fk-btn"
                            onClick={() => markKlar(r)}
                          >
                            Klarmarkera
                          </button>
                          <button style={S.stampBtn} className="fk-btn" onClick={() => startEdit(r)}>
                            Fortsätt fylla i
                          </button>
                          {confirmDeleteId === r.id ? (
                            <button
                              style={{ ...S.stampBtn, background: "#A62F1E" }}
                              className="fk-btn"
                              onClick={() => removeReport(r)}
                            >
                              Bekräfta radering
                            </button>
                          ) : (
                            <button
                              style={{ ...S.secondaryBtnSmall, color: "#A62F1E", borderColor: "#E0B4B2" }}
                              className="fk-btn"
                              onClick={() => setConfirmDeleteId(r.id)}
                            >
                              Radera
                            </button>
                          )}
                        </>
                      )}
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
