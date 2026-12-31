import { useState } from "react";
import { todayISO } from "./datum.js";
import { S } from "./utseende.js";

// initial: inköpet som ändras. Utan det skapas ett nytt.
export function PurchaseEntryForm({ initial, knownSuppliers = [], markupPct = 10, onSubmit, onCancel }) {
  const NEW = "__new__";
  const [date, setDate] = useState(initial?.date || todayISO());
  // Listan har varje leverantör en gång, oavsett stora och små bokstäver.
  const sparad = initial ? knownSuppliers.find((s) => s.toLowerCase() === (initial.supplier || "").trim().toLowerCase()) : knownSuppliers[0];
  // Leverantör väljs i rullista av tidigare inskrivna — eller "Ny leverantör".
  const [supplierMode, setSupplierMode] = useState(sparad ? "existing" : "new");
  const [supplierSelect, setSupplierSelect] = useState(sparad || "");
  const [supplierNew, setSupplierNew] = useState("");
  const [article, setArticle] = useState(initial?.article || "");
  const [price, setPrice] = useState(initial ? String(initial.price ?? "") : "");
  const [note, setNote] = useState(initial?.note || "");

  const supplier = supplierMode === "new" ? supplierNew.trim() : supplierSelect;
  const priceNum = Number(price) || 0;
  const withMarkup = Math.round(priceNum * (1 + Number(markupPct || 0) / 100));

  const submit = (e) => {
    e.preventDefault();
    if (!article.trim() || !price) return;
    onSubmit({ date, supplier, article: article.trim(), price: priceNum, note: note.trim() });
  };

  return (
    <form onSubmit={submit} style={S.formPanel}>
      <div style={S.formRow} className="fk-form-row">
        <label style={S.label}>
          Datum
          <input className="fk-input" style={S.input} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <label style={S.label}>
          Leverantör
          {knownSuppliers.length > 0 ? (
            <select
              className="fk-input"
              style={S.input}
              value={supplierMode === "new" ? NEW : supplierSelect}
              onChange={(e) => {
                if (e.target.value === NEW) {
                  setSupplierMode("new");
                } else {
                  setSupplierMode("existing");
                  setSupplierSelect(e.target.value);
                }
              }}
            >
              {knownSuppliers.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
              <option value={NEW}>➕ Ny leverantör…</option>
            </select>
          ) : null}
          {(supplierMode === "new" || knownSuppliers.length === 0) && (
            <input
              className="fk-input"
              style={{ ...S.input, marginTop: knownSuppliers.length > 0 ? 8 : 0 }}
              value={supplierNew}
              onChange={(e) => setSupplierNew(e.target.value)}
              placeholder="t.ex. Ahlsell, Bauhaus, XL-Bygg"
            />
          )}
          <span style={S.hint}>Tidigare leverantörer finns i listan — annars välj "Ny leverantör".</span>
        </label>
      </div>

      <div style={S.formRow} className="fk-form-row">
        <label style={S.label}>
          Artikel / beskrivning
          <input
            className="fk-input"
            style={S.input}
            value={article}
            onChange={(e) => setArticle(e.target.value)}
            placeholder="t.ex. Gräsklipparblad, oljefilter"
            required
          />
        </label>
        <label style={S.label}>
          Inköpspris exkl. moms (kr)
          <input
            className="fk-input"
            style={S.input}
            type="number"
            step={Number.isInteger(Number(initial?.price || 0)) ? "1" : "any"}
            min="0"
            inputMode="numeric"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="0"
            required
          />
          <span style={S.hint}>
            {priceNum > 0
              ? `Faktureras ${withMarkup.toLocaleString("sv-SE")} kr med ${markupPct} % påslag (går att ändra i underlaget).`
              : `Föreningens materialpåslag är ${markupPct} %.`}
          </span>
        </label>
      </div>

      <label style={S.label}>
        Kommentar (valfritt)
        <textarea
          className="fk-input"
          style={{ ...S.input, height: 90, resize: "vertical" }}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder='t.ex. "Inköp för att omhänderta gräsklippning"'
        />
      </label>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="submit" style={S.primaryBtnSmall} className="fk-btn">{initial ? "Spara ändring" : "Spara inköp"}</button>
        {onCancel && (
          <button type="button" style={S.secondaryBtnSmall} className="fk-btn" onClick={onCancel}>Avbryt</button>
        )}
      </div>
    </form>
  );
}
