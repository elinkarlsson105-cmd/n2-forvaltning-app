import { useState } from "react";
import { CONTACT_ROLES, AVTALSNIVAER } from "./konstanter.js";
import { uid } from "./hjalp.js";
import { todayISO, fmtDateFull } from "./datum.js";
import { sammaPriser, nyaPriserFran, prisHistorik } from "./priser.js";
import { KontrollFalt } from "./KontrollFalt.jsx";
import { S } from "./utseende.js";

/* ------------------------------ förening (avtalspart) ------------------------------ */

// Föreningen är avtalsparten: styrelse, rapportmottagare, timpriser och
// avtalsnivå. Den lagrar ingen mätdata — den ligger på fastigheterna och
// summeras upp hit.
export function OrganizationForm({ initial, kontrollSvar, onSubmit, onCancel }) {
  const [kontroller, setKontroller] = useState(kontrollSvar);
  const [name, setName] = useState(initial?.name || "");
  const [orgnr, setOrgnr] = useState(initial?.orgnr || "");
  const [email, setEmail] = useState(initial?.email || "");
  const [kontaktperson, setKontaktperson] = useState(initial?.kontaktperson || "");
  const [startDatum, setStartDatum] = useState(initial?.startDatum || "");
  const [avtalsniva, setAvtalsniva] = useState(initial?.avtalsniva || "Standard");
  const [faRate, setFaRate] = useState(initial?.rates?.FA ?? "");
  const [tekRate, setTekRate] = useState(initial?.rates?.TEK ?? "");
  const [bilRate, setBilRate] = useState(initial?.rates?.BIL ?? "");
  const rates = { FA: Number(faRate) || 0, TEK: Number(tekRate) || 0, BIL: Number(bilRate) || 0 };
  // Ändras ett pris som redan används väljer man från vilken dag det nya gäller.
  // Är de inskrivna priserna framtida är det troligast att man rättar just dem.
  const harPris = !!initial && Object.values(initial.rates || {}).some((v) => Number(v) > 0);
  const prisAndrat = harPris && !sammaPriser(initial.rates, rates);
  const [prisFran, setPrisFran] = useState(todayISO());
  const [rattaPris, setRattaPris] = useState((initial?.prisFran || "") > todayISO());
  const historik = harPris ? prisHistorik(initial) : [];
  // Materialpåslag på inköp (%). Tomt fält tolkas som standard 10 %.
  const [purchaseMarkup, setPurchaseMarkup] = useState(
    initial && initial.purchaseMarkupPct != null ? String(initial.purchaseMarkupPct) : ""
  );
  const [notes, setNotes] = useState(initial?.notes || "");
  const [vvAuto, setVvAuto] = useState(initial ? initial.vvAuto !== false : true);
  const [vvBastal, setVvBastal] = useState(initial?.vvBastal || "");
  // Byggnadsdata (referens för nyckeltal). Atemp kan anges direkt eller räknas
  // ut från BOA + LOA (Atemp ≈ 1,25 × (BOA + LOA) för flerbostadshus).
  const [atempMode, setAtempMode] = useState(initial?.atempMode === "beraknad" ? "beraknad" : "manual");
  const [atemp, setAtemp] = useState(initial?.atemp || "");
  const [boa, setBoa] = useState(initial?.boa || "");
  const [loa, setLoa] = useState(initial?.loa || "");
  const [antalLgh, setAntalLgh] = useState(initial?.antalLgh || "");
  const [antalBoende, setAntalBoende] = useState(initial?.antalBoende || "");
  const beraknadAtemp = Math.round(1.25 * ((Number(boa) || 0) + (Number(loa) || 0)));
  // Föreningens adresser. En rad per hus — det är hela behovet av "flera hus".
  const [addresses, setAddresses] = useState(
    initial?.addresses?.length ? initial.addresses : [{ id: uid(), text: initial?.address || "" }]
  );
  const updateAddress = (id, value) =>
    setAddresses((as) => as.map((a) => (a.id === id ? { ...a, text: value } : a)));
  const addAddressRow = () => setAddresses((as) => [...as, { id: uid(), text: "" }]);
  const removeAddressRow = (id) => setAddresses((as) => as.filter((a) => a.id !== id));
  const [contacts, setContacts] = useState(
    initial?.contacts?.length
      ? initial.contacts
      : [{ id: uid(), role: CONTACT_ROLES[0], name: "", phone: "", email: "" }]
  );

  const updateContact = (id, field, value) =>
    setContacts((cs) => cs.map((c) => (c.id === id ? { ...c, [field]: value } : c)));
  const addContactRow = () =>
    setContacts((cs) => [...cs, { id: uid(), role: CONTACT_ROLES[0], name: "", phone: "", email: "" }]);
  const removeContactRow = (id) => setContacts((cs) => cs.filter((c) => c.id !== id));

  const submit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit({
      name: name.trim(),
      orgnr: orgnr.trim(),
      addresses: addresses.filter((a) => a.text.trim()).map((a) => ({ ...a, text: a.text.trim() })),
      address: (addresses.find((a) => a.text.trim())?.text || "").trim(),
      email: email.trim(),
      kontaktperson: kontaktperson.trim(),
      startDatum,
      kontroller,
      avtalsniva,
      vvAuto,
      vvBastal: Number(vvBastal) || 0,
      atempMode,
      atemp: atempMode === "beraknad" ? beraknadAtemp : Number(atemp) || 0,
      boa: Number(boa) || 0,
      loa: Number(loa) || 0,
      antalLgh: Number(antalLgh) || 0,
      antalBoende: Number(antalBoende) || 0,
      notes: notes.trim(),
      contacts: contacts.filter((c) => c.name.trim() || c.phone.trim() || c.email.trim()),
      ...(prisAndrat && !rattaPris ? nyaPriserFran(initial, rates, prisFran) : { rates }),
      purchaseMarkupPct: purchaseMarkup.trim() === "" ? 10 : Number(purchaseMarkup) || 0,
    });
  };

  return (
    <form onSubmit={submit} style={S.formPanel}>
      <div style={S.formRow} className="fk-form-row">
        <label style={S.label}>
          Föreningens namn
          <input className="fk-input" style={S.input} value={name} onChange={(e) => setName(e.target.value)} placeholder="t.ex. BRF Solrosen" required />
        </label>
        <label style={S.label}>
          Organisationsnummer
          <input className="fk-input" style={S.input} value={orgnr} onChange={(e) => setOrgnr(e.target.value)} placeholder="000000-0000" />
        </label>
        <label style={S.label}>
          Kontaktperson
          <input className="fk-input" style={S.input} value={kontaktperson} onChange={(e) => setKontaktperson(e.target.value)} placeholder="Ordförande eller motsvarande" />
        </label>
        <label style={S.label}>
          Startdatum (valfritt)
          <input className="fk-input" style={S.input} type="date" value={startDatum} onChange={(e) => setStartDatum(e.target.value)} />
          <span style={S.hint}>Checklistorna börjar räknas från den här dagen.</span>
        </label>
      </div>

      <div style={{ border: "1px solid #DDD2BD", borderRadius: 6, padding: "12px 14px" }}>
        <div style={{ ...S.label, marginBottom: 8 }}>Adresser</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {addresses.map((a) => (
            <div key={a.id} style={S.contactFormRow}>
              <input
                className="fk-input"
                style={{ ...S.input, flex: 1 }}
                value={a.text}
                onChange={(e) => updateAddress(a.id, e.target.value)}
                placeholder="Gatuadress, postnr, ort"
              />
              {addresses.length > 1 && (
                <button type="button" onClick={() => removeAddressRow(a.id)} style={S.miniDelete} aria-label="Ta bort adress">×</button>
              )}
            </div>
          ))}
        </div>
        <button type="button" onClick={addAddressRow} style={S.linkBtn}>+ Lägg till adress</button>
        <div style={S.hint}>Har föreningen flera hus lägger du till en rad per adress.</div>
      </div>

      <KontrollFalt value={kontroller} onChange={setKontroller} />

      <div style={{ border: "1px solid #DDD2BD", borderRadius: 6, padding: "12px 14px" }}>
        <div style={{ ...S.label, marginBottom: 8 }}>Rapportering till styrelsen</div>
        <div style={{ ...S.rowSub, marginBottom: 10 }}>
          Vart driftrapporten går och hur ofta den ska lämnas. Avvikelser som upptäcks
          däremellan syns för dig under Driftrapport — styrelsen behöver inte få dem varje månad.
        </div>
        <div style={S.formRow} className="fk-form-row">
          <label style={S.label}>
            E-post till styrelsen
            <input className="fk-input" style={S.input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="styrelsen@brfsolrosen.se" />
            <span style={S.hint}>Driftrapporten skickas hit.</span>
          </label>
          <label style={S.label}>
            Avtalsnivå
            <select className="fk-input" style={S.input} value={avtalsniva} onChange={(e) => setAvtalsniva(e.target.value)}>
              {AVTALSNIVAER.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
            <span style={S.hint}>
              Standard = kvartalsrapport. Plus = månadsvis driftstatus.
            </span>
          </label>
        </div>
      </div>

      <div style={{ border: "1px solid #DDD2BD", borderRadius: 6, padding: "12px 14px" }}>
        <div style={{ ...S.label, marginBottom: 8 }}>Timpriser och ersättning</div>
        <div style={{ ...S.rowSub, marginBottom: 10 }}>
          Priserna hämtas härifrån när du prissätter tilläggstjänster och felanmälningar
          i Debitering. Skriv priserna exkl. moms. Arbetet får priset som gällde den dag det gjordes. Redan skapade underlag räknas inte om.
        </div>
        <div style={S.formRow} className="fk-form-row">
          <label style={S.label}>
            Timpris FA (kr/h)
            <input className="fk-input" style={S.input} inputMode="numeric" value={faRate} onChange={(e) => setFaRate(e.target.value)} placeholder="0" />
            <span style={S.hint}>Fastighetsarbete</span>
          </label>
          <label style={S.label}>
            Timpris TEK (kr/h)
            <input className="fk-input" style={S.input} inputMode="numeric" value={tekRate} onChange={(e) => setTekRate(e.target.value)} placeholder="0" />
            <span style={S.hint}>Tekniskt arbete</span>
          </label>
          <label style={S.label}>
            Bilersättning (kr/st)
            <input className="fk-input" style={S.input} inputMode="numeric" value={bilRate} onChange={(e) => setBilRate(e.target.value)} placeholder="0" />
            <span style={S.hint}>Per utryckning</span>
          </label>
          <label style={S.label}>
            Materialpåslag inköp (%)
            <input className="fk-input" style={S.input} inputMode="numeric" value={purchaseMarkup} onChange={(e) => setPurchaseMarkup(e.target.value)} placeholder="10" />
            <span style={S.hint}>Pålägg när inköp faktureras. Tomt = 10 %.</span>
          </label>
        </div>
        {prisAndrat && (
          <div style={{ marginTop: 12 }}>
            <div style={{ ...S.label, marginBottom: 8 }}>Du har ändrat ett pris. Vad gäller?</div>
            <label style={{ ...S.checkRow, marginBottom: 6 }}>
              <input type="radio" name="prisandring" style={S.checkbox} checked={!rattaPris} onChange={() => setRattaPris(false)} />
              Nytt pris från ett datum
            </label>
            {!rattaPris && (
              <label style={{ ...S.label, maxWidth: 260, margin: "0 0 10px 24px" }}>
                Gäller från
                <input className="fk-input" style={S.input} type="date" value={prisFran} onChange={(e) => setPrisFran(e.target.value)} required />
                <span style={S.hint}>Arbete före den dagen faktureras med det gamla priset.</span>
              </label>
            )}
            <label style={S.checkRow}>
              <input type="radio" name="prisandring" style={S.checkbox} checked={rattaPris} onChange={() => setRattaPris(true)} />
              {initial.prisFran ? `Rättning av priset som gäller från ${fmtDateFull(initial.prisFran)}` : "Rättning, gäller även arbete som redan är gjort"}
            </label>
          </div>
        )}
        {historik.length > 1 && (
          <div style={{ ...S.rowSub, marginTop: 12 }}>
            {historik.map((p) => (
              <div key={p.nyckel}>{p.nar}: {p.text}</div>
            ))}
          </div>
        )}
      </div>

      <div style={{ border: "1px solid #DDD2BD", borderRadius: 6, padding: "12px 14px" }}>
        <div style={{ ...S.label, marginBottom: 8 }}>Styrelse och övriga kontakter</div>
        <div style={{ ...S.rowSub, marginBottom: 10 }}>
          Personerna du ringer när något behöver beslutas eller släppas in. Adressen
          högst upp är den som driftrapporten skickas till — de här är för kontakt.
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {contacts.map((c) => (
            <div key={c.id} style={S.contactFormRow}>
              <select
                className="fk-input"
                style={{ ...S.input, flex: "0 0 170px" }}
                value={c.role}
                onChange={(e) => updateContact(c.id, "role", e.target.value)}
              >
                {CONTACT_ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <input className="fk-input" style={{ ...S.input, flex: 1 }} placeholder="Namn" value={c.name} onChange={(e) => updateContact(c.id, "name", e.target.value)} />
              <input className="fk-input" style={{ ...S.input, flex: 1 }} placeholder="Telefon" value={c.phone} onChange={(e) => updateContact(c.id, "phone", e.target.value)} />
              <input className="fk-input" style={{ ...S.input, flex: 1 }} placeholder="E-post" value={c.email} onChange={(e) => updateContact(c.id, "email", e.target.value)} />
              <button type="button" onClick={() => removeContactRow(c.id)} style={S.miniDelete} aria-label="Ta bort kontakt">×</button>
            </div>
          ))}
        </div>
        <button type="button" onClick={addContactRow} style={S.linkBtn}>+ Lägg till kontakt</button>
      </div>

      {/* Byggnadsdata: referensvärden som sällan ändras och används som nämnare
          i nyckeltalen (kWh/m², m³/m², liter per person och dygn). */}
      <div style={{ border: "1px solid #DDD2BD", borderRadius: 6, padding: "12px 14px" }}>
        <div style={{ ...S.label, marginBottom: 8 }}>Byggnadsdata (för nyckeltal)</div>
        <div style={{ ...S.rowSub, marginBottom: 10 }}>
          Referensvärden som sällan ändras. De används som nämnare i nyckeltalen: kWh/m² och m³/m²
          mot Atemp, och liter per person och dygn mot antal boende.
        </div>
        <div style={S.formRow} className="fk-form-row">
          <label style={S.label}>
            BOA — boarea (m²)
            <input className="fk-input" style={S.input} type="number" step="1" min="0" value={boa} onChange={(e) => setBoa(e.target.value)} />
          </label>
          <label style={S.label}>
            LOA — lokalarea (m²)
            <input className="fk-input" style={S.input} type="number" step="1" min="0" value={loa} onChange={(e) => setLoa(e.target.value)} />
          </label>
        </div>
        <label style={{ ...S.rowSub, display: "flex", alignItems: "center", gap: 8, cursor: "pointer", marginTop: 4 }}>
          <input type="checkbox" checked={atempMode === "beraknad"} onChange={(e) => setAtempMode(e.target.checked ? "beraknad" : "manual")} />
          Räkna ut Atemp automatiskt från BOA + LOA (≈ 1,25 × (BOA + LOA))
        </label>
        <div style={S.formRow} className="fk-form-row">
          <label style={{ ...S.label, opacity: atempMode === "beraknad" ? 0.45 : 1 }}>
            Atemp — manuellt (m²)
            <input
              className="fk-input"
              style={{ ...S.input, ...(atempMode === "beraknad" ? { background: "#EDE5D5", color: "#A3967F" } : {}) }}
              type="number"
              step="1"
              min="0"
              value={atemp}
              onChange={(e) => setAtemp(e.target.value)}
              readOnly={atempMode === "beraknad"}
              placeholder={atempMode === "beraknad" ? "" : "skriv in direkt"}
            />
          </label>
          <label style={{ ...S.label, opacity: atempMode === "manual" ? 0.45 : 1 }}>
            Atemp — beräknat (m²)
            <input
              className="fk-input"
              style={{ ...S.input, ...(atempMode === "manual" ? { background: "#EDE5D5", color: "#A3967F" } : {}) }}
              value={beraknadAtemp || ""}
              readOnly
              placeholder="räknas från BOA + LOA"
            />
          </label>
        </div>
        <div style={S.formRow} className="fk-form-row">
          <label style={S.label}>
            Antal lägenheter
            <input className="fk-input" style={S.input} type="number" step="1" min="0" value={antalLgh} onChange={(e) => setAntalLgh(e.target.value)} />
          </label>
          <label style={S.label}>
            Antal boende
            <input className="fk-input" style={S.input} type="number" step="1" min="0" value={antalBoende} onChange={(e) => setAntalBoende(e.target.value)} placeholder="för liter/person/dygn" />
          </label>
        </div>
      </div>

      {/* Varmvattnet är väderoberoende och ska INTE graddagskorrigeras. Eftersom
          det finns en avläsning per förening bestäms bastalet här, en gång. */}
      <div style={{ border: "1px solid #DDD2BD", borderRadius: 6, padding: "12px 14px" }}>
        <div style={{ ...S.label, marginBottom: 8 }}>Varmvatten</div>
        <div style={{ ...S.rowSub, marginBottom: 10 }}>
          Appen korrigerar bara uppvärmningsdelen mot graddagarna: korrigerad energi =
          varmvatten + (total − varmvatten) × (normalår / faktiska graddagar).
        </div>
        <label style={{ ...S.rowSub, display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
          <input type="checkbox" checked={vvAuto} onChange={(e) => setVvAuto(e.target.checked)} />
          Skatta varmvattnet automatiskt från sommarmånaderna (juni–augusti)
        </label>
        <div style={S.formRow} className="fk-form-row">
          <label style={S.label}>
            {vvAuto ? "Bastal som reserv (MWh/månad, valfritt)" : "Bastal varmvatten (MWh/månad)"}
            <input
              className="fk-input"
              style={S.input}
              type="number"
              step="0.1"
              min="0"
              value={vvBastal}
              onChange={(e) => setVvBastal(e.target.value)}
              placeholder="t.ex. 9 — ungefär sommarmånadernas MWh"
            />
          </label>
        </div>
      </div>

      <label style={S.label}>
        Anteckningar
        <textarea
          className="fk-input"
          style={{ ...S.input, height: 80, resize: "vertical" }}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Avtalsdetaljer, uppsägningstid, särskilda överenskommelser…"
        />
      </label>

      <div style={{ display: "flex", gap: 8 }}>
        <button type="submit" style={S.addBtn} className="fk-btn">
          {initial ? "Spara ändringar" : "Spara förening"}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} style={S.secondaryBtn} className="fk-btn">
            Avbryt
          </button>
        )}
      </div>
    </form>
  );
}
