import { S } from "../utseende.js";
import { savedText } from "./gemensamt.jsx";

export function Header({ properties, organizations, propertyId, setPropertyId, onAddNew, userEmail, onLogout, saving, lastSavedAt }) {
  const savedLabel = savedText(saving, lastSavedAt, "föreningsjournal");
  return (
    <header style={S.header}>
      <div style={S.headerLeft}>
        <img src="/n2-logo-full-white.png" alt="N2 Fastighetsservice och Förvaltning AB" style={S.headerLogo} />
        <div style={S.subtitle}>{savedLabel}</div>
      </div>
      <div style={S.headerRight}>
        {properties.length > 0 && (
          <select
            className="fk-input"
            value={propertyId}
            onChange={(e) => setPropertyId(e.target.value)}
            style={S.selectHeader}
          >
            <option value="all">Alla föreningar</option>
            {(organizations || []).map((org) => (
              <option key={org.id} value={`org:${org.id}`}>
                {org.name}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          onClick={onAddNew}
          style={S.addPropertyBtn}
          className="fk-btn"
          title="Lägg till ny bostadsrättsförening"
        >
          + Förening
        </button>

        <div style={S.userBadge} title={userEmail}>
          {userEmail}
        </div>
        <button type="button" onClick={onLogout} style={S.logoutBtn} className="fk-btn">
          Logga ut
        </button>
      </div>
    </header>
  );
}
