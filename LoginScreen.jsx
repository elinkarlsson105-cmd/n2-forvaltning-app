import { useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { FONT_IMPORT, S } from "../utseende.js";

export function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) {
      setError(
        signInError.message === "Invalid login credentials"
          ? "Fel e-postadress eller lösenord."
          : signInError.message
      );
    }
    setLoading(false);
  };

  return (
    <div style={S.loginScreen}>
      <style>{FONT_IMPORT}</style>
      <form onSubmit={submit} style={S.loginPanel}>
        <div style={{ textAlign: "center", marginBottom: 26 }}>
          <img src="/n2-logo-full.png" alt="N2 Fastighetsservice och Förvaltning AB" style={S.loginLogo} />
        </div>
        <label style={S.label}>
          E-post
          <input
            className="fk-input"
            style={S.input}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            required
          />
        </label>
        <label style={{ ...S.label, marginTop: 10 }}>
          Lösenord
          <input
            className="fk-input"
            style={S.input}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {error && <div style={{ color: "#A62F1E", fontSize: 13, marginTop: 12 }}>{error}</div>}
        <button type="submit" style={{ ...S.loginBtn, marginTop: 18, width: "100%" }} className="fk-btn" disabled={loading}>
          {loading ? "Loggar in…" : "Logga in"}
        </button>
        <div style={{ ...S.rowSub, marginTop: 14, textAlign: "center" }}>
          Inget konto? Kontakta den som administrerar appen.
        </div>
      </form>
    </div>
  );
}
