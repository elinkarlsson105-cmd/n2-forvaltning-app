import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "./lib/supabaseClient";
import { seedState, normalize } from "./data.js";
import { lockReports } from "./energi.js";
import { laggOsparat, taBortOsparat, hamtaOsparat } from "./osparat.js";

/* ------------------------------------------------------------------ */
/*  Fönsterkort — planeringsverktyg för fastighetsskötare              */
/*  Design: besiktningsprotokoll / stämpelkort som visuell metafor.    */
/*  Varje återkommande uppgift är ett "kort" som stämplas när det är   */
/*  utfört — precis som de fysiska besiktningskorten man ser i         */
/*  hissar och pannrum.                                                */
/*                                                                      */
/*  Data lagras i Supabase (Postgres) i en delad rad (id="shared").    */
/*  Ändringar synkas i realtid mellan alla som har appen öppen.        */
/* ------------------------------------------------------------------ */

const ROW_ID = "shared";
const TABLE = "fonsterkort_state";

/* ------------------------------ storage (Supabase) ------------------------------ */

const sameJson = (a, b) => a === b || JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));
// Databasen lagrar nycklarna i egen ordning, så ordningen får inte påverka jämförelsen.
function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (!v || typeof v !== "object") return v;
  return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]));
}
const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const isRows = (v) => Array.isArray(v) && v.every((x) => isObj(x) && x.id);

// Slår ihop två ändringar av samma utgångsläge: base = läget båda utgick från,
// mine = ändringen här, theirs = det som ligger i databasen nu. Har båda ändrat
// samma uppgift gäller den som sparas sist, alltså mine.
function mergeValue(base, mine, theirs, depth = 0) {
  if (sameJson(mine, base)) return theirs;
  if (sameJson(theirs, base) || sameJson(mine, theirs)) return mine;
  // Listor i journalen (ordrar, tidrader ...) slås ihop rad för rad.
  if (depth === 1 && isRows(mine) && isRows(theirs)) {
    const b = new Map((isRows(base) ? base : []).map((x) => [x.id, x]));
    const m = new Map(mine.map((x) => [x.id, x]));
    const inTheirs = new Set(theirs.map((x) => x.id));
    const rows = [];
    theirs.forEach((t) => {
      if (m.has(t.id)) rows.push(mergeValue(b.get(t.id), m.get(t.id), t, 2));
      // Borttagen här: ta bort den, om ingen annan har ändrat raden under tiden.
      else if (!b.has(t.id) || !sameJson(b.get(t.id), t)) rows.push(t);
    });
    mine.forEach((x) => {
      if (inTheirs.has(x.id)) return;
      if (!b.has(x.id) || !sameJson(b.get(x.id), x)) rows.push(x);
    });
    return rows;
  }
  if (isObj(mine) && isObj(theirs)) {
    const b = isObj(base) ? base : {};
    const out = {};
    new Set([...Object.keys(theirs), ...Object.keys(mine)]).forEach((k) => {
      const v = mergeValue(b[k], mine[k], theirs[k], depth + 1);
      if (v !== undefined) out[k] = v;
    });
    return out;
  }
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const b = Array.isArray(base) ? base : [];
    // Avbockade punkter: båda sidors bockar och urbockningar gäller.
    if ([...mine, ...theirs].every((x) => typeof x === "string")) {
      return [...theirs.filter((x) => mine.includes(x) || !b.includes(x)), ...mine.filter((x) => !theirs.includes(x) && !b.includes(x))];
    }
    // Loggar: det som lagts till här hamnar efter det som redan finns.
    if (mine.length > b.length && sameJson(mine.slice(0, b.length), b)) return [...theirs, ...mine.slice(b.length)];
  }
  return mine;
}

