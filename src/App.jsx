import { useState, useEffect, useRef } from "react";
import { supabase } from "./lib/supabaseClient";
import { uid } from "./hjalp.js";
import { useAppState } from "./sparning.js";
import { standardChecklistsFor } from "./checklistor.js";
import { kontrollSvar, synkaKontroller } from "./kontroller.js";
import { createBillingActions } from "./underlag.js";
import { FONT_IMPORT, GLOBAL_CSS, S } from "./utseende.js";
import { Modal } from "./gemensamt.jsx";
import { Header } from "./Header.jsx";
import { loggaUt, LoggaUtRuta } from "./Utloggning.jsx";
import { varnaVidStangning } from "./halvskrivet.js";
import { useVy } from "./vy.js";
import { flikForOrder } from "./koppling.js";
import { OsparatRuta } from "./OsparatRuta.jsx";
import { LoginScreen } from "./LoginScreen.jsx";
import { PublicFelanmalanForm } from "./PublicFelanmalan.jsx";
import { OrganizationForm } from "./OrganizationForm.jsx";
import { foreningensInnehall } from "./TaBortForening.jsx";
import { Oversikt } from "./Oversikt.jsx";
import { Checklistor } from "./Checklistor.jsx";
import { Arenden } from "./Arenden.jsx";
import { Debitering } from "./Debitering.jsx";
import { Backup } from "./Backup.jsx";
import { ArendeQueue } from "./ArendeQueue.jsx";
import { Sok } from "./Sok.jsx";
import { DRIFT_PATH, usePath, DriftrapportDel } from "./DriftrapportDel.jsx";

export default function App() {
  const [session, setSession] = useState(undefined); // undefined = laddar, null = ej inloggad

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  // Publik felanmälningssida — ingen inloggning, ingen del av resten av appen.
  // Byggd som en enkel sökvägskontroll istället för ett helt routing-bibliotek,
  // eftersom det bara är den här enda publika sidan som behövs.
  if (typeof window !== "undefined" && window.location.pathname.replace(/\/+$/, "") === "/felanmalan") {
    return <PublicFelanmalanForm />;
  }

  if (session === undefined) {
    return (
      <div style={S.loadingScreen}>
        <style>{FONT_IMPORT}</style>
        <div style={S.stampSpin} />
      </div>
    );
  }

  if (!session) {
    return <LoginScreen />;
  }

  return (
    <>
      <AuthenticatedApp session={session} />
      <LoggaUtRuta />
    </>
  );
}

// Känner av om appen körs som installerad app (hemskärm/PWA i standalone-läge)
// i stället för i en vanlig webbläsarflik. På iPhone exponeras detta via
// navigator.standalone; på övriga plattformar via display-mode: standalone.
// När appen öppnas "via internet" (vanlig flik) blir detta false och den
// klassiska flikraden visas som förut.
function detectStandalone() {
  if (typeof window === "undefined") return false;
  const mm =
    typeof window.matchMedia === "function" &&
    (window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches ||
      window.matchMedia("(display-mode: minimal-ui)").matches);
  return mm || window.navigator.standalone === true;
}

