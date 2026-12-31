import { useState, useEffect, useCallback } from "react";
import { supabase } from "./lib/supabaseClient";
import { S } from "./utseende.js";
import { finnsOsparat, rensaOsparat } from "./osparat.js";

/* ------------------------------------------------------------------ */
/*  Utloggning. Tillsyner (public/besiktning.html) delar inloggning    */
/*  med N2-appen och sparar protokoll, foton och underskrift på        */
/*  enheten. De ska inte ligga kvar när man loggar ut härifrån.        */
/* ------------------------------------------------------------------ */
const TILLSYN_DB = "n2-besiktning";
const TILLSYN_MINNEN = ["n2-besiktning-underlag", "n2-besiktning-underskrift"];

// Öppnar Tillsyners lagring om den finns. Skapar den aldrig: en tom databas
// utan tabeller skulle göra att Tillsyner inte kan spara på enheten.
const oppnaTillsynslagring = () =>
  new Promise((resolve) => {
    try {
      const q = indexedDB.open(TILLSYN_DB);
      q.onupgradeneeded = () => q.transaction.abort();
      q.onsuccess = () => resolve(q.result);
      q.onerror = () => resolve(null);
    } catch (e) {
      resolve(null);
    }
  });

async function medTillsynslagring(lage, f, annars) {
  const db = await oppnaTillsynslagring();
  if (!db) return annars;
  try {
    const lager = [...db.objectStoreNames];
    if (!lager.length) return annars;
    return await new Promise((resolve, reject) => {
      const t = db.transaction(lager, lage);
      const svar = f(t, lager);
      t.oncomplete = () => resolve(svar?.result);
      t.onerror = t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

export const raknaOskickadeTillsyner = async () => {
  const docs = await medTillsynslagring(
    "readonly",
    (t, lager) => (lager.includes("docs") ? t.objectStore("docs").getAll() : null),
    []
  );
  return (docs || []).filter((d) => d.osparad).length;
};

const rensaTillsynerPaEnheten = async () => {
  TILLSYN_MINNEN.forEach((k) => localStorage.removeItem(k));
  await medTillsynslagring("readwrite", (t, lager) => void lager.forEach((l) => t.objectStore(l).clear()));
};

export const loggaUt = () => window.dispatchEvent(new Event("n2-logga-ut"));

export function LoggaUtRuta() {
  const [lage, setLage] = useState(null); // null | { oskickade, osparat } | { fel }

  const slutfor = useCallback(async () => {
    setLage(null);
    const { error } = await supabase.auth.signOut();
    // Utan nät kan utloggningen ge fel fast enheten ändå är utloggad.
    if (error && (await supabase.auth.getSession()).data.session) {
      setLage({ fel: "Det gick inte att logga ut. Kontrollera nätet och försök igen." });
      return;
    }
    await rensaOsparat();
    try {
      await rensaTillsynerPaEnheten();
    } catch (e) {
      console.error("Kunde inte rensa Tillsyner på enheten", e);
    }
  }, []);

  useEffect(() => {
    const starta = async () => {
      let oskickade = 0;
      try {
        oskickade = await raknaOskickadeTillsyner();
      } catch (e) {
        setLage({ fel: "Det gick inte att kontrollera om alla tillsyner är skickade. Öppna Tillsyner och logga ut därifrån." });
        return;
      }
      const osparat = await finnsOsparat();
      if (oskickade || osparat) setLage({ oskickade, osparat });
      else slutfor();
    };
    window.addEventListener("n2-logga-ut", starta);
    return () => window.removeEventListener("n2-logga-ut", starta);
  }, [slutfor]);

  if (!lage) return null;
  return (
    <div style={S.modalBackdrop} onClick={() => setLage(null)}>
      <div role="dialog" aria-modal="true" aria-label="Logga ut" style={{ ...S.modalPanel, maxWidth: 420, fontFamily: "Inter, sans-serif", color: "#1C1915" }} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ ...S.sectionTitle, marginTop: 0 }}>{lage.fel ? "Du är fortfarande inloggad" : "Logga ut ändå?"}</h2>
        <p style={{ fontSize: 14, lineHeight: 1.5 }}>
          {lage.fel}
          {lage.osparat && "Den senaste ändringen i N2-appen är inte sparad än. Loggar du ut nu försvinner den. Avbryt och tryck på Försök spara igen när du har nät. "}
          {lage.oskickade > 0 &&
            `${lage.oskickade === 1 ? "En ändring" : `${lage.oskickade} ändringar`} i Tillsyner har inte skickats än och finns bara på den här enheten. Loggar du ut nu försvinner det. Öppna Tillsyner med nät först, så skickas allt.`}
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
          <button type="button" style={{ ...S.secondaryBtnSmall, fontFamily: "inherit" }} className="fk-btn" onClick={() => setLage(null)}>
            {lage.fel ? "Stäng" : "Avbryt"}
          </button>
          {!lage.fel && (
            <button type="button" style={{ ...S.primaryBtnSmall, background: "#A62F1E", color: "#FFFFFF", fontFamily: "inherit" }} className="fk-btn" onClick={slutfor}>
              Logga ut och ta bort
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
