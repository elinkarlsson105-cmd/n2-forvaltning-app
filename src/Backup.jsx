import React, { useState } from "react";
import { todayISO } from "./datum.js";
import { S } from "./utseende.js";
import { skapaKomplettBackup } from "./komplettBackup.js";
import { raknaOskickadeTillsyner } from "./Utloggning.jsx";

/* ------------------------------ backup ------------------------------ */

// Läsbara namn för de datatyper som finns i appens tillstånd. Nycklar som inte
// står med här visas ändå — då används själva nyckelnamnet. På så vis kommer
// allt med i backupen automatiskt, även datatyper som läggs till i framtiden.
const BACKUP_LABELS = {
  organizations: "Föreningar",
  properties: "Fastigheter",
  tasks: "Uppgifter",
  checklistTemplates: "Checklistor",
  checklistRuns: "Checklist-avprickningar",
  issues: "Ärenden",
  billableOrders: "Ärenden (debitering)",
  billableTimeEntries: "Tidrader",
  billablePurchases: "Inköp",
  invoiceBasis: "Faktureringsunderlag",
  utilityReports: "Driftrapporter",
  klimatdata: "Graddagar (klimatdata)",
  klimatstation: "Väderstation för graddagar",
  rapportlogg: "Rapportlogg",
  nextOrderNumber: "Nästa ordernummer",
};

// Beskriv varje toppnyckel i ett tillstånd oavsett typ. Listor räknas i antal,
// objekt (t.ex. graddagar) i antal poster, och enkla värden visas som de är.
// Kända nycklar kommer först i sin ordning, okända sist i bokstavsordning.
const describeBackupState = (data) => {
  if (!data || typeof data !== "object") return [];
  const known = Object.keys(BACKUP_LABELS);
  return Object.keys(data)
    .sort((a, b) => {
      const ia = known.indexOf(a);
      const ib = known.indexOf(b);
      if (ia === -1 && ib === -1) return a.localeCompare(b, "sv");
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    })
    .map((key) => {
      const val = data[key];
      let count;
      if (Array.isArray(val)) count = `${val.length} st`;
      else if (val && typeof val === "object") count = `${Object.keys(val).length} poster`;
      else count = String(val ?? "–");
      return { key, label: BACKUP_LABELS[key] || key, count };
    });
};

