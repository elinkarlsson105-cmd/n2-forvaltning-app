import { useState } from "react";
import { supabase } from "./lib/supabaseClient";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { N2_LOGO_BASE64, N2_LOGO_ASPECT } from "./logga.js";
import { fmtDateFull } from "./datum.js";
import {
  sorteraTidrader,
  basisTimRader,
  basisBilRader,
  basisTotal,
} from "./underlag.js";
import { S } from "./utseende.js";

// Med årtal, eftersom underlaget sparas och läses långt senare.
const tidradDatum = (e) => (e.date ? fmtDateFull(e.date) : "Övrig tid");

/* ------------------------------ pdf-generering (faktureringsunderlag) ------------------------------ */

function buildBasisPdf(basis, order, propertyName, propertyAddress, entries) {
  const amount = basisTotal(basis);
  const basisEntries = sorteraTidrader(entries || []);

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const marginX = 48;
  const pageWidth = 595;
  const pageBottom = 842 - 48;
  let y = 56;

  // Logga (full logga, korrekt bildförhållande) + rubrik
  const logoW = 130;
  const logoH = logoW / N2_LOGO_ASPECT;
  doc.addImage(N2_LOGO_BASE64, "PNG", marginX, y - 30, logoW, logoH);

  doc.setTextColor(28, 35, 33);
  doc.setFontSize(17);
  doc.setFont("helvetica", "bold");
  doc.text("Faktureringsunderlag", marginX + logoW + 18, y - 6);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(92, 89, 78);
  doc.text(`Skapat ${fmtDateFull(basis.createdAt)} av ${basis.createdBy}`, marginX + logoW + 18, y + 7);

  y += 44;
  doc.setDrawColor(201, 196, 183);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 24;

  // Långa namn och rubriker bryts på flera rader inom sin kolumn. Ger antalet rader.
  const metaCol = (label, value, x, width) => {
    doc.setFontSize(8.5);
    doc.setTextColor(92, 89, 78);
    doc.text(label.toUpperCase(), x, y);
    doc.setFontSize(11.5);
    doc.setTextColor(28, 35, 33);
    doc.setFont("helvetica", "bold");
    const lines = doc.splitTextToSize(String(value), width);
    doc.text(lines, x, y + 15);
    doc.setFont("helvetica", "normal");
    return lines.length;
  };
  const metaLines = Math.max(
    metaCol("Fastighet", propertyName, marginX, 196),
    metaCol("Ordernummer", `#${order.orderNumber}`, marginX + 210, 106),
    metaCol("Ärende/order", order.title, marginX + 330, pageWidth - marginX * 2 - 330)
  );

  y += 32 + (metaLines - 1) * 11.5 * doc.getLineHeightFactor();
  if (propertyAddress) {
    doc.setFontSize(9.5);
    doc.setTextColor(92, 89, 78);
    const addressLines = doc.splitTextToSize(propertyAddress, pageWidth - marginX * 2);
    doc.text(addressLines, marginX, y);
    y += addressLines.length * 12 + 4;
  }

  if (order.description) {
    const descLines = doc.splitTextToSize(order.description, pageWidth - marginX * 2);
    doc.setFontSize(9.5);
    doc.setTextColor(28, 35, 33);
    doc.text(descLines, marginX, y);
    y += descLines.length * 12 + 8;
  }

  y += 12;

  const rows = [];
  (basis.fixedPrices || []).forEach((f) => {
    const kr = `${Number(f.price || 0).toLocaleString("sv-SE")} kr`;
    rows.push([`${f.text || order.title}, fast pris exkl. moms`, "1 st", kr, kr]);
  });
  if (Number(basis.adjustedHours || 0) > 0 || Number(basis.loggedHours || 0) > 0) {
    basisTimRader(basis).forEach((r) =>
      rows.push([
        `${order.title}${basis.note ? ` — ${basis.note}` : ""}`,
        `${r.hours} h`,
        `${r.rate} kr/h`,
        `${(r.hours * r.rate).toLocaleString("sv-SE")} kr`,
      ])
    );
  }
  basisBilRader(basis).forEach((r) =>
    rows.push(["Bil", `${r.antal} st`, `${r.rate} kr/st`, `${(r.antal * r.rate).toLocaleString("sv-SE")} kr`])
  );
  (basis.purchases || []).forEach((p) => {
    const label = [p.article || "Inköp", p.supplier ? `(${p.supplier})` : "", p.note ? `— ${p.note}` : ""]
      .filter(Boolean)
      .join(" ");
    const priceCol = p.markup
      ? `${p.basePrice.toLocaleString("sv-SE")} kr +${p.markupPct} %`
      : `${p.basePrice.toLocaleString("sv-SE")} kr`;
    rows.push([label, "1 st", priceCol, `${Number(p.amount || 0).toLocaleString("sv-SE")} kr`]);
  });
  if (rows.length === 0) {
    rows.push([order.title, "—", "—", "0 kr"]);
  }

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [["Beskrivning", "Antal", "Pris", "Summa"]],
    body: rows,
    styles: { font: "helvetica", fontSize: 10, textColor: [28, 35, 33], cellPadding: 8 },
    headStyles: { fillColor: [255, 255, 255], textColor: [92, 89, 78], fontStyle: "bold", lineWidth: { bottom: 1 }, lineColor: [28, 35, 33] },
    theme: "plain",
  });

  // Får det inte plats längst ner fortsätter underlaget på nästa sida.
  const plats = (yPos, behov) => {
    if (yPos + behov <= pageBottom) return yPos;
    doc.addPage();
    return 56;
  };
  let afterTableY = plats(doc.lastAutoTable.finalY + 24, 24);
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.text(`Totalt exkl. moms: ${amount.toLocaleString("sv-SE")} kr`, pageWidth - marginX, afterTableY, { align: "right" });
  afterTableY += 16;

  if (basis.loggedHours !== basis.adjustedHours) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(92, 89, 78);
    doc.text(
      `(Loggad tid var ${basis.loggedHours} h, justerad till ${basis.adjustedHours} h.)`,
      marginX,
      afterTableY + 8
    );
    afterTableY += 20;
  }

  if (basisEntries.length > 0) {
    afterTableY = plats(afterTableY, 90);
    const medBil = basisEntries.some((e) => Number(e.bil || 0) > 0);
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(28, 35, 33);
    doc.text("Specificerade tidrader", marginX, afterTableY + 26);

    autoTable(doc, {
      startY: afterTableY + 36,
      margin: { left: marginX, right: marginX },
      head: [["Datum", "Timmar", ...(medBil ? ["Bil"] : []), "Anteckning", "Registrerad av"]],
      body: basisEntries.map((e) => [
        tidradDatum(e),
        `${e.hours} h`,
        ...(medBil ? [Number(e.bil || 0) > 0 ? `${e.bil} st` : "—"] : []),
        e.note || "—",
        e.registeredBy || "—",
      ]),
      styles: { font: "helvetica", fontSize: 9.5, textColor: [28, 35, 33], cellPadding: 6 },
      headStyles: { fillColor: [255, 255, 255], textColor: [92, 89, 78], fontStyle: "bold", lineWidth: { bottom: 1 }, lineColor: [201, 196, 183] },
      theme: "plain",
    });
  }

  return doc;
}

