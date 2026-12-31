import { useState } from "react";
import { uid } from "./hjalp.js";
import { S } from "./utseende.js";

const FALT = [
  ["fastighet", "Fastighet", "t.ex. Kvarteret Eken 1"],
  ["adress", "Adress", "t.ex. Storgatan 1"],
  ["driftansvarig", "Driftansvarig", "Namn"],
];

// Uppgifterna om föreningen. Adressen är samma som i N2-appen.
export function ForeningPanel({ org, onSave }) {
  const [draft, setDraft] = useState(null); // null = stängd
  const list = org.addresses?.length ? org.addresses : org.address ? [{ id: "adress", text: org.address }] : [];
  const saved = { fastighet: org.fastighet || "", adress: list[0]?.text || "", driftansvarig: org.driftansvarig || "" };
  const complete = FALT.every(([k]) => saved[k]);

  const save = (e) => {
    e.preventDefault();
    const adress = draft.adress.trim();
    const rest = list.slice(1);
    const addresses = adress ? [{ id: list[0]?.id || uid(), text: adress }, ...rest] : rest;
    onSave({
      fastighet: draft.fastighet.trim(),
      driftansvarig: draft.driftansvarig.trim(),
      addresses,
      address: addresses[0]?.text || "",
    });
    setDraft(null);
  };

  return (
    <div style={S.panel}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div style={S.cardHeading}>Föreningen</div>
        <button type="button" style={S.stampBtn} className="fk-btn" onClick={() => setDraft(draft ? null : saved)}>
          {draft ? "Avbryt" : complete ? "Ändra uppgifter" : "Fyll i uppgifter"}
        </button>
      </div>
      {draft ? (
        <form onSubmit={save} style={{ ...S.formStack, margin: "16px 0 0" }}>
          <div style={S.formRow} className="fk-form-row">
            {FALT.map(([k, label, placeholder]) => (
              <label key={k} style={S.label}>
                {label}
                <input className="fk-input" style={S.input} value={draft[k]} placeholder={placeholder} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
              </label>
            ))}
          </div>
          <div style={{ ...S.rowSub, margin: 0 }}>
            Adressen ändras även i N2-appen.
            {list.length > 1 && ` Föreningen har fler adresser: ${list.slice(1).map((a) => a.text).join(", ")}. De ändras i N2-appen under Översikt, Redigera förening.`}
          </div>
          <div>
            <button type="submit" style={S.addBtn} className="fk-btn">Spara uppgifter</button>
          </div>
        </form>
      ) : (
        <div style={{ ...S.rowSub, marginTop: 6 }}>
          {FALT.map(([k, label]) => (
            <div key={k}>{label}: {saved[k] ? <strong style={{ color: "#1C1915" }}>{saved[k]}</strong> : "inte ifylld"}</div>
          ))}
        </div>
      )}
    </div>
  );
}
