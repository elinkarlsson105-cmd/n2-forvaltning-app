import { useState, useEffect } from "react";
import { S } from "../utseende.js";
import { listaForeningsdokument, taBortForeningsdokument } from "./Dokument.jsx";

// Det som hör till en förening och försvinner om den tas bort. Underlag räknas
// även när de är ångrade, eftersom de behövs för att följa upp faktureringen.
export function foreningensInnehall(state, orgId) {
  const props = new Set((state.properties || []).filter((p) => p.orgId === orgId).map((p) => p.id));
  const har = (lista) => (lista || []).filter((x) => props.has(x.propertyId));
  const ordrar = har(state.billableOrders);
  const orderIds = new Set(ordrar.map((o) => o.id));
  return {
    underlag:
      (state.invoiceBasis || []).filter((b) => props.has(b.propertyId) || orderIds.has(b.orderId)).length +
      ordrar.reduce((s, o) => s + (o.angradeUnderlag || []).length, 0),
    ordrar: ordrar.length,
    arenden: har(state.issues).length,
    checklistor: har(state.checklistTemplates).length,
    driftrapporter: (state.utilityReports || []).filter((r) => r.orgId === orgId).length,
  };
}

export function TaBortForening({ org, state, onRemove, onClose }) {
  const [dokument, setDokument] = useState(null); // null = hämtas
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const innehall = foreningensInnehall(state, org.id);
  const sparrad = innehall.underlag > 0;

  useEffect(() => {
    let aktiv = true;
    listaForeningsdokument(org.id)
      .then((f) => aktiv && setDokument(f.length))
      .catch(() => aktiv && setError("Dokumenten gick inte att kontrollera, så föreningen kan inte tas bort nu. Kontrollera nätet och försök igen."));
    return () => {
      aktiv = false;
    };
  }, [org.id]);

  const taBort = async () => {
    setBusy(true);
    setError("");
    try {
      await taBortForeningsdokument(org.id);
    } catch (e) {
      setError("Alla dokument gick inte att ta bort, så föreningen är kvar. Försök igen.");
      setBusy(false);
      return;
    }
    onRemove(org.id);
  };

  const rader = [
    [innehall.ordrar, "order", "ordrar"],
    [innehall.arenden, "ärende", "ärenden"],
    [innehall.checklistor, "checklista med historik", "checklistor med historik"],
    [innehall.driftrapporter, "månad i driftrapporten", "månader i driftrapporten"],
    [dokument || 0, "dokument", "dokument"],
  ].filter(([n]) => n > 0);

  return (
    <div style={S.modalBackdrop} onClick={busy ? undefined : onClose}>
      <div role="dialog" aria-modal="true" aria-label="Ta bort förening" style={{ ...S.modalPanel, maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ ...S.sectionTitle, marginTop: 0 }}>{sparrad ? `${org.name} går inte att ta bort` : `Ta bort ${org.name}?`}</h2>
        <div style={{ fontSize: 14, lineHeight: 1.5 }}>
          {sparrad ? (
            <p>Föreningen har {innehall.underlag} sparade faktureringsunderlag, och de ska finnas kvar.</p>
          ) : dokument === null && !error ? (
            <p>Kontrollerar vad som finns sparat…</p>
          ) : (
            <>
              {rader.length > 0 && (
                <>
                  <p>Det här försvinner och går inte att få tillbaka:</p>
                  <ul style={{ paddingLeft: 20, margin: "6px 0" }}>
                    {rader.map(([n, en, flera]) => (
                      <li key={en}>{n} {n === 1 ? en : flera}</li>
                    ))}
                  </ul>
                </>
              )}
              <p>Protokoll i Tillsyner tas inte bort.</p>
            </>
          )}
          {error && <p role="alert" style={{ color: "#A62F1E" }}>{error}</p>}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
          <button type="button" style={S.secondaryBtnSmall} className="fk-btn" disabled={busy} onClick={onClose}>
            {sparrad ? "Stäng" : "Avbryt"}
          </button>
          {!sparrad && (
            <button
              type="button"
              style={{ ...S.primaryBtnSmall, background: "#A62F1E", color: "#FFFFFF", opacity: busy || dokument === null ? 0.5 : 1 }}
              className="fk-btn"
              disabled={busy || dokument === null}
              onClick={taBort}
            >
              {busy ? "Tar bort…" : "Ta bort föreningen"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
