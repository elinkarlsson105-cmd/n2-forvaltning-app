// Kopplingen mellan ett ärende och felanmälan som skapades av det.
// Nya sparas med id åt båda håll. Äldre hittas på texten i ärendets logg.
export function orderAvArende(state, arende) {
  const ordrar = state.billableOrders || [];
  if (arende.orderId) return ordrar.find((o) => o.id === arende.orderId) || null;
  const nr = (arende.logg || [])
    .map((l) => l.handelse === "Klarmarkerad" && String(l.kommentar || "").match(/^Felanmälan #(\d+) skapad \(/))
    .filter(Boolean)
    .map((m) => Number(m[1]))
    .pop();
  return (nr && ordrar.find((o) => Number(o.orderNumber) === nr && o.type === "felanmalan" && o.propertyId === arende.propertyId)) || null;
}

export const arendeAvOrder = (state, order) =>
  (state.issues || []).find((i) => (order.arendeId ? i.id === order.arendeId : orderAvArende(state, i)?.id === order.id)) || null;

// Klara ordrar med något att fakturera, eller med underlag, öppnas i Debitering.
export const flikForOrder = (state, billing, order) =>
  order.status === "Klar" && !order.cancelled &&
  (billing.harAttFakturera(order.id) || (state.invoiceBasis || []).some((b) => b.orderId === order.id))
    ? "debitering"
    : order.type;
