import { useState } from "react";
import { todayISO, MANADSNAMN, CHECKLIST_INTERVALS, INTERVAL_NAMES } from "../lib/datum.js";
import { VART_AR, nastaForslag } from "../lib/checklistor.js";
import { S } from "../utseende.js";

export function NarValj({ value, onChange, baraAr, senastGjord }) {
  const iAr = Number(todayISO().slice(0, 4));
  const val = value.senastManad ? "senast" : value.dagsberoende ? "dagar" : value.interval || "vecka";
  const byt = (v) =>
    onChange({
      interval: v === "senast" || v === "dagar" ? "år" : v,
      senastManad: v === "senast" ? value.senastManad || 10 : null,
      senastVartAr: v === "senast" ? value.senastVartAr || 1 : null,
      senastFran: null,
      dagsberoende: v === "dagar",
      dagintervall: v === "dagar" ? value.dagintervall || 365 : null,
    });
  const valtAr = val === "senast" ? value.senastFran || nastaForslag(value, senastGjord) : null;
  const ar = [...new Set([...Array.from({ length: 11 }, (_, i) => iAr + i), ...(valtAr ? [valtAr] : [])])].sort();
  return (
    <div style={S.formRow} className="fk-form-row">
      <label style={S.label}>
        När ska den göras?
        <select className="fk-input" style={S.input} value={val} onChange={(e) => byt(e.target.value)}>
          {(baraAr ? ["år"] : CHECKLIST_INTERVALS).map((iv) => (
            <option key={iv} value={iv}>{INTERVAL_NAMES[iv]}</option>
          ))}
          <option value="senast">Senast en viss månad</option>
          <option value="dagar">Ett antal dagar efter förra gången</option>
        </select>
      </label>
      {val === "senast" ? (
        <>
          <label style={S.label}>
            Hur ofta?
            <select
              className="fk-input"
              style={S.input}
              value={value.senastVartAr || 1}
              onChange={(e) => onChange({ ...value, senastVartAr: Number(e.target.value), senastFran: null })}
            >
              {Object.entries(VART_AR).map(([n, namn]) => (
                <option key={n} value={n}>{namn}</option>
              ))}
            </select>
          </label>
          <label style={S.label}>
            Senast i
            <select
              className="fk-input"
              style={S.input}
              value={value.senastManad}
              onChange={(e) => onChange({ ...value, senastManad: Number(e.target.value) })}
            >
              {MANADSNAMN.map((m, i) => (
                <option key={m} value={i + 1}>{m}</option>
              ))}
            </select>
          </label>
          <label style={S.label}>
            Nästa gång
            <select className="fk-input" style={S.input} value={valtAr} onChange={(e) => onChange({ ...value, senastFran: Number(e.target.value) })}>
              {ar.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <span style={S.hint}>Listan räknas som försenad först när den tiden har passerat.</span>
          </label>
        </>
      ) : val === "dagar" ? (
        <label style={S.label}>
          Antal dagar
          <input
            className="fk-input"
            type="number"
            min={baraAr ? 150 : 1}
            style={S.input}
            value={value.dagintervall ?? ""}
            onChange={(e) => onChange({ ...value, dagintervall: e.target.value })}
          />
          <span style={S.hint}>365 är ett år, 180 ett halvår.</span>
        </label>
      ) : (
        <div />
      )}
    </div>
  );
}
// Fälten som sparas på checklistan.
export const narFalt = (v, senastGjord) => ({
  interval: v.interval || "vecka",
  dagsberoende: !!v.dagsberoende,
  dagintervall: v.dagsberoende ? Number(v.dagintervall) : null,
  senastManad: v.senastManad || null,
  senastVartAr: v.senastManad ? v.senastVartAr || 1 : null,
  senastFran: v.senastManad ? v.senastFran || nastaForslag(v, senastGjord) : null,
  senastGjordDa: v.senastManad ? senastGjord || null : null,
});
export const narOk = (v, baraAr) => !v.dagsberoende || Number(v.dagintervall) >= (baraAr ? 150 : 1);

// Fyll i föreningens startdatum direkt under Checklistor.
export function StartDatumRad({ org, onSave }) {
  const [datum, setDatum] = useState("");
  return (
    <div style={{ ...S.formSubBox, marginBottom: 14, alignItems: "flex-start" }}>
      <label style={S.label}>
        När började ni förvalta {org.name}?
        <input className="fk-input" style={S.input} type="date" value={datum} onChange={(e) => setDatum(e.target.value)} />
        <span style={S.hint}>Checklistorna räknas från den dagen. Datumet sparas som startdatum på föreningskortet.</span>
      </label>
      <button style={S.secondaryBtnSmall} className="fk-btn" disabled={datum < "2000-01-01"} onClick={() => onSave(datum)}>
        Spara startdatum
      </button>
    </div>
  );
}
