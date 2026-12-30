import { useState } from "react";
import { monthLabel } from "../lib/datum.js";
import { uid } from "../lib/hjalp.js";
import { METER_KINDS } from "../lib/matare.js";
import { S } from "../utseende.js";
import { FormSubBox } from "../delar/gemensamt.jsx";
import { RAPPORTDELAR } from "./rapporter.js";

// Utgångsläge: det som redan är sparat, annars mätarna i den senaste rapporten.
const matareDraft = (org, latest) => {
  const row = (m) => ({ id: m.id || uid(), nr: m.nr || "", namn: m.namn || "", plats: m.plats || "" });
  const rows = (kind) => {
    const list = (org.matare ? org.matare[kind] : latest?.[kind]) || [];
    return list.length ? list.map(row) : [row({})];
  };
  return {
    waterMeters: rows("waterMeters"),
    elMeters: rows("elMeters"),
    ucNr: org.matare ? org.matare.ucNr || "" : latest?.dhMeterNr || "",
    ucPlats: org.matare?.ucPlats || "",
    dolda: org.matare?.dolda || [],
  };
};

export function MatarePanel({ org, latest, onSave }) {
  const [draft, setDraft] = useState(null); // null = stängd
  const saved = org.matare;
  const shows = (id) => !draft.dolda.includes(id);
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const setRow = (kind, id, key, value) =>
    setDraft((d) => ({ ...d, [kind]: d[kind].map((m) => (m.id === id ? { ...m, [key]: value } : m)) }));

  const save = (e) => {
    e.preventDefault();
    const rows = (list) =>
      list
        .map((m) => ({ id: m.id, nr: m.nr.trim(), namn: m.namn.trim(), plats: m.plats.trim() }))
        .filter((m) => m.nr || m.namn || m.plats);
    onSave({
      waterMeters: rows(draft.waterMeters),
      elMeters: rows(draft.elMeters),
      ucNr: draft.ucNr.trim(),
      ucPlats: draft.ucPlats.trim(),
      dolda: draft.dolda,
    });
    setDraft(null);
  };

  const summary = saved
    ? [
        ...METER_KINDS.filter((k) => !saved.dolda.includes(k.del)).map((k) => `${k.title}: ${saved[k.kind].length || "ingen angiven"}`),
        !saved.dolda.includes("uc") && `Undercentral${saved.ucNr ? `: ${saved.ucNr}` : ""}`,
      ]
        .filter(Boolean)
        .join(" · ")
    : "Fyll i mätarna en gång, så ligger de färdiga i varje ny rapport.";

  return (
    <div style={S.panel}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <div style={S.cardHeading}>Mätare</div>
          <div style={S.rowSub}>{summary}</div>
        </div>
        <button
          type="button"
          style={S.stampBtn}
          className="fk-btn"
          onClick={() => setDraft(draft ? null : matareDraft(org, latest))}
        >
          {draft ? "Avbryt" : saved ? "Ändra mätare" : "Fyll i mätare"}
        </button>
      </div>

      {draft && (
        <form onSubmit={save} style={{ ...S.formStack, margin: "16px 0 0" }}>
          {!saved && latest && (
            <div style={{ ...S.rowSub, margin: 0 }}>Numren är hämtade från {monthLabel(latest.month)}. Kontrollera och spara.</div>
          )}
          <FormSubBox title="Det här läser du av">
            <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 18px" }}>
              {RAPPORTDELAR.map((d) => {
                const off = d.under && !shows(d.under);
                return (
                  <label key={d.id} style={{ ...S.checkRow, minHeight: 36, opacity: off ? 0.5 : 1 }}>
                    <input
                      type="checkbox"
                      style={S.checkbox}
                      disabled={!!off}
                      checked={!off && shows(d.id)}
                      onChange={() => set({ dolda: shows(d.id) ? [...draft.dolda, d.id] : draft.dolda.filter((x) => x !== d.id) })}
                    />
                    {d.label}
                  </label>
                );
              })}
            </div>
          </FormSubBox>

          {METER_KINDS.filter((k) => shows(k.del)).map((k) => (
            <FormSubBox key={k.kind} title={k.title}>
              {draft[k.kind].map((m) => (
                <div key={m.id} style={S.matarRad}>
                  <label style={S.label}>
                    Mätarnummer
                    <input className="fk-input" style={S.input} value={m.nr} onChange={(e) => setRow(k.kind, m.id, "nr", e.target.value)} />
                  </label>
                  <label style={S.label}>
                    Namn
                    <input className="fk-input" style={S.input} value={m.namn} onChange={(e) => setRow(k.kind, m.id, "namn", e.target.value)} placeholder="t.ex. Övre" />
                  </label>
                  <label style={S.label}>
                    Plats
                    <input className="fk-input" style={S.input} value={m.plats} onChange={(e) => setRow(k.kind, m.id, "plats", e.target.value)} placeholder="t.ex. källaren, port 3" />
                  </label>
                  <button
                    type="button"
                    className="fk-btn"
                    style={{ ...S.linkBtn, color: "#A62F1E", minHeight: 44 }}
                    onClick={() => set({ [k.kind]: draft[k.kind].filter((x) => x.id !== m.id) })}
                  >
                    Ta bort
                  </button>
                </div>
              ))}
              <div>
                <button
                  type="button"
                  className="fk-btn"
                  style={{ ...S.secondaryBtnSmall, color: "#86641F", borderColor: "#86641F" }}
                  onClick={() => set({ [k.kind]: [...draft[k.kind], { id: uid(), nr: "", namn: "", plats: "" }] })}
                >
                  {k.add}
                </button>
              </div>
            </FormSubBox>
          ))}

          {shows("uc") && (
            <FormSubBox title="Undercentral">
              <div style={S.formRow} className="fk-form-row">
                <label style={S.label}>
                  Mätarnummer
                  <input className="fk-input" style={S.input} value={draft.ucNr} onChange={(e) => set({ ucNr: e.target.value })} />
                </label>
                <label style={S.label}>
                  Plats
                  <input className="fk-input" style={S.input} value={draft.ucPlats} onChange={(e) => set({ ucPlats: e.target.value })} />
                </label>
              </div>
            </FormSubBox>
          )}

          <div style={{ ...S.rowSub, margin: 0 }}>Har du bytt mätare ändrar du numret här. Tidigare rapporter behåller sitt nummer.</div>
          <div>
            <button type="submit" style={S.addBtn} className="fk-btn">Spara mätare</button>
          </div>
        </form>
      )}
    </div>
  );
}
