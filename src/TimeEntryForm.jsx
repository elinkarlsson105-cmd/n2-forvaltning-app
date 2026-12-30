import { useState } from "react";
import { todayISO } from "./datum.js";
import { S } from "./utseende.js";

// bilPaOrder: bilar som ligger direkt på ordern och kan flyttas till den här tidraden.
export function TimeEntryForm({ initial, bilRateVid, bilPaOrder = 0, onSubmit, onCancel }) {
  const [date, setDate] = useState(initial?.date || todayISO());
  // Övrig tid: strötid som inte hör till ett visst datum. Sparas med tomt datum.
  const [ovrigTid, setOvrigTid] = useState(!!initial && !initial.date);
  const [hours, setHours] = useState(initial ? String(initial.hours ?? "") : "");
  const [note, setNote] = useState(initial?.note || "");
  const [bil, setBil] = useState(initial ? Number(initial.bil || 0) : bilPaOrder);
  const flyttas = Math.min(bilPaOrder, Math.max(0, bil - Number(initial?.bil || 0)));

  const submit = (e) => {
    e.preventDefault();
    if (!hours) return;
    onSubmit({ date: ovrigTid ? "" : date, hours: Number(hours), note: note.trim(), bil });
  };

  return (
    <form onSubmit={submit} style={S.formPanel}>
      <div style={S.formRow} className="fk-form-row">
        <label style={S.label}>
          Datum
          <input className="fk-input" style={S.input} type="date" value={ovrigTid ? "" : date} onChange={(e) => setDate(e.target.value)} disabled={ovrigTid} />
        </label>
        <label style={S.label}>
          Timmar
          <input
            className="fk-input"
            style={S.input}
            type="number"
            step={Number.isInteger(Number(initial?.hours || 0) * 4) ? "0.25" : "any"}
            min="0"
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            placeholder="t.ex. 2.5"
            required
          />
        </label>
      </div>
      <label style={S.checkRow}>
        <input
          type="checkbox"
          checked={ovrigTid}
          onChange={(e) => {
            setOvrigTid(e.target.checked);
            if (!e.target.checked && !date) setDate(todayISO());
          }}
          style={S.checkbox}
        />
        Övrig tid, utan datum
      </label>
      <div style={S.bilRow}>
        <label style={S.checkRow}>
          <input type="checkbox" checked={bil > 0} onChange={(e) => setBil(e.target.checked ? Math.max(1, bilPaOrder) : 0)} style={S.checkbox} />
          Bil vid besöket ({bilRateVid(ovrigTid ? "" : date)} kr/st)
        </label>
        {bil > 0 && (
          <div style={S.bilStepper}>
            <button type="button" onClick={() => setBil((n) => Math.max(1, n - 1))} style={S.bilStepBtn} aria-label="Färre bilar">−</button>
            <span style={S.bilCount}>{bil} {bil === 1 ? "bil" : "bilar"}</span>
            <button type="button" onClick={() => setBil((n) => n + 1)} style={S.bilStepBtn} aria-label="Fler bilar">+</button>
          </div>
        )}
      </div>
      {flyttas > 0 && (
        <div style={{ ...S.rowSub, marginTop: 0 }}>
          {flyttas === 1 ? "Den generella bilen" : `${flyttas} generella bilar`} på ordern flyttas hit och räknas inte dubbelt.
        </div>
      )}
      <label style={S.label}>
        Anteckning
        <textarea
          className="fk-input"
          style={{ ...S.input, height: 110, resize: "vertical" }}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Vad gjordes? Bra att dokumentera medan du är på plats."
        />
      </label>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="submit" style={S.primaryBtnSmall} className="fk-btn">{initial ? "Spara ändring" : "Spara tid"}</button>
        {onCancel && (
          <button type="button" style={S.secondaryBtnSmall} className="fk-btn" onClick={onCancel}>Avbryt</button>
        )}
      </div>
    </form>
  );
}