function mergeState(base, mine, theirs) {
  const merged = mergeValue(base, mine, theirs);
  // Två nya ordrar kan ha fått samma nummer. Den som sparas sist får nästa lediga.
  const known = new Set((theirs.billableOrders || []).map((o) => o.id));
  const taken = new Set((theirs.billableOrders || []).map((o) => o.orderNumber));
  let nextNr = Math.max(theirs.nextOrderNumber || 1, mine.nextOrderNumber || 1);
  const billableOrders = (merged.billableOrders || []).map((o) => {
    if (known.has(o.id)) return o;
    const orderNumber = taken.has(o.orderNumber) ? nextNr++ : o.orderNumber;
    taken.add(orderNumber);
    return orderNumber === o.orderNumber ? o : { ...o, orderNumber };
  });
  return { ...merged, billableOrders, nextOrderNumber: nextNr };
}

async function fetchJournal() {
  const { data, error } = await supabase.from(TABLE).select("data, updated_at").eq("id", ROW_ID).maybeSingle();
  if (error) throw error;
  return data ? { data: normalize(data.data), version: data.updated_at } : null;
}

const LOAD_ERROR = "Kunde inte hämta journalen. Kontrollera internetanslutningen och försök igen. Inget har ändrats eller sparats.";
const SAVE_ERROR = "Kunde inte spara just nu (kontrollera internetanslutning). Ändringen finns kvar i vyn — stäng inte appen, utan tryck på \"Försök spara igen\".";

