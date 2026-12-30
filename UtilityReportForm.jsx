import { useState, useEffect, useMemo, useRef } from "react";
import { monthLabel, thisMonthISO } from "../lib/datum.js";
import { uid } from "../lib/hjalp.js";
import { previousMeter, differentNr } from "../lib/matare.js";
import { S } from "../utseende.js";
import { FormSection, FormSubBox } from "../delar/gemensamt.jsx";

function MeterName({ meter }) {
  const title = meter.namn || `Mätare ${meter.nr}`;
  const sub = [meter.namn && meter.nr && `Nr ${meter.nr}`, meter.plats].filter(Boolean).join(" · ");
  return (
    <div style={{ alignSelf: "center" }}>
      <div style={S.rowTitle}>{title}</div>
      {sub && <div style={S.rowSub}>{sub}</div>}
    </div>
  );
}

// Förra ställningen bredvid fältet, med varning om den nya är lägre.
function PreviousReading({ value, previous, unit, newMeter }) {
  if (newMeter) return <span style={{ fontSize: 12 }}>Ny mätare, ingen tidigare ställning.</span>;
  if (previous == null) return null;
  const lower = value !== "" && value != null && Number(value) < previous;
  return (
    <span style={{ fontSize: 12, color: lower ? "#A62F1E" : "#5D564B" }}>
      Förra: {previous} {unit}.{lower ? " Den nya ställningen är lägre, kontrollera siffran." : ""}
    </span>
  );
}

