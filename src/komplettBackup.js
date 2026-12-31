import { supabase } from "./lib/supabaseClient";
import { skapaZip } from "./zip.js";

/* ------------------------------------------------------------------ */
/*  Komplett backup: journalen, föreningarnas dokument och Tillsyner   */
/*  med foton i en zip. Allt läses bara, inget ändras i Supabase.      */
/* ------------------------------------------------------------------ */
const DOKUMENT = "foreningsdokument";
const FOTON = "besiktningsfoton";

const forsok = async (f) => {
  for (let n = 0; ; n++) {
    try {
      const { data, error } = await f();
      if (error) throw error;
      return data;
    } catch (e) {
      if (n >= 2) throw e;
      await new Promise((r) => setTimeout(r, 500 * (n + 1)));
    }
  }
};

// Alla filer i en lagringsplats, även i undermappar.
async function listaFiler(hink, mapp = "") {
  const filer = [];
  for (let offset = 0; ; offset += 100) {
    const rader = await forsok(() =>
      supabase.storage.from(hink).list(mapp, { limit: 100, offset, sortBy: { column: "name", order: "asc" } })
    );
    for (const r of rader) {
      const vag = mapp ? `${mapp}/${r.name}` : r.name;
      if (r.id === null) filer.push(...(await listaFiler(hink, vag)));
      else if (!r.name.startsWith(".")) filer.push(vag);
    }
    if (rader.length < 100) return filer;
  }
}

async function hamtaTillsyner() {
  const alla = [];
  for (;;) {
    const rader = await forsok(() =>
      supabase.from("besiktningar").select("*").order("id").range(alla.length, alla.length + 199)
    );
    alla.push(...rader);
    if (rader.length < 200) return alla;
  }
}

const sakertNamn = (s, max = 80) => String(s || "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").replace(/[. ]+$/, "").trim().slice(0, max) || "Utan namn";
// Dokument lagras som "{tidsstämpel}__{namn}".
const utanStampel = (namn) => namn.replace(/^\d+__/, "");

const LAS_MIG = (nar, antal, saknas) => `Komplett backup av N2-appen, ${nar}

journal.json      Allt i N2-appen: föreningar, ordrar, tid, inköp, underlag,
                  checklistor, ärenden och driftrapporter.
dokument          Föreningarnas dokument, en mapp per förening (${antal.dokument} st).
tillsyner         tillsyner.json med alla protokoll (${antal.tillsyner} st) och fotona,
                  en mapp per tillsyn (${antal.foton} st).

ÅTERSTÄLLA
Packa upp zip-filen och välj journal.json under Backup i appen. Dokumenten laddar
du upp på nytt på föreningen. Tillsynerna och fotona går inte att läsa in från
appen, utan behöver läggas tillbaka i Supabase.

Filen innehåller uppgifter om boende. Förvara den så att ingen annan kommer åt den.
${saknas.length ? `\nKUNDE INTE HÄMTAS\n${saknas.join("\n")}\n` : ""}`;

// lage(text) visar hur långt det har kommit. Ger { blob, antal, saknas }.
export async function skapaKomplettBackup(state, journal, lage) {
  lage("Läser vad som finns…");
  const [dokument, foton, tillsyner] = await Promise.all([listaFiler(DOKUMENT), listaFiler(FOTON), hamtaTillsyner()]);

  const forening = new Map((state.organizations || []).map((o) => [o.id, o.name]));
  const tillsyn = new Map(tillsyner.map((t) => [t.id, [t.protokollnr, t.forening, t.adress].filter(Boolean).join(" ")]));
  const upptagna = new Set();
  // Två filer med samma namn får (2), (3) och så vidare.
  const ledigt = (namn) => {
    const [, bas, andelse] = namn.match(/^(.*?)(\.[^./]*)?$/s);
    let ut = namn;
    for (let n = 2; upptagna.has(ut.toLowerCase()); n++) ut = `${bas} (${n})${andelse || ""}`;
    upptagna.add(ut.toLowerCase());
    return ut;
  };
  const mapp = (rot, id, namn) => `${rot}/${namn ? `${sakertNamn(namn)} [${sakertNamn(id)}]` : sakertNamn(id)}`;
  const attHamta = [
    ...dokument.map((vag) => {
      const [id, ...rest] = vag.split("/");
      return { hink: DOKUMENT, vag, namn: ledigt(`${mapp("dokument", id, forening.get(id))}/${sakertNamn(utanStampel(rest.join("-")), 200)}`) };
    }),
    ...foton.map((vag) => {
      const [id, ...rest] = vag.split("/");
      return { hink: FOTON, vag, namn: ledigt(`${mapp("tillsyner/foton", id, tillsyn.get(id))}/${sakertNamn(rest.join("-"), 200)}`) };
    }),
  ];

  const hamtade = [];
  const saknas = [];
  let klara = 0;
  let nasta = 0;
  const arbeta = async () => {
    while (nasta < attHamta.length) {
      const i = nasta++;
      const f = attHamta[i];
      try {
        hamtade[i] = { namn: f.namn, data: await forsok(() => supabase.storage.from(f.hink).download(f.vag)) };
      } catch (e) {
        console.error("Backup: kunde inte hämta", f.vag, e);
        saknas.push(f.namn);
      }
      klara += 1;
      lage(`Hämtar fil ${klara} av ${attHamta.length}…`);
    }
  };
  await Promise.all([1, 2, 3, 4].map(arbeta));

  lage("Skapar zip-filen…");
  const antal = {
    dokument: hamtade.filter((f, i) => f && attHamta[i].hink === DOKUMENT).length,
    foton: hamtade.filter((f, i) => f && attHamta[i].hink === FOTON).length,
    tillsyner: tillsyner.length,
  };
  const blob = await skapaZip([
    { namn: "LAS-MIG.txt", data: LAS_MIG(new Date().toLocaleString("sv-SE"), antal, saknas).replace(/\n/g, "\r\n") },
    { namn: "journal.json", data: journal },
    { namn: "tillsyner/tillsyner.json", data: JSON.stringify(tillsyner, null, 2) },
    ...hamtade.filter(Boolean),
  ]);
  return { blob, antal, saknas };
}
