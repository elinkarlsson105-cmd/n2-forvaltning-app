import { useState } from "react";
import { fmtDate } from "./datum.js";
import { S } from "./utseende.js";

/* ------------------------------ modal ------------------------------ */

export function Modal({ children, onClose }) {
  return (
    <div style={S.modalBackdrop} onClick={onClose}>
      <div style={S.modalPanel} onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} style={S.modalClose} aria-label="Stäng">×</button>
        {children}
      </div>
    </div>
  );
}

/* ------------------------------ header ------------------------------ */

export const savedText = (saving, lastSavedAt, idle) =>
  saving
    ? "sparar…"
    : lastSavedAt
    ? `sparat ${lastSavedAt.toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit" })}`
    : idle;

export function StatCard({ label, value, tone, onClick }) {
  const toneColor = { warn: "#A62F1E", accent: "#86641F", ok: "#2F6B47", neutral: "#1C1915" }[tone];
  return (
    <button onClick={onClick} style={S.statCard} className="fk-btn">
      <div style={{ ...S.statValue, color: toneColor }}>{value}</div>
      <div style={S.statLabel}>{label}</div>
    </button>
  );
}

export function EmptyNote({ text }) {
  return <div style={S.emptyNote}>{text}</div>;
}

export function StampBadge({ dueDate, overdue, dueSoon }) {
  const color = overdue ? "#A62F1E" : dueSoon ? "#86641F" : "#2F6B47";
  return (
    <div style={{ ...S.stampBadge, borderColor: color, color }}>
      <div style={S.stampBadgeLabel}>{overdue ? "FÖRSENAD" : "NÄSTA"}</div>
      <div style={S.stampBadgeDate}>{fmtDate(dueDate)}</div>
    </div>
  );
}

// Förening i ett formulär. Finns bara en att välja är den given, annars väljer man själv
// så att inget hamnar på fel förening av misstag.
export function useForening(properties) {
  const [vald, setVald] = useState("");
  const id = properties.length === 1 ? properties[0].id : properties.some((p) => p.id === vald) ? vald : "";
  return [id, setVald];
}

export function PropertyPicker({ properties, value, onChange }) {
  if (properties.length <= 1) return null;
  return (
    <label style={S.label}>
      Förening
      <select className="fk-input" style={S.input} value={value} onChange={(e) => onChange(e.target.value)} required>
        <option value="" disabled>Välj förening</option>
        {properties.map((p) => (
          <option key={p.id} value={p.id}>{p.name}</option>
        ))}
      </select>
    </label>
  );
}

/* ------------------------------ ärenden ------------------------------ */

// Klickbar sektionsrubrik med utfällningspil, för listor med hanterade poster
// som är dolda som standard och fälls ut vid behov (samma pil-logik som radvyerna).
export function CollapsibleSectionTitle({ label, count, open, onToggle, marginTop = 24 }) {
  return (
    <button
      type="button"
      className="fk-btn"
      onClick={onToggle}
      style={{
        ...S.panelTitle,
        margin: `${marginTop}px 0 ${open ? 10 : 0}px`,
        display: "flex",
        alignItems: "center",
        gap: 8,
        background: "transparent",
        border: "none",
        padding: 0,
        cursor: "pointer",
        width: "100%",
        textAlign: "left",
      }}
    >
      <span style={{ ...S.issueChevron, transform: open ? "rotate(90deg)" : "none" }}>▸</span>
      {label}
      <span style={{ fontWeight: 500, color: "#756B5B" }}>({count})</span>
    </button>
  );
}

// Med initial fylls formuläret i med en befintlig tidrad som ska ändras.
// Krysset frågar en gång till innan något tas bort.
export function TaBortKnapp({ label, onConfirm }) {
  const [fragar, setFragar] = useState(false);
  if (!fragar) return <button type="button" style={S.miniDelete} onClick={() => setFragar(true)} aria-label={label}>×</button>;
  return (
    <span style={{ display: "flex", gap: 6, flexShrink: 0 }}>
      <button type="button" style={{ ...S.docDelBtn, color: "#A62F1E", fontWeight: 700 }} onClick={onConfirm}>Ta bort</button>
      <button type="button" style={S.docDelBtn} onClick={() => setFragar(false)}>Avbryt</button>
    </span>
  );
}

// Inramat avsnitt i driftrapportformuläret. Rubriken ligger till vänster med
// en färgmarkör, i samma stil som panelerna i föreningskortet.
export function FormSection({ color, title, subtitle, children }) {
  return (
    <div style={S.formSectionBox}>
      <div style={S.formSectionHead}>
        {color && <span style={{ width: 11, height: 11, background: color, display: "inline-block", borderRadius: 3, flexShrink: 0 }} />}
        <h3 style={S.formSectionTitle}>{title}</h3>
      </div>
      {subtitle && <div style={{ ...S.rowSub, margin: 0 }}>{subtitle}</div>}
      {children}
    </div>
  );
}

// Delavsnitt inuti en sektion (t.ex. radiatorkrets inne i undercentralen).
export function FormSubBox({ title, children }) {
  return (
    <div style={S.formSubBox}>
      <div style={S.formSubTitle}>{title}</div>
      {children}
    </div>
  );
}
