{
const $ = (s, r = document) => r.querySelector(s), vy = $("#vy"), dlg = $("#dialog");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const falten = b => FALT.filter(f => !f.gammal || b.mall !== 3);
const nytt = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), x => (x % 36).toString(36)).join("");
const tva = n => String(n).padStart(2, "0");
const idag = (d = new Date()) => `${d.getFullYear()}-${tva(d.getMonth() + 1)}-${tva(d.getDate())}`;
const ikon = {
  kamera: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l1.5-2.5h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  bild: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="1"/><path d="M4 17l5-5 4 4 3-3 4 4"/><circle cx="15.5" cy="9.5" r="1.3"/></svg>',
};
const FALT = [
  { id: "forening", namn: "Bostadsrättsförening" }, { id: "nr", namn: "Protokollnummer", info: "Fylls i automatiskt med år och löpnummer. Du kan ändra det om ni har en egen numrering." },
  { id: "adress", namn: "Fastighet/adress" }, { id: "lgh", namn: "Lägenhetsnummer" },
  { id: "saljare", namn: "Bostadsrättshavare (säljare)" }, { id: "saljarMejl", namn: "Säljarens e-post", typ: "email", internt: true, info: "Används när du mejlar protokollet till säljaren. Adressen kommer inte med i PDF:en." },
  { id: "datum", namn: "Tillsyn utförd", typ: "date" }, { id: "upprattat", namn: "Protokoll upprättat", typ: "date", info: "Fylls i av sig själv när du markerar tillsynen som klar. Du kan också välja datum själv." },
  { id: "kontrollant", namn: "Teknisk förvaltare / företag" }, { id: "narvarande", namn: "Närvarande", info: "Vilka som var med under tillsynen. Exempel: ”Säljaren och mäklaren.”" },
  { id: "bestallare", namn: "Beställare / kontakt", info: "Den som har beställt tillsynen, oftast någon i styrelsen. Exempel: ”Ordföranden, 070-000 00 00.”" }, { id: "underlag", namn: "Tillgängligt underlag", info: "Handlingar du har haft tillgång till. Exempel: ”Planritning, senaste OVK-protokollet och tillstånd för badrum 2019.”" },
  { id: "antalRum", gammal: true, namn: "Antal rum", typ: "number" }, { id: "antalVat", gammal: true, namn: "Antal våtrum", typ: "number", info: "Våtrum är badrum, duschrum och tvättstuga." },
  { id: "vent", namn: "Ventilationssystem", val: VENTILATION, info: "Står i föreningens OVK-protokoll.\nS: självdrag, utan fläktar\nF: fläkt som suger ut luft\nFX: som F, men tar vara på värmen\nFT: fläktar för både ut- och inluft\nFTX: som FT, men tar vara på värmen\nVet du inte, välj Okänt." },
  { id: "rumkoll", namn: "Kontrollerade rum / begränsningar", info: "Vilka rum du har gått igenom och vad du inte kom åt. Exempel: ”Alla rum. Förrådet var låst.”" },
];

let bes = null, sparTimer = null, fotoMal = null, visade = "";
// Protokollet byggs av de rum som är valda. Varje punkt är [id, text, förklaring, { nr, kat, fukt }].
const harInnehall = p => p?.s || p?.obs || p?.foton?.length;
const omraden = b => {
  const m = MALLAR[b.typ];
  if (b.mall !== 3) return m.omraden.map(o => ({ ...o, punkter: o.punkter.filter(([id]) => !m.tillvalspunkter[id] || b.tillval?.[m.tillvalspunkter[id]] || harInnehall(b.punkter[id])).map(([id, t, i]) => [id, t, i, { nr: id, fukt: id === "28" ? 2 : m.fuktpunkter.includes(id) ? 1 : 0 }]) }));
  const lista = m.rum.flatMap(r => { const rr = b.rum.filter(x => x.typ === r.typ); return rr.map((x, i) => ({ id: x.id, namn: x.namn?.trim() || r.namn + (rr.length > 1 ? " " + (i + 1) : ""), mall: r })); });
  return [...lista, { id: "over", namn: m.helheten.namn, mall: m.helheten }].map(({ id, namn, mall }, i) => ({ id, namn, punkter: mall.punkter.map(([k, t, info, kat, x], j) => [`${id}-${k}`, t, info, { ...x, kat, nr: `${i + 1}.${j + 1}` }]).filter(([pid, , , x]) => !x.tillval || b.tillval?.[x.tillval] || harInnehall(b.punkter[pid])) }));
};
// det som minst ska vara kontrollerat: i rumsprotokollet alla tekniska områden
const minimum = b => b.mall !== 3 ? MALLAR[b.typ].minimum : Object.entries(KATEGORI).map(([k, n]) => [n, omraden(b).flatMap(o => o.punkter.filter(p => p[3].kat === k).map(p => p[0]))]).filter(x => x[1].length);
const nyaRum = typ => MALLAR[typ].rum.flatMap(r => Array.from({ length: r.start }, (_, i) => ({ typ: r.typ, id: r.typ + (i + 1) })));
const mall = () => ({ ...MALLAR[bes.typ], omraden: omraden(bes) }), last = () => bes.status === "klar";

// Besiktningar som påbörjades med de 65 ursprungliga punkterna: 28 och 62 blev en gemensam, resten flyttade ett steg.
const uppdateraMall = b => {
  // antal rum och våtrum var tidigare ett gemensamt textfält
  if (b?.u.rum !== undefined) {
    const t = b.u.rum, tal = o => t.match(new RegExp(`(\\d+)\\s*${o}`, "i"))?.[1], rum = tal("rum"), vat = tal("våtrum");
    if (rum) b.u.antalRum ||= rum;
    if (vat) b.u.antalVat ||= vat;
    if (t && !rum && !vat) b.u.rumkoll = [b.u.rumkoll, t].filter(Boolean).join("\n");
    delete b.u.rum;
  }
  if (!b || b.mall >= 2) return b;
  const g = b.punkter, n = {}, a = g["28"], c = g["62"];
  for (const [id, p] of Object.entries(g)) if (id !== "28") n[+id < 28 ? id : tva(+id - 1)] = p;
  const text = k => [...new Set([a?.[k], c?.[k]].filter(Boolean))].join("\n");
  const obs = [text("obs"), b.u.ritning && "Tillgång till ritning/intyg: " + b.u.ritning].filter(Boolean).join("\n");
  if (a || obs) n["61"] = { ...a, ...c, s: ["akut", "anm", "ejk", "ua", "ejt"].find(s => a?.s === s || c?.s === s), obs, atg: text("atg"), foton: [...(a?.foton || []), ...(c?.foton || [])] };
  b.punkter = n; b.mall = 2; delete b.u.ritning; delete b.u.stadgar; return b;
};

// ---------- beräkningar (samma regler som i Excelmallen) ----------
const fuktFel = p => p?.fukt === FUKT[1] && !["anm", "akut"].includes(p.s);
const rakna = b => {
  const r = { ua: 0, anm: 0, akut: 0, ejk: 0, ejt: 0, alla: 0 };
  for (const o of omraden(b)) for (const [id] of o.punkter) { r.alla++; const s = b.punkter[id]?.s; if (s) r[s]++; }
  // avvikande fuktindikering ska alltid ge anmärkning eller akut risk
  r.fukt = Object.values(b.punkter).filter(fuktFel).length;
  r.saknas = r.alla - r.ua - r.anm - r.akut - r.ejk - r.ejt; return r;
};
const samlad = r => r.akut ? "Akut risk noterad" : r.fukt ? "Avvikande fuktindikering behöver bedömas" : r.saknas ? "Kontrollpunkter återstår" : r.anm ? "Anmärkningar finns" : r.ejk ? "Begränsad tillsyn" : !r.ua ? "Inga kontroller utförda" : "Ingen synlig anmärkning";
const allaFoton = b => omraden(b).flatMap((o, i) => [
  ...(b.omraden[o.id]?.foton || []).map((foto, n) => ({ foto, nyckel: "o:" + o.id, nr: `Ö${i + 1}-${n + 1}`, namn: o.namn + ", översikt" })),
  ...o.punkter.flatMap(([id, namn, , x]) => (b.punkter[id]?.foton || []).map((foto, n) => ({ foto, nyckel: id, nr: `${x.nr}-${n + 1}`, namn: `${o.namn}: ${namn}` }))),
]);
const tal = n => String(n).replace(".", ",");

// ---------- spara ----------
const spara = (direkt) => {
  bes.andrad = Math.max(Date.now(), (bes.andrad || 0) + 1);
  clearTimeout(sparTimer);
  if (direkt) { sparTimer = null; return skriv(); }
  sparTimer = setTimeout(() => { sparTimer = null; skriv(); }, 500);
};
const skriv = async () => { try { await Lagring.spara(bes); } catch (e) { console.error(e); toast("Det gick inte att spara på enheten. Kontrollera att telefonen har ledigt utrymme."); } };
const spola = () => { if (sparTimer) { clearTimeout(sparTimer); sparTimer = null; return skriv(); } };
addEventListener("pagehide", spola);
document.addEventListener("visibilitychange", () => { if (document.hidden) spola(); });
window.claude?.hot?.snapshot?.(() => { spola(); return { hash: location.hash }; });

