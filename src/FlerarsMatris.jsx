import React from "react";
import { fmtNum } from "./hjalp.js";
import { dhEffective, dhKpis } from "./energi.js";
import { S } from "./utseende.js";

/* Nyckeltalspanel + avvikelser för den senaste månaden med fjärrvärmedata. */
/* Flerårsöversikt i samma uppställning som den klassiska Excelmallen:
   år sida vid sida, per månad: omräknad förbrukning till normalår (MWh),
   avläst förbrukning flöde (m³), Q/W och kWh/m² — med årssummor längst ner.
   "Omräknad till normalår" hämtas automatiskt från graddagsserien; saknas
   graddagar för en månad visas faktisk förbrukning markerad med *. */
export function FlerarsMatris({ state, allReports, org }) {
  const rows = allReports.filter((r) => r.orgId === org.id && dhEffective(allReports, r) != null);
  const years = [...new Set(rows.map((r) => r.month.slice(0, 4)))].sort().reverse().slice(0, 3);
  if (years.length === 0) return null;

  const MONTHS_SHORT = ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
  const get = (yy, mi) => {
    const r = rows.find((x) => x.month === `${yy}-${String(mi + 1).padStart(2, "0")}`);
    return r ? dhKpis(state, allReports, org, r) : null;
  };

  const td = { padding: "3px 8px", textAlign: "right", whiteSpace: "nowrap", fontSize: 12 };
  const groupBorder = { borderLeft: "1px solid #DDD2BD" };
  const th = { ...td, color: "#5D564B", fontWeight: 600 };

  // Årssummor: omräknad energi summeras; Q/W för året = totalt flöde /
  // total FAKTISK energi (fysiskt mått); kWh/m² på omräknad energi.
  const totals = years.map((yy) => {
    let korr = 0, faktMedFlode = 0, m3 = 0, kwhm2 = 0, any = false, starred = false;
    for (let mi = 0; mi < 12; mi++) {
      const k = get(yy, mi);
      if (!k) continue;
      any = true;
      // Q/W räknas bara på månader där både energi och flöde finns.
      if (k.m3 != null) faktMedFlode += k.mwh || 0;
      kwhm2 += k.kwhm2Korr ?? k.kwhm2 ?? 0;
      m3 += k.m3 || 0;
      if (k.korr != null) korr += k.korr;
      else {
        korr += k.mwh || 0;
        starred = true;
      }
    }
    return {
      any,
      starred,
      korr,
      m3,
      qw: faktMedFlode > 0 && m3 > 0 ? m3 / faktMedFlode : null,
      kwhm2: kwhm2 > 0 ? kwhm2 : null,
    };
  });

  return (
    <div style={{ ...S.checklistCard, marginBottom: 14, overflowX: "auto" }}>
      <div style={{ ...S.cardHeading, marginBottom: 8 }}>Flerårsöversikt — fjärrvärme</div>
      <table style={{ borderCollapse: "collapse", width: "100%" }}>
        <thead>
          <tr>
            <th style={{ ...th, textAlign: "left" }}></th>
            {years.map((yy) => (
              <th key={yy} colSpan={4} style={{ ...th, ...groupBorder, textAlign: "center", fontSize: 13 }}>
                {yy}
              </th>
            ))}
          </tr>
          <tr>
            <th style={{ ...th, textAlign: "left" }}>Månad</th>
            {years.map((yy) => (
              <React.Fragment key={yy}>
                <th style={{ ...th, ...groupBorder }} title="Omräknad förbrukning till normalår">MWh norm.</th>
                <th style={th} title="Avläst förbrukning, flöde">m³</th>
                <th style={th}>Q/W</th>
                <th style={th} title="Omräknad förbrukning ger kWh/m²">kWh/m²</th>
              </React.Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {MONTHS_SHORT.map((mn, mi) => (
            <tr key={mn} style={{ borderTop: "1px solid #E8DFCD" }}>
              <td style={{ ...td, textAlign: "left", fontWeight: 600 }}>{mn}</td>
              {years.map((yy) => {
                const k = get(yy, mi);
                return (
                  <React.Fragment key={yy}>
                    <td style={{ ...td, ...groupBorder }}>
                      {k ? (k.korr != null ? fmtNum(k.korr, 0) : `${fmtNum(k.mwh, 0)}*`) : ""}
                    </td>
                    <td style={td}>{k && k.m3 != null ? fmtNum(k.m3, 0) : ""}</td>
                    <td style={td}>{k && k.qw != null ? fmtNum(k.qw, 0) : ""}</td>
                    <td style={td}>{k ? (k.kwhm2Korr != null ? fmtNum(k.kwhm2Korr) : k.kwhm2 != null ? `${fmtNum(k.kwhm2)}*` : "") : ""}</td>
                  </React.Fragment>
                );
              })}
            </tr>
          ))}
          <tr style={{ borderTop: "2px solid #DDD2BD", fontWeight: 700 }}>
            <td style={{ ...td, textAlign: "left" }}>Summa</td>
            {years.map((yy, i) => {
              const t = totals[i];
              return (
                <React.Fragment key={yy}>
                  <td style={{ ...td, ...groupBorder }}>{t.any ? `${fmtNum(t.korr, 0)}${t.starred ? "*" : ""}` : ""}</td>
                  <td style={td}>{t.any && t.m3 > 0 ? fmtNum(t.m3, 0) : ""}</td>
                  <td style={td}>{t.qw != null ? fmtNum(t.qw, 0) : ""}</td>
                  <td style={td}>{t.kwhm2 != null ? fmtNum(t.kwhm2, 0) : ""}</td>
                </React.Fragment>
              );
            })}
          </tr>
        </tbody>
      </table>
      <div style={{ ...S.rowSub, marginTop: 8 }}>
        "MWh norm." = förbrukningen omräknad till normalår via graddagsserien (endast uppvärmningsdelen korrigeras — varmvattnets bastal hålls utanför). * = faktisk förbrukning,
        graddagar saknas för månaden — fyll i dem under Inställningar så räknas kolumnen om automatiskt.
        Q/W för året beräknas på totalt flöde mot total faktisk energi.
      </div>
    </div>
  );
}
