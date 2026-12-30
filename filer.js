import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { N2_LOGO_BASE64, N2_LOGO_ASPECT } from "../lib/logga.js";
import { addPdfFonts } from "../lib/pdfTypsnitt.js";
import { todayISO, fmtDate, fmtDateFull, monthLabel, monthShort } from "../lib/datum.js";
import { fmtNum } from "../lib/hjalp.js";
import { meterConsumption, metersTotalConsumption } from "../lib/matare.js";
import { dhEffective, dhKpis } from "../lib/energi.js";
import { chartAxis, CHART_NOW, CHART_BEFORE, driftSvar } from "./analys.js";

/* ------------------------------ driftrapport: pdf & excel ------------------------------ */

export function buildDriftrapportPdf(reports, org, allReports, state, findings) {
  const propertyName = org?.name || "";
  const sorted = reports.slice().sort((a, b) => (a.month < b.month ? -1 : 1));
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  addPdfFonts(doc);
  const marginX = 48;
  const pageWidth = 595;
  const pageBottom = 800;
  let y = 56;

  const GREEN = [43, 110, 94];
  const GOLD = [196, 154, 42];
  const RED = [166, 47, 30];
  const INK = [28, 25, 21];
  const MUTED = [93, 86, 75];
  const LINE = [221, 210, 189];

  const ensureSpace = (needed) => {
    if (y + needed > pageBottom) {
      doc.addPage();
      y = 50;
    }
  };

  /* ---------- sidhuvud ---------- */
  const logoW = 110;
  const logoH = logoW / N2_LOGO_ASPECT;
  doc.addImage(N2_LOGO_BASE64, "PNG", marginX, y - 26, logoW, logoH);
  doc.setTextColor(...INK);
  doc.setFont("Cormorant", "bold");
  doc.setFontSize(28);
  const nameLines = doc.splitTextToSize(propertyName, pageWidth - marginX * 2 - logoW - 24);
  doc.text(nameLines, marginX + logoW + 24, y);
  y += (nameLines.length - 1) * 30;
  doc.setFont("Inter", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...MUTED);
  const latestMonth = sorted.length ? monthLabel(sorted[sorted.length - 1].month) : "";
  doc.text(["Driftrapport", latestMonth, `skapad ${fmtDateFull(todayISO())}`].filter(Boolean).join("  ·  "), marginX + logoW + 24, y + 16);
  y += 44;
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(1);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 30;

  // Rapporter som har fjärrvärmedata (för fjärrvärmetabellen längre ner).
  const dhRows = sorted.filter((r) => dhEffective(allReports, r) != null);

  const sectionTitle = (text) => {
    ensureSpace(46);
    if (y > 130) y += 12;
    doc.setFont("Cormorant", "italic");
    doc.setFontSize(20);
    doc.setTextColor(...INK);
    doc.text(text, marginX, y);
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(1.4);
    doc.line(marginX, y + 8, marginX + 32, y + 8);
    doc.setLineWidth(0.5);
    y += 28;
  };

  // Statusrad i stil med rapportmallen: färgad punkt + rubrik + rader.
  const statusRow = (color, title, lines) => {
    ensureSpace(18 + lines.length * 12 + 8);
    doc.setFillColor(...color);
    doc.circle(marginX + 4, y - 3, 4, "F");
    doc.setFont("Inter", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(...INK);
    doc.text(title, marginX + 16, y);
    y += 13;
    doc.setFont("Inter", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...MUTED);
    lines.forEach((t) => {
      const wrapped = doc.splitTextToSize(t, pageWidth - marginX * 2 - 16);
      doc.text(wrapped, marginX + 16, y);
      y += wrapped.length * 11;
    });
    y += 9;
  };

  const textBlock = (title, text) => {
    if (!text) return;
    ensureSpace(34);
    doc.setFont("Inter", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(...INK);
    doc.text(title, marginX, y);
    y += 13;
    doc.setFont("Inter", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...MUTED);
    const wrapped = doc.splitTextToSize(text, pageWidth - marginX * 2);
    ensureSpace(wrapped.length * 11 + 8);
    doc.text(wrapped, marginX, y);
    y += wrapped.length * 11 + 10;
  };

  // Rubrik per medium (fjärrvärme/vatten/el) med färgmarkör, så att de inte
  // blandas ihop i rapporten.
  const mediumHeader = (color, title, subtitle) => {
    ensureSpace(70);
    if (y > 60) y += 16; // luft till det som står ovanför
    doc.setFillColor(...color);
    doc.rect(marginX, y - 8, 8, 8, "F");
    doc.setFont("Cormorant", "italic");
    doc.setFontSize(20);
    doc.setTextColor(...INK);
    doc.text(title, marginX + 16, y);
    doc.setFont("Inter", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    doc.text(subtitle, marginX + 16, y + 14);
    y += 28;
  };

  // Svaret i klartext och de senaste 12 månaderna mot året innan.
  const drawSvar = (item) => {
    drawSvarChart(item);
    if (!item.kommentar) return;
    doc.setFont("Inter", "normal");
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(item.kommentar.text, pageWidth - marginX * 2 - 12);
    ensureSpace(lines.length * 12 + 20);
    doc.setFont("Inter", "bold");
    doc.setTextColor(...INK);
    doc.text("Kommentar", marginX + 12, y);
    doc.setFont("Inter", "normal");
    doc.text(lines, marginX + 12, y + 13);
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(1.4);
    doc.line(marginX, y - 8, marginX, y + 4 + lines.length * 12);
    doc.setLineWidth(0.5);
    y += lines.length * 12 + 26;
  };
  const drawSvarChart = (item) => {
    const drawable = item.points.filter((p) => p.now != null).length > 1;
    if (y + (drawable ? 237 : 87) > pageBottom) {
      doc.addPage();
      y = 56;
    }
    y += 10;
    doc.setFont("Inter", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...(item.flag ? RED : INK));
    doc.text(item.verdict, marginX, y);
    doc.setFont("Inter", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    const info = doc.splitTextToSize([item.detail, item.trend].filter(Boolean).join("\n"), pageWidth - marginX * 2);
    doc.text(info, marginX, y + 14);
    y += 20 + info.length * 12;
    if (!drawable) return;

    const key = (x, color, text) => {
      doc.setDrawColor(color);
      doc.setLineWidth(1.8);
      doc.line(x, y - 3, x + 14, y - 3);
      doc.setFontSize(8);
      doc.text(text, x + 19, y);
      return x + 19 + doc.getTextWidth(text) + 16;
    };
    const next = key(marginX + 34, CHART_NOW, "Senaste 12 månaderna");
    if (item.points.some((p) => p.before != null)) key(next, CHART_BEFORE, "Året innan");

    const left = marginX + 34, width = pageWidth - marginX - left, top = y + 14, height = 100;
    const axis = chartAxis(item.points);
    const xFor = (i) => left + 14 + (i / (item.points.length - 1)) * (width - 28);
    const yFor = (v) => top + (1 - (v - axis.min) / (axis.max - axis.min)) * height;
    doc.setFontSize(7.5);
    doc.text(item.unit, left - 6, y, { align: "right" });
    axis.ticks.forEach((v) => {
      doc.setDrawColor(...LINE);
      doc.setLineWidth(v === 0 ? 0.9 : 0.4);
      doc.line(left, yFor(v), left + width, yFor(v));
      doc.text(fmtNum(v, axis.step < 1 ? 1 : 0), left - 6, yFor(v) + 2.5, { align: "right" });
    });
    item.points.forEach((p, i) => doc.text(monthShort(p.ym), xFor(i), top + height + 13, { align: "center" }));
    [["before", CHART_BEFORE, 1.3], ["now", CHART_NOW, 1.8]].forEach(([k, color, w]) => {
      doc.setDrawColor(color);
      doc.setFillColor(color);
      doc.setLineWidth(w);
      let prev = null;
      item.points.forEach((p, i) => {
        if (p[k] == null) { prev = null; return; }
        const at = [xFor(i), yFor(p[k])];
        if (prev) doc.line(...prev, ...at);
        prev = at;
      });
      const last = item.points[item.points.length - 1];
      if (last[k] != null) doc.circle(xFor(item.points.length - 1), yFor(last[k]), 2.4, "F");
    });
    doc.setLineWidth(0.5);
    y = top + height + 32;
  };
  const svar = sorted.length ? driftSvar(state, allReports, org, sorted[sorted.length - 1]) : [];
  const drawSvarFor = (id) => svar.filter((item) => item.id === id).forEach(drawSvar);

  /* ---------- månadens analys (valfri) ---------- */
  if (findings) {
    const texts = [...findings.warnings, ...findings.causes];
    sectionTitle(`Analys ${monthLabel(sorted[sorted.length - 1].month)}`);
    statusRow(
      findings.warnings.length ? RED : GREEN,
      findings.warnings.length ? "Att följa upp" : "Inget avvikande",
      texts.length ? texts : ["Inga avvikelser har hittats för månaden."]
    );
    if (findings.kommentar) {
      const { text, av, datum } = findings.kommentar;
      textBlock("Kommentar", `${text}\n${av}, ${fmtDateFull(datum)}`);
    }
    y += 8;
  }

  /* ---------- underlag: fjärrvärme per månad (råa värden, ingen analys) ---------- */
  if (dhRows.length > 0) {
    mediumHeader(GREEN, "Fjärrvärme", "Förbrukning per månad, beräknad från undercentralens mätarställning");
    drawSvarFor("heat");
    drawSvarFor("cooling");

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [[
        "Månad",
        "MWh",
        "m³",
        "Q/W",
      ]],
      body: dhRows.map((r) => {
        const k = dhKpis(state, allReports, org, r);
        return [
          monthLabel(r.month),
          fmtNum(k.mwh),
          k.m3 != null ? fmtNum(k.m3, 0) : "—",
          k.qw != null ? fmtNum(k.qw) : "—",
        ];
      }),
      styles: { font: "Inter", fontSize: 8, textColor: INK, cellPadding: 5 },
      headStyles: { fillColor: [255, 255, 255], textColor: MUTED, fontStyle: "bold", fontSize: 7.5, lineWidth: { bottom: 1 }, lineColor: LINE },
      theme: "plain",
    });
    y = doc.lastAutoTable.finalY + 12;

    doc.setFontSize(8);
    doc.setFont("Inter", "normal");
    doc.setTextColor(...MUTED);
    doc.text(
      "Q/W är flödet (m³) per levererad MWh. Lägre värde betyder att värmen tas till vara bättre.",
      marginX,
      y,
      { maxWidth: pageWidth - marginX * 2 }
    );
    y += 26;
  }

  /* ---------- underlag: undercentralens driftvärden (den handskrivna blanketten) ---------- */
  const ucRows = sorted.filter(
    (r) =>
      r.dhFramledn != null ||
      r.dhReturledn != null ||
      r.dhUtetemp != null ||
      r.radFramledn != null ||
      r.radReturledn != null ||
      r.tappvattenTemp != null ||
      r.expansionTryck ||
      r.dhMeterMwh != null ||
      r.dhMeterM3 != null
  );
  if (ucRows.length > 0) {
    if (y + 140 > pageBottom) {
      doc.addPage();
      y = 56;
    }
    const num = (key, digits) => (r) => (r[key] != null ? fmtNum(r[key], digits) : "—");
    // Kolumner där inget är ifyllt tas inte med.
    const ucCols = [
      ["Månad", (r) => monthLabel(r.month)],
      ["Mätarnr", (r) => r.dhMeterNr || "—"],
      ["Mätarst.\nMWh", num("dhMeterMwh", 3)],
      ["Flöde\nm³", num("dhMeterM3", 2)],
      ["Framl.\n°C", num("dhFramledn")],
      ["Retur\n°C", num("dhReturledn")],
      ["Ute-\ntemp °C", num("dhUtetemp")],
      ["Radiator\nframl. °C", num("radFramledn")],
      ["Radiator\nretur °C", num("radReturledn")],
      ["Tapp-\nvatten °C", num("tappvattenTemp")],
      ["Expansions-\nkärl tryck", (r) => r.expansionTryck || "—"],
    ].filter(([, value]) => ucRows.some((r) => value(r) !== "—"));
    mediumHeader(GREEN, "Undercentral", "Avläst på plats varje månad");

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [ucCols.map(([label]) => label)],
      body: ucRows.map((r) => ucCols.map(([, value]) => value(r))),
      styles: { font: "Inter", fontSize: 7.5, textColor: INK, cellPadding: 4 },
      headStyles: { fillColor: [255, 255, 255], textColor: MUTED, fontStyle: "bold", fontSize: 6.8, lineWidth: { bottom: 1 }, lineColor: LINE },
      theme: "plain",
    });
    y = doc.lastAutoTable.finalY + 10;

    const paafylltRows = ucRows.filter((r) => r.paafyllt);
    if (paafylltRows.length > 0) {
      doc.setFontSize(8);
      doc.setFont("Inter", "bold");
      doc.setTextColor(...INK);
      doc.text("Anmärkningar / påfyllt", marginX, y);
      y += 12;
      doc.setFont("Inter", "normal");
      doc.setTextColor(...MUTED);
      paafylltRows.forEach((r) => {
        ensureSpace(12);
        doc.text(`${monthLabel(r.month)}: ${r.paafyllt}`, marginX, y);
        y += 12;
      });
      y += 8;
    } else {
      y += 4;
    }
  }

  /* ---------- underlag per medium: vatten, el, värme — egna sektioner ---------- */

  // En komplett sektion per medium: rubrik med färgmarkör, tabell med
  // mätarställning + förbrukning, och förbrukningsdiagram — så att vatten,
  // el och värme aldrig blandas ihop i rapporten.
  const BLUE = [43, 110, 148];
  const mediumBlock = (color, title, subtitle, kind, unit) => {
    const rowsWithData = sorted.filter((r) => Array.isArray(r[kind]) && r[kind].some((m) => m.value != null));
    if (rowsWithData.length === 0) return;
    if (y + 297 > pageBottom) {
      doc.addPage();
      y = 56;
    }
    mediumHeader(color, title, subtitle);
    drawSvarFor(kind === "waterMeters" ? "water" : "el");
    const several = rowsWithData.some((r) => r[kind].length > 1);
    const rows = rowsWithData.flatMap((r) =>
      r[kind].map((m, i) => {
        const used = meterConsumption(allReports, r, kind, m, i);
        return [
          i === 0 ? monthLabel(r.month) : "",
          [m.namn, m.nr].filter(Boolean).join(", ") || (several ? `Mätare ${i + 1}` : "—"),
          m.value != null ? fmtNum(m.value, 2) : "—",
          used != null ? fmtNum(used, 2) : "—",
        ];
      })
    );
    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [["Månad", "Mätare", `Mätarställning ${unit}`, `Förbrukning ${unit}`]],
      body: rows,
      styles: { font: "Inter", fontSize: 8, textColor: INK, cellPadding: 4 },
      headStyles: { fillColor: [255, 255, 255], textColor: MUTED, fontStyle: "bold", fontSize: 7.5, lineWidth: { bottom: 1 }, lineColor: LINE },
      theme: "plain",
    });
    y = doc.lastAutoTable.finalY + 14;
  };

  mediumBlock(BLUE, "Vatten", "Avläst mätarställning och beräknad förbrukning", "waterMeters", "m³");
  mediumBlock(GOLD, "El", "Avläst mätarställning och beräknad förbrukning", "elMeters", "kWh");

  /* ---------- kommentarer & registreringar ---------- */
  const rowsWithNotes = sorted.filter((r) => r.note || r.utfort || r.atgard);
  if (rowsWithNotes.length > 0) {
    if (y + 100 > pageBottom) {
      doc.addPage();
      y = 56;
    }
    sectionTitle("Utfört och kommentarer");
    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [["Månad", "Registrerad av", "Utfört / åtgärd / kommentar"]],
      body: rowsWithNotes.map((r) => [
        monthLabel(r.month),
        `${r.recordedBy || "—"}${r.recordedAt ? ` (${fmtDate(r.recordedAt)})` : ""}`,
        [
          r.utfort && `Utfört: ${r.utfort}`,
          r.atgard && `Rekommenderad åtgärd: ${r.atgard}`,
          r.note,
        ].filter(Boolean).join("\n"),
      ]),
      styles: { font: "Inter", fontSize: 8, textColor: INK, cellPadding: 5 },
      headStyles: { fillColor: [255, 255, 255], textColor: MUTED, fontStyle: "bold", fontSize: 7.5, lineWidth: { bottom: 1 }, lineColor: LINE },
      columnStyles: { 0: { cellWidth: 80 }, 1: { cellWidth: 110 }, 2: { cellWidth: "auto" } },
      theme: "plain",
    });
    y = doc.lastAutoTable.finalY + 20;
  }

  const pages = doc.getNumberOfPages();
  for (let n = 1; n <= pages; n++) {
    doc.setPage(n);
    doc.setFont("Inter", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(propertyName, marginX, 822);
    doc.text(`Sida ${n} av ${pages}`, pageWidth - marginX, 822, { align: "right" });
  }

  return doc;
}

