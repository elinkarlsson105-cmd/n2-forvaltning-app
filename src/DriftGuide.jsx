import { fmtDate, monthLabel, monthName, shiftMonth, thisMonthISO } from "./datum.js";
import { fmtNum } from "./hjalp.js";
import { orgAtemp } from "./data.js";
import { klimatForMonth } from "./energi.js";
import { S } from "./utseende.js";
import { DRIFT_TABS, manadAttLasaAv, orgReports, rapportMottagare, senastSkickad } from "./rapporter.js";

export function MonthSelect({ reports, month, onChange }) {
  return (
    <label style={{ ...S.label, width: "min(100%, 240px)" }}>
      Månad
      <select className="fk-input" style={S.input} value={month} onChange={(e) => onChange(e.target.value)}>
        {reports.map((r) => (
          <option key={r.id} value={r.month}>{monthLabel(r.month)}</option>
        ))}
      </select>
    </label>
  );
}

// Guiden visar arbetsgången och var just den här föreningen befinner sig i den.
export function DriftGuide({ state, org, scopedProps, goTab }) {
  // Stegen gäller månaden på tur. En äldre rapport ska inte få det att se klart ut.
  const reports = orgReports(state, org);
  const due = manadAttLasaAv();
  const latest = reports.find((r) => r.month === due) || null;
  const month = monthLabel(due);
  const older = !latest && reports[0];
  const sent = latest ? senastSkickad(state, org, month) : null;
  const hasClimate = !!latest && !!klimatForMonth(state, org, latest.month);
  const mail = rapportMottagare(org, scopedProps);
  const DONE = "klart", TODO = "kvar";

  const steps = [
    {
      title: "Ställ in föreningen",
      tab: "installningar",
      text: "Görs en gång. Lägg in mätarnas nummer, namn och plats, och kryssa bort det ni inte läser av. Då ligger allt färdigt när du är ute.",
      status: org.matare ? [DONE, "Mätarna är ifyllda"] : [TODO, "Mätarna är inte ifyllda"],
    },
    {
      title: "Läs av ute hos föreningen",
      tab: "avlasning",
      text: "En gång i månaden. Välj månad och skriv in ställningarna och temperaturerna. Förra ställningen visas bredvid, så att du ser direkt om något blev fel. Tryck på Spara och klarmarkera när allt är ifyllt, eller Spara utkast om du vill fortsätta senare.",
      status: !latest
        ? [TODO, older ? `${month} är inte avläst. Senaste avläsning: ${monthLabel(older.month)}` : "Ingen avläsning ännu"]
        : latest.klar
        ? [DONE, `${month} är klar`]
        : [TODO, `${month} är ett utkast`],
    },
    {
      title: "Gå igenom analysen",
      tab: "analys",
      text: "Appen jämför med förra månaden och samma månad i fjol, och säger till när något sticker ut. Skriv en kommentar om vad du har kontrollerat. Under varje diagram kan du också förklara förändringen, och den texten följer med i rapporten. För rättvisa jämförelser behövs graddagar för månaden. Dem hämtar du under Inställningar när månaden är slut.",
      status: !latest ? [TODO, `Väntar på avläsningen för ${month}`] : hasClimate ? [DONE, `Graddagar finns för ${month}`] : due >= thisMonthISO() ? [TODO, `Graddagar för ${month} kan hämtas från 1 ${monthName(shiftMonth(due, 1))}`] : [TODO, `Graddagar saknas för ${month}`],
    },
    {
      title: "Granska och skicka rapporten",
      tab: "rapport",
      text: "Se rapporten precis som styrelsen får den. Spara den som PDF eller Excel, eller skicka den med e-post. Det går först när månaden är klarmarkerad.",
      status: sent
        ? [DONE, `${month} skickades ${fmtDate(sent.datum)}`]
        : latest
        ? [TODO, `${month} är inte skickad`]
        : [TODO, `Väntar på avläsningen för ${month}`],
    },
  ];
  const next = steps.findIndex((s) => s.status[0] === TODO);

  const links = [
    ["Vilken månad?", "Läs av i slutet av månaden eller de första dagarna i nästa. Avläsningen hör till månaden som tar slut, för siffrorna visar vad som har gått åt sedan förra gången. Läser du av 2 januari väljer du alltså december."],
    ["Förbrukning", "Du skriver bara mätarställningen. Förbrukningen är skillnaden mot förra månaden, så den första månaden blir en startpunkt utan förbrukning."],
    ["Ny förening", "Läs av mätarna vid övertagandet och spara det som en första driftrapport. Be leverantörerna om förbrukningen för minst ett år bakåt och fyll i den som historik under Inställningar, så fungerar jämförelsen från start."],
    ["Mätarbyte", "Ändra numret under Inställningar. Den nya mätaren börjar om, och gamla rapporter behåller sitt nummer."],
    ["Fjärrvärme", "Avkylningen visar hur väl värmen tas till vara: hur många grader fjärrvärmevattnet kyls av i undercentralen innan det går tillbaka. Fler grader är bättre. I tabellerna finns också Q/W, som är samma sak räknat som kubikmeter vatten per MWh. Där är ett lägre tal bättre."],
    ["Analysen", "Följer fasta regler på era egna avläsningar och hämtar inget från nätet. Den säger till när fjärrvärmen är mer än 10 % högre än samma månad i fjol, när avkylningen är tydligt sämre, och när vatten eller el är mer än 20 % högre. Den jämför också med de senaste tolv månaderna, eller så många som finns, och säger till när en månad ligger minst 30 % från snittet av de tidigare och dessutom är högre eller lägre än alla dem. Där räknas avkylningen som sämre när den är minst 8 grader lägre. Orsakerna är vanliga förklaringar att kontrollera, inte ett facit."],
    ["Riktvärden", "I analysen jämförs föreningen också med andra. Värmen: cirka 132 kWh per m² bostads- och lokalyta och år, snittet för flerbostadshus med fjärrvärme i hela landet 2024 (Energimyndigheten). Hus i norr ligger ofta lite högre. Avkylningen: minst 40 °C över året, ett mål hos Luleå Energi. Vattnet: cirka 140 liter per person och dygn (Svenskt Vatten). Det är riktmärken, inte gränser."],
    ["Graddagar", "Finns för en månad först när den är slut. Klarmarkerar du innan dess säger appen till i Analys och Rapport när de går att ta med. Graddagarna räknar bort vädret, så att en kall och en mild vinter går att jämföra. Serien är gemensam för alla föreningar om du inte väljer en egen."],
    ["Uppvärmd yta (Atemp)", `Behövs för kWh/m². ${orgAtemp(state, org) > 0 ? `Ifylld: ${fmtNum(orgAtemp(state, org), 0)} m².` : "Saknas. Fyll i den i N2-appen under Översikt, Redigera förening."}`],
    ["Checklistan", "När du klarmarkerar månaden bockas driftrapporten av i föreningens checklista. Gör du rapporten till utkast igen eller raderar den tas bocken bort igen."],
    ["Låsta rapporter", "Vid klarmarkering låses månadens alla siffror, även jämförelsen med i fjol. Ändrar du graddagar, yta eller varmvatten senare gäller det bara månader som inte är klarmarkerade. Vill du rätta en klarmarkerad månad trycker du på Ändra under Avläsning. När du sparar räknas den om med dagens inställningar."],
    ["Mottagare", mail ? `Rapporten skickas till ${mail}. Adressen ändrar du i N2-appen under Översikt, Redigera förening.` : "E-postadress saknas. Fyll i den i N2-appen under Översikt, Redigera förening."],
  ];

  return (
    <div style={{ maxWidth: 820 }}>
      <div style={S.sectionHead}>
        <h2 style={S.h2}>Så fungerar driftrapporten</h2>
      </div>
      <ol style={S.guideList}>
        {steps.map((s, i) => (
          <li key={s.tab} style={{ ...S.guideStep, ...(i === next ? { borderColor: "#C9A046" } : {}) }}>
            <span style={S.guideNr} aria-hidden="true">{i + 1}</span>
            <div style={{ flex: "1 1 260px", minWidth: 0 }}>
              <div style={S.cardHeading}>{s.title}</div>
              <p style={{ margin: "6px 0 10px", fontSize: 15 }}>{s.text}</p>
              <div style={{ fontSize: 14, fontWeight: 600, color: s.status[0] === DONE ? "#2F6B47" : "#96600A" }}>
                {s.status[0] === DONE ? "✓ " : ""}{s.status[1]}
              </div>
            </div>
            <button type="button" className="fk-btn" style={i === next ? S.addBtn : S.secondaryBtn} onClick={() => goTab(s.tab)}>
              {DRIFT_TABS.find((t) => t.id === s.tab).label}
            </button>
          </li>
        ))}
      </ol>

      <h3 style={{ ...S.cardHeading, margin: "30px 0 6px", fontSize: 26 }}>Så hänger det ihop</h3>
      <dl style={{ margin: 0 }}>
        {links.map(([k, v]) => (
          <div key={k} style={S.guideFact} className="fk-guide-fact">
            <dt style={{ fontWeight: 600 }}>{k}</dt>
            <dd style={{ margin: 0, color: "#5D564B" }}>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
