export const CATEGORIES = ["Snöröjning", "Filterbyte", "Gräsklippning", "Brandskydd", "VVS", "El", "Städ", "Övrigt"];
export const STATUSES = ["Öppen", "Pågår", "Klar"];
// Färgkodning för statusrutorna i Ärenden: Klar = grön, Pågår = gul/guld,
// Öppen = neutral mörk (som tidigare). Håller sig till appens palett.
export const STATUS_COLORS = {
  "Öppen": { background: "#0D0C0A", color: "#F6F1E6", borderColor: "#0D0C0A" },
  "Pågår": { background: "#96600A", color: "#FFFFFF", borderColor: "#96600A" },
  "Klar": { background: "#2F6B47", color: "#FFFFFF", borderColor: "#2F6B47" },
};
export const CONTACT_ROLES = ["Ansvarig förvaltare", "Styrelseordförande", "Styrelseledamot", "Ekonomi", "Jour", "Övrig"];

export const AVTALSNIVAER = ["Standard", "Plus"];
