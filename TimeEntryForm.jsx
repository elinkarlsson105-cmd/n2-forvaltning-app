import { useState } from "react";
import { todayISO } from "../lib/datum.js";
import { S } from "../utseende.js";

export function TimeEntryForm({ initial, onSubmit, onCancel }) {
  const [date, setDate] = useState(initial?.date || todayISO());
  // Övrig tid: strötid som inte hör till ett visst datum. Sparas med tomt datum.
  const [ovrigTid, setOvrigTid] = useState(!!initial && !initial.date);
  const [hours, setHours] = useState(initial ? String(initial.hours ?? "") : "");
  const [note, setNote] = useState(initial?.note || "");

  const submit = (e) => {
    e.preventDefault();
    if (!hours) return;
    onSubmit({ date: ovrigTid ? "" : date, hours: Number(hours), note: note.trim() });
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
