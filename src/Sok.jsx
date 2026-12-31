import { useState } from "react";
import { fmtDateFull } from "./datum.js";
import { gillSokning, sok } from "./sok.js";
import { harHalvskrivet } from "./halvskrivet.js";
import { STATUS_COLORS } from "./konstanter.js";
import { S } from "./utseende.js";
import { EmptyNote } from "./gemensamt.jsx";

const ANTAL = 15;
const FLIKNAMN = { arenden: "Ärenden", felanmalan: "Felanmälan", tillaggstjanst: "Tilläggstjänster", debitering: "Debitering" };
const FARG = { gul: "#96600A", gron: "#2F6B47", rod: "#A62F1E" };

// Sökruta överst i appen. Söker i alla föreningar, oavsett vilken som är vald.
export function Sok({ state, billing, onOppna }) {
  const [text, setText] = useState("");
  const [visaAlla, setVisaAlla] = useState(false);
  const [fraga, setFraga] = useState(null); // träff som väntar på svar om det halvskrivna
  const traffar = sok(state, text);
  const harUnderlag = (id) => (state.invoiceBasis || []).some((b) => b.orderId === id);

  const byt = (v) => {
    setText(v);
    setVisaAlla(false);
    setFraga(null);
  };

  // Klara ordrar med något att fakturera, eller med underlag, öppnas i Debitering.
  const flikFor = ({ sort, post }) => {
    if (sort === "arende") return "arenden";
    const debitering = post.status === "Klar" && !post.cancelled && (billing.harAttFakturera(post.id) || harUnderlag(post.id));
    return debitering ? "debitering" : post.type;
  };

  const status = ({ sort, post }) => {
    if (sort === "arende") return { text: post.status, stil: STATUS_COLORS[post.status] };
    const [t, farg] = post.cancelled
      ? ["Makulerad", FARG.rod]
      : post.status !== "Klar"
      ? ["Pågår", FARG.gul]
      : billing.harAttFakturera(post.id)
      ? ["Att fakturera", FARG.gul]
      : harUnderlag(post.id)
      ? ["Fakturerat", FARG.gron]
      : ["Klar", FARG.gron];
    return { text: t, stil: { background: farg, color: "#FFFFFF", borderColor: farg } };
  };

  const oppna = (t, anda) => {
    const flik = flikFor(t);
    // Ordern öppnas i flikens egen vy, och då försvinner det som är halvskrivet där.
    if (!anda && flik !== "arenden" && harHalvskrivet(document.querySelector(`[data-flik="${flik}"]`))) {
      setFraga(t.post.id);
      return;
    }
    byt("");
    onOppna({ flik, id: t.post.id, propertyId: t.post.propertyId });
  };

  return (
    <div style={{ marginBottom: 20 }} className="fk-no-print">
      <div style={{ display: "flex", gap: 8, maxWidth: 560 }}>
        <input
          type="text"
          enterKeyHint="search"
          className="fk-input"
          style={S.input}
          value={text}
          onChange={(e) => byt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") byt("");
            if (e.key === "Enter" && traffar.length > 0) oppna(traffar[0]);
          }}
          placeholder="Sök ordernummer, adress eller namn"
          aria-label="Sök bland ordrar och ärenden"
        />
        {text && (
          <button type="button" style={S.secondaryBtn} className="fk-btn" onClick={() => byt("")}>
            Rensa
          </button>
        )}
      </div>

      {gillSokning(text) && (
        <div style={{ marginTop: 12 }} role="region" aria-label="Sökresultat">
          <div style={{ ...S.rowSub, marginBottom: 8 }} aria-live="polite">
            {traffar.length === 1 ? "1 träff" : `${traffar.length} träffar`} i alla föreningar
          </div>
          {traffar.length === 0 && <EmptyNote text="Hittade inget. Prova ett annat ord eller bara en del av det." />}
          <div style={{ ...S.checklistStack, gap: 8 }}>
            {(visaAlla ? traffar : traffar.slice(0, ANTAL)).map((t) => {
              const st = status(t);
              const { post } = t;
              return (
                <div key={`${t.sort}-${post.id}`} style={S.issueCard}>
                  <button
                    type="button"
                    className="fk-btn"
                    onClick={() => oppna(t)}
                    style={{ ...S.issueRow, width: "100%", background: "transparent", border: "none", padding: 0, textAlign: "left", color: "inherit" }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={S.issueTitle}>
                        {t.nr && <span style={S.orderNumberTag}>#{t.nr}</span>} {post.title}
                        <span style={S.propertyTag}>{t.forening}</span>
                      </div>
                      <div style={S.issueMeta}>
                        {[
                          t.sort === "arende" ? "Ärende" : post.type === "felanmalan" ? "Felanmälan" : "Tilläggstjänst",
                          t.datum && fmtDateFull(t.datum),
                          post.reporterAddress,
                          post.reporterName,
                        ].filter(Boolean).join(" · ")}
                      </div>
                    </div>
                    <span style={{ ...S.statusPill, ...st.stil, whiteSpace: "nowrap" }}>{st.text}</span>
                  </button>
                  {fraga === post.id && (
                    <div style={S.issueDetails} role="alert">
                      <div style={{ ...S.rowSub, marginTop: 0 }}>
                        Du har något halvskrivet i {FLIKNAMN[flikFor(t)]}. Det försvinner om du öppnar den här ordern.
                      </div>
                      <div style={{ display: "flex", gap: 14, marginTop: 8, flexWrap: "wrap", alignItems: "center" }}>
                        <button type="button" style={S.primaryBtnSmall} className="fk-btn" onClick={() => oppna(t, true)}>
                          Öppna ändå
                        </button>
                        <button type="button" style={S.linkBtn} className="fk-btn" onClick={() => setFraga(null)}>
                          Avbryt
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {!visaAlla && traffar.length > ANTAL && (
            <button type="button" style={{ ...S.linkBtn, marginTop: 10 }} className="fk-btn" onClick={() => setVisaAlla(true)}>
              Visa alla {traffar.length}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