export function useAppState(anvandare) {
  const [state, setView] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [lastSavedAt, setLastSavedAt] = useState(null);
  // Ändringar från förra gången som aldrig hann sparas.
  const [osparat, setOsparat] = useState([]);

  // server  = det senaste vi vet ligger i databasen, med tidsstämpeln som version
  // current = det som visas, inklusive ändringar som inte är sparade än
  const server = useRef(null);
  const current = useRef(null);
  const rendered = useRef(null);
  rendered.current = state;
  const dirty = useRef(false);
  const running = useRef(false);
  const recheck = useRef(false);
  const show = (next) => {
    current.current = next;
    setView(next);
  };

  // Hämtar journalen. Misslyckas det första gången visas ett felmeddelande och
  // ingenting går att ändra, så att en tom journal aldrig kan sparas över den riktiga.
  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      let row = await fetchJournal();
      if (!row) {
        // Ingen rad ännu. insert kan aldrig skriva över en rad som redan finns.
        const { error: insertError } = await supabase.from(TABLE).insert({ id: ROW_ID, data: seedState() });
        if (insertError) throw insertError;
        row = await fetchJournal();
        if (!row) throw new Error("Journalen gick inte att läsa");
      }
      // Det som ändå kom fram till databasen behöver ingen fråga.
      const kvar = [];
      for (const x of await hamtaOsparat(anvandare)) {
        if (sameJson(mergeState(x.bas, normalize(x.mitt), row.data), row.data)) taBortOsparat(x.id);
        else kvar.push(x);
      }
      setOsparat(kvar);
      server.current = row;
      show(row.data);
    } catch (err) {
      console.error("Kunde inte hämta data från Supabase:", err);
      setLoadError(LOAD_ERROR);
    } finally {
      setLoading(false);
    }
  }, [anvandare]);

  // Hämtar det senaste när någon annan har sparat, eller när appen öppnas igen.
  const refresh = useCallback(async () => {
    if (!server.current) return;
    if (running.current) {
      recheck.current = true;
      return;
    }
    try {
      const row = await fetchJournal();
      if (!row) return;
      if (running.current) {
        recheck.current = true;
        return;
      }
      if (row.version === server.current.version && sameJson(row.data, server.current.data)) return;
      show(dirty.current ? mergeState(server.current.data, current.current, row.data) : row.data);
      server.current = row;
    } catch (err) {
      console.error("Kunde inte uppdatera från Supabase:", err);
    }
  }, []);

  // Sparar en ändring i taget. Skrivningen går bara igenom om databasen fortfarande
  // har den version vi utgick från. Annars hämtas den nya och ändringarna slås ihop.
  const flush = useCallback(async () => {
    if (running.current || !server.current) return;
    running.current = true;
    setSaving(true);
    let failures = 0;
    let conflicts = 0;
    while (dirty.current) {
      const sent = current.current;
      dirty.current = false;
      try {
        const { data: rows, error: saveError } = await supabase
          .from(TABLE)
          .update({ data: sent, updated_at: new Date().toISOString() })
          .eq("id", ROW_ID)
          .eq("updated_at", server.current.version)
          .select("data, updated_at");
        if (saveError) throw saveError;
        if (!rows?.length) {
          conflicts += 1;
          if (conflicts > 5) throw new Error("Journalen ändras hela tiden av någon annan");
          const row = await fetchJournal();
          if (!row) throw new Error("Journalen gick inte att läsa");
          show(mergeState(server.current.data, current.current, row.data));
          server.current = row;
          dirty.current = true;
          continue;
        }
        // Databasen kan ha lagt till något vid sparningen, t.ex. en ny felanmälan.
        const saved = normalize(rows[0].data);
        if (!sameJson(saved, sent)) {
          show(current.current === sent ? saved : mergeState(sent, current.current, saved));
        }
        server.current = { data: saved, version: rows[0].updated_at };
        failures = 0;
        setError(null);
        setLastSavedAt(new Date());
      } catch (err) {
        console.error("Kunde inte spara till Supabase:", err);
        dirty.current = true;
        failures += 1;
        if (failures > 1) {
          setError(SAVE_ERROR);
          break;
        }
        await new Promise((r) => setTimeout(r, 800));
      }
    }
    running.current = false;
    setSaving(false);
    if (!dirty.current) taBortOsparat();
    if (recheck.current) {
      recheck.current = false;
      refresh();
    }
  }, [refresh]);

  useEffect(() => {
    load();
    // Realtidsprenumeration: när någon annan sparar hämtas det nya läget. Vår egen
    // sparning känns igen på versionen.
    const channel = supabase
      .channel("fonsterkort-state-changes")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: TABLE, filter: `id=eq.${ROW_ID}` },
        (payload) => {
          const { updated_at: version, data } = payload.new || {};
          const known = server.current;
          // Innehållet jämförs också, om något skrivs i databasen utan ny tidsstämpel.
          if (known && version && data && Date.parse(version) === Date.parse(known.version) && sameJson(normalize(data), known.data)) return;
          refresh();
        }
      )
      .subscribe();
    // En telefon som har sovit har missat andras ändringar.
    const wake = () => {
      if (document.visibilityState === "hidden") return;
      if (dirty.current) flush();
      else refresh();
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    // Webbläsaren frågar innan sidan stängs om något inte är sparat än.
    const varna = (e) => {
      if (!dirty.current && !running.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", varna);
    return () => {
      supabase.removeChannel(channel);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      window.removeEventListener("beforeunload", varna);
    };
  }, [load, refresh, flush]);

  // Tar det nya läget, eller en funktion av det senaste när något har hunnit
  // ändras under tiden (t.ex. medan ett mejl skickas).
  const persist = useCallback(
    (update) => {
      const cur = current.current;
      if (!cur) return;
      let next = typeof update === "function" ? update(cur) : update;
      // Kom något nytt in efter att vyn ritades bygger ändringen på det äldre läget.
      if (typeof update !== "function" && rendered.current !== cur) next = mergeState(rendered.current, next, cur);
      show(lockReports(cur, next));
      dirty.current = true;
      laggOsparat(anvandare, server.current.data, current.current);
      flush();
    },
    [flush, anvandare]
  );

  // Lägger in det som inte hann sparas i det som gäller nu, på samma sätt som när
  // två har ändrat samtidigt.
  const sparaOsparat = useCallback(() => {
    persist((cur) => osparat.reduce((s, x) => mergeState(x.bas, normalize(x.mitt), s), cur));
    osparat.forEach((x) => taBortOsparat(x.id));
    setOsparat([]);
  }, [osparat, persist]);
  const slangOsparat = useCallback(() => {
    osparat.forEach((x) => taBortOsparat(x.id));
    setOsparat([]);
  }, [osparat]);

  return { state, setState: persist, loading, loadError, reload: load, saving, error, retry: flush, lastSavedAt, osparat, sparaOsparat, slangOsparat };
}
