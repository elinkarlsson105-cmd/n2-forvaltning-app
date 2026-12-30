import { useState } from "react";
import { S } from "./utseende.js";

// "Markera klar" på en order. Finns det inget att fakturera syns ordern inte i
// Debitering efteråt, så då frågar appen först.
export function MarkeraKlar({ attFakturera, harUnderlag, onConfirm }) {
  const [fragar, setFragar] = useState(false);
  if (!fragar || attFakturera) {
    return (
      <button type="button" style={S.primaryBtnSmall} className="fk-btn" onClick={() => (attFakturera ? onConfirm() : setFragar(true))}>
        Markera klar
      </button>
    );
  }
  return (
    <div role="group" aria-label="Markera klar utan något att fakturera" style={{ ...S.checklistCardPending, maxWidth: 420 }}>
      <div style={S.rowTitle}>
        {harUnderlag ? "Inget nytt är registrerat sedan det senaste underlaget." : "Inget är registrerat att fakturera."} Markera klar ändå?
      </div>
      <div style={{ ...S.rowSub, marginTop: 4 }}>
        Det finns ingen ofakturerad tid, bil, inköp eller fast pris på ärendet.
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
        <button type="button" style={S.primaryBtnSmall} className="fk-btn" onClick={onConfirm}>Ja, markera klar</button>
        <button type="button" style={S.secondaryBtnSmall} className="fk-btn" onClick={() => setFragar(false)}>Avbryt</button>
      </div>
    </div>
  );
}
