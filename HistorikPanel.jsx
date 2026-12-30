import { useState } from "react";
import { todayISO, monthLabel, shiftMonth } from "../lib/datum.js";
import { parseNum } from "../lib/hjalp.js";
import { S } from "../utseende.js";
import { orgReports } from "./rapporter.js";

const HISTORIK_FALT = [
  ["mwh", "Fjärrvärme MWh"],
  ["m3", "Flöde m³"],
  ["water", "Vatten m³"],
  ["el", "El kWh"],
];

// Förbrukning från tiden före egna avläsningar. Flera rutor kan klistras in på en
// gång från Excel, nedåt och åt höger från den markerade rutan.
export function HistorikPanel({ state, org, onSave }) {
  const [draft, setDraft] = useState(null); // null = stängd
  const [years, setYears] = useState(1);
  const saved = org.historik || {};
  const count = Object.keys(saved).length;
  const first = orgReports(state, org).at(-1)?.month || (org.startDatum || todayISO()).slice(0, 7);
  const oldest = Object.keys(saved).sort()[0];
  const wanted = shiftMonth(first, -12 * years);
  const from = oldest && oldest < wanted ? oldest : wanted;
  const months = [];
  for (let ym = from; ym <= first; ym = shiftMonth(ym, 1)) months.push(ym);
  Object.keys(saved).filter((ym) => ym > first).sort().forEach((ym) => months.push(ym));

  const text = (ym, key) => draft[ym]?.[key] ?? (saved[ym]?.[key] ?? "").toString().replace(".", ",");
  const bad = !!draft && Object.values(draft).some((row) => Object.values(row).some((v) => v.trim() !== "" && parseNum(v) == null));

  const paste = (e, row, col) => {
    const cells = e.clipboardData.getData("text").replace(/\r/g, "").replace(/\n$/, "").split("\n").map((l) => l.split("\t"));
    if (cells.length === 1 && cells[0].length === 1) return;
    e.preventDefault();
    const next = { ...draft };
    cells.forEach((line, i) =>
      line.forEach((v, j) => {
        const ym = months[row + i], key = HISTORIK_FALT[col + j]?.[0];
        if (ym && key) next[ym] = { ...next[ym], [key]: v.trim() };
      })
    );
    setDraft(next);
  };

  const save = () => {
    const historik = {};
    months.forEach((ym) => {
      const row = {};
      HISTORIK_FALT.forEach(([key]) => {
        const v = parseNum(text(ym, key));
        if (v != null) row[key] = v;
      });
      if (Object.keys(row).length) historik[ym] = row;
    });
    onSave(historik);
    setDraft(null);
  };

  return (
    <div style={{ ...S.checklistCard, marginBottom: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <div style={{ flex: "1 1 260px" }}>
          <div style={S.cardHeading}>Historik</div>
          <div style={{ ...S.rowSub, marginTop: 2 }}>
            {count ? `Ifylld för ${count} ${count === 1 ? "månad" : "månader"}.` : "För föreningar ni tar över. Fyll i tidigare förbrukning, så går det att jämföra med i fjol från start."}
          </div>
        </div>
        <button type="button" style={S.stampBtn} className="fk-btn" onClick={() => setDraft(draft ? null : {})}>
          {draft ? "Avbryt" : count ? "Visa/redigera" : "Fyll i historik"}
        </button>
      </div>
      {draft && (
        <div style={{ marginTop: 12 }}>
          <p style={{ ...S.rowSub, margin: "0 0 10px" }}>
            Skriv månadens förbrukning från leverantören, inte mätarställningen. Du kan klistra in flera rutor från Excel. Lämna tomt det du inte har.
            Månader som redan är klarmarkerade ändras inte.
          </p>
          <button type="button" style={S.linkBtn} className="fk-btn" onClick={() => setYears(years + 1)}>Visa ett år till bakåt</button>
          <div style={{ overflowX: "auto", marginTop: 6 }}>
            <table style={{ borderCollapse: "collapse", fontSize: 13, width: "100%" }}>
              <thead>
                <tr style={{ textAlign: "left", color: "#5D564B" }}>
                  <th style={{ padding: "4px 8px 4px 0" }}>Månad</th>
                  {HISTORIK_FALT.map(([key, label]) => <th key={key} style={{ padding: "4px 6px" }}>{label}</th>)}
                </tr>
              </thead>
              <tbody>
                {months.map((ym, row) => (
                  <tr key={ym} style={{ borderTop: "1px solid #DDD2BD" }}>
                    <td style={{ padding: "4px 8px 4px 0", whiteSpace: "nowrap" }}>{monthLabel(ym)}</td>
                    {HISTORIK_FALT.map(([key, label], col) => {
                      const v = text(ym, key);
                      const wrong = v.trim() !== "" && parseNum(v) == null;
                      return (
                        <td key={key} style={{ padding: "4px 6px" }}>
                          <input
                            className="fk-input"
                            style={{ ...S.input, minWidth: 80, maxWidth: 120, padding: "6px 8px", ...(wrong ? { borderColor: "#A62F1E" } : {}) }}
                            inputMode="decimal"
                            aria-label={`${label} ${monthLabel(ym)}`}
                            aria-invalid={wrong || undefined}
                            value={v}
                            onChange={(e) => setDraft({ ...draft, [ym]: { ...draft[ym], [key]: e.target.value } })}
                            onPaste={(e) => paste(e, row, col)}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, marginTop: 12 }}>
            <button type="button" style={{ ...S.addBtn, opacity: bad ? 0.5 : 1 }} className="fk-btn" disabled={bad} onClick={save}>Spara historik</button>
            {bad && <span style={{ fontSize: 13, color: "#A62F1E" }}>De röda rutorna måste vara siffror.</span>}
          </div>
        </div>
      )}
    </div>
  );
}
