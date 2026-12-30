import { useState } from "react";
import { S } from "./utseende.js";

export function BasisForm({ suggestedHours, timRader = [], bilRader = [], purchases = [], fixedAmount = 0, markupPct = 10, onSubmit }) {
  // Har tiden loggats både före och efter en prisändring fylls timmarna i per pris.
  const flera = timRader.length > 1;
  const [timmar, setTimmar] = useState(() => (flera ? timRader.map((r) => r.antal) : [suggestedHours]));
  const [note, setNote] = useState("");
  // En rad per ej fakturerat inköp. Default: ta med, fullt pris, påslag på.
  const [purchaseRows, setPurchaseRows] = useState(() =>
    purchases.map((p) => ({
      id: p.id,
      include: true,
      basePrice: String(p.price ?? 0),
      markup: true,
      supplier: p.supplier || "",
      article: p.article || "",
      note: p.note || "",
    }))
  );

  const updateRow = (id, patch) =>
    setPurchaseRows((rows) => rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const lineAmount = (r) => {
    const base = Number(r.basePrice) || 0;
    return r.markup ? Math.round(base * (1 + Number(markupPct || 0) / 100)) : base;
  };

  const includedRows = purchaseRows.filter((r) => r.include);
  const purchaseSum = includedRows.reduce((s, r) => s + lineAmount(r), 0);
  const hoursNum = timmar.reduce((s, h) => s + (Number(h) || 0), 0);
  const includesBil = bilRader.length > 0;
  const bilSumma = bilRader.reduce((s, r) => s + r.antal * r.rate, 0);

  const submit = (e) => {
    e.preventDefault();
    const purchaseLines = includedRows.map((r) => ({
      id: r.id,
      basePrice: Number(r.basePrice) || 0,
      markup: r.markup,
    }));
    // Måste finnas något att fakturera: tid, bil, fast pris eller minst ett inköp.
    if (hoursNum <= 0 && !includesBil && fixedAmount <= 0 && purchaseLines.length === 0) return;
    onSubmit(hoursNum, note, purchaseLines, flera ? timmar.map((h) => Number(h) || 0) : null);
  };

  return (
    <form onSubmit={submit} style={S.formPanel}>
      <div style={S.label}>
        Timmar att fakturera just nu är föreslaget till {suggestedHours} h utifrån ej fakturerade tidrader.
        Justera vid behov, t.ex. för avrundning eller avdrag. Underlaget låses när det sparas.
      </div>
      {flera && (
        <div style={{ ...S.rowSub, color: "#2F6B47" }}>
          Priset har ändrats sedan den första tiden loggades. Varje tidrad får priset som gällde den dagen.
        </div>
      )}
      {fixedAmount > 0 && (
        <div style={{ ...S.rowSub, color: "#2F6B47" }}>
          Fast pris {fixedAmount.toLocaleString("sv-SE")} kr exkl. moms läggs automatiskt till i detta underlag, utan påslag.
        </div>
      )}
      {includesBil && (
        <div style={{ ...S.rowSub, color: "#2F6B47" }}>
          Bil: {bilRader.map((r) => `${r.antal} st á ${r.rate} kr`).join(" och ")} läggs automatiskt till i detta underlag
          ({bilSumma.toLocaleString("sv-SE")} kr).
        </div>
      )}
      <div style={S.formRow} className="fk-form-row">
        {timmar.map((hours, i) => (
        <label key={i} style={S.label}>
          {flera ? `Timmar à ${timRader[i].rate} kr/h` : "Timmar till underlag"}
          <input
            className="fk-input"
            style={S.input}
            type="number"
            step="0.25"
            min="0"
            value={hours}
            onChange={(e) => setTimmar((t) => t.map((h, n) => (n === i ? e.target.value : h)))}
          />
        </label>
        ))}
        <label style={S.label}>
          Kommentar (valfritt)
          <input className="fk-input" style={S.input} value={note} onChange={(e) => setNote(e.target.value)} placeholder="t.ex. avrundat till hel timme" />
        </label>
      </div>

      {purchaseRows.length > 0 && (
        <div style={{ border: "1px solid #DDD2BD", borderRadius: 6, padding: "12px 14px" }}>
          <div style={{ ...S.label, marginBottom: 8 }}>Inköp i underlaget</div>
          <div style={{ ...S.rowSub, marginBottom: 10 }}>
            Alla inköp tas med som standard och räknas upp med föreningens materialpåslag ({markupPct} %).
            Bocka ur "Ta med" för att lämna kvar ett inköp till senare, justera priset, eller bocka ur
            "Räkna upp" för att fakturera ett inköp utan påslag.
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {purchaseRows.map((r) => (
              <div
                key={r.id}
                style={{
                  border: "1px solid #E8DFCD",
                  borderRadius: 6,
                  padding: "10px 12px",
                  background: r.include ? "#FFFCF6" : "#F3ECDD",
                  opacity: r.include ? 1 : 0.65,
                }}
              >
                <label style={{ ...S.checkRow, fontWeight: 600, marginBottom: 6 }}>
                  <input
                    type="checkbox"
                    style={S.checkbox}
                    checked={r.include}
                    onChange={(e) => updateRow(r.id, { include: e.target.checked })}
                  />
                  {r.article || "Inköp"}{r.supplier ? ` · ${r.supplier}` : ""}
                </label>
                {r.note && <div style={{ ...S.rowSub, marginBottom: 6 }}>{r.note}</div>}
                {r.include && (
                  <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                    <label style={{ ...S.adjustRow }}>
                      Pris (kr)
                      <input
                        className="fk-input"
                        style={S.adjustInput}
                        type="number"
                        step="1"
                        min="0"
                        value={r.basePrice}
                        onChange={(e) => updateRow(r.id, { basePrice: e.target.value })}
                      />
                    </label>
                    <label style={S.checkRow}>
                      <input
                        type="checkbox"
                        style={S.checkbox}
                        checked={r.markup}
                        onChange={(e) => updateRow(r.id, { markup: e.target.checked })}
                      />
                      Räkna upp ({markupPct} %)
                    </label>
                    <span style={{ ...S.rowSub, fontWeight: 600, color: "#1C1915" }}>
                      = {lineAmount(r).toLocaleString("sv-SE")} kr
                      {!r.markup && <span style={{ color: "#96600A", fontWeight: 500 }}> · utan påslag</span>}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
          {includedRows.length > 0 && (
            <div style={{ ...S.rowSub, marginTop: 10, fontWeight: 600, color: "#1C1915" }}>
              Inköp totalt i underlaget: {purchaseSum.toLocaleString("sv-SE")} kr
            </div>
          )}
        </div>
      )}

      <button type="submit" style={S.addBtn} className="fk-btn">Spara faktureringsunderlag</button>
    </form>
  );
}
