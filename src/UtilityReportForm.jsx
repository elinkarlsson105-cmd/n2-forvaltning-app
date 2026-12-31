import { useState, useEffect, useMemo, useRef } from "react";
import { monthLabel, shiftMonth, thisMonthISO, todayISO } from "./datum.js";
import { manadAttLasaAv } from "./rapporter.js";
import { uid } from "./hjalp.js";
import { forraMatare, differentNr } from "./matare.js";
import { S } from "./utseende.js";
import { FormSection, FormSubBox } from "./gemensamt.jsx";

// Texten som ligger färdig i fältet för påfyllt, så att bara antalet liter behöver skrivas.
const PAFYLLT = "L i expansionskärl under månaden";

function MeterName({ meter, fallback }) {
  const title = meter.namn || (meter.nr ? `Mätare ${meter.nr}` : fallback);
  const sub = [meter.nr ? meter.namn && `Nr ${meter.nr}` : "Mätarnummer saknas", meter.plats].filter(Boolean).join(" · ");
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

export function UtilityReportForm({ org, initial, allReports, onSubmit, onCancel, goTab }) {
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
  // Dagen då mätarna lästes av. Dagens datum gäller tills man skriver ett annat, utom
  // när man lägger in en äldre månad i efterhand. Då lämnas fältet tomt.
  const [avlastVal, setAvlast] = useState(initial ? initial.avlast || "" : null);
  const efterhand = /^\d{4}-\d{2}$/.test(month) && month < shiftMonth(thisMonthISO(), -1);
  const avlast = avlastVal ?? (efterhand ? "" : todayISO());
  const due = manadAttLasaAv(avlast || todayISO());
  const candidate = reported.length && reported.includes(due) ? nextMonthOf(reported[reported.length - 1]) : due;
  const suggestion = candidate <= thisMonthISO() ? candidate : null;
  // Läst i början av månaden men inlagd på samma månad: troligen menas månaden innan.
  const troligenForra = !!avlast && avlast.slice(0, 7) === month && Number(avlast.slice(8)) <= 15;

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

  // Mätarna kommer från Inställningar och går inte att ändra här. Ett utkast för den
  // senaste månaden följer med när de ändras där. Äldre och klarmarkerade rapporter
  // behåller sina, så att ett mätarbyte inte slår bakåt.
  const foljerInstallningar = !!matare && (!initial || (!initial.klar && !(latestPrev?.month > initial.month)));
  const blank = () => ({ id: uid(), nr: "", value: "" });
  const sync = (rows, kind) => {
    if (!foljerInstallningar) return rows.length ? rows : [blank()];
    const list = matare.dolda.includes(kind === "waterMeters" ? "vatten" : "el") ? [] : matare[kind];
    const same = (m, r) => (m.nr ? r.nr === m.nr : !!m.namn && r.namn === m.namn);
    const known = (r) => list.some((m) => same(m, r));
    const used = new Set();
    const out = list.map((m, i) => {
      const row = rows.find((r) => same(m, r)) || (rows[i] && !known(rows[i]) ? rows[i] : null);
      if (row) used.add(row);
      return { id: row?.id || uid(), nr: m.nr, namn: m.namn, value: row?.value ?? "", kand: m };
    });
    // En mätare som tagits bort i Inställningar visas så länge den har en ställning.
    const left = rows.filter((r) => !used.has(r) && r.value !== "").map(({ kand, ...r }) => r);
    const all = [...out, ...left];
    return all.length ? all : [blank()];
  };

  const seedMeters = (kind) => {
    const own = (initial || (matare ? null : latestPrev))?.[kind] || [];
    return sync(
      own.map((m) => ({ id: (initial && m.id) || uid(), nr: m.nr || "", namn: m.namn || "", value: initial ? m.value ?? "" : "", kand: kand(kind, m) })),
      kind
    );
  };

  const [waterMeters, setWaterMeters] = useState(() => seedMeters("waterMeters"));
  const [elMeters, setElMeters] = useState(() => seedMeters("elMeters"));

  const setMeterValue = (setter) => (id, value) =>
    setter((list) => list.map((m) => (m.id === id ? { ...m, value } : m)));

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
    const prev = forraMatare(allReports, thisReport, kind, m, i);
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
  const [paafyllt, setPaafyllt] = useState(initial?.paafyllt || (visar("exp", initial?.expansionTryck) ? ` ${PAFYLLT}` : ""));
  const [utfort, setUtfort] = useState(initial?.utfort || "");
  const [atgard, setAtgard] = useState(initial?.atgard || "");
  const [note, setNote] = useState(initial?.note || "");

  // Ändras mätarna under Inställningar medan formuläret är öppet följer de med hit.
  // Det som redan är ifyllt ligger kvar.
  const matareAtOpen = useRef(matare);
  useEffect(() => {
    if (!foljerInstallningar || matareAtOpen.current === matare) return;
    matareAtOpen.current = matare;
    setWaterMeters((rows) => sync(rows, "waterMeters"));
    setElMeters((rows) => sync(rows, "elMeters"));
    setDhMeterNr(matare.ucNr || "");
  }, [matare]);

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

  // Knappen man trycker på avgör om rapporten blir klarmarkerad eller ett utkast.
  const [andring, setAndring] = useState("");
  const submit = (e) => {
    e.preventDefault();
    const klar = e.nativeEvent.submitter?.value !== "utkast";
    if (!org || !month) return;
    // Ofullständigt eller ogiltigt månadsformat (kräver ÅÅÅÅ-MM, 01–12).
    if (!monthComplete) return;
    // Framtida månader kan inte rapporteras — det finns inga avlästa värden
    // för en månad som inte inträffat ännu.
    if (month > thisMonthISO()) return;
    onSubmit({
      orgId: org.id,
      month,
      avlast,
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
      paafyllt: paafyllt.trim() === PAFYLLT ? "" : paafyllt.trim(),
      utfort: utfort.trim(),
      atgard: atgard.trim(),
      note: note.trim(),
    }, { klar, kommentar: andring });
  };

  const manadEfterLast =
    initial && (allReports || []).some((r) => r.orgId === org?.id && r.klar && r.month === shiftMonth(initial.month, 1));
  const tillInstallningar = (
    <button type="button" onClick={() => goTab("installningar")} className="fk-btn" style={{ ...S.linkBtn, minHeight: 38 }}>
      Ändra mätare i Inställningar
    </button>
  );

  return (
    <form
      onSubmit={submit}
      // Retur i ett fält ska inte råka klarmarkera en halvfärdig avläsning.
      onKeyDown={(e) => e.key === "Enter" && e.target.tagName === "INPUT" && e.preventDefault()}
      style={S.formStack}
    >
      <FormSection title="Månad och datum">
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
                    Månad på tur: <strong>{monthLabel(suggestion)}</strong>
                    <button type="button" style={S.secondaryBtnSmall || S.secondaryBtn} className="fk-btn" onClick={() => setMonth(suggestion)}>
                      Välj
                    </button>
                  </>
                ) : (
                  "Alla månader till och med innevarande är redan rapporterade för föreningen."
                )}
              </span>
            )}
            {monthComplete && troligenForra && (
              <span style={{ color: "#96600A", fontSize: 12, marginTop: 4, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                Avläst i början av månaden. Då visar siffrorna {monthLabel(shiftMonth(month, -1))}.
                <button type="button" style={S.secondaryBtnSmall} className="fk-btn" onClick={() => setMonth(shiftMonth(month, -1))}>
                  Byt månad
                </button>
              </span>
            )}
          </label>
          <label style={S.label}>
            Avläst den
            <input className="fk-input" style={S.input} type="date" max={todayISO()} value={avlast} onChange={(e) => setAvlast(e.target.value)} />
            {!avlast && efterhand && <span style={{ fontSize: 12, marginTop: 4 }}>Fyll i om du vet vilken dag det var.</span>}
          </label>
        </div>
      </FormSection>

      {visar("vatten", initial?.waterMeters?.length || "") && (
      <FormSection
        color="#2B6E94"
        title="Vatten"
      >
        {waterMeters.map((m, i) => (
          <div key={m.id} style={S.formRow}>
            <MeterName meter={m.kand || m} fallback={waterMeters.length > 1 ? `Vattenmätare ${i + 1}` : "Vattenmätare"} />
            <label style={S.label}>
              Mätarställning (m³)
              <input className="fk-input" style={S.input} type="number" inputMode="decimal" step="0.01" min="0" value={m.value} onChange={(e) => setMeterValue(setWaterMeters)(m.id, e.target.value)} />
              {meterHint("waterMeters", "m³", m, i)}
            </label>
          </div>
        ))}
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          {tillInstallningar}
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
          <div key={m.id} style={S.formRow}>
            <MeterName meter={m.kand || m} fallback={elMeters.length > 1 ? `Elmätare ${i + 1}` : "Elmätare"} />
            <label style={S.label}>
              Mätarställning (kWh)
              <input className="fk-input" style={S.input} type="number" inputMode="decimal" step="0.01" min="0" value={m.value} onChange={(e) => setMeterValue(setElMeters)(m.id, e.target.value)} />
              {meterHint("elMeters", "kWh", m, i)}
            </label>
          </div>
        ))}
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          {tillInstallningar}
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
            <MeterName meter={{ nr: dhMeterNr, plats: matare?.ucPlats }} fallback="Fjärrvärmemätare" />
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
          {tillInstallningar}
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
            <span style={{ fontWeight: 500 }}>Skriv antalet liter först. Lämna texten som den är om inget fyllts på.</span>
            <input
              className="fk-input"
              style={S.input}
              value={paafyllt}
              onChange={(e) => setPaafyllt(e.target.value)}
              onFocus={(e) => {
                const el = e.target;
                if (el.value.trim() === PAFYLLT) setTimeout(() => el.setSelectionRange(0, 0));
              }}
            />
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

      {initial?.klar && (
        <label style={S.label}>
          Vad har du ändrat? (valfritt, sparas i loggen)
          <input className="fk-input" style={S.input} value={andring} onChange={(e) => setAndring(e.target.value)} placeholder="t.ex. rättade vattenmätaren" />
          {manadEfterLast && (
            <span style={{ fontSize: 12, marginTop: 4 }}>
              Ändrar du en mätarställning behöver även {monthLabel(shiftMonth(initial.month, 1))} öppnas och sparas igen, för den räknas inte om av sig själv.
            </span>
          )}
        </label>
      )}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button type="submit" value="klar" style={S.addBtn} className="fk-btn">Spara och klarmarkera</button>
        <button type="submit" value="utkast" style={S.secondaryBtn} className="fk-btn">Spara utkast</button>
      </div>
    </form>
  );
}
