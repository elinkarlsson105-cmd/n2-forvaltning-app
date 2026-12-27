// Lagring: allt sparas först på enheten (IndexedDB) så att appen klarar källare utan täckning.
// När det finns kontakt skickas besiktningen och fotona vidare till N2-appens Supabase.
const Lagring = (() => {
  const TABELL = "besiktningar", FOTON = "besiktningsfoton";
  let idb = null, sb = null, behorig = false, igang = false, igen = false, fel = false, hamtar = false;
  const minne = { docs: new Map(), foto: new Map() };
  const url = new Map();
  let vidStatus = () => {}, vidAndring = () => {};

  const oppna = () => new Promise(r => {
    try {
      const q = indexedDB.open("n2-besiktning", 1);
      q.onupgradeneeded = () => { q.result.createObjectStore("docs", { keyPath: "id" }); q.result.createObjectStore("foto", { keyPath: "id" }); };
      q.onsuccess = () => r(q.result); q.onerror = () => r(null);
    } catch (e) { r(null); }
  });
  const kor = (lager, lage, f) => new Promise((ok, nej) => {
    const t = idb.transaction(lager, lage), q = f(t.objectStore(lager));
    t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => nej(t.error);
  });
  const put = async (lager, v) => { if (idb) await kor(lager, "readwrite", s => s.put(v)); else minne[lager].set(v.id, v); };
  const get = async (lager, id) => idb ? kor(lager, "readonly", s => s.get(id)) : minne[lager].get(id);
  const alla = async lager => idb ? kor(lager, "readonly", s => s.getAll()) : [...minne[lager].values()];
  const bort = async (lager, id) => { if (idb) await kor(lager, "readwrite", s => s.delete(id)); else minne[lager].delete(id); };

  // alla foton i en besiktning, oavsett var de sitter
  const fotonI = b => [...Object.values(b.punkter || {}), ...Object.values(b.omraden || {})].flatMap(x => x.foton || []);

  const status = async () => {
    const vantar = (await alla("docs")).filter(d => d.osparad).length;
    vidStatus(KONFIG.prov ? (idb ? "prov" : "minne") : igang ? "synkar" : !vantar ? "synkad" : fel ? "fel" : "lokal");
  };

  const sokvag = (bid, fid) => `${bid}/${fid}.jpg`;
  const kasta = r => { if (r.error) throw r.error; return r.data; };

  async function skickaUpp() {
    if (!sb || !behorig) return status();
    if (igang) { igen = true; return; }
    igang = true; fel = false; await status();
    try {
      for (const rad of (await alla("docs")).filter(d => d.osparad)) {
        if (rad.raderad) {
          const filer = fotonI(rad.data).map(f => sokvag(rad.id, f.id));
          if (filer.length) kasta(await sb.storage.from(FOTON).remove(filer));
          kasta(await sb.from(TABELL).delete().eq("id", rad.id)); await bort("docs", rad.id); continue;
        }
        // fotona först, så att protokollet aldrig pekar på en bild som saknas
        for (const f of fotonI(rad.data)) {
          const l = await get("foto", f.id);
          if (!l || l.uppe) continue;
          kasta(await sb.storage.from(FOTON).upload(sokvag(rad.id, f.id), l.blob, { contentType: "image/jpeg", upsert: true }));
          await put("foto", { ...l, uppe: true });
        }
        kasta(await sb.from(TABELL).upsert({ id: rad.id, data: rad.data, andrad: rad.data.andrad }));
        const efter = await get("docs", rad.id);
        if (efter && !efter.raderad && efter.data.andrad === rad.data.andrad) await put("docs", { ...efter, osparad: false });
        else igen = true;
      }
      // klarmarkerade besiktningar: ordern skapas i N2-appen så snart allt är framme
      for (const rad of (await alla("docs")).filter(d => d.data?.n2 === "vantar" && !d.osparad && !d.raderad)) {
        const r = await sb.rpc("besiktning_klarmarkerad", { p_besiktning: rad.id });
        // P0001 är ett svar från oss (t.ex. att ordern är klarmarkerad); allt annat är ett avbrott som får ett nytt försök
        if (r.error && r.error.code !== "P0001") throw r.error;
        const nu = await get("docs", rad.id); if (!nu || nu.raderad || nu.data.n2 !== "vantar") continue;
        const d = nu.data;
        if (r.error) { d.n2 = "fel"; d.n2fel = r.error.message; }
        else { d.n2 = "klar"; d.n2fel = ""; d.order_id = r.data.order_id; d.order_nr = r.data.orderNumber; d.tid.registrerad = +r.data.timmar || 0; }
        d.andrad++; await put("docs", { ...nu, data: d, osparad: true }); igen = true; vidAndring(d);
      }
      for (const b of (await alla("docs")).filter(d => d.id.startsWith("bort-"))) {
        kasta(await sb.storage.from(FOTON).remove([b.fil])); await bort("docs", b.id);
      }
    } catch (e) { console.error("synk", e); fel = true; setTimeout(skickaUpp, 20000); }
    igang = false; await status();
    if (igen) { igen = false; if (!fel) return skickaUpp(); }
  }

  async function hamtaNytt() {
    if (!sb || !behorig || hamtar) return;
    hamtar = true;
    try {
      // utan giltig inloggning svarar databasen med en tom lista, och då får inget tas bort här
      if (!(await sb.auth.getSession()).data.session) return;
      const fjarr = new Map();
      for (let i = 0; ; i += 500) {
        const r = kasta(await sb.from(TABELL).select("id,andrad").order("id").range(i, i + 499));
        r.forEach(x => fjarr.set(x.id, x.andrad)); if (r.length < 500) break;
      }
      const lokalt = new Map((await alla("docs")).map(d => [d.id, d]));
      const nya = [...fjarr].filter(([id, t]) => { const l = lokalt.get(id); return !l || (!l.raderad && l.data.andrad < t); }).map(x => x[0]);
      let andrat = false;
      for (let i = 0; i < nya.length; i += 50) for (const r of kasta(await sb.from(TABELL).select("id,data").in("id", nya.slice(i, i + 50)))) {
        const l = await get("docs", r.id); if (l && (l.raderad || l.data.andrad >= r.data.andrad)) continue;
        await put("docs", { id: r.id, data: r.data, osparad: false }); andrat = true;
      }
      for (const l of lokalt.values()) if (!l.osparad && l.data && !fjarr.has(l.id)) {
        const nu = await get("docs", l.id); if (nu && !nu.osparad) { await bort("docs", l.id); andrat = true; }
      }
      if (andrat) vidAndring();
    } catch (e) { console.error("hämta", e); }
    finally { hamtar = false; }
  }

  const MINNE = "n2-besiktning-underlag";
  let underlag = { behorig: false, foreningar: [], ordrar: [] };
  async function hamtaUnderlag() {
    if (KONFIG.prov) { underlag = KONFIG.underlag; return; }
    try { underlag = JSON.parse(localStorage.getItem(MINNE)) || underlag; behorig = underlag.behorig; } catch (e) {}
    const r = await sb.rpc("besiktning_underlag");
    if (r.error) { if (!behorig) throw r.error; return; }
    underlag = r.data; behorig = underlag.behorig;
    try { localStorage.setItem(MINNE, JSON.stringify(underlag)); } catch (e) {}
  }

  return {
    fotonI,
    get underlag() { return underlag; },
    // svarar "inne", "logga-in" eller "obehorig"
    async start(onStatus, onAndring) {
      vidStatus = onStatus; vidAndring = onAndring; idb ??= await oppna();
      if (KONFIG.prov) { await hamtaUnderlag(); status(); return "inne"; }
      if (!sb) {
        sb = supabase.createClient(KONFIG.url, KONFIG.nyckel);
        addEventListener("online", () => { skickaUpp(); hamtaNytt(); });
        document.addEventListener("visibilitychange", () => { if (!document.hidden) { skickaUpp(); hamtaNytt(); } });
      }
      // utan täckning går det inte att förnya inloggningen, men det som ligger på enheten ska gå att använda
      const sparad = Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k));
      const { data } = await sb.auth.getSession();
      if (!data.session && !(sparad && !navigator.onLine)) return "logga-in";
      try { await hamtaUnderlag(); } catch (e) { console.error(e); return "fel"; }
      if (!behorig) return "obehorig";
      status(); skickaUpp().then(hamtaNytt); return "inne";
    },
    async loggaIn(email, password) { const r = await sb.auth.signInWithPassword({ email, password }); return r.error; },
    async vantar() { return (await alla("docs")).filter(d => d.osparad).length; },
    async loggaUt() {
      for (const lager of ["docs", "foto"]) for (const x of await alla(lager)) await bort(lager, x.id);
      localStorage.removeItem(MINNE); await sb.auth.signOut({ scope: "local" });
    },
    async lista() { return (await alla("docs")).filter(d => d.data && !d.raderad).map(d => d.data); },
    async hamta(id) { const d = await get("docs", id); return d && !d.raderad ? d.data : null; },
    async spara(b) { await put("docs", { id: b.id, data: JSON.parse(JSON.stringify(b)), osparad: true }); skickaUpp(); },
    async taBort(b) {
      for (const f of fotonI(b)) await bort("foto", f.id);
      if (KONFIG.prov) return bort("docs", b.id);
      await put("docs", { id: b.id, data: JSON.parse(JSON.stringify(b)), raderad: true, osparad: true }); skickaUpp();
    },
    async sparaFoto(id, blob) { await put("foto", { id, blob }); },
    async taBortFoto(bid, f) {
      await bort("foto", f.id); if (KONFIG.prov) return;
      await put("docs", { id: "bort-" + f.id, fil: sokvag(bid, f.id) }); skickaUpp();
    },
    async fotoUrl(bid, f) {
      if (url.has(f.id)) return url.get(f.id);
      let blob = (await get("foto", f.id))?.blob;
      if (!blob && sb) {
        const r = await sb.storage.from(FOTON).download(sokvag(bid, f.id)); if (r.error) return null;
        blob = r.data; await put("foto", { id: f.id, blob, uppe: true });
      }
      if (!blob) return null;
      const u = URL.createObjectURL(blob); url.set(f.id, u); return u;
    },
  };
})();
