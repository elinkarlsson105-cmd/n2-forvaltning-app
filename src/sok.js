// Sökning bland felanmälningar, tilläggstjänster och ärenden i alla föreningar.
const ren = (v) => String(v ?? "").toLowerCase().replace(/\s+/g, " ").trim();
const siffror = (v) => String(v ?? "").replace(/\D/g, "").replace(/^46/, "0");

// Finns något att söka på? En ensam bokstav ger bara brus, men en siffra är ett ordernummer.
export const gillSokning = (text) => /^#?\s*\d/.test(ren(text)) || ren(text).length >= 2;

export function sok(state, text) {
  const q = ren(text);
  if (!gillSokning(q)) return [];
  const forening = new Map((state.properties || []).map((p) => [p.id, p]));
  const poster = [
    ...(state.billableOrders || []).map((o) => ({ sort: "order", post: o, nr: Number(o.orderNumber), datum: o.reportedDate || o.createdAt || "" })),
    ...(state.issues || []).map((i) => ({ sort: "arende", post: i, nr: null, datum: i.reportedAt || "" })),
  ].filter((p) => forening.has(p.post.propertyId));

  // "#12" betyder just det ordernumret
  const exakt = q.match(/^#\s*(\d+)$/);
  if (exakt) return poster.filter((p) => p.nr === Number(exakt[1]));

  const ord = q.split(" ");
  const heltal = /^\d+$/.test(q) ? Number(q) : null;
  // telefonnummer hittas oavsett mellanslag och bindestreck
  const telefon = /^[+\d][\d\s-]*$/.test(q) && siffror(q).length >= 5 ? siffror(q) : null;

  return poster
    .map((p) => {
      const { title, description, reporterName, reporterContact, reporterAddress, propertyId } = p.post;
      const f = forening.get(propertyId);
      const hela = ren([p.nr ? `#${p.nr}` : "", title, description, reporterName, reporterContact, reporterAddress, f.name, f.address].join(" "));
      const traff = ord.every((o) => hela.includes(o)) || (telefon && siffror(reporterContact).includes(telefon));
      return traff ? { ...p, forening: f.name, forst: heltal !== null && p.nr === heltal } : null;
    })
    .filter(Boolean)
    .sort((a, b) => Number(b.forst) - Number(a.forst) || b.datum.localeCompare(a.datum) || (b.nr || 0) - (a.nr || 0));
}