export function buildDriftrapportExcel(reports, org, allReports, state, filename) {
  const sorted = reports.slice().sort((a, b) => (a.month < b.month ? -1 : 1));
  const rows = sorted.map((r) => {
    return {
    Månad: monthLabel(r.month),
    "Vattenmätare nr": (r.waterMeters || []).map((m) => m.nr).filter(Boolean).join(" / "),
    "Vatten mätarställning (m³)": (r.waterMeters || []).map((m) => m.value).filter((v) => v != null).join(" / "),
    "Vatten förbrukning (m³)": metersTotalConsumption(allReports, r, "waterMeters") ?? "",
    "Elmätare nr": (r.elMeters || []).map((m) => m.nr).filter(Boolean).join(" / "),
    "El mätarställning (kWh)": (r.elMeters || []).map((m) => m.value).filter((v) => v != null).join(" / "),
    "El förbrukning (kWh)": metersTotalConsumption(allReports, r, "elMeters") ?? "",
    "Fjärrvärme energi (MWh)": r.dhMwh ?? "",
    "Fjärrvärme flöde (m³)": r.dhM3 ?? "",
    "Fjärrvärme förbrukning (MWh)": (() => {
      const eff = dhEffective(allReports, r);
      return eff ? Math.round(eff.mwh * 1000) / 1000 : "";
    })(),
    "Fjärrvärme förbrukning (m³)": (() => {
      const eff = dhEffective(allReports, r);
      return eff && eff.m3 != null ? Math.round(eff.m3 * 100) / 100 : "";
    })(),
    "Undercentral mätarnr": r.dhMeterNr || "",
    "Undercentral mätarställning (MWh)": r.dhMeterMwh ?? "",
    "Undercentral flöde, mätarställning (m³)": r.dhMeterM3 ?? "",
    "Kl. (avläsningstid)": r.dhKl || "",
    "Framledn.temp C°": r.dhFramledn ?? "",
    "Returledn.temp C°": r.dhReturledn ?? "",
    "Utetemp C°": r.dhUtetemp ?? "",
    "Radiatorkrets framledn.temp C°": r.radFramledn ?? "",
    "Radiatorkrets returledn.temp C°": r.radReturledn ?? "",
    "Tappvattenkrets temp C°": r.tappvattenTemp ?? "",
    "Expansionskärl tryck": r.expansionTryck || "",
    "Anmärkningar / påfyllt": r.paafyllt || "",
    "Utfört under månaden": r.utfort || "",
    "Rekommenderad åtgärd": r.atgard || "",
    Kommentar: r.note || "",
    "Registrerad av": r.recordedBy || "",
  };
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet["!cols"] = [
    { wch: 16 }, { wch: 14 }, { wch: 18 }, { wch: 16 },
    { wch: 12 }, { wch: 16 }, { wch: 14 },
    { wch: 14 }, { wch: 18 }, { wch: 16 },
    { wch: 18 }, { wch: 16 }, { wch: 24 }, { wch: 24 },
    { wch: 16 }, { wch: 20 }, { wch: 18 }, { wch: 12 },
    { wch: 14 }, { wch: 14 }, { wch: 12 },
    { wch: 20 }, { wch: 20 }, { wch: 16 }, { wch: 16 },
    { wch: 30 },
    { wch: 30 }, { wch: 30 }, { wch: 30 }, { wch: 18 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Driftrapport");
  XLSX.writeFile(workbook, filename);
}