let toastTimer;
const toast = (t, knapp, gor) => {
  const el = $("#toast"); el.textContent = t; el.hidden = false; clearTimeout(toastTimer);
  if (knapp) { const b = document.createElement("button"); b.textContent = knapp; b.onclick = () => { el.hidden = true; gor(); }; el.append(b); }
  toastTimer = setTimeout(() => el.hidden = true, knapp ? 7000 : 4500);
};
const fraga = (rubrik, text, ja, gor, fara) => {
  dlg.innerHTML = `<h3>${esc(rubrik)}</h3><p>${esc(text)}</p><div class="rad"><button class="btn ${fara ? "fara" : "guld"}" data-ja>${esc(ja)}</button><button class="btn" data-stang>Avbryt</button></div>`;
  $("[data-ja]", dlg).onclick = () => { dlg.close(); gor(); }; dlg.showModal();
};
dlg.addEventListener("click", e => { if ( e.target.closest("[data-stang]")) dlg.close(); });

// ---------- listan ----------
const kortHtml = b => {
  const r = rakna(b), gjort = r.alla - r.saknas;
  return `<a class="kort" href="#b-${esc(b.id)}-${b.status === "klar" ? "avsluta" : "kontroll"}"><h3>${esc(b.u.forening || "Förening saknas")}</h3>
    <p>${esc([b.u.adress, b.u.lgh && "lgh " + b.u.lgh].filter(Boolean).join(", ") || "Adress saknas")}</p><p class="dampad">${esc(b.u.nr)} · ${esc(b.u.datum)}</p>
    ${b.status === "klar" ? "" : `<div class="matare"><i style="width:${gjort / r.alla * 100}%"></i></div>`}
    <div class="rad"><span class="dampad">${b.status === "klar" ? "Klar" : `${gjort} av ${r.alla} punkter`}</span><span>${r.akut ? `<span class="tagg akut">${r.akut} akut</span> ` : ""}${r.anm ? `<span class="tagg anm">${r.anm} anmärkn.</span>` : ""}${b.status === "klar" && !r.akut && !r.anm ? '<span class="tagg ua">Utan anmärkning</span>' : ""}</span></div></a>`;
};
let sok = "";
const ritaLista = async () => {
  const alla = (await Lagring.lista()).map(uppdateraMall).sort((a, b) => b.andrad - a.andrad);
  const visa = () => {
    const q = sok.toLowerCase(), t = alla.filter(b => !q || Object.values(b.u).join(" ").toLowerCase().includes(q));
    const p = t.filter(b => b.status !== "klar"), k = t.filter(b => b.status === "klar");
    $("#listor").innerHTML = !alla.length ? `<div class="tom">Här samlas dina överlåtelsetillsyner. Tryck på knappen ovan för att börja.</div>` : !t.length ? `<div class="tom">Ingen tillsyn matchar sökningen.</div>` :
      (p.length ? `<section class="grupp"><h2>Pågående</h2><div class="lista">${p.map(kortHtml).join("")}</div></section>` : "") + (k.length ? `<section class="grupp"><h2>Klara</h2><div class="lista">${k.map(kortHtml).join("")}</div></section>` : "");
  };
  vy.innerHTML = `<section class="hero"><div><h1>Överlåtelsetillsyn</h1><p>Gå igenom lägenheten, fotografera på plats och få protokollet klart innan du lämnar.</p><button class="btn guld" id="ny">Ny överlåtelsetillsyn</button></div></section>
    <div class="sida">${alla.length > 3 ? `<label class="f" style="margin-bottom:28px">Sök förening, adress eller namn<input id="sok" type="search" value="${esc(sok)}"></label>` : ""}<div id="listor"></div><p class="metodrad">${metodLank("#metod")}</p></div>`;
  visa();
  $("#sok")?.addEventListener("input", e => { sok = e.target.value; visa(); });
  $("#ny").onclick = async e => {
    e.currentTarget.disabled = true;
    const ar = String(new Date().getFullYear()), max = Math.max(0, ...alla.map(b => +(b.u.nr || "").match(new RegExp(`^${ar}-(\\d+)$`))?.[1] || 0));
    bes = { id: nytt(), typ: "avflyttning", mall: 3, rum: nyaRum("avflyttning"), status: "pagar", skapad: Date.now(), andrad: 0, u: { nr: `${ar}-${String(max + 1).padStart(3, "0")}`, datum: idag(), kontrollant: alla[0]?.u.kontrollant || "N2 Fastighetsservice och Förvaltning AB" }, punkter: {}, omraden: {}, sign: {}, tid: { timmar: "" }, order_id: "", pris: "TEK" };
    // sparas först när något fylls i, så ett feltryck på Ny lämnar inget efter sig
    location.hash = `b-${bes.id}-uppgifter`;
  };
};

// ---------- besiktning ----------
const flikHtml = aktiv => {
  const r = rakna(bes);
  return `<section class="hero liten"><div><h1>${esc(bes.u.forening || "Ny överlåtelsetillsyn")}</h1><p>${esc([bes.u.adress, bes.u.lgh && "lgh " + bes.u.lgh].filter(Boolean).join(", ") || mall().namn)} · ${esc(bes.u.nr)}${last() ? " · Klar" : ""}</p>
    <nav class="flikar" aria-label="Delar">${[["uppgifter", "Uppgifter"], ["kontroll", `Kontroll ${r.alla - r.saknas}/${r.alla}`], ["avsluta", "Avsluta"]].map(([k, n]) => `<a href="#b-${bes.id}-${k}"${k === aktiv ? ' aria-current="page"' : ""}>${n}</a>`).join("")}</nav></div></section>`;
};
const uppdateraFlik = () => { const r = rakna(bes); $(".flikar a:nth-child(2)").textContent = `Kontroll ${r.alla - r.saknas}/${r.alla}`; };
const av = () => last() ? " disabled" : "";
const val = (lista, v, tom = "Välj") => `<option value="">${tom}</option>` + lista.map(x => `<option${x === v ? " selected" : ""}>${esc(x)}</option>`).join("");
// i-knapp som fäller ut en kort förklaring på plats
const infoOppna = new Set();
const infoKnapp = (id, namn) => `<button type="button" class="infoknapp" data-info="${id}" aria-expanded="${infoOppna.has(id)}" aria-controls="info-${id}" aria-label="Förklaring: ${esc(namn)}"><i>i</i></button>`;
const infoText = (id, text) => `<p class="info" id="info-${id}"${infoOppna.has(id) ? "" : " hidden"}>${esc(text)}</p>`;
const medInfo = (id, namn, text, kontroll) => `<div class="f"><div class="fnamn"><label for="${id}">${esc(namn)}</label>${text ? infoKnapp(id, namn) : ""}</div>${text ? infoText(id, text) : ""}${kontroll}</div>`;
const faltHtml = f => medInfo("f-" + f.id, f.namn, f.info, f.val ? `<select id="f-${f.id}" data-u="${f.id}"${av()}>${val(f.val, bes.u[f.id])}</select>` : `<input id="f-${f.id}" data-u="${f.id}" type="${f.typ || "text"}"${f.typ === "number" ? ' inputmode="numeric" min="0" max="99" step="1"' : ""} value="${esc(bes.u[f.id])}" autocomplete="off"${av()}>`);

// samma val finns under Uppgifter och under Order och tid, så att ordern hamnar på rätt föreningskort
const valjForening = async e => {
  const v = e.target.value, f = Lagring.underlag.foreningar.find(x => x.id === v), b = bes;
  b.u.egen = v === "annan"; b.u.forening = f ? f.namn : ""; b.u.property_id = f ? f.id : ""; b.order_id = "";
  if (f?.adress && !b.u.adress) b.u.adress = f.adress;
  spara();
  // samma förening som tidigare: fyll i det som brukar vara lika
  const forra = f && (await Lagring.lista()).map(uppdateraMall).filter(x => x.id !== b.id && x.u.property_id === f.id).sort((x, y) => y.andrad - x.andrad)[0];
  if (bes !== b || b.u.property_id !== (f?.id || "")) return;
  const fyllda = forra ? ["vent", "bestallare"].filter(k => !b.u[k] && forra.u[k]) : [];
  if (fyllda.length) { fyllda.forEach(k => b.u[k] = forra.u[k]); spara(); toast("Hämtade ventilation och kontakt från förra tillsynen. Kontrollera att de stämmer."); }
  await visa(false); $(b.u.egen ? '[data-u="forening"]' : "#forening")?.focus({ preventScroll: true });
};
const foreningHtml = () => {
  const ff = Lagring.underlag.foreningar, v = bes.u.forening || "", egen = bes.u.egen || (v && !ff.some(f => f.namn === v));
  return `<label class="f">Bostadsrättsförening<select id="forening"${av()}><option value="">Välj förening</option>${ff.map(f => `<option value="${esc(f.id)}"${!egen && f.namn === v ? " selected" : ""}>${esc(f.namn)}</option>`).join("")}<option value="annan"${egen ? " selected" : ""}>Annan förening…</option></select>${egen ? `<input data-u="forening" value="${esc(v)}" placeholder="Föreningens namn" aria-label="Föreningens namn"${av()}>` : ""}</label>`;
};
// hur många av varje rum som finns; protokollet får ett område per rum
const rumvalHtml = () => `<h3 class="rumrubrik">Rum i lägenheten</h3><p class="dampad">Välj vad som finns, så får du bara de kontroller som behövs. Går att ändra under tillsynen.</p>
  ${mall().rum.map(r => { const rr = bes.rum.filter(x => x.typ === r.typ); return `<div class="rumrad"><span>${esc(r.namn)}</span>${last() ? "" : `<button class="btn" data-rum="${r.typ}" data-d="-1" aria-label="Ta bort ${esc(r.namn)}"${rr.length ? "" : " disabled"}>−</button>`}<b aria-live="polite">${rr.length}</b>${last() ? "" : `<button class="btn" data-rum="${r.typ}" data-d="1" aria-label="Lägg till ${esc(r.namn)}"${rr.length < 9 ? "" : " disabled"}>+</button>`}</div>${r.typ === "ovrigt" ? rr.map((x, i) => `<label class="f rumnamn">Vad är utrymme ${i + 1}?<input data-rumnamn="${x.id}" value="${esc(x.namn)}" placeholder="T.ex. klädkammare eller arbetsrum"${av()}></label>`).join("") : ""}`; }).join("")}`;
