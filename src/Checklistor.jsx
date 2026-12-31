import { useEffect, useState } from "react";
import {
  todayISO,
  addDays,
  daysBetween,
  fmtDate,
  fmtDateFull,
  periodCount,
  periodKey,
  shortPeriodLabel,
  periodLabel,
  recentPeriods,
  gridIntervalFor,
} from "./datum.js";
import { uid } from "./hjalp.js";
import { raknasFran } from "./data.js";
import {
  isDriftItem,
  isTillsynItem,
  sameTitle,
  standardTemplates,
  standardChecklistsFor,
  gjordaAr,
  senastDag,
  senastStatus,
  dagarText,
  narText,
} from "./checklistor.js";
import { S } from "./utseende.js";
import { EmptyNote, PropertyPicker, useForening } from "./gemensamt.jsx";
import { KollaUpp, KommandeKontroller } from "./KontrollFalt.jsx";
import { NarValj, narFalt, narOk, StartDatumRad } from "./StartDatum.jsx";

export function Checklistor({ state, setState, scopedProps, actor, notify, onEditOrg, oppnaId, onOppnad }) {
  const [showForm, setShowForm] = useState(false);
  // Rulla fram till checklistan som valdes i översikten.
  useEffect(() => {
    if (!oppnaId) return;
    onOppnad();
    requestAnimationFrame(() => document.getElementById(`lista-${oppnaId}`)?.scrollIntoView({ block: "start" }));
  }, [oppnaId]);
  const ids = new Set(scopedProps.map((p) => p.id));
  const showPropertyTag = scopedProps.length > 1;
  const propName = (id) => state.properties.find((p) => p.id === id)?.name || "";

  // Checklistor inom valt scope, uppdelade i aktiva och inaktiverade.
  // Äldre checklistor saknar `active`-fältet och räknas som aktiva.
  const scopedTemplates = state.checklistTemplates.filter((t) => ids.has(t.propertyId));
  const templates = scopedTemplates.filter((t) => t.active !== false);
  const inactiveTemplates = scopedTemplates.filter((t) => t.active === false);

  // Föreningar med checklistor men utan startdatum på föreningskortet.
  const utanStart = state.organizations.filter(
    (o) => !o.startDatum && templates.some((t) => state.properties.find((p) => p.id === t.propertyId)?.orgId === o.id)
  );

  // Status för en dagsberoende checklista: när gjordes den senast, när är den
  // dags igen och hur många dagar är kvar. Röd markering när mindre än en månad
  // (30 dagar) är kvar, eller när den är försenad.
  const dagStatus = (tmpl) => {
    const intervalDays = Number(tmpl.dagintervall) || 365;
    const last = state.checklistRuns
      .filter((r) => r.templateId === tmpl.id && r.done)
      .sort((a, b) => (a.date < b.date ? 1 : -1))[0] || null;
    const nextDue = last ? addDays(last.date, intervalDays) : null;
    const daysLeft = nextDue ? daysBetween(todayISO(), nextDue) : null;
    const overdue = nextDue ? nextDue < todayISO() : false;
    const soon = !overdue && daysLeft !== null && daysLeft <= 30;
    return { intervalDays, last, nextDue, daysLeft, overdue, soon };
  };

  const orgs = state.organizations.filter((o) => scopedProps.some((p) => p.orgId === o.id));
  // Listor som har en nästa gång, till rutan Kommande kontroller.
  const kommande = templates.flatMap((t) => {
    if (t.dagsberoende) {
      const { nextDue } = dagStatus(t);
      return nextDue ? [{ tmpl: t, dag: nextDue, vart: null }] : [];
    }
    if (!t.senastManad) return [];
    const st = senastStatus(state, t);
    return [{ tmpl: t, dag: st.nastaDag || senastDag(st.nasta, t.senastManad), vart: t.senastVartAr || 1 }];
  });

  // Vilken periodruta som är öppen just nu: { templateId, period }.
  const [active, setActive] = useState(null);

  // Bekräftelseläge för borttagning/inaktivering av en checklista.
  const [confirmRemoveId, setConfirmRemoveId] = useState(null);
  // Perioden som håller på att bekräftas utan att något är avbockat.
  const [tomBekraftelse, setTomBekraftelse] = useState(null);

  // Redigering av manuell kommentar per checklista.
  const [commentEditId, setCommentEditId] = useState(null);
  const [commentDraft, setCommentDraft] = useState("");

  // Standardlistor som den valda föreningen inte har, jämfört på namnet. En
  // inaktiverad lista räknas som att den finns, eftersom den valts bort.
  const missingStandard =
    scopedProps.length === 1
      ? standardChecklistsFor(state, scopedProps[0].id).filter(
          (t) => !scopedTemplates.some((x) => sameTitle(x, t))
        )
      : [];

  const standards = standardTemplates(state);
  const setStandard = (tmpl, standard) => {
    setState({
      ...state,
      checklistTemplates: state.checklistTemplates.map((t) =>
        t.id === tmpl.id || (!standard && sameTitle(t, tmpl)) ? { ...t, standard } : t
      ),
    });
    notify(standard ? "Checklistan läggs in i alla nya föreningar" : "Checklistan läggs inte längre in i nya föreningar");
  };

  // Visa/dölj listan över inaktiverade checklistor.
  const [showInactive, setShowInactive] = useState(false);

  const addTemplate = (payload) => {
    setState({
      ...state,
      checklistTemplates: [
        ...state.checklistTemplates,
        {
          id: uid(),
          ...payload,
          comment: (payload.comment || "").trim(),
          active: true,
          items: payload.items.map((text) => ({ id: uid(), text })),
        },
      ],
    });
    setShowForm(false);
  };

  // Finns det någon bekräftad period för checklistan? Bekräftade perioder är
  // permanenta poster och får aldrig raderas — då inaktiverar vi istället.
  const hasConfirmedRuns = (templateId) =>
    state.checklistRuns.some((r) => r.templateId === templateId && r.done);

  // Ta bort helt — tillåtet endast när ingen period någonsin bekräftats
  // (dvs. checklistan lades upp av misstag).
  const deleteTemplate = (id) => {
    setState({
      ...state,
      checklistTemplates: state.checklistTemplates.filter((t) => t.id !== id),
      checklistRuns: state.checklistRuns.filter((r) => r.templateId !== id),
    });
    setConfirmRemoveId(null);
    notify("Checklistan togs bort");
  };

  // Inaktivera — behåller checklistan och alla bekräftade perioder som
  // historik, men döljer den från listan över aktiva checklistor.
  const deactivateTemplate = (id) => {
    setState({
      ...state,
      checklistTemplates: state.checklistTemplates.map((t) =>
        t.id === id ? { ...t, active: false } : t
      ),
    });
    setConfirmRemoveId(null);
    if (active && active.templateId === id) setActive(null);
    notify("Checklistan inaktiverades — historiken finns kvar");
  };

  const reactivateTemplate = (id) => {
    setState({
      ...state,
      checklistTemplates: state.checklistTemplates.map((t) =>
        t.id === id ? { ...t, active: true } : t
      ),
    });
    notify("Checklistan återaktiverades");
  };

  // Spara manuell kommentar på en checklista.
  const saveComment = (id, text) => {
    setState({
      ...state,
      checklistTemplates: state.checklistTemplates.map((t) =>
        t.id === id ? { ...t, comment: (text || "").trim() } : t
      ),
    });
    setCommentEditId(null);
    setCommentDraft("");
  };

  // Ändra när en checklista ska göras: { id, value }.
  const [narEdit, setNarEdit] = useState(null);
  const saveNar = () => {
    const { id, value } = narEdit;
    setState({
      ...state,
      checklistTemplates: state.checklistTemplates.map((t) =>
        t.id === id ? { ...t, ...narFalt(value, gjordaAr(state, id).at(-1)) } : t
      ),
    });
    setNarEdit(null);
    setActive(null);
    notify("Ändringen är sparad");
  };

  const startEditComment = (tmpl) => {
    setCommentEditId(tmpl.id);
    setCommentDraft(tmpl.comment || "");
  };

  // Körningen för en viss period. Äldre körningar utan period härleds från datumet.
  const runFor = (templateId, period, interval) =>
    state.checklistRuns.find(
      (r) => r.templateId === templateId && (r.period || periodKey(r.date, interval)) === period
    ) || null;

  const lastDoneRun = (templateId, interval) =>
    state.checklistRuns
      .filter((r) => r.templateId === templateId && r.done)
      .sort((a, b) => ((a.period || periodKey(a.date, interval)) < (b.period || periodKey(b.date, interval)) ? 1 : -1))[0] || null;

  // Öppna en period för avprickning. Skapar en körning om det inte redan finns en.
  const openPeriod = (template, period) => {
    const interval = template.interval || "vecka";
    if (!runFor(template.id, period, interval)) {
      const run = {
        id: uid(),
        templateId: template.id,
        propertyId: template.propertyId,
        period,
        date: todayISO(),
        doneBy: actor || "Okänd",
        checkedItemIds: [],
        done: false,
      };
      setState({ ...state, checklistRuns: [...state.checklistRuns, run] });
    }
    setActive({ templateId: template.id, period });
  };

  const toggleItem = (run, itemId) => {
    const checked = run.checkedItemIds.includes(itemId)
      ? run.checkedItemIds.filter((x) => x !== itemId)
      : [...run.checkedItemIds, itemId];
    setState({
      ...state,
      checklistRuns: state.checklistRuns.map((r) => (r.id === run.id ? { ...r, checkedItemIds: checked } : r)),
    });
  };

  // Bocka i / ur alla punkter på en gång.
  const setAllItems = (run, items, checkAll) => {
    setState({
      ...state,
      checklistRuns: state.checklistRuns.map((r) =>
        r.id === run.id ? { ...r, checkedItemIds: checkAll ? items.map((i) => i.id) : [] } : r
      ),
    });
  };

  // Listor som räknas i dagar bekräftas med dagen då kontrollen gjordes, eftersom nästa
  // gång räknas därifrån. { id, dag } = datumet som är ifyllt för en öppen period.
  const [gjordDag, setGjordDag] = useState({ id: null, dag: "" });
  const dagFor = (run, gi) => {
    if (gjordDag.id === run.id) return gjordDag.dag;
    if ((run.logg || []).length > 0) return run.date;
    return run.period === periodKey(new Date(), gi) ? todayISO() : "";
  };
  const dagFel = (run, gi, dag) => {
    if (!dag || dag < "2000-01-01") return "Välj dagen då kontrollen gjordes.";
    if (dag > todayISO()) return "Dagen har inte varit än.";
    const annan = runFor(run.templateId, periodKey(dag, gi), gi);
    if (annan?.done && annan.id !== run.id)
      return `${periodLabel(periodKey(dag, gi), gi)} är redan bekräftad. Öppna den rutan om den ska ändras.`;
    return "";
  };

  // Bekräfta att ronderingen är gjord för perioden (loggas). Med dag hamnar kontrollen
  // på perioden som dagen ligger i.
  const confirmRun = (run, gi, dag) => {
    const idag = todayISO();
    const period = dag ? periodKey(dag, gi) : run.period;
    setState({
      ...state,
      checklistRuns: state.checklistRuns
        // En påbörjad men obekräftad kontroll i samma period ersätts.
        .filter((r) => !dag || r.id === run.id || r.templateId !== run.templateId || r.done || (r.period || periodKey(r.date, gi)) !== period)
        .map((r) =>
          r.id === run.id
            ? {
                ...r,
                period,
                done: true,
                date: dag || idag,
                bekraftad: idag,
                doneBy: actor || "Okänd",
                logg: [
                  ...(r.logg || []),
                  {
                    datum: idag,
                    av: actor || "Okänd",
                    handelse: "Bekräftad",
                    ...(dag && dag !== idag ? { kommentar: `gjord ${fmtDateFull(dag)}` } : {}),
                  },
                ],
              }
            : r
        ),
    });
    setGjordDag({ id: null, dag: "" });
    notify(dag ? "Kontrollen bekräftad" : "Perioden bekräftad");
    setActive(null);
  };

  // Återöppning kräver en orsak (loggas). reopenTarget styr vilket periodkort
  // som visar orsaksfältet.
  const [reopenTarget, setReopenTarget] = useState(null);
  const [reopenReason, setReopenReason] = useState("");

  const reopenRun = (run, reason) => {
    setState({
      ...state,
      checklistRuns: state.checklistRuns.map((r) =>
        r.id === run.id
          ? {
              ...r,
              done: false,
              logg: [
                ...(r.logg || []),
                { datum: todayISO(), av: actor || "Okänd", handelse: "Öppnad igen", kommentar: (reason || "").trim() },
              ],
            }
          : r
      ),
    });
    setReopenTarget(null);
    setReopenReason("");
  };

  return (
    <div style={{ animation: "fk-rise .25s ease" }}>
      <div style={S.sectionHead}>
        <h2 style={S.h2}>Checklistor</h2>
        <button style={showForm ? S.secondaryBtn : S.addBtn} className="fk-btn" onClick={() => setShowForm((s) => !s)}>
          {showForm ? "Avbryt" : "+ Ny checklista"}
        </button>
      </div>

      {showForm && <ChecklistForm properties={scopedProps} onSubmit={addTemplate} />}

      {missingStandard.length > 0 && (
        <div style={{ ...S.formSubBox, marginBottom: 14, alignItems: "flex-start" }}>
          <div style={{ ...S.rowSub, margin: 0 }}>
            Föreningen saknar standardlistor: {missingStandard.map((t) => t.title).join(", ")}.
          </div>
          <button
            style={S.secondaryBtnSmall}
            className="fk-btn"
            onClick={() => {
              setState({ ...state, checklistTemplates: [...state.checklistTemplates, ...missingStandard] });
              notify("Standardlistorna är inlagda");
            }}
          >
            Lägg in standardlistorna
          </button>
        </div>
      )}

      {utanStart.map((o) => (
        <StartDatumRad
          key={o.id}
          org={o}
          onSave={(datum) => {
            setState({ ...state, organizations: state.organizations.map((x) => (x.id === o.id ? { ...x, startDatum: datum } : x)) });
            notify("Startdatumet är sparat");
          }}
        />
      ))}

      <KollaUpp orgs={orgs} onOpen={onEditOrg} />
      <KommandeKontroller poster={kommande} namnFor={showPropertyTag ? propName : null} oppen={!showPropertyTag} />

      {templates.length === 0 ? (
        <EmptyNote text="Inga checklistor ännu. Skapa en mall, t.ex. en veckovis kontroll." />
      ) : (
        <div style={S.checklistStack}>
          {templates.map((tmpl) => {
            const interval = tmpl.interval || "vecka";
            const dep = !!tmpl.dagsberoende;
            // Dagen då kontrollen gjordes anges för listor där nästa gång räknas från den.
            const medDag = dep || !!tmpl.kravId;
            const dstat = dep ? dagStatus(tmpl) : null;
            // Rutnätsindelning: för dagsberoende checklistor bestäms den av
            // dagintervallet (år/kvartal/månad/vecka), annars av valt intervall.
            const gi = dep ? gridIntervalFor(dstat.intervalDays) : interval;
            const start = raknasFran(state, tmpl.propertyId);
            const notStarted = !tmpl.kravId && start > todayISO();
            // Perioder före startdatum visas bara om de redan har prickats av.
            const sstat = tmpl.senastManad ? senastStatus(state, tmpl) : null;
            // Listor med nedräkning eller sista månad visar en statusrad i stället för "Dags nu".
            const lugn = dep || !!sstat;
            const periods = sstat
              ? [...new Set([...state.checklistRuns.filter((r) => r.templateId === tmpl.id && (r.done || r.checkedItemIds.length)).map((r) => r.period || periodKey(r.date, gi)), ...recentPeriods(gi, periodCount(gi))])]
                  .filter((pk) => sstat.ruta(Number(pk)) || runFor(tmpl.id, pk, gi)?.checkedItemIds.length || (active?.templateId === tmpl.id && active.period === pk))
                  .sort()
              : recentPeriods(gi, periodCount(gi)).filter(
                  (pk) => runFor(tmpl.id, pk, gi)?.done || (!notStarted && pk >= periodKey(start, gi))
                );
            const visaRutor = !lugn || periods.length > 1 || periods.some((pk) => runFor(tmpl.id, pk, gi));
            const status = notStarted
              ? null
              : sstat
              ? sstat
              : !dep
              ? null
              : !dstat.last
              ? { lage: "lugn", text: "Inte gjord ännu" }
              : dstat.overdue
              ? { lage: "sen", text: `Försenad · skulle gjorts ${fmtDateFull(dstat.nextDue)}` }
              : {
                  lage: dstat.soon ? "snart" : "klar",
                  text: `Nästa senast ${fmtDateFull(dstat.nextDue)} · ${dagarText(dstat.daysLeft)} kvar`,
                };
            const bradskar = status && (status.lage === "sen" || status.lage === "snart");
            const statusFarg = { sen: "#A62F1E", snart: "#96600A", klar: "#2F6B47", lugn: "#756B5B" }[status?.lage];
            const currentKey = periodKey(new Date(), gi);
            const currentDone = !!runFor(tmpl.id, currentKey, gi)?.done;
            const last = lastDoneRun(tmpl.id, interval);
            const dueWord = interval === "vecka" ? "vecka" : interval === "månad" ? "månad" : interval === "kvartal" ? "kvartal" : "år";
            const activeRun =
              active && active.templateId === tmpl.id ? runFor(tmpl.id, active.period, gi) : null;
            // Bekräftade år ligger kvar när man ändrar tiden, så länge listan räknas per år.
            const harHistorik = hasConfirmedRuns(tmpl.id);
            const kanAndraNar = !harHistorik || gi === "år";
            return (
              <div key={tmpl.id} id={`lista-${tmpl.id}`} style={S.checklistCard}>
                <div style={S.checklistHead}>
                  <div>
                    <div style={S.taskCardTitle}>
                      {tmpl.title}
                      {showPropertyTag && <span style={S.propertyTag}>{propName(tmpl.propertyId)}</span>}
                    </div>
                    <div style={S.taskCardProp}>
                      {tmpl.items.length} {tmpl.items.length === 1 ? "punkt" : "punkter"} · {narText(tmpl)}
                    </div>
                  </div>
                  {!tmpl.kravId && <button
                    style={S.miniDelete}
                    onClick={() => setConfirmRemoveId(confirmRemoveId === tmpl.id ? null : tmpl.id)}
                    aria-label="Ta bort eller inaktivera checklista"
                  >×</button>}
                </div>

                {/* Säkert flöde för att ta bort / inaktivera. En checklista med
                    bekräftade perioder kan inte raderas — då erbjuds inaktivering
                    så att historiken bevaras. */}
                {confirmRemoveId === tmpl.id && (() => {
                  const locked = hasConfirmedRuns(tmpl.id);
                  return (
                    <div
                      style={{
                        marginTop: 8,
                        padding: "10px 12px",
                        borderRadius: 6,
                        border: `1px solid ${locked ? "#DDD2BD" : "#A62F1E"}`,
                        background: locked ? "#F9F4EA" : "#FCEDED",
                      }}
                    >
                      {locked ? (
                        <>
                          <div style={{ ...S.rowSub, marginBottom: 8, color: "#86641F" }}>
                            Den här checklistan har bekräftade perioder och kan inte tas bort —
                            de är permanenta poster. Du kan istället <strong>inaktivera</strong> den.
                            Den försvinner då från listan över aktiva checklistor men historiken finns kvar.
                          </div>
                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                            <button
                              style={S.secondaryBtnSmall}
                              className="fk-btn"
                              onClick={() => deactivateTemplate(tmpl.id)}
                            >
                              Inaktivera checklistan
                            </button>
                            <button style={S.linkBtn} className="fk-btn" onClick={() => setConfirmRemoveId(null)}>
                              Avbryt
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <div style={{ ...S.rowSub, marginBottom: 8, color: "#7D2417" }}>
                            Ta bort checklistan helt? Ingen period har bekräftats, så inget historiskt
                            underlag går förlorat.
                          </div>
                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                            <button
                              style={{ ...S.primaryBtnSmall, background: "#A62F1E" }}
                              className="fk-btn"
                              onClick={() => deleteTemplate(tmpl.id)}
                            >
                              Bekräfta borttagning
                            </button>
                            <button style={S.linkBtn} className="fk-btn" onClick={() => setConfirmRemoveId(null)}>
                              Avbryt
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })()}

                {/* Manuell kommentar för checklistan. */}
                {commentEditId === tmpl.id ? (
                  <div style={{ marginTop: 10 }}>
                    <textarea
                      className="fk-input"
                      style={{ ...S.input, width: "100%", height: 70, resize: "vertical", boxSizing: "border-box" }}
                      value={commentDraft}
                      onChange={(e) => setCommentDraft(e.target.value)}
                      placeholder="Skriv en kommentar för den här checklistan…"
                      autoFocus
                    />
                    <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                      <button style={S.primaryBtnSmall} className="fk-btn" onClick={() => saveComment(tmpl.id, commentDraft)}>
                        Spara kommentar
                      </button>
                      <button style={S.linkBtn} className="fk-btn" onClick={() => { setCommentEditId(null); setCommentDraft(""); }}>
                        Avbryt
                      </button>
                    </div>
                  </div>
                ) : tmpl.comment ? (
                  <div
                    style={{
                      marginTop: 10,
                      padding: "8px 12px",
                      borderRadius: 6,
                      background: "#F9F4EA",
                      border: "1px solid #E8DFCD",
                      fontSize: 13,
                      color: "#86641F",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: 10,
                    }}
                  >
                    <span style={{ whiteSpace: "pre-wrap" }}>💬 {tmpl.comment}</span>
                    <button style={S.linkBtn} className="fk-btn" onClick={() => startEditComment(tmpl)}>
                      Ändra
                    </button>
                  </div>
                ) : null}

                {notStarted && (
                  <div style={{ ...S.rowSub, margin: "4px 0 6px" }}>Startar {fmtDateFull(start)}. Checklistan börjar räknas då.</div>
                )}
                {/* Status på en rad: gul när det närmar sig, röd först när det är försenat. */}
                {status && (
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", margin: "8px 0 10px" }}>
                    <span style={{ ...S.dot, background: statusFarg }} />
                    <span style={{ flex: "1 1 200px", fontSize: 14, color: bradskar ? statusFarg : "#1C1915", fontWeight: bradskar ? 600 : 400 }}>
                      {status.text}
                    </span>
                    {!activeRun && (!currentDone || status.lage === "sen") && (
                      <button
                        style={bradskar ? { ...S.stampBtn, background: statusFarg, color: "#fff" } : S.secondaryBtnSmall}
                        className="fk-btn"
                        onClick={() => openPeriod(tmpl, currentKey)}
                      >
                        {currentDone ? "Öppna" : "Pricka av"} {shortPeriodLabel(currentKey, gi)}
                      </button>
                    )}
                  </div>
                )}

                {/* "Dags nu"-signal: innevarande period är inte bekräftad ännu. */}
                {!lugn && !notStarted && !currentDone && (
                  <div
                    style={{
                      marginTop: 8,
                      padding: "8px 12px",
                      borderRadius: 6,
                      border: "1px solid #96600A",
                      background: "#FBF3DF",
                      fontSize: 13,
                      color: "#86641F",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                      flexWrap: "wrap",
                    }}
                  >
                    <span>⏰ Dags för denna {dueWord} — {periodLabel(currentKey, interval)} är inte bekräftad ännu.</span>
                    <button
                      style={{ ...S.stampBtn, background: "#96600A", color: "#fff" }}
                      className="fk-btn"
                      onClick={() => openPeriod(tmpl, currentKey)}
                    >
                      Pricka av nu
                    </button>
                  </div>
                )}

                {/* Periodrutnät: en ruta per period (vecka/månad/kvartal/år).
                    Grön ✓ = bekräftad och alla punkter ibockade.
                    Orange ✓ = bekräftad men alla punkter var inte ibockade.
                    Gul = påbörjad (ej bekräftad).
                    Tryck på en ruta för att pricka av / registrera.
                    Listor med statusrad visar rutorna först när det finns historik. */}
                {visaRutor && <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 4, marginTop: 6 }}>
                  {periods.map((pk) => {
                    const run = runFor(tmpl.id, pk, gi);
                    const done = !!run?.done;
                    // Bekräftad men inte alla punkter ibockade → orange markör.
                    const doneIncomplete =
                      done && tmpl.items.length > 0 && run.checkedItemIds.length < tmpl.items.length;
                    const partial = run && !done && run.checkedItemIds.length > 0;
                    const isActive = active && active.templateId === tmpl.id && active.period === pk;
                    const isCurrent = pk === currentKey;
                    const doneColor = doneIncomplete ? "#B4690E" : "#2F6B47";
                    return (
                      <button
                        key={pk}
                        className="fk-btn"
                        onClick={() => openPeriod(tmpl, pk)}
                        style={{
                          flex: "0 0 auto",
                          minWidth: 52,
                          padding: "6px 8px",
                          borderRadius: 6,
                          cursor: "pointer",
                          border: isActive
                            ? "2px solid #2F6B47"
                            : `1px solid ${done ? doneColor : partial ? "#96600A" : "#DDD2BD"}`,
                          background: done ? doneColor : "#fff",
                          color: done ? "#fff" : "#86641F",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          gap: 2,
                        }}
                      >
                        <span style={{ fontSize: 11, fontWeight: 600 }}>{shortPeriodLabel(pk, gi)}</span>
                        <span style={{ fontSize: 12, fontWeight: 700 }}>
                          {done ? "✓" : partial ? `${run.checkedItemIds.length}/${tmpl.items.length}` : "–"}
                        </span>
                        <span style={{ fontSize: 9, opacity: 0.85, minHeight: 11 }}>
                          {doneIncomplete
                            ? `${run.checkedItemIds.length}/${tmpl.items.length}`
                            : isCurrent
                            ? "nu"
                            : ""}
                        </span>
                      </button>
                    );
                  })}
                </div>}

                {activeRun && (
                  <div style={S.runBox}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 6, flexWrap: "wrap" }}>
                      <span style={{ ...S.rowSub, fontWeight: 600, margin: 0 }}>
                        {medDag
                          ? `Kontroll ${periodLabel(activeRun.period || active.period, gi)}${activeRun.done ? ` · ${fmtDateFull(activeRun.date)}` : ""}`
                          : periodLabel(activeRun.period || active.period, interval)}
                        {activeRun.done ? " · bekräftad" : ""}
                        {activeRun.done &&
                          tmpl.items.length > 0 &&
                          activeRun.checkedItemIds.length < tmpl.items.length && (
                            <span style={{ color: "#B4690E", fontWeight: 700 }}> · ⚠ ej alla punkter ibockade</span>
                          )}
                      </span>
                      {tmpl.items.length > 0 && (() => {
                        const allChecked = tmpl.items.every((i) => activeRun.checkedItemIds.includes(i.id));
                        return (
                          <button
                            style={S.secondaryBtnSmall || S.secondaryBtn}
                            className="fk-btn"
                            onClick={() => setAllItems(activeRun, tmpl.items, !allChecked)}
                          >
                            {allChecked ? "Avmarkera alla" : "Markera alla"}
                          </button>
                        );
                      })()}
                    </div>
                    {tmpl.items.map((item) => {
                      const checked = activeRun.checkedItemIds.includes(item.id);
                      return (
                        <label key={item.id} style={S.checkRow}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleItem(activeRun, item.id)}
                            style={S.checkbox}
                          />
                          <span style={{ textDecoration: checked ? "line-through" : "none", opacity: checked ? 0.55 : 1 }}>
                            {item.text}
                          </span>
                          {!checked && isDriftItem(tmpl, item) && (
                            <span style={{ fontSize: 12, color: "#5D564B" }}>bockas av när driftrapporten klarmarkeras</span>
                          )}
                          {!checked && isTillsynItem(tmpl, item) && (
                            <span style={{ fontSize: 12, color: "#5D564B" }}>bockas av när den övergripande tillsynen klarmarkeras</span>
                          )}
                        </label>
                      );
                    })}
                    {medDag && !activeRun.done && (() => {
                      const dag = dagFor(activeRun, gi);
                      const fel = dagFel(activeRun, gi, dag);
                      const hamnar = !fel && periodKey(dag, gi) !== (activeRun.period || active.period);
                      return (
                        <label style={{ ...S.label, marginTop: 10, maxWidth: 260 }}>
                          Dagen då kontrollen gjordes
                          <input
                            className="fk-input"
                            style={S.input}
                            type="date"
                            max={todayISO()}
                            value={dag}
                            onChange={(e) => setGjordDag({ id: activeRun.id, dag: e.target.value })}
                          />
                          <span style={{ ...S.hint, ...(fel ? { color: "#7D2417" } : {}) }}>
                            {fel || `${hamnar ? `Sparas på ${periodLabel(periodKey(dag, gi), gi)}. ` : ""}${tmpl.kravId === "hiss" ? "" : "Nästa gång räknas från den här dagen."}`}
                          </span>
                        </label>
                      );
                    })()}
                    <div style={S.runFooter}>
                      <span style={S.rowSub}>
                        {activeRun.checkedItemIds.length}/{tmpl.items.length} avbockade{activeRun.done ? ` · ${activeRun.doneBy}` : ""}
                      </span>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        {!activeRun.done ? (
                          tomBekraftelse === activeRun.id && activeRun.checkedItemIds.length === 0 ? (
                            <>
                              <span style={{ ...S.rowSub, alignSelf: "center", color: "#7D2417" }}>Inget är avbockat. Bekräfta ändå?</span>
                              <button style={S.primaryBtnSmall} className="fk-btn" disabled={medDag && !!dagFel(activeRun, gi, dagFor(activeRun, gi))} onClick={() => { setTomBekraftelse(null); confirmRun(activeRun, gi, medDag ? dagFor(activeRun, gi) : null); }}>
                                Ja, bekräfta
                              </button>
                              <button style={S.secondaryBtnSmall} className="fk-btn" onClick={() => setTomBekraftelse(null)}>
                                Avbryt
                              </button>
                            </>
                          ) : (
                            <button
                              style={{ ...S.primaryBtnSmall, ...(medDag && dagFel(activeRun, gi, dagFor(activeRun, gi)) ? { opacity: 0.5 } : {}) }}
                              className="fk-btn"
                              disabled={medDag && !!dagFel(activeRun, gi, dagFor(activeRun, gi))}
                              onClick={() =>
                                tmpl.items.length > 0 && activeRun.checkedItemIds.length === 0
                                  ? setTomBekraftelse(activeRun.id)
                                  : confirmRun(activeRun, gi, medDag ? dagFor(activeRun, gi) : null)
                              }
                            >
                              {medDag ? "Bekräfta kontroll" : "Bekräfta perioden"}
                            </button>
                          )
                        ) : reopenTarget !== activeRun.id ? (
                          <button
                            style={S.secondaryBtnSmall || S.secondaryBtn}
                            className="fk-btn"
                            onClick={() => { setReopenTarget(activeRun.id); setReopenReason(""); }}
                          >
                            Ångra bekräftelse
                          </button>
                        ) : null}
                        <button style={S.linkBtn} className="fk-btn" onClick={() => setActive(null)}>
                          Stäng
                        </button>
                      </div>
                    </div>

                    {reopenTarget === activeRun.id && (
                      <div style={{ marginTop: 8, padding: "10px 12px", border: "1px solid #DDD2BD", borderRadius: 6 }}>
                        <div style={{ ...S.rowSub, marginBottom: 6 }}>
                          Ange varför perioden öppnas igen — det sparas i loggen tillsammans med vem och när.
                        </div>
                        <input
                          className="fk-input"
                          style={S.input}
                          value={reopenReason}
                          onChange={(e) => setReopenReason(e.target.value)}
                          placeholder="t.ex. En punkt missades och behöver göras om"
                          autoFocus
                        />
                        <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                          <button
                            style={{ ...S.primaryBtnSmall, opacity: reopenReason.trim() ? 1 : 0.5 }}
                            className="fk-btn"
                            disabled={!reopenReason.trim()}
                            onClick={() => reopenRun(activeRun, reopenReason)}
                          >
                            Bekräfta öppning
                          </button>
                          <button style={S.linkBtn} className="fk-btn" onClick={() => { setReopenTarget(null); setReopenReason(""); }}>
                            Avbryt
                          </button>
                        </div>
                      </div>
                    )}

                    {(activeRun.logg || []).length > 0 && (
                      <div style={{ ...S.rowSub, marginTop: 8, fontSize: 12 }}>
                        <div style={{ fontWeight: 600, marginBottom: 2 }}>Logg</div>
                        {(activeRun.logg || []).map((l, i) => (
                          <div key={i} style={{ marginBottom: 2 }}>
                            {l.handelse} {fmtDate(l.datum)} av {l.av}
                            {l.kommentar ? <span style={{ color: "#96600A" }}> — {l.kommentar}</span> : null}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div style={S.historyRow}>
                  {lugn
                    ? last && `Senast gjord: ${fmtDateFull(last.date)} av ${last.doneBy}`
                    : notStarted && !last
                    ? null
                    : last
                    ? `Senast bekräftad: ${periodLabel(last.period || periodKey(last.date, interval), interval)} av ${last.doneBy}`
                    : "Ingen period bekräftad ännu — tryck på en ruta för att pricka av."}
                </div>

                {narEdit?.id === tmpl.id && (
                  <div style={{ ...S.formSubBox, marginTop: 10, alignItems: "stretch" }}>
                    <NarValj value={narEdit.value} onChange={(value) => setNarEdit({ ...narEdit, value })} baraAr={harHistorik} senastGjord={gjordaAr(state, tmpl.id).at(-1)} />
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button style={S.primaryBtnSmall} className="fk-btn" disabled={!narOk(narEdit.value, harHistorik)} onClick={saveNar}>
                        Spara
                      </button>
                      <button style={S.linkBtn} className="fk-btn" onClick={() => setNarEdit(null)}>Avbryt</button>
                    </div>
                  </div>
                )}

                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 18, marginTop: 6 }}>
                  {!tmpl.comment && commentEditId !== tmpl.id && (
                    <button style={{ ...S.linkBtn, color: "#86641F" }} className="fk-btn" onClick={() => startEditComment(tmpl)}>
                      + Lägg till kommentar
                    </button>
                  )}
                  {tmpl.kravId && (
                    <button style={{ ...S.linkBtn, color: "#86641F" }} className="fk-btn" onClick={() => onEditOrg(state.properties.find((p) => p.id === tmpl.propertyId)?.orgId)}>
                      Ändra på föreningskortet
                    </button>
                  )}
                  {!tmpl.kravId && kanAndraNar && narEdit?.id !== tmpl.id && (
                    <button
                      style={{ ...S.linkBtn, color: "#86641F" }}
                      className="fk-btn"
                      onClick={() =>
                        setNarEdit({
                          id: tmpl.id,
                          value: {
                            interval,
                            senastManad: tmpl.senastManad || null,
                            senastVartAr: tmpl.senastVartAr || null,
                            senastFran: sstat ? sstat.nasta : null,
                            dagsberoende: dep,
                            dagintervall: dep ? dstat.intervalDays : null,
                          },
                        })
                      }
                    >
                      Ändra när den ska göras
                    </button>
                  )}
                  {/* Bara för listor som inte redan är standard. */}
                  {!tmpl.kravId && !standards.some((t) => sameTitle(t, tmpl)) && (
                    <label style={{ ...S.checkRow, minHeight: 36, color: "#5D564B" }}>
                      <input type="checkbox" checked={false} onChange={() => setStandard(tmpl, true)} style={S.checkbox} />
                      Lägg in i nya föreningar
                    </label>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Inaktiverade checklistor — dolda från den aktiva listan, men historiken
          finns kvar och de kan återaktiveras. */}
      {standards.length > 0 && (
        <details style={{ ...S.rowSub, marginTop: 14 }}>
          <summary style={{ cursor: "pointer", padding: "8px 0" }}>Standard i nya föreningar ({standards.length})</summary>
          {standards.map((t) => (
            <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "4px 0" }}>
              {t.title}
              <button type="button" style={S.linkBtn} className="fk-btn" onClick={() => setStandard(t, false)}>Ta bort som standard</button>
            </div>
          ))}
        </details>
      )}

      {inactiveTemplates.length > 0 && (
        <div style={{ marginTop: 22 }}>
          <button
            style={{ ...S.linkBtn, color: "#5D564B" }}
            className="fk-btn"
            onClick={() => setShowInactive((s) => !s)}
          >
            {showInactive ? "▾" : "▸"} Inaktiverade checklistor ({inactiveTemplates.length})
          </button>
          {showInactive && (
            <div style={{ ...S.checklistStack, marginTop: 10 }}>
              {inactiveTemplates.map((tmpl) => {
                const intervalLabel = narText(tmpl);
                const confirmedCount = state.checklistRuns.filter(
                  (r) => r.templateId === tmpl.id && r.done
                ).length;
                return (
                  <div key={tmpl.id} style={{ ...S.checklistCard, opacity: 0.85, background: "#F9F4EA" }}>
                    <div style={S.checklistHead}>
                      <div>
                        <div style={{ ...S.taskCardTitle, color: "#5D564B" }}>
                          {tmpl.title}
                          {showPropertyTag && <span style={S.propertyTag}>{propName(tmpl.propertyId)}</span>}
                        </div>
                        <div style={S.taskCardProp}>
                          Inaktiverad · {tmpl.items.length} punkter · {intervalLabel}
                          {confirmedCount > 0 ? ` · ${confirmedCount} bekräftade perioder sparade` : ""}
                        </div>
                      </div>
                      {!tmpl.kravId && <button
                        style={S.secondaryBtnSmall}
                        className="fk-btn"
                        onClick={() => reactivateTemplate(tmpl.id)}
                      >
                        Återaktivera
                      </button>}
                    </div>
                    {tmpl.comment && (
                      <div style={{ ...S.rowSub, marginTop: 8 }}>💬 {tmpl.comment}</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ChecklistForm({ properties, onSubmit }) {
  const [title, setTitle] = useState("");
  const [itemsText, setItemsText] = useState("");
  const [propertyId, setPropertyId] = useForening(properties);
  const [nar, setNar] = useState({ interval: "vecka" });
  const [comment, setComment] = useState("");
  const submit = (e) => {
    e.preventDefault();
    const items = itemsText.split("\n").map((s) => s.trim()).filter(Boolean);
    if (!title.trim() || !propertyId || items.length === 0) return;
    if (!narOk(nar)) return;
    onSubmit({
      title: title.trim(),
      propertyId,
      ...narFalt(nar),
      items,
      comment,
    });
  };

  return (
    <form onSubmit={submit} style={S.formPanel}>
      <div style={S.formRow} className="fk-form-row">
        <label style={S.label}>
          Namn på checklista
          <input className="fk-input" style={S.input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="t.ex. Veckokontroll källare" required />
        </label>
        <PropertyPicker properties={properties} value={propertyId} onChange={setPropertyId} />
      </div>

      <NarValj value={nar} onChange={setNar} />
      <label style={S.label}>
        Punkter (en per rad)
        <textarea
          className="fk-input"
          style={{ ...S.input, height: 110, resize: "vertical" }}
          value={itemsText}
          onChange={(e) => setItemsText(e.target.value)}
          placeholder={"Kontrollera belysning\nProva branddörrar\nKolla fuktskador"}
          required
        />
      </label>
      <label style={S.label}>
        Kommentar (valfritt)
        <textarea
          className="fk-input"
          style={{ ...S.input, height: 60, resize: "vertical" }}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="t.ex. Nyckel finns hos vaktmästaren"
        />
      </label>
      <button type="submit" style={S.addBtn} className="fk-btn">Spara checklista</button>
    </form>
  );
}
