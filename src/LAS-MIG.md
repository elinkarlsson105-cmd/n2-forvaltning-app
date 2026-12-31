# Var ligger vad i N2-appen

Alla filer ligger direkt i mappen `src`, så att de går att ladda upp på samma sätt varje gång.

- **Start:** `App.jsx` (meny och flikar), `vy.js` (vald flik, förening och order i adressen, bakåtknappen), `Sok.jsx` och `sok.js` (sökrutan), `koppling.js` (ärende och felanmälan), `LoginScreen.jsx`, `Utloggning.jsx`, `Header.jsx`, `PublicFelanmalan.jsx` (boendeformuläret)
- **Utseende:** `utseende.js` (färger och stilar), `gemensamt.jsx`, `SortFilterBar.jsx`, `StartDatum.jsx`
- **Flikar:** `Oversikt.jsx`, `Uppgifter.jsx`, `Checklistor.jsx`, `Arenden.jsx`, `Debitering.jsx`, `Backup.jsx` (med `komplettBackup.js` och `zip.js`)
- **En order:** `ArendeQueue.jsx` (listan i Felanmälan och Tilläggstjänster), `OrderDetail.jsx`, `OrderUppgifter.jsx` (ändra uppgifter), `MarkeraKlar.jsx`, `TidText.jsx`, `TimeEntryForm.jsx`, `PurchaseEntryForm.jsx`, `BasisForm.jsx`, `Underlag.jsx` (PDF och mejl)
- **Förening:** `OrganizationForm.jsx`, `KontrollFalt.jsx` och `kontroller.js` (OVK, energideklaration, hiss och brandskydd), `Dokument.jsx`, `TaBortForening.jsx`
- **Driftrapport:** `DriftrapportDel.jsx`, `DriftGuide.jsx`, `Driftrapporter.jsx`, `UtilityReportForm.jsx`, `DriftAnalysVy.jsx`, `DriftRapportVy.jsx`, `Handelser.jsx`, `GraddagarPanel.jsx`, `FlerarsMatris.jsx`, `ForeningPanel.jsx`, `MatarePanel.jsx`, `HistorikPanel.jsx`, `klarmarkera.js` (spara utkast eller klarmarkera), `rapporter.js`, `analys.js`, `riktvarden.js` (jämförelsen med andra), `filer.js` (PDF och Excel)
- **Beräkningar och sparning:** `sparning.js` (Supabase), `halvskrivet.js` (formulär som inte är sparade), `osparat.js` och `OsparatRuta.jsx` (det som inte hann sparas), `data.js`, `underlag.js`, `checklistor.js`, `priser.js` (priser och från när de gäller), `energi.js`, `matare.js`, `datum.js`, `hjalp.js`, `konstanter.js`, `logga.js`, `pdfTypsnitt.js`

Tillsyner är en egen app i `public/besiktning.html`.
