import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "../lib/supabaseClient";
import { fmtDate } from "../lib/datum.js";
import { S } from "../utseende.js";

/* ------------------------------------------------------------------ */
/*  Föreningsdokument — avtal, ritningar m.m. lagrade i Supabase       */
/*  Storage. Storage är källan till sanning: vi listar filerna live,   */
/*  så inget behöver sparas i den delade app-staten och allt syncar    */
/*  automatiskt mellan mobil och dator. Bucketen "foreningsdokument"   */
/*  måste finnas (skapas i Supabase-dashboarden) och vara privat —     */
/*  filerna öppnas via tidsbegränsade signerade länkar.                */
/* ------------------------------------------------------------------ */
const DOCS_BUCKET = "foreningsdokument";

export async function listaForeningsdokument(orgId) {
  const alla = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await supabase.storage.from(DOCS_BUCKET).list(orgId, { limit: 100, offset });
    if (error) throw error;
    alla.push(...(data || []));
    if ((data || []).length < 100) break;
  }
  return alla.filter((f) => f.name && f.id !== null).map((f) => `${orgId}/${f.name}`);
}

export async function taBortForeningsdokument(orgId) {
  const filer = await listaForeningsdokument(orgId);
  for (let i = 0; i < filer.length; i += 100) {
    const { error } = await supabase.storage.from(DOCS_BUCKET).remove(filer.slice(i, i + 100));
    if (error) throw error;
  }
  // Saknas rätt att ta bort svarar Storage utan fel, så kontrollera att det blev tomt.
  if (filer.length && (await listaForeningsdokument(orgId)).length) throw new Error("Dokument finns kvar");
}
const DOC_ACCEPT = ".pdf,image/png,image/jpeg";
const MAX_DOC_MB = 25;

export function OrgDocuments({ orgId }) {
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmDel, setConfirmDel] = useState(null);
  const inputRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data, error } = await supabase.storage
        .from(DOCS_BUCKET)
        .list(orgId, { limit: 200, sortBy: { column: "created_at", order: "desc" } });
      if (error) throw error;
      // Storage kan returnera en platshållarrad utan id — filtrera bort den.
      setFiles((data || []).filter((f) => f.name && f.id !== null));
    } catch (e) {
      setError(e.message || "Kunde inte hämta dokument");
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    load();
  }, [load]);

  // Filnamn lagras som "{tidsstämpel}__{originalnamn}" för att undvika krockar.
  const displayName = (name) => {
    const i = name.indexOf("__");
    return i >= 0 ? name.slice(i + 2) : name;
  };

  const upload = async (file) => {
    if (!file) return;
    setError("");
    if (file.size > MAX_DOC_MB * 1024 * 1024) {
      setError(`Filen är för stor (max ${MAX_DOC_MB} MB).`);
      return;
    }
    const okType =
      file.type === "application/pdf" || file.type === "image/png" || file.type === "image/jpeg";
    if (!okType) {
      setError("Endast PDF, JPG och PNG stöds.");
      return;
    }
    setBusy(true);
    try {
      const safe = file.name.replace(/[^\w.\-() åäöÅÄÖ]/g, "_");
      const path = `${orgId}/${Date.now()}__${safe}`;
      const { error } = await supabase.storage
        .from(DOCS_BUCKET)
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw error;
      await load();
    } catch (e) {
      setError(e.message || "Uppladdning misslyckades");
    } finally {
      setBusy(false);
    }
  };

  const open = async (name) => {
    setError("");
    try {
      const { data, error } = await supabase.storage
        .from(DOCS_BUCKET)
        .createSignedUrl(`${orgId}/${name}`, 60);
      if (error) throw error;
      window.open(data.signedUrl, "_blank", "noopener");
    } catch (e) {
      setError(e.message || "Kunde inte öppna filen");
    }
  };

  const remove = async (name) => {
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.storage.from(DOCS_BUCKET).remove([`${orgId}/${name}`]);
      if (error) throw error;
      setConfirmDel(null);
      await load();
    } catch (e) {
      setError(e.message || "Kunde inte ta bort filen");
    } finally {
      setBusy(false);
    }
  };

  const fmtSize = (b) => {
    if (b == null) return "";
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${Math.round(b / 1024)} kB`;
    return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  };

  const isPdf = (name, mt) => (mt || "").includes("pdf") || name.toLowerCase().endsWith(".pdf");

  return (
    <div style={S.runBox}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <span style={{ ...S.rowSub, fontWeight: 600, color: "#1C1915" }}>Dokument (avtal m.m.)</span>
        <button
          type="button"
          style={S.secondaryBtnSmall}
          className="fk-btn"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          {busy ? "Laddar…" : "Ladda upp PDF/bild"}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={DOC_ACCEPT}
          style={{ display: "none" }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            upload(f);
          }}
        />
      </div>

      {error && <div style={{ ...S.rowSub, color: "#A62F1E", marginTop: 8 }}>{error}</div>}

      <div style={{ marginTop: 10 }}>
        {loading ? (
          <div style={S.rowSub}>Hämtar dokument…</div>
        ) : files.length === 0 ? (
          <div style={S.rowSub}>
            Inga dokument uppladdade ännu. Lägg t.ex. avtal här så finns de nära till hands ute på fält.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {files.map((f) => (
              <div key={f.name} style={S.docRow}>
                <span style={S.docIcon}>{isPdf(f.name, f.metadata?.mimetype) ? "PDF" : "BILD"}</span>
                <button type="button" style={S.docNameBtn} className="fk-btn" onClick={() => open(f.name)} title="Öppna">
                  {displayName(f.name)}
                </button>
                <span style={S.docMeta}>
                  {f.created_at ? fmtDate(f.created_at.slice(0, 10)) : ""}
                  {f.metadata?.size != null ? ` · ${fmtSize(f.metadata.size)}` : ""}
                </span>
                {confirmDel === f.name ? (
                  <span style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                    <button type="button" style={{ ...S.docDelBtn, color: "#A62F1E", fontWeight: 700 }} onClick={() => remove(f.name)}>
                      Ta bort
                    </button>
                    <button type="button" style={S.docDelBtn} onClick={() => setConfirmDel(null)}>
                      Avbryt
                    </button>
                  </span>
                ) : (
                  <button type="button" style={S.docDelBtn} onClick={() => setConfirmDel(f.name)} aria-label="Ta bort dokument">
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
