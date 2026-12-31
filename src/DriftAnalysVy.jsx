import { useState } from "react";
import { todayISO, fmtDate, monthLabel, shiftMonth, thisMonthISO, monthShort, monthName } from "./datum.js";
import { pctDiff, fmtNum, fmtPct } from "./hjalp.js";
import {
  klimatForMonth,
  manadstemp,
  fmtTemp,
  reportPrevYear,
  dhKpis,
  vantadVarme,
  withHistory,
  dT,
} from "./energi.js";
import { S } from "./utseende.js";
import { EmptyNote } from "./gemensamt.jsx";
import { FlerarsMatris } from "./FlerarsMatris.jsx";
import { orgReports } from "./rapporter.js";
import { MonthSelect } from "./DriftGuide.jsx";
import { riktvarden } from "./riktvarden.js";
import { Handelser } from "./Handelser.jsx";
import { graddagarAttTaMed, medGraddagar, saknarGraddagar } from "./klarmarkera.js";
import {
  niceStep,
  chartAxis,
  CHART_NOW,
  CHART_BEFORE,
  CHART_TEMP,
  CHART_BAR,
  mediaRows,
  driftSvar,
  monthFindings,
} from "./analys.js";

// Senaste 12 månaderna mot året innan. Förbrukning visas som en stapel per månad, så att
// den inte ser ut att läggas ihop över tid. Avkylningen är ett läge och visas som linje. Peka eller tryck för att läsa av en månad.
function CompareChart({ item }) {
  const { points, unit, snitt } = item;
  const [hover, setHover] = useState(null);
  const W = 420, H = 190, L = 44, R = 12, T = 22, B = 24;
  const axis = chartAxis(points);
  const bars = unit !== "°C";
  const slot = (W - L - R) / points.length;
  const x = (i) => L + (i + 0.5) * slot;
  const y = (v) => T + (1 - (v - axis.min) / (axis.max - axis.min)) * (H - T - B);
  const path = (key) => {
    let pen = false;
    return points.map((p, i) => {
      if (p[key] == null) { pen = false; return ""; }
      const cmd = `${pen ? "L" : "M"}${x(i).toFixed(1)} ${y(p[key]).toFixed(1)}`;
      pen = true;
      return cmd;
    }).join("");
  };
  const i = hover ?? points.length - 1;
  const p = points[i];
  const val = (v) => (v == null ? "saknas" : `${fmtNum(v, Math.abs(v) < 100 ? 1 : 0)} ${unit}`);
  const hasBefore = points.some((q) => q.before != null);
  if (points.filter((q) => q.now != null).length < 2) {
    return <div style={{ ...S.rowSub, marginTop: 12 }}>Diagrammet visas när det finns förbrukning för två månader.</div>;
  }
  const key = (color, text) => (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <span aria-hidden="true" style={{ width: bars ? 10 : 16, height: bars ? 12 : 3, borderRadius: 2, background: color }} />
      {text}
    </span>
  );
  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", fontSize: 13, color: "#5D564B" }}>
        {key(CHART_NOW, bars ? "Förbrukning per månad" : "Senaste 12 månaderna")}
        {hasBefore && key(CHART_BEFORE, "Året innan")}
        {snitt != null && (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span aria-hidden="true" style={{ width: 18, borderTop: "2px dashed #1C1915" }} />
            Snitt månaderna innan: {val(snitt)}
          </span>
        )}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${item.title} ${item.verdict}. Månad för månad finns under Alla siffror.`}
        style={{ display: "block", width: "100%", height: "auto", touchAction: "pan-y" }}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const pos = ((e.clientX - box.left) / box.width) * W;
          const n = Math.floor((pos - L) / slot);
          setHover(Math.min(points.length - 1, Math.max(0, n)));
        }}
        onPointerLeave={() => setHover(null)}
      >
        {axis.ticks.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={v === 0 ? "#B9AD96" : "#E8DFCD"} strokeWidth="1" />
            <text x={L - 7} y={y(v) + 4} textAnchor="end" fontSize="11.5" fill="#5D564B">{fmtNum(v, axis.step < 1 ? 1 : 0)}</text>
          </g>
        ))}
        <text x={L - 7} y={10} textAnchor="end" fontSize="11.5" fill="#5D564B">{unit}</text>
        {points.map((q, n) => (n % 2 === 1 ? (
          <text key={q.ym} x={x(n)} y={H - 6} textAnchor="middle" fontSize="11.5" fill="#5D564B">{monthShort(q.ym)}</text>
        ) : null))}
        {bars ? (
          <>
            <rect x={x(i) - slot / 2} y={T} width={slot} height={H - B - T} fill="#F1E9D8" />
            {axis.ticks.map((v) => <line key={v} x1={x(i) - slot / 2} x2={x(i) + slot / 2} y1={y(v)} y2={y(v)} stroke={v === 0 ? "#B9AD96" : "#E8DFCD"} strokeWidth="1" />)}
            {points.map((q, n) => {
              const w = hasBefore ? 11 : 17;
              return [["before", CHART_BEFORE, x(n) - w - 1], ["now", CHART_NOW, hasBefore ? x(n) + 1 : x(n) - w / 2]].map(([k, c, left]) =>
                q[k] != null && (
                  <rect key={q.ym + k} x={left} y={Math.min(y(q[k]), y(0))} width={w} height={Math.max(Math.abs(y(q[k]) - y(0)), 1)} rx="1.5" fill={c} />
                )
              );
            })}
          </>
        ) : (
          <>
            <line x1={x(i)} x2={x(i)} y1={T} y2={H - B} stroke="#C9BFA9" strokeWidth="1" />
            <path d={path("before")} fill="none" stroke={CHART_BEFORE} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            <path d={path("now")} fill="none" stroke={CHART_NOW} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
            {[["before", CHART_BEFORE], ["now", CHART_NOW]].map(([k, c]) =>
              p[k] != null && <circle key={k} cx={x(i)} cy={y(p[k])} r="4.5" fill={c} stroke="#FFFCF6" strokeWidth="2" />
            )}
          </>
        )}
        {snitt != null && <line x1={L} x2={W - R} y1={y(snitt)} y2={y(snitt)} stroke="#1C1915" strokeWidth="1.5" strokeDasharray="5 4" />}
      </svg>
      <div style={{ fontSize: 14, minHeight: 21 }}>
        <strong style={{ fontWeight: 600 }}>{monthLabel(p.ym)}:</strong> {val(p.now)}
        {hasBefore && <span style={{ color: "#5D564B" }}> (året innan {val(p.before)})</span>}
      </div>
    </div>
  );
}

// Kommentar som sparas på rapporten. Texten ligger som utkast hos föräldern tills
// den sparas, så att den finns kvar när man byter månad eller flik.
function KommentarFalt({ label, placeholder, saved, draft, onDraft, onSave, compact }) {
  const text = draft ?? saved?.text ?? "";
  const changed = text.trim() !== (saved?.text ?? "");
  return (
    <div style={{ borderTop: "1px solid #E8DFCD", marginTop: 14, paddingTop: compact ? 10 : 14 }}>
      <label style={S.label}>
        {label}
        <textarea
          className="fk-input"
          style={{ ...S.input, minHeight: compact ? 58 : 96, resize: "vertical", fieldSizing: "content" }}
          maxLength={compact ? 500 : 1500}
          value={text}
          data-sparat={!changed}
          onChange={(e) => onDraft(e.target.value)}
          placeholder={placeholder}
        />
      </label>
      {(!compact || changed || saved) && (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, marginTop: compact ? 8 : 10 }}>
          {(!compact || changed) && (
            <button type="button" className="fk-btn" style={{ ...S.addBtn, opacity: changed ? 1 : 0.5 }} disabled={!changed} onClick={() => onSave(text.trim())}>
              Spara kommentar
            </button>
          )}
          <span style={{ fontSize: 13, color: "#5D564B" }}>
            {changed ? "Inte sparad ännu" : saved ? `Sparad av ${saved.av} ${fmtDate(saved.datum)}` : ""}
          </span>
        </div>
      )}
    </div>
  );
}

function SvarKort({ item, rikt, comment }) {
  return (
    <section style={{ ...S.panel, marginBottom: 0, ...(item.flag ? { borderColor: "#A62F1E", boxShadow: "inset 0 2px 0 #A62F1E" } : {}) }}>
      <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: "#5D564B" }}>{item.title}</h3>
      <div style={{ fontSize: 24, fontWeight: 600, lineHeight: 1.25, margin: "6px 0 4px", color: item.flag ? "#A62F1E" : "#1C1915" }}>
        {item.verdict}
      </div>
      <div style={{ fontSize: 14, color: "#5D564B" }}>{item.detail}</div>
      {item.trend && <div style={{ fontSize: 14, color: "#5D564B", whiteSpace: "pre-line" }}>{item.trend}</div>}
      {item.expected && (
        <div style={{ fontSize: 14, background: "#F6F1E6", borderRadius: 4, padding: "10px 12px", marginTop: 10 }}>
          <strong>Vad vädret borde ha gett</strong>
          <div style={{ marginTop: 2 }}>{item.expected}</div>
        </div>
      )}
      {rikt && (
        <div style={{ fontSize: 14, borderLeft: "3px solid #C9A046", padding: "2px 0 2px 12px", marginTop: 12 }}>
          <strong style={{ fontWeight: 600 }}>{rikt.rubrik}</strong>
          <div style={{ color: "#5D564B" }}>{rikt.text}</div>
        </div>
      )}
      <CompareChart item={item} />
      <KommentarFalt compact label="Kommentar" placeholder="Vad beror förändringen på? Följer med i rapporten." saved={item.kommentar} {...comment} />
    </section>
  );
}

export function LockNote({ report, state, setState, org, actor, notify }) {
  if (!report.klar) return null;
  const month = monthLabel(report.month);
  const finns = graddagarAttTaMed(state, org, report);
  return (
    <div style={{ margin: "0 0 14px", fontSize: 14, color: "#5D564B" }}>
      🔒 Siffrorna för {month} är låsta. Ändrade inställningar påverkar dem inte.
      {saknarGraddagar(report) && !finns &&
        (report.month >= thisMonthISO()
          ? " Graddagarna finns först när månaden är slut."
          : " Graddagar saknas. Hämta dem under Inställningar, så kan du ta med dem här.")}
      {finns && (
        <div style={{ ...S.formSubBox, marginTop: 10, alignItems: "flex-start" }}>
          <div>Graddagarna för {month} finns nu, men kom efter klarmarkeringen. Tar du med dem räknas månaden om med dagens inställningar.</div>
          <button
            type="button"
            style={S.secondaryBtnSmall}
            className="fk-btn"
            onClick={() => {
              setState(medGraddagar(state, report, actor));
              notify(`Graddagarna är med för ${month}`);
            }}
          >
            Ta med graddagarna
          </button>
        </div>
      )}
    </div>
  );
}

/* Fjärrvärmen som staplar med temperaturen som linje ovanpå, så att sambandet syns.
   MWh läses till vänster och °C till höger. Båda skalorna delar rutnät. */
function VaderGraf({ state, allReports, org, report, children }) {
  const [hover, setHover] = useState(null);
  const byMonth = new Map(allReports.filter((r) => r.orgId === org.id).map((r) => [r.month, r]));
  const points = Array.from({ length: 12 }, (_, i) => shiftMonth(report.month, i - 11)).map((ym) => {
    const r = byMonth.get(ym);
    const k = r ? dhKpis(state, allReports, org, r) : null;
    const y = r ? reportPrevYear(allReports, r) : null;
    const mwh = k && k.mwh >= 0 ? k.mwh : null;
    return {
      ym,
      // En klarmarkerad månad visar det vädret som låstes med den.
      temp: (manadstemp(k?.klimat, ym) || manadstemp(klimatForMonth(state, org, ym), ym))?.faktisk ?? null,
      mwh,
      want: mwh != null && y ? vantadVarme(dhKpis(state, allReports, org, y), k.klimat, ym) : null,
    };
  });
  const both = points.filter((p) => p.temp != null && p.mwh != null).length;
  const months = (list) => list.map((p) => monthName(p.ym)).join(", ");
  const judged = points.filter((p) => p.want > 0);
  const over = judged.filter((p) => pctDiff(p.mwh, p.want) > 10);
  const under = judged.filter((p) => pctDiff(p.mwh, p.want) < -10);
  const noTemp = points.filter((p) => p.mwh != null && p.temp == null);

  const W = 420, H = 250, L = 34, R = 34, T = 26, B = 24;
  const band = (W - L - R) / points.length;
  const x = (i) => L + band * (i + 0.5);
  const maxMwh = Math.max(...points.flatMap((p) => [p.mwh, p.want]).filter((v) => v != null), 1);
  const stepMwh = niceStep(maxMwh * 0.8);
  const rows = Math.ceil(maxMwh / stepMwh);
  // Temperaturskalan får lika många steg som MWh, så att linjerna i rutnätet gäller båda.
  const temps = points.map((p) => p.temp).filter((v) => v != null);
  const lo = Math.min(...temps, 0), hi = Math.max(...temps, 0);
  const stepT = [1, 2, 5, 10, 15, 20, 25].find((st) => Math.floor(lo / st) * st + rows * st >= hi) || 25;
  const minT = Math.floor(lo / stepT) * stepT;
  const at = (share) => T + (1 - share) * (H - T - B);
  const yM = (v) => at(v / (rows * stepMwh));
  const yT = (v) => at((v - minT) / (rows * stepT));
  let pen = false;
  const line = points.map((p, i) => {
    if (p.temp == null) { pen = false; return ""; }
    const cmd = `${pen ? "L" : "M"}${x(i).toFixed(1)} ${yT(p.temp).toFixed(1)}`;
    pen = true;
    return cmd;
  }).join("");
  const events = (ym) => (org.handelser || []).filter((h) => h.datum.slice(0, 7) === ym);
  const n = hover ?? points.length - 1;
  const p = points[n];
  const num = (v) => fmtNum(v, Math.abs(v) < 100 ? 1 : 0);
  const legend = (mark, text) => (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><span aria-hidden="true" style={mark} />{text}</span>
  );

  return (
    <div style={{ ...S.panel, marginBottom: 14, display: "flex", flexWrap: "wrap", gap: "14px 32px" }}>
      <div style={{ flex: "1 1 260px" }}>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: "#5D564B" }}>Följer värmen vädret?</h3>
        <div style={{ fontSize: 24, fontWeight: 600, lineHeight: 1.25, margin: "6px 0 4px" }}>
          {!judged.length ? "Går inte att bedöma än" : over.length || under.length ? "Inte alla månader" : "Ja"}
        </div>
        <div style={{ fontSize: 14, color: "#5D564B", display: "grid", gap: 8 }}>
          <div>När temperaturlinjen går ner ska staplarna gå upp, och tvärtom.</div>
          {judged.length > 0 && <div>Strecket visar vad vädret borde ha gett, utifrån samma månad i fjol. Går stapeln tydligt över strecket beror det på något annat än kylan.</div>}
          {over.length > 0 && <div style={{ color: "#1C1915" }}><strong>Mer värme än vädret förklarar:</strong> {months(over)}.</div>}
          {under.length > 0 && <div style={{ color: "#1C1915" }}><strong>Mindre värme än väntat:</strong> {months(under)}.</div>}
          {!judged.length && <div>Bedömningen kommer när det finns fjärrvärme och graddagar för samma månad i fjol.</div>}
          {noTemp.length > 0 && <div>Temperatur saknas för {noTemp.length > 3 ? `${noTemp.length} månader` : months(noTemp)}. Hämta graddagarna under Inställningar.</div>}
        </div>
        {children}
      </div>
      <div style={{ flex: "2 1 300px", maxWidth: 640, minWidth: 0 }}>
        {both < 2 ? (
          <div style={S.rowSub}>Grafen visas när det finns både temperatur och fjärrvärme för två månader.</div>
        ) : (
          <>
            <svg
              viewBox={`0 0 ${W} ${H}`}
              role="img"
              aria-label={`Utetemperatur och fjärrvärme per månad, ${monthLabel(points[0].ym)} till ${monthLabel(report.month)}.`}
              style={{ display: "block", width: "100%", height: "auto", touchAction: "pan-y" }}
              onPointerMove={(e) => {
                const box = e.currentTarget.getBoundingClientRect();
                const pos = Math.floor((((e.clientX - box.left) / box.width) * W - L) / band);
                setHover(Math.min(points.length - 1, Math.max(0, pos)));
              }}
              onPointerLeave={() => setHover(null)}
            >
              <rect x={x(n) - band / 2} y={T} width={band} height={H - T - B} fill="#F6F1E6" />
              <text x={0} y={11} fontSize="12" fontWeight="600" fill="#7A5200">MWh</text>
              <text x={W} y={11} textAnchor="end" fontSize="12" fontWeight="600" fill={CHART_TEMP}>°C</text>
              {Array.from({ length: rows + 1 }, (_, i) => (
                <g key={i}>
                  <line x1={L} x2={W - R} y1={at(i / rows)} y2={at(i / rows)} stroke={i === 0 ? "#B9AD96" : "#E8DFCD"} strokeWidth="1" />
                  <text x={L - 6} y={at(i / rows) + 4} textAnchor="end" fontSize="11.5" fill="#5D564B">{fmtNum(i * stepMwh, stepMwh < 1 ? 1 : 0)}</text>
                  <text x={W - R + 6} y={at(i / rows) + 4} fontSize="11.5" fill="#5D564B">{fmtNum(minT + i * stepT, 0).replace("-", "−")}</text>
                </g>
              ))}
              {points.map((q, i) => (
                <g key={q.ym}>
                  {q.mwh > 0 && <rect x={x(i) - 9} y={yM(q.mwh)} width="18" height={yM(0) - yM(q.mwh)} rx="2" fill={CHART_BAR} />}
                  {q.want != null && <line x1={x(i) - 12} x2={x(i) + 12} y1={yM(q.want)} y2={yM(q.want)} stroke="#1C1915" strokeWidth="2.5" />}
                  <text x={x(i)} y={H - 6} textAnchor="middle" fontSize="11.5" fill="#5D564B">{monthShort(q.ym)}</text>
                </g>
              ))}
              {points.map((q, i) => events(q.ym).length > 0 && (
                <g key={q.ym}>
                  <line x1={x(i)} x2={x(i)} y1={T - 4} y2={H - B} stroke="#1C1915" strokeWidth="1" strokeDasharray="2 3" />
                  <path d={`M${x(i)} ${T - 14}l5 5l-5 5l-5 -5z`} fill="#1C1915" />
                </g>
              ))}
              <path d={line} fill="none" stroke="#FFFCF6" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" />
              <path d={line} fill="none" stroke={CHART_TEMP} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
              {points.map((q, i) => q.temp != null && (
                <circle key={q.ym} cx={x(i)} cy={yT(q.temp)} r={i === n ? 5.5 : 4.5} fill={CHART_TEMP} stroke="#FFFCF6" strokeWidth="2" />
              ))}
            </svg>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", fontSize: 13, color: "#5D564B", margin: "4px 0 6px" }}>
              {legend({ width: 16, height: 3, borderRadius: 2, background: CHART_TEMP }, "Temperatur, °C (höger)")}
              {legend({ width: 10, height: 12, borderRadius: 2, background: CHART_BAR }, "Fjärrvärme, MWh (vänster)")}
              {judged.length > 0 && legend({ width: 18, height: 3, background: "#1C1915" }, "Väntat utifrån vädret")}
              {points.some((q) => events(q.ym).length > 0) && legend({ width: 8, height: 8, margin: "0 3px", background: "#1C1915", transform: "rotate(45deg)" }, "Händelse")}
            </div>
            <div style={{ fontSize: 14, minHeight: 42 }}>
              <strong style={{ fontWeight: 600 }}>{monthLabel(p.ym)}:</strong>{" "}
              {p.temp == null ? "temperatur saknas" : fmtTemp(p.temp)}, {p.mwh == null ? "fjärrvärme saknas" : `${num(p.mwh)} MWh`}
              {p.want != null && ` (väntat ${num(p.want)} MWh)`}
              {events(p.ym).map((h) => <div key={h.id}>◆ {h.text}</div>)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function DriftAnalysVy({ state, setState, org, actor, notify, goTab }) {
  const allReports = withHistory(state);
  const reports = orgReports(state, org);
  const [picked, setPicked] = useState(null);
  const report = reports.find((r) => r.month === picked) || reports[0];
  // Osparad text per rapport, så att den finns kvar när man byter månad.
  const [drafts, setDrafts] = useState({});
  const head = (
    <div style={S.sectionHead}>
      <h2 style={S.h2}>Analys</h2>
      {report && <MonthSelect reports={reports} month={report.month} onChange={setPicked} />}
    </div>
  );
  if (!report) {
    return (
      <div>
        {head}
        <EmptyNote text="Här kommer jämförelserna när det finns en avläsning." />
        <button type="button" className="fk-btn" style={S.secondaryBtn} onClick={() => goTab("avlasning")}>Till Avläsning</button>
      </div>
    );
  }
  const rows = mediaRows(state, allReports, org, report);
  const found = monthFindings(state, allReports, org, report);
  const svar = driftSvar(state, allReports, org, report);
  const k = dhKpis(state, allReports, org, report);
  // part = null är månadens kommentar, annars delen som diagrammet visar.
  const commentProps = (part) => {
    const key = `${report.id}:${part || ""}`;
    return {
      draft: drafts[key],
      onDraft: (text) => setDrafts((d) => ({ ...d, [key]: text })),
      onSave: (text) => {
        const value = text ? { text, av: actor || "Okänd", datum: todayISO() } : null;
        setState((cur) => ({
          ...cur,
          utilityReports: cur.utilityReports.map((r) =>
            r.id !== report.id ? r : part ? { ...r, kommentarer: { ...r.kommentarer, [part]: value } } : { ...r, analysKommentar: value }
          ),
        }));
        setDrafts(({ [key]: _, ...rest }) => rest);
        notify(text ? "Kommentaren är sparad" : "Kommentaren är borttagen");
      },
    };
  };
  const handelser = <Handelser state={state} setState={setState} allReports={allReports} org={org} actor={actor} notify={notify} />;
  const rikt = riktvarden(state, allReports, org, report);
  const val = (v, m) => (v == null ? "—" : `${fmtNum(v)} ${m.unit}`);
  const th = { padding: "8px 12px 8px 0", textAlign: "right", fontWeight: 600, color: "#5D564B", whiteSpace: "nowrap" };
  const td = { padding: "10px 12px 10px 0", textAlign: "right", whiteSpace: "nowrap" };

  return (
    <div>
      {head}
      <LockNote report={report} state={state} setState={setState} org={org} actor={actor} notify={notify} />
      <div style={{ ...S.panel, ...(found.warnings.length ? { borderColor: "#A62F1E", boxShadow: "inset 0 2px 0 #A62F1E" } : {}) }}>
        <div style={{ ...S.cardHeading, marginBottom: 8 }}>
          {found.warnings.length ? "Att kontrollera" : rows.some((m) => m.diff != null) || found.monthsCompared ? "Inget sticker ut" : "Inget att jämföra med ännu"}
        </div>
        {found.warnings.map((t, i) => <p key={`w${i}`} style={{ margin: "0 0 8px", color: "#A62F1E", fontWeight: 500 }}>{t}</p>)}
        {found.causes.map((t, i) => <p key={`c${i}`} style={{ margin: "0 0 8px" }}>{t}</p>)}
        {!found.warnings.length && !found.causes.length && (
          <p style={{ margin: "0 0 8px" }}>
            {rows.some((m) => m.diff != null)
              ? `Inga ökningar över gränserna i ${monthLabel(report.month)} jämfört med samma månad i fjol.`
              : found.monthsCompared
              ? `${monthLabel(report.month)} avviker inte från de senaste månaderna. Jämförelsen med i fjol kommer när det finns ett års avläsningar.`
              : "Jämförelsen börjar när det finns förbrukning för tre tidigare månader."}
          </p>
        )}
        {found.infos.map((t, i) => <p key={`i${i}`} style={{ margin: "0 0 6px", fontSize: 14, color: "#5D564B" }}>{t}</p>)}
        {found.causes.length > 0 && <p style={{ margin: "6px 0 0", fontSize: 13, color: "#5D564B" }}>Orsaken är en automatisk bedömning. Kontrollera på plats.</p>}
        <KommentarFalt
          label={`Din kommentar till ${monthLabel(report.month)}`}
          placeholder="Vad har du kontrollerat, och vad beror förändringen på?"
          saved={report.analysKommentar}
          {...commentProps(null)}
        />
      </div>

      {k ? (
        <VaderGraf key={report.id} state={state} allReports={allReports} org={org} report={report}>{handelser}</VaderGraf>
      ) : (
        <div style={{ ...S.panel, paddingTop: 4 }}>{handelser}</div>
      )}
      {svar.length > 0 && <div style={S.svarGrid}>{svar.map((item) => <SvarKort key={item.id} item={item} rikt={rikt[item.id]} comment={commentProps(item.id)} />)}</div>}

      <details style={{ marginBottom: 14 }}>
        <summary style={{ ...S.cardHeading, cursor: "pointer", padding: "10px 0" }}>Alla siffror</summary>
      <div style={{ ...S.panel, overflowX: "auto" }}>
        <div style={{ ...S.cardHeading, marginBottom: 8 }}>Förbrukning {monthLabel(report.month)}</div>
        <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 14 }}>
          <thead>
            <tr>
              <th style={{ ...th, textAlign: "left" }}><span className="fk-sr">Medium</span></th>
              <th style={th}>Månaden</th>
              <th style={th}>Förra månaden</th>
              <th style={th}>I fjol</th>
              <th style={th}>Mot i fjol</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.label} style={{ borderTop: "1px solid #E8DFCD" }}>
                <th style={{ ...td, textAlign: "left", fontWeight: 600 }}>{m.label}</th>
                <td style={{ ...td, fontWeight: 600 }}>{val(m.now, m)}</td>
                <td style={td}>{val(m.prev, m)}</td>
                <td style={td}>{val(m.year, m)}</td>
                <td style={td}>{fmtPct(m.diff) ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {k && (
          <div style={{ ...S.kpiRow, marginTop: 18 }}>
            {[
              [fmtNum(k.qw), "Q/W (m³/MWh)"],
              [k.qw ? `${fmtNum(dT(k.qw), 0)} °C` : "—", "Avkylning"],
              [fmtNum(k.kwhm2Korr ?? k.kwhm2), k.kwhm2Korr != null ? "kWh/m², normalår" : "kWh/m²"],
            ].map(([v, l]) => (
              <div key={l} style={S.kpiBlock}>
                <div style={S.kpiValue}>{v}</div>
                <div style={S.kpiLabel}>{l}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <FlerarsMatris state={state} allReports={allReports} org={org} />
      </details>
      <button type="button" className="fk-btn" style={S.secondaryBtn} onClick={() => goTab("rapport")}>Till rapporten</button>
    </div>
  );
}
