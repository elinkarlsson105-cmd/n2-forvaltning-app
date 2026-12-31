import { useState } from "react";
import { S } from "./utseende.js";

// Rättar en orders uppgifter. Har ordern ett underlag är kategori och förening
// låsta, eftersom priset och mottagaren i underlaget bygger på dem.
export function OrderUppgifter({ order, properties, harUnderlag, onSubmit, onCancel }) {
  const [title, setTitle] = useState(order.title || "");
  const [description, setDescription] = useState(order.description || "");
  const [priceCategory, setPriceCategory] = useState(order.priceCategory || "FA");
  const [propertyId, setPropertyId] = useState(order.propertyId);
  const val = [...properties].sort((a, b) => (a.name || "").localeCompare(b.name || "", "sv"));

  const submit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSubmit({
      title: title.trim(),
      description: description.trim(),
      ...(harUnderlag ? {} : { priceCategory, propertyId }),
    });
  };

  return (
    <form onSubmit={submit} style={{ ...S.formPanel, marginBottom: 18 }} aria-label="Ändra uppgifter">
      <label style={S.label}>
        Rubrik
        <input className="fk-input" style={S.input} value={title} onChange={(e) => setTitle(e.target.value)} required />
      </label>
      <div style={S.formRow} className="fk-form-row">
        <label style={S.label}>
          Kategori
          <select className="fk-input" style={S.input} value={priceCategory} onChange={(e) => setPriceCategory(e.target.value)} disabled={harUnderlag}>
            <option value="FA">FA</option>
            <option value="TEK">TEK</option>
          </select>
        </label>
        <label style={S.label}>
          Förening
          <select className="fk-input" style={S.input} value={propertyId} onChange={(e) => setPropertyId(e.target.value)} disabled={harUnderlag}>
            {val.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
      </div>
      {harUnderlag && (
        <div style={{ ...S.rowSub, marginTop: 0 }}>
          Kategori och förening är låsta eftersom ordern har ett faktureringsunderlag.
        </div>
      )}
      <label style={S.label}>
        Beskrivning
        <textarea className="fk-input" style={{ ...S.input, height: 110, resize: "vertical" }} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="submit" style={S.primaryBtnSmall} className="fk-btn">Spara uppgifter</button>
        <button type="button" style={S.secondaryBtnSmall} className="fk-btn" onClick={onCancel}>Avbryt</button>
      </div>
    </form>
  );
}