export function Backup({ state, setState, notify, lastSavedAt }) {
  const [pendingImport, setPendingImport] = useState(null); // { data, summary, fileName }
  const [importError, setImportError] = useState(null);
  const fileInputRef = React.useRef(null);

  // Byggs dynamiskt av allt som finns i tillståndet – inget behöver läggas till
  // här manuellt när nya datatyper tillkommer.
  const counts = describeBackupState(state);

  const journalText = () =>
    JSON.stringify({ exportedAt: new Date().toISOString(), app: "N2 Fastighetsservice och Förvaltning AB", data: state }, null, 2);

  const laddaNer = (blob, filnamn) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filnamn;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // Safari behöver adressen en stund efter klicket.
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  const laddaNerJournal = (filnamn) => laddaNer(new Blob([journalText()], { type: "application/json" }), filnamn);

  const downloadBackup = () => {
    laddaNerJournal(`n2-forvaltning-backup-${todayISO()}.json`);
    notify("Backup nedladdad");
  };

  // Komplett backup: null | { lage } | { fel } | { klar, saknas, oskickade }
  const [komplett, setKomplett] = useState(null);
  const laddaNerKomplett = async () => {
    setKomplett({ lage: "Startar…" });
    try {
      const oskickade = await raknaOskickadeTillsyner().catch(() => 0);
      const { blob, antal, saknas } = await skapaKomplettBackup(state, journalText(), (lage) => setKomplett({ lage }));
      laddaNer(blob, `n2-komplett-backup-${todayISO()}.zip`);
      setKomplett({ klar: antal, saknas, oskickade });
    } catch (e) {
      console.error("Komplett backup:", e);
      setKomplett({ fel: "Backupen blev inte klar, så ingen fil laddades ner. Kontrollera nätet och försök igen." });
    }
  };

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        const data = parsed.data || parsed; // accept either wrapped export or raw state
        if (!data || !Array.isArray(data.properties)) {
          throw new Error("Filen innehåller inte ett igenkännbart N2 Fastighetsservice och Förvaltning AB-underlag.");
        }
        // Sammanfattningen speglar allt som finns i filen, inte en fast lista.
        const summary = describeBackupState(data);
        setPendingImport({ data, summary, fileName: file.name });
      } catch (err) {
        setImportError("Kunde inte läsa filen. Kontrollera att det är en backup exporterad härifrån.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const confirmImport = () => {
    if (!pendingImport) return;
    const d = pendingImport.data;
    // Nuläget sparas alltid på enheten först, så att det går att ta tillbaka.
    laddaNerJournal(`n2-fore-aterstallning-${todayISO()}-${new Date().toTimeString().slice(0, 5).replace(":", "")}.json`);
    // Återställ hela filens innehåll rakt av så inget faller bort – även
    // datatyper som tillkommit efter att den här fliken byggdes. Listorna som
    // appen alltid räknar med säkras med tomma standardvärden ifall en äldre
    // backupfil skulle sakna någon av dem.
    setState({
      ...d,
      organizations: d.organizations || [],
      properties: d.properties || [],
      tasks: d.tasks || [],
      checklistTemplates: d.checklistTemplates || [],
      checklistRuns: d.checklistRuns || [],
      issues: d.issues || [],
      billableOrders: d.billableOrders || [],
      billableTimeEntries: d.billableTimeEntries || [],
      billablePurchases: d.billablePurchases || [],
      invoiceBasis: d.invoiceBasis || [],
      utilityReports: d.utilityReports || [],
      klimatdata: d.klimatdata || {},
      rapportlogg: d.rapportlogg || [],
      nextOrderNumber: d.nextOrderNumber || 1,
    });
    setPendingImport(null);
    notify("Backup återställd, det som fanns innan är nedladdat");
  };

  return (
    <div style={{ animation: "fk-rise .25s ease" }}>
      <h2 style={S.h2}>Backup & export</h2>
      <p style={{ ...S.rowSub, fontSize: 13.5, maxWidth: 560, margin: "10px 0 20px" }}>
        All data sparas löpande i molnlagringen och delas mellan alla som öppnar den här appen.
        Det är däremot inte en fullservice-databas med garanterad redundans, så vi rekommenderar
        att ni tar en egen nedladdad kopia med jämna mellanrum — särskilt innan större ändringar.
      </p>

      <div style={S.panel}>
        <h3 style={S.panelTitle}>Innehåll just nu</h3>
        <ul style={S.plainList}>
          {counts.map(({ key, label, count }) => (
            <li key={key} style={{ ...S.rowItem, alignItems: "center" }}>
              <span style={{ flex: 1, fontSize: 13.5 }}>{label}</span>
              <span style={{ fontFamily: "'Inter', sans-serif", fontSize: 13 }}>{count}</span>
            </li>
          ))}
        </ul>
        <div style={{ ...S.rowSub, marginTop: 10 }}>
          {lastSavedAt
            ? `Senast bekräftat sparat i molnet: ${lastSavedAt.toLocaleString("sv-SE")}`
            : "Väntar på första sparningen…"}
        </div>
      </div>

      <div style={S.panel}>
        <h3 style={S.panelTitle}>Ladda ner backup</h3>
        <p style={{ ...S.rowSub, marginBottom: 12 }}>
          <strong>Komplett backup</strong> är en zip-fil med allt i listan ovanför, föreningarnas dokument och
          Tillsyner med protokoll och foton. Den innehåller uppgifter om boende, så förvara den säkert.
        </p>
        <button style={{ ...S.primaryBtn, opacity: komplett?.lage ? 0.6 : 1 }} className="fk-btn" onClick={laddaNerKomplett} disabled={!!komplett?.lage}>
          {komplett?.lage || "Ladda ner komplett backup (.zip)"}
        </button>
        <div role="status">
          {komplett?.lage && <div style={{ ...S.rowSub, marginTop: 8 }}>Stanna på den här sidan tills filen är nedladdad.</div>}
          {komplett?.fel && <div style={{ ...S.rowSub, marginTop: 8, color: "#A62F1E" }}>{komplett.fel}</div>}
          {komplett?.klar && (
            <div style={{ ...S.rowSub, marginTop: 8, color: komplett.saknas.length ? "#A62F1E" : "#2F6B47" }}>
              {komplett.saknas.length ? "Nedladdad, men inte komplett" : "Nedladdad"}: journalen, {komplett.klar.dokument} dokument,{" "}
              {komplett.klar.tillsyner} {komplett.klar.tillsyner === 1 ? "tillsyn" : "tillsyner"} och {komplett.klar.foton} foton.
              {komplett.saknas.length > 0 && ` ${komplett.saknas.length} filer gick inte att hämta. De står i LAS-MIG.txt i zip-filen. Försök gärna igen.`}
            </div>
          )}
          {komplett?.oskickade > 0 && (
            <div style={{ ...S.rowSub, marginTop: 8, color: "#A62F1E" }}>
              {komplett.oskickade === 1 ? "En ändring" : `${komplett.oskickade} ändringar`} i Tillsyner finns bara på den här enheten och är inte med. Öppna
              Tillsyner med nät så att de skickas, och ladda sedan ner backupen igen.
            </div>
          )}
        </div>
        <p style={{ ...S.rowSub, margin: "18px 0 10px" }}>
          <strong>Bara journalen</strong> går snabbare och räcker inför en ändring i appen. Dokument, Tillsyner och foton är inte med.
        </p>
        <button style={S.secondaryBtn} className="fk-btn" onClick={downloadBackup}>
          Ladda ner bara journalen (.json)
        </button>
      </div>

      <div style={S.panel}>
        <h3 style={S.panelTitle}>Återställ från backup</h3>
        <p style={{ ...S.rowSub, marginBottom: 12 }}>
          Väljer du en fil här ersätts <strong>all nuvarande data</strong> med innehållet i filen.
          Du får se en sammanfattning innan något skrivs över. Dokument och Tillsyner ändras inte.
          Har du en komplett backup packar du upp den och väljer journal.json.
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          onChange={handleFile}
          style={{ display: "none" }}
        />
        <button style={S.secondaryBtn} className="fk-btn" onClick={() => fileInputRef.current?.click()}>
          Välj backupfil…
        </button>
        {importError && <div style={{ ...S.rowSub, color: "#A62F1E", marginTop: 10 }}>{importError}</div>}
      </div>

      {pendingImport && (
        <div style={{ ...S.formPanel, borderColor: "#86641F" }}>
          <div style={S.cardHeading}>Bekräfta återställning</div>
          <div style={S.rowSub}>Fil: {pendingImport.fileName}</div>
          <ul style={S.plainList}>
            {pendingImport.summary.map(({ key, label, count }) => (
              <li key={key} style={{ ...S.rowItem, alignItems: "center" }}>
                <span style={{ flex: 1, fontSize: 13.5 }}>{label}</span>
                <span style={{ fontFamily: "'Inter', sans-serif", fontSize: 13 }}>{count}</span>
              </li>
            ))}
          </ul>
          <div style={{ ...S.rowSub, color: "#A62F1E" }}>
            Detta skriver över all data som finns i appen just nu. Det som finns nu laddas ner som en egen fil först,
            så att du kan gå tillbaka.
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button style={S.primaryBtn} className="fk-btn" onClick={confirmImport}>
              Ja, ersätt all data
            </button>
            <button style={S.secondaryBtn} className="fk-btn" onClick={() => setPendingImport(null)}>
              Avbryt
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