const ritaRumval = () => { $("#rumval").innerHTML = rumvalHtml(); uppdateraFlik(); };
const andraRum = (typ, d) => {
  const rr = bes.rum.filter(x => x.typ === typ);
  if (d > 0) { const nr = Math.max(0, ...rr.map(x => +x.id.slice(typ.length))) + 1; bes.rum.push({ typ, id: typ + nr }); spara(); return ritaRumval(); }
  const x = rr.at(-1), namn = omraden(bes).find(o => o.id === x.id).namn, nycklar = Object.keys(bes.punkter).filter(k => k.startsWith(x.id + "-")), b = bes;
  const bort = async () => {
    const foton = [...nycklar.map(k => b.punkter[k]), b.omraden[x.id]].flatMap(y => y?.foton || []);
    nycklar.forEach(k => delete b.punkter[k]); delete b.omraden[x.id]; b.rum = b.rum.filter(y => y !== x);
    spara(); ritaRumval(); for (const f of foton) await Lagring.taBortFoto(b.id, f.id);
  };
  nycklar.some(k => harInnehall(bes.punkter[k])) || bes.omraden[x.id]?.foton?.length ? fraga(`Ta bort ${namn}?`, "Det du har fyllt i och fotograferat i rummet försvinner.", "Ta bort", bort, true) : bort();
};
const ritaUppgifter = async () => {
  vy.innerHTML = flikHtml("uppgifter") + `<div class="sida"><h2>Uppgifter om tillsynen</h2>
    <div class="falt">${foreningHtml()}${falten(bes).slice(1).map(faltHtml).join("")}</div>
    ${last() ? "" : `<h3 class="rumrubrik">Underlag från säljaren</h3><p class="dampad">Be om tillstånd, våtrumsintyg och annan dokumentation före besöket. Skriv sedan vad du har fått i ”Tillgängligt underlag”.</p><button class="btn" id="begar">Be säljaren om underlag</button>`}
    ${bes.mall === 3 ? `<div id="rumval">${rumvalHtml()}</div>` : ""}
    <fieldset class="tillval"${av()}><legend>Beställda tillval</legend><p class="dampad">Den okulära tillsynen ingår alltid. Kryssa bara i det som föreningen har beställt utöver den.</p>${Object.entries(TILLVAL).map(([k, n]) => `<label><input type="checkbox" data-tillval="${k}"${bes.tillval?.[k] ? " checked" : ""}> ${n}</label>`).join("")}</fieldset>
    <div class="rad" style="margin-top:24px"><a class="btn guld" href="#b-${bes.id}-kontroll">Till kontrollen</a><button class="btn fara" id="tabort">Ta bort tillsynen</button></div></div>`;
  if ($("#begar")) $("#begar").onclick = () => mejla(true, true);
  $("#tabort").onclick = () => !bes.andrad ? location.hash = "start" : fraga("Ta bort tillsynen?", "Alla uppgifter och foton i den försvinner och går inte att få tillbaka.", "Ta bort", async () => { clearTimeout(sparTimer); sparTimer = null; await Lagring.taBort(bes); bes = null; location.hash = "start"; }, true);
  $("#forening").addEventListener("change", valjForening);
};

const fotonHtml = (nyckel, foton = []) => foton.length ? `<div class="foton">${foton.map((f, i) => `<button data-foto="${esc(nyckel)}" data-i="${i}" aria-label="Visa foto ${i + 1}"><img data-fid="${esc(f.id)}" alt=""><span>${i + 1}</span></button>`).join("")}</div>` : "";
const laddaBilder = async rot => { for (const img of rot.querySelectorAll("img[data-fid]:not([src])")) { const f = Lagring.fotonI(bes).find(x => x.id === img.dataset.fid); const u = f && await Lagring.fotoUrl(bes.id, f); if (u) img.src = u; } };
const fuktHtml = (id, p) => `<div class="falt fukt">${medInfo("fukt-" + id, "Fuktindikering", "Skriv var du har mätt, med vilket instrument och resultatet. Visar mätningen en avvikelse ska punkten ha Anmärkning eller Akut risk.", `<select id="fukt-${id}" data-p="${id}" data-k="fukt"${av()}>${val(FUKT, p.fukt, "Ej utförd")}</select>`)}
    ${p.fukt ? `<label class="f">Plats, instrument och resultat<input data-p="${id}" data-k="fuktres" value="${esc(p.fuktres)}"${av()}></label>` : ""}${fuktFel(p) ? `<p class="saknas hel">Avvikande fuktindikering: välj Anmärkning eller Akut risk.</p>` : ""}</div>`;
// uppföljningen går att ändra även när protokollet är klart och låst
const uppfoljningHtml = (id, p) => `<details class="uppf"${last() || p.senast || p.efterk || p.astatus || p.uppf ? " open" : ""}><summary>Uppföljning av åtgärden</summary><div class="falt">
    ${medInfo("senast-" + id, "Åtgärdas senast", "Fyll i när beställaren har bestämt ett datum.", `<input type="date" id="senast-${id}" data-p="${id}" data-k="senast" value="${esc(p.senast)}">`)}
    <label class="f">Efterkontroll<select data-p="${id}" data-k="efterk">${val(PUNKTKONTROLL, p.efterk)}</select></label>
    <label class="f">Åtgärdsstatus<select data-p="${id}" data-k="astatus">${val(ATGARDSSTATUS, p.astatus)}</select></label>
    ${p.uppf ? `<label class="f">Notering om uppföljning<input data-p="${id}" data-k="uppf" value="${esc(p.uppf)}"></label>` : ""}</div></details>`;
