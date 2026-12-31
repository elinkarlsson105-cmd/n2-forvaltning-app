import { todayISO } from "./datum.js";
import { KONTROLLER, attKollaUpp, kommandeAr, manadAr } from "./kontroller.js";
import { S } from "./utseende.js";

// Kontrollerna på föreningskortet. Alla behöver ett svar, men "Vet inte än" räcker.
export function KontrollFalt({ value, onChange }) {
  const satt = (id, falt) => onChange({ ...value, [id]: { ...value[id], ...falt } });
  return (
    <div style={{ border: "1px solid #DDD2BD", borderRadius: 6, padding: "12px 14px" }}>
      <div style={{ ...S.label, marginBottom: 8 }}>Kontroller och datum</div>
      <div style={{ ...S.rowSub, marginBottom: 10 }}>
        Fyll i datumet, så läggs en checklista upp som håller reda på nästa gång. Välj Vet inte än om det behöver kollas upp.
      </div>
      {KONTROLLER.map((k) => {
        const svar = value[k.id];
        return (
          <div key={k.id} style={{ borderTop: "1px solid #E8DFCD", padding: "12px 0" }}>
            <div style={S.formRow} className="fk-form-row">
              <label style={S.label}>
                {k.namn}
                <select className="fk-input" style={S.input} value={svar.val} onChange={(e) => satt(k.id, { val: e.target.value })} required>
                  <option value="">Välj</option>
                  <option value="datum">Datumet är känt</option>
                  <option value="vetinte">Vet inte än</option>
                  <option value="nej">Finns inte i föreningen</option>
                </select>
              </label>
              {svar.val === "datum" && (
                <label style={S.label}>
                  {k.fraga}
                  <input
                    className="fk-input"
                    style={S.input}
                    type="date"
                    aria-label={`${k.namn}: ${k.fraga.toLowerCase()}`}
                    min="2000-01-01"
                    max={k.nasta ? undefined : todayISO()}
                    value={svar.datum}
                    onChange={(e) => satt(k.id, { datum: e.target.value })}
                    required
                  />
                  <span style={S.hint}>{k.hjalp}</span>
                </label>
              )}
              {svar.val === "datum" && k.varten && (
                <label style={S.label}>
                  Typ av ventilation
                  <select className="fk-input" style={S.input} value={svar.vart} onChange={(e) => satt(k.id, { vart: Number(e.target.value) || "" })} required>
                    <option value="">Välj</option>
                    {k.varten.map((v) => (
                      <option key={v.ar} value={v.ar}>{v.text}</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Föreningar där något datum saknas, överst under Checklistor.
export function KollaUpp({ orgs, onOpen }) {
  const saknar = orgs.map((o) => ({ o, lista: attKollaUpp(o) })).filter((x) => x.lista.length > 0);
  if (saknar.length === 0) return null;
  return (
    <div style={{ ...S.formSubBox, marginBottom: 14, alignItems: "stretch" }}>
      <div style={{ fontWeight: 600, fontSize: 14 }}>Kolla upp när de här gjordes senast</div>
      {saknar.map(({ o, lista }) => (
        <div key={o.id} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span style={{ fontSize: 14 }}>{o.name}: {lista.map((k) => k.kort).join(", ")}</span>
          <button type="button" style={S.linkBtn} className="fk-btn" onClick={() => onOpen(o.id)} aria-label={`Fyll i datum för ${o.name}`}>Fyll i datum</button>
        </div>
      ))}
    </div>
  );
}

// Vad som ska göras framöver, år för år.
export function KommandeKontroller({ poster, namnFor, oppen }) {
  const ar = kommandeAr(poster);
  if (ar.length === 0) return null;
  return (
    <details open={oppen} style={{ ...S.checklistCard, marginBottom: 14 }}>
      <summary style={{ ...S.taskCardTitle, cursor: "pointer" }}>Kommande kontroller</summary>
      {ar.map((a) => (
        <div key={a.ar} style={{ marginTop: 12 }}>
          <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 2 }}>{a.ar}</div>
          {a.rader.map((r) => (
            <div key={r.tmpl.id + r.dag} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", columnGap: 12, padding: "5px 0", borderTop: "1px solid #E8DFCD", fontSize: 14 }}>
              <span>{r.tmpl.title}{namnFor ? <span style={{ color: "#5D564B" }}> · {namnFor(r.tmpl.propertyId)}</span> : null}</span>
              <span style={{ color: r.sen ? "#A62F1E" : "#5D564B", fontWeight: r.sen ? 600 : 400 }}>{r.sen ? "Försenad, " : "Senast i "}{manadAr(r.dag)}</span>
            </div>
          ))}
        </div>
      ))}
    </details>
  );
}
