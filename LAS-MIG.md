# Var ligger vad i N2-appen

- `App.jsx` startar appen: inloggad eller inte, menyn och vilken flik som visas
- `PublicFelanmalan.jsx` boendeformuläret (QR-koden)
- `utseende.js` färger, typsnitt och stilar
- `flikar/` Översikt, Uppgifter, Checklistor, Ärenden, Debitering och Backup
- `order/` en order: tid, inköp, underlag och fakturerings-PDF. Används av Felanmälan, Tilläggstjänster och Debitering
- `forening/` föreningens uppgifter, dokument och borttagning
- `driftrapport/` allt i Driftrapport. `filer.js` gör PDF och Excel, `analys.js` räknar fram svaren
- `inloggning/` inloggning och utloggning
- `delar/` knappar, rutor och annat som flera flikar använder
- `lib/` beräkningar och sparning utan utseende. `sparning.js` läser och skriver till Supabase, `data.js` ser till att sparade uppgifter har rätt form

Tillsyner är en egen app i `public/besiktning.html`.
