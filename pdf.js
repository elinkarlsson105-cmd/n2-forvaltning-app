// Bygger protokollet som PDF i telefonen. Inget skickas till någon server.
const Pdf = (() => {
  const B = 210, H = 297, M = 16, W = B - 2 * M, SLUT = H - 20;
  const FARG = { ua: [47, 107, 71], anm: [150, 96, 10], akut: [166, 47, 30], ejk: [93, 86, 75], ejt: [93, 86, 75] };
  const INK = [28, 25, 21], DAMP = [93, 86, 75], GULD = [201, 160, 70], LINJE = [221, 210, 189];
  let typsnitt;
  const b64 = buf => { let s = ""; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
  const hamtaTypsnitt = () => typsnitt ??= fetch("fonts/cormorant-600-italic.ttf").then(r => r.ok ? r.arrayBuffer() : null).then(b => b && b64(b)).catch(() => { typsnitt = undefined; return null; });
  // PDF:ens standardtypsnitt klarar västeuropeiska tecken; annat (t.ex. emoji) tas bort i stället för att bli skräp
  const ren = s => String(s ?? "").normalize("NFC").replace(/[\u2010\u2011\u2212]/g, "-").replace(/\u2192/g, "->").replace(/[^\n\x20-\x7e\xa0-\xff–—‘’‚“”„†‡•…‰‹›€™ŠšŽžŒœŸ]/g, "");
  const bild = src => new Promise(ok => {
    if (!src) return ok(null);
    const i = new Image();
    i.onload = () => {
      try {
        const k = Math.min(1, 1200 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas");
        c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
        const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
        ok({ d: c.toDataURL("image/jpeg", .8), w: c.width, h: c.height });
      } catch (e) { ok(null); }
    };
    i.onerror = () => ok(null); i.src = src;
  });

  async function skapa(b, h) {
    const mall = { ...MALLAR[b.typ], omraden: h.omraden(b) }, d = new jspdf.jsPDF({ unit: "mm", format: "a4", compress: true });
    const f = await hamtaTypsnitt();
    if (f) { d.addFileToVFS("c.ttf", f); d.addFont("c.ttf", "Cormorant", "normal"); }
    const rubrikfont = () => f ? d.setFont("Cormorant", "normal") : d.setFont("times", "bolditalic");
    const text = (pt = 9, vikt = "normal", farg = INK) => { d.setFont("helvetica", vikt); d.setFontSize(pt); d.setTextColor(...farg); };
    const rh = pt => pt * .3528 * 1.35;
    let y = 0;
    const plats = mm => { if (y + mm > SLUT) { d.addPage(); y = 20; return true; } return false; };
    const rubrik = (t, behov = 24) => {
      plats(behov); y += 5; rubrikfont(); d.setFontSize(18); d.setTextColor(...INK); d.text(ren(t), M, y + 4);
      d.setFillColor(...GULD); d.rect(M, y + 7, 12, .6, "F"); y += 14;
    };
    const stycke = (t, pt = 9, farg = INK) => {
      text(pt, "normal", farg);
      for (const r of d.splitTextToSize(ren(t), W)) { plats(rh(pt)); text(pt, "normal", farg); d.text(r, M, y + rh(pt) * .75); y += rh(pt); }
    };

    // huvud
    d.setFillColor(13, 12, 10); d.rect(0, 0, B, 30, "F");
    const logga = await (async () => { try { const i = new Image(); i.src = "bilder/logga-guld.png"; await i.decode(); const c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext("2d"); x.fillStyle = "#0d0c0a"; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0); return c.toDataURL("image/png"); } catch (e) { return null; } })();
    if (logga) d.addImage(logga, "PNG", M, 8, 40, 14, "logga", "FAST");
    text(9, "normal", [207, 197, 179]); d.text(ren(`Protokoll ${b.u.nr || ""}`), B - M, 14, { align: "right" }); d.text(ren(b.u.datum), B - M, 19, { align: "right" });
    y = 38; rubrikfont(); d.setFontSize(27); d.setTextColor(...INK); d.text(mall.namn, M, y + 5);
    text(10, "normal", DAMP); d.text(ren(mall.protokoll), M, y + 11.5); y += 19;

    // uppgifter, två kolumner
    const par = h.FALT.map(x => x.internt ? null : x), kol = W / 2;
    for (let i = 0; i < par.length; i += 2) {
      const celler = [par[i], par[i + 1]].filter(Boolean).map(p => { text(9.5); return [p.namn, d.splitTextToSize(ren(p.typ === "datetime-local" ? (b.u[p.id] || "").replace("T", " ") : b.u[p.id]) || "–", kol - 6)]; });
      const hojd = 8 + Math.max(...celler.map(c => c[1].length)) * rh(9.5);
      plats(hojd);
      d.setDrawColor(...LINJE); d.setLineWidth(.2); d.line(M, y, B - M, y);
      celler.forEach(([n, v], k) => { text(7.5, "normal", DAMP); d.text(ren(n), M + k * kol, y + 4.2); text(9.5); d.text(v, M + k * kol, y + 8.8, { lineHeightFactor: 1.35 }); });
      y += hojd;
    }

    // resultat
    const r = h.rakna(b);
    rubrik("Resultat", 45);
    text(11, "bold", r.akut ? FARG.akut : r.anm ? FARG.anm : INK); d.text(ren(h.samlad(r)), M, y + 2); y += 8;
    Object.keys(STATUS).forEach((k, i) => { const x = M + i * W / 5; text(17, "bold", r[k] ? FARG[k] : DAMP); d.text(String(r[k]), x, y + 5); text(8, "normal", DAMP); d.text(STATUS[k].kort, x, y + 10); });
    y += 15;
    text(9, "normal", DAMP); d.text(ren(`${r.alla} kontrollpunkter${r.saknas ? `, varav ${r.saknas} saknar status` : ""}. Efterkontroll behövs: ${b.efterkontroll || "ej angivet"}.`), M, y + 2); y += 5;
    const tillval = Object.keys(TILLVAL).filter(k => b.tillval?.[k]).map(k => TILLVAL[k]);
    stycke(`Omfattning: okulär överlåtelsetillsyn. Beställda tillval: ${tillval.join(", ") || "inga"}.`, 9, DAMP);
    if (b.mall === 3) {
      stycke("Kontrollerade utrymmen: " + mall.omraden.slice(0, -1).map(o => o.namn).join(", ") + ".", 9);
      const om = h.minimum(b).map(([n, ids]) => [n, ids.filter(id => ["anm", "akut"].includes(b.punkter[id]?.s)).length]).filter(z => z[1]);
      if (om.length) stycke("Anmärkningar per tekniskt område: " + om.map(([n, a]) => `${n} ${a}`).join(", ") + ".", 9);
    }
    if (b.underrattad) stycke(`Akut risk, beställaren underrättad: ${b.underrattad}`, 9);
    stycke("Resultatet är en sammanställning av iakttagelserna och inte ett godkännande av lägenheten. Protokollet överlämnas till styrelsen för ställningstagande.", 9, DAMP);
    if (b.sammanfattning) { rubrik("Sammanfattning och uppföljning"); stycke(b.sammanfattning, 10); }

    // foton numreras efter plats: 04-1 = punkt 04, första bilden
    const foton = h.allaFoton(b);
    const fotoId = nyckel => foton.filter(x => x.nyckel === nyckel).map(x => x.nr).join(", ");
    const punktrad = (o, [id, namn, , x], fyllig) => {
      const p = b.punkter[id] || {}, s = p.s, x2 = M + 10, wT = W - 48;
      const rader = [];
      const lagg = (t, pt, vikt, farg) => { text(pt, vikt, farg); for (const q of d.splitTextToSize(ren(t), wT)) rader.push([q, pt, vikt, farg]); };
      lagg(namn, 9, fyllig ? "bold" : "normal", INK);
      if (fyllig) lagg(o.namn + (x.kat ? " · " + KATEGORI[x.kat] : ""), 8, "normal", DAMP);
      if (p.fukt) lagg("Fuktindikering: " + p.fukt + (p.fuktres ? ". " + p.fuktres : ""), 9, "normal", INK);
      if (!p.obs && ["anm", "akut", "ejk"].includes(s)) lagg("Beskrivning saknas", 9, "normal", DAMP);
      if (p.obs) lagg((s === "ejk" ? "Orsak: " : "Iakttagelse: ") + p.obs, 9, "normal", INK);
      if (p.atg) lagg("Föreslagen åtgärd: " + p.atg, 9, "normal", INK);
      if (["anm", "akut"].includes(s) && p.ansv) lagg("Preliminärt ansvar: " + p.ansv, 8.5, "normal", DAMP);
      const uppf = [p.senast && "Åtgärdas senast " + p.senast, p.efterk && "Efterkontroll: " + p.efterk, p.astatus && "Åtgärdsstatus: " + p.astatus, p.uppf].filter(Boolean).join(". ");
      if (uppf && ["anm", "akut"].includes(s)) lagg(uppf, 8.5, "normal", DAMP);
      const fi = fotoId(id); if (fi) lagg("Foto: " + fi, 8.5, "normal", DAMP);
      const tot = rader.reduce((n, q) => n + rh(q[1]), 0) + 4;
      if (tot < SLUT - 20) plats(tot);
      d.setDrawColor(...LINJE); d.setLineWidth(.2); d.line(M, y, B - M, y); y += 2;
      text(8.5, "normal", DAMP); d.text(x.nr, M, y + 3);
      text(8.5, "bold", s ? FARG[s] : DAMP); d.text(s ? STATUS[s].kort : "Status saknas", B - M, y + 3, { align: "right" });
      for (const [q, pt, vikt, farg] of rader) { plats(rh(pt)); text(pt, vikt, farg); d.text(q, x2, y + rh(pt) * .72); y += rh(pt); }
      y += 2;
    };
    const rang = { akut: 0, anm: 1, ejk: 2 };
    const avv = mall.omraden.flatMap(o => o.punkter.filter(p => rang[b.punkter[p[0]]?.s] !== undefined).map(p => [o, p])).sort((a, c) => rang[b.punkter[a[1][0]].s] - rang[b.punkter[c[1][0]].s]);
    if (avv.length) { rubrik("Avvikelser och ej kontrollerade punkter", 40); if (b.uppfDatum) stycke(`Uppföljningen är uppdaterad efter att tillsynen blev klar.`, 8.5, DAMP); avv.forEach(([o, p]) => punktrad(o, p, true)); }

    // samtliga punkter
    rubrik("Samtliga kontrollpunkter", 60);
    for (const o of mall.omraden) {
      plats(24); y += 3; text(10.5, "bold"); d.text(ren(o.namn), M, y + 3);
      const fi = fotoId("o:" + o.id); if (fi) { text(8.5, "normal", DAMP); d.text("Översiktsfoto: " + fi, B - M, y + 3, { align: "right" }); }
      y += 7; o.punkter.forEach(p => punktrad(o, p, false)); y += 3;
    }

    // avgränsning och signaturer hålls ihop
    rubrik("Omfattning och avgränsning", 45); mall.avgransning.forEach(t => { stycke(t); y += 1.5; });
    if (b.invandning) { rubrik("Kommentar eller invändning från säljaren"); stycke(b.invandning, 10); }
    rubrik("Signering", 62);
    const sy = y;
    [["kontrollant", "Teknisk förvaltare", b.u.kontrollant]].forEach(([k, n, namn], i) => {
      const s = b.sign?.[k], x = M + i * (W / 2 + 4), w = W / 2 - 4;
      if (s?.png) d.addImage(s.png, "PNG", x, sy, 66, 22, "s" + k, "FAST");
      d.setDrawColor(...INK); d.setLineWidth(.25); d.line(x, sy + 23, x + w, sy + 23);
      text(9); d.text(d.splitTextToSize(ren(namn) || " ", w)[0], x, sy + 27.5);
      text(8, "normal", DAMP); d.text(ren(`${n}`), x, sy + 31.5);
    });
    y = sy + 37; if (b.mottaget) stycke("Säljarens bekräftelse: " + b.mottaget, 9); stycke(mall.kvittens, 8, DAMP);

    // bildbilaga, två i bredd
    let misslyckade = 0;
    if (foton.length) {
      d.addPage(); y = 14; rubrik("Bildbilaga");
      const fw = (W - 8) / 2, fh = 66;
      for (let i = 0; i < foton.length; i += 2) {
        const radf = await Promise.all(foton.slice(i, i + 2).map(async x => ({ ...x, img: await bild(await Lagring.fotoUrl(b.id, x.foto)) })));
        plats(fh + 17);
        radf.forEach((x, k) => {
          const px = M + k * (fw + 8);
          d.setFillColor(237, 229, 213); d.rect(px, y, fw, fh, "F");
          if (x.img) { const s = Math.min(fw / x.img.w, fh / x.img.h), iw = x.img.w * s, ih = x.img.h * s; d.addImage(x.img.d, "JPEG", px + (fw - iw) / 2, y + (fh - ih) / 2, iw, ih, x.foto.id, "FAST"); }
          else { misslyckade++; text(9, "normal", DAMP); d.text("Bilden kunde inte hämtas", px + 5, y + 10); }
          text(8.5, "bold"); d.text(x.nr, px, y + fh + 4.5);
          text(8.5, "normal", DAMP); d.text(d.splitTextToSize(ren(x.foto.text || x.namn), fw - 14).slice(0, 2), px + 14, y + fh + 4.5);
        });
        y += fh + 15;
      }
    }

    // sidfot
    const n = d.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      d.setPage(i); d.setDrawColor(...GULD); d.setLineWidth(.3); d.line(M, H - 14, B - M, H - 14); text(7.5, "normal", DAMP);
      d.text("N2 Fastighetsservice och Förvaltning AB · info@n2-forvaltning.se", M, H - 9.5); d.text(`Sida ${i} av ${n}`, B - M, H - 9.5, { align: "right" });
    }
    return { blob: d.output("blob"), sidor: n, misslyckade };
  }
  return { skapa, forbered: hamtaTypsnitt };
})();
