import { useState, useEffect, useMemo, useRef } from "react";
import { supabase } from "./lib/supabaseClient";
import { todayISO, fmtDate, monthLabel } from "./datum.js";
import { uid } from "./hjalp.js";
import { withHistory } from "./energi.js";
import { S } from "./utseende.js";
import { EmptyNote } from "./gemensamt.jsx";
import { orgReports, rapportMottagare } from "./rapporter.js";
import { MonthSelect } from "./DriftGuide.jsx";
import { monthFindings } from "./analys.js";
import { LockNote } from "./DriftAnalysVy.jsx";
import { buildDriftrapportPdf, buildDriftrapportExcel } from "./filer.js";

// PDF.js ritar sidorna på iPhone och iPad, där en inbäddad PDF bara visar första
// sidan. Saknas filerna används webbläsarens egen PDF-visning i stället.
const PDFJS = import.meta.glob("./pdf*.min.mjs", { query: "?url", import: "default", eager: true });

function PdfPreview({ data }) {
  const box = useRef(null);
  const [fallback, setFallback] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false, objectUrl = null, task = null;
    setLoading(true);
    (async () => {
      try {
        const lib = PDFJS["./pdf.min.mjs"], worker = PDFJS["./pdf.worker.min.mjs"];
        if (!lib || !worker) throw new Error("PDF.js saknas");
        const pdfjs = await import(/* @vite-ignore */ lib);
        pdfjs.GlobalWorkerOptions.workerSrc = worker;
        task = pdfjs.getDocument({ data: data.slice(0) });
        const pdf = await task.promise;
        const pages = [];
        for (let n = 1; n <= pdf.numPages && !cancelled; n++) {
          const page = await pdf.getPage(n);
          const viewport = page.getViewport({ scale: 2 });
          const canvas = document.createElement("canvas");
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          canvas.setAttribute("role", "img");
          canvas.setAttribute("aria-label", `Sida ${n} av ${pdf.numPages}`);
          Object.assign(canvas.style, { display: "block", width: "100%", background: "#fff", border: "1px solid #DDD2BD", marginBottom: "14px" });
          await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
          pages.push(canvas);
        }
        if (cancelled) return;
        setFallback(null);
        box.current.replaceChildren(...pages);
      } catch (e) {
        if (cancelled) return;
        console.error("Förhandsgranskning:", e);
        objectUrl = URL.createObjectURL(new Blob([data], { type: "application/pdf" }));
        setFallback(objectUrl);
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
      task?.destroy();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [data]);

  return (
    <div style={{ maxWidth: 820 }}>
      {loading && <div style={S.rowSub}>Hämtar förhandsgranskningen…</div>}
      <div ref={box} hidden={!!fallback} />
      {fallback && <iframe title="Förhandsgranskning av rapporten" src={fallback} style={{ width: "100%", height: "80vh", border: "1px solid #DDD2BD", background: "#fff" }} />}
    </div>
  );
}

export function DriftRapportVy({ state, setState, org, scopedProps, actor, notify, goTab }) {
  const reports = orgReports(state, org);
  const [picked, setPicked] = useState(null);
  const [withAnalysis, setWithAnalysis] = useState(false);
  const [sending, setSending] = useState(false);
  const report = reports.find((r) => r.month === picked) || reports[0] || null;
  const month = report?.month;
  const mottagare = rapportMottagare(org, scopedProps);

  // Rapporten visar läget till och med den valda månaden.
  const upTo = withHistory(state).filter((r) => r.month <= month);
  const included = upTo.filter((r) => r.orgId === org.id && !r.historik);
  const build = () =>
    buildDriftrapportPdf(included, org, upTo, state, withAnalysis ? monthFindings(state, upTo, org, report) : null);
  const pdf = useMemo(() => (report ? build().output("arraybuffer") : null), [state, org, month, withAnalysis]);

  if (!report) {
    return (
      <div>
        <div style={S.sectionHead}><h2 style={S.h2}>Rapport</h2></div>
        <EmptyNote text="Rapporten kan förhandsgranskas när det finns en avläsning." />
        <button type="button" className="fk-btn" style={S.secondaryBtn} onClick={() => goTab("avlasning")}>Till Avläsning</button>
      </div>
    );
  }

  const file = `driftrapport-${org.name.replace(/\s+/g, "-").toLowerCase()}-${month}`;
  const log = (state.rapportlogg || []).filter((l) => l.orgId === org.id).sort((a, b) => (a.datum < b.datum ? 1 : -1));

  const send = async () => {
    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-invoice-email", {
        body: {
          to: mottagare,
          subject: `Driftrapport — ${org.name}`,
          filename: `${file}.pdf`,
          pdfBase64: build().output("datauristring").split(",")[1],
        },
      });
      if (error || data?.error) throw new Error(error?.message || data?.error || "Okänt fel");
      setState((cur) => ({
        ...cur,
        rapportlogg: [
          ...(cur.rapportlogg || []),
          { id: uid(), orgId: org.id, mottagare, typ: "Driftrapport (PDF via e-post)", period: monthLabel(month), datum: todayISO(), av: actor || "Okänd" },
        ],
      }));
      notify(`Rapporten är skickad till ${mottagare}`);
    } catch (err) {
      console.error("Kunde inte skicka driftrapport:", err);
      notify("Kunde inte skicka e-post — kontrollera serverfunktionen och försök igen");
    } finally {
      setSending(false);
    }
  };

  return (
    <div>
      <div style={S.sectionHead}>
        <h2 style={S.h2}>Rapport</h2>
        <MonthSelect reports={reports} month={month} onChange={setPicked} />
      </div>

      <LockNote report={report} state={state} setState={setState} org={org} actor={actor} notify={notify} />
      <div style={S.panel}>
        {report.klar ? (
          <p style={{ margin: "0 0 14px" }}>
            {mottagare ? <>Skickas till <strong>{mottagare}</strong>.</> : "E-postadress saknas. Fyll i den i N2-appen under Översikt, Redigera förening."}
          </p>
        ) : (
          <p style={{ margin: "0 0 14px", color: "#96600A", fontWeight: 600 }}>
            Utkast. Klarmarkera {monthLabel(month)} under Avläsning innan rapporten sparas eller skickas.
          </p>
        )}
        <label style={{ ...S.checkRow, minHeight: 40, marginBottom: 10 }}>
          <input type="checkbox" style={S.checkbox} checked={withAnalysis} onChange={(e) => setWithAnalysis(e.target.checked)} />
          Ta med analysen{report.analysKommentar ? " och din kommentar" : ""} för {monthLabel(month)} i PDF:en
        </label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {!report.klar ? (
            <button type="button" className="fk-btn" style={S.addBtn} onClick={() => goTab("avlasning")}>Till Avläsning</button>
          ) : (
            <>
              <button type="button" className="fk-btn" style={S.secondaryBtn} onClick={() => build().save(`${file}.pdf`)}>Ladda ner PDF</button>
              <button type="button" className="fk-btn" style={S.secondaryBtn} onClick={() => buildDriftrapportExcel(included, org, upTo, state, `${file}.xlsx`)}>Ladda ner Excel</button>
              <button type="button" className="fk-btn" style={{ ...S.addBtn, opacity: mottagare && !sending ? 1 : 0.5 }} disabled={!mottagare || sending} onClick={send}>
                {sending ? "Skickar…" : "Skicka via e-post"}
              </button>
            </>
          )}
        </div>
      </div>

      <h3 style={{ ...S.cardHeading, margin: "24px 0 10px" }}>Förhandsgranskning</h3>
      <PdfPreview data={pdf} />

      {log.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <h3 style={{ ...S.cardHeading, margin: "0 0 6px" }}>Skickade rapporter</h3>
          {log.map((l) => (
            <div key={l.id} style={{ padding: "8px 0", borderTop: "1px solid #DDD2BD", fontSize: 14 }}>
              {fmtDate(l.datum)}{l.period ? ` · ${l.period}` : ""}{l.mottagare ? ` · ${l.mottagare}` : ""}{l.av ? ` · av ${l.av}` : ""}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
