import { useState } from "react";
import { todayISO, fmtDate, monthLabel, thisMonthISO, shiftMonth } from "../lib/datum.js";
import { round1, pctDiff, fmtNum } from "../lib/hjalp.js";
import {
  SMHI_STATION,
  isSummer,
  manadstemp,
  fmtTemp,
  graddagarFor,
  hamtaStationer,
} from "../lib/energi.js";
import { S } from "../utseende.js";

/* Graddagar-redigering: gemensam serie för alla föreningar, med möjlighet att
   slå på en egen serie per förening (säkerhetsfunktion vid annan leverantör). */
export function GraddagarPanel({ state, setState, org, notify }) {
  const [open, setOpen] = useState(false);
  // Året för den senast avslutade månaden, så att december syns även i januari.
  const [year, setYear] = useState(Number(shiftMonth(thisMonthISO(), -1).slice(0, 4)));
  // Ändringar hamnar först i ett utkast och skrivs till riktiga datat när
  // man trycker "Spara ändringar" — så att man aktivt bekräftar, precis som
  // i de andra formulären. { "2026-01": { faktisk: 820, normal: 750 } }
  const [draft, setDraft] = useState({});
  const dirty = Object.keys(draft).length > 0;

  const useOwn = !!org?.useOwnKlimat;
  const source = useOwn ? org.klimatdata || {} : state.klimatdata || {};

  const displayValue = (ym, field) =>
    draft[ym]?.[field] !== undefined ? draft[ym][field] : source?.[ym]?.[field] ?? "";

  const setValue = (ym, field, raw) => {
    const val = raw === "" ? "" : Number(raw);
    setDraft((d) => ({ ...d, [ym]: { ...d[ym], [field]: val } }));
  };

  const saveDraft = () => {
    // Spara ska ALLTID stänga panelen — även om inget hunnit ändras, så att
    // knappen aldrig känns död. Skrivning + bekräftelse sker bara när det
    // faktiskt finns ändringar att spara.
    if (!dirty) {
      setOpen(false);
      return;
    }
    const merged = { ...source };
    Object.entries(draft).forEach(([ym, fields]) => {
      // Ändrat för hand: då är värdet inte längre SMHI:s.
      merged[ym] = { ...merged[ym], ...fields, hamtad: null, station: null, temp: null, tempNormal: null };
    });
    if (useOwn) {
      setState({
        ...state,
        organizations: state.organizations.map((o) => (o.id === org.id ? { ...o, klimatdata: merged } : o)),
      });
      notify(`Graddagar sparade för ${org.name}`);
    } else {
      setState({ ...state, klimatdata: merged });
      notify("Graddagar sparade (gemensam serie — gäller alla föreningar)");
    }
    discardDraft();
    // Stäng panelen när ändringarna är bekräftade — som ett avslutat formulär.
    setOpen(false);
  };

  const discardDraft = () => {
    setDraft({});
    setFetched(null);
  };

  // Stationen hör till serien: en gemensam, och en egen för föreningar med egen serie.
  const station = (useOwn ? org.klimatstation : state.klimatstation) || SMHI_STATION;
  const stationName = (s) => s.slice(s.indexOf(" ") + 1);
  const [stations, setStations] = useState(null);
  // Det som hämtas just nu: en månad, "alla" eller "stationer".
  const [busy, setBusy] = useState(null);
  // Beskedet efter en hämtning: { text } eller { error }.
  const [fetched, setFetched] = useState(null);

  const run = async (id, job) => {
    setBusy(id);
    setFetched(null);
    try {
      await job();
    } catch (e) {
      setFetched({
        error: e instanceof TypeError ? "Det gick inte att nå SMHI. Kontrollera uppkopplingen och försök igen." : e.message,
      });
    }
    setBusy(null);
  };

  // Hämtar och sparar direkt. Bara de månader man bett om ändras.
  const fetchMonths = (id, list) =>
    run(id, async () => {
      const all = await graddagarFor(station.split(" ")[0]);
      const found = list.filter((ym) => all[ym]);
      const missing = list.filter((ym) => !all[ym]);
      if (found.length) {
        const add = Object.fromEntries(found.map((ym) => [ym, { ...all[ym], hamtad: todayISO(), station }]));
        setState((s) =>
          useOwn
            ? { ...s, organizations: s.organizations.map((o) => (o.id === org.id ? { ...o, klimatdata: { ...o.klimatdata, ...add } } : o)) }
            : { ...s, klimatdata: { ...s.klimatdata, ...add } }
        );
        setDraft((d) => Object.fromEntries(Object.entries(d).filter(([ym]) => !add[ym])));
        setFetched({ text: `Hämtat och sparat: ${found.map(monthLabel).join(", ")}.` });
      }
      if (missing.length) {
        setFetched({
          error: `${found.length ? `${found.length} månader är hämtade. ` : ""}SMHI saknar mätningar för ${missing.map(monthLabel).join(", ")} på den här stationen. Fyll i för hand eller byt station.`,
        });
      }
    });

  const pickStation = (value) => {
    discardDraft();
    setStations(null);
    setState((s) =>
      useOwn
        ? { ...s, organizations: s.organizations.map((o) => (o.id === org.id ? { ...o, klimatstation: value } : o)) }
        : { ...s, klimatstation: value }
    );
    notify(`Väderstation: ${stationName(value)}`);
  };

  const toggleOwn = (checked) => {
    // Byte av serie kastar osparade ändringar — annars är det otydligt vilken
    // serie utkastet skulle ha hamnat i.
    discardDraft();
    setStations(null);
    setState({
      ...state,
      organizations: state.organizations.map((o) => (o.id === org.id ? { ...o, useOwnKlimat: checked } : o)),
    });
    notify(
      checked
        ? `${org.name} använder nu en egen graddagsserie`
        : `${org.name} använder nu den gemensamma graddagsserien`
    );
  };

  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
  const filledIn = (ym) => ["faktisk", "normal"].every((f) => source[ym]?.[f] != null && source[ym][f] !== "");
  const ended = months.filter((ym) => ym < thisMonthISO());
  const empty = ended.filter((ym) => !filledIn(ym));
  const fromStation = (ym) => filledIn(ym) && source[ym].hamtad && source[ym].station === station;
  // Hämtade innan temperaturen sparades med.
  const noTemp = ended.filter((ym) => filledIn(ym) && source[ym].hamtad && source[ym].temp == null);
  const toFetch = [...empty, ...noTemp];
  const tempsOf = (ym) => (filledIn(ym) && !draft[ym] ? manadstemp(source[ym], ym) : null);
  // Månaden mot normalåret: graddagarna i procent, och skillnaden i grader inom parentes.
  // På sommaren är graddagarna så få att procenten inte säger något.
  const weatherOf = (ym) => {
    if (!filledIn(ym) || draft[ym]) return null;
    const pct = isSummer(ym) ? null : pctDiff(Number(source[ym].faktisk), Number(source[ym].normal));
    const t = tempsOf(ym);
    const diff = t ? round1(t.faktisk - t.normal) : null;
    if (pct == null && diff == null) return null;
    const size = pct == null ? null : Math.round(pct);
    const cold = size ? size > 0 : diff < 0;
    const level = size === 0 || (size == null && diff === 0);
    return {
      pct: size == null ? "–" : size === 0 ? "0 %" : `${size > 0 ? "+" : "−"}${Math.abs(size)} %`,
      grader: diff == null ? "" : diff === 0 ? "(som normalt)" : `(${fmtNum(Math.abs(diff), 1)}° ${diff < 0 ? "kallare" : "varmare"})`,
      color: level ? "#5D564B" : cold ? "#2A5B8C" : "#A34A12",
    };
  };
  const statusOf = (ym) => {
    if (ym === thisMonthISO()) return "Månaden är inte slut";
    if (ym > thisMonthISO()) return "";
    if (!filledIn(ym)) return "Inte hämtad";
    if (!source[ym].hamtad) return "Ifylld för hand";
    return `✓ Hämtad ${fmtDate(source[ym].hamtad)}${fromStation(ym) ? "" : `, ${stationName(source[ym].station)}`}`;
  };

  return (
    <div style={{ ...S.checklistCard, marginBottom: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <div>
          <div style={S.cardHeading}>Graddagar (normalårskorrigering)</div>
          <div style={{ ...S.rowSub, marginTop: 2 }}>
            {useOwn
              ? `Egen serie för ${org.name} — används i stället för den gemensamma.`
              : "Gemensam serie — samma graddagar används för alla föreningar."}{" "}
            {ended.length > 0 && `${year}: ${ended.length - empty.length} av ${ended.length} månader klara.`}
          </div>
        </div>
        <button style={S.stampBtn} className="fk-btn" onClick={() => setOpen(!open)}>
          {open ? "Dölj" : "Visa/redigera"}
        </button>
      </div>

      {open && (
        <div style={{ marginTop: 12 }}>
          {org && (
            <label style={{ ...S.rowSub, display: "flex", alignItems: "center", gap: 8, marginBottom: 10, cursor: "pointer" }}>
              <input type="checkbox" checked={useOwn} onChange={(e) => toggleOwn(e.target.checked)} />
              Egen graddagsserie för {org.name} (annan fjärrvärmeleverantör)
            </label>
          )}
          <div style={{ background: "#F6F1E6", border: "1px solid #DDD2BD", borderRadius: 6, padding: 14, marginBottom: 14 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
              <div style={{ fontSize: 14 }}>
                Väderstation: <strong>{stationName(station)}</strong>
              </div>
              {!stations && (
                <button type="button" style={S.secondaryBtn} className="fk-btn" disabled={!!busy} onClick={() => run("stationer", async () => setStations(await hamtaStationer()))}>
                  {busy === "stationer" ? "Hämtar …" : "Byt väderstation"}
                </button>
              )}
            </div>
            {stations ? (
              <label style={{ ...S.rowSub, display: "block", marginTop: 10 }}>
                Väderstation närmast {useOwn ? "föreningen" : "föreningarna"}
                <select className="fk-input" style={{ ...S.input, display: "block", marginTop: 4, maxWidth: 360 }} value={station} onChange={(e) => pickStation(e.target.value)}>
                  {!stations.includes(station) && <option value={station}>{stationName(station)}</option>}
                  {stations.map((s) => (
                    <option key={s} value={s}>{stationName(s)}</option>
                  ))}
                </select>
              </label>
            ) : (
              <div style={{ ...S.rowSub, marginTop: 8 }}>
                Tryck på Hämta vid en månad när den är slut. Värdet sparas direkt
                {useOwn ? ` för ${org.name}` : " och gäller alla föreningar"}. Klarmarkerade rapporter ändras inte.
              </div>
            )}
            <div role="status">
              {fetched && (
                <div style={{ fontSize: 14, marginTop: 10, color: fetched.error ? "#A62F1E" : "#2F6B47" }}>{fetched.error || fetched.text}</div>
              )}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
            <button style={S.stampBtn} className="fk-btn" onClick={() => setYear(year - 1)}>‹</button>
            <strong>{year}</strong>
            <button style={S.stampBtn} className="fk-btn" onClick={() => setYear(year + 1)}>›</button>
            {ended.length > 0 && (
              <span style={{ ...S.rowSub, marginLeft: 6 }}>{ended.length - empty.length} av {ended.length} månader klara</span>
            )}
            {toFetch.length > 1 && (
              <button type="button" style={{ ...S.linkBtn, marginLeft: "auto", minHeight: 38 }} disabled={!!busy} onClick={() => fetchMonths("alla", toFetch)}>
                {busy === "alla" ? "Hämtar …" : empty.length ? `Hämta alla ${toFetch.length} som saknas` : `Lägg till temperatur (${toFetch.length})`}
              </button>
            )}
          </div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ borderCollapse: "collapse", fontSize: 13, width: "100%" }}>
              <thead>
                <tr style={{ textAlign: "left", color: "#5D564B" }}>
                  <th style={{ padding: "4px 8px 4px 0" }}>Månad</th>
                  <th style={{ padding: "4px 6px" }}>Mot normalår</th>
                  <th style={{ padding: "4px 6px" }}>Faktiska</th>
                  <th style={{ padding: "4px 6px" }}>Normalår</th>
                </tr>
              </thead>
              <tbody>
                {months.map((ym) => (
                  <tr key={ym} style={{ borderTop: "1px solid #DDD2BD" }}>
                    <td style={{ padding: "6px 8px 6px 0" }}>
                      {monthLabel(ym)}
                      <div style={{ fontSize: 12, color: fromStation(ym) ? "#2F6B47" : "#5D564B" }}>{statusOf(ym)}</div>
                    </td>
                    <td style={{ padding: "4px 6px" }}>
                      {weatherOf(ym) && (
                        <div style={{ whiteSpace: "nowrap" }}>
                          <div style={{ fontSize: 15, fontWeight: 600, color: weatherOf(ym).color }}>{weatherOf(ym).pct}</div>
                          <div style={{ fontSize: 12, color: "#5D564B" }}>{weatherOf(ym).grader}</div>
                        </div>
                      )}
                      {ended.includes(ym) && (!fromStation(ym) || noTemp.includes(ym)) && (
                        <button type="button" style={S.stampBtn} className="fk-btn" aria-label={`Hämta ${monthLabel(ym)}`} disabled={!!busy} onClick={() => fetchMonths(ym, [ym])}>
                          {busy === ym ? "…" : "Hämta"}
                        </button>
                      )}
                    </td>
                    {["faktisk", "normal"].map((field) => (
                      <td key={field} style={{ padding: "4px 6px" }}>
                        <input
                          className="fk-input"
                          style={{ ...S.input, width: "100%", minWidth: 58, maxWidth: 110, padding: "6px 8px" }}
                          type="number"
                          min="0"
                          aria-label={`${field === "faktisk" ? "Faktiska graddagar" : "Normalår"} ${monthLabel(ym)}`}
                          value={displayValue(ym, field)}
                          placeholder="—"
                          onChange={(e) => setValue(ym, field, e.target.value)}
                        />
                        {tempsOf(ym) && (
                          <div style={{ fontSize: 12, color: "#5D564B", marginTop: 3, whiteSpace: "nowrap" }}>({fmtTemp(tempsOf(ym)[field])})</div>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ ...S.rowSub, marginTop: 8 }}>
            Graddagar är hur många grader under 17 varje dygn var, hopräknat för månaden. Fler graddagar betyder
            kallare väder och mer värme, så +6 % betyder att månaden krävde 6 % mer uppvärmning än normalt.
            Inom parentes står månadens medeltemperatur.
            Allt räknas fram ur SMHI:s öppna temperaturdata. Normalåret är stationens medelvärde
            1991–2020. Du kan också fylla i värden från energibolaget för hand, men blanda inte källor.
            Juni till augusti räknas inte om, eftersom nästan all värme då är varmvatten.
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12, flexWrap: "wrap" }}>
            <button style={S.addBtn} className="fk-btn" onClick={saveDraft}>
              Spara ändringar
            </button>
            {dirty && (
              <>
                <button style={S.secondaryBtn} className="fk-btn" onClick={discardDraft}>
                  Ångra ändringar
                </button>
                <span style={{ fontSize: 13, color: "#A62F1E" }}>
                  Osparade ändringar — tryck Spara för att bekräfta
                </span>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
