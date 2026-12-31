import { FONT_IMPORT, S } from "./utseende.js";

const NAMN = {
  billableOrders: ["order", "ordrar"],
  billableTimeEntries: ["tidrad", "tidrader"],
  billablePurchases: ["inköp", "inköp"],
  invoiceBasis: ["faktureringsunderlag", "faktureringsunderlag"],
  issues: ["ärende", "ärenden"],
  checklistRuns: ["avprickning i checklista", "avprickningar i checklistor"],
  checklistTemplates: ["checklista", "checklistor"],
  utilityReports: ["driftrapport", "driftrapporter"],
  organizations: ["förening", "föreningar"],
};

// Hur många rader av varje slag som lagts till, ändrats eller tagits bort.
function innehall({ bas, mitt }) {
  return Object.entries(NAMN).flatMap(([lista, [en, flera]]) => {
    const fore = new Map((bas[lista] || []).map((x) => [x.id, JSON.stringify(x)]));
    let antal = 0;
    (mitt[lista] || []).forEach((x) => {
      if (fore.get(x.id) !== JSON.stringify(x)) antal += 1;
      fore.delete(x.id);
    });
    antal += fore.size;
    return antal ? [`${antal} ${antal === 1 ? en : flera}`] : [];
  });
}

// Visas när appen öppnas och något från förra gången aldrig hann sparas.
export function OsparatRuta({ andringar, onSpara, onSlang }) {
  return (
    <div style={S.loadingScreen}>
      <style>{FONT_IMPORT}</style>
      <div role="dialog" aria-label="Osparade ändringar" style={{ fontFamily: "Inter, sans-serif", color: "#1C1915", maxWidth: 420, padding: "0 20px", lineHeight: 1.5 }}>
        <h2 style={{ ...S.sectionTitle, marginTop: 0 }}>Något hann inte sparas förra gången</h2>
        <ul style={{ paddingLeft: 20, margin: "8px 0" }}>
          {andringar.map((a) => (
            <li key={a.id}>
              {new Date(a.tid).toLocaleString("sv-SE", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}
              {": "}
              {innehall(a).join(", ") || "ändringar"}
            </li>
          ))}
        </ul>
        <p style={{ fontSize: 14 }}>Det finns kvar på den här enheten. Vill du spara det nu?</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
          <button type="button" style={S.primaryBtn} className="fk-btn" onClick={onSpara}>Spara nu</button>
          <button type="button" style={S.secondaryBtn} className="fk-btn" onClick={onSlang}>Ta bort det</button>
        </div>
      </div>
    </div>
  );
}
