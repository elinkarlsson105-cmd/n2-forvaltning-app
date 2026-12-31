import React, { useState, useEffect, useCallback, useRef } from "react";
import { todayISO, fmtDate, fmtDateFull, monthLabel } from "./datum.js";
import { GLOBAL_CSS, S } from "./utseende.js";
import { savedText, EmptyNote } from "./gemensamt.jsx";
import { loggaUt } from "./Utloggning.jsx";
import { harHalvskrivet } from "./halvskrivet.js";
import { DRIFT_TABS, manadsLage } from "./rapporter.js";
import { DriftGuide } from "./DriftGuide.jsx";
import { DriftAnalysVy } from "./DriftAnalysVy.jsx";
import { DriftRapportVy } from "./DriftRapportVy.jsx";
import { DriftInstallningar, Driftrapporter } from "./Driftrapporter.jsx";

/* ------------------------------ driftrapport: egen del av appen ------------------------------ */

export const DRIFT_PATH = "/driftrapport";
const currentPath = () => window.location.pathname.replace(/\/+$/, "") || "/";

// Adressen styr vilken del av appen som visas, så att telefonens och
// webbläsarens bakåtknapp fungerar och en förenings rapport går att bokmärka.
export function usePath() {
  // behall: något var halvskrivet när adressen byttes, så vyn man lämnar ska ligga kvar.
  const [{ path, behall }, setPath] = useState(() => ({ path: currentPath(), behall: false }));
  useEffect(() => {
    const sync = () => setPath({ path: currentPath(), behall: harHalvskrivet(document) });
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  const goTo = useCallback((to) => {
    window.history.pushState(null, "", to);
    setPath({ path: currentPath(), behall: harHalvskrivet(document) });
    window.scrollTo(0, 0);
  }, []);
  return [path, goTo, behall];
}

// Startsidan listar föreningarna. Väljer man en öppnas dess driftrapporter.
export function DriftrapportDel({ state, setState, sub, goTo, n2Adress, actor, notify, saving, lastSavedAt, error, retry, toast }) {
  const organizations = state.organizations || [];
  const [orgId, view] = sub.split("/");
  const org = organizations.find((o) => o.id === orgId) || null;
  const tab = DRIFT_TABS.some((t) => t.id === view) ? view : "";
  const tabPath = (id) => `${DRIFT_PATH}/${orgId}${id ? `/${id}` : ""}`;
  const goTab = (id) => goTo(tabPath(id));
  // På mobil ryms inte alla flikar, så den valda rullas fram.
  const tabsRef = useRef(null);
  useEffect(() => {
    const nav = tabsRef.current, active = nav?.querySelector("[aria-current]");
    if (active) nav.scrollLeft = active.offsetLeft - nav.offsetLeft - 40;
  }, [tab, orgId]);
  const scopedProps = org ? state.properties.filter((p) => p.orgId === org.id) : [];

  const link = (to) => ({
    href: to,
    onClick: (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      goTo(to);
    },
  });

  return (
    <div style={S.app}>
      <style>{GLOBAL_CSS}</style>
      <header style={S.header}>
        <div style={S.headerLeft}>
          <a {...link(DRIFT_PATH)} aria-label="Driftrapport, till listan" style={{ display: "flex" }}>
            <img src="/n2-logo-full-white.png" alt="N2" style={S.headerLogo} />
          </a>
          <div style={S.subtitle}>Driftrapport</div>
          <div style={S.subtitle}>{savedText(saving, lastSavedAt, "")}</div>
        </div>
        <nav style={S.ownNav}>
          <a {...link(n2Adress)} style={S.ownNavLink}>N2-appen</a>
          <button type="button" onClick={loggaUt} style={S.logoutBtn} className="fk-btn">
            Logga ut
          </button>
        </nav>
      </header>

      {org && (
        <section style={S.ownHero}>
          <a {...link(DRIFT_PATH)} style={S.ownBack}>← Alla föreningar</a>
          <h1 style={S.ownHeroTitle}>{org.name}</h1>
          <nav ref={tabsRef} style={S.ownTabs} aria-label="Delar">
            {DRIFT_TABS.map((t) => (
              <a
                key={t.id}
                {...link(tabPath(t.id))}
                aria-current={t.id === tab ? "page" : undefined}
                style={{ ...S.tabBtn, ...S.ownTab, ...(t.id === tab ? S.tabBtnActive : {}) }}
              >
                {t.label}
              </a>
            ))}
          </nav>
        </section>
      )}

      <main style={S.main} className="fk-scroll">
        {!org && (
          <div style={{ marginBottom: 22 }}>
            <h1 style={S.h2}>Välj förening</h1>
            <p style={S.ownHeroText}>Registrera avläsningar, följ förbrukningen och skicka rapporten.</p>
          </div>
        )}
        {org ? (
          // Flikarna med formulär finns kvar när man byter flik, så att inget halvskrivet försvinner.
          <React.Fragment key={org.id}>
            <div hidden={tab !== "avlasning"}>
              <Driftrapporter
                state={state}
                setState={setState}
                scopedProps={scopedProps}
                selectedOrg={org}
                actor={actor}
                notify={notify}
                goTab={goTab}
              />
            </div>
            <div hidden={tab !== "installningar"}>
              <DriftInstallningar state={state} setState={setState} org={org} notify={notify} />
            </div>
            {tab === "" && <DriftGuide state={state} org={org} scopedProps={scopedProps} goTab={goTab} />}
            <div hidden={tab !== "analys"}>
              <DriftAnalysVy state={state} setState={setState} org={org} actor={actor} notify={notify} goTab={goTab} />
            </div>
            {tab === "rapport" && (
              <DriftRapportVy state={state} setState={setState} org={org} scopedProps={scopedProps} actor={actor} notify={notify} goTab={goTab} />
            )}
          </React.Fragment>
        ) : organizations.length === 0 ? (
          <EmptyNote text="Inga föreningar ännu. Lägg till den första i N2-appen." />
        ) : (
          <div style={S.ownGrid}>
            {organizations.map((o) => {
              const latest = (state.utilityReports || [])
                .filter((r) => r.orgId === o.id)
                .reduce((a, r) => (!a || r.month > a.month ? r : a), null);
              const nu = manadsLage(state, o);
              const sent = (state.rapportlogg || [])
                .filter((l) => l.orgId === o.id)
                .reduce((a, l) => (!a || l.datum > a.datum ? l : a), null);
              return (
                <a key={o.id} {...link(`${DRIFT_PATH}/${o.id}`)} style={S.ownCard} className="fk-btn">
                  <div style={S.cardHeading}>{o.name}</div>
                  {o.address && <div style={S.rowSub}>{o.address}</div>}
                  {nu && (
                    <div style={{ marginTop: 10, fontSize: 15, fontWeight: 600, color: nu.lage === "klar" ? "#2F6B47" : "#96600A" }}>
                      {{ klar: `✓ ${monthLabel(nu.month)} är klar`, utkast: `${monthLabel(nu.month)} är ett utkast`, saknas: `${monthLabel(nu.month)} är inte avläst` }[nu.lage]}
                    </div>
                  )}
                  {(!nu || nu.lage === "saknas") && <div style={S.ownCardRow}>
                    <span>
                      {latest
                        ? `Senaste avläsning: ${monthLabel(latest.month)}`
                        : o.startDatum > todayISO()
                        ? `Startar ${fmtDateFull(o.startDatum)}`
                        : "Ingen rapport ännu"}
                    </span>
                  </div>}
                  {sent && <div style={{ ...S.rowSub, marginTop: 6 }}>Senast skickad {fmtDate(sent.datum)}</div>}
                </a>
              );
            })}
          </div>
        )}
      </main>

      {error && (
        <div style={S.errorBar}>
          {error}
          <button onClick={retry} style={S.retryBtn}>Försök spara igen</button>
        </div>
      )}
      {toast && <div style={S.toast}>{toast}</div>}
    </div>
  );
}