export function UtilityReportForm({ org, initial, allReports, onSubmit, onCancel }) {
  // Vid NY rapport förifylls ingen månad — man väljer aktivt vilken månad
  // som ska rapporteras. Vid redigering visas förstås rapportens månad.
  const [month, setMonth] = useState(initial?.month || "");

  // Förslag: nästa månad som saknas för vald förening (dock aldrig framtida).
  const nextMonthOf = (ym) => {
    const [yy, mm] = ym.split("-").map(Number);
    return mm === 12 ? `${yy + 1}-01` : `${yy}-${String(mm + 1).padStart(2, "0")}`;
  };
  const reported = (allReports || [])
    .filter((r) => r.orgId === org?.id)
    .map((r) => r.month)
    .sort();
  const candidate = reported.length ? nextMonthOf(reported[reported.length - 1]) : thisMonthISO();
  const suggestion = candidate <= thisMonthISO() ? candidate : null;

  // Månad får skrivas fritt (t.ex. 202608) och formateras löpande till ÅÅÅÅ-MM.
  const formatMonth = (raw) => {
    const d = (raw || "").replace(/\D/g, "").slice(0, 6);
    return d.length <= 4 ? d : `${d.slice(0, 4)}-${d.slice(4)}`;
  };
  const padMonth = (v) => {
    const m = /^(\d{4})-(\d{1,2})$/.exec(v || "");
    return m ? `${m[1]}-${m[2].padStart(2, "0")}` : v || "";
  };
  const monthComplete = /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
  // Vatten- och elmätare som listor — en förening kan ha flera. Senaste
  // rapporten (samma förening) för att kunna ärva mätarnumren till en ny månad.
  const latestPrev = useMemo(
    () =>
      (allReports || [])
        .filter((r) => r.orgId === org?.id && (!initial || r.id !== initial.id))
        .sort((a, b) => (a.month < b.month ? 1 : -1))[0] || null,
    [allReports, org, initial]
  );

  // Vid REDIGERING: rapportens egna mätare. Vid NY rapport: ärv mätarnumren
  // från förra månaden med tom ställning att fylla i (samma mätare varje
  // månad). Finns ingen tidigare rapport börjar vi med en tom rad.
  const matare = org?.matare || null;
  // En dold del visas ändå om rapporten redan har ett värde där.
  const visar = (id, ...values) => !matare?.dolda.includes(id) || values.some((v) => v != null && v !== "");
  // Mätaren i föreningens inställningar. Den visas med namn och plats i stället för
  // ett fält för mätarnummer.
  const kand = (kind, m) =>
    (matare?.[kind] || []).find((x) => (m.nr ? x.nr === m.nr : m.namn && x.namn === m.namn)) || null;

  const seedMeters = (kind) => {
    if (!initial && matare) {
      const rows = matare.dolda.includes(kind === "waterMeters" ? "vatten" : "el") ? [] : matare[kind];
      return rows.length ? rows.map((m) => ({ id: uid(), nr: m.nr, namn: m.namn, value: "", kand: m })) : [{ id: uid(), nr: "", value: "" }];
    }
    if (initial && Array.isArray(initial[kind]) && initial[kind].length) {
      return initial[kind].map((m) => ({ id: m.id || uid(), nr: m.nr || "", namn: m.namn || "", value: m.value ?? "", kand: kand(kind, m) }));
    }
    if (!initial && latestPrev && Array.isArray(latestPrev[kind]) && latestPrev[kind].length) {
      return latestPrev[kind].map((m) => ({ id: uid(), nr: m.nr || "", value: "" }));
    }
    return [{ id: uid(), nr: "", value: "" }];
  };

  const [waterMeters, setWaterMeters] = useState(() => seedMeters("waterMeters"));
  const [elMeters, setElMeters] = useState(() => seedMeters("elMeters"));

  const updateMeter = (setter) => (id, key, val) =>
    setter((list) => list.map((m) => (m.id === id ? { ...m, [key]: val } : m)));
  const addMeter = (setter) => () =>
    setter((list) => [...list, { id: uid(), nr: "", value: "" }]);
  const removeMeter = (setter) => (id) =>
    setter((list) =>
      list.length > 1
        ? list.filter((m) => m.id !== id)
        : list.map((m) => (m.id === id ? { id: uid(), nr: "", value: "" } : m))
    );

  // Löpande summa av mätarställningarna (Summa-raden), som i mallen.
  const metersSum = (list) => {
    const vals = list.map((m) => m.value).filter((v) => v !== "" && v != null).map(Number);
    return vals.length ? Math.round(vals.reduce((a, v) => a + v, 0) * 100) / 100 : null;
  };
  const [dhMeterNr, setDhMeterNr] = useState(
    initial ? initial.dhMeterNr || "" : (matare ? matare.ucNr : latestPrev?.dhMeterNr) || ""
  );
  // Förra ställningen räknas från den valda månaden, eller från den senaste
  // rapporten så länge ingen månad är vald.
  const thisReport = { orgId: org?.id, month: monthComplete ? month : "9999-12", dhMeterNr };
  const meterHint = (kind, unit, m, i) => {
    const prev = previousMeter(allReports, thisReport, kind, m, i);
    return <PreviousReading value={m.value} previous={prev?.value} unit={unit} newMeter={prev && differentNr(m.nr, prev.nr)} />;
  };
  const ucHint = (field, value, unit) => {
    const prev = (allReports || [])
      .filter((r) => r.orgId === org?.id && r.month < thisReport.month && r[field] != null)
      .sort((a, b) => (a.month < b.month ? 1 : -1))[0];
    return <PreviousReading value={value} previous={prev?.[field]} unit={unit} newMeter={prev && differentNr(dhMeterNr, prev.dhMeterNr)} />;
  };
  const [dhMeterMwh, setDhMeterMwh] = useState(initial?.dhMeterMwh ?? "");
  const [dhMeterM3, setDhMeterM3] = useState(initial?.dhMeterM3 ?? "");
  const [dhFramledn, setDhFramledn] = useState(initial?.dhFramledn ?? "");
  const [dhReturledn, setDhReturledn] = useState(initial?.dhReturledn ?? "");
  const [dhUtetemp, setDhUtetemp] = useState(initial?.dhUtetemp ?? "");
  const [dhKl, setDhKl] = useState(initial?.dhKl || "");
  const [radFramledn, setRadFramledn] = useState(initial?.radFramledn ?? "");
  const [radReturledn, setRadReturledn] = useState(initial?.radReturledn ?? "");
  const [tappvattenTemp, setTappvattenTemp] = useState(initial?.tappvattenTemp ?? "");
  const [expansionTryck, setExpansionTryck] = useState(initial?.expansionTryck || "");
  const [paafyllt, setPaafyllt] = useState(initial?.paafyllt || "");
  const [utfort, setUtfort] = useState(initial?.utfort || "");
  const [atgard, setAtgard] = useState(initial?.atgard || "");
  const [note, setNote] = useState(initial?.note || "");

  // Ändras mätarna under Inställningar medan en ny rapport är öppen följer de med
  // hit, så länge inga ställningar har skrivits in.
  const matareAtOpen = useRef(matare);
  useEffect(() => {
    if (initial || !matare || matareAtOpen.current === matare) return;
    matareAtOpen.current = matare;
    const reseed = (kind) => (list) => (list.every((m) => m.value === "") ? seedMeters(kind) : list);
    setWaterMeters(reseed("waterMeters"));
    setElMeters(reseed("elMeters"));
    if (dhMeterMwh === "") setDhMeterNr(matare.ucNr);
  }, [matare]);

  // Tidigare använda mätarnummer för just den här föreningen, per mätartyp —
  // visas som förslag så man slipper skriva om samma nummer varje månad,
  // men kan fortfarande skriva ett nytt (t.ex. vid mätarbyte).
  const priorMeterNrs = (kind) => {
    const values = (allReports || [])
      .filter((r) => r.orgId === org?.id && Array.isArray(r[kind]))
      .flatMap((r) => r[kind].map((m) => m.nr).filter(Boolean));
    return [...new Set(values)];
  };
  const waterOptions = priorMeterNrs("waterMeters");
  const elOptions = priorMeterNrs("elMeters");

  const visarTapp = visar("tapp", initial?.tappvattenTemp);
  const visarExp = visar("exp", initial?.expansionTryck);

  const cleanMeters = (list) =>
    list
      .map((m) => ({
        id: m.id,
        nr: (m.nr || "").toString().trim(),
        namn: m.namn || "",
        value: m.value === "" || m.value == null ? null : Number(m.value),
      }))
      .filter((m) => m.nr !== "" || m.value != null);

  const submit = (e) => {
    e.preventDefault();
    if (!org || !month) return;
    // Ofullständigt eller ogiltigt månadsformat (kräver ÅÅÅÅ-MM, 01–12).
    if (!monthComplete) return;
    // Framtida månader kan inte rapporteras — det finns inga avlästa värden
    // för en månad som inte inträffat ännu.
    if (month > thisMonthISO()) return;
    onSubmit({
      orgId: org.id,
      month,
      waterMeters: cleanMeters(waterMeters),
      elMeters: cleanMeters(elMeters),
      dhMeterNr: dhMeterNr.trim(),
      dhMeterMwh: dhMeterMwh === "" ? null : Number(dhMeterMwh),
      dhMeterM3: dhMeterM3 === "" ? null : Number(dhMeterM3),
      dhFramledn: dhFramledn === "" ? null : Number(dhFramledn),
      dhReturledn: dhReturledn === "" ? null : Number(dhReturledn),
      dhUtetemp: dhUtetemp === "" ? null : Number(dhUtetemp),
      dhKl: dhKl.trim(),
      radFramledn: radFramledn === "" ? null : Number(radFramledn),
      radReturledn: radReturledn === "" ? null : Number(radReturledn),
      tappvattenTemp: tappvattenTemp === "" ? null : Number(tappvattenTemp),
      expansionTryck: expansionTryck.trim(),
      paafyllt: paafyllt.trim(),
      utfort: utfort.trim(),
      atgard: atgard.trim(),
      note: note.trim(),
    });
  };

  return (
    <form onSubmit={submit} style={S.formStack}>
      <FormSection title="Månad">
        <div style={S.formRow} className="fk-form-row">
          <label style={S.label}>
            <span>Rapportmånad</span>
            <input
              className="fk-input"
              style={S.input}
              type="text"
              inputMode="numeric"
              value={month}
              onChange={(e) => setMonth(formatMonth(e.target.value))}
              onBlur={() => setMonth(padMonth(month))}
              placeholder="ÅÅÅÅMM, t.ex. 202608"
              required
            />
            {month && !monthComplete && (
              <span style={{ color: "#A62F1E", fontSize: 12, marginTop: 4 }}>
                Ange år och månad som ÅÅÅÅ-MM (månad 01–12), t.ex. 2026-08.
              </span>
            )}
            {monthComplete && month > thisMonthISO() && (
              <span style={{ color: "#A62F1E", fontSize: 12, marginTop: 4 }}>
                Månaden ligger i framtiden — det går bara att rapportera till och med innevarande månad.
              </span>
            )}
            {!initial && !month && (
              <span style={{ fontSize: 12, color: "#5D564B", marginTop: 4, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                {suggestion ? (
                  <>
                    Nästa månad som saknas: <strong>{monthLabel(suggestion)}</strong>
                    <button type="button" style={S.secondaryBtnSmall || S.secondaryBtn} className="fk-btn" onClick={() => setMonth(suggestion)}>
                      Välj
                    </button>
                  </>
                ) : (
                  "Alla månader till och med innevarande är redan rapporterade för föreningen."
                )}
              </span>
            )}
          </label>
        </div>
      </FormSection>

      {visar("vatten", initial?.waterMeters?.length || "") && (
      <FormSection
        color="#2B6E94"
        title="Vatten"
      >
        {waterMeters.map((m, i) => (
          <div key={m.id} style={S.formRow} className={m.kand ? undefined : "fk-form-row"}>
            {m.kand ? (
              <MeterName meter={m.kand} />
            ) : (
              <label style={S.label}>
                Mätarnummer{waterMeters.length > 1 ? ` ${i + 1}` : ""} (valfritt)
                <input
                  className="fk-input"
                  style={S.input}
                  value={m.nr}
                  onChange={(e) => updateMeter(setWaterMeters)(m.id, "nr", e.target.value)}
                  list="water-meter-options"
                  placeholder={waterOptions.length ? "Välj tidigare, eller skriv nytt" : ""}
                />
              </label>
            )}
            <label style={S.label}>
              Mätarställning (m³)
              <input className="fk-input" style={S.input} type="number" inputMode="decimal" step="0.01" min="0" value={m.value} onChange={(e) => updateMeter(setWaterMeters)(m.id, "value", e.target.value)} />
              {meterHint("waterMeters", "m³", m, i)}
            </label>
            {!m.kand && <button type="button" onClick={() => removeMeter(setWaterMeters)(m.id)} className="fk-btn" style={{ ...S.linkBtn, color: "#A62F1E", alignSelf: "flex-end", paddingBottom: 12 }}>Ta bort</button>}
          </div>
        ))}
        <datalist id="water-meter-options">
          {waterOptions.map((v) => <option key={v} value={v} />)}
        </datalist>
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <button type="button" onClick={addMeter(setWaterMeters)} className="fk-btn" style={{ ...S.secondaryBtnSmall, color: "#86641F", borderColor: "#86641F" }}>+ Lägg till vattenmätare</button>
          {waterMeters.length > 1 && metersSum(waterMeters) != null && (
            <span style={{ ...S.rowSub, margin: 0 }}>Summa ställning: <strong>{metersSum(waterMeters)} m³</strong></span>
          )}
        </div>
      </FormSection>
      )}

      {visar("el", initial?.elMeters?.length || "") && (
      <FormSection
        color="#96600A"
        title="El"
      >
        {elMeters.map((m, i) => (
          <div key={m.id} style={S.formRow} className={m.kand ? undefined : "fk-form-row"}>
            {m.kand ? (
              <MeterName meter={m.kand} />
            ) : (
              <label style={S.label}>
                Mätarnummer{elMeters.length > 1 ? ` ${i + 1}` : ""} (valfritt)
                <input
                  className="fk-input"
                  style={S.input}
                  value={m.nr}
                  onChange={(e) => updateMeter(setElMeters)(m.id, "nr", e.target.value)}
                  list="el-meter-options"
                  placeholder={elOptions.length ? "Välj tidigare, eller skriv nytt" : ""}
                />
              </label>
            )}
            <label style={S.label}>
              Mätarställning (kWh)
              <input className="fk-input" style={S.input} type="number" inputMode="decimal" step="0.01" min="0" value={m.value} onChange={(e) => updateMeter(setElMeters)(m.id, "value", e.target.value)} />
              {meterHint("elMeters", "kWh", m, i)}
            </label>
            {!m.kand && <button type="button" onClick={() => removeMeter(setElMeters)(m.id)} className="fk-btn" style={{ ...S.linkBtn, color: "#A62F1E", alignSelf: "flex-end", paddingBottom: 12 }}>Ta bort</button>}
          </div>
        ))}
        <datalist id="el-meter-options">
          {elOptions.map((v) => <option key={v} value={v} />)}
        </datalist>
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <button type="button" onClick={addMeter(setElMeters)} className="fk-btn" style={{ ...S.secondaryBtnSmall, color: "#86641F", borderColor: "#86641F" }}>+ Lägg till elmätare</button>
          {elMeters.length > 1 && metersSum(elMeters) != null && (
            <span style={{ ...S.rowSub, margin: 0 }}>Summa ställning: <strong>{metersSum(elMeters)} kWh</strong></span>
          )}
        </div>
      </FormSection>
      )}

      {visar("uc", initial?.dhMeterMwh, initial?.dhFramledn, initial?.dhReturledn) && (
      <FormSection
        color="#2F6B47"
        title="Undercentral"
      >
        <FormSubBox title="Mätare">
          <div style={S.formRow} className="fk-form-row">
            <label style={S.label}>
              Mätarnr
              <input className="fk-input" style={S.input} value={dhMeterNr} onChange={(e) => setDhMeterNr(e.target.value)} placeholder="t.ex. 1695" />
              {matare?.ucPlats && <span style={{ fontSize: 12 }}>{matare.ucPlats}</span>}
            </label>
            <label style={S.label}>
              Kl. (avläsningstid)
              <input className="fk-input" style={S.input} value={dhKl} onChange={(e) => setDhKl(e.target.value)} placeholder="t.ex. 12:12" />
            </label>
            <label style={S.label}>
              Mätarställning (MWh)
              <input className="fk-input" style={S.input} type="number" inputMode="decimal" step="0.001" value={dhMeterMwh} onChange={(e) => setDhMeterMwh(e.target.value)} />
              {ucHint("dhMeterMwh", dhMeterMwh, "MWh")}
            </label>
            <label style={S.label}>
              Flöde, mätarställning (m³)
              <input className="fk-input" style={S.input} type="number" inputMode="decimal" step="0.01" value={dhMeterM3} onChange={(e) => setDhMeterM3(e.target.value)} />
              {ucHint("dhMeterM3", dhMeterM3, "m³")}
            </label>
          </div>
        </FormSubBox>

        <FormSubBox title="Primärkrets (fjärrvärme in)">
          <div style={S.formRow}>
            <label style={S.label}>
              Fram °C
              <input className="fk-input" style={S.input} type="number" step="0.1" value={dhFramledn} onChange={(e) => setDhFramledn(e.target.value)} />
            </label>
            <label style={S.label}>
              Retur °C
              <input className="fk-input" style={S.input} type="number" step="0.1" value={dhReturledn} onChange={(e) => setDhReturledn(e.target.value)} />
            </label>
            <label style={S.label}>
              Ute °C
              <input className="fk-input" style={S.input} type="number" step="0.1" value={dhUtetemp} onChange={(e) => setDhUtetemp(e.target.value)} />
            </label>
          </div>
        </FormSubBox>

        {visar("rad", initial?.radFramledn, initial?.radReturledn) && (
        <FormSubBox title="Radiatorkrets">
          <div style={S.formRow}>
            <label style={S.label}>
              Fram °C
              <input className="fk-input" style={S.input} type="number" step="0.1" value={radFramledn} onChange={(e) => setRadFramledn(e.target.value)} />
            </label>
            <label style={S.label}>
              Retur °C
              <input className="fk-input" style={S.input} type="number" step="0.1" value={radReturledn} onChange={(e) => setRadReturledn(e.target.value)} />
            </label>
          </div>
        </FormSubBox>
        )}

        {(visarTapp || visarExp) && (
        <FormSubBox title={[visarTapp && "Tappvattenkrets", visarExp && "Expansionskärl"].filter(Boolean).join(" & ").replace("& E", "& e")}>
          <div style={S.formRow}>
            {visarTapp && (
            <label style={S.label}>
              Temperatur °C
              <input className="fk-input" style={S.input} type="number" step="0.1" value={tappvattenTemp} onChange={(e) => setTappvattenTemp(e.target.value)} />
            </label>
            )}
            {visarExp && (
            <label style={S.label}>
              Tryck expansionskärl
              <input className="fk-input" style={S.input} value={expansionTryck} onChange={(e) => setExpansionTryck(e.target.value)} placeholder="t.ex. OK" />
            </label>
            )}
          </div>
        </FormSubBox>
        )}

        <FormSubBox title="Anmärkningar / påfyllt">
          <label style={S.label}>
            <span style={{ fontWeight: 500 }}>Valfritt</span>
            <input className="fk-input" style={S.input} value={paafyllt} onChange={(e) => setPaafyllt(e.target.value)} placeholder="t.ex. 1 L i expansionskärl under månaden" />
          </label>
        </FormSubBox>
      </FormSection>
      )}

      <details style={S.formSectionBox} open={!!(initial?.utfort || initial?.atgard || initial?.note) || undefined}>
        <summary style={{ ...S.formSectionTitle, cursor: "pointer" }}>Text till rapporten</summary>
        <div style={S.formRow} className="fk-form-row">
          <label style={S.label}>
            Utfört under månaden (valfritt)
            <input className="fk-input" style={S.input} value={utfort} onChange={(e) => setUtfort(e.target.value)} placeholder="t.ex. Filterbyte ventilation, kontroll av undercentral" />
          </label>
          <label style={S.label}>
            Rekommenderad åtgärd (valfritt)
            <input className="fk-input" style={S.input} value={atgard} onChange={(e) => setAtgard(e.target.value)} placeholder="t.ex. Kontrollera värmekurva vid nästa driftbesök" />
          </label>
        </div>
        <label style={S.label}>
          Kommentar (valfritt)
          <input className="fk-input" style={S.input} value={note} onChange={(e) => setNote(e.target.value)} placeholder="t.ex. mätarbyte, ovanligt hög förbrukning pga renovering" />
        </label>
      </details>

      <button type="submit" style={S.addBtn} className="fk-btn">Spara avläsning</button>
    </form>
  );
}
