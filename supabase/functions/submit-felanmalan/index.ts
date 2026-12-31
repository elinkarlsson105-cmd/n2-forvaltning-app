// Supabase Edge Function: submit-felanmalan
//
// Publik funktion (ingen inloggning krävs) som tar emot boendeformuläret och
// lägger in det i appens journal: som felanmälan (Felanmälan-fliken) eller som
// övrigt ärende (Ärenden-fliken). Boende får aldrig läsa något ur databasen.
//
// Spärrar mot massutskick räknas på det som redan ligger i journalen, så ingen
// ny tabell behövs och inga ip-adresser sparas.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MINUT = 60_000;
const TIMME = 60 * MINUT;
// Så många inskick från formuläret tas emot. Höj siffrorna om riktiga anmälningar stoppas.
const MAX_PER_FORENING_TIMME = 15;
const MAX_TOTALT_TIMME = 40;
const MAX_TOTALT_DYGN = 100;
const MAX_TECKEN = 20_000; // hela inskicket
const MAX_FORSOK = 8;

const svar = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: corsHeaders });

// Dagens datum i Sverige. Servern går på UTC och ligger annars en dag efter runt midnatt.
const todayISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm" });

const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return svar({ error: "Fel sorts anrop." }, 405);

  try {
    if (Number(req.headers.get("content-length") || 0) > MAX_TECKEN * 4) {
      return svar({ error: "Meddelandet är för långt." }, 413);
    }
    const raw = await req.text();
    if (raw.length > MAX_TECKEN) return svar({ error: "Meddelandet är för långt." }, 413);

    // deno-lint-ignore no-explicit-any
    let body: any;
    try {
      body = JSON.parse(raw);
    } catch {
      body = null;
    }
    if (!body || typeof body !== "object") return svar({ error: "Formuläret gick inte att läsa." }, 400);

    // Robotfälla: ett dolt fält som riktiga besökare aldrig fyller i. Låtsas att allt gick bra.
    if (body.honeypot) return svar({ success: true });

    const { propertyId, category } = body;
    const falt = {
      title: text(body.title, 200),
      description: text(body.description, 2000),
      reporterName: text(body.reporterName, 100),
      reporterContact: text(body.reporterContact, 100),
      reporterAddress: text(body.reporterAddress, 150),
      propertyId,
    };
    if (
      typeof propertyId !== "string" || !propertyId ||
      (category !== "felanmalan" && category !== "ovrigt") ||
      !falt.title || !falt.description || !falt.reporterName || !falt.reporterContact || !falt.reporterAddress
    ) {
      return svar({ error: "Kategori, namn, adress, telefonnummer och beskrivning krävs." }, 400);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const id = crypto.randomUUID();
    const lista = category === "ovrigt" ? "issues" : "billableOrders";

    // Hela journalen ligger i en rad. Den skrivs bara om ingen annan har sparat sedan den
    // lästes. Annars läses den om, så att det som nyss sparades i appen inte skrivs över.
    for (let forsok = 0; forsok < MAX_FORSOK; forsok++) {
      if (forsok) await new Promise((r) => setTimeout(r, 100 * forsok + Math.random() * 200));

      const { data: rad, error: lasfel } = await supabase
        .from("fonsterkort_state")
        .select("data, updated_at")
        .eq("id", "shared")
        .maybeSingle();
      if (lasfel || !rad) throw new Error(lasfel?.message || "Kunde inte läsa nuvarande data");

      const state = rad.data;
      // deno-lint-ignore no-explicit-any
      if (!(state.properties || []).some((p: any) => p.id === propertyId)) {
        return svar({ error: "Okänd bostadsrättsförening." }, 400);
      }

      const nu = Date.now();
      // deno-lint-ignore no-explicit-any
      const inskick: any[] = [...(state.billableOrders || []), ...(state.issues || [])]
        .filter((x) => x.inkommen && nu - Date.parse(x.inkommen) < 24 * TIMME);

      // Samma anmälan igen inom tio minuter, t.ex. vid dubbelklick: svara ja men spara den inte två gånger.
      // deno-lint-ignore no-explicit-any
      const dubblett = (state[lista] || []).find((x: any) =>
        x.inkommen && nu - Date.parse(x.inkommen) < 10 * MINUT &&
        Object.entries(falt).every(([k, v]) => x[k] === v)
      );
      if (dubblett) {
        return svar({ success: true, ...(dubblett.orderNumber ? { orderNumber: dubblett.orderNumber } : {}) });
      }

      const senasteTimmen = inskick.filter((x) => nu - Date.parse(x.inkommen) < TIMME);
      if (
        senasteTimmen.filter((x) => x.propertyId === propertyId).length >= MAX_PER_FORENING_TIMME ||
        senasteTimmen.length >= MAX_TOTALT_TIMME ||
        inskick.length >= MAX_TOTALT_DYGN
      ) {
        console.warn("submit-felanmalan: spärr mot massutskick", propertyId, senasteTimmen.length, inskick.length);
        return svar({ error: "Det har kommit in ovanligt många anmälningar. Försök igen senare eller ring förvaltaren." }, 429);
      }

      const inkommen = new Date(nu).toISOString();
      const orderNumber = state.nextOrderNumber || 1;
      const nyState = category === "ovrigt"
        ? {
          ...state,
          issues: [...(state.issues || []), {
            id,
            ...falt,
            priority: "Normal",
            status: "Öppen",
            reportedBy: "Boende (webbformulär)",
            reportedAt: todayISO(),
            inkommen,
          }],
        }
        : {
          ...state,
          billableOrders: [...(state.billableOrders || []), {
            id,
            type: "felanmalan",
            orderNumber,
            ...falt,
            priceCategory: "FA",
            reportedDate: todayISO(),
            status: "Pågår",
            createdAt: todayISO(),
            createdBy: "Boende (webbformulär)",
            inkommen,
            completedAt: null,
            billCount: 0,
            billInvoicedInBasisId: null,
            cancelled: false,
            cancelledAt: null,
            cancelledReason: null,
            cancelledBy: null,
          }],
          nextOrderNumber: orderNumber + 1,
        };

      let skriv = supabase
        .from("fonsterkort_state")
        .update({ data: nyState, updated_at: inkommen })
        .eq("id", "shared");
      skriv = rad.updated_at === null ? skriv.is("updated_at", null) : skriv.eq("updated_at", rad.updated_at);
      const { data: sparade, error: skrivfel } = await skriv.select("data");
      if (skrivfel) throw new Error(skrivfel.message);
      if (!sparade?.length) continue; // någon annan hann spara före

      // Databasen kan ha rättat ordernumret, så läs det ur den sparade raden.
      // deno-lint-ignore no-explicit-any
      const sparad = (sparade[0].data[lista] || []).find((x: any) => x.id === id);
      return svar({ success: true, ...(category === "felanmalan" ? { orderNumber: sparad?.orderNumber ?? orderNumber } : {}) });
    }
    throw new Error("Journalen var upptagen vid alla försök");
  } catch (err) {
    // Detaljerna stannar i loggen i Supabase och visas inte för den som anropar.
    console.error("submit-felanmalan error:", err);
    return svar({ error: "Kunde inte ta emot anmälan just nu. Försök igen om en stund." }, 500);
  }
});