// en punkt utan något att följa upp fälls ihop till en rad; "oppnade" är de som öppnats igen i det här rummet
const oppnade = new Set();
const arIhop = (p, x) => ["ua", "ejt"].includes(p.s) && !p.obs && !p.oppen && !(x.fukt && (bes.tillval?.fukt || p.fukt));
const ihopHtml = ([id, text, , x], p) => { const [namn, ...rest] = text.split(" – "); return `<article class="punkt ihop" id="p${id}"><button data-oppna="${id}" aria-expanded="false"><small>${x.nr}</small><span><b>${esc(namn)}</b>${rest.length ? `<em>${esc(rest.join(" – "))}</em>` : ""}</span><span class="tagg ${p.s}">${STATUS[p.s].kort}</span></button>${fotonHtml(id, p.foton)}</article>`; };
const UPPF = ["senast", "efterk", "astatus", "uppf"];
const punktHtml = ([id, text, info, x]) => {
  const p = bes.punkter[id] || {}, i = text.indexOf(" – "), avvik = ["anm", "akut"].includes(p.s), oppen = avvik || p.s === "ejk" || p.obs || p.oppen;
  if (arIhop(p, x) && !oppnade.has(id)) return ihopHtml([id, text, info, x], p);
  const falt = (k, n, hel) => `<label class="f${hel ? " hel" : ""}">${n}<textarea data-p="${id}" data-k="${k}" rows="2"${av()}>${esc(p[k])}</textarea></label>`;
  return `<article class="punkt" id="p${id}"><div class="rubrik"><div><b class="${info ? "medinfo" : ""}"><small>${x.nr}</small>${esc(i < 0 ? text : text.slice(0, i))}${info ? infoKnapp("p" + id, text) : ""}</b>${i < 0 ? "" : `<span>${esc(text[i + 3].toUpperCase() + text.slice(i + 4))}</span>`}</div>
    ${last() ? "" : `<div class="ikoner"><button class="ikon" data-valj="${id}" aria-label="Välj bilder till punkt ${x.nr}">${ikon.bild}</button><button class="ikon kam" data-kam="${id}" aria-label="Fotografera punkt ${x.nr}">${ikon.kamera}</button></div>`}</div>
    ${info ? infoText("p" + id, info) : ""}
    <div class="val" role="group" aria-label="Status för punkt ${x.nr}">${Object.entries(STATUS).map(([k, s]) => `<button data-p="${id}" data-s="${k}" aria-pressed="${p.s === k}"${av()}>${s.kort}</button>`).join("")}</div>
    ${fotonHtml(id, p.foton)}
    ${x.fukt && (bes.tillval?.fukt || p.fukt) ? fuktHtml(id, p) : ""}
    ${oppen ? `<div class="falt">${falt("obs", p.s === "ejk" ? "Orsak till att punkten inte kontrollerades" : "Iakttagelse / plats", true)}${avvik ? falt("atg", "Föreslagen åtgärd", true) + `${medInfo("ansv-" + id, "Preliminärt ansvar", "Din första bedömning av vem som ska åtgärda felet. Föreningens stadgar avgör. Är du osäker, välj Utreds.", `<select id="ansv-${id}" data-p="${id}" data-k="ansv"${av()}>${val(ANSVAR, p.ansv)}</select>`)}` : ""}</div>${avvik ? uppfoljningHtml(id, p) : ""}` : last() ? "" : `<button class="lank" data-notera="${id}">Lägg till notering</button>`}</article>`;
};
// kvar = saknar status eller den beskrivning som krävs
const arKvar = id => { const p = bes.punkter[id]; return !p?.s || (["anm", "akut", "ejk"].includes(p.s) && !p.obs?.trim()); };
const kvarI = o => o.punkter.map(p => p[0]).filter(arKvar);
// i mobilen ligger rumslistan bakom en knapp som alltid syns överst
const rumknappHtml = o => { const oo = mall().omraden; return o ? `<span><small>Del ${oo.findIndex(z => z.id === o.id) + 1} av ${oo.length}</small><b>${esc(o.namn)}</b></span><span class="antal">${o.punkter.length - kvarI(o).length}/${o.punkter.length}</span><span class="allarum">Alla rum</span>` : `<span><b>Metodbeskrivning</b></span><span class="allarum">Alla rum</span>`; };
const kolumnHtml = o => `<div class="omrkol"><button class="rumknapp" data-rumlista aria-expanded="false">${rumknappHtml(o)}</button><nav class="omrnav" aria-label="Områden">${navHtml(o)}</nav></div>`;
const rumslutHtml = () => {
  const oo = mall().omraden, i = oo.findIndex(z => z.id === omr.id), kvar = kvarI(omr), utan = omr.punkter.filter(p => !bes.punkter[p[0]]?.s).length;
  const nasta = last() ? oo[i + 1] : [...oo.slice(i + 1), ...oo.slice(0, i)].find(o => kvarI(o).length);
  return `${last() ? "" : kvar.length ? `<p class="kvarrad"><b>${kvar.length} ${kvar.length === 1 ? "punkt" : "punkter"} kvar här.</b> <button class="lank" data-hoppa="${kvar[0]}">Visa ${kvar.length === 1 ? "den" : "nästa"}</button></p>${utan ? `<p><button class="btn liten" data-alla="ua">Resten av ${esc(omr.namn)} är kontrollerat utan anmärkning</button></p>` : ""}` : `<p class="kvarrad klart"><b>${esc(omr.namn)}: alla punkter är klara.</b></p>`}
    <div class="bladdra">${i ? `<a class="btn" href="#b-${bes.id}-kontroll-${oo[i - 1].id}">${esc(oo[i - 1].namn)}</a>` : "<span></span>"}<a class="btn${last() || !kvar.length ? " guld" : ""}" href="#b-${bes.id}-${nasta ? "kontroll-" + nasta.id : "avsluta"}">${nasta ? "Nästa: " + esc(nasta.namn) : "Till avslut"}</a></div>`;
};
const navHtml = o => mall().omraden.map(x => {
  const s = x.punkter.map(p => bes.punkter[p[0]]?.s), n = s.length - kvarI(x).length, a = s.filter(y => y === "anm" || y === "akut").length;
  return `<a href="#b-${bes.id}-kontroll-${x.id}" class="${a ? "har" : n === s.length ? "klar" : ""}"${x.id === o?.id ? ' aria-current="true"' : ""}>${esc(x.namn)} <span>${a ? `${a} anm. · ` : ""}${n}/${s.length}</span></a>`;
}).join("") + metodLank(`#b-${bes.id}-kontroll-metod`, !o);
const metodLank = (href, vald) => `<a href="${href}" class="metod"${vald ? ' aria-current="true"' : ""}><em>Metodbeskrivning</em><i aria-hidden="true">i</i></a>`;
const stycken = l => l.map(t => `<p>${esc(t)}</p>`).join("");
const metodHtml = m => `<h2>Metodbeskrivning</h2><div class="metodtext">
  <h3>Vad tillsynen omfattar</h3>${stycken(m.avgransning)}
  <h3>Tre nivåer</h3>${m.nivaer.map(([n, t]) => `<p><b>${esc(n)}</b><br>${esc(t)}</p>`).join("")}
  <h3>Det här kontrolleras i varje rum</h3><p>Under Avsluta ser du också om varje tekniskt område är klart, till exempel ventilation eller el.</p>${[...m.rum.filter(r => !["sovrum", "ovrigt"].includes(r.typ)).map(r => r.typ === "vardagsrum" ? { ...r, namn: "Vardagsrum, sovrum och övriga utrymmen" } : r), m.helheten].map(r => `<p><b>${esc(r.namn)}</b><br>${r.punkter.map(p => esc(p[1].split(" – ")[0])).filter((t, i, l) => l.indexOf(t) === i).join(", ")}.</p>`).join("")}
  <h3>Arbetsgång</h3><ol>${m.steg.map(([n, t]) => `<li><b>${esc(n.replace(/^\d+\.\s*/, ""))}</b><br>${esc(t)}</li>`).join("")}</ol>
  <h3>Så väljer du status</h3><dl>${Object.entries(STATUS).map(([k, s]) => `<dt><span class="tagg ${k}">${esc(s.kort)}</span></dt><dd>${esc(s.hjalp)}</dd>`).join("")}</dl>
  <h3>Så formulerar du dig</h3><p>Beskriv vad du ser. Skriv inte att något är godkänt eller felfritt.</p><dl class="ord">${m.formuleringar.map(([n, j]) => `<dt><small>Undvik</small>${esc(n)}</dt><dd><small>Skriv hellre</small>${esc(j)}</dd>`).join("")}</dl>
  <h3>När behövs en specialist?</h3>${m.specialister.map(([n, t]) => `<p><b>${esc(n)}</b><br>${esc(t)}</p>`).join("")}
  <h3>Fuktindikering</h3>${stycken(m.fukt)}
  <h3>Foton och dokument</h3><p>Ta gärna en översiktsbild av varje rum och närbilder på det du anmärker på. Bilderna numreras efter kontrollpunkten: 2.4-1 är första bilden på punkt 2.4, alltså fjärde punkten i det andra rummet. Ö2-1 är första översiktsbilden i samma rum. Samma nummer står i protokollet och i bildbilagan.</p>${stycken(m.dokument)}
  <h3>Ansvar och kvittens</h3>${stycken(m.ansvarstext)}
  <h3>Lagar att känna till</h3><p>Kort sammanfattat. Tryck på lagens namn för att läsa hela texten hos riksdagen.</p>${m.lagar.map(([n, u, p]) => `<h4><a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a></h4><ul>${p.map(([nr, t]) => `<li><b>${esc(nr)}</b> ${esc(t)}</li>`).join("")}</ul>`).join("")}</div>`;
let omr = null, oppnadeI = "";
const ritaKontroll = async delId => {
  if (delId === "metod") {
    omr = null;
    vy.innerHTML = flikHtml("kontroll") + `<div class="sida"><div class="kontroll">${kolumnHtml(null)}<section>${metodHtml(mall())}</section></div></div>`; return;
  }
  const oo = mall().omraden; omr = oo.find(o => o.id === delId) || oo.find(o => o.punkter.some(p => !bes.punkter[p[0]]?.s)) || oo[0];
  if (delId !== oppnadeI) { oppnade.clear(); oppnadeI = omr.id; }
  const ov = bes.omraden[omr.id]?.foton, kvar = omr.punkter.some(p => !bes.punkter[p[0]]?.s);
  vy.innerHTML = flikHtml("kontroll") + `<div class="sida"><div class="kontroll">${kolumnHtml(omr)}<section>
    <div class="omrhuvud"><h2>${esc(omr.namn)}</h2>${last() ? "" : `<div class="rad"><button class="btn liten" data-kam="o:${omr.id}">${ikon.kamera} Översiktsfoto</button><a class="btn liten baramobil" href="#b-${bes.id}-kontroll-metod"><em>Metod</em></a></div>`}</div>
    <div id="oversikt">${fotonHtml("o:" + omr.id, ov)}</div>
    ${last() || !kvar || bes.mall === 3 ? "" : `<button class="lank" data-alla="ejt">Finns inte i lägenheten: sätt alla till Ej tillämplig</button>`}
    ${omr.punkter.map(punktHtml).join("")}
    <div id="rumslut">${rumslutHtml()}</div>
  </section></div></div>`;
  laddaBilder(vy);
};
const uppdateraRum = () => { if (!$(".omrnav") || !omr) return; $(".omrnav").innerHTML = navHtml(omr); $(".rumknapp").innerHTML = rumknappHtml(omr); $("#rumslut").innerHTML = rumslutHtml(); uppdateraFlik(); };
const ritaOm = id => {
  if (id.startsWith("o:")) $("#oversikt").innerHTML = fotonHtml(id, bes.omraden[id.slice(2)]?.foton);
  else $("#p" + id)?.replaceWith(document.createRange().createContextualFragment(punktHtml(omr.punkter.find(p => p[0] === id))));
  uppdateraRum();
  laddaBilder(vy);
};

