import { S } from "../utseende.js";

const SORT_OPTIONS = [
  { value: "datum-senaste", label: "Datum (senaste först)" },
  { value: "datum-aldsta", label: "Datum (äldsta först)" },
  { value: "timmar-flest", label: "Antal timmar (flest först)" },
  { value: "timmar-farst", label: "Antal timmar (färst först)" },
  { value: "belopp-hogst", label: "Belopp (högst först)" },
  { value: "belopp-lagst", label: "Belopp (lägst först)" },
  { value: "typ", label: "Typ av tjänst (A–Ö)" },
];

// metricsFor(order) ska returnera { date, hours, amount }
export function sortOrders(list, sortBy, metricsFor) {
  const arr = list.slice();
  const comparators = {
    "datum-senaste": (a, b) => (metricsFor(b).date || "").localeCompare(metricsFor(a).date || ""),
    "datum-aldsta": (a, b) => (metricsFor(a).date || "").localeCompare(metricsFor(b).date || ""),
    "timmar-flest": (a, b) => metricsFor(b).hours - metricsFor(a).hours,
    "timmar-farst": (a, b) => metricsFor(a).hours - metricsFor(b).hours,
    "belopp-hogst": (a, b) => metricsFor(b).amount - metricsFor(a).amount,
    "belopp-lagst": (a, b) => metricsFor(a).amount - metricsFor(b).amount,
    typ: (a, b) => (a.type || "").localeCompare(b.type || ""),
  };
  arr.sort(comparators[sortBy] || (() => 0));
  return arr;
}

export function filterOrders(list, { type = "alla", category = "alla" } = {}) {
  return list.filter(
    (o) => (type === "alla" || o.type === type) && (category === "alla" || o.priceCategory === category)
  );
}

export function SortFilterBar({
  sortBy,
  setSortBy,
  filterType,
  setFilterType,
  filterCategory,
  setFilterCategory,
  filterProperty,
  setFilterProperty,
  properties,
  bare = false,
}) {
  return (
    <div style={bare ? S.sortFilterBarBare : S.sortFilterBar}>
      <label style={S.sortFilterField}>
        <span style={S.sortFilterLabel}>Sortera</span>
        <select className="fk-input" style={S.sortFilterSelect} value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
          {SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </label>
      {setFilterProperty && properties && properties.length > 1 && (
        <label style={S.sortFilterField}>
          <span style={S.sortFilterLabel}>Fastighet</span>
          <select className="fk-input" style={S.sortFilterSelect} value={filterProperty} onChange={(e) => setFilterProperty(e.target.value)}>
            <option value="alla">Alla</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
      )}
      {setFilterType && (
        <label style={S.sortFilterField}>
          <span style={S.sortFilterLabel}>Typ av tjänst</span>
          <select className="fk-input" style={S.sortFilterSelect} value={filterType} onChange={(e) => setFilterType(e.target.value)}>
            <option value="alla">Alla</option>
            <option value="felanmalan">Felanmälan</option>
            <option value="tillaggstjanst">Tilläggstjänst</option>
          </select>
        </label>
      )}
      <label style={S.sortFilterField}>
        <span style={S.sortFilterLabel}>Kategori</span>
        <select className="fk-input" style={S.sortFilterSelect} value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
          <option value="alla">Alla</option>
          <option value="FA">FA</option>
          <option value="TEK">TEK</option>
        </select>
      </label>
    </div>
  );
}