function basisPdfFilename(basis, order) {
  return `faktureringsunderlag-order-${order.orderNumber}-${basis.createdAt}.pdf`;
}

export function PrintableBasis({ basis, order, propertyName, propertyAddress, entries, onClose, notify, mejlad, onSent }) {
  const [sending, setSending] = useState(false);
  const amount = basisTotal(basis);
  const medBil = (entries || []).some((e) => Number(e.bil || 0) > 0);
  const showHoursRow = Number(basis.adjustedHours || 0) > 0 || Number(basis.loggedHours || 0) > 0;

  const downloadPdf = () => {
    const doc = buildBasisPdf(basis, order, propertyName, propertyAddress, entries);
    doc.save(basisPdfFilename(basis, order));
  };

  const sendByEmail = async () => {
    setSending(true);
    try {
      const doc = buildBasisPdf(basis, order, propertyName, propertyAddress, entries);
      const pdfBase64 = doc.output("datauristring").split(",")[1];
      const filename = basisPdfFilename(basis, order);
      const { data, error } = await supabase.functions.invoke("send-invoice-email", {
        body: {
          subject: `Faktureringsunderlag — order #${order.orderNumber} — ${propertyName}`,
          filename,
          pdfBase64,
        },
      });
      if (error || data?.error) {
        throw new Error(error?.message || data?.error || "Okänt fel");
      }
      notify?.("Faktureringsunderlag skickat via e-post");
      onSent?.();
    } catch (err) {
      console.error("Kunde inte skicka e-post:", err);
      notify?.("Kunde inte skicka e-post — kontrollera serverfunktionen och försök igen");
    } finally {
      setSending(false);
    }
  };

  return (
    <div style={{ animation: "fk-rise .25s ease" }}>
      <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }} className="fk-no-print">
        <button onClick={onClose} style={S.linkBtn}>‹ Tillbaka</button>
        <button onClick={downloadPdf} style={S.primaryBtn} className="fk-btn">
          Ladda ner PDF
        </button>
        <button onClick={() => window.print()} style={S.secondaryBtn} className="fk-btn">
          Skriv ut
        </button>
        <button onClick={sendByEmail} style={S.primaryBtnSmall} className="fk-btn" disabled={sending}>
          {sending ? "Skickar…" : "Skicka via e-post"}
        </button>
        {mejlad && <span style={{ ...S.rowSub, alignSelf: "center" }}>{mejlad}</span>}
      </div>

      <div className="fk-print-area" style={S.invoiceDoc}>
        <div style={S.invoiceHeader}>
          <img src="/n2-logo-full.png" alt="N2 Fastighetsservice och Förvaltning AB" style={S.invoiceLogo} />
          <div>
            <div style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontSize: 26, fontWeight: 600 }}>Faktureringsunderlag</div>
            <div style={S.rowSub}>Skapat {fmtDateFull(basis.createdAt)} av {basis.createdBy}</div>
          </div>
        </div>

        <div style={S.invoiceMetaGrid}>
          <div>
            <div style={S.invoiceMetaLabel}>Fastighet</div>
            <div style={S.invoiceMetaValue}>{propertyName}</div>
          </div>
          <div>
            <div style={S.invoiceMetaLabel}>Ordernummer</div>
            <div style={S.invoiceMetaValue}>#{order.orderNumber}</div>
          </div>
          <div>
            <div style={S.invoiceMetaLabel}>Ärende/order</div>
            <div style={S.invoiceMetaValue}>{order.title}</div>
          </div>
        </div>

        {propertyAddress && <div style={{ ...S.rowSub, marginTop: -10, marginBottom: 14 }}>{propertyAddress}</div>}
        {order.description && <div style={{ ...S.rowSub, marginBottom: 18 }}>{order.description}</div>}

        <table style={S.invoiceTable}>
          <thead>
            <tr>
              <th style={S.invoiceTh}>Beskrivning</th>
              <th style={S.invoiceTh}>Antal</th>
              <th style={S.invoiceTh}>Pris</th>
              <th style={S.invoiceTh}>Summa</th>
            </tr>
          </thead>
          <tbody>
            {(basis.fixedPrices || []).map((f) => (
              <tr key={f.id}>
                <td style={S.invoiceTd}>{f.text || order.title}, fast pris exkl. moms</td>
                <td style={S.invoiceTd}>1 st</td>
                <td style={S.invoiceTd}>{Number(f.price || 0).toLocaleString("sv-SE")} kr</td>
                <td style={S.invoiceTd}>{Number(f.price || 0).toLocaleString("sv-SE")} kr</td>
              </tr>
            ))}
            {showHoursRow && basisTimRader(basis).map((r) => (
              <tr key={`tim-${r.rate}`}>
                <td style={S.invoiceTd}>{order.title}{basis.note ? ` — ${basis.note}` : ""}</td>
                <td style={S.invoiceTd}>{r.hours} h</td>
                <td style={S.invoiceTd}>{r.rate} kr/h</td>
                <td style={S.invoiceTd}>{(r.hours * r.rate).toLocaleString("sv-SE")} kr</td>
              </tr>
            ))}
            {basisBilRader(basis).map((r) => (
              <tr key={`bil-${r.rate}`}>
                <td style={S.invoiceTd}>Bil</td>
                <td style={S.invoiceTd}>{r.antal} st</td>
                <td style={S.invoiceTd}>{r.rate} kr/st</td>
                <td style={S.invoiceTd}>{(r.antal * r.rate).toLocaleString("sv-SE")} kr</td>
              </tr>
            ))}
            {(basis.purchases || []).map((p) => (
              <tr key={p.id}>
                <td style={S.invoiceTd}>
                  {p.article || "Inköp"}
                  {p.supplier ? ` · ${p.supplier}` : ""}
                  {p.note ? ` — ${p.note}` : ""}
                </td>
                <td style={S.invoiceTd}>1 st</td>
                <td style={S.invoiceTd}>
                  {p.basePrice.toLocaleString("sv-SE")} kr
                  {p.markup ? ` + ${p.markupPct} %` : " (utan påslag)"}
                </td>
                <td style={S.invoiceTd}>{Number(p.amount || 0).toLocaleString("sv-SE")} kr</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div style={S.invoiceTotal}>Totalt exkl. moms: {amount.toLocaleString("sv-SE")} kr</div>

        {basis.loggedHours !== basis.adjustedHours && (
          <div style={{ ...S.rowSub, marginTop: 10 }}>
            (Loggad tid var {basis.loggedHours} h, justerad till {basis.adjustedHours} h.)
          </div>
        )}

        {(entries || []).length > 0 && (
          <>
            <div style={{ ...S.invoiceMetaLabel, marginTop: 26, marginBottom: 10 }}>Specificerade tidrader</div>
            <table style={S.invoiceTable}>
              <thead>
                <tr>
                  <th style={S.invoiceTh}>Datum</th>
                  <th style={S.invoiceTh}>Timmar</th>
                  {medBil && <th style={S.invoiceTh}>Bil</th>}
                  <th style={S.invoiceTh}>Anteckning</th>
                  <th style={S.invoiceTh}>Registrerad av</th>
                </tr>
              </thead>
              <tbody>
                {sorteraTidrader(entries)
                  .map((e) => (
                    <tr key={e.id}>
                      <td style={S.invoiceTd}>{tidradDatum(e)}</td>
                      <td style={S.invoiceTd}>{e.hours} h</td>
                      {medBil && <td style={S.invoiceTd}>{Number(e.bil || 0) > 0 ? `${e.bil} st` : "—"}</td>}
                      <td style={S.invoiceTd}>{e.note || "—"}</td>
                      <td style={S.invoiceTd}>{e.registeredBy || "—"}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  );
}