const brister = () => {
  const ut = [], g = (h, t) => ut.push(`<li><a href="#b-${bes.id}-${h}">${esc(t)}</a></li>`);
  for (const [k, n] of [["forening", "Förening"], ["adress", "Adress"], ["lgh", "Lägenhetsnummer"], ["saljare", "Bostadsrättshavare"], ["datum", "Datum för utförd tillsyn"], ["kontrollant", "Teknisk förvaltare"], ["narvarande", "Närvarande"]]) if (!bes.u[k]) g("uppgifter", n + " saknas");
  if (bes.mall === 3) for (const [t, n] of [["hall", "Ingen hall"], ["kok", "Inget kök"], ["badrum", "Inget badrum"]]) if (!bes.rum.some(r => r.typ === t)) g("uppgifter", n + " är valt i lägenheten");
  if (rakna(bes).akut && !bes.underrattad?.trim()) g("avsluta", "Akut risk: skriv när och hur beställaren är underrättad");
  for (const o of mall().omraden) {
    const s = o.punkter.filter(p => !bes.punkter[p[0]]?.s).length; if (s) g("kontroll-" + o.id, `${o.namn}: ${s} ${s === 1 ? "punkt" : "punkter"} utan status`);
    for (const [id, , , x] of o.punkter) { const p = bes.punkter[id]; if (["anm", "akut", "ejk"].includes(p?.s) && !p.obs?.trim()) g("kontroll-" + o.id, `${o.namn}, punkt ${x.nr}: ${p.s === "ejk" ? "orsak" : "iakttagelse"} saknas`); if (fuktFel(p)) g("kontroll-" + o.id, `${o.namn}, punkt ${x.nr}: avvikande fuktindikering behöver Anmärkning eller Akut risk`); if (bes.tillval?.fukt && x.fukt === 1 && p?.s && p.s !== "ejt" && !p.fukt) g("kontroll-" + o.id, `${o.namn}, punkt ${x.nr}: fuktindikering är beställd men inte ifylld`); }
  }
  return ut;
};
// bara kontrollanten skriver under; säljaren bekräftar mottagandet genom att svara på mejlet
const MIN = "n2-besiktning-underskrift";
const minSign = () => { try { const s = localStorage.getItem(MIN); return s?.startsWith("data:image/png;base64,") ? s : null; } catch (e) { return null; } };
const signHtml = (k, n) => { const s = bes.sign[k]; return `<div data-sign="${k}"><div class="rad"><b>${n}</b>${s && !last() ? `<button class="lank" data-rensa="${k}">Gör om</button>` : ""}</div>${s ? `<img src="${esc(s.png)}" alt="Signatur"><p class="dampad">Signerad</p>${!last() ? (minSign() === s.png ? `<button class="lank" data-glom>Ta bort min sparade underskrift</button>` : `<button class="lank" data-minns>Spara som min underskrift på den här enheten</button>`) : ""}` : last() ? `<p class="dampad">Inte signerad</p>` : `<button class="signruta" data-skriv="${k}">Tryck här för att skriva under</button>${minSign() ? `<button class="btn liten" data-anvand>Använd min underskrift</button>` : ""}`}</div>`; };
const orderNr = () => Lagring.underlag.ordrar.find(o => o.id === bes.order_id)?.nr ?? bes.order_nr ?? "";
const orderHtml = () => {
  const oo = Lagring.underlag.ordrar.filter(o => o.property_id === bes.u.property_id || o.id === bes.order_id), okand = bes.order_id && !oo.some(o => o.id === bes.order_id);
  return medInfo("f-order", "Order i N2-appen", "Låt det stå på Skapa ny order om du inte redan har lagt upp en. Ordern skapas när du klarmarkerar tillsynen, och timmarna läggs på den.",
    `<select id="f-order" data-r="order_id"${av()}><option value="">Skapa ny order vid klarmarkering</option>${okand ? `<option value="${esc(bes.order_id)}" selected>#${esc(bes.order_nr ?? "")} Överlåtelsetillsyn</option>` : ""}${oo.map(o => `<option value="${esc(o.id)}"${o.id === bes.order_id ? " selected" : ""}>#${esc(o.nr)} ${esc(o.titel)}</option>`).join("")}</select>`);
};
const kopplad = () => Lagring.underlag.foreningar.find(f => f.id === bes.u.property_id);
const orderPlats = () => kopplad() ? `<p>Ordern läggs på föreningskortet för <b>${esc(kopplad().namn)}</b> i N2-appen.</p>` :
  `<p class="saknas">${bes.u.forening ? `${esc(bes.u.forening)} är inte vald från N2-appens lista, så ingen order skapas. Välj föreningen här ovanför om den finns i N2-appen.` : "Välj förening här ovanför, så hamnar ordern på rätt föreningskort."}</p>`;
const orderLage = () => !last() ? "" : bes.n2 === "vantar" ? "Skickas till N2-appen så snart det finns täckning." : bes.n2 === "fel" ? bes.n2fel : bes.n2 === "klar" ? `Order #${orderNr()}${bes.tid.registrerad ? ` med ${tal(bes.tid.registrerad)} tim` : ", inga timmar"}${KONFIG.prov ? " (exempel, inget skickas från provversionen)" : ""}` : "";
const timmarOk = () => { const t = +(bes.tid.timmar || 0), ok = t >= 0 && t <= 24; if (!ok) toast("Timmarna behöver vara mellan 0 och 24."); return ok; };
const provOrder = () => {
  if (!bes.order_id && !bes.u.property_id) { bes.n2 = "fel"; bes.n2fel = "Föreningen finns inte i N2-appen, så ingen order skapades"; return; }
  if (!bes.order_id) { bes.order_id = "bes-" + bes.id; bes.order_nr = 103; }
  bes.n2 = "klar"; bes.tid.registrerad = +bes.tid.timmar || 0;
};
// visar om det som minst ska ingå är kontrollerat, inte bara ifyllt
const minimumHtml = () => {
  const rader = minimum(bes).map(([n, ids]) => {
    const kvar = ids.filter(id => !bes.punkter[id]?.s), ejk = ids.filter(id => bes.punkter[id]?.s === "ejk"), forsta = kvar[0] || ejk[0];
    return { n, ok: !forsta, text: kvar.length ? `${kvar.length} av ${ids.length} punkter kvar` : ejk.length ? `${ejk.length} ej ${ejk.length === 1 ? "kontrollerad" : "kontrollerade"}` : "klart", till: forsta && mall().omraden.find(o => o.punkter.some(p => p[0] === forsta)).id };
  }), klara = rader.filter(r => r.ok).length;
  return `<details class="minimum"${last() ? "" : " open"}><summary>${bes.mall === 3 ? "Tekniska områden" : "Minsta omfattning"}: ${klara} av ${rader.length} klara</summary><ul>${rader.map(r => `<li class="${r.ok ? "ok" : ""}">${r.ok ? `<span>${esc(r.n)}</span>` : `<a href="#b-${bes.id}-kontroll-${r.till}">${esc(r.n)}</a>`} <small>${esc(r.text)}</small></li>`).join("")}</ul></details>`;
};
const RANG = { akut: 0, anm: 1, ejk: 2 };
const ritaAvsluta = async () => {
  const r = rakna(bes), b = brister(), avv = mall().omraden.flatMap(o => o.punkter.map(p => [o, p, bes.punkter[p[0]]])).filter(x => ["anm", "akut", "ejk"].includes(x[2]?.s)).sort((a, c) => RANG[a[2].s] - RANG[c[2].s]);
  vy.innerHTML = flikHtml("avsluta") + `<div class="sida"><h2>${esc(samlad(r))}</h2>
    <div class="siffror">${Object.entries(STATUS).map(([k, s]) => `<div class="${r[k] ? k : ""}"><strong>${r[k]}</strong>${s.kort}</div>`).join("")}</div>
    ${b.length && !last() ? `<div class="saknas"><b>Kvar att fylla i</b><ul>${b.slice(0, 12).join("")}</ul>${b.length > 12 ? `<p style="margin:8px 0 0">och ${b.length - 12} till</p>` : ""}</div>` : ""}
    ${minimumHtml()}
    ${avv.length ? `<h3>Att följa upp</h3><ul class="avv">${avv.map(([o, [id, t], p]) => `<li><a href="#b-${bes.id}-kontroll-${o.id}"><span class="tagg ${p.s}">${STATUS[p.s].kort}</span><div><p><b>${bes.mall === 3 ? esc(o.namn) + ": " : ""}${esc(t)}</b></p><p class="dampad">${esc([p.obs, p.atg, p.ansv && p.s !== "ejk" && "Ansvar: " + p.ansv, p.s !== "ejk" && p.senast && "Senast " + p.senast, p.s !== "ejk" && p.astatus, p.foton?.length && p.foton.length + " foto"].filter(Boolean).join(" · "))}</p></div></a></li>`).join("")}</ul>` : ""}
    <div class="falt">${r.akut || bes.underrattad ? `<label class="f hel">Akut risk: när och hur är beställaren underrättad?<input data-r="underrattad" value="${esc(bes.underrattad)}" placeholder="T.ex. ringde ordföranden 27 december kl. 14"${av()}></label>` : ""}<label class="f hel">Sammanfattning och uppföljning<textarea data-r="sammanfattning" rows="4"${av()}>${esc(bes.sammanfattning)}</textarea></label>
      ${medInfo("f-efter", "Efterkontroll behövs?", "Välj Ja om någon behöver komma tillbaka och kontrollera att en anmärkning är åtgärdad, helst före tillträdet.", `<select id="f-efter" data-r="efterkontroll"${av()}>${val(EFTERKONTROLL, bes.efterkontroll)}</select>`)}</div>
    <div class="ruta"><h2>Signering</h2><div class="sign">${signHtml("kontrollant", "Teknisk förvaltare")}</div></div>
    <div class="ruta"><h2>Order och tid</h2><p class="dampad" style="margin-top:12px">Bara för er på N2. Kommer inte med i protokollet.</p><div class="falt">${foreningHtml()}${orderHtml()}<div class="hel">${orderPlats()}</div>
      <label class="f">Timmar att fakturera<input type="number" inputmode="decimal" step="0.25" min="0" max="24" data-t="timmar" value="${esc(bes.tid.timmar)}"></label>
      ${bes.order_id ? "" : medInfo("f-pris", "Timpris", "Vilket av föreningens timpriser i N2-appen som ska gälla för den nya ordern.", `<select id="f-pris" data-r="pris"${av()}><option value="TEK"${bes.pris !== "FA" ? " selected" : ""}>TEK</option><option value="FA"${bes.pris === "FA" ? " selected" : ""}>FA</option></select>`)}</div>
      <div class="rad">${last() ? `<button class="btn" id="tidknapp">${bes.order_id ? "Uppdatera tiden på ordern" : "Försök skapa ordern igen"}</button>` : ""}<span class="dampad">${esc(orderLage())}</span></div></div>
    <div class="ruta"><h2>Protokoll</h2><p style="margin-top:14px">PDF:en innehåller uppgifterna, alla kontrollpunkter, underskriften och ${allaFoton(bes).length} foton i en bildbilaga.</p>
      <div class="rad"><button class="btn guld" id="pdf">Ladda ner PDF</button><button class="btn" id="mejlSaljare">Mejla till säljaren</button><button class="btn" id="mejl">Mejla till föreningen</button>${last() ? `<button class="btn" id="oppna">Öppna för ändring</button>` : `<button class="btn" id="klar">Markera som klar</button>`}</div>
      <p class="dampad" style="margin-top:18px">${esc(mall().kvittens)}</p>
      <div class="falt"><label class="f">Skickat till föreningen (mottagare)<input data-r="skickatTill" value="${esc(bes.skickatTill)}"></label>
        <label class="f">Säljarens bekräftelse<select data-r="mottaget">${val(MOTTAGET, bes.mottaget)}</select></label>
        <label class="f hel">Kommentar eller invändning från säljaren<textarea data-r="invandning" rows="2">${esc(bes.invandning)}</textarea></label></div></div></div>`;
  $("#pdf").onclick = e => laddaNer(e.currentTarget);
  $("#forening").addEventListener("change", valjForening);
  $("#mejl").onclick = () => mejla(false);
  $("#mejlSaljare").onclick = () => mejla(true);
  const skicka = async () => { bes.n2 = "vantar"; bes.n2fel = ""; if (KONFIG.prov) provOrder(); await spara(true); };
  if ($("#tidknapp")) $("#tidknapp").onclick = async () => { if (!timmarOk()) return; await skicka(); visa(false); };
  const avsluta = async () => { bes.status = "klar"; bes.u.upprattat ||= idag(); await skicka(); visa(); toast("Tillsynen är klar och låst."); };
  if ($("#klar")) $("#klar").onclick = () => {
    if (!bes.u.forening?.trim()) { $("#forening").scrollIntoView({ block: "center" }); toast("Välj förening under Order och tid, så hamnar ordern rätt."); return; }
    const luckor = mall().omraden.flatMap(kvarI).length;
    if (luckor) { toast(`${luckor} ${luckor === 1 ? "punkt" : "punkter"} saknar status eller beskrivning. Se listan Kvar att fylla i.`); $(".saknas")?.scrollIntoView({ block: "center" }); return; }
    if (!timmarOk()) return;
    const t = +bes.tid.timmar, tid = t ? `${tal(t)} tim läggs på den.` : "Inga timmar är ifyllda.", finns = kopplad();
    const o = bes.order_id ? `Order #${orderNr()} används. ${tid}` : finns ? `En ny order skapas i N2-appen för ${bes.u.forening}. ${tid}` : "Ingen order skapas, eftersom föreningen inte finns i N2-appen.";
    fraga("Markera som klar?", (b.length ? `${b.length} ${b.length === 1 ? "sak är" : "saker är"} inte ifyllda och syns som luckor i protokollet. ` : "") + o, "Markera som klar", avsluta);
  };
  if ($("#oppna")) $("#oppna").onclick = () => { const s = Object.keys(bes.sign).length; const gor = async () => { bes.status = "pagar"; bes.sign = {}; delete bes.uppfDatum; delete bes.u.upprattat; await spara(true); visa(); }; s ? fraga("Öppna för ändring?", "Underskriften tas bort, eftersom den gäller protokollet som det såg ut när det skrevs under.", "Öppna", gor) : gor(); };
};
// signaturen skrivs på en helt vit yta som täcker skärmen, så inget annat kan markeras eller rullas
const signera = k => {
  const b = bes, namn = b.u.kontrollant, streck = [];
  dlg.className = "signera";
  dlg.innerHTML = `<div class="signtext"><b>Teknisk förvaltare</b><p>Skriv under protokollet.</p></div>
    <div class="signyta"><canvas aria-label="Skriv under här"></canvas><span>${esc(namn) || "Skriv under här"}</span></div>
    <div class="signknappar"><button class="btn" data-stang>Avbryt</button><button class="btn" data-sudda disabled>Sudda</button><button class="btn guld" data-spara disabled>Klar</button></div>`;
  const c = $("canvas", dlg), x = c.getContext("2d");
  const rita = () => {
    const s = devicePixelRatio || 1; c.width = c.clientWidth * s; c.height = c.clientHeight * s;
    x.scale(s, s); drag(x, streck, 3);
    const tom = langd(streck) < 40; $("[data-sudda]", dlg).disabled = !streck.length; $("[data-spara]", dlg).disabled = tom;
  };
  let nu = null;
  const p = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  // utan detta räknar telefonen det sista draget som en rullning och kan missa ett snabbt tryck på Klar
  c.addEventListener("touchstart", e => e.preventDefault(), { passive: false });
  c.onpointerdown = e => { if (nu) return; e.preventDefault(); nu = e.pointerId; streck.push([p(e)]); try { c.setPointerCapture(nu); } catch (_) {} };
  c.onpointermove = e => { if (e.pointerId !== nu) return; const s = streck.at(-1); s.push(p(e)); drag(x, [s.slice(-2)], 3); };
  c.onpointerup = c.onpointercancel = e => { if (e.pointerId === nu) { nu = null; rita(); } };
  $("[data-sudda]", dlg).onclick = () => { streck.length = 0; rita(); };
  $("[data-spara]", dlg).onclick = async () => {
    b.sign[k] = { png: signaturBild(streck), datum: idag() }; dlg.close();
    if (bes !== b) return Lagring.spara(b);
    await spara(true); $(`[data-sign="${k}"]`)?.replaceWith(document.createRange().createContextualFragment(signHtml(k, "Teknisk förvaltare")));
  };
  addEventListener("resize", rita);
  dlg.addEventListener("close", () => { removeEventListener("resize", rita); dlg.className = ""; dlg.innerHTML = ""; }, { once: true });
  dlg.showModal(); rita();
};
const drag = (x, streck, bredd) => {
  x.lineWidth = bredd; x.lineCap = x.lineJoin = "round"; x.strokeStyle = "#14110d";
  for (const s of streck) { x.beginPath(); x.moveTo(...s[0]); for (const q of s) x.lineTo(...q); x.stroke(); }
};
const langd = streck => streck.reduce((n, s) => n + s.reduce((m, q, i) => i ? m + Math.hypot(q[0] - s[i - 1][0], q[1] - s[i - 1][1]) : 0, 0), 0);
// beskär till det skrivna och passar in i samma format som protokollet använder
const signaturBild = streck => {
  const alla = streck.flat(), xs = alla.map(q => q[0]), ys = alla.map(q => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys);
  const b = Math.max(...xs) - x0 || 1, h = Math.max(...ys) - y0 || 1, s = Math.min(3, 840 / b, 250 / h), c = document.createElement("canvas");
  c.width = 900; c.height = 300;
  const mx = 30, my = (300 - h * s) / 2;
  drag(c.getContext("2d"), streck.map(l => l.map(q => [(q[0] - x0) * s + mx, (q[1] - y0) * s + my])), 6);
  return c.toDataURL("image/png");
};

// ---------- pdf och mejl ----------
const filnamn = () => ("Överlåtelsetillsyn " + [bes.u.forening, bes.u.lgh && "lgh " + bes.u.lgh, bes.u.datum].filter(Boolean).join(" ")).replace(/[\\/:*?"<>|]/g, "-") + ".pdf";
const skapaPdf = () => Pdf.skapa(bes, { FALT: falten(bes), rakna, samlad, allaFoton, omraden, minimum });
const laddaNer = async (knapp, klar) => {
  const t = knapp.textContent; knapp.disabled = true; knapp.textContent = "Skapar PDF…";
  try {
    const { blob, misslyckade } = await (klar || skapaPdf());
    const dl = KONFIG.prov && window.claude?.use ? await claude.use("downloads") : null;
    if (dl) await dl.save({ filename: filnamn(), data: blob });
    else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filnamn(); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
    toast(misslyckade ? `PDF:en är skapad, men ${misslyckade} foton kunde inte hämtas. Försök igen när du har täckning.` : "PDF:en är skapad.");
  } catch (e) { console.error(e); toast("PDF:en sparades inte. Försök igen."); }
  finally { knapp.disabled = false; knapp.textContent = t; }
};
const SALJARMEJL = `Hej,

Bifogat finner du protokollet från genomförd överlåtelsetillsyn av din bostadsrätt.

Vi ber dig vänligen bekräfta mottagandet genom att svara på detta mejl.

Bekräftelsen avser endast mottagandet av protokollet och innebär inte ett godkännande av innehållet eller ett medgivande av ansvar för eventuella noterade avvikelser.

Med vänliga hälsningar,
N2 Fastighetsservice & Förvaltning AB`;
// skickas före tillsynen, så att handlingarna kan läsas innan besöket
const UNDERLAGSMEJL = b => `Hej,

Inför försäljningen av din bostadsrätt${b.u.lgh ? `, lägenhet ${b.u.lgh}` : ""}${b.u.forening ? ` i ${b.u.forening}` : ""}, ska vi göra en överlåtelsetillsyn på uppdrag av föreningen.

Har du renoverat eller byggt om, eller fått handlingar från en tidigare ägare? Skicka i så fall gärna kopior före tillsynen, eller ta fram dem till besöket. Det kan till exempel vara:

- Styrelsens tillstånd för ombyggnation, till exempel flyttat kök, borttagen vägg eller ändrade ledningar
- Våtrumsintyg eller kvalitetsdokument för badrum
- Dokumentation av el- och VVS-arbeten
- Intyg eller beslut för eldstad, balkonginglasning eller markis
- Planritning, om den har ändrats

Skriv gärna vad som är gjort, ungefär vilket år och vem som utförde arbetet. Saknar du handlingar räcker det att du berättar det. Då noterar vi i protokollet att de inte har uppvisats.

Med vänliga hälsningar,
N2 Fastighetsservice & Förvaltning AB`;
const mejla = (saljare, underlag) => {
  const r = rakna(bes), amne = `${underlag ? "Underlag inför" : "Protokoll"} överlåtelsetillsyn, ${[bes.u.forening, bes.u.lgh && "lgh " + bes.u.lgh].filter(Boolean).join(", ")}`;
  const text = underlag ? UNDERLAGSMEJL(bes) : saljare ? SALJARMEJL : `Hej!\n\nHär kommer protokollet från överlåtelsetillsynen ${bes.u.datum || ""}${bes.u.adress ? ` på ${bes.u.adress}` : ""}${bes.u.lgh ? `, lägenhet ${bes.u.lgh}` : ""}.\n\nResultat: ${samlad(r)}. Anmärkningar: ${r.anm}. Akuta risker: ${r.akut}.\n\nHör av er om ni har frågor.\n\nVänliga hälsningar\n${bes.u.kontrollant || "N2 Fastighetsservice"}`;
  // telefonen kan lämna över PDF:en direkt till mejlappen; på datorn laddas den ner och bifogas för hand
  const prov = new File([""], "a.pdf", { type: "application/pdf" }), dela = !underlag && !KONFIG.prov && matchMedia("(pointer:coarse)").matches && navigator.canShare?.({ files: [prov] }), pdf = underlag ? null : skapaPdf();
  pdf?.catch(() => {});
  dlg.innerHTML = `<h3>${underlag ? "Be säljaren om underlag" : saljare ? "Mejla till säljaren" : "Mejla till föreningen"}</h3><p class="dampad">${underlag ? "Ändra texten om du vill och öppna den sedan i din mejl. Inget skickas förrän du själv trycker på skicka där." : dela ? "Välj din mejlapp i nästa steg, så följer texten och PDF:en med. Adressen skriver du in där." : "Ladda ner PDF:en och bifoga den i mejlet."}</p>${last() || underlag ? "" : `<p class="saknas">Tillsynen är inte markerad som klar än, så protokollet kan fortfarande ändras.</p>`}
    <label class="f">Till<input id="m-till" type="email" value="${esc(saljare ? bes.u.saljarMejl : bes.skickatTill)}" autocomplete="off"></label><label class="f">Ämne<input id="m-amne" value="${esc(amne)}"></label><label class="f">Text<textarea id="m-text" rows="9">${esc(text)}</textarea></label>
    <div class="rad">${dela ? `<button class="btn guld" id="m-dela" disabled>Skapar PDF…</button>` : underlag ? `<a class="btn guld" id="m-oppna" target="_blank">Öppna mejl</a>` : `<button class="btn guld" id="m-pdf">1. Ladda ner PDF</button><a class="btn" id="m-oppna" target="_blank">2. Öppna mejl</a>`}<button class="btn liten" id="m-kopiera">Kopiera texten</button><button class="btn liten" data-stang>Stäng</button></div>`;
  const lank = () => { const a = $("#m-oppna"); if (a) a.href = `mailto:${encodeURIComponent($("#m-till").value).replace(/%40/g, "@")}?subject=${encodeURIComponent($("#m-amne").value)}&body=${encodeURIComponent($("#m-text").value.replace(/\n/g, "\r\n"))}`; };
  if (saljare) $("#m-till").addEventListener("change", e => { bes.u.saljarMejl = e.target.value.trim(); spara(); const f = $("#f-saljarMejl"); if (f) f.value = bes.u.saljarMejl; });
  lank(); dlg.querySelectorAll("input,textarea").forEach(e => e.addEventListener("input", lank));
  if (dela) pdf.then(({ blob }) => {
    const k = $("#m-dela"), fil = new File([blob], filnamn(), { type: "application/pdf" }); if (!k) return;
    k.disabled = false; k.textContent = "Välj mejlapp";
    k.onclick = async () => { try { await navigator.share({ files: [fil], title: $("#m-amne").value, text: $("#m-text").value }); } catch (e) { if (e.name !== "AbortError") toast("Det gick inte att dela. Använd Ladda ner PDF i stället."); } };
  }, () => toast("PDF:en kunde inte skapas. Försök igen."));
  else if (pdf) $("#m-pdf").onclick = e => laddaNer(e.currentTarget, pdf);
  $("#m-kopiera").onclick = async e => { try { await navigator.clipboard.writeText($("#m-text").value); e.target.textContent = "Kopierat"; } catch (_) { $("#m-text").select(); } };
  dlg.showModal();
};

// ---------- foton ----------
const krymp = fil => new Promise((ok, nej) => {
  const i = new Image(), u = URL.createObjectURL(fil);
  i.onload = () => { const k = Math.min(1, 1600 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas"); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(b => b ? ok(b) : nej(new Error("tom bild")), "image/jpeg", .82); };
  i.onerror = () => { URL.revokeObjectURL(u); nej(new Error("kunde inte läsas")); }; i.src = u;
});
const hallare = n => n.startsWith("o:") ? (bes.omraden[n.slice(2)] ??= {}) : (bes.punkter[n] ??= {});
const taEmot = async e => {
  const filer = [...e.target.files], mal = fotoMal, b = bes; e.target.value = ""; if (!b || !mal) return;
  let fel = 0;
  for (const fil of filer) {
    try { const f = { id: nytt() }; await Lagring.sparaFoto(f.id, await krymp(fil)); (hallare(mal).foton ??= []).push(f); await spara(true); if (bes === b) ritaOm(mal); }
    catch (x) { console.error(x); fel++; }
  }
  if (fel) toast(fel === 1 ? "En bild kunde inte sparas." : `${fel} bilder kunde inte sparas.`);
};
$("#kamera").addEventListener("change", taEmot); $("#bibliotek").addEventListener("change", taEmot);
const visaFoto = async (nyckel, i) => {
  const lista = hallare(nyckel).foton, f = lista[i];
  dlg.innerHTML = `<img src="${esc(await Lagring.fotoUrl(bes.id, f))}" alt=""><label class="f">Bildtext i protokollet<input id="ftext" value="${esc(f.text)}" placeholder="T.ex. fuktspår under vattenlåset"${av()}></label><div class="rad"><button class="btn guld" data-stang>Klar</button>${last() ? "" : `<button class="btn fara" id="fbort">Ta bort foto</button>`}</div>`;
  $("#ftext").oninput = e => { f.text = e.target.value; spara(); };
  if ($("#fbort")) $("#fbort").onclick = async e => { if (!e.target.dataset.s) { e.target.dataset.s = 1; e.target.textContent = "Tryck igen för att ta bort"; return; } dlg.close(); lista.splice(lista.indexOf(f), 1); await spara(true); Lagring.taBortFoto(bes.id, f); ritaOm(nyckel); };
  dlg.showModal();
};

// ---------- händelser ----------
let tryck = { t: -1e9 };
vy.addEventListener("click", e => {
  if (e.target.closest(".omrnav a")) { $(".omrnav").classList.remove("oppen"); $(".rumknapp").setAttribute("aria-expanded", false); }
  const k = e.target.closest("button"); if (!k || !bes) return; const d = k.dataset;
  if (d.info) { const o = !infoOppna.has(d.info); o ? infoOppna.add(d.info) : infoOppna.delete(d.info); k.setAttribute("aria-expanded", o); $("#info-" + d.info).hidden = !o; }
  else if (d.oppna) { oppnade.add(d.oppna); ritaOm(d.oppna); $(`#p${d.oppna} [aria-pressed=true]`)?.focus({ preventScroll: true }); }
  else if ("rumlista" in d) k.setAttribute("aria-expanded", $(".omrnav").classList.toggle("oppen"));
  else if (d.hoppa) { const m = $("#p" + d.hoppa); m.scrollIntoView({ block: "center" }); (m.querySelector("textarea") || m.querySelector(".val button")).focus({ preventScroll: true }); }
  else if (d.s && !last()) {
    // listan flyttar sig när en punkt fälls ihop: ett dubbeltryck på samma ställe ska inte träffa nästa punkt
    if (e.timeStamp - tryck.t < 400 && d.p !== tryck.p && Math.hypot(e.clientX - tryck.x, e.clientY - tryck.y) < 24) return;
    tryck = { t: e.timeStamp, x: e.clientX, y: e.clientY, p: d.p }; oppnade.delete(d.p);
    const p = bes.punkter[d.p] ??= {}; p.s = p.s === d.s ? undefined : d.s; spara(); ritaOm(d.p); $(`#p${d.p} [data-s="${d.s}"], #p${d.p} [data-oppna]`)?.focus({ preventScroll: true }); }
  else if (d.kam || d.valj) { fotoMal = d.kam || d.valj; $(d.kam ? "#kamera" : "#bibliotek").click(); }
  else if (d.foto) visaFoto(d.foto, +d.i);
  else if (d.notera) { (bes.punkter[d.notera] ??= {}).oppen = true; ritaOm(d.notera); $(`#p${d.notera} textarea`).focus(); }
  else if (d.alla) {
    const satta = omr.punkter.map(p => p[0]).filter(id => !bes.punkter[id]?.s), b = bes;
    satta.forEach(id => (bes.punkter[id] ??= {}).s = d.alla); spara(); visa(false);
    toast(`${satta.length} ${satta.length === 1 ? "punkt" : "punkter"} satta till ${STATUS[d.alla].kort}.`, "Ångra", () => { if (bes !== b) return; satta.forEach(id => delete b.punkter[id].s); spara(); visa(false); });
  }
  else if (d.rum && !last()) andraRum(d.rum, +d.d);
  else if (d.skriv && !last()) signera(d.skriv);
  else if (d.rensa) { delete bes.sign[d.rensa]; spara(); visa(false); }
  else if ("minns" in d) { try { localStorage.setItem(MIN, bes.sign.kontrollant.png); toast("Underskriften är sparad på den här enheten."); } catch (x) { toast("Underskriften kunde inte sparas här."); } visa(false); }
  else if ("glom" in d) { localStorage.removeItem(MIN); visa(false); toast("Den sparade underskriften är borttagen. Den finns kvar i det här protokollet."); }
  else if ("anvand" in d && !last()) { bes.sign.kontrollant = { png: minSign(), datum: idag() }; spara(); visa(false); }
});
const andra = e => {
  if (bes && e.target.dataset.rumnamn) { bes.rum.find(r => r.id === e.target.dataset.rumnamn).namn = e.target.value; spara(); return; }
  if (bes && e.target.dataset.tillval) {
    if (e.type !== "change") return;
    (bes.tillval ??= {})[e.target.dataset.tillval] = e.target.checked; spara(); uppdateraFlik(); return;
  }
  const d = e.target.dataset, v = e.target.value; if (!bes) return;
  if (d.u) bes.u[d.u] = v; else if (d.r) bes[d.r] = v; else if (d.t) { bes.tid[d.t] = v; } else if (d.k) {
    const p = bes.punkter[d.p] ??= {}; if ((p[d.k] || "") === v) return;
    p[d.k] = v; if (last() && UPPF.includes(d.k)) bes.uppfDatum = idag();
    if (d.k === "fukt") { if (!v) delete p.fuktres; ritaOm(d.p); $("#fukt-" + d.p)?.focus(); }
    if (d.k === "obs") uppdateraRum();
  } else return;
  spara();
};
vy.addEventListener("input", andra); vy.addEventListener("change", e => { if (e.target.tagName === "SELECT" || e.target.dataset.tillval) andra(e); });

// ---------- vägval ----------
const visa = async (topp = true) => {
  await spola();
  const m = location.hash.match(/^#b-([a-z0-9]+)-(uppgifter|kontroll|avsluta)(?:-([a-z0-9-]+))?$/);
  visade = location.hash;
  if (location.hash === "#metod") { bes = null; vy.innerHTML = `<div class="sida smal">${metodHtml(MALLAR.avflyttning)}<p><a class="btn" href="#start">Till listan</a></p></div>`; }
  else if (!m) { bes = null; await ritaLista(); }
  else {
    if (bes?.id !== m[1]) bes = uppdateraMall(await Lagring.hamta(m[1]));
    if (!bes) { visade = ""; vy.innerHTML = `<div class="sida"><h2>Tillsynen finns inte på den här enheten</h2><p style="margin-top:16px">Den kan ha tagits bort, eller håller på att hämtas.</p><a class="btn" href="#start">Till listan</a></div>`; return; }
    await (m[2] === "uppgifter" ? ritaUppgifter() : m[2] === "kontroll" ? ritaKontroll(m[3] || (!topp && omr?.id)) : ritaAvsluta());
  }
  if (topp) scrollTo(0, 0);
};
addEventListener("hashchange", () => { dlg.open && dlg.close(); visa(); });

const STATUSTEXT = { synkad: "Allt sparat", synkar: "Sparar…", lokal: "Sparat på enheten", fel: "Sparat på enheten, försöker igen", prov: "Provversion, sparas bara här", minne: "Kan inte spara här" };
const inloggning = text => {
  vy.innerHTML = `<section class="hero"><div><h1>Överlåtelsetillsyn</h1><p>Logga in med samma konto som i N2-appen.</p></div></section><div class="sida"><form id="login" style="max-width:400px;display:grid;gap:16px"><label class="f">E-post<input id="epost" type="email" autocomplete="username" required></label><label class="f">Lösenord<input id="losen" type="password" autocomplete="current-password" required></label>${text ? `<p class="saknas">${esc(text)}</p>` : ""}<button class="btn guld">Logga in</button></form></div>`;
  $("#login").onsubmit = async e => { e.preventDefault(); const k = $("#login button"); k.disabled = true; const f = await Lagring.loggaIn($("#epost").value.trim(), $("#losen").value); if (f) { inloggning(f.status === 400 ? "Fel e-post eller lösenord." : "Det gick inte att logga in. Kontrollera täckningen och försök igen."); } else boot(); };
};
const loggaUt = async () => {
  const n = await Lagring.vantar(), ut = async () => { await Lagring.loggaUt(); localStorage.removeItem(MIN); location.hash = "start"; location.reload(); };
  n ? fraga("Logga ut ändå?", "Allt är inte skickat till N2-appen än. Det som bara finns på den här enheten försvinner.", "Logga ut", ut, true) : ut();
};
const boot = async d => {
  if (d?.hash && !location.hash) location.hash = d.hash;
  const lage = await Lagring.start(s => $("#synk").textContent = STATUSTEXT[s], async egen => {
    // ordern skapades: ta över numret utan att störa det som skrivs just nu
    if (egen && bes?.id === egen.id) {
      for (const k of ["n2", "n2fel", "order_id", "order_nr"]) bes[k] = egen[k];
      bes.tid.registrerad = egen.tid.registrerad; bes.andrad = Math.max(bes.andrad, egen.andrad); if (!dlg.open && !sparTimer && !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) visa(false); return;
    }
    if (!bes) { if (!/^#(b-|metod)/.test(location.hash) && document.activeElement?.id !== "sok") visa(false); else if (!visade) visa(false); return; }
    if (sparTimer || dlg.open || vy.contains(document.activeElement)) return;
    const ny = uppdateraMall(await Lagring.hamta(bes.id)); if (ny && ny.andrad > bes.andrad) { bes = ny; visa(false); }
  });
  if (!KONFIG.prov) { $("#meny").hidden = lage === "logga-in"; $("#ut").onclick = loggaUt; }
  if (lage === "logga-in") return inloggning();
  if (lage !== "inne") { vy.innerHTML = `<div class="sida"><h2>${lage === "fel" ? "Ingen kontakt med N2-appen" : "Kontot saknar behörighet"}</h2><p style="margin-top:16px">${lage === "fel" ? "Kontrollera täckningen och ladda om sidan." : "Ditt konto är inloggat men har inte fått tillgång till besiktningarna."}</p></div>`; return; }
  await visa(); Pdf.forbered();
};
if (!KONFIG.prov && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(e => console.error(e));
window.claude?.hot?.ready ? claude.hot.ready(boot) : boot();
}
