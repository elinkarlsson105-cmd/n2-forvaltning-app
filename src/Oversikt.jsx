import { useState } from "react";
import {
  todayISO,
  addDays,
  daysBetween,
  fmtDateFull,
  periodKey,
  periodLabel,
  recentPeriods,
} from "./datum.js";
import { startDatumFor, raknasFran } from "./data.js";
import { dhEffective, varmvattenBas, withHistory } from "./energi.js";
import { senastStatus, dagarText } from "./checklistor.js";
import { priserVid, prisText, prisHistorik } from "./priser.js";
import { S } from "./utseende.js";
import { StatCard, EmptyNote } from "./gemensamt.jsx";
import { OrgDocuments } from "./Dokument.jsx";
import { TaBortForening } from "./TaBortForening.jsx";

export function Oversikt({ state, scopedProps, selectedProperty, selectedOrg, billing, setTab, onVisaForening, onOppna, onEditOrg, onRemoveOrg }) {
  const ids = new Set(scopedProps.map((p) => p.id));
  const issues = state.issues.filter((i) => ids.has(i.propertyId));
  const orders = state.billableOrders || [];
  const today = todayISO();

  // Återkommande arbete hanteras nu enbart via checklistorna. "Att pricka av"
  // = innevarande period ej bekräftad; "missad" = även föregående period ej
  // bekräftad.
  const checklistTemplates = state.checklistTemplates.filter(
    (t) => ids.has(t.propertyId) && t.active !== false && startDatumFor(state, t.propertyId) <= today
  );
  const runDone = (tmplId, period, interval) =>
    state.checklistRuns.some(
      (r) => r.templateId === tmplId && (r.period || periodKey(r.date, interval)) === period && r.done
    );
  const checklistStatus = checklistTemplates.map((t) => {
    const interval = t.interval || "vecka";
    if (t.dagsberoende) {
      // Dagsberoende: räkna ner mot nästa kontroll i stället för perioder.
      const intervalDays = Number(t.dagintervall) || 365;
      const last = state.checklistRuns
        .filter((r) => r.templateId === t.id && r.done)
        .sort((a, b) => (a.date < b.date ? 1 : -1))[0] || null;
      const nextDue = last ? addDays(last.date, intervalDays) : null;
      const daysLeft = nextDue ? daysBetween(today, nextDue) : null;
      const overdue = nextDue ? nextDue < today : false;
      const soon = !overdue && daysLeft !== null && daysLeft <= 30;
      return {
        template: t,
        interval,
        dep: true,
        subText: !last
          ? "Ingen kontroll registrerad ännu"
          : overdue
          ? `Försenad · skulle gjorts ${fmtDateFull(nextDue)}`
          : `${dagarText(daysLeft)} kvar till nästa`,
        dueNow: !last || overdue || soon,
        missedPrev: overdue,
      };
    }
    const start = raknasFran(state, t.propertyId);
    if (t.senastManad) {
      const st = senastStatus(state, t);
      return {
        template: t,
        interval,
        dep: true,
        subText: st.text,
        dueNow: st.lage === "sen" || st.lage === "snart",
        missedPrev: st.lage === "sen",
      };
    }
    const cur = periodKey(new Date(), interval);
    const prev = recentPeriods(interval, 2)[0];
    const prevCounts = prev >= periodKey(start, interval);
    return {
      template: t,
      interval,
      dep: false,
      curKey: cur,
      subText: `${periodLabel(cur, interval)} ej bekräftad`,
      dueNow: !runDone(t.id, cur, interval),
      missedPrev: prevCounts && prev !== cur && !runDone(t.id, prev, interval),
    };
  });
  // Försenade och missade först.
  const dueNow = checklistStatus.filter((c) => c.dueNow).sort((a, b) => Number(b.missedPrev) - Number(a.missedPrev));
  const openIssues = issues.filter((i) => i.status !== "Klar");
  const openFelanmalan = orders.filter((o) => ids.has(o.propertyId) && o.type === "felanmalan" && o.status !== "Klar" && !o.cancelled);
  const openTillaggstjanst = orders.filter((o) => ids.has(o.propertyId) && o.type === "tillaggstjanst" && o.status !== "Klar" && !o.cancelled);
  // Samma urval och belopp som under "att fakturera" i Debitering.
  const attFakturera = orders.filter((o) => ids.has(o.propertyId) && o.status === "Klar" && !o.cancelled && billing.harAttFakturera(o.id));
  const attFaktureraKr = attFakturera.reduce(
    (s, o) => s + billing.unbilledHoursAmount(o) + billing.unbilledPurchaseCost(o.id) + billing.unbilledFixedAmount(o.id) + billing.unbilledBilAmount(o.id),
    0
  );

  // Smala rubriker, så att orden får plats hela på telefonen.
  const smalTh = { ...S.matrixTh, letterSpacing: 0, padding: "4px 1px", overflowWrap: "normal", wordBreak: "normal" };
  const propName = (id) => state.properties.find((p) => p.id === id)?.name || "";

  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // Föreningens interna post — bär uppgifter, ärenden och felanmälningslänken.
  const egenPost = selectedOrg
    ? state.properties.find((p) => p.orgId === selectedOrg.id) || null
    : null;
  const [visaAllaListor, setVisaAllaListor] = useState(false);
  const [notesExpanded, setNotesExpanded] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  const copyFelanmalanLink = (propertyId) => {
    const link = `${window.location.origin}/felanmalan?forening=${propertyId}`;
    navigator.clipboard.writeText(link).then(() => {
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2200);
    });
  };

  return (
    <div style={{ animation: "fk-rise .25s ease" }}>
      {selectedOrg && (
        <div style={{ ...S.checklistCard, marginBottom: 18 }}>
          <div style={S.checklistHead}>
            <div>
              <div style={{ ...S.cardHeading, fontSize: 28 }}>{selectedOrg.name}</div>
              <div style={S.taskCardProp}>
                {(selectedOrg.addresses || []).length > 0
                  ? selectedOrg.addresses.map((a) => a.text).join(" · ")
                  : "Ingen adress angiven"}
              </div>
              <div style={{ ...S.rowSub, marginTop: 4 }}>
                {selectedOrg.avtalsniva}
                {selectedOrg.email ? ` · ${selectedOrg.email}` : " · e-post saknas"}
              </div>
              <div style={{ ...S.rowSub, marginTop: 4 }}>
                {prisText(priserVid(selectedOrg, todayISO()))}
                {" · "}Materialpåslag {selectedOrg.purchaseMarkupPct ?? 10} %
              </div>
              {prisHistorik(selectedOrg).filter((p) => p.fran > todayISO()).map((p) => (
                <div key={p.nyckel} style={{ ...S.rowSub, marginTop: 4 }}>{p.nar}: {p.text}</div>
              ))}
              <div style={{ ...S.rowSub, marginTop: 4 }}>
                {(() => {
                  const parts = [];
                  if (selectedOrg.atemp) parts.push(`Atemp ${selectedOrg.atemp.toLocaleString("sv-SE")} m²${selectedOrg.atempMode === "beraknad" ? " (beräknad)" : ""}`);
                  if (selectedOrg.boa) parts.push(`BOA ${selectedOrg.boa.toLocaleString("sv-SE")} m²`);
                  if (selectedOrg.loa) parts.push(`LOA ${selectedOrg.loa.toLocaleString("sv-SE")} m²`);
                  if (selectedOrg.antalLgh) parts.push(`${selectedOrg.antalLgh} lgh`);
                  if (selectedOrg.antalBoende) parts.push(`${selectedOrg.antalBoende} boende`);
                  return parts.length ? (
                    <>Byggnadsdata: {parts.join(" · ")}</>
                  ) : (
                    <>Byggnadsdata: <em>ej ifylld — fyll i under Redigera förening</em></>
                  );
                })()}
              </div>
              <div style={{ ...S.rowSub, marginTop: 4 }}>
                {/* Graddagar och varmvattenbas hör till FÖRENINGEN — det finns en
                    avläsning per förening, oavsett antal byggnader. */}
                Graddagar: {selectedOrg?.useOwnKlimat ? "egen serie (annan leverantör)" : "gemensam serie"}
                {" · "}Varmvatten: {(() => {
                  const auto = selectedOrg?.vvAuto !== false;
                  const sommar = (state.utilityReports || []).filter(
                    (r) =>
                      r.orgId === selectedOrg?.id &&
                      ["06", "07", "08"].includes(r.month.slice(5, 7)) &&
                      dhEffective(state.utilityReports || [], r) != null
                  );
                  const bas = varmvattenBas(withHistory(state), selectedOrg);
                  if (auto && sommar.length > 0)
                    return `${bas.toLocaleString("sv-SE", { maximumFractionDigits: 1 })} MWh/mån (auto, snitt av ${sommar.length} sommarmånad${sommar.length > 1 ? "er" : ""})`;
                  if (auto)
                    return bas > 0
                      ? `${bas.toLocaleString("sv-SE", { maximumFractionDigits: 1 })} MWh/mån (reservvärde — auto tar över vid första sommarmånaden)`
                      : "inget bastal ännu — hela energin korrigeras tills sommardata eller reservvärde finns";
                  return `${(selectedOrg?.vvBastal || 0).toLocaleString("sv-SE", { maximumFractionDigits: 1 })} MWh/mån (manuellt låst)`;
                })()}
              </div>
              {(selectedOrg.contacts || []).length > 0 && (
                <div style={{ ...S.rowSub, marginTop: 4 }}>
                  {selectedOrg.contacts.map((c) => (
                    <div key={c.id}>
                      {c.role}: {c.name || "—"}
                      {c.phone ? ` · ${c.phone}` : ""}
                      {c.email ? ` · ${c.email}` : ""}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
              <button style={S.stampBtn} className="fk-btn" onClick={onEditOrg}>
                Redigera förening
              </button>
              <button style={S.miniDelete} onClick={() => setConfirmingDelete(true)} aria-label="Ta bort förening">×</button>
              {confirmingDelete && (
                <TaBortForening org={selectedOrg} state={state} onRemove={onRemoveOrg} onClose={() => setConfirmingDelete(false)} />
              )}
            </div>
          </div>

          <div style={S.runBox}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span style={S.rowSub}>
                Felanmälan-länk för boende (använd för QR-kod i trapphuset):
              </span>
              <button
                type="button"
                style={S.secondaryBtnSmall}
                className="fk-btn"
                onClick={() => copyFelanmalanLink(egenPost?.id)}
              >
                {linkCopied ? "Kopierad!" : "Kopiera länk"}
              </button>
            </div>
          </div>

          {(selectedOrg.contacts || []).length > 0 && (
            <div style={S.runBox}>
              {selectedOrg.contacts.map((c) => (
                <div key={c.id} style={S.contactRow}>
                  <span style={S.contactRole}>{c.role}</span>
                  <span style={S.contactName}>{c.name}</span>
                  <span style={S.rowSub}>{[c.phone, c.email].filter(Boolean).join(" · ") || "—"}</span>
                </div>
              ))}
            </div>
          )}

          {selectedOrg.notes && (
            <div style={S.historyRow}>
              <button onClick={() => setNotesExpanded((v) => !v)} style={S.linkBtn}>
                {notesExpanded ? "Dölj anteckningar" : "Visa anteckningar"}
              </button>
              {notesExpanded && (
                <div style={{ ...S.rowSub, marginTop: 6, whiteSpace: "pre-wrap" }}>{selectedOrg.notes}</div>
              )}
            </div>
          )}

          <OrgDocuments orgId={selectedOrg.id} />
        </div>
      )}

      {!selectedOrg && (
        <div style={{ ...S.panel, marginBottom: 18 }}>
          <h2 style={{ ...S.h2, marginBottom: 4 }}>Alla föreningar</h2>
          <div style={{ ...S.rowSub, marginBottom: 12 }}>
            Sammanställning över samtliga {scopedProps.length} föreningar. Välj en förening i listan högst upp för att se enbart den, eller tryck på ett namn eller en siffra.
          </div>
          {scopedProps.length === 0 ? (
            <EmptyNote text="Inga föreningar ännu." />
          ) : (
            <table style={S.matrix}>
              <colgroup>
                <col style={{ width: "26%" }} />
                <col style={{ width: "14.8%" }} />
                <col style={{ width: "14.8%" }} />
                <col style={{ width: "14.8%" }} />
                <col style={{ width: "14.8%" }} />
                <col style={{ width: "14.8%" }} />
              </colgroup>
              <thead>
                <tr>
                  <th style={{ ...S.matrixTh, textAlign: "left" }}>Förening</th>
                  <th style={smalTh}>Pricka av</th>
                  <th style={smalTh}>Ärende</th>
                  <th style={smalTh}>Felanm.</th>
                  <th style={smalTh}>Tillägg</th>
                  <th style={smalTh}>Fakt.</th>
                </tr>
              </thead>
              <tbody>
                {scopedProps.map((p) => {
                  const pDue = checklistStatus.filter((c) => c.template.propertyId === p.id && c.dueNow).length;
                  const pOpenIssues = issues.filter((i) => i.propertyId === p.id && i.status !== "Klar").length;
                  const pOpenFelanmalan = openFelanmalan.filter((o) => o.propertyId === p.id).length;
                  const pOpenTillaggstjanst = openTillaggstjanst.filter((o) => o.propertyId === p.id).length;
                  const pAttFakturera = attFakturera.filter((o) => o.propertyId === p.id).length;
                  const cell = (v, farg, flik, vad) => (
                    <td style={{ ...S.matrixTd, textAlign: "center", padding: 0, color: "#A3967F" }}>
                      {v > 0 ? (
                        <button
                          type="button"
                          className="fk-btn"
                          onClick={() => onVisaForening(p.id, flik)}
                          aria-label={`${p.name}: ${v} ${vad}`}
                          style={{ width: "100%", minHeight: 44, background: "transparent", border: "none", padding: 0, fontSize: 13, fontWeight: 700, color: farg }}
                        >
                          {v}
                        </button>
                      ) : (
                        0
                      )}
                    </td>
                  );
                  return (
                    <tr key={p.id}>
                      <td style={{ ...S.matrixTd, textAlign: "left", padding: 0 }}>
                        <button
                          type="button"
                          className="fk-btn"
                          onClick={() => onVisaForening(p.id)}
                          style={{ width: "100%", minHeight: 44, background: "transparent", border: "none", padding: "6px 3px", textAlign: "left", fontSize: 13, fontWeight: 600, color: "#1C1915", overflowWrap: "anywhere" }}
                        >
                          {p.name}
                        </button>
                      </td>
                      {cell(pDue, "#A62F1E", "checklistor", "checklistor att pricka av")}
                      {cell(pOpenIssues, "#1C1915", "arenden", "öppna ärenden")}
                      {cell(pOpenFelanmalan, "#A62F1E", "felanmalan", "öppna felanmälningar")}
                      {cell(pOpenTillaggstjanst, "#1C1915", "tillaggstjanst", "öppna tilläggstjänster")}
                      {cell(pAttFakturera, "#86641F", "debitering", "att fakturera")}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      <div style={S.statGrid}>
        <StatCard
          label="Att pricka av"
          value={dueNow.length}
          tone={dueNow.length ? "warn" : "ok"}
          onClick={() => setTab("checklistor")}
        />
        <StatCard
          label="Öppna ärenden"
          value={openIssues.length}
          tone={openIssues.length ? "warn" : "neutral"}
          onClick={() => setTab("arenden")}
        />
        <StatCard
          label="Öppna felanmälningar"
          value={openFelanmalan.length}
          tone={openFelanmalan.length ? "warn" : "neutral"}
          onClick={() => setTab("felanmalan")}
        />
        <StatCard
          label="Öppna tilläggstjänster"
          value={openTillaggstjanst.length}
          tone={openTillaggstjanst.length ? "accent" : "neutral"}
          onClick={() => setTab("tillaggstjanst")}
        />
        <StatCard
          label={attFakturera.length ? `Att fakturera, ca ${Math.round(attFaktureraKr).toLocaleString("sv-SE")} kr` : "Att fakturera"}
          value={attFakturera.length}
          tone={attFakturera.length ? "accent" : "neutral"}
          onClick={() => setTab("debitering")}
        />
      </div>

      <section style={S.panel}>
        <h3 style={S.panelTitle}>Checklistor att pricka av</h3>
        {dueNow.length === 0 ? (
          <EmptyNote text="Alla checklistor är avprickade för sina perioder. Bra läge." />
        ) : (
          <ul style={S.plainList}>
            {(visaAllaListor ? dueNow : dueNow.slice(0, 8)).map((c) => (
              <li key={c.template.id} style={S.rowItem}>
                <span style={{ ...S.dot, background: c.missedPrev ? "#A62F1E" : "#96600A" }} />
                <button
                  type="button"
                  className="fk-btn"
                  onClick={() => onOppna({ flik: "checklistor", id: c.template.id, propertyId: c.template.propertyId })}
                  style={{ flex: 1, minWidth: 0, background: "transparent", border: "none", padding: 0, textAlign: "left", color: "inherit" }}
                >
                  <div style={S.rowTitle}>{c.template.title}</div>
                  <div style={S.rowSub}>
                    {propName(c.template.propertyId)} · {c.subText}
                    {!c.dep && c.missedPrev ? " · även föregående missad" : ""}
                  </div>
                </button>
                <span aria-hidden="true" style={S.issueChevron}>▸</span>
              </li>
            ))}
          </ul>
        )}
        {dueNow.length > 8 && (
          <button type="button" style={{ ...S.linkBtn, marginTop: 10 }} className="fk-btn" onClick={() => setVisaAllaListor((v) => !v)}>
            {visaAllaListor ? "Visa färre" : `Visa alla ${dueNow.length}`}
          </button>
        )}
      </section>
    </div>
  );
}