function AuthenticatedApp({ session }) {
  const { state, setState, loading, loadError, reload, saving, error, retry, lastSavedAt, osparat, sparaOsparat, slangOsparat } = useAppState(session.user.id);
  const { vy, adress, visa, visaOrder, tillbaka, fraga, stangFraga } = useVy();
  const propertyId = vy.forening;
  const tab = vy.flik;
  const actorName = session.user.email;
  const setTab = (id) => id !== tab && visa({ flik: id });
  // Byter man förening stängs en order som hör till en annan förening.
  const setPropertyId = (id) => {
    const order = vy.order && (state.billableOrders || []).find((o) => o.id === vy.order);
    const orgId = order && state.properties.find((p) => p.id === order.propertyId)?.orgId;
    visa({ forening: id, ...(vy.order && id !== "all" && id !== `org:${orgId}` ? { order: null, underlag: null } : {}) });
  };
  // Vilken order och vilket underlag en flik visar.
  const orderIFlik = (flik) => {
    const { order, underlag } = (tab === flik ? vy : vy.kvar[flik]) || {};
    return {
      openOrderId: order || null,
      openBasisId: underlag || null,
      onOppnaOrder: (id) => visa({ order: id, underlag: null }),
      onOppnaUnderlag: (id) => visa({ underlag: id }),
      onTillbaka: tillbaka,
      onOppnaArende: (i) => oppnaTraff({ flik: "arenden", id: i.id, propertyId: i.propertyId }),
    };
  };
  // Ärendet eller checklistan som valdes i sökningen eller översikten. Fliken rullar fram
  // till det och nollställer sedan värdet.
  const [oppna, setOppna] = useState(null); // null | { flik, id }
  const oppnaIFlik = (flik) => ({ oppnaId: oppna?.flik === flik ? oppna.id : null, onOppnad: () => setOppna(null) });
  // Standalone-läget avgörs vid start och styr om navigeringen visas som
  // hamburgermeny (installerad app) eller som flikrad (webbläsare).
  const [isStandalone] = useState(detectStandalone);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(varnaVidStangning, []);
  const [toast, setToast] = useState(null);
  const [orgModal, setOrgModal] = useState(null); // null | "list" | "add" | { editId }
  const [path, goTo, behall] = usePath();
  // Driftrapport och resten av appen har var sin vy. Den man lämnar ligger kvar dold
  // om något är halvskrivet.
  const iDrift = path === DRIFT_PATH || path.startsWith(`${DRIFT_PATH}/`);
  const driftPath = useRef(null);
  const n2Visad = useRef(false);
  if (iDrift) driftPath.current = path;
  else if (!behall) driftPath.current = null;
  if (!iDrift) n2Visad.current = true;
  else if (!behall) n2Visad.current = false;

  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(null), 2600);
      return () => clearTimeout(t);
    }
  }, [toast]);

  const notify = (msg) => setToast(msg);

  // Om den valda föreningen tas bort, gå tillbaka till "Alla" — men rör
  // aldrig "Alla" i sig, det är alltid ett giltigt läge.
  //
  // OBS: värdet är "org:<id>" och ska jämföras mot FÖRENINGARNA. Jämförs det
  // mot fastigheternas id hittas aldrig någon matchning, och väljaren slår
  // tillbaka till "Alla" så fort man väljer något.
  useEffect(() => {
    if (!state || propertyId === "all") return;
    const orgId = propertyId.startsWith("org:") ? propertyId.slice(4) : null;
    const stillExists = orgId
      ? (state.organizations || []).some((o) => o.id === orgId)
      : state.properties.some((p) => p.id === propertyId);
    if (!stillExists) {
      visa({ forening: "all", order: null, underlag: null }, { ersatt: true });
    }
  }, [state, propertyId]);

  if (loadError && !loading) {
    return (
      <div style={S.loadingScreen}>
        <style>{FONT_IMPORT}</style>
        <div role="alert" style={{ fontFamily: "Inter, sans-serif", color: "#1C1915", maxWidth: 380, padding: "0 20px", textAlign: "center", lineHeight: 1.5 }}>
          {loadError}
        </div>
        <button type="button" style={{ ...S.primaryBtn, marginTop: 18 }} className="fk-btn" onClick={reload}>
          Försök igen
        </button>
        <button type="button" style={{ ...S.linkBtn, marginTop: 14 }} className="fk-btn" onClick={loggaUt}>
          Logga ut
        </button>
      </div>
    );
  }

  if (loading || !state) {
    return (
      <div style={S.loadingScreen}>
        <style>{FONT_IMPORT}</style>
        <div style={S.stampSpin} />
        <div style={{ fontFamily: "Inter, sans-serif", color: "#756B5B", marginTop: 14 }}>
          Laddar journalen…
        </div>
      </div>
    );
  }

  if (osparat.length > 0) {
    return <OsparatRuta andringar={osparat} onSpara={sparaOsparat} onSlang={slangOsparat} />;
  }

  const properties = state.properties;
  const organizations = state.organizations || [];

  // propertyId kan ha två former:
  //   "all"          — samtliga föreningar
  //   "org:<id>"     — en förening
  // Varje förening har en intern post som bär uppgifter, ärenden och
  // debitering. Den skapas och underhålls automatiskt och syns aldrig i UI:t.
  const orgScopeId = propertyId.startsWith("org:") ? propertyId.slice(4) : null;
  const scopedProps =
    propertyId === "all"
      ? properties
      : orgScopeId
      ? properties.filter((p) => p.orgId === orgScopeId)
      : properties.filter((p) => p.id === propertyId);

  // Föreningens interna post, när en förening är vald.
  const selectedProperty = propertyId === "all" || orgScopeId ? null : scopedProps[0] || null;
  const selectedOrg = orgScopeId
    ? organizations.find((o) => o.id === orgScopeId) || null
    : selectedProperty
    ? organizations.find((o) => o.id === selectedProperty.orgId) || null
    : null;
  const billing = createBillingActions(state, setState, actorName, notify);

  const saveOrganizationForm = (payload) => {
    if (orgModal && orgModal !== "add" && orgModal !== "list") {
      setState(synkaKontroller({
        ...state,
        organizations: organizations.map((o) =>
          o.id === orgModal.editId ? { ...o, ...payload } : o
        ),
        // Fastigheten är en intern bärare av uppgifter, ärenden och debitering.
        // Den speglar föreningens namn och adress så att listor och PDF:er
        // fortsätter visa rätt sak utan att du behöver underhålla den.
        properties: state.properties.map((p) =>
          p.orgId === orgModal.editId
            ? { ...p, name: payload.name, address: payload.address || p.address }
            : p
        ),
      }, orgModal.editId));
      notify("Förening uppdaterad");
    } else {
      // Föreningen får direkt en fastighet med samma namn och adress. De flesta
      // föreningar har ett hus, och då ska byggnadsnivån vara osynlig. Har den
      // flera lägger man till dem efteråt under Fastigheter.
      const newOrg = { id: uid(), ...payload };
      const forstaFastighet = {
        id: uid(),
        orgId: newOrg.id,
        name: payload.name,
        address: payload.address || "",
        notes: "",
        contacts: [],
        rates: { FA: 0, TEK: 0, BIL: 0 },
        atemp: 0,
        boa: 0,
        loa: 0,
        biytor: 0,
        atempMode: "manual",
      };
      setState(synkaKontroller({
        ...state,
        organizations: [...organizations, newOrg],
        properties: [...state.properties, forstaFastighet],
        checklistTemplates: [...state.checklistTemplates, ...standardChecklistsFor(state, forstaFastighet.id)],
      }, newOrg.id));
      setPropertyId(`org:${newOrg.id}`);
      notify("Förening tillagd");
    }
    // I tomt läge finns ingen modal öppen — då ska vi inte öppna en.
    setOrgModal(null);
  };

  const removeOrganization = (id) => {
    const propIds = new Set(properties.filter((p) => p.orgId === id).map((p) => p.id));
    if (foreningensInnehall(state, id).underlag > 0) {
      notify("Föreningen har faktureringsunderlag och går inte att ta bort");
      return;
    }
    const orderIds = new Set(
      (state.billableOrders || []).filter((o) => propIds.has(o.propertyId)).map((o) => o.id)
    );
    setState({
      ...state,
      organizations: organizations.filter((o) => o.id !== id),
      properties: state.properties.filter((p) => p.orgId !== id),
      tasks: state.tasks.filter((t) => !propIds.has(t.propertyId)),
      checklistTemplates: state.checklistTemplates.filter((c) => !propIds.has(c.propertyId)),
      checklistRuns: state.checklistRuns.filter((r) => !propIds.has(r.propertyId)),
      issues: state.issues.filter((i) => !propIds.has(i.propertyId)),
      billableOrders: (state.billableOrders || []).filter((o) => !propIds.has(o.propertyId)),
      billableTimeEntries: (state.billableTimeEntries || []).filter((e) => !orderIds.has(e.orderId)),
      billablePurchases: (state.billablePurchases || []).filter((p) => !orderIds.has(p.orderId)),
      invoiceBasis: (state.invoiceBasis || []).filter((b) => !propIds.has(b.propertyId)),
      utilityReports: (state.utilityReports || []).filter((r) => r.orgId !== id),
      rapportlogg: (state.rapportlogg || []).filter((r) => r.orgId !== id),
    });
    if (propertyId === `org:${id}`) setPropertyId("all");
    notify("Förening raderad");
  };

  // Är en annan förening vald byts den till den som ordern eller ärendet hör till.
  const foreningFor = (pid) => {
    if (scopedProps.some((p) => p.id === pid)) return propertyId;
    const orgId = properties.find((p) => p.id === pid)?.orgId;
    return orgId ? `org:${orgId}` : "all";
  };
  const oppnaTraff = ({ flik, id, propertyId: pid }) => {
    const forening = foreningFor(pid);
    if (flik === "arenden" || flik === "checklistor") {
      setOppna({ flik, id });
      visa({ flik, forening });
    } else visa({ flik, forening, order: id, underlag: null });
  };

  // Från översikten: välj föreningen och gå till fliken, om någon är angiven.
  const visaForening = (pid, flik) => {
    const orgId = properties.find((p) => p.id === pid)?.orgId;
    visa({ ...(orgId ? { forening: `org:${orgId}` } : {}), ...(flik ? { flik } : {}) });
  };

  // Från ett ärende till felanmälan som gjordes av det.
  const oppnaOrderFran = (order) => visaOrder({ flik: flikForOrder(state, billing, order), forening: foreningFor(order.propertyId), order: order.id, underlag: null });

  const visaFlik = (id) => tab === id || !!vy.kvar[id];

  const tabs = [
    { id: "oversikt", label: "Översikt" },
    { id: "checklistor", label: "Checklistor" },
    { id: "arenden", label: "Ärenden" },
    { id: "felanmalan", label: "Felanmälan" },
    { id: "tillaggstjanst", label: "Tilläggstjänster" },
    { id: "debitering", label: "Debitering" },
    { id: "backup", label: "Backup" },
    // Egna delar av appen. De ligger för sig sist i menyn, skilda från det dagliga
    // arbetsflödet. Tillsyner är en egen app i public/besiktning.html som delar inloggning
    // och databas med N2-appen. Driftrapport ligger kvar här och byter bara vy, så att
    // en sparning som pågår aldrig avbryts av en sidladdning.
    { id: "driftrapport", label: "Driftrapport", open: () => goTo(driftPath.current || DRIFT_PATH), first: true },
    { id: "besiktning", label: "Tillsyner", open: () => window.location.assign("/besiktning.html") },
  ];


  return (
    <>
      {driftPath.current && (
        <div hidden={!iDrift}>
          <DriftrapportDel
            state={state}
            setState={setState}
            sub={driftPath.current.slice(DRIFT_PATH.length + 1)}
            goTo={goTo}
            n2Adress={adress}
            actor={actorName}
            notify={notify}
            saving={saving}
            lastSavedAt={lastSavedAt}
            error={error}
            retry={retry}
            toast={toast}
          />
        </div>
      )}
      {n2Visad.current && (
        <div hidden={iDrift}>
        <div style={S.app}>
          <style>{GLOBAL_CSS}</style>

          <Header
            properties={properties}
            organizations={organizations}
            propertyId={propertyId}
            setPropertyId={setPropertyId}
            onAddNew={() => setOrgModal("add")}
            onHem={() => { visa({ flik: "oversikt", forening: "all", order: null, underlag: null }); window.scrollTo(0, 0); }}
            userEmail={actorName}
            onLogout={loggaUt}
            saving={saving}
            lastSavedAt={lastSavedAt}
          />

          {properties.length === 0 ? (
            <main style={S.main} className="fk-scroll">
              <div style={{ maxWidth: 560, margin: "40px auto 0" }}>
                <div style={{ ...S.cardHeading, fontSize: 28, marginBottom: 6 }}>
                  Välkommen! Lägg till er första bostadsrättsförening
                </div>
                <div style={{ ...S.rowSub, marginBottom: 16 }}>
                  Allt i appen utgår från föreningen. Fyll i föreningskortet så skapas dess
                  fastighet automatiskt — har föreningen flera hus lägger du till dem efteråt
                  under Fastigheter.
                </div>
                <OrganizationForm kontrollSvar={kontrollSvar(state, null)} onSubmit={saveOrganizationForm} onCancel={null} />
              </div>
            </main>
          ) : (
            <>
              {isStandalone ? (
                <div style={S.menuBarWrap}>
                  <div style={S.menuBar}>
                    <button
                      type="button"
                      className="fk-btn"
                      onClick={() => setMenuOpen((o) => !o)}
                      style={S.hamburgerBtn}
                      aria-label={menuOpen ? "Stäng meny" : "Öppna meny"}
                      aria-expanded={menuOpen}
                    >
                      <span style={S.hamburgerIcon}>{menuOpen ? "✕" : "☰"}</span>
                      <span style={S.menuBarLabel}>
                        {tabs.find((t) => t.id === tab)?.label || "Meny"}
                      </span>
                    </button>
                  </div>
                  {menuOpen && (
                    <>
                      <div style={S.menuBackdrop} onClick={() => setMenuOpen(false)} />
                      <nav style={S.menuPanel} className="fk-scroll">
                        {tabs.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            className="fk-tab-btn"
                            onClick={() => {
                              if (t.open) t.open();
                              else setTab(t.id);
                              setMenuOpen(false);
                            }}
                            style={{ ...S.menuItem, ...(tab === t.id ? S.menuItemActive : {}), ...(t.open ? S.menuItemOwn : {}), ...(t.first ? S.menuItemSeparate : {}) }}
                          >
                            {t.label}
                          </button>
                        ))}
                      </nav>
                    </>
                  )}
                </div>
              ) : (
                <nav style={S.tabRow} className="fk-scroll">
                  {tabs.map((t) => (
                    <button
                      key={t.id}
                      className="fk-tab-btn"
                      onClick={() => (t.open ? t.open() : setTab(t.id))}
                      style={{ ...S.tabBtn, ...(tab === t.id ? S.tabBtnActive : {}), ...(t.open ? S.tabBtnOwn : {}), ...(t.first ? S.tabBtnSeparate : {}) }}
                    >
                      {t.label}
                    </button>
                  ))}
                </nav>
              )}

              <main style={S.main} className="fk-scroll">
                <Sok state={state} billing={billing} onOppna={oppnaTraff} />
                {visaFlik("oversikt") && (
                  <div data-flik="oversikt" hidden={tab !== "oversikt"}>
                    <Oversikt
                      state={state}
                      scopedProps={scopedProps}
                      selectedProperty={selectedProperty}
                      selectedOrg={selectedOrg}
                      billing={billing}
                      setTab={setTab}
                      onVisaForening={visaForening}
                      onOppna={oppnaTraff}
                      onEditOrg={() => setOrgModal({ editId: selectedOrg.id })}
                      onRemoveOrg={removeOrganization}
                    />
                  </div>
                )}
                {visaFlik("checklistor") && (
                  <div data-flik="checklistor" hidden={tab !== "checklistor"}>
                    <Checklistor
                      {...oppnaIFlik("checklistor")}
                      state={state}
                      setState={setState}
                      scopedProps={scopedProps}
                      actor={actorName}
                      notify={notify}
                      onEditOrg={(id) => setOrgModal({ editId: id })}
                    />
                  </div>
                )}
                {visaFlik("arenden") && (
                  <div data-flik="arenden" hidden={tab !== "arenden"}>
                    <Arenden
                      {...oppnaIFlik("arenden")}
                      onOppnaOrder={oppnaOrderFran}
                      state={state}
                      setState={setState}
                      scopedProps={scopedProps}
                      actor={actorName}
                      notify={notify}
                    />
                  </div>
                )}
                {visaFlik("felanmalan") && (
                  <div data-flik="felanmalan" hidden={tab !== "felanmalan"}>
                    <ArendeQueue
                      type="felanmalan"
                      {...orderIFlik("felanmalan")}
                      title="Felanmälningar"
                      newLabel="+ Ny felanmälan"
                      titleFieldLabel="Vad är felet?"
                      titlePlaceholder="t.ex. Läckande stamledning"
                      emptyText="Inga pågående felanmälningar. Registrera en, och klarmarkera när jobbet är utfört — då flyttas den till Debitering."
                      state={state}
                      scopedProps={scopedProps}
                      billing={billing}
                      notify={notify}
                    />
                  </div>
                )}
                {visaFlik("tillaggstjanst") && (
                  <div data-flik="tillaggstjanst" hidden={tab !== "tillaggstjanst"}>
                    <ArendeQueue
                      type="tillaggstjanst"
                      {...orderIFlik("tillaggstjanst")}
                      title="Tilläggstjänster"
                      newLabel="+ Ny tilläggstjänst"
                      titleFieldLabel="Vad gäller tjänsten?"
                      titlePlaceholder="t.ex. Extra röjning på begäran"
                      emptyText="Inga pågående tilläggstjänster. Registrera en, och klarmarkera när jobbet är utfört — då flyttas den till Debitering."
                      state={state}
                      scopedProps={scopedProps}
                      billing={billing}
                      notify={notify}
                    />
                  </div>
                )}
                {visaFlik("debitering") && (
                  <div data-flik="debitering" hidden={tab !== "debitering"}>
                    <Debitering
                      {...orderIFlik("debitering")}
                      state={state}
                      scopedProps={scopedProps}
                      billing={billing}
                      notify={notify}
                    />
                  </div>
                )}
                {visaFlik("backup") && (
                  <div data-flik="backup" hidden={tab !== "backup"}>
                    <Backup state={state} setState={setState} notify={notify} lastSavedAt={lastSavedAt} />
                  </div>
                )}
              </main>
            </>
          )}

          {fraga && (
            <Modal onClose={stangFraga}>
              <div role="alertdialog" aria-label="Halvskrivet">
                <div style={{ ...S.cardHeading, fontSize: 26, marginBottom: 8 }}>Du har något halvskrivet</div>
                <p style={{ fontSize: 14.5, lineHeight: 1.5, margin: "0 0 16px" }}>Det är inte sparat och försvinner om du {fraga.order ? "öppnar en annan order där" : "går tillbaka"} nu.</p>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button type="button" style={S.primaryBtn} className="fk-btn" onClick={stangFraga}>Stanna kvar</button>
                  <button type="button" style={S.secondaryBtn} className="fk-btn" onClick={() => { stangFraga(); fraga.gaVidare(); }}>{fraga.order ? "Öppna ändå" : "Gå tillbaka ändå"}</button>
                </div>
              </div>
            </Modal>
          )}

          {orgModal && (
            <Modal onClose={() => setOrgModal(null)}>
              <div style={{ ...S.cardHeading, fontSize: 28, marginBottom: 14 }}>
                {orgModal === "add" ? "Ny förening" : "Redigera förening"}
              </div>
              <OrganizationForm
                initial={orgModal === "add" ? null : organizations.find((o) => o.id === orgModal.editId)}
                kontrollSvar={kontrollSvar(state, orgModal === "add" ? null : organizations.find((o) => o.id === orgModal.editId))}
                onSubmit={saveOrganizationForm}
                onCancel={() => setOrgModal(null)}
              />
            </Modal>
          )}

          {error && (
            <div style={S.errorBar}>
              {error}
              <button onClick={retry} style={S.retryBtn}>Försök spara igen</button>
            </div>
          )}
          {toast && <div style={S.toast}>{toast}</div>}
        </div>
        </div>
      )}
    </>
  );
}
