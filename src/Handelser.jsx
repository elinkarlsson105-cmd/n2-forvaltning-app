import { useState } from "react";
import { todayISO, fmtDateFull, shiftMonth } from "./datum.js";
import { uid, pctDiff } from "./hjalp.js";
import { dhKpis, reportPrevYear, vantadVarme } from "./energi.js";
import { S } from "./utseende.js";

/* Hur fjärrvärmen låg månaderna efter en händelse, i procent, med vädret borträknat. I
   första hand mot samma månader året innan. Finns de inte jämförs uppvärmningen per graddag
   före och efter. Null tills det finns tillräckligt med månader. Säger inget om orsaken. */
function effektAv(state, allReports, org, handelse) {
  const start = handelse.datum.slice(0, 7);
  const own = allReports.filter((r) => r.orgId === org.id && r.month >= shiftMonth(start, -12) && r.month <= shiftMonth(start, 12));
  const rows = own.map((r) => ({ r, k: dhKpis(state, allReports, org, r) })).filter(({ k }) => k && k.mwh >= 0);
  const after = rows.filter(({ r }) => r.month > start);

  const pairs = after
    .map(({ r, k }) => {
      const y = shiftMonth(r.month, -12) < start ? reportPrevYear(allReports, r) : null;
      return { mwh: k.mwh, want: y && vantadVarme(dhKpis(state, allReports, org, y), k.klimat, r.month) };
    })
    .filter((p) => p.want > 0);
  const sum = (list, key) => list.reduce((a, v) => a + v[key], 0);
  if (pairs.length >= 3) return pctDiff(sum(pairs, "mwh"), sum(pairs, "want"));

  const heated = ({ k }) => k.klimat && k.vv > 0 && k.klimat.faktisk >= 100;
  const a = after.filter(heated).map(({ k }) => k), b = rows.filter(({ r }) => r.month < start).filter(heated).map(({ k }) => k);
  if (a.length < 3 || b.length < 3) return null;
  const perGraddag = sum(b, "uppv") / b.reduce((n, k) => n + k.klimat.faktisk, 0);
  return pctDiff(sum(a, "mwh"), a.reduce((n, k) => n + k.vv + perGraddag * k.klimat.faktisk, 0));
}

/* Åtgärder och händelser som kan förklara förändringar, t.ex. en injustering. */
export function Handelser({ state, setState, allReports, org, actor, notify }) {
  const [form, setForm] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [all, setAll] = useState(false);
  const list = [...(org.handelser || [])].sort((a, b) => b.datum.localeCompare(a.datum));
  const save = (change) =>
    setState((s) => ({
      ...s,
      organizations: s.organizations.map((o) => (o.id === org.id ? { ...o, handelser: change(o.handelser || []) } : o)),
    }));
  const effect = (h) => {
    const pct = effektAv(state, allReports, org, h);
    if (pct == null) return "Före och efter visas när det finns tre månader efter.";
    const size = Math.round(Math.abs(pct));
    return size < 3
      ? "Månaderna efter: ungefär lika mycket värme som före."
      : `Månaderna efter: ${size} % ${pct < 0 ? "mindre" : "mer"} värme, med vädret borträknat.`;
  };
  return (
    <div style={{ borderTop: "1px solid #E8DFCD", marginTop: 14, paddingTop: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: "#5D564B" }}>Händelser</h3>
        {!form && (
          <button type="button" style={{ ...S.linkBtn, minHeight: 38 }} onClick={() => setForm({ datum: todayISO(), text: "" })}>+ Lägg till</button>
        )}
      </div>
      {form && (
        <form
          style={{ display: "grid", gap: 8, marginBottom: 10 }}
          onSubmit={(e) => {
            e.preventDefault();
            save((cur) => [...cur, { id: uid(), datum: form.datum, text: form.text.trim(), av: actor || "Okänd" }]);
            setForm(null);
            notify("Händelsen är sparad");
          }}
        >
          <input className="fk-input" style={S.input} aria-label="Vad gjordes?" placeholder="Vad gjordes? T.ex. injustering av värmen" required pattern=".*\S.*" maxLength={120} autoFocus value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} />
          <input className="fk-input" style={{ ...S.input, maxWidth: 180 }} aria-label="Datum" type="date" required value={form.datum} onChange={(e) => setForm({ ...form, datum: e.target.value })} />
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" className="fk-btn" style={S.addBtn}>Spara händelse</button>
            <button type="button" className="fk-btn" style={S.secondaryBtn} onClick={() => setForm(null)}>Avbryt</button>
          </div>
        </form>
      )}
      {!list.length && !form && <div style={S.rowSub}>Skriv in åtgärder som kan påverka förbrukningen, så ser du före och efter.</div>}
      {(all ? list : list.slice(0, 3)).map((h) => (
        <div key={h.id} style={{ fontSize: 14, padding: "6px 0" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
            <div style={{ minWidth: 0, overflowWrap: "anywhere" }}><strong style={{ fontWeight: 600 }}>{h.text}</strong>, {fmtDateFull(h.datum)}</div>
            <button
              type="button"
              style={{ ...S.linkBtn, padding: 0, flexShrink: 0, color: removing === h.id ? "#A62F1E" : "#5D564B" }}
              aria-label={`Ta bort ${h.text}`}
              onClick={() => {
                if (removing !== h.id) return setRemoving(h.id);
                save((cur) => cur.filter((x) => x.id !== h.id));
                setRemoving(null);
                notify("Händelsen är borttagen");
              }}
              onBlur={() => setRemoving(null)}
            >
              {removing === h.id ? "Ta bort?" : "✕"}
            </button>
          </div>
          <div style={{ color: "#5D564B" }}>{effect(h)}</div>
        </div>
      ))}
      {list.length > 3 && (
        <button type="button" style={S.linkBtn} onClick={() => setAll(!all)}>{all ? "Visa färre" : `Visa alla ${list.length}`}</button>
      )}
    </div>
  );
}
