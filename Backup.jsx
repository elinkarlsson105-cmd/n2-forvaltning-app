import React, { useState } from "react";
import { todayISO } from "../lib/datum.js";
import { S } from "../utseende.js";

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

  const downloadBackup = () => {
    const payload = { exportedAt: new Date().toISOString(), app: "N2 Fastighetsservice och Förvaltning AB", data: state };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `n2-forvaltning-backup-${todayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notify("Backup nedladdad");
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
    notify("Backup återställd");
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
          Sparar <strong>allt</strong> som finns i appen — föreningar, fastigheter, uppgifter, checklistor och
          avprickningar, ärenden, debitering, faktureringsunderlag, driftrapporter, graddagar och loggar — som en
          JSON-fil på din enhet. Listan här ovanför visar precis vad som kommer med.
        </p>
        <button style={S.primaryBtn} className="fk-btn" onClick={downloadBackup}>
          Ladda ner backup (.json)
        </button>
      </div>

      <div style={S.panel}>
        <h3 style={S.panelTitle}>Återställ från backup</h3>
        <p style={{ ...S.rowSub, marginBottom: 12 }}>
          Väljer du en fil här ersätts <strong>all nuvarande data</strong> med innehållet i filen.
          Du får se en sammanfattning innan något skrivs över.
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
            Detta skriver över all data som finns i appen just nu. Detta går inte att ångra.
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
